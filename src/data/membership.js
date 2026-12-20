/**
 * PVM membership layer — pure logic, no UI, no data access.
 *
 * Separates the authenticated identity from a tenant membership: a person may
 * hold several memberships, each with its own category, roles, scope and
 * status. A descriptive category never grants a permission by itself; the
 * effective permission set always comes from the roles plus the scope.
 *
 * Invitation tokens are generated with the platform CSPRNG and only their
 * SHA-256 digest is persisted — the plaintext token exists once, on the
 * inviter's screen, and cannot be recovered afterwards.
 */

// ── Member categories (descriptive only) ───────────────────

export const MEMBER_CATEGORIES = [
  { id: 'tenant-owner', en: 'Tenant owner', ar: 'مالك المؤسسة', external: false },
  { id: 'tenant-admin', en: 'Tenant administrator', ar: 'مسؤول المؤسسة', external: false },
  { id: 'executive', en: 'Executive', ar: 'تنفيذي', external: false },
  { id: 'manager', en: 'Manager', ar: 'مدير', external: false },
  { id: 'employee', en: 'Employee', ar: 'موظف', external: false },
  { id: 'analyst', en: 'Analyst', ar: 'محلل', external: false },
  { id: 'external-consultant', en: 'External consultant', ar: 'مستشار خارجي', external: true },
  { id: 'external-auditor', en: 'External auditor', ar: 'مراجع خارجي', external: true },
  { id: 'business-partner', en: 'Business partner', ar: 'شريك أعمال', external: true },
  { id: 'franchise-operator', en: 'Franchise operator', ar: 'مشغّل امتياز', external: true },
  { id: 'vendor', en: 'Vendor', ar: 'مورد', external: true },
  { id: 'read-only-guest', en: 'Read-only guest', ar: 'زائر للقراءة فقط', external: true },
]

export const categoryById = (id) => MEMBER_CATEGORIES.find((c) => c.id === id) || null
export const isExternalCategory = (id) => Boolean(categoryById(id)?.external)

/** Roles that need a second administrator's approval before an invitation goes out. */
export const PRIVILEGED_ROLES = ['tenant-admin', 'cfo', 'it-admin', 'internal-auditor']

/** Membership lifecycle states. */
export const MEMBER_STATES = ['active', 'invited', 'suspended', 'deactivated']

// ── Tenant access policy ───────────────────────────────────

export const DEFAULT_ACCESS_POLICY = {
  allowExternal: true,
  inviteRoles: ['tenant-admin', 'ceo', 'cfo', 'coo', 'regional-manager', 'branch-manager', 'analyst', 'internal-auditor', 'finance-officer', 'data-manager', 'it-admin'],
  defaultRoleId: 'analyst',
  defaultExpiryDays: 14,
  domainAllowlist: [],
  requireApprovalForPrivileged: true,
  guestExport: false,
  guestMaxDays: 30,
  selfRegistration: false,
  mfaReadiness: 'not-configured',
  ssoReadiness: 'not-configured',
  seatLimit: 25,
  guestAllowance: 5,
}

export function readPolicy(row) {
  const r = row || {}
  const pick = (key) => (r[key] === undefined || r[key] === null ? DEFAULT_ACCESS_POLICY[key] : r[key])
  return {
    allowExternal: Boolean(pick('allowExternal')),
    inviteRoles: Array.isArray(r.inviteRoles) && r.inviteRoles.length ? r.inviteRoles : DEFAULT_ACCESS_POLICY.inviteRoles,
    defaultRoleId: pick('defaultRoleId'),
    defaultExpiryDays: Number(pick('defaultExpiryDays')) || 14,
    domainAllowlist: Array.isArray(r.domainAllowlist) ? r.domainAllowlist : [],
    requireApprovalForPrivileged: Boolean(pick('requireApprovalForPrivileged')),
    guestExport: Boolean(pick('guestExport')),
    guestMaxDays: Number(pick('guestMaxDays')) || 30,
    selfRegistration: Boolean(pick('selfRegistration')),
    mfaReadiness: pick('mfaReadiness'),
    ssoReadiness: pick('ssoReadiness'),
    seatLimit: Number(pick('seatLimit')) || 25,
    guestAllowance: Number(pick('guestAllowance')) || 5,
  }
}

export const domainOf = (email) => String(email || '').split('@')[1]?.toLowerCase() || ''

export function validateEmail(email) {
  const value = String(email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return null
  return value
}

export function parseEmailList(text) {
  return [...new Set(
    String(text || '')
      .split(/[\s,;]+/)
      .map((v) => v.trim())
      .filter(Boolean),
  )]
}

// ── Invitation tokens ──────────────────────────────────────

function toBase64Url(bytes) {
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function randomId(prefix = 'inv') {
  const bytes = new Uint8Array(8)
  try {
    crypto.getRandomValues(bytes)
  } catch {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  return `${prefix}-${toBase64Url(bytes).toLowerCase()}`
}

/** SHA-256 hex digest. Throws when the browser exposes no Web Crypto. */
export async function sha256Hex(value) {
  if (!globalThis.crypto?.subtle) {
    const err = new Error('This browser context exposes no cryptographic digest, so invitation tokens cannot be verified here.')
    err.code = 'NO_CRYPTO'
    throw err
  }
  const data = new TextEncoder().encode(String(value))
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** A single-use token plus the digest that is all we persist. */
export async function createInviteToken() {
  const bytes = new Uint8Array(24)
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  const token = toBase64Url(bytes)
  const hash = await sha256Hex(token)
  return { token, hash, algorithm: 'SHA-256' }
}

// ── Invitation lifecycle ───────────────────────────────────

export const INVITE_STATES = ['awaiting-approval', 'ready', 'sent', 'accepted', 'failed', 'revoked', 'expired']

export function inviteState(inv, now = Date.now()) {
  if (!inv) return 'expired'
  if (inv.status === 'accepted' || inv.status === 'revoked' || inv.status === 'opened') return inv.status
  if (inv.expiresAt && new Date(inv.expiresAt).getTime() < now) return 'expired'
  return inv.status || 'ready'
}

export function inviteTone(state) {
  if (state === 'accepted') return 'pos'
  if (state === 'sent' || state === 'opened') return 'info'
  if (state === 'awaiting-approval') return 'warn'
  if (state === 'failed' || state === 'expired') return 'warn'
  if (state === 'revoked') return 'neutral'
  return 'neutral'
}

export const daysFromNow = (days) => {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + Number(days || 0))
  return d.toISOString()
}

/**
 * Which permissions the inviter is trying to hand out that they do not hold
 * themselves. An inviter can never delegate more than they possess, whatever
 * the role template says.
 */
export function delegationCheck(inviterPerms, rolePermissions) {
  const have = inviterPerms instanceof Set ? inviterPerms : new Set(inviterPerms || [])
  const blocked = (rolePermissions || []).filter((p) => !have.has(p))
  return { blocked, ok: blocked.length === 0 }
}

/** A scoped inviter cannot widen access beyond their own scope. */
export function scopeDelegationIssue(inviter, scopeType) {
  const own = inviter?.scopeType || 'tenant'
  if (own === 'tenant') return null
  if (!scopeType || scopeType === 'tenant') return 'widens'
  if (scopeType !== own) return 'widens'
  return null
}

// ── Invitation email copy ──────────────────────────────────

export function invitationEmail({
  lang = 'en',
  orgName,
  inviterName,
  roleName,
  scopeName,
  expiresAt,
  token,
  acceptUrl,
  note,
  signature,
}) {
  const when = expiresAt ? new Date(expiresAt).toISOString().slice(0, 16).replace('T', ' UTC ') : ''
  if (lang === 'ar') {
    return {
      subject: `دعوة للانضمام إلى ${orgName} على منصة PVM`,
      body: [
        `دعاك ${inviterName} للانضمام إلى ${orgName} على منصة PVM بصفة «${roleName}» ونطاق «${scopeName}».`,
        note ? `ملاحظة من المُرسِل: ${note}` : '',
        `رمز الدعوة: ${token}`,
        `رابط القبول: ${acceptUrl}`,
        when ? `تنتهي صلاحية الدعوة في ${when}.` : '',
        'الدعوة أحادية الاستخدام ومرتبطة بهذا البريد الإلكتروني. افتح صفحة الدعوات في التطبيق وأدخل الرمز لإكمال الانضمام.',
        signature ? `— ${signature}` : '',
      ].filter(Boolean).join('\n\n'),
    }
  }
  return {
    subject: `You are invited to ${orgName} on PVM`,
    body: [
      `${inviterName} invited you to join ${orgName} on PVM as ${roleName}, scoped to ${scopeName}.`,
      note ? `Note from the inviter: ${note}` : '',
      `Invitation token: ${token}`,
      `Accept: ${acceptUrl}`,
      when ? `This invitation expires ${when}.` : '',
      'The token is single-use and bound to this email address. Open the Invitations screen in the app and enter the token to complete the join.',
      signature ? `— ${signature}` : '',
    ].filter(Boolean).join('\n\n'),
  }
}

// ── Membership helpers ─────────────────────────────────────

export const memberTone = (status) => {
  if (status === 'active') return 'pos'
  if (status === 'invited') return 'info'
  if (status === 'suspended') return 'warn'
  return 'neutral'
}

/** Consecutive days from the last activity; null when never seen. */
export function inactiveDays(lastActive) {
  if (!lastActive) return null
  const then = new Date(lastActive).getTime()
  if (Number.isNaN(then)) return null
  return Math.floor((Date.now() - then) / 86400000)
}

/** Guests default to read-only with export disabled. */
export function guestDefaults(category) {
  const external = isExternalCategory(category)
  return { readOnly: external, exportAllowed: false }
}

/** Pre-subscription entitlements: recorded configuration, not billing. */
export function membershipEntitlements(policy, members) {
  const seats = members.filter((m) => !isExternalCategory(m.category)).length
  const guests = members.filter((m) => isExternalCategory(m.category)).length
  return {
    seats: { limit: policy.seatLimit, used: seats, exceeded: seats > policy.seatLimit },
    guests: { limit: policy.guestAllowance, used: guests, exceeded: guests > policy.guestAllowance },
  }
}
