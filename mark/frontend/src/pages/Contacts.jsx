import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, DeleteButton, Empty, Field, IconButton, Loaded, Page, useAction, useLoad } from '../components/ui'
import { del, get, post, put } from '../lib/api'

const FIELDS = [
  ['name', 'Name', { required: true, autoFocus: true, maxLength: 120 }],
  ['phone', 'Phone / WhatsApp', { type: 'tel', placeholder: '+919876543210', hint: 'With country code' }],
  ['email', 'Email', { type: 'email' }],
  ['telegram_username', 'Telegram username', { hint: 'Opens their chat so you can call' }],
  ['telegram_chat_id', 'Telegram chat ID', { hint: 'Needed for bot messages. Shown in Connected apps after they message your bot.' }],
  ['notes', 'Notes', {}],
]

export default function Contacts() {
  const list = useLoad(() => get('/contacts'))
  const [editing, setEditing] = useState(null)
  const [query, setQuery] = useState('')
  const [act, busy] = useAction()
  const save = async (e) => {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.target))
    if (await act(() => (editing.id ? put(`/contacts/${editing.id}`, body) : post('/contacts', body)), 'Contact saved')) {
      setEditing(null)
      list.reload()
    }
  }
  return (
    <Page title="Contacts" intro="People Mark can message, email or call when you say their name."
      action={<Button onClick={() => setEditing({})}><Plus size={16} aria-hidden="true" /> Add contact</Button>}>
      {editing && (
        <Card title={editing.id ? `Edit ${editing.name}` : 'New contact'}>
          <form key={editing.id ?? 'new'} onSubmit={save} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FIELDS.map(([name, label, props]) => <Field key={name} name={name} label={label} defaultValue={editing[name] || ''} {...props} />)}
            <div className="flex gap-3 sm:col-span-2"><Button type="submit" disabled={busy}>Save contact</Button><Button look="quiet" onClick={() => setEditing(null)}>Cancel</Button></div>
          </form>
        </Card>
      )}
      <Card>
        <Loaded {...list}>
          {(rows) => {
            const shown = rows.filter((c) => `${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(query.toLowerCase()))
            if (!rows.length) return <Empty>No contacts yet. Add someone, then say “send Anand a WhatsApp message”.</Empty>
            return (
              <>
                <input className="input mb-3" type="search" placeholder="Search contacts" aria-label="Search contacts" value={query} onChange={(e) => setQuery(e.target.value)} />
                <ul className="divide-y divide-line">
                  {shown.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="font-medium break-words">{c.name}</div>
                        <div className="text-sm break-words text-muted">{[c.phone, c.email, c.telegram_username && `@${c.telegram_username}`].filter(Boolean).join(' · ') || 'No details'}</div>
                      </div>
                      <div className="flex shrink-0">
                        <IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} /></IconButton>
                        <DeleteButton what={`Delete ${c.name}`} onDelete={() => act(async () => { await del(`/contacts/${c.id}`); await list.reload() }, 'Contact deleted')}><Trash2 size={16} /></DeleteButton>
                      </div>
                    </li>
                  ))}
                </ul>
                {!shown.length && <Empty>Nobody matches “{query}”.</Empty>}
              </>
            )
          }}
        </Loaded>
      </Card>
    </Page>
  )
}
