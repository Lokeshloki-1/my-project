import { AnimatePresence } from 'framer-motion'
import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Cursor from './components/Cursor'
import Preloader from './components/Preloader'
import Shell from './components/Shell'
import { Button } from './components/ui'
import { AssistantProvider } from './lib/assistant'
import { useAuth } from './lib/auth'
import Automation from './pages/Automation'
import Connections from './pages/Connections'
import Contacts from './pages/Contacts'
import Dashboard from './pages/Dashboard'
import History from './pages/History'
import Integrations from './pages/Integrations'
import Login from './pages/Login'
import Memory from './pages/Memory'
import Profile from './pages/Profile'
import TextChat from './pages/TextChat'
import VoiceChat from './pages/VoiceChat'

export default function App() {
  const { user, state, resume } = useAuth()
  const [intro, setIntro] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 1100)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      <Cursor />
      <AnimatePresence>{(intro || state === 'loading') && <Preloader key="intro" />}</AnimatePresence>
      {state === 'offline' && (
        <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
          <h1 className="text-2xl font-semibold">Can’t reach the Mark server</h1>
          <p className="text-muted">Check that the backend is running and that you are online.</p>
          <Button onClick={resume}>Try again</Button>
        </main>
      )}
      {state === 'ready' && !user && <Login />}
      {state === 'ready' && user && (
        <AssistantProvider>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<Dashboard />} />
              <Route path="voice" element={<VoiceChat />} />
              <Route path="chat" element={<TextChat />} />
              <Route path="connections" element={<Connections />} />
              <Route path="history" element={<History />} />
              <Route path="contacts" element={<Contacts />} />
              <Route path="automation" element={<Automation />} />
              <Route path="memory" element={<Memory />} />
              <Route path="integrations" element={<Integrations />} />
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AssistantProvider>
      )}
    </>
  )
}
