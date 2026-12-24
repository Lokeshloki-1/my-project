import { AnimatePresence, motion } from 'framer-motion'
import { Square } from 'lucide-react'
import { useState } from 'react'
import Orb from '../components/Orb'
import { Button, Field, Page, Status, useAction } from '../components/ui'
import Waveform from '../components/Waveform'
import { useAssistant } from '../lib/assistant'
import { useAuth } from '../lib/auth'

const SAY = { idle: 'Choose how you want to talk', listening: 'I’m listening', hearing: 'Go on…', thinking: 'Working on it', speaking: 'Speaking. Talk over me to interrupt.' }
const MODES = [
  ['tap', 'Tap to talk', 'Listens for one sentence.'],
  ['conversation', 'Conversation', 'Keeps listening. Everything you say goes to Mark.'],
  ['wake', '“Hey Mark”', 'Keeps listening, but acts only after “Hey Mark”.'],
]
export const VOICES = [
  ['Female', [['marin', 'Marin'], ['coral', 'Coral'], ['sage', 'Sage'], ['shimmer', 'Shimmer']]],
  ['Male', [['cedar', 'Cedar'], ['ash', 'Ash'], ['echo', 'Echo'], ['verse', 'Verse']]],
]
export const LANGUAGES = [['auto', 'Same as I speak'], ['ta', 'தமிழ்'], ['tanglish', 'Tanglish'], ['en', 'English']]

export default function VoiceChat() {
  const { user, saveSettings } = useAuth()
  const { phase, analyser, mode, listen, stopListening, stop, messages, draft } = useAssistant()
  const [agreed, setAgreed] = useState(localStorage.getItem('mark_listen_ok') === 'yes')
  const [act, busy] = useAction()
  const last = messages.slice(-2)
  const choose = (m) => {
    if (mode === m) return stopListening()
    if (m !== 'tap' && !agreed) return undefined
    return listen(m)
  }
  return (
    <Page title="Voice chat" intro="Speak Tamil, Tanglish or English. While he keeps listening, you can also approve by saying “yes” or “no”.">
      <section className="glass grid grid-cols-1 justify-items-center gap-3 rounded-3xl p-6 text-center">
        <Orb phase={phase} analyser={analyser} className="w-64 md:w-96" />
        <Waveform analyser={analyser} active={phase !== 'idle' && phase !== 'thinking'} />
        <AnimatePresence mode="wait">
          <motion.p key={phase} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-lg" role="status">
            {phase === 'listening' && mode === 'wake' ? 'Say “Hey Mark”' : SAY[phase]}
          </motion.p>
        </AnimatePresence>
        {(draft || phase === 'speaking') && <Button look="danger" onClick={stop}><Square size={14} aria-hidden="true" /> Stop</Button>}
        <div className="mt-2 grid grid-cols-1 w-full max-w-3xl gap-3 sm:grid-cols-3">
          {MODES.map(([key, name, hint]) => (
            <button key={key} type="button" aria-pressed={mode === key} disabled={key !== 'tap' && !agreed} onClick={() => choose(key)}
              className={`rounded-2xl border p-4 text-left transition-colors ${mode === key ? 'border-accent bg-accent/10' : 'border-line hover:border-accent'}`}>
              <span className="block font-semibold">{mode === key ? `Stop: ${name}` : name}</span>
              <span className="text-sm text-muted">{hint}</span>
            </button>
          ))}
        </div>
        {!agreed && (
          <div className="grid max-w-2xl justify-items-center gap-3 rounded-2xl border border-line p-4 text-sm">
            <p>To keep listening, this page leaves your microphone on. Every sentence it hears, including other people nearby and in “Hey Mark” mode, is sent to OpenAI to be turned into text. Mark does not save the audio. It stops when you switch it off or close this tab.</p>
            <Button look="plain" onClick={() => { localStorage.setItem('mark_listen_ok', 'yes'); setAgreed(true) }}>Allow continuous listening</Button>
          </div>
        )}
      </section>
      {(last.length > 0 || draft) && (
        <section className="glass grid grid-cols-1 gap-3 rounded-3xl p-5" aria-live="polite">
          {(draft ? messages.slice(-1) : last).map((m) => (
            <div key={m.id}>
              <span className="text-xs text-muted">{m.role === 'user' ? 'You' : 'Mark'}</span>
              <p className="break-words whitespace-pre-wrap">{m.content}</p>
            </div>
          ))}
          {draft && <p>{draft.text || 'Working on it…'}</p>}
          {(draft?.tasks || last.at(-1)?.tasks || []).map((t, i) => <div key={i} className="flex items-start justify-between gap-3 text-sm"><span>{t.title}</span><Status value={t.status} /></div>)}
        </section>
      )}
      <section className="glass grid grid-cols-1 gap-4 rounded-3xl p-5 sm:grid-cols-2">
        <Field label="Voice" as="select" value={user.settings.voice} disabled={busy} onChange={(e) => act(() => saveSettings({ voice: e.target.value }))}>
          {VOICES.map(([group, list]) => <optgroup key={group} label={group}>{list.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</optgroup>)}
        </Field>
        <Field label="Mark replies in" as="select" value={user.settings.language} disabled={busy} onChange={(e) => act(() => saveSettings({ language: e.target.value }))}>
          {LANGUAGES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </Field>
      </section>
    </Page>
  )
}
