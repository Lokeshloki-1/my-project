import { Link } from 'react-router-dom'
import { Composer, Messages } from '../components/Chat'
import Orb from '../components/Orb'
import { Card, Empty, Loaded, Page, Status, useLoad, when } from '../components/ui'
import Waveform from '../components/Waveform'
import { get } from '../lib/api'
import { useAssistant, useLive } from '../lib/assistant'
import { useAuth } from '../lib/auth'

const TRY = ['Open Instagram', 'Search Google for textile news', 'Read my latest Gmail', 'Take a screenshot', 'என்னோட தமிழ்ல பேசு']

export default function Dashboard() {
  const { user } = useAuth()
  const { phase, analyser, ask, messages, draft } = useAssistant()
  const recent = useLoad(async () => ({ tasks: (await get('/tasks')).slice(0, 5), reminders: await get('/reminders') }))
  useLive(['turn_done', 'reminder'], recent.reload)
  return (
    <Page title={`Vanakkam, ${user.name.split(' ')[0]}`}>
      <section className="grid grid-cols-1 justify-items-center gap-3 text-center">
        <Orb phase={phase} analyser={analyser} className="w-56 md:w-72" />
        <Waveform analyser={analyser} active={phase === 'hearing' || phase === 'speaking' || phase === 'listening'} />
        <div className="w-full max-w-2xl text-left"><Composer /></div>
        {!messages.length && !draft && (
          <div className="flex max-w-2xl flex-wrap justify-center gap-2">
            {TRY.map((t) => <button key={t} type="button" onClick={() => ask(t)} className="glass min-h-11 rounded-full px-4 text-sm hover:border-accent">{t}</button>)}
          </div>
        )}
      </section>
      {(messages.length > 0 || draft) && <Card title="This conversation" action={<Link className="text-sm text-accent" to="/chat">Open in text chat</Link>}><Messages /></Card>}
      <Loaded {...recent}>
        {({ tasks, reminders }) => (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Card title="Recent tasks" action={<Link className="text-sm text-accent" to="/history">See all</Link>}>
              {tasks.length ? (
                <ul className="grid grid-cols-1 gap-3">{tasks.map((t) => <li key={t.id} className="flex items-start justify-between gap-3"><span className="min-w-0 break-words">{t.title}</span><Status value={t.status} /></li>)}</ul>
              ) : <Empty>Nothing yet. Give Mark a first instruction above.</Empty>}
            </Card>
            <Card title="Reminders" action={<Link className="text-sm text-accent" to="/automation">Manage</Link>}>
              {reminders.length ? (
                <ul className="grid grid-cols-1 gap-3">{reminders.slice(0, 5).map((r) => <li key={r.id}><div className="break-words">{r.text}</div><div className="text-sm text-muted">{when(r.due_at)}</div></li>)}</ul>
              ) : <Empty>No reminders. Try “remind me to call Anand at 5”.</Empty>}
            </Card>
          </div>
        )}
      </Loaded>
    </Page>
  )
}
