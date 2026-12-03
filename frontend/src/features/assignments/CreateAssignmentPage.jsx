import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/shared/api.js'
import AppShell from '@/shared/AppShell.jsx'

export default function CreateAssignmentPage() {
  const [subjects, setSubjects] = useState([])
  const [subjectId, setSubjectId] = useState('')
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [description, setDescription] = useState('')
  const [role, setRole] = useState('Leader')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    api('/assignments/subjects')
      .then((d) => {
        const list = d.subjects || []
        setSubjects(list)
        if (list[0]) setSubjectId(list[0].id)
      })
      .catch(console.error)
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || submitting) return
    setSubmitting(true)
    try {
      const { assignment } = await api('/assignments', {
        method: 'POST',
        body: { subject_id: subjectId, title, due_date: dueDate || null, description, role },
      })
      navigate(`/assignments/${assignment.id}`)
    } catch (err) {
      console.error(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AppShell activeNavOverride="assignments">
      <section className="profile-view">
        <button className="back-button" onClick={() => navigate('/assignments')}>
          <span>←</span> All subjects
        </button>
        <div className="eyebrow">New group room</div>
        <h1>Create assignment</h1>
        <p>Set up a workspace with tasks, submodule chats, and submission checklists.</p>

        <form className="profile-form-card" onSubmit={handleSubmit}>
          <div className="form-grid">
            <label className="field-label">
              Subject
              <select className="field-select" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              Your role
              <select className="field-select" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="Leader">Leader</option>
                <option value="Member">Member</option>
              </select>
            </label>
          </div>

          <label className="field-label" style={{ marginTop: 14 }}>
            Assignment title
            <input
              className="field-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Database normalization report"
            />
          </label>

          <label className="field-label" style={{ marginTop: 14 }}>
            Due date <span>(optional)</span>
            <input
              type="date"
              className="field-input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>

          <label className="field-label" style={{ marginTop: 14 }}>
            Description <span>(optional)</span>
            <textarea
              className="field-textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, rubric notes, or deliverables..."
            />
          </label>

          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={() => navigate('/assignments')}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create assignment'}
            </button>
          </div>
        </form>
      </section>
    </AppShell>
  )
}
