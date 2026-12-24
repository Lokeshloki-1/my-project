import { motion } from 'framer-motion'
import { useCallback, useEffect, useId, useState } from 'react'
import { useToast } from '../lib/toast'

const LOOK = {
  primary: 'bg-accent text-on-accent font-semibold',
  plain: 'glass text-text hover:border-accent',
  danger: 'border border-danger text-danger',
  quiet: 'text-muted hover:text-text',
}

export function Button({ look = 'primary', className = '', ...props }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.97 }} {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm whitespace-nowrap transition-colors ${LOOK[look]} ${className}`} />
  )
}

export function IconButton({ label, look = 'quiet', className = '', ...props }) {
  return <Button look={look} aria-label={label} title={label} className={`w-11 shrink-0 px-0! ${className}`} {...props} />
}

export function Card({ title, action, children, className = '' }) {
  return (
    <section className={`glass rounded-3xl p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Page({ title, intro, action, children }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mx-auto grid max-w-5xl grid-cols-1 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
          {intro && <p className="mt-1 text-muted">{intro}</p>}
        </div>
        {action}
      </header>
      {children}
    </motion.div>
  )
}

export function Field({ label, hint, as: Tag = 'input', children, ...props }) {
  const id = useId()
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Tag id={id} className="input" aria-describedby={hint ? `${id}h` : undefined} {...props}>{children}</Tag>
      {hint && <p id={`${id}h`} className="text-xs text-muted">{hint}</p>}
    </div>
  )
}

export function Toggle({ label, hint, checked, onChange, disabled }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div id={id}>
        <div className="font-medium">{label}</div>
        {hint && <div className="text-sm text-muted">{hint}</div>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={id} disabled={disabled} onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${checked ? 'border-accent bg-accent' : 'solid border-muted'}`}>
        <span className={`absolute left-1 top-1/2 size-4 -translate-y-1/2 rounded-full transition-transform ${checked ? 'translate-x-5.5 bg-on-accent' : 'bg-muted'}`} />
      </button>
    </div>
  )
}

export function Empty({ children }) {
  return <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-muted">{children}</p>
}

const TONE = { succeeded: 'text-accent', delivered: 'text-accent', read: 'text-accent', failed: 'text-danger', denied: 'text-muted', cancelled: 'text-muted' }
const NAME = { succeeded: 'Done', unverified: 'Not confirmed', failed: 'Failed', denied: 'Declined', cancelled: 'Stopped', running: 'Working', awaiting_approval: 'Needs approval' }
export function Status({ value }) {
  return <span className={`shrink-0 rounded-full border border-current px-2.5 py-0.5 text-xs font-medium ${TONE[value] || 'text-warn'}`}>{NAME[value] || value}</span>
}

export const when = (iso) => {
  const date = new Date(iso)
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', year, hour: 'numeric', minute: '2-digit' })
}

/** Load data for a page: {data, error, reload}. */
export function useLoad(load) {
  const [state, setState] = useState({ data: null, error: '' })
  const reload = useCallback(async () => {
    try {
      setState({ data: await load(), error: '' })
    } catch (e) {
      setState((s) => ({ ...s, error: e.message }))
    }
  }, []) // eslint-disable-line react/exhaustive-deps
  useEffect(() => { reload() }, [reload])
  return { ...state, reload }
}

export function Loaded({ data, error, reload, children }) {
  if (error && !data) return <div className="grid justify-items-center gap-3 py-8 text-center"><p className="text-danger">{error}</p><Button look="plain" onClick={reload}>Try again</Button></div>
  if (!data) return <p className="py-8 text-center text-muted">Loading…</p>
  return children(data)
}

/** Run a save or delete, showing any error. busy is true meanwhile. */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const act = async (fn, done) => {
    setBusy(true)
    try {
      await fn()
      if (done) toast(done)
      return true
    } catch (e) {
      toast(e.message, 'error')
      return false
    } finally {
      setBusy(false)
    }
  }
  return [act, busy]
}

/** A delete button that asks once more before doing it. */
export function DeleteButton({ what, onDelete, children }) {
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return undefined
    const t = setTimeout(() => setSure(false), 4000)
    return () => clearTimeout(t)
  }, [sure])
  return (
    <Button look={sure ? 'danger' : 'quiet'} aria-label={sure ? undefined : what} title={what} onClick={() => (sure ? onDelete() : setSure(true))} className={sure ? '' : 'px-3!'}>
      {sure ? 'Tap again to confirm' : children}
    </Button>
  )
}
