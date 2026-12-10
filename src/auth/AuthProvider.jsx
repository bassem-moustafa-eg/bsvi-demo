import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { restore, signIn as doSignIn, signOut as doSignOut, onSessionChange, AuthError } from '../lib/session'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)

  useEffect(() => {
    let alive = true
    restore()
      .then((u) => { if (alive) setUser(u) })
      .catch(() => {})
      .finally(() => { if (alive) setBooting(false) })
    const off = onSessionChange((u) => setUser(u))
    return () => { alive = false; off() }
  }, [])

  const signIn = useCallback(async (email, password) => {
    const u = await doSignIn(email, password)
    setUser(u)
    return u
  }, [])

  const signOut = useCallback(() => {
    doSignOut()
    setUser(null)
  }, [])

  const value = useMemo(() => {
    const permissions = new Set(user?.permissions || [])
    return {
      user,
      booting,
      signIn,
      signOut,
      /** Permission gate. The owner holds every permission by definition. */
      can: (perm) => Boolean(user) && (user.isOwner || !perm || permissions.has(perm)),
      canAny: (list) => Boolean(user) && (user.isOwner || (list || []).some((p) => permissions.has(p))),
      scopeLabel: user ? (user.scopeLabelEn && user.scopeLabelAr ? user : user) : null,
      AuthError,
    }
  }, [user, booting, signIn, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

export default AuthProvider
