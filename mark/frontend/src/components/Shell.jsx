import { AnimatePresence, motion } from 'framer-motion'
import { Brain, Contact, History, House, KeyRound, Menu, MessageSquare, Mic, Moon, Plug, SlidersHorizontal, Sun, UserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAssistant } from '../lib/assistant'
import { Approval, OpenLink } from './Prompts'
import { IconButton } from './ui'

const NAV = [
  ['/', 'Home', House], ['/voice', 'Voice chat', Mic], ['/chat', 'Text chat', MessageSquare], ['/connections', 'Connected apps', Plug],
  ['/history', 'Task history', History], ['/contacts', 'Contacts', Contact], ['/automation', 'Automation', SlidersHorizontal],
  ['/memory', 'Memory', Brain], ['/integrations', 'API integrations', KeyRound], ['/profile', 'Profile & security', UserRound],
]

function Links() {
  return (
    <nav className="grid gap-1" aria-label="Main">
      {NAV.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end={to === '/'}
          className={({ isActive }) => `relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${isActive ? 'font-semibold text-accent' : 'text-muted hover:text-text'}`}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="here" className="absolute inset-0 rounded-xl border border-line bg-accent/10" />}
              <Icon size={18} aria-hidden="true" /><span className="relative">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function ThemeButton() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme)
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <IconButton label={`Switch to ${next} mode`} onClick={() => {
      document.documentElement.dataset.theme = next
      localStorage.setItem('mark_theme', next)
      setTheme(next)
    }}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</IconButton>
  )
}

function Live() {
  const { online, agent } = useAssistant()
  return (
    <div className="grid grid-cols-1 gap-1 px-3 text-xs text-muted">
      <span className="flex items-center gap-2"><i className={`size-2 rounded-full ${online ? 'bg-accent' : 'bg-danger'}`} />{online ? 'Mark is online' : 'Reconnecting…'}</span>
      <span className="flex items-center gap-2"><i className={`size-2 rounded-full ${agent.online ? 'bg-accent' : 'bg-muted'}`} />{agent.online ? agent.name : 'No computer connected'}</span>
    </div>
  )
}

export default function Shell() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  return (
    <div className="lg:grid grid-cols-1 lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="glass sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-y-0 border-l-0 p-4 lg:flex">
        <div className="flex items-center justify-between pl-3"><span className="text-xl font-semibold tracking-tight">Mark</span><ThemeButton /></div>
        <Links />
        <div className="mt-auto"><Live /></div>
      </aside>
      <header className="glass sticky top-0 z-30 flex items-center justify-between border-x-0 border-t-0 px-3 py-2 lg:hidden">
        <IconButton label="Open menu" onClick={() => setOpen(true)}><Menu size={20} /></IconButton>
        <span className="text-lg font-semibold">Mark</span>
        <ThemeButton />
      </header>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-40 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div className="solid flex h-full w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto p-4" initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between pl-3"><span className="text-xl font-semibold">Mark</span><IconButton label="Close menu" onClick={() => setOpen(false)}><X size={20} /></IconButton></div>
              <Links />
              <div className="mt-auto pt-4"><Live /></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <main className="min-w-0 p-4 md:p-8"><Outlet /></main>
      <Approval />
      <OpenLink />
    </div>
  )
}
