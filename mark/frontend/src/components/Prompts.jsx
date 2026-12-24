import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useAssistant } from '../lib/assistant'
import { Button } from './ui'

function Sheet({ children, label }) {
  const box = useRef(null)
  useEffect(() => {
    const before = document.activeElement
    box.current.focus() // not on "Approve", so a stray Enter can't approve
    return () => before?.focus?.()
  }, [])
  const keepInside = (e) => {
    if (e.key !== 'Tab') return
    const stops = [...box.current.querySelectorAll('button,a')]
    const edge = e.shiftKey ? stops[0] : stops.at(-1)
    if (document.activeElement === edge || document.activeElement === box.current) {
      e.preventDefault()
      ;(e.shiftKey ? stops.at(-1) : stops[0]).focus()
    }
  }
  return (
    <motion.div className="fixed inset-0 z-50 grid items-end justify-items-center bg-black/60 p-4 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div ref={box} tabIndex={-1} role="alertdialog" aria-modal="true" aria-label={label} onKeyDown={keepInside}
        className="solid grid max-h-[85dvh] w-full max-w-lg gap-5 overflow-y-auto rounded-3xl border border-accent p-6 outline-none"
        initial={{ y: 40, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 40, opacity: 0 }}>
        {children}
      </motion.div>
    </motion.div>
  )
}

function ApprovalCard({ approval, answer }) {
  const [left, setLeft] = useState(approval.seconds)
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <Sheet label={approval.title}>
      <h2 className="text-xl font-semibold">{approval.title}</h2>
      <dl className="grid gap-3">
        {approval.details.map(([name, value]) => (
          <div key={name}>
            <dt className="text-xs text-muted">{name}</dt>
            <dd className="break-words whitespace-pre-wrap">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-2 gap-3">
        <Button look="plain" onClick={() => answer(false)}>Decline</Button>
        <Button onClick={() => answer(true)}>Approve</Button>
      </div>
      <p className="text-xs text-muted">Declines by itself in {left} s.</p>
    </Sheet>
  )
}

export function Approval() {
  const { approval, answer } = useAssistant()
  return <AnimatePresence>{approval && <ApprovalCard key={approval.id} approval={approval} answer={answer} />}</AnimatePresence>
}

export function OpenLink() {
  const { link, openLink } = useAssistant()
  return (
    <AnimatePresence>
      {link && (
        <Sheet key={link.id} label={link.label}>
          <h2 className="text-xl font-semibold">{link.label}</h2>
          <p className="break-all text-muted">{link.url}</p>
          <div className="grid grid-cols-2 gap-3">
            <Button look="plain" onClick={() => openLink(false)}>Cancel</Button>
            <a href={link.url} target={link.url.startsWith('http') ? '_blank' : undefined} rel="noreferrer" onClick={() => setTimeout(() => openLink(true), 100)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent">Open</a>
          </div>
        </Sheet>
      )}
    </AnimatePresence>
  )
}
