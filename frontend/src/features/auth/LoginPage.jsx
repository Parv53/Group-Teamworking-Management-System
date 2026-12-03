import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/shared/AuthContext.jsx'

export default function LoginPage() {
  const [email, setEmail] = useState('alex.morgan@university.edu')
  const [password, setPassword] = useState('password123')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login, continueAsDemo } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login({ email, password })
      navigate('/assignments')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleDemo = async () => {
    await continueAsDemo()
    navigate('/assignments')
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
          <h1>Keep every group assignment in sync.</h1>
          <p>
            Organize your courses into subject folders, coordinate topic submodule chats, track
            deliverables, and stay ahead of every deadline.
          </p>
        </div>

        <div style={{ fontSize: 12, color: '#788b8f' }}>
          University Teamworking Management System
        </div>
      </section>

      <section className="auth-form-pane">
        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>Welcome back</h2>
          <p>Sign in to access your subject rooms and team workspaces.</p>

          {error && <div className="error-banner">{error}</div>}

          <label className="field-label">
            University email
            <input
              type="email"
              className="field-input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="field-label" style={{ marginTop: 14 }}>
            Password
            <input
              type="password"
              className="field-input"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <div style={{ display: 'grid', gap: 10, marginTop: 22 }}>
            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
            <button type="button" className="secondary-button" onClick={handleDemo}>
              Continue as Alex Morgan (Demo)
            </button>
          </div>

          <p style={{ marginTop: 20, marginBottom: 0, textAlign: 'center', fontSize: 12, color: '#7c8987' }}>
            New to SYNCD-UP?{' '}
            <Link to="/register" style={{ color: '#263d40', fontWeight: 700 }}>
              Create an account
            </Link>
          </p>
        </form>
      </section>
    </div>
  )
}
