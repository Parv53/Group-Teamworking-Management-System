import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/shared/api.js'
import { useAuth } from '@/shared/AuthContext.jsx'
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  AdminIcon,
  MoreVerticalIcon,
  SearchIcon,
  SmileIcon,
  SparklesIcon,
  UsersIcon,
  WheelIcon,
} from '@/shared/Icons.jsx'
import {
  CHAT_EMOJIS,
  CHAT_STICKERS,
  formatChatDateLabel,
  fuzzySearchMessages,
  fallbackMemberColor,
  getLocalDateKey,
  MEMBER_COLORS,
  parseSticker,
} from './chatUtils.js'
import { fetchGiphyGifs, hasGiphyApiKey } from '@/shared/giphy.js'
import SpinWheelModal from './SpinWheelModal.jsx'

function parseGiphyMedia(content) {
  const parsed = parseSticker(content)
  if (parsed) return parsed

  const raw = String(content || '').trim()
  for (const prefix of ['[giphy:', '[giphy-sticker:']) {
    if (raw.startsWith(prefix) && raw.endsWith(']')) {
      const inner = raw.slice(prefix.length, -1)
      const pipeIdx = inner.indexOf('|')
      const encodedUrl = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner
      const encodedTitle = pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : ''
      try {
        const url = decodeURIComponent(encodedUrl)
        const title = decodeURIComponent(encodedTitle) || 'GIF'
        if (url) return { type: 'giphy', url, title, label: title }
      } catch {
        return null
      }
    }
  }
  return null
}

export default function ChatroomPanel({
  assignmentId,
  activeChatroom,
  members = [],
  tags = [],
  tasks = [],
  onTasksChange,
  onMessagePosted,
  onAccessDenied,
}) {
  const { profile } = useAuth()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  // "Typing..." indicator
  const [typingNames, setTypingNames] = useState([])
  const lastTypingSentRef = useRef(0)

  // @mention picker
  const [mention, setMention] = useState(null) // { start, query } | null
  const [mentionIndex, setMentionIndex] = useState(0)

  // Header controls: search, members modal, three-dots menu
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [highlightedMsgId, setHighlightedMsgId] = useState(null)
  const [isMembersOpen, setIsMembersOpen] = useState(false)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const [isSpinOpen, setIsSpinOpen] = useState(false)

  // AI Summary modal
  const [isSummaryOpen, setIsSummaryOpen] = useState(false)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryData, setSummaryData] = useState(null)
  const [summaryError, setSummaryError] = useState('')
  const [summaryCopied, setSummaryCopied] = useState(false)

  // Emoji & GIF picker
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerTab, setPickerTab] = useState('emojis') // 'emojis' | 'gifs'
  const [gifQuery, setGifQuery] = useState('')
  const [giphyGifs, setGiphyGifs] = useState([])
  const [gifsLoading, setGifsLoading] = useState(false)
  const [gifsError, setGifsError] = useState('')

  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const searchInputRef = useRef(null)
  const moreMenuRef = useRef(null)
  const pickerRef = useRef(null)
  const messageRefs = useRef({})
  const highlightTimerRef = useRef(null)
  const prevChatroomIdRef = useRef(null)
  const prevMsgCountRef = useRef(0)

  const chatroomId = activeChatroom?.id

  // Keep the latest callback in a ref so polling does not restart on every parent re-render.
  const onAccessDeniedRef = useRef(onAccessDenied)
  useEffect(() => {
    onAccessDeniedRef.current = onAccessDenied
  }, [onAccessDenied])

  const matchingTag = useMemo(() => {
    if (!activeChatroom?.name) return null
    const lower = activeChatroom.name.trim().toLowerCase()
    if (lower === 'main chatroom' || lower === 'general planning') return null
    return (tags || []).find((t) => t.name?.trim().toLowerCase() === lower) || null
  }, [activeChatroom, tags])

  const chatroomMembers = useMemo(() => {
    if (!activeChatroom) return []
    if (matchingTag) {
      return (members || []).filter((m) => m.tag_id === matchingTag.id)
    }
    return members || []
  }, [activeChatroom, matchingTag, members])

  const tagById = useMemo(() => {
    const map = new Map()
    for (const t of tags || []) map.set(t.id, t)
    return map
  }, [tags])

  // Fixed colour per member (same colour in every chatroom of this team room).
  const memberColorMap = useMemo(() => {
    const keyOf = (m) => String(m.user_id || m.id || m.name || '')
    const sorted = [...(members || [])].sort((a, b) => keyOf(a).localeCompare(keyOf(b)))
    const map = new Map()
    sorted.forEach((m, i) => {
      const color = MEMBER_COLORS[i % MEMBER_COLORS.length]
      for (const k of [m.user_id, m.id]) if (k) map.set(String(k), color)
      if (m.name) map.set(m.name.trim().toLowerCase(), color)
    })
    return map
  }, [members])

  const colorFor = (...keys) => {
    for (const k of keys) {
      if (!k) continue
      const hit = memberColorMap.get(String(k)) || memberColorMap.get(String(k).trim().toLowerCase())
      if (hit) return hit
    }
    return fallbackMemberColor(keys.find(Boolean))
  }

  const myNames = useMemo(() => {
    const set = new Set()
    if (profile?.full_name) set.add(profile.full_name.trim().toLowerCase())
    for (const m of members || []) {
      const mine =
        (profile?.id && m.user_id === profile.id) ||
        (profile?.email && m.email?.toLowerCase() === profile.email.toLowerCase())
      if (mine && m.name) set.add(m.name.trim().toLowerCase())
    }
    return set
  }, [members, profile])

  const mentionRegex = useMemo(() => {
    const names = [
      ...new Set([
        ...(members || []).map((m) => m.name?.trim()).filter(Boolean),
        'everyone',
        'all',
      ]),
    ]
    names.sort((a, b) => b.length - a.length)
    const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return new RegExp(`@(${escaped.join('|')})(?![\\p{L}\\p{N}_])`, 'giu')
  }, [members])

  // Turns "@Name", "@everyone", and "@all" into highlighted mention chips inside a message.
  const renderMessageText = (text) => {
    const content = String(text || '')
    if (!mentionRegex || !content.includes('@')) return content
    const parts = []
    let last = 0
    for (const match of content.matchAll(mentionRegex)) {
      if (match.index > last) parts.push(content.slice(last, match.index))
      const name = match[1]
      const lower = name.trim().toLowerCase()
      const isBroadcast = lower === 'everyone' || lower === 'all'
      const color = isBroadcast
        ? { fg: '#0f766e', bg: '#f0fdfa', border: '#99f6e4' }
        : colorFor(name)
      const isMe = isBroadcast || myNames.has(lower)
      parts.push(
        <span
          key={`m-${match.index}`}
          className={`chat-mention ${isMe ? 'me' : ''}`}
          style={{ color: color.fg, background: color.bg, borderColor: color.border }}
        >
          @{name}
        </span>,
      )
      last = match.index + match[0].length
    }
    if (last === 0) return content
    if (last < content.length) parts.push(content.slice(last))
    return parts
  }

  const loadMessages = useCallback(async () => {
    if (!chatroomId) return
    try {
      const data = await api(`/submodules/${chatroomId}/messages`)
      setMessages(data.messages || [])
    } catch (err) {
      if (err.status === 403) {
        // Tag changed (or no access): leave this chatroom and tell the user.
        setMessages([])
        onAccessDeniedRef.current?.(err.message)
      } else {
        console.error(err)
      }
    } finally {
      setLoading(false)
    }
  }, [chatroomId])

  useEffect(() => {
    setSearchQuery('')
    setHighlightedMsgId(null)
    setPickerOpen(false)
    setMoreMenuOpen(false)
    if (!chatroomId) {
      setMessages([])
      return undefined
    }
    setLoading(true)
    loadMessages()
    const timer = window.setInterval(loadMessages, 5000)
    return () => window.clearInterval(timer)
  }, [chatroomId, loadMessages])

  // Poll who else is typing in this chatroom.
  useEffect(() => {
    setTypingNames([])
    lastTypingSentRef.current = 0
    if (!chatroomId) return undefined
    let cancelled = false
    const poll = async () => {
      try {
        const res = await api(`/submodules/${chatroomId}/typing`)
        if (!cancelled) {
          setTypingNames((prev) => {
            const next = res.typing || []
            return prev.length === next.length && prev.every((n, i) => n === next[i]) ? prev : next
          })
        }
      } catch {
        // ignore: the indicator is best-effort
      }
    }
    poll()
    const timer = window.setInterval(poll, 2000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [chatroomId])

  const typingLabel =
    typingNames.length === 0
      ? ''
      : typingNames.length === 1
        ? `${typingNames[0]} is typing…`
        : typingNames.length === 2
          ? `${typingNames[0]} and ${typingNames[1]} are typing…`
          : 'Several people are typing…'

  // Keep the bubble in view if the reader is already at the bottom of the chat.
  useEffect(() => {
    if (!typingLabel) return
    const el = bottomRef.current
    const scroller = el?.parentElement
    if (!scroller) return
    if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140) {
      el.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [typingLabel])

  useEffect(() => {
    const switchedRoom = prevChatroomIdRef.current !== chatroomId
    const addedMessage = messages.length > prevMsgCountRef.current
    if (switchedRoom || addedMessage) {
      bottomRef.current?.scrollIntoView({ behavior: switchedRoom ? 'auto' : 'smooth' })
    }
    prevChatroomIdRef.current = chatroomId
    prevMsgCountRef.current = messages.length
  }, [messages.length, chatroomId])

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 0)
    }
  }, [searchOpen])

  useEffect(() => {
    if (!moreMenuOpen && !pickerOpen) return undefined
    const handleOutside = (e) => {
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreMenuOpen(false)
      }
      if (pickerOpen && pickerRef.current && !pickerRef.current.contains(e.target)) {
        setPickerOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false)
        setPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [moreMenuOpen, pickerOpen])

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current)
    }
  }, [])

  const postChatContent = async (content) => {
    if (!String(content || '').trim() || sending || !chatroomId) return null
    setSending(true)
    try {
      const { message } = await api(`/submodules/${chatroomId}/messages`, {
        method: 'POST',
        body: { content: String(content).trim() },
      })
      setMessages((prev) => [...prev, message])
      onMessagePosted?.(chatroomId, message)
      return message
    } catch (err) {
      if (err.status === 403) onAccessDeniedRef.current?.(err.message)
      else console.error(err)
      return null
    } finally {
      setSending(false)
    }
  }

  useEffect(() => {
    if (!pickerOpen || pickerTab !== 'gifs') return undefined

    if (!hasGiphyApiKey()) {
      setGifsError('Add VITE_GIPHY_API_KEY in frontend/.env to load GIPHY GIFs.')
      setGiphyGifs([])
      return undefined
    }

    let cancelled = false
    setGifsLoading(true)
    setGifsError('')

    const timer = window.setTimeout(async () => {
      try {
        const results = await fetchGiphyGifs(gifQuery, 24)
        if (!cancelled) {
          setGiphyGifs(results)
        }
      } catch (err) {
        if (!cancelled) {
          setGifsError(err.message || 'Could not load GIPHY GIFs.')
        }
      } finally {
        if (!cancelled) {
          setGifsLoading(false)
        }
      }
    }, gifQuery.trim() ? 350 : 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [pickerOpen, pickerTab, gifQuery])

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!draft.trim() || sending || !chatroomId) return
    const msg = await postChatContent(draft)
    if (msg) {
      setDraft('')
      setMention(null)
      lastTypingSentRef.current = 0
      setPickerOpen(false)
    }
  }

  // ---------- @mention picker ----------
  const mentionCandidates = useMemo(() => {
    if (!mention) return []
    const q = mention.query.trim().toLowerCase()
    const seen = new Set()
    const list = []
    for (const m of chatroomMembers) {
      const name = m.name?.trim()
      if (!name || seen.has(name.toLowerCase())) continue
      if (q && !name.toLowerCase().includes(q)) continue
      seen.add(name.toLowerCase())
      list.push(m)
    }
    list.sort((a, b) => {
      const as = a.name.toLowerCase().startsWith(q) ? 0 : 1
      const bs = b.name.toLowerCase().startsWith(q) ? 0 : 1
      return as - bs || a.name.localeCompare(b.name)
    })
    if (!q || 'everyone'.includes(q)) {
      list.unshift({ id: '__everyone__', name: 'everyone', initials: '@' })
    }
    return list.slice(0, 6)
  }, [mention, chatroomMembers])

  const updateMention = (value, caret) => {
    const before = value.slice(0, caret)
    const match = before.match(/(^|\s)@([^@\n]{0,30})$/)
    if (!match) {
      setMention(null)
      return
    }
    setMention({ start: caret - match[2].length - 1, query: match[2] })
    setMentionIndex(0)
  }

  // Tell the server we're typing (at most once every 2.5s while the draft is non-empty).
  const notifyTyping = (value) => {
    if (!chatroomId || !value.trim()) return
    const now = Date.now()
    if (now - lastTypingSentRef.current < 2500) return
    lastTypingSentRef.current = now
    api(`/submodules/${chatroomId}/typing`, { method: 'POST' }).catch(() => { })
  }

  const handleDraftChange = (e) => {
    setDraft(e.target.value)
    notifyTyping(e.target.value)
    updateMention(e.target.value, e.target.selectionStart ?? e.target.value.length)
  }

  const selectMention = (member) => {
    if (!mention) return
    const input = inputRef.current
    const caret = input?.selectionStart ?? draft.length
    const before = draft.slice(0, mention.start)
    const insert = `@${member.name.trim()} `
    setDraft(`${before}${insert}${draft.slice(caret)}`)
    setMention(null)
    window.setTimeout(() => {
      if (!input) return
      input.focus()
      const pos = before.length + insert.length
      input.setSelectionRange(pos, pos)
    }, 0)
  }

  const handleComposerKeyDown = (e) => {
    if (mentionCandidates.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setMentionIndex((i) => (i + 1) % mentionCandidates.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setMentionIndex((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length)
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      selectMention(mentionCandidates[Math.min(mentionIndex, mentionCandidates.length - 1)])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setMention(null)
    }
  }

  const handleComposerKeyUp = (e) => {
    if (['Escape', 'ArrowUp', 'ArrowDown', 'Enter', 'Tab'].includes(e.key)) return
    updateMention(e.target.value, e.target.selectionStart ?? e.target.value.length)
  }

  const insertEmoji = (emoji) => {
    const input = inputRef.current
    if (input && typeof input.selectionStart === 'number') {
      const start = input.selectionStart
      const end = input.selectionEnd
      const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`
      setDraft(next)
      window.setTimeout(() => {
        input.focus()
        const pos = start + emoji.length
        input.setSelectionRange(pos, pos)
      }, 0)
    } else {
      setDraft((prev) => `${prev}${emoji}`)
      inputRef.current?.focus()
    }
  }

  const sendGif = async (gif) => {
    setPickerOpen(false)
    if (gif.url) {
      const payload = `[giphy:${encodeURIComponent(gif.url)}|${encodeURIComponent(
        gif.title || 'GIF',
      )}]`
      await postChatContent(payload)
      return
    }
    await postChatContent(`[sticker:${gif.id}]`)
  }

  const searchResults = useMemo(() => {
    if (!searchOpen || !searchQuery.trim()) return []
    return fuzzySearchMessages(messages, searchQuery)
  }, [messages, searchOpen, searchQuery])

  const matchedIdSet = useMemo(() => {
    return new Set(searchResults.map((r) => r.msg.id))
  }, [searchResults])

  const jumpToMessage = (msgId) => {
    const el = messageRefs.current[msgId]
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    setHighlightedMsgId(msgId)
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current)
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMsgId(null)
    }, 2200)
  }

  const openAiSummary = async () => {
    if (!chatroomId) return
    setMoreMenuOpen(false)
    setIsSummaryOpen(true)
    setSummaryLoading(true)
    setSummaryError('')
    setSummaryData(null)
    setSummaryCopied(false)

    try {
      const data = await api(`/submodules/${chatroomId}/summary`, { method: 'POST' })
      setSummaryData(data.summary)
    } catch (err) {
      setSummaryError(err.message || 'Could not generate summary.')
    } finally {
      setSummaryLoading(false)
    }
  }

  const getContributorStats = (summary) => {
    const rawParticipants = Array.isArray(summary?.participants) ? summary.participants : []
    let list = rawParticipants
      .filter((p) => p && p.name && Number(p.count) > 0)
      .map((p) => ({
        name: String(p.name).trim(),
        count: Number(p.count),
      }))

    if (list.length === 0 && Array.isArray(messages) && messages.length > 0) {
      const counts = new Map()
      for (const msg of messages) {
        const content = String(msg.content || '')
        if (
          content.startsWith('🎡 Spin the Wheel:') ||
          content.startsWith('✨ AI Summary')
        ) {
          continue
        }
        const sender = (msg.sender_name || 'Member').trim()
        counts.set(sender, (counts.get(sender) || 0) + 1)
      }
      list = Array.from(counts.entries()).map(([name, count]) => ({ name, count }))
    }

    list.sort((a, b) => b.count - a.count)
    const total = list.reduce((sum, item) => sum + item.count, 0)

    return list.map((item) => ({
      ...item,
      percentage: total > 0 ? Math.round((item.count / total) * 100) : 0,
    }))
  }

  const formatSummaryPlainText = (summary) => {
    if (!summary) return ''
    const lines = [`AI Summary for #${activeChatroom?.name || 'Chatroom'}`, '', summary.overview]
    const contributors = getContributorStats(summary)
    if (contributors.length > 0) {
      lines.push(
        '',
        'Contributions:',
        ...contributors.map(
          (c) => `• ${c.name}: ${c.count} ${c.count === 1 ? 'message' : 'messages'} (${c.percentage}%)`,
        ),
      )
    }
    return lines.join('\n')
  }

  const handleCopySummary = async () => {
    if (!summaryData) return
    try {
      await navigator.clipboard.writeText(formatSummaryPlainText(summaryData))
      setSummaryCopied(true)
      window.setTimeout(() => setSummaryCopied(false), 2000)
    } catch {
      setSummaryCopied(false)
    }
  }

  const handlePostSummaryToChat = async () => {
    if (!summaryData || sending) return
    await postChatContent(`✨ AI Summary (#${activeChatroom?.name}): ${summaryData.overview}`)
    setIsSummaryOpen(false)
  }

  const isYou = (member) =>
    Boolean(
      (profile?.id && member.user_id === profile.id) ||
      (profile?.email && member.email?.toLowerCase() === profile.email.toLowerCase()),
    )

  if (!activeChatroom) {
    return (
      <div className="panel-card">
        <div className="empty-state">No chatrooms available for this team room yet.</div>
      </div>
    )
  }

  let lastDateKey = null

  return (
    <div className="chat-layout embedded">
      <div className="chat-header">
        <div className="chat-header-title">
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            Chatroom
          </div>
          <h2 style={{ fontFamily: 'Manrope, sans-serif', fontSize: 18, color: '#1b292d' }}>
            # {activeChatroom.name}
          </h2>
        </div>

        <div className="chat-header-actions">
          <button
            type="button"
            className={`chat-icon-btn ${searchOpen ? 'active' : ''}`}
            onClick={() => {
              setSearchOpen((prev) => {
                if (prev) setSearchQuery('')
                return !prev
              })
            }}
            title="Search messages"
            aria-label="Search messages"
            aria-expanded={searchOpen}
          >
            <SearchIcon />
          </button>

          <button
            type="button"
            className="secondary-button chat-members-btn"
            onClick={() => setIsMembersOpen(true)}
          >
            <span className="meta-icon">
              <UsersIcon />
            </span>
            <span>Members</span>
            <span className="tab-count">{chatroomMembers.length}</span>
          </button>

          <div className="chat-more-wrap" ref={moreMenuRef}>
            <button
              type="button"
              className={`chat-icon-btn ${moreMenuOpen ? 'active' : ''}`}
              onClick={() => setMoreMenuOpen((prev) => !prev)}
              title="Chatroom tools"
              aria-label="Chatroom tools"
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
            >
              <MoreVerticalIcon />
            </button>

            {moreMenuOpen && (
              <div className="manage-dropdown-menu chat-more-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="manage-dropdown-item"
                  onClick={() => {
                    setMoreMenuOpen(false)
                    setIsSpinOpen(true)
                  }}
                >
                  <span className="meta-icon">
                    <WheelIcon />
                  </span>
                  <span>Spin the Wheel</span>
                </button>
                <div className="tab-dropdown-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="manage-dropdown-item"
                  onClick={openAiSummary}
                >
                  <span className="meta-icon">
                    <SparklesIcon />
                  </span>
                  <span>AI Summary</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {searchOpen && (
        <div className="chat-search-panel">
          <div className="chat-search-bar">
            <span className="chat-search-icon">
              <SearchIcon />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search messages"
            />
            {searchQuery && (
              <span className="chat-search-count">
                {searchResults.length} {searchResults.length === 1 ? 'match' : 'matches'}
              </span>
            )}
            <button
              type="button"
              className="chat-search-close"
              onClick={() => {
                setSearchOpen(false)
                setSearchQuery('')
                setHighlightedMsgId(null)
              }}
              aria-label="Close search"
            >
              <CloseIcon />
            </button>
          </div>

          {searchQuery.trim() && (
            <div className="chat-search-results">
              {searchResults.length === 0 ? (
                <div className="chat-search-empty">No matching messages found.</div>
              ) : (
                searchResults.map(({ msg, body }) => (
                  <button
                    key={msg.id}
                    type="button"
                    className="chat-search-result-item"
                    onClick={() => jumpToMessage(msg.id)}
                  >
                    <div className="chat-search-result-head">
                      <strong>{msg.sender_name || 'Member'}</strong>
                      <span>
                        {formatChatDateLabel(msg.created_at)} ·{' '}
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="chat-search-result-body">{body}</div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className="chat-messages">
        {loading && messages.length === 0 ? (
          <div className="empty-state" style={{ margin: 'auto' }}>
            Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <div className="empty-state" style={{ margin: 'auto' }}>
            No messages in #{activeChatroom.name} yet. Start the conversation below!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === profile?.id || msg.sender_name === profile?.full_name
            const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
              hour: 'numeric',
              minute: '2-digit',
            })
            const dateKey = getLocalDateKey(msg.created_at)
            const showDateDivider = dateKey !== lastDateKey
            lastDateKey = dateKey
            const sticker = parseGiphyMedia(msg.content)
            const isSearchMatch = searchQuery.trim() && matchedIdSet.has(msg.id)
            const isPulsing = highlightedMsgId === msg.id
            const isWheelAnnouncement = String(msg.content || '').startsWith('🎡 Spin the Wheel:')
            const senderColor = colorFor(msg.sender_id, msg.sender_name)

            return (
              <div key={msg.id} className="chat-message-group">
                {showDateDivider && (
                  <div className="chat-date-divider" role="separator">
                    <span>{formatChatDateLabel(msg.created_at)}</span>
                  </div>
                )}

                {isWheelAnnouncement ? (
                  <div
                    ref={(el) => {
                      if (el) messageRefs.current[msg.id] = el
                    }}
                    className={`chat-center-announcement ${isSearchMatch ? 'search-match' : ''
                      } ${isPulsing ? 'search-focus' : ''}`}
                  >
                    <span>{msg.content}</span>
                  </div>
                ) : (
                  <div
                    ref={(el) => {
                      if (el) messageRefs.current[msg.id] = el
                    }}
                    className={`chat-bubble-row ${isMine ? 'mine' : ''} ${isSearchMatch ? 'search-match' : ''
                      } ${isPulsing ? 'search-focus' : ''}`}
                  >
                    <div
                      className="chat-avatar"
                      style={
                        isMine
                          ? undefined
                          : { background: senderColor.bg, color: senderColor.fg, borderColor: senderColor.border }
                      }
                    >
                      {msg.sender_initials || 'TM'}
                    </div>
                    <div>
                      <div className="chat-meta">
                        <strong style={isMine ? undefined : { color: senderColor.fg }}>{isMine ? 'You' : msg.sender_name}</strong>
                        <span>{timeStr}</span>
                      </div>
                      {sticker ? (
                        sticker.type === 'giphy' ? (
                          <div className="chat-giphy-sticker">
                            <img
                              src={sticker.url}
                              alt={sticker.title || 'GIF'}
                              loading="lazy"
                            />
                          </div>
                        ) : (
                          <div
                            className="chat-sticker-card"
                            style={{
                              background: sticker.bg,
                              borderColor: sticker.border,
                              color: sticker.color,
                            }}
                          >
                            <span className="chat-sticker-emoji">{sticker.emoji}</span>
                            <span className="chat-sticker-label">{sticker.label}</span>
                          </div>
                        )
                      ) : (
                        <div
                          className="chat-bubble"
                          style={
                            isMine
                              ? undefined
                              : {
                                background: senderColor.bg,
                                borderLeft: `3px solid ${senderColor.fg}`,
                              }
                          }
                        >
                          {renderMessageText(msg.content)}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
        {typingLabel && (
          <div className="chat-typing" role="status" aria-live="polite">
            <div className="chat-typing-bubble" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <em>{typingLabel}</em>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form className="chat-composer" onSubmit={sendMessage}>
        {mentionCandidates.length > 0 && (
          <div className="chat-mention-popover" role="listbox" aria-label="Mention a member">
            {mentionCandidates.map((m, i) => {
              const isBroadcast = m.id === '__everyone__'
              const color = isBroadcast
                ? { fg: '#0f766e', bg: '#f0fdfa', border: '#99f6e4' }
                : colorFor(m.user_id, m.id, m.name)
              return (
                <button
                  key={m.id || m.user_id || m.name}
                  type="button"
                  role="option"
                  aria-selected={i === mentionIndex}
                  className={`chat-mention-option ${i === mentionIndex ? 'active' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    selectMention(m)
                  }}
                  onMouseEnter={() => setMentionIndex(i)}
                >
                  <span
                    className="chat-mention-avatar"
                    style={{ background: color.bg, color: color.fg, borderColor: color.border }}
                  >
                    {m.initials || m.name?.slice(0, 2).toUpperCase() || 'M'}
                  </span>
                  <span className="chat-mention-name" style={{ color: color.fg }}>
                    {m.name}
                  </span>
                </button>
              )
            })}
          </div>
        )}
        <input
          ref={inputRef}
          placeholder={`Message #${activeChatroom.name}... (type @ to mention)`}
          value={draft}
          onChange={handleDraftChange}
          onKeyDown={handleComposerKeyDown}
          onKeyUp={handleComposerKeyUp}
          onClick={(e) => updateMention(e.target.value, e.target.selectionStart ?? e.target.value.length)}
          onBlur={() => setMention(null)}
          autoComplete="off"
        />

        <div className="chat-picker-wrap" ref={pickerRef}>
          <button
            type="button"
            className={`chat-icon-btn chat-picker-trigger ${pickerOpen ? 'active' : ''}`}
            onClick={() => setPickerOpen((prev) => !prev)}
            title="GIFs & Emojis"
            aria-label="GIFs and emojis"
            aria-expanded={pickerOpen}
          >
            <SmileIcon />
          </button>

          {pickerOpen && (
            <div className="chat-picker-popover" role="dialog" aria-label="GIFs and emojis">
              <div className="chat-picker-tabs">
                <button
                  type="button"
                  className={`chat-picker-tab ${pickerTab === 'emojis' ? 'active' : ''}`}
                  onClick={() => setPickerTab('emojis')}
                >
                  Emojis
                </button>
                <button
                  type="button"
                  className={`chat-picker-tab ${pickerTab === 'gifs' ? 'active' : ''}`}
                  onClick={() => setPickerTab('gifs')}
                >
                  GIF
                </button>
              </div>

              {pickerTab === 'emojis' ? (
                <div className="chat-emoji-grid">
                  {CHAT_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="chat-emoji-btn"
                      onClick={() => insertEmoji(emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="chat-giphy-picker">
                  <div className="chat-giphy-search">
                    <input
                      type="text"
                      value={gifQuery}
                      onChange={(e) => setGifQuery(e.target.value)}
                      placeholder="Search GIPHY GIFs..."
                      aria-label="Search GIPHY GIFs"
                    />
                    {gifQuery && (
                      <button
                        type="button"
                        className="chat-giphy-clear"
                        onClick={() => setGifQuery('')}
                        aria-label="Clear GIF search"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {gifsLoading ? (
                    <div className="chat-giphy-status">Loading GIFs...</div>
                  ) : gifsError ? (
                    <>
                      <div className="chat-giphy-status error">{gifsError}</div>
                      <div className="chat-sticker-grid">
                        {CHAT_STICKERS.map((sticker) => (
                          <button
                            key={sticker.id}
                            type="button"
                            className="chat-sticker-option"
                            style={{
                              background: sticker.bg,
                              borderColor: sticker.border,
                              color: sticker.color,
                            }}
                            disabled={sending}
                            onClick={() => sendGif(sticker)}
                          >
                            <span className="chat-sticker-option-emoji">{sticker.emoji}</span>
                            <span>{sticker.label}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : giphyGifs.length === 0 ? (
                    <div className="chat-giphy-status">No GIFs found.</div>
                  ) : (
                    <div className="chat-giphy-grid">
                      {giphyGifs.map((gif) => (
                        <button
                          key={gif.id}
                          type="button"
                          className="chat-giphy-item"
                          disabled={sending}
                          onClick={() => sendGif(gif)}
                          title={gif.title}
                        >
                          <img
                            src={gif.previewUrl}
                            alt={gif.title}
                            loading="lazy"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="chat-giphy-attribution">Powered by GIPHY</div>
                </div>
              )}
            </div>
          )}
        </div>

        <button type="submit" className="primary-button" disabled={sending || !draft.trim()}>
          {sending ? 'Sending...' : 'Send'}
        </button>
      </form>

      {/* Members modal */}
      {isMembersOpen && (
        <div className="modal-backdrop" onMouseDown={() => setIsMembersOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="chat-members-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => setIsMembersOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <UsersIcon />
            </span>
            <h2 id="chat-members-title">Members in #{activeChatroom.name}</h2>
            <p>
              {matchingTag
                ? `${chatroomMembers.length} ${chatroomMembers.length === 1 ? 'member' : 'members'} in the ${matchingTag.name} group.`
                : `All ${chatroomMembers.length} ${chatroomMembers.length === 1 ? 'member' : 'members'} in this team room.`}
            </p>

            {chatroomMembers.length === 0 ? (
              <div className="gm-section-empty">
                No members assigned to this group yet. Assign members in the Group Members tab.
              </div>
            ) : (
              <div className="chat-members-list">
                {chatroomMembers.map((member, index) => {
                  const tag = tagById.get(member.tag_id)
                  const you = isYou(member)
                  const isCrown = member.role === 'Leader'
                  return (
                    <div className="member-row" key={member.id || index}>
                      <div
                        className="member-avatar"
                        style={{
                          background: colorFor(member.user_id, member.id, member.name).bg,
                          color: colorFor(member.user_id, member.id, member.name).fg,
                        }}
                      >
                        {member.initials || member.name?.slice(0, 2).toUpperCase() || 'M'}
                      </div>
                      <div className="member-meta">
                        <div className="member-name">
                          <span style={{ color: colorFor(member.user_id, member.id, member.name).fg, fontWeight: 700 }}>
                            {member.name}
                          </span>
                          {isCrown && (
                            <span className="role-badge leader admin-badge" title="Admin privileges">
                              <AdminIcon />
                            </span>
                          )}
                          {you && <span className="you-tag">You</span>}
                          {!matchingTag && tag && (
                            <span
                              className="gm-tag-chip"
                              style={{
                                color: tag.color,
                                background: `${tag.color}1f`,
                                borderColor: `${tag.color}55`,
                              }}
                            >
                              {tag.name}
                            </span>
                          )}
                        </div>
                        <div className="member-email">{member.email || 'No email listed'}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => setIsMembersOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Spin the Wheel modal */}
      {isSpinOpen && (
        <SpinWheelModal
          isOpen={isSpinOpen}
          assignmentId={assignmentId}
          chatroomName={activeChatroom.name}
          members={chatroomMembers}
          chatroomMembers={chatroomMembers}
          tasks={tasks}
          onTasksChange={onTasksChange}
          onAnnounce={postChatContent}
          onPostAnnouncement={postChatContent}
          onClose={() => setIsSpinOpen(false)}
        />
      )}

      {/* AI Summary modal */}
      {isSummaryOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={() => !summaryLoading && setIsSummaryOpen(false)}
        >
          <div
            className="modal ai-summary-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-summary-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => !summaryLoading && setIsSummaryOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <SparklesIcon />
            </span>
            <h2 id="ai-summary-title">AI Summary · #{activeChatroom.name}</h2>
            <p>Overview of the chatroom conversation and member contributions.</p>

            {summaryLoading ? (
              <div className="ai-summary-loading">Analyzing chatroom messages...</div>
            ) : summaryError ? (
              <div className="error-banner" style={{ marginTop: 14, marginBottom: 0 }}>
                {summaryError}
              </div>
            ) : (
              summaryData && (() => {
                const contributors = getContributorStats(summaryData)
                return (
                  <div className="ai-summary-body">
                    <div className="ai-summary-section">
                      <div className="ai-summary-label">Overview</div>
                      <p className="ai-summary-overview">{summaryData.overview}</p>
                    </div>

                    {contributors.length > 0 && (
                      <div className="ai-summary-section">
                        <div className="ai-summary-label">Contributors</div>
                        <div className="ai-contributors-list">
                          {contributors.map((contributor) => {
                            const isCurrentUser =
                              profile?.full_name &&
                              contributor.name.toLowerCase() ===
                              profile.full_name.trim().toLowerCase()

                            return (
                              <div className="ai-contributor-item" key={contributor.name}>
                                <div className="ai-contributor-head">
                                  <span className="ai-contributor-name">
                                    {contributor.name}
                                    {isCurrentUser && <span className="you-tag">You</span>}
                                  </span>
                                  <span className="ai-contributor-stats">
                                    {contributor.count}{' '}
                                    {contributor.count === 1 ? 'msg' : 'msgs'} ·{' '}
                                    {contributor.percentage}%
                                  </span>
                                </div>
                                <div
                                  className="ai-contributor-track"
                                  role="progressbar"
                                  aria-valuenow={contributor.percentage}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-label={`${contributor.name} contribution: ${contributor.percentage}%`}
                                >
                                  <div
                                    className="ai-contributor-fill"
                                    style={{ width: `${contributor.percentage}%` }}
                                  />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()
            )}

            <div className="modal-actions">
              {summaryData && summaryData.messageCount > 0 && (
                <>
                  <button type="button" className="secondary-button" onClick={handleCopySummary}>
                    <span className="meta-icon">
                      {summaryCopied ? <CheckIcon /> : <CopyIcon />}
                    </span>
                    {summaryCopied ? 'Copied!' : 'Copy summary'}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={sending}
                    onClick={handlePostSummaryToChat}
                  >
                    Post to chat
                  </button>
                </>
              )}
              <button
                type="button"
                className="primary-button"
                onClick={() => setIsSummaryOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}