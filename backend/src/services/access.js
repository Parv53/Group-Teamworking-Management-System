import { supabase } from '../config/supabase.js'

// Crown = members.role === 'Leader' (admin privileges).
export const NO_ACCESS_MESSAGE =
  'You do not have access to do this. Only members with a crown can.'

export function httpError(status, message) {
  const err = new Error(message)
  err.status = status
  return err
}

// Loads the assignment and its members, and finds the caller's membership.
export async function getMembership(user, assignmentId) {
  if (!assignmentId) throw httpError(400, 'Assignment ID is required')

  const [{ data: assignment, error: asgErr }, { data: members, error: memErr }] = await Promise.all([
    supabase.from('assignments').select('*').eq('id', assignmentId).maybeSingle(),
    supabase.from('members').select('*').eq('assignment_id', assignmentId),
  ])
  if (asgErr) throw asgErr
  if (memErr) throw memErr
  if (!assignment) throw httpError(404, 'Assignment not found')

  const email = String(user?.email || '').trim().toLowerCase()
  const memberList = members || []
  const me = memberList.find(
    (m) => (user?.id && m.user_id === user.id) || (email && m.email?.toLowerCase() === email),
  )
  if (!me) throw httpError(403, 'You do not have access to this assignment')

  return { assignment, members: memberList, me, isAdmin: me.role === 'Leader' }
}

// Throws 403 unless the caller holds a crown in this assignment.
export async function assertAdmin(user, assignmentId) {
  const ctx = await getMembership(user, assignmentId)
  if (!ctx.isAdmin) throw httpError(403, NO_ACCESS_MESSAGE)
  return ctx
}
