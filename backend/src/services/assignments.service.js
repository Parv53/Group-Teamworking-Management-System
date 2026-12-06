import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'
import {
  notifyAssignmentDueSoonIfNeeded,
  notifyMemberJoined,
} from './notifications.service.js'

const COLORS = ['coral', 'blue', 'violet', 'green']

function formatDueLabel(dueDate, status) {
  if (!dueDate) return status === 'Completed' ? 'Submitted' : 'No due date'
  const date = new Date(dueDate + 'T00:00:00')
  if (Number.isNaN(date.getTime())) return dueDate
  const short = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return status === 'Completed' ? `Submitted ${short}` : `Due ${short}`
}

function toInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export async function listSubjects(userId) {
  if (!supabase) {
    const db = readDb()
    return db.subjects.map((subject) => {
      const subjectAssignments = db.assignments.filter((a) => a.subject_id === subject.id)
      const dueSoon = subjectAssignments.filter((a) => a.status !== 'Completed').length
      return {
        ...subject,
        assignments_count: subjectAssignments.length,
        dueSoon,
      }
    })
  }

  const { data: subjects, error } = await supabase
    .from('subjects')
    .select('*, assignments(id, status)')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (subjects || []).map((s) => ({
    ...s,
    assignments_count: s.assignments?.length || 0,
    dueSoon: (s.assignments || []).filter((a) => a.status !== 'Completed').length,
  }))
}

export async function createSubject(userId, { name, code }) {
  if (!name?.trim()) {
    const err = new Error('Subject name is required')
    err.status = 400
    throw err
  }

  if (!supabase) {
    const db = readDb()
    const subject = {
      id: newId('subj'),
      owner_id: userId,
      name: name.trim(),
      code: code?.trim() || 'New subject',
      color: COLORS[db.subjects.length % COLORS.length],
      created_at: new Date().toISOString(),
    }
    db.subjects.push(subject)
    writeDb(db)
    return { ...subject, assignments_count: 0, dueSoon: 0 }
  }

  const { data, error } = await supabase
    .from('subjects')
    .insert({
      owner_id: userId,
      name: name.trim(),
      code: code?.trim() || 'New subject',
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    })
    .select()
    .single()
  if (error) throw error
  return { ...data, assignments_count: 0, dueSoon: 0 }
}

export async function listAssignments(userId, { subjectId } = {}) {
  if (!supabase) {
    const db = readDb()
    let items = db.assignments
    if (subjectId) {
      items = items.filter((a) => a.subject_id === subjectId)
    }
    return items.map((assignment) => {
      const members = db.members.filter((m) => m.assignment_id === assignment.id)
      const myMember = members.find((m) => m.user_id === userId)
      const subject = db.subjects.find((s) => s.id === assignment.subject_id)
      const tasks = db.tasks.filter((t) => t.assignment_id === assignment.id)
      return {
        ...assignment,
        due: assignment.due_label || formatDueLabel(assignment.due_date, assignment.status),
        subject_name: subject?.name || '',
        subject_code: subject?.code || '',
        role: myMember?.role || 'Member',
        members,
        members_count: members.length || 1,
        tasks_total: tasks.length,
        tasks_done: tasks.filter((t) => t.status === 'Done').length,
      }
    })
  }

  let query = supabase
    .from('assignments')
    .select('*, subjects(name, code), members(*), tasks(id, status)')
    .order('created_at', { ascending: true })
  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query
  if (error) throw error
  return (data || []).map((a) => {
    const myMember = (a.members || []).find((m) => m.user_id === userId)
    return {
      ...a,
      due: a.due_label || formatDueLabel(a.due_date, a.status),
      subject_name: a.subjects?.name || '',
      subject_code: a.subjects?.code || '',
      role: myMember?.role || 'Member',
      members_count: a.members?.length || 1,
      tasks_total: a.tasks?.length || 0,
      tasks_done: (a.tasks || []).filter((t) => t.status === 'Done').length,
    }
  })
}

export async function getAssignmentById(userId, assignmentId) {
  if (!supabase) {
    const db = readDb()
    const assignment = db.assignments.find((a) => a.id === assignmentId)
    if (!assignment) {
      const err = new Error('Assignment not found')
      err.status = 404
      throw err
    }
    const subject = db.subjects.find((s) => s.id === assignment.subject_id)
    const members = db.members.filter((m) => m.assignment_id === assignment.id)
    const myMember = members.find((m) => m.user_id === userId)
    return {
      ...assignment,
      due: assignment.due_label || formatDueLabel(assignment.due_date, assignment.status),
      subject_name: subject?.name || '',
      subject_code: subject?.code || '',
      role: myMember?.role || 'Member',
      members,
    }
  }

  const { data, error } = await supabase
    .from('assignments')
    .select('*, subjects(name, code), members(*)')
    .eq('id', assignmentId)
    .single()
  if (error || !data) {
    const err = new Error('Assignment not found')
    err.status = 404
    throw err
  }
  const myMember = (data.members || []).find((m) => m.user_id === userId)
  return {
    ...data,
    due: data.due_label || formatDueLabel(data.due_date, data.status),
    subject_name: data.subjects?.name || '',
    subject_code: data.subjects?.code || '',
    role: myMember?.role || 'Member',
  }
}

export async function createAssignment(user, { subject_id, title, description, due_date, status }) {
  if (!title?.trim()) {
    const err = new Error('Assignment title is required')
    err.status = 400
    throw err
  }

  const chosenStatus = status || 'In progress'
  const dueLabel = formatDueLabel(due_date, chosenStatus)
  const fullName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student'

  if (!supabase) {
    const db = readDb()
    const assignmentId = newId('asg')
    const assignment = {
      id: assignmentId,
      subject_id: subject_id || db.subjects[0]?.id,
      title: title.trim(),
      description: description?.trim() || '',
      due_date: due_date || null,
      due_label: dueLabel,
      status: chosenStatus,
      created_by: user.id,
      created_at: new Date().toISOString(),
    }
    db.assignments.push(assignment)
    db.members.push({
      id: newId('mem'),
      assignment_id: assignmentId,
      user_id: user.id,
      name: fullName,
      email: user.email,
      initials: toInitials(fullName),
      role: 'Leader',
    })
    db.submodules.push({
      id: newId('sub'),
      assignment_id: assignmentId,
      name: 'General Planning',
      description: 'Kickoff discussion and task coordination',
      created_at: new Date().toISOString(),
    })
    writeDb(db)
    await notifyAssignmentDueSoonIfNeeded({ assignment }).catch(console.error)
    return getAssignmentById(user.id, assignmentId)
  }

  const { data, error } = await supabase
    .from('assignments')
    .insert({
      subject_id,
      title: title.trim(),
      description: description?.trim() || '',
      due_date: due_date || null,
      due_label: dueLabel,
      status: chosenStatus,
      created_by: user.id,
    })
    .select()
    .single()
  if (error) throw error

  await supabase.from('members').insert({
    assignment_id: data.id,
    user_id: user.id,
    name: fullName,
    email: user.email,
    initials: toInitials(fullName),
    role: 'Leader',
  })

  await supabase.from('submodules').insert({
    assignment_id: data.id,
    name: 'General Planning',
    description: 'Kickoff discussion and task coordination',
    created_by: user.id,
  })

  await notifyAssignmentDueSoonIfNeeded({ assignment: data }).catch(console.error)

  return getAssignmentById(user.id, data.id)
}

export async function updateAssignment(userId, assignmentId, updates) {
  if (!supabase) {
    const db = readDb()
    const idx = db.assignments.findIndex((a) => a.id === assignmentId)
    if (idx === -1) {
      const err = new Error('Assignment not found')
      err.status = 404
      throw err
    }
    const current = db.assignments[idx]
    const nextStatus = updates.status || current.status
    const nextDueDate = updates.due_date !== undefined ? updates.due_date : current.due_date
    const nextSubjectId = updates.subject_id || current.subject_id
    db.assignments[idx] = {
      ...current,
      subject_id: nextSubjectId,
      title: updates.title?.trim() || current.title,
      description: updates.description !== undefined ? updates.description : current.description,
      status: nextStatus,
      due_date: nextDueDate,
      due_label: formatDueLabel(nextDueDate, nextStatus),
    }
    writeDb(db)
    const updated = db.assignments[idx]
    const wasDone = current.status === 'Completed' || current.status === 'Submitted'
    const isNowActive = updated.status !== 'Completed' && updated.status !== 'Submitted'
    if (updated.due_date !== current.due_date || (wasDone && isNowActive)) {
      await notifyAssignmentDueSoonIfNeeded({ assignment: updated, force: true }).catch(console.error)
    }
    return getAssignmentById(userId, assignmentId)
  }

  const { data: previous } = await supabase
    .from('assignments')
    .select('status, due_date')
    .eq('id', assignmentId)
    .maybeSingle()

  const payload = {}
  if (updates.subject_id !== undefined) payload.subject_id = updates.subject_id
  if (updates.title !== undefined) payload.title = updates.title
  if (updates.description !== undefined) payload.description = updates.description
  if (updates.status !== undefined) payload.status = updates.status
  if (updates.due_date !== undefined) payload.due_date = updates.due_date
  const { data: updated, error } = await supabase
    .from('assignments')
    .update(payload)
    .eq('id', assignmentId)
    .select()
    .single()
  if (error) throw error

  if (updated) {
    const wasDone = previous?.status === 'Completed' || previous?.status === 'Submitted'
    const isNowActive = updated.status !== 'Completed' && updated.status !== 'Submitted'
    if (updated.due_date !== previous?.due_date || (wasDone && isNowActive)) {
      await notifyAssignmentDueSoonIfNeeded({ assignment: updated, force: true }).catch(console.error)
    }
  }

  return getAssignmentById(userId, assignmentId)
}

export async function deleteAssignment(userId, assignmentId) {
  if (!supabase) {
    const db = readDb()
    const exists = db.assignments.some((a) => a.id === assignmentId)
    if (!exists) {
      const err = new Error('Assignment not found')
      err.status = 404
      throw err
    }
    const subIds = new Set(
      db.submodules.filter((s) => s.assignment_id === assignmentId).map((s) => s.id),
    )
    db.assignments = db.assignments.filter((a) => a.id !== assignmentId)
    db.members = db.members.filter((m) => m.assignment_id !== assignmentId)
    db.tasks = db.tasks.filter((t) => t.assignment_id !== assignmentId)
    db.submission_requirements = db.submission_requirements.filter(
      (r) => r.assignment_id !== assignmentId,
    )
    db.submodules = db.submodules.filter((s) => s.assignment_id !== assignmentId)
    db.messages = db.messages.filter((m) => !subIds.has(m.submodule_id))
    writeDb(db)
    return { ok: true }
  }

  const { error } = await supabase.from('assignments').delete().eq('id', assignmentId)
  if (error) throw error
  return { ok: true }
}

export async function inviteMember(user, assignmentId, { name, email, role }) {
  if (!name?.trim() && !email?.trim()) {
    const err = new Error('Member name or email is required')
    err.status = 400
    throw err
  }
  const displayName = name?.trim() || email.split('@')[0]
  const memberRole = role === 'Leader' ? 'Leader' : 'Member'

  if (!supabase) {
    const db = readDb()
    const exists = db.members.find(
      (m) => m.assignment_id === assignmentId && email && m.email?.toLowerCase() === email.trim().toLowerCase(),
    )
    if (exists) {
      const err = new Error('Member already in this assignment')
      err.status = 409
      throw err
    }
    const member = {
      id: newId('mem'),
      assignment_id: assignmentId,
      user_id: null,
      name: displayName,
      email: email?.trim() || `${displayName.toLowerCase().replace(/\s+/g, '.')}@university.edu`,
      initials: toInitials(displayName),
      role: memberRole,
    }
    db.members.push(member)
    writeDb(db)
    return member
  }

  const { data, error } = await supabase
    .from('members')
    .insert({
      assignment_id: assignmentId,
      name: displayName,
      email: email?.trim() || null,
      initials: toInitials(displayName),
      role: memberRole,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function joinAssignment(user, assignmentId) {
  const fullName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student'
  const userEmail = user.email?.trim().toLowerCase() || ''

  if (!supabase) {
    const db = readDb()
    const assignment = db.assignments.find((a) => a.id === assignmentId)
    if (!assignment) {
      const err = new Error('Assignment not found')
      err.status = 404
      throw err
    }
    const exists = db.members.find(
      (m) =>
        m.assignment_id === assignmentId &&
        (m.user_id === user.id || (userEmail && m.email?.toLowerCase() === userEmail)),
    )
    if (exists) {
      if (!exists.user_id) {
        exists.user_id = user.id
        writeDb(db)
      }
      return { assignment: await getAssignmentById(user.id, assignmentId), alreadyMember: true }
    }
    db.members.push({
      id: newId('mem'),
      assignment_id: assignmentId,
      user_id: user.id,
      name: fullName,
      email: user.email || '',
      initials: toInitials(fullName),
      role: 'Member',
    })
    writeDb(db)
    await notifyMemberJoined({
      assignmentId,
      joinedUserId: user.id,
      joinedName: fullName,
    }).catch(console.error)
    await notifyAssignmentDueSoonIfNeeded({ assignment }).catch(console.error)
    return { assignment: await getAssignmentById(user.id, assignmentId), alreadyMember: false }
  }

  const assignment = await getAssignmentById(user.id, assignmentId)
  const exists = (assignment.members || []).find(
    (m) => m.user_id === user.id || (userEmail && m.email?.toLowerCase() === userEmail),
  )
  if (exists) {
    return { assignment, alreadyMember: true }
  }

  const { error } = await supabase.from('members').insert({
    assignment_id: assignmentId,
    user_id: user.id,
    name: fullName,
    email: user.email || null,
    initials: toInitials(fullName),
    role: 'Member',
  })
  if (error) throw error

  await notifyMemberJoined({
    assignmentId,
    joinedUserId: user.id,
    joinedName: fullName,
  }).catch(console.error)
  await notifyAssignmentDueSoonIfNeeded({ assignment }).catch(console.error)

  return { assignment: await getAssignmentById(user.id, assignmentId), alreadyMember: false }
}
