import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { accessToken, get, renew, wsUrl } from './api'
import { useAuth } from './auth'
import { useToast } from './toast'
import { afterWake, isNo, isStop, isYes, Listener, Speaker, transcribe } from './voice'

const Assistant = createContext(null)
export const useAssistant = () => useContext(Assistant)

const AWAKE_MS = 15000 // after a reply, "Hey Mark" is not needed again for this long

export function AssistantProvider({ children }) {
  const { user } = useAuth()
  const toast = useToast()
  const [online, setOnline] = useState(false)
  const [agent, setAgent] = useState({ online: false, name: '', permissions: {} })
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([]) // {id, role, content, tasks}
  const [draft, setDraft] = useState(null) // the reply being written: {text, tasks}
  const [approval, setApproval] = useState(null)
  const [link, setLink] = useState(null) // a page or dialer the user must open with a tap
  const [mode, setMode] = useState('off') // off | tap | conversation | wake
  const [hearing, setHearing] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [speaking, setSpeaking] = useState(false)

  const ws = useRef(null)
  const watchers = useRef(new Set())
  // The latest values, for code that runs outside React's rendering
  const now = useRef({})
  Object.assign(now.current, { user, approval, mode, conversationId, draft })
  const mine = useRef(null) // client_id of the turn started in this tab; only that one is spoken here
  const unsaid = useRef('')
  const spokeFirst = useRef(false)
  const awakeUntil = useRef(0)

  const speaker = useRef(null)
  speaker.current ??= new Speaker((on) => {
    setSpeaking(on)
    if (!on) awakeUntil.current = Date.now() + AWAKE_MS
  }, (message) => toast(message, 'error'))

  const send = useCallback((event) => {
    if (ws.current?.readyState !== WebSocket.OPEN) {
      toast('Not connected to Mark yet. Trying again…', 'error')
      return false
    }
    ws.current.send(JSON.stringify(event))
    return true
  }, [toast])

  const answer = useCallback((ok) => {
    const { approval: card } = now.current
    if (card) send({ type: 'approval', id: card.id, ok })
    setApproval(null)
  }, [send])

  const stop = useCallback(() => {
    speaker.current.stop()
    unsaid.current = ''
    if (now.current.draft) send({ type: 'stop' })
  }, [send])

  const ask = useCallback((text, image) => {
    speaker.current.stop()
    speaker.current.unlock()
    unsaid.current = ''
    spokeFirst.current = false
    mine.current = crypto.randomUUID()
    return send({ type: 'message', text, image, conversation_id: now.current.conversationId, client_id: mine.current })
  }, [send])

  const speakText = useCallback((text) => {
    if (now.current.user?.settings.speak_replies || now.current.mode !== 'off') speaker.current.say(text)
  }, [])

  // Speak the first sentence as soon as it is ready, then in larger pieces, so the voice starts quickly and sounds natural.
  const speakReady = useCallback((all) => {
    const text = unsaid.current
    if (all) {
      unsaid.current = ''
      return speakText(text)
    }
    const end = Math.max(...['. ', '! ', '? ', '।', '\n'].map((mark) => text.lastIndexOf(mark)))
    if (end > (spokeFirst.current ? 250 : 12)) {
      spokeFirst.current = true
      unsaid.current = text.slice(end + 1)
      speakText(text.slice(0, end + 1))
    }
  }, [speakText])

  const onEvent = useCallback((event) => {
    const here = event.conversation_id === now.current.conversationId
    switch (event.type) {
      case 'turn_started':
        if (event.client_id === mine.current) {
          setConversationId(event.conversation_id)
          now.current.conversationId = event.conversation_id
        } else if (!here) break
        setMessages((all) => [...all, { id: `u${Date.now()}`, role: 'user', content: event.text, tasks: [] }])
        setDraft({ text: '', tasks: [] })
        if (event.client_id !== mine.current) mine.current = null
        break
      case 'delta':
        if (!here) break
        setDraft((d) => d && { ...d, text: d.text + event.text })
        if (mine.current) {
          unsaid.current += event.text
          speakReady(false)
        }
        break
      case 'task':
        if (event.task.conversation_id === now.current.conversationId) {
          setDraft((d) => d && { ...d, tasks: [...d.tasks.filter((t) => t.id !== event.task.id), event.task] })
        }
        break
      case 'turn_done':
        if (!here) break
        setMessages((all) => [...all, event.message])
        setDraft(null)
        setLink(null)
        if (mine.current) speakReady(true)
        if (event.error) toast(event.message.content.split('⚠️ ').pop(), 'error')
        awakeUntil.current = Date.now() + AWAKE_MS
        break
      case 'approval':
        setApproval(event)
        if (now.current.mode !== 'off') speaker.current.say(`${event.title} ${event.details.map(([k, v]) => `${k}: ${v}.`).join(' ')}`.slice(0, 600))
        break
      case 'approval_closed':
        setApproval((a) => (a?.id === event.id ? null : a))
        break
      case 'open_url': {
        const opened = event.url.startsWith('http') && window.open(event.url, '_blank')
        if (opened) {
          opened.opener = null
          ws.current.send(JSON.stringify({ type: 'opened', id: event.id, ok: true }))
        } else setLink(event) // pop-up blocked, or a phone number: needs a tap
        break
      }
      case 'agent':
        setAgent(event)
        break
      case 'reminder':
        toast(event.text, 'reminder')
        speaker.current.say(event.text)
        break
      case 'channel_message':
        if (event.message.direction === 'in') toast(`${event.message.peer_name || event.message.peer}: ${event.message.body.slice(0, 200)}`)
        break
      case 'error':
        toast(event.message, 'error')
        break
    }
    watchers.current.forEach((fn) => fn(event))
  }, [speakReady, toast])

  // --- Live connection -------------------------------------------------------
  const userId = user?.id
  useEffect(() => {
    if (!userId) return undefined
    let closed = false
    let timer
    let wait = 1000
    const connect = () => {
      const socket = new WebSocket(wsUrl())
      ws.current = socket
      socket.onopen = () => socket.send(JSON.stringify({ token: accessToken() }))
      socket.onmessage = ({ data }) => {
        const event = JSON.parse(data)
        if (event.type === 'ready') {
          wait = 1000
          setOnline(true)
        } else onEvent(event)
      }
      socket.onclose = async ({ code }) => {
        if (closed) return
        setOnline(false)
        setAgent((a) => ({ ...a, online: false }))
        setApproval(null)
        if (now.current.draft) {
          setDraft(null)
          toast('The connection dropped. Check Task History to see what was finished.', 'error')
        }
        if (code === 4401) await renew().catch(() => {}) // expired token
        timer = setTimeout(connect, wait)
        wait = Math.min(wait * 2, 20000)
      }
    }
    connect()
    const beat = setInterval(() => ws.current?.readyState === WebSocket.OPEN && ws.current.send('{"type":"ping"}'), 25000)
    return () => {
      closed = true
      clearTimeout(timer)
      clearInterval(beat)
      ws.current.close()
      setOnline(false)
    }
  }, [userId, onEvent, toast])

  // --- Listening -------------------------------------------------------------
  const listener = useRef(null)
  const stopListening = useCallback(() => {
    listener.current?.stop()
    listener.current = null
    setMode('off')
    setHearing(false)
  }, [])

  const heard = useCallback(async (wav, overSpeech) => {
    setHearing(false)
    const current = now.current.mode
    if (!wav) return
    if (current === 'tap') stopListening()
    setTranscribing(true)
    let text
    try {
      text = await transcribe(wav)
    } catch (e) {
      toast(e.message, 'error')
      return
    } finally {
      setTranscribing(false)
    }
    if (!text) {
      if (current === 'tap') toast('I didn’t catch that. Please try again.')
      return
    }
    if (current !== 'tap' && now.current.mode === 'off') return // switched off meanwhile
    if (now.current.approval) {
      // Only a clear yes or no counts, and never one heard over Mark's own voice.
      const reply = afterWake(text) ?? text
      if (!overSpeech && isYes(reply)) answer(true)
      else if (isNo(reply)) answer(false)
      else toast('Please say yes or no, or use the buttons.')
      return
    }
    if (current === 'wake') {
      const command = afterWake(text)
      if (command === null && Date.now() > awakeUntil.current && !now.current.draft) return // not for Mark; forget it
      if (command === '') {
        awakeUntil.current = Date.now() + AWAKE_MS
        speaker.current.say('Yes?')
        return
      }
      text = command ?? text
    }
    if (isStop(text)) {
      stop()
      return
    }
    ask(text)
  }, [answer, ask, stop, stopListening, toast])

  const listen = useCallback(async (newMode) => {
    speaker.current.unlock()
    if (newMode === 'tap') speaker.current.stop()
    if (listener.current) {
      setMode(newMode)
      return
    }
    const created = new Listener({
      isSpeaking: () => speaker.current.speaking,
      onSpeechStart: () => {
        setHearing(true)
        // Interrupting: in "Hey Mark" mode other people may be talking, so wait for the words instead.
        if (now.current.mode !== 'wake' || Date.now() < awakeUntil.current || speaker.current.speaking) speaker.current.stop()
      },
      onUtterance: heard,
    })
    listener.current = created
    setMode(newMode)
    try {
      await created.start()
    } catch (e) {
      stopListening()
      toast(e.message, 'error')
    }
  }, [heard, stopListening, toast])

  useEffect(() => { // signed out
    if (userId) return
    stopListening()
    speaker.current.stop()
    setMessages([])
    setConversationId(null)
    setDraft(null)
  }, [userId, stopListening])

  const value = useMemo(() => ({
    online, agent, conversationId, messages, draft, approval, link, mode, hearing, speaking, transcribing,
    phase: hearing ? 'hearing' : transcribing || draft ? (speaking ? 'speaking' : 'thinking') : speaking ? 'speaking' : mode !== 'off' ? 'listening' : 'idle',
    ask, stop, answer, listen, stopListening,
    finishTalking: () => listener.current?.finish(),
    analyser: () => (speaker.current.speaking ? speaker.current.analyser : listener.current?.analyser),
    hush: () => speaker.current.stop(),
    openLink: (ok) => {
      send({ type: 'opened', id: link.id, ok })
      setLink(null)
    },
    watch: (fn) => {
      watchers.current.add(fn)
      return () => watchers.current.delete(fn)
    },
    newChat: () => {
      stop()
      setConversationId(null)
      setMessages([])
      setDraft(null)
    },
    openChat: async (id) => {
      stop()
      const chat = await get(`/conversations/${id}`)
      setConversationId(id)
      setMessages(chat.messages)
      setDraft(null)
    },
  }), [online, agent, conversationId, messages, draft, approval, link, mode, hearing, speaking, transcribing, ask, stop, answer, listen, stopListening, send])
  return <Assistant value={value}>{children}</Assistant>
}

/** Reload data when the server reports one of these event types. */
export function useLive(types, reload) {
  const { watch } = useAssistant()
  const saved = useRef(reload)
  saved.current = reload
  const key = types.join()
  useEffect(() => watch((e) => key.split(',').includes(e.type) && saved.current()), [key]) // eslint-disable-line react/exhaustive-deps
}
