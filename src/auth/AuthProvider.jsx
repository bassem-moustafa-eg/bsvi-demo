import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { restore, signIn as doSignIn, signInGuest as doSignInGuest, signOut as doSignOut, onSessionChange, AuthError } from '../lib/session'
import { backendAcceptInviteLink } from '../lib/backend'
import { enterAsGuest, guestTokenFromUrl, guestLinkStillLive, guestTokenStored, leaveGuest } from '../lib/guest'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [booting, setBooting] = useState(true)
  const [guestError, setGuestError] = useState(null)
  // An invitation or recovery link signs the person in but does not yet give
  // them a password. Remember that until they have chosen one.
  const [inviteMode, setInviteMode] = useState(() => {
    if (typeof window === 'undefined') return false
    const hash = window.location.hash || ''
    return /access_token=/.test(hash) && /type=(invite|recovery)/.test(hash)
  })

  useEffect(() => {
    let alive = true
    const boot = async () => {
      // An invitation link: take the tokens, then let the person choose a
      // password before they reach any company screen.
      try {
        if (await backendAcceptInviteLink()) setInviteMode(true)
      } catch {
        /* a bad or expired link falls through to the normal sign-in screen */
      }
      // An investor link carries its own token: exchange it for the read-only
      // guest session before anything else, so the visitor never meets a login.
      const token = guestTokenFromUrl()
      if (token) {
        try {
          const guest = await enterAsGuest(token)
          if (alive) setUser(guest)
          return
        } catch (err) {
          leaveGuest()
          if (alive) setGuestError(err?.message || 'This link cannot be opened.')
          window.history.replaceState(null, '', `${window.location.pathname}#/`)
        }
      }
      try {
        const u = await restore()
        if (u?.isGuest) {
          const live = await guestLinkStillLive()
          if (!live.ok) {
            leaveGuest()
            await doSignOut()
            if (alive) {
              setUser(null)
              setGuestError(live.message)
            }
            return
          }
        }
        if (!u && guestTokenStored()) {
          // The session is gone and a guest link is on this device: say whether
          // the link was revoked or expired, rather than showing a bare login.
          const live = await guestLinkStillLive()
          if (!live.ok) {
            leaveGuest()
            if (alive) setGuestError(live.message)
          }
        }
        if (alive) setUser(u)
      } catch {
        /* stay signed out */
      }
    }
    boot().finally(() => { if (alive) setBooting(false) })
    const off = onSessionChange((u) => setUser(u))
    return () => { alive = false; off() }
  }, [])

  const signIn = useCallback(async (email, password) => {
    const u = await doSignIn(email, password)
    setUser(u)
    return u
  }, [])

  /** The public demo guest: one press, read-only, nothing typed. */
  const signInGuest = useCallback(async () => {
    const u = await doSignInGuest()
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
      guestError,
      inviteMode,
      clearInvite: () => setInviteMode(false),
      signIn,
      signInGuest,
      signOut,
      /** Permission gate. The owner holds every permission by definition. */
      can: (perm) => Boolean(user) && (user.isOwner || !perm || permissions.has(perm)),
      canAny: (list) => Boolean(user) && (user.isOwner || (list || []).some((p) => permissions.has(p))),
      scopeLabel: user ? (user.scopeLabelEn && user.scopeLabelAr ? user : user) : null,
      AuthError,
    }
  }, [user, booting, inviteMode, signIn, signInGuest, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

export default AuthProvider
