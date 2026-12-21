/**
 * Sign-in and session, on the server.
 *
 * Supabase Auth issues the token; Postgres decides which rows that token may
 * read (row-level security). The client asks for "everything I can see" and the
 * server answers with that account's scope only, so no branch's numbers are ever
 * sent to a browser that should not hold them.
 */

import { backendEnabled, backendSignIn, backendGuestSignIn, backendSignOut, backendSession, backendMember, backendRecords, rememberQualifiedRecords, backendMemberRaw } from './backend'
import { hydrate, clearData, setScope, select } from './store'

/**
 * The seeded demonstration company. Its figures are invented, so every screen in
 * it carries the notice, and a guest here is shown the whole product read-only
 * rather than the trimmed investor menu.
 */
export const DEMO_TENANT = 'pvm-demo'

let account = null
const listeners = new Set()

export class AuthError extends Error {
  constructor(code, message) {
    super(message || code)
    this.code = code
  }
}

function announce() {
  for (const fn of listeners) {
    try {
      fn(account)
    } catch {
      /* ignore */
    }
  }
}

export function getAccount() {
  return account
}

export function onSessionChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const cap = (s) => String(s || '').replace(/(^|\s|-)([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/-/g, ' ')

function profileFrom(member) {
  const users = select('governance_users', {}, { limit: 0 })
  const roles = select('governance_roles', {}, { limit: 0 })
  const email = String(member.email || '').toLowerCase()
  const u = users.find((x) => String(x.email || '').toLowerCase() === email) || {}
  /**
   * An invited account has a member row from the server but no profile row yet,
   * so its roles are the ones the invitation assigned. Falling back to them is
   * what makes an invitation produce a working account instead of one that
   * signs in and can do nothing.
   */
  const roleIds = (Array.isArray(u.roleIds) && u.roleIds.length ? u.roleIds : member.role_ids) || []
  const permissions = new Set()
  const roleLabels = []
  for (const rid of roleIds) {
    const r = roles.find((x) => x.id === rid)
    if (!r) continue
    roleLabels.push({ id: rid, nameEn: r.nameEn || r.name || rid, nameAr: r.nameAr || r.nameEn || rid })
    for (const p of r.permissions || []) permissions.add(p)
  }
  const branches = select('branches', {}, { limit: 0 })
  const branchIds =
    member.scope_type === 'branch'
      ? [member.scope_id]
      : member.scope_type === 'region'
        ? branches.filter((b) => String(b.govEn || '').toLowerCase().replace(/[^a-z0-9]+/g, '-') === member.scope_id).map((b) => b.id)
        : null
  const branch = member.scope_type === 'branch' ? branches.find((b) => b.id === member.scope_id) : null
  const govBranch = member.scope_type === 'region' ? branches.find((b) => String(b.govEn || '').toLowerCase().replace(/[^a-z0-9]+/g, '-') === member.scope_id) : null
  const scopeLabelEn =
    member.scope_type === 'tenant'
      ? 'Whole organisation'
      : member.scope_type === 'region'
        ? `${govBranch?.govEn || cap(member.scope_id)} region`
        : `${branch?.nameEn || member.scope_id} branch`
  const scopeLabelAr =
    member.scope_type === 'tenant'
      ? 'المؤسسة بالكامل'
      : member.scope_type === 'region'
        ? `إقليم ${govBranch?.govAr || member.scope_id}`
        : `فرع ${branch?.nameAr || member.scope_id}`
  return {
    email: member.email,
    nameEn: u.nameEn || member.full_name || member.email,
    nameAr: u.nameAr || member.full_name || member.email,
    jobTitleEn: u.jobTitleEn || '',
    jobTitleAr: u.jobTitleAr || '',
    roleIds,
    roleLabels,
    permissions: [...permissions],
    scopeType: member.scope_type,
    scopeId: member.scope_id || 'tenant',
    scopeLabelEn,
    scopeLabelAr,
    branchIds,
    isOwner: Boolean(member.is_owner),
    isGuest: member.role === 'viewer',
    /**
     * The seeded demonstration company. Its figures are invented, so the shell
     * says so on every screen, and a guest here is allowed the whole menu in
     * view mode rather than the trimmed investor menu.
     */
    isDemoTenant: member.tenant_id === DEMO_TENANT,
    tenantId: member.tenant_id || '',
    email: member.email || '',
    canWrite: Boolean(member.can_write),
    memberId: member.id,
  }
}

async function loadEverything() {
  const records = await backendRecords()
  if (typeof window !== 'undefined') window.__pvmRecords = Array.isArray(records) ? records.length : String(records)
  const member = await backendMemberRaw().catch(() => null)
  rememberQualifiedRecords(records, member?.tenant_id)
  hydrate(records)
  // The server already applied the scope; nothing to filter again here.
  setScope(null)
  return records
}

export async function signIn(email, password) {
  if (!backendEnabled) throw new AuthError('unavailable', 'The server is not configured for this build.')
  try {
    await backendSignIn(email, password)
  } catch (e) {
    if (String(e.message) === 'INVALID_CREDENTIALS') {
      throw new AuthError('credentials', 'That email and password do not match an account.')
    }
    throw new AuthError('unavailable', 'Sign-in is unavailable right now. Try again in a moment.')
  }
  return finishSignIn()
}

/** Everything that happens once the server has issued a session. */
async function finishSignIn() {
  let member = null
  try {
    member = await backendMember()
  } catch {
    member = null
  }
  if (!member) {
    await backendSignOut().catch(() => {})
    throw new AuthError('inactive', 'This account has no access record. Ask a tenant administrator.')
  }
  if (member.status !== 'active') {
    await backendSignOut().catch(() => {})
    throw new AuthError('inactive', 'This account is not active. Ask a tenant administrator to restore it.')
  }
  await loadEverything()
  account = profileFrom(member)
  announce()
  return account
}

/**
 * The public demo guest: one press, no credentials typed and none in the bundle.
 * The session belongs to the read-only demo account, which the server scopes to
 * the seeded demonstration company.
 */
export async function signInGuest() {
  if (!backendEnabled) throw new AuthError('unavailable', 'The server is not configured for this build.')
  try {
    await backendGuestSignIn()
  } catch {
    throw new AuthError('unavailable', 'The demo is unavailable right now. Try again in a moment.')
  }
  return finishSignIn()
}

/**
 * Restore a stored session after a reload.
 *
 * A dropped connection is not a sign-out. The previous version cleared the
 * session on any failure, so a flaky network at load time threw the person back
 * to the login screen and cost them their session for a reason that had nothing
 * to do with their account. Now the stored session is kept unless the server
 * actually says the account is gone or inactive; the worst case is one reload
 * that shows the login screen while the session underneath is still there.
 */
export async function restore() {
  if (!backendEnabled) return null
  const session = await backendSession().catch(() => null)
  if (!session) return null

  let member = null
  try {
    member = await backendMember()
  } catch {
    // One retry, then keep the session and let the next load try again.
    await new Promise((r) => setTimeout(r, 600))
    try {
      member = await backendMember()
    } catch {
      return null
    }
  }

  // This answer did come from the server: the account is gone or inactive.
  if (!member || member.status !== 'active') {
    await backendSignOut().catch(() => {})
    return null
  }

  try {
    await loadEverything()
  } catch {
    // Signed in and active; only the data did not arrive. Keep the session.
    return null
  }

  account = profileFrom(member)
  announce()
  return account
}

export function clear() {
  account = null
  clearData()
  announce()
}

export async function signOut() {
  try {
    await backendSignOut()
  } catch {
    /* the local session is dropped either way */
  }
  clear()
}

export function isSignedIn() {
  return Boolean(account)
}
