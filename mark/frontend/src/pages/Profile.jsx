import { LogOut } from 'lucide-react'
import { Button, Card, DeleteButton, Field, Loaded, Page, Toggle, useAction, useLoad, when } from '../components/ui'
import { del, get, patch, post } from '../lib/api'
import { useAuth } from '../lib/auth'
import { LANGUAGES, VOICES } from './VoiceChat'

const ZONES = Intl.supportedValuesOf('timeZone')
const browserName = (ua) => {
  const app = [['Edg', 'Edge'], ['Firefox', 'Firefox'], ['Chrome', 'Chrome'], ['Safari', 'Safari']].find(([k]) => ua.includes(k))?.[1] || 'Browser'
  const os = [['Android', 'Android'], ['iPhone', 'iPhone'], ['Windows', 'Windows'], ['Mac OS', 'Mac'], ['Linux', 'Linux']].find(([k]) => ua.includes(k))?.[1]
  return os ? `${app} on ${os}` : app
}

export default function Profile() {
  const { user, setUser, saveSettings, leave } = useAuth()
  const s = user.settings
  const sessions = useLoad(() => get('/auth/sessions'))
  const log = useLoad(() => get('/audit'))
  const [act, busy] = useAction()
  const zones = ZONES.includes(s.timezone) ? ZONES : [s.timezone, ...ZONES]
  const rename = (e) => {
    e.preventDefault()
    act(async () => setUser(await patch('/auth/me', { name: e.target.name.value })), 'Name saved')
  }
  const password = async (e) => {
    e.preventDefault()
    const form = e.target
    if (await act(() => post('/auth/password', Object.fromEntries(new FormData(form))), 'Password changed. Other browsers were signed out.')) {
      form.reset()
      sessions.reload()
    }
  }
  const setting = (key, label, options) => (
    <Field label={label} as="select" value={s[key]} disabled={busy} onChange={(e) => act(() => saveSettings({ [key]: e.target.value }), 'Saved')}>{options}</Field>
  )
  return (
    <Page title="Profile & security" intro={user.email} action={<Button look="plain" onClick={leave}><LogOut size={16} aria-hidden="true" /> Sign out</Button>}>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Card title="You">
          <form onSubmit={rename} className="mb-4 grid grid-cols-[1fr_auto] items-end gap-3">
            <Field label="Name" name="name" defaultValue={user.name} required maxLength={100} autoComplete="name" />
            <Button type="submit" look="plain" disabled={busy}>Save</Button>
          </form>
          <div className="grid grid-cols-1 gap-4">
            {setting('voice', 'Voice', VOICES.map(([g, l]) => <optgroup key={g} label={g}>{l.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</optgroup>))}
            {setting('language', 'Mark replies in', LANGUAGES.map(([v, n]) => <option key={v} value={v}>{n}</option>))}
            {setting('timezone', 'Time zone', zones.map((z) => <option key={z}>{z}</option>))}
            <Toggle label="Read replies aloud" checked={s.speak_replies} disabled={busy} onChange={(v) => act(() => saveSettings({ speak_replies: v }))} />
          </div>
        </Card>
        <Card title="Password">
          <form onSubmit={password} className="grid gap-4">
            <input type="email" autoComplete="username" value={user.email} readOnly hidden />
            <Field label="Current password" name="current_password" type="password" autoComplete="current-password" required />
            <Field label="New password" name="new_password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters" />
            <Button type="submit" className="w-fit" disabled={busy}>Change password</Button>
          </form>
        </Card>
      </div>
      <Card title="Signed-in browsers">
        <Loaded {...sessions}>
          {(rows) => (
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <div><div>{browserName(r.user_agent)}</div><div className="text-sm text-muted">Active {when(r.last_used_at)}</div></div>
                  {r.current ? <span className="text-sm text-accent">This browser</span> : <DeleteButton what="Sign out this browser" onDelete={() => act(async () => { await del(`/auth/sessions/${r.id}`); await sessions.reload() }, 'Signed out')}>Sign out</DeleteButton>}
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </Card>
      <Card title="Audit log" action={<Button look="quiet" onClick={log.reload}>Refresh</Button>}>
        <Loaded {...log}>
          {(rows) => (
            <ul className="max-h-96 divide-y divide-line overflow-y-auto text-sm">
              {rows.map((a) => <li key={a.id} className="grid grid-cols-1 gap-x-4 py-2 sm:grid-cols-[11rem_1fr_auto]"><code>{a.event}</code><span className="min-w-0 break-words text-muted">{[a.detail, a.ip].filter(Boolean).join(' · ')}</span><span className="text-muted">{when(a.created_at)}</span></li>)}
            </ul>
          )}
        </Loaded>
      </Card>
    </Page>
  )
}
