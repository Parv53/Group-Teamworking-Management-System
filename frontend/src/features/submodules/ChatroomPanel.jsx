import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/shared/api.js'
import { useAuth } from '@/shared/AuthContext.jsx'
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  CrownIcon,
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
  getLocalDateKey,
  parseSticker,
} from './chatUtils.js'
import SpinWheelModal from './SpinWheelModal.jsx'

export default function ChatroomPanel({
  assignmentId,
  activeChatroom,
  members = [],
  tags = [],
  tasks = [],
  onTasksChange,
  onMessagePosted,
}) {
  const { profile } = useAuth()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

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

  // Emoji & Sticker picker
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerTab, setPickerTab] = useState('emojis') // 'emojis' | 'stickers'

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

  const loadMessages = useCallback(async () => {
    if (!chatroomId) return
    try {
      const data = await api(`/submodules/${chatroomId}/messages`)
      setMessages(data.messages || [])
    } catch (err) {
      console.error(err)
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
      console.error(err)
      return null
    } finally {
      setSending(false)
    }
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!draft.trim() || sending || !chatroomId) return
    const msg = await postChatContent(draft)
    if (msg) {
      setDraft('')
      setPickerOpen(false)
    }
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

  const sendSticker = async (sticker) => {
    setPickerOpen(false)
    await postChatContent(`[sticker:${sticker.id}]`)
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

  const formatSummaryPlainText = (summary) => {
    if (!summary) return ''
    const lines = [`AI Summary for #${activeChatroom?.name || 'Chatroom'}`, '', summary.overview]
    if (summary.highlights?.length) {
      lines.push('', 'Key Highlights:', ...summary.highlights.map((h) => `• ${h}`))
    }
    if (summary.actionItems?.length) {
      lines.push('', 'Action Items:', ...summary.actionItems.map((a) => `• ${a}`))
    }
    if (summary.openQuestions?.length) {
      lines.push('', 'Open Questions:', ...summary.openQuestions.map((q) => `• ${q}`))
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
    const compact = [
      `✨ AI Summary (#${activeChatroom?.name}): ${summaryData.overview}`,
      summaryData.actionItems?.length
        ? `Action items: ${summaryData.actionItems.slice(0, 3).join(' | ')}`
        : '',
    ]
      .filter(Boolean)
      .join(' — ')
    await postChatContent(compact)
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
        <div className="empty-state">No chatrooms available for this assignment yet.</div>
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
            const sticker = parseSticker(msg.content)
            const isSearchMatch = searchQuery.trim() && matchedIdSet.has(msg.id)
            const isPulsing = highlightedMsgId === msg.id
            const isWheelAnnouncement = String(msg.content || '').startsWith('🎡 Spin the Wheel:')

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
                    <div className="chat-avatar">{msg.sender_initials || 'TM'}</div>
                    <div>
                      <div className="chat-meta">
                        <strong>{isMine ? 'You' : msg.sender_name}</strong>
                        <span>{timeStr}</span>
                      </div>
                      {sticker ? (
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
                      ) : (
                        <div className="chat-bubble">{msg.content}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form className="chat-composer" onSubmit={sendMessage}>
        <input
          ref={inputRef}
          placeholder={`Message #${activeChatroom.name}...`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />

        <div className="chat-picker-wrap" ref={pickerRef}>
          <button
            type="button"
            className={`chat-icon-btn chat-picker-trigger ${pickerOpen ? 'active' : ''}`}
            onClick={() => setPickerOpen((prev) => !prev)}
            title="Stickers & Emojis"
            aria-label="Stickers and emojis"
            aria-expanded={pickerOpen}
          >
            <SmileIcon />
          </button>

          {pickerOpen && (
            <div className="chat-picker-popover" role="dialog" aria-label="Stickers and emojis">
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
                  className={`chat-picker-tab ${pickerTab === 'stickers' ? 'active' : ''}`}
                  onClick={() => setPickerTab('stickers')}
                >
                  Stickers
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
                      onClick={() => sendSticker(sticker)}
                    >
                      <span className="chat-sticker-option-emoji">{sticker.emoji}</span>
                      <span>{sticker.label}</span>
                    </button>
                  ))}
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
                : `All ${chatroomMembers.length} ${chatroomMembers.length === 1 ? 'member' : 'members'} in this assignment room.`}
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
                      <div className={`member-avatar tone-${index % 4}`}>
                        {member.initials || member.name?.slice(0, 2).toUpperCase() || 'M'}
                      </div>
                      <div className="member-meta">
                        <div className="member-name">
                          <span>{member.name}</span>
                          {isCrown && (
                            <span className="role-badge leader crown-badge" title="Crown (admin access)">
                              <CrownIcon />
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
            <p>Digest of key discussion points, action items, and open questions.</p>

            {summaryLoading ? (
              <div className="ai-summary-loading">Analyzing chatroom messages...</div>
            ) : summaryError ? (
              <div className="error-banner" style={{ marginTop: 14, marginBottom: 0 }}>
                {summaryError}
              </div>
            ) : (
              summaryData && (
                <div className="ai-summary-body">
                  <div className="ai-summary-section">
                    <div className="ai-summary-label">Overview</div>
                    <p className="ai-summary-overview">{summaryData.overview}</p>
                  </div>

                  {summaryData.topics?.length > 0 && (
                    <div className="ai-summary-section">
                      <div className="ai-summary-label">Top Keywords</div>
                      <div className="ai-summary-chips">
                        {summaryData.topics.map((topic) => (
                          <span key={topic} className="ai-summary-chip">
                            #{topic}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {summaryData.highlights?.length > 0 && (
                    <div className="ai-summary-section">
                      <div className="ai-summary-label">Key Highlights</div>
                      <ul className="ai-summary-list">
                        {summaryData.highlights.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {summaryData.actionItems?.length > 0 && (
                    <div className="ai-summary-section">
                      <div className="ai-summary-label">Action Items &amp; Decisions</div>
                      <ul className="ai-summary-list">
                        {summaryData.actionItems.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {summaryData.openQuestions?.length > 0 && (
                    <div className="ai-summary-section">
                      <div className="ai-summary-label">Open Questions</div>
                      <ul className="ai-summary-list">
                        {summaryData.openQuestions.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {summaryData.participants?.length > 0 && (
                    <div className="ai-summary-section">
                      <div className="ai-summary-label">Participants</div>
                      <div className="ai-summary-chips">
                        {summaryData.participants.map((p) => (
                          <span key={p.name} className="ai-summary-participant">
                            {p.name} ({p.count})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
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