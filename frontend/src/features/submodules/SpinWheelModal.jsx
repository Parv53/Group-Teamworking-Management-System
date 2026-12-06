import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/shared/api.js'
import { CloseIcon, WheelIcon } from '@/shared/Icons.jsx'

const WHEEL_COLORS = [
  '#2f8f83',
  '#3b82f6',
  '#e0793a',
  '#6c63d9',
  '#c9a227',
  '#d6659b',
  '#4f9d3b',
  '#d9534f',
]

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

function buildSlicePath(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle)
  const end = polarToCartesian(cx, cy, r, startAngle)
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1'
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`
}

function truncateLabel(name, max = 13) {
  const s = String(name || '').trim()
  if (s.length <= max) return s
  return `${s.slice(0, max - 1)}…`
}

export default function SpinWheelModal({
  assignmentId,
  chatroomName,
  chatroomMembers = [],
  tasks = [],
  onTasksChange,
  onPostAnnouncement,
  onClose,
}) {
  const [excludedIds, setExcludedIds] = useState(() => new Set())
  const [selectedTaskId, setSelectedTaskId] = useState('')
  const [customTaskTitle, setCustomTaskTitle] = useState('')
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState(null)
  const [assigning, setAssigning] = useState(false)
  const [statusNote, setStatusNote] = useState('')
  const [error, setError] = useState('')
  const spinTimerRef = useRef(null)

  const assignableTasks = useMemo(() => {
    const active = (tasks || []).filter((t) => t.status !== 'Done')
    return [...active].sort((a, b) => {
      const aUnassigned = !a.assignee_name || a.assignee_name === 'Unassigned'
      const bUnassigned = !b.assignee_name || b.assignee_name === 'Unassigned'
      if (aUnassigned && !bUnassigned) return -1
      if (!aUnassigned && bUnassigned) return 1
      return 0
    })
  }, [tasks])

  useEffect(() => {
    if (!selectedTaskId && assignableTasks.length > 0) {
      const firstUnassigned = assignableTasks.find(
        (t) => !t.assignee_name || t.assignee_name === 'Unassigned',
      )
      setSelectedTaskId(firstUnassigned?.id || assignableTasks[0].id)
    }
  }, [assignableTasks, selectedTaskId])

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current)
    }
  }, [])

  const wheelMembers = useMemo(() => {
    return (chatroomMembers || []).filter((m) => !excludedIds.has(m.id || m.name))
  }, [chatroomMembers, excludedIds])

  const selectedTask = assignableTasks.find((t) => t.id === selectedTaskId) || null
  const isNewTaskMode = selectedTaskId === '__new__'

  const toggleMemberIncluded = (member) => {
    if (spinning) return
    const key = member.id || member.name
    setExcludedIds((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
    setWinner(null)
    setStatusNote('')
  }

  const handleSpin = () => {
    if (spinning || wheelMembers.length === 0) return
    setError('')
    setStatusNote('')
    setWinner(null)

    const winnerIdx = Math.floor(Math.random() * wheelMembers.length)
    const sliceAngle = 360 / wheelMembers.length
    const jitter = (Math.random() - 0.5) * 0.55
    const targetOffsetFromTop = (winnerIdx + 0.5 + jitter) * sliceAngle
    const desiredMod = (360 - (targetOffsetFromTop % 360) + 360) % 360
    const currentMod = ((rotation % 360) + 360) % 360
    const deltaMod = (desiredMod - currentMod + 360) % 360
    const nextRotation = rotation + 5 * 360 + deltaMod

    setSpinning(true)
    setRotation(nextRotation)

    spinTimerRef.current = window.setTimeout(() => {
      setSpinning(false)
      setWinner(wheelMembers[winnerIdx])
    }, 3400)
  }

  const handleAssignWinner = async ({ announce = false } = {}) => {
    if (!winner || assigning) return
    setError('')

    if (isNewTaskMode && !customTaskTitle.trim()) {
      setError('Enter a task title first.')
      return
    }
    if (!isNewTaskMode && !selectedTask) {
      setError('Select a task to distribute.')
      return
    }

    setAssigning(true)
    try {
      let assignedTitle = ''
      if (isNewTaskMode) {
        const { task: created } = await api('/tasks', {
          method: 'POST',
          body: {
            assignment_id: assignmentId,
            title: customTaskTitle.trim(),
            assignee_name: winner.name,
            status: 'To do',
          },
        })
        assignedTitle = created.title
        onTasksChange?.([...(tasks || []), created])
        setCustomTaskTitle('')
      } else {
        const { task: updated } = await api(`/tasks/${selectedTask.id}`, {
          method: 'PATCH',
          body: { assignee_name: winner.name },
        })
        assignedTitle = updated.title
        const nextTasks = (tasks || []).map((t) => (t.id === updated.id ? updated : t))
        onTasksChange?.(nextTasks)

        const nextUnassigned = nextTasks.find(
          (t) =>
            t.id !== updated.id &&
            t.status !== 'Done' &&
            (!t.assignee_name || t.assignee_name === 'Unassigned'),
        )
        if (nextUnassigned) {
          setSelectedTaskId(nextUnassigned.id)
        }
      }

      if (announce && onPostAnnouncement) {
        await onPostAnnouncement(`🎡 Spin the Wheel assigned "${assignedTitle}" to ${winner.name}!`)
      }

      setStatusNote(`Assigned "${assignedTitle}" to ${winner.name}.`)
      setWinner(null)
    } catch (err) {
      setError(err.message || 'Could not assign task.')
    } finally {
      setAssigning(false)
    }
  }

  const sliceAngle = wheelMembers.length > 0 ? 360 / wheelMembers.length : 360

  return (
    <div className="modal-backdrop" onMouseDown={() => !spinning && !assigning && onClose()}>
      <div
        className="modal spin-wheel-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spin-wheel-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="close-button"
          onClick={() => !spinning && !assigning && onClose()}
          aria-label="Close"
        >
          <CloseIcon />
        </button>

        <span className="modal-icon teal">
          <WheelIcon />
        </span>
        <h2 id="spin-wheel-title">Spin the Wheel</h2>
        <p>
          Randomly pick a member from <strong>#{chatroomName}</strong> to distribute tasks in this
          module.
        </p>

        <div className="spin-wheel-layout">
          <div className="spin-wheel-stage">
            <div className="spin-wheel-pointer" aria-hidden="true" />
            {wheelMembers.length === 0 ? (
              <div className="spin-wheel-empty">Select at least 1 member</div>
            ) : (
              <svg
                className="spin-wheel-svg"
                viewBox="0 0 260 260"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: spinning ? 'transform 3.4s cubic-bezier(0.15, 0.85, 0.25, 1)' : 'none',
                }}
              >
                {wheelMembers.length === 1 ? (
                  <g>
                    <circle cx="130" cy="130" r="122" fill={WHEEL_COLORS[0]} />
                    <text
                      x="130"
                      y="74"
                      textAnchor="middle"
                      fill="#fff"
                      fontSize="13"
                      fontWeight="700"
                    >
                      {truncateLabel(wheelMembers[0].name, 16)}
                    </text>
                  </g>
                ) : (
                  wheelMembers.map((member, index) => {
                    const start = index * sliceAngle
                    const end = (index + 1) * sliceAngle
                    const mid = start + sliceAngle / 2
                    const color = WHEEL_COLORS[index % WHEEL_COLORS.length]
                    return (
                      <g key={member.id || member.name}>
                        <path
                          d={buildSlicePath(130, 130, 122, start, end)}
                          fill={color}
                          stroke="#ffffff"
                          strokeWidth="2"
                        />
                        <text
                          x="130"
                          y="130"
                          fill="#ffffff"
                          fontSize={wheelMembers.length > 6 ? '10' : '11.5'}
                          fontWeight="700"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${mid - 90} 130 130) translate(72 0)`}
                        >
                          {truncateLabel(member.name)}
                        </text>
                      </g>
                    )
                  })
                )}
                <circle cx="130" cy="130" r="18" fill="#17262b" stroke="#ffffff" strokeWidth="3" />
              </svg>
            )}
          </div>

          <div className="spin-wheel-controls">
            <label style={{ marginTop: 0 }}>
              Task to distribute
              <select
                value={selectedTaskId}
                onChange={(e) => {
                  setSelectedTaskId(e.target.value)
                  setStatusNote('')
                  setError('')
                }}
                disabled={spinning || assigning}
              >
                {assignableTasks.map((t) => {
                  const who =
                    t.assignee_name && t.assignee_name !== 'Unassigned'
                      ? ` (${t.assignee_name})`
                      : ' (Unassigned)'
                  return (
                    <option key={t.id} value={t.id}>
                      {t.title}
                      {who}
                    </option>
                  )
                })}
                <option value="__new__">+ Create &amp; assign new task</option>
              </select>
            </label>

            {isNewTaskMode && (
              <label>
                New task title
                <input
                  value={customTaskTitle}
                  onChange={(e) => setCustomTaskTitle(e.target.value)}
                  placeholder="e.g. Draft presentation slides"
                  disabled={spinning || assigning}
                />
              </label>
            )}

            <div className="spin-members-section">
              <div className="gm-field-label">
                Members on wheel ({wheelMembers.length}/{chatroomMembers.length})
              </div>
              {chatroomMembers.length === 0 ? (
                <div className="gm-section-empty">No members in this chatroom yet.</div>
              ) : (
                <div className="spin-member-chips">
                  {chatroomMembers.map((member, idx) => {
                    const key = member.id || member.name
                    const included = !excludedIds.has(key)
                    const dotColor = WHEEL_COLORS[idx % WHEEL_COLORS.length]
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`spin-member-chip ${included ? 'included' : ''}`}
                        onClick={() => toggleMemberIncluded(member)}
                        disabled={spinning}
                      >
                        <span
                          className="gm-section-dot"
                          style={{ background: included ? dotColor : '#c5ceca' }}
                        />
                        <span>{member.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              className="primary-button"
              style={{ width: '100%', justifyContent: 'center', marginTop: 14 }}
              disabled={spinning || wheelMembers.length === 0}
              onClick={handleSpin}
            >
              {spinning ? 'Spinning...' : winner ? 'Spin again' : 'Spin the wheel'}
            </button>
          </div>
        </div>

        {winner && (
          <div className="spin-winner-card">
            <div>
              <div className="eyebrow" style={{ marginBottom: 2 }}>
                Selected member
              </div>
              <strong>🎉 {winner.name}</strong>
            </div>
            {(selectedTask || isNewTaskMode) && (
              <div className="spin-winner-actions">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={assigning}
                  onClick={() => handleAssignWinner({ announce: false })}
                >
                  {assigning ? 'Assigning...' : 'Assign task'}
                </button>
                <button
                  type="button"
                  className="primary-button"
                  disabled={assigning}
                  onClick={() => handleAssignWinner({ announce: true })}
                >
                  {assigning ? 'Assigning...' : 'Assign & post to chat'}
                </button>
              </div>
            )}
          </div>
        )}

        {statusNote && <div className="spin-success-banner">{statusNote}</div>}
        {error && (
          <div className="error-banner" style={{ marginTop: 12, marginBottom: 0 }}>
            {error}
          </div>
        )}
      </div>
    </div>
  )
}
