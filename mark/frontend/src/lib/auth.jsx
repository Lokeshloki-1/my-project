import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { hasSession, post, put, renew, session, signIn, signOut } from './api'

const Auth = createContext(null)
export const useAuth = () => useContext(Auth)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [state, setState] = useState(hasSession() ? 'loading' : 'ready') // loading | ready | offline

  const resume = useCallback(async () => {
    setState('loading')
    try {
      setUser((await renew()).user)
      setState('ready')
    } catch {
      setState(hasSession() ? 'offline' : 'ready')
    }
  }, [])

  useEffect(() => {
    session.onEnd = () => setUser(null)
    if (hasSession()) resume()
  }, [resume])

  const value = useMemo(() => ({
    user, state, resume, setUser,
    enter: async (kind, form) => {
      const data = await post(`/auth/${kind}`, form)
      signIn(data)
      setUser(data.user)
    },
    leave: async () => {
      await post('/auth/logout').catch(() => {}) // signing out here must work even when offline
      signOut()
      setUser(null)
    },
    saveSettings: async (changes) => setUser(await put('/auth/settings', { ...user.settings, ...changes })),
  }), [user, state, resume])
  return <Auth value={value}>{children}</Auth>
}
