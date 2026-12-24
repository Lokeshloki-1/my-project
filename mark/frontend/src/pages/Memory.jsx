import { FileUp, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { Button, Card, DeleteButton, Empty, Field, Loaded, Page, Toggle, useAction, useLoad } from '../components/ui'
import { del, get, post, upload } from '../lib/api'
import { useLive } from '../lib/assistant'
import { useAuth } from '../lib/auth'

export default function Memory() {
  const { user, saveSettings } = useAuth()
  const memories = useLoad(() => get('/memories'))
  const documents = useLoad(() => get('/documents'))
  const [act, busy] = useAction()
  const file = useRef(null)
  useLive(['turn_done'], memories.reload)
  const add = async (e) => {
    e.preventDefault()
    const form = e.target
    if (await act(() => post('/memories', { content: form.content.value }))) {
      form.reset()
      memories.reload()
    }
  }
  const send = async (e) => {
    const chosen = e.target.files[0]
    e.target.value = ''
    if (chosen && await act(() => upload('/documents', chosen), `${chosen.name} is ready. Ask Mark to summarise it.`)) documents.reload()
  }
  return (
    <Page title="Memory" intro="What Mark knows about you. He asks before remembering anything new.">
      <Card title="Remembered">
        <Toggle label="Use memory" hint="When off, Mark neither uses nor adds memories. Saved ones stay here." checked={user.settings.memory_enabled} disabled={busy} onChange={(v) => act(() => saveSettings({ memory_enabled: v }))} />
        <form onSubmit={add} className="my-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
          <Field label="Add something" name="content" required maxLength={500} placeholder="I prefer short answers in Tamil" />
          <Button type="submit" disabled={busy}>Remember</Button>
        </form>
        <Loaded {...memories}>
          {(rows) => (rows.length ? (
            <>
              <ul className="divide-y divide-line">
                {rows.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 break-words">{m.content}</span>
                    <DeleteButton what="Forget this" onDelete={() => act(async () => { await del(`/memories/${m.id}`); await memories.reload() })}><Trash2 size={16} /></DeleteButton>
                  </li>
                ))}
              </ul>
              <DeleteButton what="Forget everything" onDelete={() => act(async () => { await del('/memories'); await memories.reload() }, 'All memories deleted')}>Forget everything</DeleteButton>
            </>
          ) : <Empty>Nothing remembered yet.</Empty>)}
        </Loaded>
      </Card>
      <Card title="Documents" action={<><input ref={file} type="file" hidden accept=".pdf,.docx,.txt,.md,.csv,.json,.log,.html,.xml" onChange={send} /><Button look="plain" disabled={busy} onClick={() => file.current.click()}><FileUp size={16} aria-hidden="true" /> {busy ? 'Working…' : 'Upload'}</Button></>}>
        <Loaded {...documents}>
          {(rows) => (rows.length ? (
            <ul className="divide-y divide-line">
              {rows.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0"><div className="truncate">{d.name}</div><div className="text-sm text-muted">{d.characters.toLocaleString()} characters of text</div></div>
                  <DeleteButton what={`Delete ${d.name}`} onDelete={() => act(async () => { await del(`/documents/${d.id}`); await documents.reload() })}><Trash2 size={16} /></DeleteButton>
                </li>
              ))}
            </ul>
          ) : <Empty>Upload a PDF, Word or text file, then ask Mark about it.</Empty>)}
        </Loaded>
      </Card>
    </Page>
  )
}
