import { supabase } from '../config/supabase.js'
import { readDb, writeDb } from '../config/localStore.js'

export async function listForUser(userId) {
  if (!supabase) {
    const db = readDb()
    return db.notifications.filter((n) => n.user_id === userId || n.user_id === 'user-alex-morgan')
  }
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function markRead(notificationId) {
  if (!supabase) {
    const db = readDb()
    const item = db.notifications.find((n) => n.id === notificationId)
    if (item) item.is_read = true
    writeDb(db)
    return item || { ok: true }
  }
  const { data, error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function markAllRead(userId) {
  if (!supabase) {
    const db = readDb()
    db.notifications.forEach((n) => {
      if (n.user_id === userId || n.user_id === 'user-alex-morgan') n.is_read = true
    })
    writeDb(db)
    return { ok: true }
  }
  const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId)
  if (error) throw error
  return { ok: true }
}
