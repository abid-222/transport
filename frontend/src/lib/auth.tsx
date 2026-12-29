import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { apiFetch, setAccessToken } from './api'

export interface AuthUser {
  id: string
  email: string
  phone: string
  full_name: string
  roles: string[]
  counter_id: string | null
}

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  login: (identifier: string, password: string) => Promise<void>
  logout: () => Promise<void>
  hasAnyRole: (...roles: string[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

const IDLE_TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes for counter screens

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  const clearOfflinePassengerCache = useCallback(() => {
    try {
      localStorage.removeItem('deshline_offline_manifest')
      localStorage.removeItem('deshline_offline_trips')
      if ('indexedDB' in window) {
        indexedDB.deleteDatabase('deshline-ops-offline')
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' })
    } catch {
      // ignore network error on logout
    }
    setAccessToken(null)
    setUser(null)
    clearOfflinePassengerCache()
  }, [clearOfflinePassengerCache])

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await apiFetch<{ access_token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    })
    setAccessToken(res.access_token)
    setUser(res.user)
  }, [])

  useEffect(() => {
    let active = true
    apiFetch<{ access_token: string; user: AuthUser }>('/auth/refresh', { method: 'POST' })
      .then((res) => {
        if (!active) return
        setAccessToken(res.access_token)
        setUser(res.user)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  // Counter screen 10-minute inactivity auto-logout
  useEffect(() => {
    if (!user) return
    const isCounterStaff = user.roles.some((r) => r === 'counter_manager' || r === 'booking_clerk')
    if (!isCounterStaff) return

    let timer = window.setTimeout(() => {
      void logout()
    }, IDLE_TIMEOUT_MS)

    const reset = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void logout()
      }, IDLE_TIMEOUT_MS)
    }

    const events = ['mousemove', 'keydown', 'click', 'touchstart']
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }))
    return () => {
      window.clearTimeout(timer)
      events.forEach((ev) => window.removeEventListener(ev, reset))
    }
  }, [user, logout])

  const hasAnyRole = useCallback(
    (...roles: string[]) => {
      if (!user) return false
      if (user.roles.includes('super_admin')) return true
      return roles.some((r) => user.roles.includes(r))
    },
    [user],
  )

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, hasAnyRole }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
