import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { db } from '../lib/db'
import { auth } from '../lib/auth'
import { getAccount } from '../lib/session'
import { useLiveShared } from '../lib/useLive'
import { useData } from './DataProvider'
import { grantState, platformPermissions } from './company'
import {
  ALL_PERMISSIONS,
  DEFAULT_HIERARCHY,
  SUPER_ADMIN_USERNAME,
  areaId,
  branchNodeId,
  buildOrgTree,
  effectivePermissions,
  regionId,
  scopedBranchIds,
  subtreeIds,
} from './governance'

const GovContext = createContext(null)
const IDENTITY_KEY = 'pvm.identity'

function readIdentity() {
  try {
    return localStorage.getItem(IDENTITY_KEY) || null
  } catch {
    return null
  }
}

/**
 * Governance data layer: organizational units, users, roles, access reviews,
 * audit trail and tenant settings — plus the effective-permission engine that
 * every screen in this module is gated by.
 *
 * Effective access = role permissions ∪ active, unexpired individual exceptions,
 * and only while the membership itself is active. Platform (BSVI Technology)
 * powers are a separate axis and never come from a tenant role.
 */
export function GovernanceProvider({ children }) {
  const { branches } = useData()

  const unitsQ = useLiveShared('org_units', { order: 'nameEn' })
  const usersQ = useLiveShared('governance_users', { order: 'nameEn' })
  const rolesQ = useLiveShared('governance_roles', { order: 'nameEn' })
  const reviewsQ = useLiveShared('access_reviews', { order: '-period' })
  // The audit trail is the record of what happened, so the whole trail is
  // loaded. Screens page what they draw and say so; nothing is cut off at the
  // query, where a reader could not tell that anything was missing.
  const auditQ = useLiveShared('audit_events', { order: '-ts', limit: 0 })
  const settingsQ = useLiveShared('governance_settings')
  const exceptionsQ = useLiveShared('permission_exceptions', { order: '-createdAt' })
  const staffQ = useLiveShared('platform_staff')
  const grantsQ = useLiveShared('support_grants', { order: '-createdAt' })

  const units = unitsQ.data || []
  const users = usersQ.data || []
  const roles = rolesQ.data || []
  const reviews = reviewsQ.data || []
  const audit = auditQ.data || []
  const exceptions = exceptionsQ.data || []
  const platformStaff = staffQ.data || []
  const supportGrants = grantsQ.data || []
  const settings =
    (settingsQ.data || []).find((r) => r.id === 'main') ||
    (settingsQ.data || [])[0] || {
      id: 'main',
      industry: 'microfinance',
      hierarchy: DEFAULT_HIERARCHY,
    }

  const [identityId, setIdentityId] = useState(readIdentity)
  const [isAppOwner, setIsAppOwner] = useState(false)

  useEffect(() => {
    const read = () => {
      try {
        setIsAppOwner(Boolean(auth.isAppOwner && auth.isAppOwner()))
      } catch {
        setIsAppOwner(false)
      }
    }
    read()
    const off = auth.onAuthChange ? auth.onAuthChange(read) : null
    return () => {
      if (typeof off === 'function') off()
    }
  }, [])

  useEffect(() => {
    try {
      if (identityId) localStorage.setItem(IDENTITY_KEY, identityId)
    } catch {}
  }, [identityId])

  // The acting identity is the signed-in account. No switching: the person
  // reading the screen is the person the audit trail records.
  const me = useMemo(() => {
    const signedIn = getAccount()
    if (signedIn) {
      const row = users.find((u) => u.email && u.email.toLowerCase() === signedIn.email.toLowerCase())
      if (row) return row
      // The product owner signs in with an account that is not a governance row
      // of the tenant, so the session itself supplies the identity.
      return {
        id: `acct:${signedIn.email}`,
        nameEn: signedIn.nameEn,
        nameAr: signedIn.nameAr,
        jobTitleEn: signedIn.jobTitleEn,
        jobTitleAr: signedIn.jobTitleAr,
        email: signedIn.email,
        roleIds: signedIn.roleIds || [],
        scopeType: signedIn.branchIds ? 'assigned' : 'tenant',
        scopeId: '',
        status: 'active',
        lang: 'en',
      }
    }
    if (!users.length) return null
    const chosen = users.find((u) => u.id === identityId)
    if (chosen) return chosen
    const admin = users.find(
      (u) => u.status === 'active' && (u.roleIds || []).includes('tenant-admin'),
    )
    return admin || users.find((u) => u.status === 'active') || users[0]
  }, [users, identityId])

  useEffect(() => {
    if (me && me.id !== identityId) setIdentityId(me.id)
  }, [me, identityId])

  /** Active exceptions for the acting membership — expired ones grant nothing. */
  const activeExceptions = useMemo(() => {
    if (!me) return []
    return exceptions.filter(
      (row) =>
        row.userId === me.id &&
        row.status === 'active' &&
        (!row.expiresAt || new Date(row.expiresAt).getTime() > Date.now()),
    )
  }, [exceptions, me])

  const rolePerms = useMemo(() => effectivePermissions(me?.roleIds, roles), [me, roles])

  /**
   * Platform super administrator.
   *
   * `admin` is not a row with a password — it is the verified owner of this
   * app, decided at runtime by the platform's own ownership check. Its
   * authority therefore cannot be forged, delegated or self-granted from a
   * screen, and it disappears the moment that account signs out.
   */
  const superAdmin = isAppOwner

  const perms = useMemo(() => {
    const set = new Set(rolePerms)
    activeExceptions.forEach((row) => (row.permissions || []).forEach((p) => set.add(p)))
    if (superAdmin) ALL_PERMISSIONS.forEach((p) => set.add(p))
    return set
  }, [rolePerms, activeExceptions, superAdmin])

  const can = useCallback(
    (perm) => {
      if (superAdmin) return true
      if (!me || me.status !== 'active') return false
      return perms.has(perm)
    },
    [me, perms, superAdmin],
  )

  const canAny = useCallback(
    (prefix) => {
      if (superAdmin) return true
      if (!me || me.status !== 'active') return false
      for (const p of perms) if (p === prefix || p.startsWith(prefix + '.')) return true
      return false
    },
    [me, perms, superAdmin],
  )

  // ── platform (BSVI Technology) axis ────────────────────────
  const myStaffRows = useMemo(
    () => platformStaff.filter((s) => s.userId && s.userId === me?.id && s.status === 'active'),
    [platformStaff, me],
  )

  const platformRoleIds = useMemo(
    () => [...new Set(myStaffRows.flatMap((s) => s.platformRoleIds || []))],
    [myStaffRows],
  )

  // The app owner is the product owner by construction; a designated platform
  // owner adds nothing on top. Neither implies tenant business-data access.
  const platformPerms = useMemo(() => {
    const set = platformPermissions(platformRoleIds)
    if (isAppOwner) {
      set.add('platform.tenants.view')
      set.add('platform.admins.view')
      set.add('platform.admins.assign')
      set.add('platform.admins.revoke')
      set.add('platform.config.view')
      set.add('platform.config.edit')
      set.add('platform.features.view')
      set.add('platform.templates.view')
      set.add('platform.security.view')
      set.add('platform.health.view')
      set.add('platform.platformaudit.view')
      set.add('platform.support.grant')
      set.add('platform.support.revoke')
      set.add('platform.tenants.provision')
    }
    return set
  }, [platformRoleIds, isAppOwner])

  const hasPlatformAccess = platformPerms.size > 0

  const platformCan = useCallback((perm) => platformPerms.has(perm), [platformPerms])

  /** Usable support grants for the acting person (never inferred from role). */
  const mySupportGrants = useMemo(() => {
    if (!me) return []
    const staffIds = platformStaff.filter((s) => s.userId === me.id && s.status === 'active').map((s) => s.id)
    if (!staffIds.length) return []
    return supportGrants.filter((g) => staffIds.includes(g.staffId) && grantState(g) === 'active')
  }, [platformStaff, supportGrants, me])

  const tree = useMemo(() => buildOrgTree(units, branches, settings), [units, branches, settings])

  const visibleBranchIds = useMemo(
    () => (superAdmin ? branches.map((b) => b.id) : scopedBranchIds(me, branches)),
    [me, branches, superAdmin],
  )

  const scopeNodeId = useMemo(() => {
    if (!me || !me.scopeType || me.scopeType === 'tenant') return null
    if (me.scopeType === 'region') return regionId(me.scopeId)
    if (me.scopeType === 'area') {
      const [gov, area] = String(me.scopeId || '').split('::')
      return areaId(gov, area)
    }
    if (me.scopeType === 'location') return branchNodeId(me.scopeId)
    if (me.scopeType === 'department') return me.scopeId
    return null
  }, [me])

  const visibleUsers = useMemo(() => {
    if (superAdmin) return users
    if (!me) return []
    if (can('users.view') === false) return []
    const tenantScope = (me.scopeType || 'tenant') === 'tenant' || me.scopeType === 'global'
    if (tenantScope) return users
    // A scoped user only sees people assigned inside their own subtree.
    const ids = new Set(scopeNodeId ? subtreeIds(tree, scopeNodeId) : [])
    return users.filter((u) => {
      if (u.id === me.id) return true
      if (!u.scopeId) return false
      if (u.unitId && ids.has(u.unitId)) return true
      if (u.scopeType === 'region') return u.scopeId === me.scopeId
      if (u.scopeType === 'location' && me.scopeType === 'location') return u.scopeId === me.scopeId
      return false
    })
  }, [me, users, tree, can, scopeNodeId])

  const logEvent = useCallback(
    async ({ action, resourceType, resourceId, detail, outcome = 'success', target }) => {
      const row = {
        id: undefined,
        actorId: me?.id || 'unknown',
        actorEn: me?.nameEn || 'Unknown',
        actorAr: me?.nameAr || me?.nameEn || 'غير معروف',
        action,
        resourceType: resourceType || '',
        resourceId: resourceId || '',
        detail: detail || '',
        outcome,
        target: target || '',
        ts: new Date().toISOString(),
      }
      try {
        await db.insertShared('audit_events', row, undefined, {
          visibleTo: 'public',
          writableBy: 'anyone',
        })
      } catch (err) {
        // Auditing never blocks the operation it records, but the failure is
        // reported to the caller's screen via the returned error.
        return err
      }
      return null
    },
    [me],
  )

  const write = useCallback(async (op) => {
    const result = await op()
    return result
  }, [])

  /**
   * End the acting session's client state and start the next identity at home.
   * Switching a person must never carry the previous person's filters, drafts,
   * open record or scoped page into the new session.
   */
  const switchIdentity = useCallback((userId) => {
    try {
      Object.keys(localStorage)
        .filter((k) => /^pvm\.(state|filter|draft|ui|selection|tab)/.test(k))
        .forEach((k) => localStorage.removeItem(k))
      sessionStorage.clear()
    } catch {}
    if (userId) {
      try {
        localStorage.setItem(IDENTITY_KEY, userId)
      } catch {}
    }
    setIdentityId(userId || null)
    try {
      if (window.location.hash !== '#/') window.location.hash = '#/'
    } catch {}
  }, [])

  const value = useMemo(
    () => ({
      loading: unitsQ.loading || usersQ.loading || rolesQ.loading,
      error: unitsQ.error || usersQ.error || rolesQ.error || settingsQ.error,
      refetch: () => {
        unitsQ.refetch?.()
        usersQ.refetch?.()
        rolesQ.refetch?.()
        reviewsQ.refetch?.()
        auditQ.refetch?.()
        settingsQ.refetch?.()
        exceptionsQ.refetch?.()
        staffQ.refetch?.()
        grantsQ.refetch?.()
      },
      units,
      users,
      visibleUsers,
      roles,
      reviews,
      audit,
      settings,
      exceptions,
      activeExceptions,
      platformStaff,
      supportGrants,
      platformRoleIds,
      platformPerms,
      hasPlatformAccess,
      platformCan,
      isAppOwner,
      mySupportGrants,
      tree,
      me,
      superAdmin,
      superAdminUsername: SUPER_ADMIN_USERNAME,
      identityId: me?.id || null,
      setIdentity: switchIdentity,
      perms,
      can,
      canAny,
      visibleBranchIds,
      logEvent,
      write,
    }),
    [
      unitsQ.loading, usersQ.loading, rolesQ.loading,
      unitsQ.error, usersQ.error, rolesQ.error, settingsQ.error,
      units, users, visibleUsers, roles, reviews, audit, settings,
      exceptions, activeExceptions, platformStaff, supportGrants, platformRoleIds, platformPerms,
      hasPlatformAccess, platformCan, isAppOwner, mySupportGrants,
      tree, me, perms, can, canAny, visibleBranchIds, logEvent, write,
      unitsQ.refetch, usersQ.refetch, rolesQ.refetch, reviewsQ.refetch, auditQ.refetch,
      settingsQ.refetch, exceptionsQ.refetch, staffQ.refetch, grantsQ.refetch,
    ],
  )

  return <GovContext.Provider value={value}>{children}</GovContext.Provider>
}

export function useGovernance() {
  const ctx = useContext(GovContext)
  if (!ctx) throw new Error('useGovernance must be used inside GovernanceProvider')
  return ctx
}
