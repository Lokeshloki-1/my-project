import { useState } from 'react'
import { Button, Card, Empty, Loaded, Page, Status, useAction, useLoad, when } from '../components/ui'
import { get } from '../lib/api'
import { useLive } from '../lib/assistant'

const FILTERS = [['', 'All'], ['succeeded', 'Done'], ['unverified', 'Not confirmed'], ['failed', 'Failed'], ['denied', 'Declined'], ['cancelled', 'Stopped']]

function List({ status }) {
  const url = `/tasks?status=${status}`
  const first = useLoad(() => get(url))
  const [older, setOlder] = useState([])
  const [end, setEnd] = useState(false)
  const [act, busy] = useAction()
  useLive(['turn_done'], first.reload)
  return (
    <Loaded {...first}>
      {(rows) => {
        const all = [...rows, ...older.filter((o) => !rows.some((r) => r.id === o.id))]
        if (!all.length) return <Empty>No tasks here.</Empty>
        const more = () => act(async () => {
          const next = await get(`${url}&before=${all.at(-1).id}`)
          setOlder([...older, ...next])
          setEnd(next.length < 50)
        })
        return (
          <>
            <ul className="divide-y divide-line">
              {all.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <div className="font-medium break-words">{t.title}</div>
                    {t.result && <div className="break-words text-muted">{t.result}</div>}
                    <div className="text-xs text-muted">{when(t.created_at)}</div>
                  </div>
                  <Status value={t.status} />
                </li>
              ))}
            </ul>
            {rows.length === 50 && !end && <Button look="plain" className="mt-3" disabled={busy} onClick={more}>Show older</Button>}
          </>
        )
      }}
    </Loaded>
  )
}

export default function History() {
  const [status, setStatus] = useState('')
  return (
    <Page title="Task history" intro="Every action Mark tried. “Done” means the result was checked. “Not confirmed” means it was started, but Mark could not check it.">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
        {FILTERS.map(([v, n]) => <Button key={v} look={v === status ? 'primary' : 'plain'} aria-pressed={v === status} onClick={() => setStatus(v)}>{n}</Button>)}
      </div>
      <Card><List key={status} status={status} /></Card>
    </Page>
  )
}
