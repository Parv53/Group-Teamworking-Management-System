import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '@/shared/api.js'
import AppShell from '@/shared/AppShell.jsx'

const TABS = [
  { id: 'tasks', label: 'Tasks & Progress' },
  { id: 'submodules', label: 'Submodules & Chat' },
  { id: 'submissions', label: 'Submission Checklist' },
  { id: 'team', label: 'Team & Roles' },
]

export default function AssignmentRoomPage() {
  const { assignmentId } = useParams()
  const navigate = useNavigate()

  const [assignment, setAssignment] = useState(null)
  const [activeTab, setActiveTab] = useState('tasks')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    api(`/assignments/${assignmentId}`)
      .then((res) => {
        if (active) setAssignment(res.assignment)
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [assignmentId])

  if (loading) {
    return (
      <AppShell activeNavOverride="assignments">
        <div className="room-view">
          <div className="empty-state">Loading assignment room...</div>
        </div>
      </AppShell>
    )
  }

  if (!assignment) {
    return (
      <AppShell activeNavOverride="assignments">
        <div className="room-view">
          <button className="back-button" onClick={() => navigate('/assignments')}>
            <span>←</span> All subjects
          </button>
          <div className="empty-state">Assignment not found.</div>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell activeNavOverride="assignments">
      <section className="room-view">
        <button
          className="back-button"
          onClick={() =>
            navigate(assignment.subject_id ? `/assignments?subjectId=${assignment.subject_id}` : '/assignments')
          }
        >
          <span>←</span> {assignment.subject_name || 'All subjects'}
        </button>

        <nav className="tab-bar" aria-label="Assignment sections">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              className={`tab-pill ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="tab-content-empty" data-active-tab={activeTab} />
      </section>
    </AppShell>
  )
}
