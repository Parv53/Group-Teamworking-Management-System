import { supabase } from './supabase.js'

// Calls the Express backend and attaches the logged-in user's token.
// Usage: const data = await api('/assignments', { method: 'POST', body: { title: 'SE Project' } })
export async function api(path, { method = 'GET', body } = {}) {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null

  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}
