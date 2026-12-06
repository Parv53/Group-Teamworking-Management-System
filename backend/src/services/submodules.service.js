import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'
import { getMembership, httpError } from './access.js'

// ---------------------------------------------------------------------------
// Chatroom access rules
//  - Main Chatroom (and any room that is not a group room): every member.
//  - Group chatroom (room name == tag name): only members who currently hold that tag.
//  - Crown holders (Leader) can enter every chatroom, including ones created later,
//    so newly promoted leaders are "added" to all chatrooms automatically.
// Access is computed from the member's CURRENT tag on every request, so changing a tag
// instantly removes the old group room and grants the new one.
// ---------------------------------------------------------------------------
const MAIN_ROOM_NAMES = new Set(['main chatroom', 'general planning'])
const normName = (name) => String(name || '').trim().toLowerCase()

async function loadAssignmentTags(assignmentId) {
  const { data, error } = await supabase
    .from('member_tags')
    .select('id, name, color')
    .eq('assignment_id', assignmentId)
  if (error) throw error
  return data || []
}

function findGroupTag(submodule, tags) {
  const name = normName(submodule?.name)
  if (!name || MAIN_ROOM_NAMES.has(name)) return null
  return (tags || []).find((t) => normName(t.name) === name) || null
}

export function canAccessChatroom(submodule, me, tags) {
  if (me?.role === 'Leader') return true
  const groupTag = findGroupTag(submodule, tags)
  if (!groupTag) return true
  return Boolean(me?.tag_id) && me.tag_id === groupTag.id
}

export function buildDeniedMessage(submodule, me, tags) {
  const myTag = (tags || []).find((t) => t.id === me?.tag_id)
  const target = `#${submodule?.name || 'this chatroom'}`
  if (myTag) {
    return `You are not allowed to enter ${target}. You can only chat in #${myTag.name} (your group chatroom) and the Main Chatroom.`
  }
  return `You are not allowed to enter ${target}. You can only chat in the Main Chatroom.`
}

// Throws 403 when the caller may not use this chatroom. Returns the room + membership.
export async function assertChatroomAccess(user, submoduleId) {
  const { data: submodule, error } = await supabase
    .from('submodules')
    .select('*')
    .eq('id', submoduleId)
    .maybeSingle()
  if (error) throw error
  if (!submodule) throw httpError(404, 'Chatroom not found')

  const ctx = await getMembership(user, submodule.assignment_id)
  const tags = await loadAssignmentTags(submodule.assignment_id)
  if (!canAccessChatroom(submodule, ctx.me, tags)) {
    const err = httpError(403, buildDeniedMessage(submodule, ctx.me, tags))
    err.code = 'CHATROOM_FORBIDDEN'
    throw err
  }
  return { submodule, ctx }
}

const STICKER_LABELS = {
  great_job: 'Great Job!',
  on_it: 'On It!',
  ship_it: 'Ship It!',
  need_help: 'Need Help',
  approved: 'Approved',
  coffee_break: 'Coffee Break',
  deadline_alert: 'Deadline Alert',
  big_brain: 'Big Brain',
}

function formatMessageText(content) {
  const text = String(content || '').trim()
  const match = text.match(/^\[sticker:([a-z0-9_]+)\]$/i)
  if (match) {
    const label = STICKER_LABELS[match[1].toLowerCase()] || match[1].replace(/_/g, ' ')
    return `[Sticker: ${label}]`
  }
  return text
}

function toInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function sortSubmodulesMainFirst(list) {
  return [...list].sort((a, b) => {
    const aMain = a.name?.trim().toLowerCase() === 'main chatroom'
    const bMain = b.name?.trim().toLowerCase() === 'main chatroom'
    if (aMain && !bMain) return -1
    if (!aMain && bMain) return 1
    return new Date(a.created_at || 0) - new Date(b.created_at || 0)
  })
}

export async function listByAssignment(assignmentId, user = null) {
  if (!supabase) {
    const db = readDb()
    let changed = false
    for (const sub of db.submodules) {
      if (sub.assignment_id === assignmentId && sub.name === 'General Planning') {
        sub.name = 'Main Chatroom'
        sub.description = 'Main discussion room for all members'
        changed = true
      }
    }
    if (changed) writeDb(db)

    const subs = db.submodules
      .filter((s) => s.assignment_id === assignmentId)
      .map((sub) => {
        const msgs = db.messages.filter((m) => m.submodule_id === sub.id)
        const last = msgs[msgs.length - 1] || null
        return {
          ...sub,
          message_count: msgs.length,
          last_message: last ? { ...last, content: formatMessageText(last.content) } : null,
        }
      })
    return sortSubmodulesMainFirst(subs)
  }

  const [{ data, error }, { data: tags }] = await Promise.all([
    supabase
      .from('submodules')
      .select('*, messages(id, content, sender_name, created_at)')
      .eq('assignment_id', assignmentId)
      .order('created_at', { ascending: true }),
    supabase
      .from('member_tags')
      .select('*')
      .eq('assignment_id', assignmentId)
      .order('created_at', { ascending: true }),
  ])
  if (error) throw error

  let rows = data || []

  // Migrate any legacy "General Planning" chatroom to "Main Chatroom"
  const legacyGeneral = rows.find((s) => s.name?.trim().toLowerCase() === 'general planning')
  const hasMain = rows.some((s) => s.name?.trim().toLowerCase() === 'main chatroom')
  if (legacyGeneral && !hasMain) {
    const { data: renamed } = await supabase
      .from('submodules')
      .update({
        name: 'Main Chatroom',
        description: 'Main discussion room for all members',
      })
      .eq('id', legacyGeneral.id)
      .select('*, messages(id, content, sender_name, created_at)')
      .single()
    if (renamed) {
      rows = rows.map((s) => (s.id === legacyGeneral.id ? renamed : s))
    }
  } else if (!legacyGeneral && !hasMain) {
    const { data: createdMain, error: mainErr } = await supabase
      .from('submodules')
      .insert({
        assignment_id: assignmentId,
        name: 'Main Chatroom',
        description: 'Main discussion room for all members',
      })
      .select('*, messages(id, content, sender_name, created_at)')
      .single()
    if (mainErr) {
      console.error('Failed to auto-create Main Chatroom:', mainErr)
    } else if (createdMain) {
      rows = [createdMain, ...rows]
    }
  }

  // Ensure every existing group (tag) has a chatroom
  const existingNames = new Set(rows.map((s) => s.name?.trim().toLowerCase()))
  const missingTags = (tags || []).filter(
    (tag) => tag?.name && !existingNames.has(tag.name.trim().toLowerCase()),
  )
  if (missingTags.length > 0) {
    const payload = missingTags.map((tag) => ({
      assignment_id: assignmentId,
      name: tag.name.trim(),
      description: `Group chatroom for ${tag.name.trim()} members`,
    }))
    const { data: createdGroupSubs, error: groupSubErr } = await supabase
      .from('submodules')
      .insert(payload)
      .select('*, messages(id, content, sender_name, created_at)')
    if (groupSubErr) {
      console.error('Failed to auto-create group chatrooms:', groupSubErr)
    } else if (createdGroupSubs?.length) {
      rows = [...rows, ...createdGroupSubs]
    }
  }

  // Rooms the caller may not enter stay visible in the list but are flagged and have no preview.
  const ctx = await getMembership(user, assignmentId)
  const allTags = await loadAssignmentTags(assignmentId)

  const mapped = rows.map((sub) => {
    const sortedMsgs = [...(sub.messages || [])].sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at),
    )
    const last = sortedMsgs[sortedMsgs.length - 1] || null
    const allowed = canAccessChatroom(sub, ctx.me, allTags)
    const { messages: _hidden, ...rest } = sub
    return {
      ...rest,
      can_access: allowed,
      deny_message: allowed ? null : buildDeniedMessage(sub, ctx.me, allTags),
      message_count: allowed ? sortedMsgs.length : 0,
      last_message: allowed && last ? { ...last, content: formatMessageText(last.content) } : null,
    }
  })

  return sortSubmodulesMainFirst(mapped)
}

export async function createSubmodule(user, { assignment_id, name, description }) {
  await getMembership(user, assignment_id)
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
  const senderName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student'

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

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one',
  'our', 'out', 'has', 'have', 'been', 'will', 'with', 'this', 'that', 'from', 'they', 'what',
  'when', 'where', 'which', 'their', 'there', 'about', 'would', 'could', 'should', 'into',
  'just', 'like', 'make', 'more', 'some', 'than', 'them', 'then', 'very', 'well', 'also',
  'okay', 'yeah', 'sure', 'guys', 'team', 'hello', 'hey', 'hi', 'good', 'thanks', 'thank',
])

function buildLocalChatSummary({ submodule, messages }) {
  const name = submodule?.name || 'Chatroom'
  if (!messages.length) {
    return {
      source: 'built-in',
      overview: `No messages have been posted in #${name} yet.`,
      highlights: [],
      actionItems: [],
      openQuestions: [],
      topics: [],
      participants: [],
      messageCount: 0,
    }
  }

  const participantCounts = new Map()
  const keywordCounts = new Map()
  const actionItems = []
  const openQuestions = []
  const highlightCandidates = []

  const actionPattern =
    /\b(will|let's|lets|need to|needs to|should|must|todo|to-do|task|assign|due|deadline|submit|upload|finish|complete|handle|work on|prepare|review|update|fix|send|create|make sure)\b/i

  for (const msg of messages) {
    const sender = msg.sender_name || 'Member'
    participantCounts.set(sender, (participantCounts.get(sender) || 0) + 1)

    const text = formatMessageText(msg.content)
    const isSticker = /^\[Sticker:/i.test(text)
    if (isSticker) continue

    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))

    for (const w of words) {
      keywordCounts.set(w, (keywordCounts.get(w) || 0) + 1)
    }

    if (text.includes('?') && openQuestions.length < 5) {
      openQuestions.push(`${sender}: ${text}`)
    }

    if (actionPattern.test(text) && actionItems.length < 5) {
      actionItems.push(`${sender}: ${text}`)
    }

    if (text.length >= 18) {
      highlightCandidates.push({ sender, text, score: Math.min(text.length, 160) })
    }
  }

  const participants = [...participantCounts.entries()]
    .map(([participant, count]) => ({ name: participant, count }))
    .sort((a, b) => b.count - a.count)

  const topics = [...keywordCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word)

  const highlights = [...highlightCandidates]
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((h) => `${h.sender}: ${h.text}`)

  const firstDate = new Date(messages[0].created_at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
  const lastDate = new Date(messages[messages.length - 1].created_at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
  const dateSpan = firstDate === lastDate ? `on ${firstDate}` : `from ${firstDate} to ${lastDate}`
  const topicText = topics.length > 0 ? ` Key topics include ${topics.slice(0, 4).join(', ')}.` : ''

  return {
    source: 'built-in',
    overview: `${messages.length} ${messages.length === 1 ? 'message' : 'messages'} exchanged by ${participants.length} ${participants.length === 1 ? 'member' : 'members'} in #${name} ${dateSpan}.${topicText}`,
    highlights,
    actionItems,
    openQuestions,
    topics,
    participants,
    messageCount: messages.length,
  }
}

async function generateGeminiSummary({ submodule, messages, fallback }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey || messages.length === 0) return null

  const transcript = messages
    .slice(-80)
    .map((m) => `${m.sender_name || 'Member'}: ${formatMessageText(m.content)}`)
    .join('\n')

  const prompt = [
    `Summarize the following team chatroom ("#${submodule?.name || 'Chatroom'}") concisely.`,
    `Return ONLY valid JSON with keys:`,
    `{ "overview": string, "highlights": string[], "actionItems": string[], "openQuestions": string[] }`,
    `Keep each item brief and grounded strictly in the messages below:`,
    transcript,
  ].join('\n\n')

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      },
    )
    if (!res.ok) return null
    const json = await res.json()
    const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return {
      source: 'gemini',
      overview: parsed.overview || fallback.overview,
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 5) : fallback.highlights,
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.slice(0, 5) : fallback.actionItems,
      openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions.slice(0, 5) : fallback.openQuestions,
      topics: fallback.topics,
      participants: fallback.participants,
      messageCount: fallback.messageCount,
    }
  } catch {
    return null
  }
}

export async function summarizeChatroom(submoduleId) {
  const { submodule, messages } = await listMessages(submoduleId)
  if (!submodule) {
    const err = new Error('Chatroom not found')
    err.status = 404
    throw err
  }

  const fallback = buildLocalChatSummary({ submodule, messages })
  const aiResult = await generateGeminiSummary({ submodule, messages, fallback })
  return aiResult || fallback
}
