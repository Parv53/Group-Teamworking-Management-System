import { useState } from 'react'
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  LeaderIcon,
  LinkIcon,
  MemberIcon,
  QrCodeIcon,
  UsersIcon,
} from '@/shared/Icons.jsx'
import QrCodeSvg from '@/shared/QrCodeSvg.jsx'

export default function GroupMembersPanel({
  assignmentId,
  assignmentTitle,
  members,
  currentUserId,
  currentUserEmail,
}) {
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false)
  const [inviteMethod, setInviteMethod] = useState('link')
  const [copied, setCopied] = useState(false)

  const inviteUrl = `${window.location.origin}/assignments/join/${assignmentId}`

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="panel-card">
      <div className="panel-head">
        <div>
          <h3>Group members</h3>
          <p>
            {members.length} {members.length === 1 ? 'member' : 'members'} in this assignment room.
          </p>
        </div>
        <button
          type="button"
          className="primary-button"
          onClick={() => {
            setCopied(false)
            setIsInviteModalOpen(true)
          }}
        >
          + Invite Member
        </button>
      </div>

      {members.length === 0 ? (
        <div className="empty-state">No members in this group yet.</div>
      ) : (
        <div className="member-list">
          {members.map((member, index) => {
            const isYou =
              (currentUserId && member.user_id === currentUserId) ||
              (currentUserEmail && member.email?.toLowerCase() === currentUserEmail.toLowerCase())
            const roleLabel = member.role === 'Leader' ? 'Leader' : 'Member'

            return (
              <div className="member-row" key={member.id || index}>
                <div className={`member-avatar tone-${index % 4}`}>
                  {member.initials || member.name?.slice(0, 2).toUpperCase() || 'M'}
                </div>
                <div className="member-meta">
                  <div className="member-name">
                    <span>{member.name}</span>
                    {isYou && <span className="you-tag">You</span>}
                  </div>
                  <div className="member-email">{member.email || 'No email listed'}</div>
                </div>
                <span className={`role-badge ${roleLabel.toLowerCase()}`}>
                  {roleLabel === 'Leader' ? <LeaderIcon /> : <MemberIcon />}
                  {roleLabel}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {isInviteModalOpen && (
        <div className="modal-backdrop" onMouseDown={() => setIsInviteModalOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-member-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => setIsInviteModalOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <UsersIcon />
            </span>
            <h2 id="invite-member-title">Invite member</h2>
            <p>
              Share an invite link or let teammates scan the QR code to join{' '}
              <strong>{assignmentTitle || 'this assignment room'}</strong>.
            </p>

            <div className="invite-method-tabs" role="tablist" aria-label="Invite method">
              <button
                type="button"
                role="tab"
                aria-selected={inviteMethod === 'link'}
                className={`invite-method-tab ${inviteMethod === 'link' ? 'active' : ''}`}
                onClick={() => setInviteMethod('link')}
              >
                <span className="meta-icon">
                  <LinkIcon />
                </span>
                Invite link
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inviteMethod === 'qr'}
                className={`invite-method-tab ${inviteMethod === 'qr' ? 'active' : ''}`}
                onClick={() => setInviteMethod('qr')}
              >
                <span className="meta-icon">
                  <QrCodeIcon />
                </span>
                QR code
              </button>
            </div>

            {inviteMethod === 'link' ? (
              <div className="invite-link-section">
                <label htmlFor="invite-link-input">Shareable invite link</label>
                <div className="invite-link-row">
                  <input
                    id="invite-link-input"
                    type="text"
                    readOnly
                    value={inviteUrl}
                    onFocus={(e) => e.target.select()}
                  />
                  <button type="button" className="primary-button" onClick={handleCopyLink}>
                    <span className="meta-icon">
                      {copied ? <CheckIcon /> : <CopyIcon />}
                    </span>
                    {copied ? 'Copied!' : 'Copy link'}
                  </button>
                </div>
                <p className="invite-hint">
                  Anyone signed in to SYNCD-UP who opens this link will join as a group member.
                </p>
              </div>
            ) : (
              <div className="invite-qr-section">
                <div className="invite-qr-card">
                  <QrCodeSvg value={inviteUrl} size={196} />
                </div>
                <p className="invite-qr-caption">
                  Scan this QR code with a phone camera to open the invite link and join the room.
                </p>
                <button type="button" className="secondary-button" onClick={handleCopyLink}>
                  <span className="meta-icon">
                    {copied ? <CheckIcon /> : <CopyIcon />}
                  </span>
                  {copied ? 'Link copied!' : 'Copy invite link'}
                </button>
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIsInviteModalOpen(false)}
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
