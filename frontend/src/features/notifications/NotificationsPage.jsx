import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/shared/api.js'
import { useAuth } from '@/shared/AuthContext.jsx'
import AppShell from '@/shared/AppShell.jsx'

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const { setUnreadCount } = useAuth()
  const navigate = useNavigate()

  const load = async () => {
    try {
      const data = await api('/notifications')
      const list = data.notifications || []
      setNotifications(list)
      setUnreadCount(list.filter((n) => !n.is_read).length)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const markRead = async (item) => {
    if (!item.is_read) {
      await api(`/notifications/${item.id}/read`, { method: 'PATCH' }).catch(() => {})
      const next = notifications.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      setNotifications(next)
      setUnreadCount(next.filter((n) => !n.is_read).length)
    }
    if (item.link) navigate(item.link)
  }

  const markAllRead = async () => {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => {})
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
    setUnreadCount(0)
  }

  return (
    <AppShell activeNavOverride="notifications">
      <section className="notifications-view">
        <header className="page-header" style={{ marginBottom: 42 }}>
          <div>
            <div className="eyebrow">Activity & deadlines</div>
            <h1>Notifications</h1>
          </div>
          {notifications.some((n) => !n.is_read) && (
            <button className="secondary-button" onClick={markAllRead}>
              Mark all as read
            </button>
          )}
        </header>

        {loading ? (
          <div className="empty-state">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="empty-state">You are all caught up! No notifications right now.</div>
        ) : (
          <div className="assignment-list">
            {notifications.map((item) => (
              <button
                key={item.id}
                className="assignment-row"
                style={{
                  gridTemplateColumns: 'auto 1fr auto',
                  borderColor: item.is_read ? '#e1e6e0' : '#78d7c3',
                  background: item.is_read ? 'rgba(255,255,255,.8)' : '#fff',
                }}
                onClick={() => markRead(item)}
              >
                <div className={`check-state ${item.is_read ? '' : 'done'}`}>
                  {item.is_read ? '•' : '!'}
                </div>
                <div className="assignment-info">
                  <div className="assignment-title">
                    <h3>{item.title}</h3>
                    {!item.is_read && <span className="role-badge leader">New</span>}
                  </div>
                  <p>{item.message}</p>
                </div>
                <span style={{ fontSize: 11, color: '#8a9694' }}>
                  {new Date(item.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  )
}
