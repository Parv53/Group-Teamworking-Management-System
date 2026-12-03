import { useState } from 'react'
import { api } from '@/shared/api.js'

export default function SubmissionChecklist({ assignmentId, requirements, onRequirementsChange }) {
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!title.trim() || adding) return
    setAdding(true)
    try {
      const { requirement } = await api('/submissions', {
        method: 'POST',
        body: { assignment_id: assignmentId, title: title.trim() },
      })
      onRequirementsChange([...requirements, requirement])
      setTitle('')
    } catch (err) {
      console.error(err)
    } finally {
      setAdding(false)
    }
  }

  const toggleRequirement = async (req) => {
    try {
      const { requirement } = await api(`/submissions/${req.id}`, {
        method: 'PATCH',
        body: { is_completed: !req.is_completed },
      })
      onRequirementsChange(requirements.map((r) => (r.id === req.id ? requirement : r)))
    } catch (err) {
      console.error(err)
    }
  }

  const attachFile = async (req, event) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const { requirement } = await api(`/submissions/${req.id}`, {
        method: 'PATCH',
        body: { file_name: file.name, is_completed: true },
      })
      onRequirementsChange(requirements.map((r) => (r.id === req.id ? requirement : r)))
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className="panel-card">
      <form className="inline-add-form" onSubmit={handleAdd}>
        <input
          className="field-input"
          style={{ flex: '1 1 260px' }}
          placeholder="Add a submission requirement (e.g. Final PDF report)..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="submit" className="primary-button" disabled={adding}>
          {adding ? 'Adding...' : '+ Add requirement'}
        </button>
      </form>

      {requirements.length === 0 ? (
        <div className="empty-state">No submission requirements added yet.</div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {requirements.map((req) => (
            <div className="task-row" key={req.id} style={{ gridTemplateColumns: 'auto 1fr auto' }}>
              <button
                type="button"
                className={`task-check-btn ${req.is_completed ? 'done' : ''}`}
                onClick={() => toggleRequirement(req)}
                aria-label={`Toggle ${req.title}`}
              >
                {req.is_completed ? '✓' : ''}
              </button>
              <div>
                <div
                  className={req.is_completed ? 'task-title-done' : ''}
                  style={{ fontSize: 13, fontWeight: 600, color: req.is_completed ? '#8f9b98' : '#233135' }}
                >
                  {req.title}
                </div>
                <div style={{ fontSize: 11, color: '#78928c', marginTop: 3 }}>
                  {req.file_name ? `Attached: ${req.file_name}` : 'No file attached yet'}
                </div>
              </div>
              <label className="secondary-button" style={{ cursor: 'pointer', padding: '8px 12px' }}>
                {req.file_name ? 'Replace file' : 'Attach file'}
                <input
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => attachFile(req, e)}
                />
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
