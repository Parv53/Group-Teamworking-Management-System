import { useMemo, useState } from 'react'
import { api } from '@/shared/api.js'
import { getTodayLocalISO } from '@/shared/dateUtils.js'
import {
  CalendarIcon,
  CloseIcon,
  EditIcon,
  FolderIcon,
  TrashIcon,
} from '@/shared/Icons.jsx'

const STATUS_COLUMNS = [
  { id: 'To do', label: 'To do', key: 'todo', subtitle: 'Ready to start' },
  { id: 'In progress', label: 'In progress', key: 'progress', subtitle: 'Currently underway' },
  { id: 'Done', label: 'Done', key: 'done', subtitle: 'Completed milestones' },
]

const STATUS_ORDER = ['To do', 'In progress', 'Done']

function getStatusKey(status) {
  if (status === 'Done') return 'done'
  if (status === 'In progress') return 'progress'
  return 'todo'
}

function getInitials(name) {
  if (!name || name === 'Unassigned') return '?'
  const parts = String(name).trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function getDueBadgeInfo(dueDate, status, todayStr) {
  if (!dueDate) return null
  const parsed = new Date(`${dueDate}T00:00:00`)
  const label = Number.isNaN(parsed.getTime())
    ? dueDate
    : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  if (status === 'Done') {
    return { label, tone: 'done' }
  }
  if (dueDate < todayStr) {
    return { label: `Overdue · ${label}`, tone: 'overdue' }
  }
  if (dueDate === todayStr) {
    return { label: `Due today`, tone: 'soon' }
  }
  return { label: `Due ${label}`, tone: 'normal' }
}

export default function TaskBoard({
  assignmentId,
  tasks,
  members,
  currentUserName,
  onTasksChange,
}) {
  const [viewMode, setViewMode] = useState('board') // 'board' | 'list'
  const [statusFilter, setStatusFilter] = useState('All')
  const [onlyMine, setOnlyMine] = useState(false)
  const [draggedTaskId, setDraggedTaskId] = useState(null)
  const [dragOverCol, setDragOverCol] = useState(null)

  // Add / Edit modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [title, setTitle] = useState('')
  const [assignee, setAssignee] = useState('Unassigned')
  const [dueDate, setDueDate] = useState('')
  const [status, setStatus] = useState('To do')
  const [formError, setFormError] = useState('')
  const [savingForm, setSavingForm] = useState(false)

  // Delete confirmation modal state
  const [confirmDeleteTask, setConfirmDeleteTask] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Board-level API error
  const [boardError, setBoardError] = useState('')

  const todayStr = getTodayLocalISO()

  const assigneeOptions = useMemo(() => {
    const seen = new Set(['Unassigned'])
    const list = [{ id: 'unassigned', name: 'Unassigned', role: '' }]
    for (const m of members || []) {
      if (m?.name && !seen.has(m.name)) {
        seen.add(m.name)
        list.push(m)
      }
    }
    return list
  }, [members])

  const counts = useMemo(() => {
    const todo = tasks.filter((t) => t.status === 'To do').length
    const progress = tasks.filter((t) => t.status === 'In progress').length
    const done = tasks.filter((t) => t.status === 'Done').length
    return { all: tasks.length, todo, progress, done }
  }, [tasks])

  const visibleTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (onlyMine && currentUserName) {
        if ((task.assignee_name || '').toLowerCase() !== currentUserName.toLowerCase()) {
          return false
        }
      }
      if (viewMode === 'list' && statusFilter !== 'All' && task.status !== statusFilter) {
        return false
      }
      return true
    })
  }, [tasks, onlyMine, currentUserName, viewMode, statusFilter])

  const openAddModal = (initialStatus = 'To do') => {
    setEditingTask(null)
    setTitle('')
    setAssignee('Unassigned')
    setDueDate('')
    setStatus(initialStatus)
    setFormError('')
    setIsFormModalOpen(true)
  }

  const openEditModal = (task) => {
    setEditingTask(task)
    setTitle(task.title || '')
    setAssignee(task.assignee_name || 'Unassigned')
    setDueDate(task.due_date || '')
    setStatus(task.status || 'To do')
    setFormError('')
    setIsFormModalOpen(true)
  }

  const closeFormModal = () => {
    setIsFormModalOpen(false)
    setEditingTask(null)
    setFormError('')
  }

  const handleFormSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || savingForm) return

    const dateChanged = !editingTask || dueDate !== (editingTask.due_date || '')
    if (dueDate && dateChanged && dueDate < todayStr) {
      setFormError('Due date cannot be in the past.')
      return
    }

    setFormError('')
    setBoardError('')
    setSavingForm(true)

    try {
      if (editingTask) {
        const { task: updated } = await api(`/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: {
            title: title.trim(),
            assignee_name: assignee || 'Unassigned',
            due_date: dueDate || null,
            status,
          },
        })
        onTasksChange(tasks.map((t) => (t.id === editingTask.id ? updated : t)))
      } else {
        const { task: created } = await api('/tasks', {
          method: 'POST',
          body: {
            assignment_id: assignmentId,
            title: title.trim(),
            assignee_name: assignee || 'Unassigned',
            due_date: dueDate || null,
            status,
          },
        })
        onTasksChange([...tasks, created])
      }
      closeFormModal()
    } catch (err) {
      setFormError(err.message || 'Could not save task.')
    } finally {
      setSavingForm(false)
    }
  }

  const setTaskStatus = async (task, nextStatus) => {
    if (task.status === nextStatus) return
    setBoardError('')
    try {
      const { task: updated } = await api(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      })
      onTasksChange(tasks.map((t) => (t.id === task.id ? updated : t)))
    } catch (err) {
      setBoardError(err.message || 'Could not update task status.')
    }
  }

  const cycleStatus = (task) => {
    const nextIdx = (STATUS_ORDER.indexOf(task.status) + 1) % STATUS_ORDER.length
    setTaskStatus(task, STATUS_ORDER[nextIdx])
  }

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTask || deleting) return
    const targetId = confirmDeleteTask.id
    setBoardError('')
    setDeleting(true)
    try {
      await api(`/tasks/${targetId}`, { method: 'DELETE' })
      onTasksChange(tasks.filter((t) => t.id !== targetId))
      setConfirmDeleteTask(null)
    } catch (err) {
      setBoardError(err.message || 'Could not delete task.')
      setConfirmDeleteTask(null)
    } finally {
      setDeleting(false)
    }
  }

  const handleDropOnColumn = (targetStatus) => {
    setDragOverCol(null)
    if (!draggedTaskId) return
    const task = tasks.find((t) => t.id === draggedTaskId)
    setDraggedTaskId(null)
    if (task && task.status !== targetStatus) {
      setTaskStatus(task, targetStatus)
    }
  }

  const renderTaskCard = (task, compact = false) => {
    const statusKey = getStatusKey(task.status)
    const isDone = task.status === 'Done'
    const isProg = task.status === 'In progress'
    const isUnassigned = !task.assignee_name || task.assignee_name === 'Unassigned'
    const dueInfo = getDueBadgeInfo(task.due_date, task.status, todayStr)

    return (
      <article
        key={task.id}
        className={`task-card status-${statusKey} ${compact ? 'compact' : ''} ${
          draggedTaskId === task.id ? 'dragging' : ''
        }`}
        draggable={viewMode === 'board'}
        onDragStart={() => setDraggedTaskId(task.id)}
        onDragEnd={() => {
          setDraggedTaskId(null)
          setDragOverCol(null)
        }}
      >
        <div className="task-card-main">
          <button
            type="button"
            className={`task-check-btn ${isDone ? 'done' : isProg ? 'in-progress' : 'todo'}`}
            onClick={() => cycleStatus(task)}
            title="Cycle task status"
            aria-label={`Change status for ${task.title}`}
          >
            {isDone ? '✓' : isProg ? '•' : ''}
          </button>

          <div className="task-card-body">
            <div className={`task-card-title ${isDone ? 'task-title-done' : ''}`}>
              {task.title}
            </div>

            <div className="task-card-meta">
              <span className={`assignee-chip ${isUnassigned ? 'unassigned' : ''}`}>
                <span className="assignee-chip-avatar">{getInitials(task.assignee_name)}</span>
                <span>{task.assignee_name || 'Unassigned'}</span>
              </span>

              {dueInfo && (
                <span className={`task-due-chip ${dueInfo.tone}`}>
                  <span className="meta-icon">
                    <CalendarIcon />
                  </span>
                  {dueInfo.label}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="task-card-actions">
          <select
            className={`status-select tone-${statusKey}`}
            value={task.status}
            onChange={(e) => setTaskStatus(task, e.target.value)}
            aria-label={`Status for ${task.title}`}
          >
            {STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <div className="task-icon-actions">
            <button
              type="button"
              className="task-action-btn edit"
              onClick={() => openEditModal(task)}
              title="Edit task"
              aria-label={`Edit ${task.title}`}
            >
              <EditIcon />
            </button>
            <button
              type="button"
              className="task-action-btn delete"
              onClick={() => setConfirmDeleteTask(task)}
              title="Delete task"
              aria-label={`Delete ${task.title}`}
            >
              <TrashIcon />
            </button>
          </div>
        </div>
      </article>
    )
  }

  return (
    <div className="panel-card task-board-panel">
      <div className="panel-head">
        <div>
          <h3>Tasks &amp; Progress</h3>
          <p>Anyone can assign, edit, update status, or remove tasks across the group.</p>
        </div>

        <div className="task-head-controls">
          <div className="view-toggle" role="group" aria-label="Task layout view">
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'board' ? 'active' : ''}`}
              onClick={() => setViewMode('board')}
            >
              Board
            </button>
            <button
              type="button"
              className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              List
            </button>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() => openAddModal('To do')}
          >
            + Add task
          </button>
        </div>
      </div>

      {/* Summary & filter strip */}
      <div className="task-toolbar">
        <div className="task-filter-pills">
          <button
            type="button"
            className={`task-filter-pill all ${
              viewMode === 'list' && statusFilter === 'All' ? 'active' : viewMode === 'board' ? 'summary-only' : ''
            }`}
            onClick={() => {
              setStatusFilter('All')
              if (viewMode === 'board') setStatusFilter('All')
            }}
          >
            <span>All tasks</span>
            <strong>{counts.all}</strong>
          </button>

          {STATUS_COLUMNS.map((col) => {
            const count = counts[col.key]
            const isActive = viewMode === 'list' && statusFilter === col.id
            return (
              <button
                key={col.id}
                type="button"
                className={`task-filter-pill ${col.key} ${isActive ? 'active' : ''}`}
                onClick={() => {
                  setStatusFilter(col.id)
                  setViewMode('list')
                }}
                title={`View ${col.label} tasks`}
              >
                <span className={`status-dot ${col.key}`} />
                <span>{col.label}</span>
                <strong>{count}</strong>
              </button>
            )
          })}
        </div>

        {currentUserName && (
          <button
            type="button"
            className={`task-mine-toggle ${onlyMine ? 'active' : ''}`}
            onClick={() => setOnlyMine((prev) => !prev)}
          >
            Assigned to me
          </button>
        )}
      </div>

      {boardError && <div className="error-banner">{boardError}</div>}

      {tasks.length === 0 ? (
        <div className="empty-state">
          No tasks yet. Click <strong>+ Add task</strong> to create your first milestone.
        </div>
      ) : viewMode === 'board' ? (
        <div className="kanban-grid">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = visibleTasks.filter((t) => t.status === col.id)
            const isDragTarget = dragOverCol === col.id
            return (
              <section
                key={col.id}
                className={`kanban-column tone-${col.key} ${isDragTarget ? 'drag-over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (dragOverCol !== col.id) setDragOverCol(col.id)
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.id) setDragOverCol(null)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  handleDropOnColumn(col.id)
                }}
              >
                <header className="kanban-column-head">
                  <div className="kanban-column-title">
                    <span className={`status-dot ${col.key}`} />
                    <h4>{col.label}</h4>
                    <span className="kanban-col-count">{colTasks.length}</span>
                  </div>
                  <button
                    type="button"
                    className="kanban-col-add"
                    onClick={() => openAddModal(col.id)}
                    title={`Add task to ${col.label}`}
                    aria-label={`Add task to ${col.label}`}
                  >
                    +
                  </button>
                </header>

                <div className="kanban-column-body">
                  {colTasks.length === 0 ? (
                    <div className="kanban-empty">
                      {onlyMine ? 'No tasks assigned to you here.' : col.subtitle}
                    </div>
                  ) : (
                    colTasks.map((task) => renderTaskCard(task, true))
                  )}
                </div>
              </section>
            )
          })}
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="empty-state">No tasks match the current filter.</div>
      ) : (
        <div className="task-list-grid">
          {visibleTasks.map((task) => renderTaskCard(task, false))}
        </div>
      )}

      {/* Add / Edit Task Modal */}
      {isFormModalOpen && (
        <div className="modal-backdrop" onMouseDown={closeFormModal}>
          <form className="modal" onSubmit={handleFormSubmit} onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="close-button"
              onClick={closeFormModal}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              {editingTask ? <EditIcon /> : <FolderIcon />}
            </span>
            <h2>{editingTask ? 'Edit task' : 'Add task'}</h2>
            <p>
              {editingTask
                ? 'Update the task title, assigned member, due date, or status.'
                : 'Create a milestone and assign it to anyone in the group or leave it unassigned.'}
            </p>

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
                {assigneeOptions.map((m) => (
                  <option key={m.id || m.name} value={m.name}>
                    {m.role === 'Leader' ? `${m.name} 👑` : m.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="form-grid" style={{ marginTop: 0 }}>
              <label>
                Due date <span>(optional)</span>
                <input
                  type="date"
                  min={editingTask ? undefined : todayStr}
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value)
                    setFormError('')
                  }}
                />
              </label>

              <label>
                Status
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  {STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {formError && (
              <div className="error-banner" style={{ marginTop: 12, marginBottom: 0 }}>
                {formError}
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={closeFormModal}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={savingForm}>
                {savingForm
                  ? editingTask
                    ? 'Saving...'
                    : 'Adding...'
                  : editingTask
                    ? 'Save changes'
                    : 'Add task'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteTask && (
        <div className="modal-backdrop" onMouseDown={() => !deleting && setConfirmDeleteTask(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-task-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => !deleting && setConfirmDeleteTask(null)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon">
              <TrashIcon />
            </span>
            <h2 id="delete-task-title">Delete task?</h2>
            <p>
              Are you sure you want to delete <strong>“{confirmDeleteTask.title}”</strong>? This action
              cannot be undone.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={deleting}
                onClick={() => setConfirmDeleteTask(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? 'Deleting...' : 'Delete task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
