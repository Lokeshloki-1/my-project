import { MonitorSmartphone, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, DeleteButton, Empty, Field, Loaded, Page, Status, useAction, useLoad, when } from '../components/ui'
import { del, get, post } from '../lib/api'
import { useLive } from '../lib/assistant'

const CAN = { browser: 'Web pages', screenshot: 'Screenshots', input: 'Mouse and keyboard', apps: 'Applications', files: 'Files' }
const SERVER = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export function Copy({ children }) {
  const [act] = useAction()
  return (
    <div className="flex items-center gap-2 rounded-xl border border-line p-1 pl-3">
      <code className="min-w-0 flex-1 text-sm break-all">{children}</code>
      <Button look="quiet" onClick={() => act(() => navigator.clipboard.writeText(children), 'Copied')}>Copy</Button>
    </div>
  )
}

export default function Connections() {
  const devices = useLoad(() => get('/devices'))
  const apps = useLoad(() => get('/integrations'))
  const messages = useLoad(() => get('/messages'))
  const calls = useLoad(() => get('/calls'))
  const [paired, setPaired] = useState(null)
  const [act, busy] = useAction()
  useLive(['agent'], devices.reload)
  useLive(['channel_message', 'turn_done'], messages.reload)
  useLive(['call'], calls.reload)
  useLive(['integrations_changed'], apps.reload)
  const pair = async (e) => {
    e.preventDefault()
    const form = e.target
    await act(async () => setPaired(await post('/devices', { name: form.name.value })))
    form.reset()
    devices.reload()
  }
  return (
    <Page title="Connected apps" intro="Your computers and accounts, and what has come in and gone out through them.">
      <Card title="Computers">
        <p className="mb-4 text-muted">A website can’t control your computer by itself. Install the Mark desktop agent on it, pair it here, and choose on that computer what Mark may do.</p>
        <form onSubmit={pair} className="mb-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
          <Field label="Computer name" name="name" required maxLength={100} placeholder="Office laptop" />
          <Button type="submit" disabled={busy}>Pair a computer</Button>
        </form>
        {paired && (
          <div className="mb-4 grid gap-3 rounded-2xl border border-accent p-4">
            <p><strong>Pairing code for {paired.name}.</strong> It is shown only once. Anyone who has it can pose as this computer.</p>
            <Copy>{paired.token}</Copy>
            <p className="text-sm text-muted">On that computer, inside the <code>agent</code> folder, run this and paste the code when asked:</p>
            <Copy>{`python -m mark_agent pair --server ${SERVER}`}</Copy>
            <Copy>python -m mark_agent run</Copy>
            <Button look="plain" className="w-fit" onClick={() => setPaired(null)}>I’ve copied it</Button>
          </div>
        )}
        <Loaded {...devices}>
          {(rows) => (rows.length ? (
            <ul className="divide-y divide-line">
              {rows.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-4 py-3">
                  <MonitorSmartphone className={d.online ? 'text-accent' : 'text-muted'} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium break-words">{d.name}</div>
                    <div className="text-sm text-muted">{d.online ? `Online · ${d.platform}` : d.last_seen_at ? `Last seen ${when(d.last_seen_at)}` : 'Never connected'}</div>
                    {d.last_seen_at && <div className="text-sm text-muted">Allowed: {Object.entries(CAN).filter(([k]) => d.permissions[k]).map(([, n]) => n).join(', ') || 'nothing'}</div>}
                  </div>
                  <DeleteButton what={`Remove ${d.name}`} onDelete={() => act(async () => { await del(`/devices/${d.id}`); await devices.reload() }, 'Computer removed')}><Trash2 size={16} /></DeleteButton>
                </li>
              ))}
            </ul>
          ) : <Empty>No computers paired yet.</Empty>)}
        </Loaded>
      </Card>
      <Card title="Accounts" action={<Link to="/integrations" className="text-sm text-accent">Set up</Link>}>
        <Loaded {...apps}>
          {(a) => (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[['openai', 'OpenAI'], ['google', 'Gmail and Calendar'], ['whatsapp', 'WhatsApp Business'], ['telegram', 'Telegram bot'], ['twilio', 'Phone calls (Twilio)']].map(([k, n]) => (
                <li key={k} className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
                  <div className="min-w-0"><div className="font-medium">{n}</div><div className="truncate text-sm text-muted">{a[k].account || 'Not connected'}</div></div>
                  <i className={`size-2.5 shrink-0 rounded-full ${a[k].connected ? 'bg-accent' : 'bg-muted'}`} aria-hidden="true" />
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </Card>
      <Card title="Messages">
        <Loaded {...messages}>
          {(rows) => (rows.length ? (
            <ul className="max-h-96 divide-y divide-line overflow-y-auto">
              {rows.map((m) => (
                <li key={m.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
                    <span>{m.channel === 'whatsapp' ? 'WhatsApp' : 'Telegram'} {m.direction === 'in' ? 'from' : 'to'} <strong className="text-text">{m.peer_name || m.peer}</strong>{m.channel === 'telegram' && ` · chat ID ${m.peer}`} · {when(m.created_at)}</span>
                    {m.direction === 'out' && <Status value={m.status} />}
                  </div>
                  <p className="break-words whitespace-pre-wrap">{m.body}</p>
                  {m.error && <p className="text-sm text-danger">{m.error}</p>}
                </li>
              ))}
            </ul>
          ) : <Empty>Messages to and from your WhatsApp Business number and Telegram bot appear here.</Empty>)}
        </Loaded>
      </Card>
      <Card title="AI calls">
        <Loaded {...calls}>
          {(rows) => (rows.length ? (
            <ul className="divide-y divide-line">
              {rows.map((c) => (
                <li key={c.id} className="grid gap-1 py-3">
                  <div className="flex items-center justify-between gap-3"><span>{c.direction === 'in' ? 'From' : 'To'} <strong>{c.peer_name || c.peer}</strong> <span className="text-sm text-muted">{when(c.created_at)}</span></span><Status value={c.status} /></div>
                  <p className="text-sm break-words text-muted">{c.purpose}</p>
                  {c.transcript.length > 0 && <details><summary className="text-sm text-accent">Transcript</summary>{c.transcript.map((t, i) => <p key={i} className="mt-1 text-sm break-words"><strong>{t.who}:</strong> {t.text}</p>)}</details>}
                </li>
              ))}
            </ul>
          ) : <Empty>Calls Mark makes or answers through Twilio appear here.</Empty>)}
        </Loaded>
      </Card>
    </Page>
  )
}
