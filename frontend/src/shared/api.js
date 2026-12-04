import { supabase } from './supabase.js'

// Calls the Express backend and attaches the logged-in user's Supabase JWT.
export async function api(path, { method = 'GET', body } = {}) {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null
  const token = session?.access_token

  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  const rawText = await res.text()
  let data = {}
  try {
    data = rawText ? JSON.parse(rawText) : {}
  } catch {
    data = {}
  }

  if (!res.ok) {
    if (res.status >= 500 && !data.error) {
      throw new Error('Cannot reach backend server (http://localhost:5000). Run "npm run dev" from the project root.')
    }
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}
