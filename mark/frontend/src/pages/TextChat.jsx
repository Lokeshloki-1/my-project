import { Plus, Trash2, Volume2, VolumeX } from 'lucide-react'
import { Composer, Messages } from '../components/Chat'
import { Button, DeleteButton, IconButton, Loaded, useAction, useLoad } from '../components/ui'
import { del, get } from '../lib/api'
import { useAssistant, useLive } from '../lib/assistant'
import { useAuth } from '../lib/auth'

export default function TextChat() {
  const { user, saveSettings } = useAuth()
  const { conversationId, openChat, newChat, hush } = useAssistant()
  const chats = useLoad(() => get('/conversations'))
  const [act] = useAction()
  useLive(['turn_started', 'turn_done'], chats.reload)
  const loud = user.settings.speak_replies
  const pick = (id) => act(() => openChat(id))
  const remove = (id) => act(async () => {
    await del(`/conversations/${id}`)
    if (id === conversationId) newChat()
    await chats.reload()
  })
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 lg:h-[calc(100dvh-4rem)] lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col gap-3">
        <Button look="plain" onClick={newChat}><Plus size={16} aria-hidden="true" /> New chat</Button>
        <Loaded {...chats}>
          {(rows) => (
            <>
              <select className="input lg:hidden" aria-label="Open a chat" value={conversationId ?? ''} onChange={(e) => e.target.value && pick(+e.target.value)}>
                <option value="">Earlier chats</option>
                {rows.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <ul className="hidden min-h-0 grid-cols-1 gap-1 overflow-y-auto lg:grid lg:content-start">
                {rows.map((c) => (
                  <li key={c.id} className={`flex items-center rounded-xl ${c.id === conversationId ? 'bg-accent/10' : ''}`}>
                    <button type="button" onClick={() => pick(c.id)} className="min-h-11 min-w-0 flex-1 truncate px-3 text-left text-sm" title={c.title}>{c.title}</button>
                    <DeleteButton what={`Delete chat “${c.title}”`} onDelete={() => remove(c.id)}><Trash2 size={15} /></DeleteButton>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Loaded>
      </aside>
      <section className="glass flex min-h-[70dvh] flex-col rounded-3xl lg:min-h-0">
        <div className="flex items-center justify-between border-b border-line px-5 py-2">
          <h1 className="font-semibold">Text chat</h1>
          <IconButton label={loud ? 'Stop reading replies aloud' : 'Read replies aloud'} onClick={() => { hush(); act(() => saveSettings({ speak_replies: !loud })) }}>
            {loud ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <Messages empty={<div className="grid h-full place-content-center gap-1 text-center"><p className="text-lg font-medium">What should I do?</p><p className="text-muted">Ask a question, or give an instruction such as “Create a meeting tomorrow at 10”.</p></div>} />
        </div>
        <div className="p-3"><Composer autoFocus /></div>
      </section>
    </div>
  )
}
