import { createContext, useContext, useEffect, useState } from 'react'
import { api, setLocalToken } from './api.js'
import { supabase } from './supabase.js'

const AuthContext = createContext(null)

const DEFAULT_PROFILE = {
  id: 'user-alex-morgan',
  full_name: 'Alex Morgan',
  email: 'alex.morgan@university.edu',
  major: 'Computer Science',
  role_label: 'Student',
  avatar_initials: 'AM',
}

export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(DEFAULT_PROFILE)
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(true)

  const refreshProfile = async () => {
    try {
      const [{ profile: p }, { notifications }] = await Promise.all([
        api('/auth/me'),
        api('/notifications').catch(() => ({ notifications: [] })),
      ])
      if (p) setProfile(p)
      setUnreadCount((notifications || []).filter((n) => !n.is_read).length)
      setIsAuthenticated(true)
    } catch {
      // Fallback to default Alex Morgan demo state if backend is offline
      setProfile(DEFAULT_PROFILE)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refreshProfile()
  }, [])

  const login = async ({ email, password }) => {
    if (supabase) {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
    } else {
      const data = await api('/auth/login', { method: 'POST', body: { email, password } })
      setLocalToken(data.token)
    }
    await refreshProfile()
  }

  const register = async ({ full_name, email, password, major }) => {
    if (supabase) {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name, major } },
      })
      if (error) throw error
    } else {
      const data = await api('/auth/register', { method: 'POST', body: { full_name, email, password, major } })
      setLocalToken(data.token)
    }
    await refreshProfile()
  }

  const updateProfile = async (updates) => {
    const data = await api('/auth/me', { method: 'PATCH', body: updates })
    if (data.profile) setProfile(data.profile)
    return data.profile
  }

  const logout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    setLocalToken(null)
    setIsAuthenticated(false)
  }

  const continueAsDemo = async () => {
    setLocalToken('local:user-alex-morgan')
    await refreshProfile()
  }

  return (
    <AuthContext.Provider
      value={{
        profile,
        unreadCount,
        setUnreadCount,
        loading,
        isAuthenticated,
        login,
        register,
        logout,
        updateProfile,
        continueAsDemo,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
