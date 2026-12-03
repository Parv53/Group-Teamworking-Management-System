import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/shared/AuthContext.jsx'

export default function RegisterPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [major, setMajor] = useState('Computer Science')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register({ full_name: fullName, email, password, major })
      navigate('/assignments')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span>
            SYNCD<span className="brand-accent">-UP</span>
          </span>
        </div>

        <div>
          <h1>Collaborate with clarity across every course.</h1>
          <p>
            Create your student profile to join subject rooms, manage team tasks, and submit
            requirements on time.
          </p>
        </div>

        <div style={{ fontSize: 12, color: '#788b8f' }}>
          University Teamworking Management System
        </div>
      </section>

      <section className="auth-form-pane">
        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>Create account</h2>
          <p>Get started with your SYNCD-UP student workspace.</p>

          {error && <div className="error-banner">{error}</div>}

          <label className="field-label">
            Full name
            <input
              className="field-input"
              required
              placeholder="e.g. Alex Morgan"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>

          <label className="field-label" style={{ marginTop: 12 }}>
            University email
            <input
              type="email"
              className="field-input"
              required
              placeholder="alex.morgan@university.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="field-label" style={{ marginTop: 12 }}>
            Major / Department
            <input
              className="field-input"
              value={major}
              onChange={(e) => setMajor(e.target.value)}
            />
          </label>

          <label className="field-label" style={{ marginTop: 12 }}>
            Password
            <input
              type="password"
              className="field-input"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <button
            type="submit"
            className="primary-button"
            style={{ width: '100%', marginTop: 22 }}
            disabled={loading}
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>

          <p style={{ marginTop: 20, marginBottom: 0, textAlign: 'center', fontSize: 12, color: '#7c8987' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: '#263d40', fontWeight: 700 }}>
              Sign in
            </Link>
          </p>
        </form>
      </section>
    </div>
  )
}
