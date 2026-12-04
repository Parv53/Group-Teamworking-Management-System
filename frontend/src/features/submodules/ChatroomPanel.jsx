import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/shared/api.js'
import { useAuth } from '@/shared/AuthContext.jsx'

export default function ChatroomPanel({
  activeChatroom,
  onMessagePosted,
}) {
  const { profile } = useAuth()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef(null)

  const chatroomId = activeChatroom?.id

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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, chatroomId])

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!draft.trim() || sending || !chatroomId) return
    setSending(true)
    try {
      const { message } = await api(`/submodules/${chatroomId}/messages`, {
        method: 'POST',
        body: { content: draft.trim() },
      })
      setMessages((prev) => [...prev, message])
      setDraft('')
      onMessagePosted?.(chatroomId, message)
    } catch (err) {
      console.error(err)
    } finally {
      setSending(false)
    }
  }

  if (!activeChatroom) {
    return (
      <div className="panel-card">
        <div className="empty-state">No chatrooms available for this assignment yet.</div>
      </div>
    )
  }

  return (
    <div className="chat-layout embedded">
      <div className="chat-header">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}>
            Chatroom
          </div>
          <h2 style={{ fontFamily: 'Manrope, sans-serif', fontSize: 18, color: '#1b292d' }}>
            # {activeChatroom.name}
          </h2>
          {activeChatroom.description && (
            <p style={{ fontSize: 12, color: '#7c8987', marginTop: 2 }}>{activeChatroom.description}</p>
          )}
        </div>
      </div>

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
            return (
              <div key={msg.id} className={`chat-bubble-row ${isMine ? 'mine' : ''}`}>
                <div className="chat-avatar">{msg.sender_initials || 'TM'}</div>
                <div>
                  <div className="chat-meta">
                    <strong>{isMine ? 'You' : msg.sender_name}</strong>
                    <span>{timeStr}</span>
                  </div>
                  <div className="chat-bubble">{msg.content}</div>
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form className="chat-composer" onSubmit={sendMessage}>
        <input
          placeholder={`Message #${activeChatroom.name}...`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="primary-button" disabled={sending || !draft.trim()}>
          {sending ? 'Sending...' : 'Send'}
        </button>
      </form>
    </div>
  )
}
