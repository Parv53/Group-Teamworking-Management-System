import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'

function toInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export async function listByAssignment(assignmentId) {
  if (!supabase) {
    const db = readDb()
    return db.submodules
      .filter((s) => s.assignment_id === assignmentId)
      .map((sub) => {
        const msgs = db.messages.filter((m) => m.submodule_id === sub.id)
        return {
          ...sub,
          message_count: msgs.length,
          last_message: msgs[msgs.length - 1] || null,
        }
      })
  }

  const { data, error } = await supabase
    .from('submodules')
    .select('*, messages(id, content, sender_name, created_at)')
    .eq('assignment_id', assignmentId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []).map((sub) => ({
    ...sub,
    message_count: sub.messages?.length || 0,
    last_message: sub.messages?.[sub.messages.length - 1] || null,
  }))
}

export async function createSubmodule(user, { assignment_id, name, description }) {
  if (!name?.trim()) {
    const err = new Error('Submodule name is required')
    err.status = 400
    throw err
  }

  if (!supabase) {
    const db = readDb()
    const sub = {
      id: newId('sub'),
      assignment_id,
      name: name.trim(),
      description: description?.trim() || '',
      created_by: user.id,
      created_at: new Date().toISOString(),
    }
    db.submodules.push(sub)
    writeDb(db)
    return { ...sub, message_count: 0, last_message: null }
  }

  const { data, error } = await supabase
    .from('submodules')
    .insert({ assignment_id, name: name.trim(), description: description?.trim() || '', created_by: user.id })
    .select()
    .single()
  if (error) throw error
  return { ...data, message_count: 0, last_message: null }
}

export async function listMessages(submoduleId) {
  if (!supabase) {
    const db = readDb()
    const submodule = db.submodules.find((s) => s.id === submoduleId)
    const messages = db.messages.filter((m) => m.submodule_id === submoduleId)
    return { submodule, messages }
  }

  const [{ data: submodule }, { data: messages, error }] = await Promise.all([
    supabase.from('submodules').select('*').eq('id', submoduleId).single(),
    supabase.from('messages').select('*').eq('submodule_id', submoduleId).order('created_at', { ascending: true }),
  ])
  if (error) throw error
  return { submodule, messages: messages || [] }
}

export async function postMessage(user, submoduleId, { content }) {
  if (!content?.trim()) {
    const err = new Error('Message content is required')
    err.status = 400
    throw err
  }
  const senderName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Alex Morgan'

  if (!supabase) {
    const db = readDb()
    const msg = {
      id: newId('msg'),
      submodule_id: submoduleId,
      sender_id: user.id,
      sender_name: senderName,
      sender_initials: toInitials(senderName),
      content: content.trim(),
      created_at: new Date().toISOString(),
    }
    db.messages.push(msg)
    writeDb(db)
    return msg
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      submodule_id: submoduleId,
      sender_id: user.id,
      sender_name: senderName,
      sender_initials: toInitials(senderName),
      content: content.trim(),
    })
    .select()
    .single()
  if (error) throw error
  return data
}
