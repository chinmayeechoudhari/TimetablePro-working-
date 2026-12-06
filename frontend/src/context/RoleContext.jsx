import { createContext, useContext, useState } from 'react'

const STORAGE_KEY = 'timetable_pro_role_session'

export const ROLE_PINS = {
  admin: '1234',
  teacher: '1111',
}

const RoleContext = createContext(null)

function readStoredSession() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && ['admin', 'teacher', 'student'].includes(parsed.role)) {
      return parsed
    }
  } catch {
    // ignore storage errors
  }
  return null
}

export function RoleProvider({ children }) {
  const [session, setSession] = useState(() => readStoredSession())

  function enterRole(nextSession) {
    setSession(nextSession)
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession))
    } catch {
      // ignore storage errors
    }
  }

  function exitRole() {
    setSession(null)
    try {
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
  }

  const role = session?.role || null
  const value = {
    session,
    role,
    isAdmin: role === 'admin',
    isTeacher: role === 'teacher',
    isStudent: role === 'student',
    isAuthenticated: Boolean(role),
    enterRole,
    exitRole,
  }

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>
}

export function useRole() {
  const ctx = useContext(RoleContext)
  if (!ctx) {
    throw new Error('useRole must be used within a RoleProvider')
  }
  return ctx
}
