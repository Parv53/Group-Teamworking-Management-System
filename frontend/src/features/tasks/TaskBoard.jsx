import { useEffect, useState } from 'react'
import { api } from '@/shared/api.js'
import { getTodayLocalISO } from '@/shared/dateUtils.js'
import { CloseIcon, FolderIcon } from '@/shared/Icons.jsx'

const STATUS_ORDER = ['To do', 'In progress', 'Done']

export default function TaskBoard({ assignmentId, tasks, members, onTasksChange }) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [assignee, setAssignee] = useState(members[0]?.name || 'Unassigned')
  const [dueDate, setDueDate] = useState('')
  const [dateError, setDateError] = useState('')
  const [creating, setCreating] = useState(false)
  const todayStr = getTodayLocalISO()

  useEffect(() => {
    if (members.length > 0 && !members.some((m) => m.name === assignee)) {
      setAssignee(members[0].name)
    }
  }, [members, assignee])

  const openAddModal = () => {
    setDateError('')
    setIsAddModalOpen(true)
  }

  const closeAddModal = () => {
    setDateError('')
    setIsAddModalOpen(false)
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!title.trim() || creating) return
    if (dueDate && dueDate < todayStr) {
      setDateError('Due date cannot be in the past.')
      return
    }
    setDateError('')
    setCreating(true)
    try {
      const { task } = await api('/tasks', {
        method: 'POST',
        body: {
          assignment_id: assignmentId,
          title: title.trim(),
          assignee_name: assignee,
          due_date: dueDate || null,
          status: 'To do',
        },
      })
      onTasksChange([...tasks, task])
      setTitle('')
      setDueDate('')
      setIsAddModalOpen(false)
    } catch (err) {
      console.error(err)
    } finally {
      setCreating(false)
    }
  }

  const cycleStatus = async (task) => {
    const nextIdx = (STATUS_ORDER.indexOf(task.status) + 1) % STATUS_ORDER.length
    const nextStatus = STATUS_ORDER[nextIdx]
    try {
      const { task: updated } = await api(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      })
      onTasksChange(tasks.map((t) => (t.id === task.id ? updated : t)))
    } catch (err) {
      console.error(err)
    }
  }

  const setTaskStatus = async (task, status) => {
    try {
      const { task: updated } = await api(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: { status },
      })
      onTasksChange(tasks.map((t) => (t.id === task.id ? updated : t)))
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className="panel-card">
      <div className="panel-head">
        <div>
          <h3>Tasks &amp; Progress</h3>
          <p>Break this assignment into milestones and track completion.</p>
        </div>
        <button
          type="button"
          className="primary-button"
          onClick={openAddModal}
        >
          + Add task
        </button>
      </div>

      {tasks.length === 0 ? (
        <div className="empty-state">No tasks yet. Click + Add task to create your first milestone.</div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {tasks.map((task) => {
            const isDone = task.status === 'Done'
            const isProg = task.status === 'In progress'
            return (
              <div className="task-row" key={task.id}>
                <button
                  type="button"
                  className={`task-check-btn ${isDone ? 'done' : isProg ? 'in-progress' : ''}`}
                  onClick={() => cycleStatus(task)}
                  title="Cycle task status"
                >
                  {isDone ? '✓' : isProg ? '•' : ''}
                </button>
                <div>
                  <div
                    className={isDone ? 'task-title-done' : ''}
                    style={{ fontSize: 13, fontWeight: 600, color: isDone ? '#8f9b98' : '#233135' }}
                  >
                    {task.title}
                  </div>
                  <div style={{ fontSize: 11, color: '#8a9694', marginTop: 2 }}>
                    Assigned to {task.assignee_name}
                    {task.due_date ? ` · Due ${task.due_date}` : ''}
                  </div>
                </div>
                <select
                  className="status-select"
                  value={task.status}
                  onChange={(e) => setTaskStatus(task, e.target.value)}
                  aria-label="Task status"
                >
                  {STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            )
          })}
        </div>
      )}

      {isAddModalOpen && (
        <div className="modal-backdrop" onMouseDown={closeAddModal}>
          <form className="modal" onSubmit={handleAdd} onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="close-button"
              onClick={closeAddModal}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <FolderIcon />
            </span>
            <h2>Add task</h2>
            <p>Create a milestone and assign it to a team member.</p>
            <label>
              Task title
              <input
                autoFocus
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Write BCNF proofs"
              />
            </label>
            <label>
              Assignee
              <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                {(members.length > 0 ? members : [{ id: 'default', name: 'Unassigned' }]).map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Due date <span>(optional)</span>
              <input
                type="date"
                min={todayStr}
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value)
                  setDateError('')
                }}
              />
            </label>
            {dateError && (
              <div className="error-banner" style={{ marginTop: 10, marginBottom: 0 }}>
                {dateError}
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={closeAddModal}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={creating}>
                {creating ? 'Adding...' : 'Add task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}