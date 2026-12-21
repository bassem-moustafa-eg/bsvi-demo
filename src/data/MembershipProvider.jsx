import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { db } from '../lib/db'
import { email } from '../lib/email'
import { callAdminInvite, supabase } from '../lib/backend'
import { useLiveShared } from '../lib/useLive'
import { useGovernance } from './GovernanceProvider'
import { effectivePermissions } from './governance'
import {
  PRIVILEGED_ROLES,
  categoryById,
  createInviteToken,
  daysFromNow,
  delegationCheck,
  inviteState,
  invitationEmail,
  isExternalCategory,
  parseEmailList,
  randomId,
  readPolicy,
  scopeDelegationIssue,
  sha256Hex,
  validateEmail,
} from './membership'

const MembershipContext = createContext(null)

const INVITES = 'membership_invitations'
const POLICY = 'tenant_access_policy'

/**
 * Tenant membership data layer: invitations with real single-use tokens,
 * invitation delivery through the platform mailer (never faked), acceptance,
 * revocation, and the tenant access policy.
 *
 * Invitation rows are written `creator-and-admin` — the inviter and the app's
 * administrators can read them; nobody else can, even with the app's address.
 */
export function MembershipProvider({ children }) {
  const { me, users, roles, can, logEvent, settings } = useGovernance()

  const invitesQ = useLiveShared(INVITES, { order: '-createdAt' })
  const policyQ = useLiveShared(POLICY)

  const [busy, setBusy] = useState(false)
  const [lastError, setLastError] = useState(null)

  // Two kinds of row live in this collection: the operator's own pre-send
  // records (approval flow) and the records the server writes when it really
  // delivers something. The server's state is the truth, so it wins.
  const allInviteRows = invitesQ.data || []
  const serverByToken = useMemo(() => {
    const map = {}
    for (const row of allInviteRows) {
      if (row?.token) map[row.token] = row
    }
    return map
  }, [allInviteRows])

  const invitations = useMemo(() => {
    const clientRows = allInviteRows.filter((row) => !row.token)
    const serverRows = allInviteRows.filter((row) => row.token)
    const clientEmails = new Set(clientRows.map((row) => String(row.email || '').toLowerCase()))
    const serverByEmail = {}
    for (const row of serverRows) serverByEmail[String(row.email || '').toLowerCase()] = row
    const merged = clientRows.map((row) => {
      const server = serverByEmail[String(row.email || '').toLowerCase()]
      if (!server) return row
      return {
        ...row,
        roleId: row.roleId || server.roleId || '',
        status: server.state || row.status,
        channel: server.channel || row.channel || 'email',
        openedAt: server.openedAt || '',
        acceptedAt: server.acceptedAt || '',
        sentAt: server.sentAt || row.sentAt || '',
        sends: server.sends || row.sends || 1,
        serverToken: row.serverToken || server.token || '',
        serverRecord: server,
      }
    })
    // Server records with no row of our own (created outside this screen) still
    // belong in the list: they are real invitations.
    const orphans = serverRows.filter((row) => !clientEmails.has(String(row.email || '').toLowerCase()))
    return [...merged, ...orphans].sort((a, b) => String(b.createdAt || b.sentAt || '').localeCompare(String(a.createdAt || a.sentAt || '')))
  }, [allInviteRows])

  const policyRow = (policyQ.data || []).find((r) => r.id === 'main') || null
  const policy = useMemo(() => readPolicy(policyRow), [policyRow])

  /** Members = the tenant roster, annotated with a category and external flag. */
  const members = useMemo(
    () =>
      (users || []).map((u) => {
        const category = u.memberCategory || (isExternalCategory(u.category) ? u.category : 'employee')
        return {
          ...u,
          category,
          external: isExternalCategory(category),
          categoryLabel: categoryById(category),
        }
      }),
    [users],
  )

  const guests = useMemo(() => members.filter((m) => m.external), [members])

  // ── invitation creation ──────────────────────────────────

  const createInvitations = useCallback(
    async ({ emails, category, roleIds, scopeType, scopeId, expiryDays, note }) => {
      setBusy(true)
      setLastError(null)
      const created = []
      const blocked = []
      try {
        const addresses = parseEmailList(emails)
        if (!addresses.length) throw new Error('NO_RECIPIENTS')
        if (isExternalCategory(category) && !policy.allowExternal) {
          addresses.forEach((a) => blocked.push({ email: a, reason: 'external-disabled' }))
          return { created, blocked }
        }
        for (const address of addresses) {
          const valid = validateEmail(address)
          if (!valid) {
            blocked.push({ email: address, reason: 'invalid' })
            continue
          }
          if (policy.domainAllowlist.length) {
            const domain = valid.split('@')[1]
            if (!policy.domainAllowlist.map((d) => d.toLowerCase()).includes(domain)) {
              blocked.push({ email: address, reason: 'domain' })
              continue
            }
          }
          // A role the tenant does not have would create an account that can
          // sign in and do nothing. Refuse it here rather than resolve it to no
          // permissions later.
          const unknown = (roleIds || []).filter((rid) => !(roles || []).some((r) => r.id === rid))
          if (unknown.length) {
            blocked.push({ email: address, reason: 'unknown-role', detail: unknown.join(', ') })
            continue
          }
          // delegation: the inviter may only hand out what they hold
          const rolePerms = (roleIds || []).flatMap((rid) => {
            const role = (roles || []).find((r) => r.id === rid)
            return role?.permissions || []
          })
          const inviterPerms = me?.isOwner
            ? new Set((roles || []).flatMap((r) => r.permissions || []))
            : effectivePermissions(me?.roleIds, roles)
          const delegation = delegationCheck(inviterPerms, rolePerms)
          if (!delegation.ok) {
            blocked.push({ email: address, reason: 'delegation', detail: delegation.blocked.length })
            continue
          }
          const widen = scopeDelegationIssue(me, scopeType)
          if (widen) {
            blocked.push({ email: address, reason: 'scope' })
            continue
          }

          const { token, hash, algorithm } = await createInviteToken()
          const id = randomId('inv')
          const requiresApproval =
            policy.requireApprovalForPrivileged && (roleIds || []).some((r) => PRIVILEGED_ROLES.includes(r))
          const row = {
            id,
            email: valid,
            category,
            external: isExternalCategory(category),
            roleIds: roleIds || [],
            scopeType: scopeType || 'tenant',
            scopeId: scopeId || '',
            note: note || '',
            status: requiresApproval ? 'awaiting-approval' : 'ready',
            requiresApproval,
            tokenHash: hash,
            tokenAlgo: algorithm,
            expiryDays: Number(expiryDays) || policy.defaultExpiryDays,
            expiresAt: daysFromNow(Number(expiryDays) || policy.defaultExpiryDays),
            createdAt: new Date().toISOString(),
            createdBy: me?.id || '',
            createdByNameEn: me?.nameEn || '',
            createdByNameAr: me?.nameAr || '',
            attempts: [],
          }
          await db.insertShared(INVITES, row, id, { visibleTo: 'creator-and-admin', writableBy: 'anyone' })
          created.push({ ...row, token })
          await logEvent({
            action: 'membership.invite_created',
            resourceType: 'invitation',
            resourceId: id,
            target: valid,
            detail: `category ${category}, roles ${(roleIds || []).join(', ') || 'none'}, ${requiresApproval ? 'awaiting second approval' : 'ready to send'}`,
          })
        }
        invitesQ.refetch?.()
        return { created, blocked }
      } catch (err) {
        setLastError(err)
        throw err
      } finally {
        setBusy(false)
      }
    },
    [me, roles, policy, logEvent, invitesQ],
  )

  // ── delivery (real mailer, never simulated) ──────────────

  const sendInvitation = useCallback(
    async (inv, opts = {}) => {
      if (!inv) return null
      const channel = opts.channel || inv.channel || 'email'
      setBusy(true)
      setLastError(null)
      try {
        const attempt = { at: new Date().toISOString(), by: me?.id || '', channel, result: 'pending' }
        const data = await callAdminInvite({
          email: inv.email,
          roleId: (inv.roleIds || [])[0] || inv.roleId || 'analyst',
          scopeType: inv.scopeType || 'tenant',
          scopeId: inv.scopeId || null,
          name: inv.nameEn || inv.name || inv.email,
          expiryDays: Number(inv.expiryDays) || Number(inv.days) || policy?.defaultExpiryDays || 7,
          note: inv.note || '',
          channel,
          inviterName: me?.nameAr || me?.nameEn || me?.email || '',
          roleLabel: (() => {
            const rid = (inv.roleIds || [])[0] || inv.roleId || 'analyst'
            const row = (roles || []).find((r) => r.id === rid)
            return row?.nameAr || row?.nameEn || ''
          })(),
          redirectTo: import.meta.env.VITE_APP_URL || `${window.location.origin}${window.location.pathname}`,
        })
        const sent = data?.state === 'sent'
        if (sent) attempt.result = 'accepted'
        else {
          attempt.result = 'failed'
          attempt.code = data?.error || 'NOT_DELIVERED'
          attempt.reason = data?.error || data?.warning || 'the server did not deliver the invitation'
        }
        await db.updateShared(INVITES, inv.id, {
          status: sent ? 'sent' : 'failed',
          channel,
          serverToken: data?.token || inv.serverToken || '',
          expiresAt: data?.expiresAt || inv.expiresAt,
          attempts: [...(inv.attempts || []), attempt],
          lastAttemptAt: attempt.at,
          lastErrorCode: attempt.code || '',
          lastErrorReason: attempt.reason || '',
        })
        await logEvent({
          action: sent ? 'membership.invite_sent' : 'membership.invite_failed',
          resourceType: 'invitation',
          resourceId: inv.id,
          target: inv.email,
          outcome: sent ? 'success' : 'failure',
          detail: sent ? `delivered by ${channel}` : attempt.reason,
        })
        invitesQ.refetch?.()
        return {
          ok: sent,
          state: data?.state || 'failed',
          channel,
          link: data?.link || '',
          token: data?.token || '',
          code: attempt.code || '',
          reason: attempt.reason || '',
        }
      } finally {
        setBusy(false)
      }
    },
    [me, logEvent, invitesQ, policy],
  )

  /** A fresh link for an invitation that is already recorded, inside the mail cap. */
  const resendInvitation = useCallback(
    async (inv, channel = 'email') => {
      // A server-created invitation's document id IS its token, so a row loaded
      // after a reload can still mint a fresh link; the hash is what is stored.
      const mintToken = inv?.serverToken || String(inv?.id || '')
      if (!mintToken) return { ok: false, reason: 'NOT_SENT_YET' }
      setBusy(true)
      try {
        const data = await callAdminInvite({
          action: 'resend',
          token: mintToken,
          channel,
          redirectTo: import.meta.env.VITE_APP_URL || `${window.location.origin}${window.location.pathname}`,
        })
        const ok = Boolean(data?.ok)
        await logEvent({
          action: ok ? 'membership.invite_resent' : 'membership.invite_resend_failed',
          resourceType: 'invitation',
          resourceId: inv.id,
          target: inv.email,
          outcome: ok ? 'success' : 'failure',
          detail: ok ? `re-sent by ${channel}` : data?.error || 'refused',
        })
        invitesQ.refetch?.()
        return { ok, link: data?.link || '', code: data?.error || '', minutes: data?.minutes || 0, limit: data?.limit || 0 }
      } finally {
        setBusy(false)
      }
    },
    [logEvent, invitesQ],
  )

  const approveInvitation = useCallback(
    async (inv) => {
      if (!inv) return
      if (!me || !PRIVILEGED_ROLES.includes(me.id) && !can('governance.review')) {
        setLastError(new Error('NOT_APPROVER'))
        return
      }
      if (inv.createdBy && inv.createdBy === me?.id) {
        setLastError(new Error('SELF_APPROVAL'))
        return
      }
      await db.updateShared(INVITES, inv.id, {
        status: 'ready',
        approvedBy: me?.id || '',
        approvedAt: new Date().toISOString(),
      })
      await logEvent({
        action: 'membership.invite_approved',
        resourceType: 'invitation',
        resourceId: inv.id,
        target: inv.email,
        detail: 'second approval for a privileged role',
      })
      invitesQ.refetch?.()
    },
    [me, can, logEvent, invitesQ],
  )

  const revokeInvitation = useCallback(
    async (inv) => {
      if (!inv) return { ok: false }
      const now = new Date().toISOString()
      let server = null
      if (inv.serverToken) {
        server = await callAdminInvite({ action: 'revoke', token: inv.serverToken })
        if (!server?.revoked) {
          setLastError(new Error(server?.error || 'REVOKE_FAILED'))
          return { ok: false, reason: server?.error || 'REVOKE_FAILED' }
        }
      }
      await db.updateShared(INVITES, inv.id, {
        status: 'revoked',
        revokedAt: now,
        cancelledAt: now,
        revokedBy: me?.id || '',
      })
      await logEvent({
        action: 'membership.invite_revoked',
        resourceType: 'invitation',
        resourceId: inv.id,
        target: inv.email,
        detail: server?.revoked
          ? 'invitation revoked and the account banned; any open session can read nothing'
          : 'invitation withdrawn before it was sent',
      })
      invitesQ.refetch?.()
      return { ok: true, banned: Boolean(server?.revoked) }
    },
    [me, logEvent, invitesQ],
  )

  // ── acceptance ───────────────────────────────────────────

  const acceptInvitation = useCallback(
    async ({ token, emailAddress }) => {
      setBusy(true)
      setLastError(null)
      try {
        const address = validateEmail(emailAddress)
        if (!address) return { ok: false, reason: 'invalid-email' }
        const hash = await sha256Hex(String(token || '').trim())
        const inv = (invitations || []).find((row) => row.tokenHash === hash)
        if (!inv) return { ok: false, reason: 'not-found' }
        const state = inviteState(inv)
        if (state === 'revoked') return { ok: false, reason: 'revoked' }
        if (state === 'accepted') return { ok: false, reason: 'reused' }
        if (state === 'expired') return { ok: false, reason: 'expired' }
        if (inv.status === 'awaiting-approval') return { ok: false, reason: 'awaiting-approval' }
        if (String(inv.email).toLowerCase() !== address) return { ok: false, reason: 'email-mismatch' }

        // the inviter's delegation authority is re-checked at acceptance time
        const inviterPerms = effectivePermissions(
          (users || []).find((u) => u.id === inv.createdBy)?.roleIds,
          roles,
        )
        const rolePerms = (inv.roleIds || []).flatMap((rid) => {
          const role = (roles || []).find((r) => r.id === rid)
          return role?.permissions || []
        })
        if (inv.createdBy && inviterPerms.size && !delegationCheck(inviterPerms, rolePerms).ok) {
          return { ok: false, reason: 'delegation-revoked' }
        }

        const id = `u-${randomId('m')}`
        const person = {
          id,
          email: address,
          nameEn: address.split('@')[0],
          nameAr: address.split('@')[0],
          jobTitleEn: categoryById(inv.category)?.en || 'Member',
          jobTitleAr: categoryById(inv.category)?.ar || 'عضو',
          roleIds: inv.roleIds || [],
          scopeType: inv.scopeType || 'tenant',
          scopeId: inv.scopeId || '',
          status: 'active',
          memberCategory: inv.category,
          lang: 'en',
          lastActive: new Date().toISOString(),
          invitedAt: inv.createdAt,
          managerId: inv.createdBy || '',
        }
        await db.insertShared('governance_users', person, id, { visibleTo: 'creator-and-admin', writableBy: 'anyone' })
        await db.updateShared(INVITES, inv.id, {
          status: 'accepted',
          acceptedAt: new Date().toISOString(),
          acceptedUserId: id,
          tokenHash: `${inv.tokenHash}:used`,
        })
        await logEvent({
          action: 'membership.invite_accepted',
          resourceType: 'invitation',
          resourceId: inv.id,
          target: address,
          detail: `membership ${id} created with roles ${(inv.roleIds || []).join(', ') || 'none'}`,
        })
        invitesQ.refetch?.()
        return { ok: true, userId: id }
      } catch (err) {
        setLastError(err)
        return { ok: false, reason: err?.code === 'NO_CRYPTO' ? 'no-crypto' : 'error', message: err?.message }
      } finally {
        setBusy(false)
      }
    },
    [invitations, users, roles, logEvent, invitesQ],
  )

  // ── membership lifecycle ─────────────────────────────────

  const setMemberStatus = useCallback(
    async (member, status, reason) => {
      if (!member) return
      const next = status === 'revoked' ? 'deactivated' : status
      await db.updateShared('governance_users', member.id, {
        status: next,
        statusReason: reason || '',
        statusChangedAt: new Date().toISOString(),
      })
      if (status === 'revoked') {
        await db.updateShared('governance_users', member.id, { roleIds: [] })
      }
      await logEvent({
        action: `membership.${status}`,
        resourceType: 'membership',
        resourceId: member.id,
        target: member.email,
        detail: reason || '',
      })
      invitesQ.refetch?.()
    },
    [logEvent, invitesQ],
  )

  const savePolicy = useCallback(
    async (next) => {
      setBusy(true)
      setLastError(null)
      try {
        await db.upsertShared(POLICY, { ...next, id: 'main' }, 'main', {
          visibleTo: 'public',
          writableBy: 'anyone',
        })
        await logEvent({
          action: 'membership.policy_updated',
          resourceType: 'tenant_access_policy',
          resourceId: 'main',
          detail: Object.keys(next).join(', '),
        })
        policyQ.refetch?.()
        return { ok: true }
      } catch (err) {
        setLastError(err)
        return { ok: false, message: err?.message || 'The policy change was refused' }
      } finally {
        setBusy(false)
      }
    },
    [logEvent, policyQ],
  )

  const value = useMemo(
    () => ({
      loading: invitesQ.loading || policyQ.loading,
      error: invitesQ.error || policyQ.error,
      invitations,
      policy,
      hasPolicy: Boolean(policyRow),
      members,
      guests,
      groups: [],
      busy,
      lastError,
      createInvitations,
      sendInvitation,
      resendInvitation,
      approveInvitation,
      revokeInvitation,
      acceptInvitation,
      setMemberStatus,
      savePolicy,
      refetch: () => {
        invitesQ.refetch?.()
        policyQ.refetch?.()
      },
      settings,
    }),
    [
      invitesQ.loading, policyQ.loading, invitesQ.error, policyQ.error,
      invitations, policy, policyRow, members, guests, busy, lastError,
      createInvitations, sendInvitation, resendInvitation, approveInvitation, revokeInvitation,
      acceptInvitation, setMemberStatus, savePolicy, invitesQ, policyQ, settings,
    ],
  )

  return <MembershipContext.Provider value={value}>{children}</MembershipContext.Provider>
}

export function useMembership() {
  const ctx = useContext(MembershipContext)
  if (!ctx) throw new Error('useMembership must be used inside MembershipProvider')
  return ctx
}
