// Talks to the backend, adding the access token and renewing it when it expires.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') + '/api'
const KEY = 'mark_refresh'

let access = null
let renewing = null
export const session = { onEnd: () => {} }

export const wsUrl = () => (BASE.startsWith('http') ? BASE : location.origin + BASE).replace(/^http/, 'ws') + '/ws'
export const accessToken = () => access
export const hasSession = () => !!localStorage.getItem(KEY)

export function signIn(data) {
  access = data.access_token
  if (data.refresh_token) localStorage.setItem(KEY, data.refresh_token)
}

export function signOut() {
  access = null
  localStorage.removeItem(KEY)
}

export function renew() {
  renewing ??= (async () => {
    const refresh_token = localStorage.getItem(KEY)
    if (!refresh_token) throw new Error('Please sign in.')
    const res = await fetch(`${BASE}/auth/refresh`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token }),
    })
    if (res.status === 401) {
      signOut()
      session.onEnd()
    }
    if (!res.ok) throw new Error(await problem(res))
    const data = await res.json()
    signIn(data)
    return data
  })().finally(() => { renewing = null })
  return renewing
}

async function problem(res) {
  const { detail } = await res.json().catch(() => ({}))
  if (Array.isArray(detail)) return detail.map((d) => d.msg.replace(/^Value error, /, '')).join('. ')
  return detail || `The server returned an error (${res.status}).`
}

export async function request(path, { method = 'GET', body, form, signal, raw } = {}) {
  const send = () => fetch(BASE + path, {
    method, signal, body: form || (body ? JSON.stringify(body) : undefined),
    headers: { ...(access && { Authorization: `Bearer ${access}` }), ...(body && { 'Content-Type': 'application/json' }) },
  }).catch((e) => {
    if (e.name === 'AbortError') throw e
    throw new Error('Could not reach the server. Check your connection.')
  })
  let res = await send()
  if (res.status === 401 && hasSession() && !path.startsWith('/auth/login')) {
    await renew()
    res = await send()
  }
  if (!res.ok) throw new Error(await problem(res))
  if (raw) return res
  return res.status === 204 ? null : res.json()
}

export const get = (path) => request(path)
export const post = (path, body) => request(path, { method: 'POST', body })
export const put = (path, body) => request(path, { method: 'PUT', body })
export const patch = (path, body) => request(path, { method: 'PATCH', body })
export const del = (path) => request(path, { method: 'DELETE' })
export const upload = (path, file, name) => {
  const form = new FormData()
  form.append('file', file, name || file.name)
  return request(path, { method: 'POST', form })
}
