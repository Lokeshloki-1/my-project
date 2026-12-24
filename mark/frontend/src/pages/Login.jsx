import { useEffect, useState } from 'react'
import Orb from '../components/Orb'
import { Button, Field } from '../components/ui'
import { get } from '../lib/api'
import { useAuth } from '../lib/auth'

export default function Login() {
  const { enter } = useAuth()
  const [canRegister, setCanRegister] = useState(false)
  const [kind, setKind] = useState('login')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    get('/auth/status').then((s) => setCanRegister(s.registration_open)).catch((e) => setError(e.message))
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await enter(kind, Object.fromEntries(new FormData(e.target)))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  const joining = kind === 'register'
  return (
    <main className="mx-auto grid grid-cols-1 min-h-dvh max-w-5xl items-center gap-8 p-6 md:grid-cols-2">
      <div className="grid justify-items-center gap-2 text-center">
        <Orb className="w-52 md:w-80" />
        <h1 className="text-4xl font-semibold tracking-tight">Mark</h1>
        <p className="max-w-xs text-muted">Say it in Tamil, Tanglish or English. Mark does it, checks it, and tells you what really happened.</p>
      </div>
      <form onSubmit={submit} className="glass grid gap-4 rounded-3xl p-6 md:p-8">
        <h2 className="text-xl font-semibold">{joining ? 'Create your account' : 'Sign in'}</h2>
        {joining && <Field label="Your name" name="name" autoComplete="name" required maxLength={100} />}
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} required
          minLength={joining ? 10 : undefined} hint={joining ? 'At least 10 characters' : undefined} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button type="submit" disabled={busy}>{joining ? 'Create account' : 'Sign in'}</Button>
        {canRegister && <Button look="quiet" onClick={() => setKind(joining ? 'login' : 'register')}>{joining ? 'I already have an account' : 'Create an account'}</Button>}
      </form>
    </main>
  )
}
