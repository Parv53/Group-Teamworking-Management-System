import { supabase } from '../config/supabase.js'
import { DEMO_USER_ID, readDb } from '../config/localStore.js'

// Protects a route: expects header "Authorization: Bearer <access_token>"
// Falls back to local store session when Supabase keys are not yet configured.
export async function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '').trim()

  if (!supabase) {
    const db = readDb()
    let userId = DEMO_USER_ID
    if (token && token.startsWith('local:')) {
      userId = token.slice(6)
    }
    const localUser = db.users.find((u) => u.id === userId) || db.users[0]
    if (!localUser) return res.status(401).json({ error: 'No local user found' })
    req.user = {
      id: localUser.id,
      email: localUser.email,
      user_metadata: {
        full_name: localUser.full_name,
        major: localUser.major,
        role_label: localUser.role_label,
      },
    }
    return next()
  }

  if (!token) return res.status(401).json({ error: 'No token provided' })

  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) return res.status(401).json({ error: 'Invalid token' })

  req.user = data.user
  next()
}
