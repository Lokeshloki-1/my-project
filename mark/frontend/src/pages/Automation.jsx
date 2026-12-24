import { Trash2 } from 'lucide-react'
import { Button, Card, DeleteButton, Empty, Field, Loaded, Page, Toggle, useAction, useLoad, when } from '../components/ui'
import { del, get, post } from '../lib/api'
import { useLive } from '../lib/assistant'
import { useAuth } from '../lib/auth'

const TOOLS = [
  ['web_search', 'Web research'], ['desktop_browser', 'Open and control web pages'], ['desktop_apps', 'Open desktop applications'],
  ['desktop_input', 'Mouse and keyboard'], ['screenshots', 'Screenshots'], ['files', 'Files and documents'], ['gmail', 'Gmail'],
  ['calendar', 'Google Calendar'], ['whatsapp', 'WhatsApp'], ['telegram', 'Telegram'], ['calls', 'Calls'], ['reminders', 'Reminders'],
]

export default function Automation() {
  const { user, saveSettings } = useAuth()
  const s = user.settings
  const [act, busy] = useAction()
  const reminders = useLoad(() => get('/reminders'))
  useLive(['reminder', 'turn_done'], reminders.reload)
  const set = (changes) => act(() => saveSettings(changes))
  const add = async (e) => {
    e.preventDefault()
    const form = e.target
    const { text, due_at } = Object.fromEntries(new FormData(form))
    if (await act(() => post('/reminders', { text, due_at: new Date(due_at).toISOString() }), 'Reminder set')) {
      form.reset()
      reminders.reload()
    }
  }
  return (
    <Page title="Automation" intro="Decide what Mark may do, and when he must ask you first.">
      <Card title="Always asks first">
        <p className="mb-2 text-muted">Sending any message or email, placing calls, inviting people, risky web buttons (send, buy, delete…), and writing, moving or deleting files always need your approval. This can’t be switched off.</p>
        <Toggle label="Ask before adding calendar events" checked={s.confirm_calendar} disabled={busy} onChange={(v) => set({ confirm_calendar: v })} />
        <Toggle label="Ask before each mouse or keyboard action" hint="Turn off only while you are watching the screen." checked={s.confirm_desktop_input} disabled={busy} onChange={(v) => set({ confirm_desktop_input: v })} />
      </Card>
      <Card title="Answering for you">
        <Toggle label="Reply to other people on Telegram" hint="Mark says he is an AI and takes a message. He shares nothing about you." checked={s.telegram_auto_reply} disabled={busy} onChange={(v) => set({ telegram_auto_reply: v })} />
        <Toggle label="Answer calls to my Twilio number" hint="Mark says he is an AI and takes a message. Twilio and OpenAI charges apply." checked={s.answer_ai_calls} disabled={busy} onChange={(v) => set({ answer_ai_calls: v })} />
      </Card>
      <Card title="Abilities">
        <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
          {TOOLS.map(([key, label]) => <Toggle key={key} label={label} checked={s.tools[key]} disabled={busy} onChange={(v) => set({ tools: { ...s.tools, [key]: v } })} />)}
        </div>
      </Card>
      <Card title="Reminders">
        <form onSubmit={add} className="mb-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto_auto]">
          <Field label="Remind me to" name="text" required maxLength={500} />
          <Field label="When" name="due_at" type="datetime-local" required />
          <Button type="submit" disabled={busy}>Add reminder</Button>
        </form>
        <Loaded {...reminders}>
          {(rows) => (rows.length ? (
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0"><div className="break-words">{r.text}</div><div className="text-sm text-muted">{when(r.due_at)}</div></div>
                  <DeleteButton what={`Delete reminder “${r.text}”`} onDelete={() => act(async () => { await del(`/reminders/${r.id}`); await reminders.reload() })}><Trash2 size={16} /></DeleteButton>
                </li>
              ))}
            </ul>
          ) : <Empty>No upcoming reminders.</Empty>)}
        </Loaded>
        <p className="mt-3 text-sm text-muted">Reminders appear in open Mark tabs, and on Telegram if you linked it.</p>
      </Card>
    </Page>
  )
}
