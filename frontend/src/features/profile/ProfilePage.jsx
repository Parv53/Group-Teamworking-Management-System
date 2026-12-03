import { useEffect, useState } from 'react'
import { useAuth } from '@/shared/AuthContext.jsx'
import AppShell from '@/shared/AppShell.jsx'

export default function ProfilePage() {
  const { profile, updateProfile } = useAuth()
  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [major, setMajor] = useState(profile?.major || '')
  const [roleLabel, setRoleLabel] = useState(profile?.role_label || 'Student')
  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '')
      setMajor(profile.major || '')
      setRoleLabel(profile.role_label || 'Student')
    }
  }, [profile])

  const handleSave = async (e) => {
    e.preventDefault()
    if (!fullName.trim() || saving) return
    setSaving(true)
    setSavedNotice(false)
    try {
      await updateProfile({ full_name: fullName.trim(), major: major.trim(), role_label: roleLabel.trim() })
      setSavedNotice(true)
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppShell activeNavOverride="profile">
      <section className="profile-view">
        <div className="eyebrow">Your account</div>
        <h1>Profile</h1>
        <p>Manage your personal details and group preferences.</p>

        <div className="profile-card">
          <div className="profile-avatar">{profile?.avatar_initials || 'AM'}</div>
          <div>
            <h2>{profile?.full_name || 'Alex Morgan'}</h2>
            <p>{profile?.email || 'alex.morgan@university.edu'}</p>
            <span className="profile-tag">{profile?.major || 'Computer Science'}</span>
          </div>
        </div>

        <form className="profile-form-card" onSubmit={handleSave}>
          <h3>Account details</h3>
          <p style={{ fontSize: 12, color: '#7c8987' }}>
            Changes appear across your subject rooms, team badges, and sidebar.
          </p>

          <div className="form-grid">
            <label className="field-label">
              Full name
              <input
                className="field-input"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </label>
            <label className="field-label">
              Department / Major
              <input
                className="field-input"
                value={major}
                onChange={(e) => setMajor(e.target.value)}
              />
            </label>
          </div>

          <label className="field-label" style={{ marginTop: 14 }}>
            Role label
            <input
              className="field-input"
              value={roleLabel}
              onChange={(e) => setRoleLabel(e.target.value)}
              placeholder="Student"
            />
          </label>

          <div className="modal-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: '#487c72', fontWeight: 600 }}>
              {savedNotice ? 'Profile saved!' : ''}
            </span>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </AppShell>
  )
}
