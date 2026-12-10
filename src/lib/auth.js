/**
 * Compatibility facade over the session module.
 * Several screens still ask "who is signed in?" through this shape.
 */
import { getAccount, onSessionChange, signIn as doSignIn, signOut as doSignOut, isSignedIn } from './session'

export const auth = {
  getCurrentUser() {
    const a = getAccount()
    if (!a) return null
    return {
      id: a.email,
      email: a.email,
      name: a.nameEn,
      nameAr: a.nameAr,
      roles: a.roleIds,
      permissions: a.permissions,
      scope: a.scopeId,
      isOwner: a.isOwner,
      user_metadata: { name: a.nameEn, nameAr: a.nameAr, role: a.roleIds?.[0] || '' },
    }
  },
  onAuthChange(cb) {
    try { cb(getAccount()) } catch { /* ignore */ }
    return onSessionChange(cb)
  },
  signIn: doSignIn,
  signOut: doSignOut,
  isAuthenticated: isSignedIn,
  isAppOwner() {
    return Boolean(getAccount() && getAccount().isOwner)
  },
}

export default auth
