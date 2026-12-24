import { motion } from 'framer-motion'
import { ImagePlus, Mic, MonitorUp, SendHorizontal, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { useAssistant } from '../lib/assistant'
import { useToast } from '../lib/toast'
import { IconButton, Status } from './ui'

function Tasks({ tasks }) {
  if (!tasks.length) return null
  return (
    <ul className="grid grid-cols-1 gap-2">
      {tasks.map((t, i) => (
        <motion.li key={t.id ?? i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex items-start justify-between gap-3 rounded-2xl border border-line px-3 py-2 text-sm">
          <div className="min-w-0">
            <div className="font-medium break-words">{t.title}</div>
            {t.result && <div className="break-words text-muted">{t.result}</div>}
          </div>
          <Status value={t.status} />
        </motion.li>
      ))}
    </ul>
  )
}

const LINKS = { a: ({ href, title, children }) => <a href={href} title={title} target="_blank" rel="noreferrer">{children}</a> }

function Bubble({ role, tasks, children }) {
  return (
    <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={role === 'user' ? 'ml-auto max-w-[85%] rounded-3xl rounded-br-md bg-accent px-4 py-2.5 break-words whitespace-pre-wrap text-on-accent' : 'grid max-w-[46rem] grid-cols-1 gap-3'}>
      {tasks && <Tasks tasks={tasks} />}
      {children}
    </motion.li>
  )
}

export function Messages({ empty }) {
  const { messages, draft } = useAssistant()
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [messages.length, draft?.text.length, draft?.tasks.length])
  if (!messages.length && !draft) return empty
  // Images in replies are not loaded: a web page could use one to leak what Mark knows.
  return (
    <ol className="grid grid-cols-1 gap-5" aria-live="polite">
      {messages.map((m) => (
        <Bubble key={m.id} role={m.role} tasks={m.role === 'assistant' ? m.tasks : null}>
          {m.role === 'user' ? m.content : <div className="prose-chat"><Markdown components={LINKS} disallowedElements={['img']}>{m.content}</Markdown></div>}
        </Bubble>
      ))}
      {draft && (
        <Bubble role="assistant" tasks={draft.tasks}>
          {draft.text
            ? <div className="prose-chat"><Markdown components={LINKS} disallowedElements={['img']}>{draft.text}</Markdown></div>
            : <motion.span className="text-muted" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.4 }}>Working on it…</motion.span>}
        </Bubble>
      )}
      <li ref={end} aria-hidden="true" />
    </ol>
  )
}

/** Shrink a picture so it is quick to send and still readable. */
async function shrink(source, width, height) {
  const scale = Math.min(1, 1600 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

async function captureScreen() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true })
  try {
    const video = Object.assign(document.createElement('video'), { srcObject: stream, muted: true })
    await video.play()
    await new Promise((r) => setTimeout(r, 300))
    return await shrink(video, video.videoWidth, video.videoHeight)
  } finally {
    stream.getTracks().forEach((t) => t.stop())
  }
}

export function Composer({ autoFocus }) {
  const { ask, stop, draft, listen, stopListening, finishTalking, hearing, mode, speaking } = useAssistant()
  const toast = useToast()
  const [text, setText] = useState('')
  const [image, setImage] = useState(null)
  const file = useRef(null)
  const busy = draft || speaking

  const submit = (e) => {
    e?.preventDefault()
    const words = text.trim() || (image ? 'What is in this image?' : '')
    if (words && ask(words, image)) {
      setText('')
      setImage(null)
    }
  }
  const pick = async (e) => {
    const chosen = e.target.files[0]
    e.target.value = ''
    if (!chosen) return
    try {
      const bitmap = await createImageBitmap(chosen)
      setImage(await shrink(bitmap, bitmap.width, bitmap.height))
    } catch {
      toast('That image could not be opened.', 'error')
    }
  }
  const share = () => captureScreen().then(setImage).catch((e) => e.name !== 'NotAllowedError' && toast('The screen could not be captured.', 'error'))

  return (
    <form onSubmit={submit} className="glass grid grid-cols-1 gap-2 rounded-3xl p-2 focus-within:border-accent">
      {image && (
        <div className="relative w-fit p-2">
          <img src={image} alt="Attached" className="max-h-32 rounded-xl" />
          <IconButton label="Remove image" look="plain" className="solid absolute -right-3 -top-2" onClick={() => setImage(null)}><X size={16} /></IconButton>
        </div>
      )}
      <div className="flex items-end gap-1">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={Math.min(6, text.split('\n').length)} autoFocus={autoFocus} aria-label="Message to Mark"
          placeholder="Message Mark" className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 outline-none placeholder:text-muted"
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), submit())} />
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
        <IconButton label="Attach an image" onClick={() => file.current.click()}><ImagePlus size={19} /></IconButton>
        {'getDisplayMedia' in (navigator.mediaDevices || {}) && <IconButton label="Show Mark a screen or window" className="max-sm:hidden" onClick={share}><MonitorUp size={19} /></IconButton>}
        <IconButton label={mode === 'off' ? 'Speak' : 'Finish speaking'} look={mode === 'off' ? 'quiet' : 'primary'}
          onClick={() => (mode === 'off' ? listen('tap') : hearing && mode === 'tap' ? finishTalking() : stopListening())}><Mic size={19} /></IconButton>
        {busy && !text.trim()
          ? <IconButton label="Stop" look="danger" onClick={stop}><Square size={16} /></IconButton>
          : <IconButton label="Send" look="primary" type="submit" disabled={!text.trim() && !image}><SendHorizontal size={18} /></IconButton>}
      </div>
    </form>
  )
}
