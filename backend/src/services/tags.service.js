import { supabase } from '../config/supabase.js'
import { NO_ACCESS_MESSAGE, assertAdmin, getMembership, httpError } from './access.js'

const COLOR_RE = /^#[0-9a-fA-F]{6}$/
const DEFAULT_COLOR = '#2f8f83'
const MAX_NAME_LENGTH = 30

function cleanName(name) {
  const trimmed = String(name ?? '').trim()
  if (!trimmed) throw httpError(400, 'Tag name is required')
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw httpError(400, `Tag name must be ${MAX_NAME_LENGTH} characters or fewer`)
  }
  return trimmed
}

function cleanColor(color) {
  if (color === undefined || color === null || color === '') return DEFAULT_COLOR
  if (!COLOR_RE.test(color)) throw httpError(400, 'Invalid tag colour')
  return color.toLowerCase()
}

function handleDuplicate(error) {
  if (error?.code === '23505') {
    throw httpError(409, 'A tag with this name already exists in this room.')
  }
  throw error
}

async function loadTags(assignmentId) {
  const { data, error } = await supabase
    .from('member_tags')
    .select('*')
    .eq('assignment_id', assignmentId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function listTags(user, assignmentId) {
  await getMembership(user, assignmentId)
  return loadTags(assignmentId)
}

export async function createTag(user, assignmentId, { name, color }) {
  await assertAdmin(user, assignmentId)
  const tagName = cleanName(name)
  const tagColor = cleanColor(color)

  const existing = await loadTags(assignmentId)
  if (existing.some((t) => t.name.toLowerCase() === tagName.toLowerCase())) {
    throw httpError(409, 'A tag with this name already exists in this room.')
  }

  const { data, error } = await supabase
    .from('member_tags')
    .insert({ assignment_id: assignmentId, name: tagName, color: tagColor })
    .select()
    .single()
  if (error) handleDuplicate(error)
  return data
}

export async function updateTag(user, assignmentId, tagId, updates) {
  await assertAdmin(user, assignmentId)

  const existing = await loadTags(assignmentId)
  const current = existing.find((t) => t.id === tagId)
  if (!current) throw httpError(404, 'Tag not found')

  const payload = {}
  if (updates.name !== undefined) {
    payload.name = cleanName(updates.name)
    if (existing.some((t) => t.id !== tagId && t.name.toLowerCase() === payload.name.toLowerCase())) {
      throw httpError(409, 'A tag with this name already exists in this room.')
    }
  }
  if (updates.color !== undefined) payload.color = cleanColor(updates.color)
  if (Object.keys(payload).length === 0) return current

  const { data, error } = await supabase
    .from('member_tags')
    .update(payload)
    .eq('id', tagId)
    .eq('assignment_id', assignmentId)
    .select()
    .single()
  if (error) handleDuplicate(error)
  return data
}

export async function deleteTag(user, assignmentId, tagId) {
  await assertAdmin(user, assignmentId)

  const existing = await loadTags(assignmentId)
  if (!existing.some((t) => t.id === tagId)) throw httpError(404, 'Tag not found')

  // members.tag_id is ON DELETE SET NULL, so members go back to "no tag"
  const { error } = await supabase
    .from('member_tags')
    .delete()
    .eq('id', tagId)
    .eq('assignment_id', assignmentId)
  if (error) throw error
  return { ok: true }
}

// Updates one member's tag and/or crown.
//  - tag_id: only crown holders can change tags (anyone's, including their own).
//  - role:   only crown holders can give or remove a crown. The last crown cannot be removed.
export async function updateMember(user, assignmentId, memberId, { tag_id, role }) {
  const ctx = await getMembership(user, assignmentId)
  const target = ctx.members.find((m) => m.id === memberId)
  if (!target) throw httpError(404, 'Member not found')

  const payload = {}

  if (tag_id !== undefined) {
    if (!ctx.isAdmin) throw httpError(403, NO_ACCESS_MESSAGE)
    if (tag_id !== null) {
      const tags = await loadTags(assignmentId)
      if (!tags.some((t) => t.id === tag_id)) throw httpError(404, 'Tag not found')
    }
    payload.tag_id = tag_id
  }

  if (role !== undefined && role !== target.role) {
    if (role !== 'Leader' && role !== 'Member') throw httpError(400, 'Invalid role')
    if (!ctx.isAdmin) throw httpError(403, NO_ACCESS_MESSAGE)
    if (role === 'Member') {
      const crownCount = ctx.members.filter((m) => m.role === 'Leader').length
      if (crownCount <= 1) {
        throw httpError(400, 'At least one member must keep the crown.')
      }
    }
    payload.role = role
  }

  if (Object.keys(payload).length === 0) return target

  const { data, error } = await supabase
    .from('members')
    .update(payload)
    .eq('id', memberId)
    .eq('assignment_id', assignmentId)
    .select()
    .single()
  if (error) throw error
  return data
}
