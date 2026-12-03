import { supabase } from './supabase.js'

const TOKEN_KEY = 'syncdup_auth_token'

export function getLocalToken() {
  return localStorage.getItem(TOKEN_KEY) || 'local:user-alex-morgan'
}

export function setLocalToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

// Calls the Express backend and attaches the logged-in user's token (Supabase JWT or local session token).
export async function api(path, { method = 'GET', body } = {}) {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null
  const token = session?.access_token || getLocalToken()

  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}
