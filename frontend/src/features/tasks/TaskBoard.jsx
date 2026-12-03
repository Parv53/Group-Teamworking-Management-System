import { useState } from 'react'
import { api } from '@/shared/api.js'

const STATUS_ORDER = ['To do', 'In progress', 'Done']

export default function TaskBoard({ assignmentId, tasks, members, onTasksChange }) {
  const [title, setTitle] = useState('')
  const [assignee, setAssignee] = useState(members[0]?.name || 'Alex Morgan')
  const [dueDate, setDueDate] = useState('')
  const [creating, setCreating] = useState(false)

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!title.trim() || creating) return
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

  const deleteTask = async (taskId) => {
    try {
      await api(`/tasks/${taskId}`, { method: 'DELETE' })
      onTasksChange(tasks.filter((t) => t.id !== taskId))
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className="panel-card">
      <form className="inline-add-form" onSubmit={handleAdd}>
        <input
          className="field-input"
          style={{ flex: '2 1 220px' }}
          placeholder="Add a task (e.g. Write BCNF proofs)..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <select
          className="field-select"
          style={{ flex: '1 1 140px' }}
          value={assignee}
          onChange={(e) => setAssignee(e.target.value)}
        >
          {(members.length > 0 ? members : [{ id: 'default', name: 'Alex Morgan' }]).map((m) => (
            <option key={m.id} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          className="field-input"
          style={{ flex: '0 1 150px' }}
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
        <button type="submit" className="primary-button" disabled={creating}>
          {creating ? 'Adding...' : '+ Add task'}
        </button>
      </form>

      {tasks.length === 0 ? (
        <div className="empty-state">No tasks yet. Break this assignment into small milestones above.</div>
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
                <button
                  type="button"
                  className="icon-btn-muted"
                  onClick={() => deleteTask(task.id)}
                  title="Remove task"
                >
                  Remove
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
