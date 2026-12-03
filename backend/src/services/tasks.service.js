import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'

export async function listByAssignment(assignmentId) {
  if (!supabase) {
    const db = readDb()
    return db.tasks.filter((t) => t.assignment_id === assignmentId)
  }
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('assignment_id', assignmentId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function createTask({ assignment_id, title, assignee_name, due_date, status }) {
  if (!title?.trim()) {
    const err = new Error('Task title is required')
    err.status = 400
    throw err
  }

  if (!supabase) {
    const db = readDb()
    const task = {
      id: newId('task'),
      assignment_id,
      title: title.trim(),
      assignee_name: assignee_name?.trim() || 'Unassigned',
      status: status || 'To do',
      due_date: due_date || null,
      created_at: new Date().toISOString(),
    }
    db.tasks.push(task)
    writeDb(db)
    return task
  }

  const { data, error } = await supabase
    .from('tasks')
    .insert({
      assignment_id,
      title: title.trim(),
      assignee_name: assignee_name?.trim() || 'Unassigned',
      status: status || 'To do',
      due_date: due_date || null,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateTask(taskId, updates) {
  if (!supabase) {
    const db = readDb()
    const idx = db.tasks.findIndex((t) => t.id === taskId)
    if (idx === -1) {
      const err = new Error('Task not found')
      err.status = 404
      throw err
    }
    db.tasks[idx] = { ...db.tasks[idx], ...updates }
    writeDb(db)
    return db.tasks[idx]
  }

  const { data, error } = await supabase.from('tasks').update(updates).eq('id', taskId).select().single()
  if (error) throw error
  return data
}

export async function deleteTask(taskId) {
  if (!supabase) {
    const db = readDb()
    db.tasks = db.tasks.filter((t) => t.id !== taskId)
    writeDb(db)
    return { ok: true }
  }
  const { error } = await supabase.from('tasks').delete().eq('id', taskId)
  if (error) throw error
  return { ok: true }
}
