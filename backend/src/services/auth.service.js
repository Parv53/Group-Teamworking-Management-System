import { supabase } from '../config/supabase.js'
import { DEMO_USER_ID, newId, readDb, writeDb } from '../config/localStore.js'

function toInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function sanitizeUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    major: user.major || 'Computer Science',
    role_label: user.role_label || 'Student',
    avatar_initials: user.avatar_initials || toInitials(user.full_name),
  }
}

export async function login({ email, password }) {
  if (!supabase) {
    const db = readDb()
    const normalized = String(email || '').trim().toLowerCase()
    const user = db.users.find((u) => u.email.toLowerCase() === normalized)
    if (!user || (password && user.password !== password)) {
      const err = new Error('Invalid email or password')
      err.status = 401
      throw err
    }
    return { user: sanitizeUser(user), token: `local:${user.id}` }
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    const err = new Error(error.message)
    err.status = 401
    throw err
  }
  return { user: data.user, token: data.session?.access_token }
}

export async function register({ full_name, email, password, major }) {
  if (!supabase) {
    const db = readDb()
    const normalized = String(email || '').trim().toLowerCase()
    if (!full_name?.trim() || !normalized || !password) {
      const err = new Error('Name, email, and password are required')
      err.status = 400
      throw err
    }
    if (db.users.some((u) => u.email.toLowerCase() === normalized)) {
      const err = new Error('An account with this email already exists')
      err.status = 409
      throw err
    }
    const newUser = {
      id: newId('user'),
      full_name: full_name.trim(),
      email: normalized,
      password,
      major: major?.trim() || 'Computer Science',
      role_label: 'Student',
      avatar_initials: toInitials(full_name),
      created_at: new Date().toISOString(),
    }
    db.users.push(newUser)
    writeDb(db)
    return { user: sanitizeUser(newUser), token: `local:${newUser.id}` }
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name, major: major || 'Computer Science' } },
  })
  if (error) {
    const err = new Error(error.message)
    err.status = 400
    throw err
  }
  return { user: data.user, token: data.session?.access_token }
}

export async function getProfile(user) {
  if (!supabase) {
    const db = readDb()
    const found = db.users.find((u) => u.id === user?.id) || db.users.find((u) => u.id === DEMO_USER_ID) || db.users[0]
    return sanitizeUser(found)
  }

  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (error || !data) {
    return {
      id: user.id,
      email: user.email,
      full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student',
      major: user.user_metadata?.major || 'Computer Science',
      role_label: 'Student',
      avatar_initials: toInitials(user.user_metadata?.full_name || user.email),
    }
  }
  return data
}

export async function updateProfile(user, updates) {
  if (!supabase) {
    const db = readDb()
    const idx = db.users.findIndex((u) => u.id === user?.id)
    if (idx === -1) {
      const err = new Error('Profile not found')
      err.status = 404
      throw err
    }
    const current = db.users[idx]
    const nextName = updates.full_name?.trim() || current.full_name
    db.users[idx] = {
      ...current,
      full_name: nextName,
      major: updates.major !== undefined ? updates.major.trim() : current.major,
      role_label: updates.role_label !== undefined ? updates.role_label.trim() : current.role_label,
      avatar_initials: toInitials(nextName),
    }
    writeDb(db)
    return sanitizeUser(db.users[idx])
  }

  const payload = {
    full_name: updates.full_name,
    major: updates.major,
    role_label: updates.role_label,
    avatar_initials: updates.full_name ? toInitials(updates.full_name) : undefined,
  }
  const { data, error } = await supabase.from('profiles').update(payload).eq('id', user.id).select().single()
  if (error) throw error
  return data
}
