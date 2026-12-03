import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'

export async function listByAssignment(assignmentId) {
  if (!supabase) {
    const db = readDb()
    return db.submission_requirements.filter((r) => r.assignment_id === assignmentId)
  }
  const { data, error } = await supabase
    .from('submission_requirements')
    .select('*')
    .eq('assignment_id', assignmentId)
    .order('updated_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function createRequirement({ assignment_id, title }) {
  if (!title?.trim()) {
    const err = new Error('Requirement title is required')
    err.status = 400
    throw err
  }
  if (!supabase) {
    const db = readDb()
    const item = {
      id: newId('req'),
      assignment_id,
      title: title.trim(),
      is_completed: false,
      file_name: null,
    }
    db.submission_requirements.push(item)
    writeDb(db)
    return item
  }

  const { data, error } = await supabase
    .from('submission_requirements')
    .insert({ assignment_id, title: title.trim(), is_completed: false })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateRequirement(reqId, updates) {
  if (!supabase) {
    const db = readDb()
    const idx = db.submission_requirements.findIndex((r) => r.id === reqId)
    if (idx === -1) {
      const err = new Error('Submission requirement not found')
      err.status = 404
      throw err
    }
    db.submission_requirements[idx] = { ...db.submission_requirements[idx], ...updates }
    writeDb(db)
    return db.submission_requirements[idx]
  }

  const { data, error } = await supabase
    .from('submission_requirements')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', reqId)
    .select()
    .single()
  if (error) throw error
  return data
}
