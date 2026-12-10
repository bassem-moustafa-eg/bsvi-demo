import React, { useMemo, useState } from 'react'
import {
  Check, ChevronRight, Download, Mail, Plus, Search, ShieldCheck, UserCog, UserMinus, UserRound, Users as UsersIcon,
} from 'lucide-react'
import { Badge, Bar, Card, Grid, Kpi, PageIntro } from '../components/Ui'
import { Drawer, Field, Modal, NoAccess, Notice, Select, StatusPill, Tabs, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useData } from '../data/DataProvider'
import { MODULES, detectSodConflicts, effectivePermissions, permissionSource, scopeLabel as scopeText } from '../data/governance'
import { db } from '../lib/db'

const blankUser = {
  nameEn: '', nameAr: '', email: '', jobTitleEn: '', jobTitleAr: '', roleIds: [], scopeType: 'tenant',
  scopeId: '', unitId: '', managerId: '', status: 'invited', lang: 'en',
}

const newId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `u-${Date.now().toString(36)}`)

export default function UsersPage() {
  const { t, fmt, pick, lang } = useLocale()
  const { users, visibleUsers, roles, units, audit, reviews, can, me, logEvent, refetch, loading } = useGovernance()
  const { branches } = useData()

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [tab, setTab] = useState('profile')
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(blankUser)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const selected = useMemo(() => visibleUsers.find((u) => u.id === selectedId) || null, [visibleUsers, selectedId])

  const regions = useMemo(() => [...new Set(branches.map((b) => b.govEn).filter(Boolean))], [branches])
  const areas = useMemo(() => {
    const set = new Map()
    branches.forEach((b) => set.set(`${b.govEn}::${b.areaEn}`, `${b.govEn} · ${b.areaEn}`))
    return [...set.entries()].map(([value, label]) => ({ value, label }))
  }, [branches])

  const scopeOptions = useMemo(() => {
    if (form.scopeType === 'region') return regions.map((r) => ({ value: r, label: r }))
    if (form.scopeType === 'area') return areas
    if (form.scopeType === 'location') return branches.map((b) => ({ value: b.id, label: b.nameEn }))
    if (form.scopeType === 'department') {
      return units
        .filter((u) => ['department', 'team', 'business-unit'].includes(u.type))
        .map((u) => ({ value: u.id, label: u.nameEn }))
    }
    return [{ value: '', label: t('scope.tenant') }]
  }, [form.scopeType, regions, areas, branches, units, t])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return visibleUsers.filter((u) => {
      if (status !== 'all' && u.status !== status) return false
      if (roleFilter !== 'all' && !(u.roleIds || []).includes(roleFilter)) return false
      if (!q) return true
      return [u.nameEn, u.nameAr, u.email, u.jobTitleEn].some((v) => String(v || '').toLowerCase().includes(q))
    })
  }, [visibleUsers, query, status, roleFilter])

  const stats = useMemo(() => {
    const active = visibleUsers.filter((u) => u.status === 'active').length
    const invited = visibleUsers.filter((u) => u.status === 'invited').length
    const blocked = visibleUsers.filter((u) => u.status === 'suspended' || u.status === 'deactivated').length
    const temporary = visibleUsers.filter((u) => u.tempUntil).length
    return { active, invited, blocked, temporary }
  }, [visibleUsers])

  const effective = useMemo(() => (selected ? effectivePermissions(selected.roleIds, roles) : new Set()), [selected, roles])
  const conflicts = useMemo(() => (selected ? detectSodConflicts(selected, roles) : []), [selected, roles])
  const userAudit = useMemo(
    () => (selected ? audit.filter((e) => e.resourceId === selected.id || (selected.email && e.target === selected.email)) : []),
    [selected, audit],
  )
  const userReviews = useMemo(() => (selected ? reviews.filter((r) => r.userId === selected.id) : []), [selected, reviews])

  const saveUser = async () => {
    if (!form.nameEn.trim() || !form.email.trim()) {
      setNotice(t('usr.requiredFields'))
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const id = newId()
      const row = {
        ...form,
        id,
        nameAr: form.nameAr || form.nameEn,
        email: form.email.trim().toLowerCase(),
        createdAt: new Date().toISOString(),
        invitedAt: form.status === 'invited' ? new Date().toISOString() : '',
        lastActive: '',
        tempUntil: '',
        tempReason: '',
      }
      // An account record carries a person's e-mail, so it is never a public row:
      // only the person who created it and the app's admins can read it.
      await db.insertShared('governance_users', row, id, {
        groupId: 'key:governance',
        visibleTo: 'creator-and-admin',
      })
      await logEvent({
        action: form.status === 'invited' ? 'user.invited' : 'user.created',
        resourceType: 'user',
        resourceId: id,
        target: row.nameEn,
        detail: `roles: ${(row.roleIds || []).join(', ') || '—'}; scope: ${row.scopeType}${row.scopeId ? ` ${row.scopeId}` : ''}`,
      })
      setFormOpen(false)
      setForm(blankUser)
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  /**
   * The last active administrator cannot be suspended, deactivated or demoted.
   * Losing every administrator would leave the tenant unadministrable, so the
   * action is refused with a stated reason instead of silently locking out.
   */
  const isLastAdministrator = (userId, patch) => {
    const adminRoleIds = new Set(
      (roles || []).filter((r) => (r.permissions || []).includes('users.roles')).map((r) => r.id),
    )
    const isAdmin = (u) => (u.roleIds || []).some((r) => adminRoleIds.has(r))
    const activeAdmins = (visibleUsers || []).filter((u) => u.status === 'active' && isAdmin(u))
    if (activeAdmins.length !== 1 || activeAdmins[0].id !== userId) return false
    const demoting = Array.isArray(patch.roleIds) && !patch.roleIds.some((r) => adminRoleIds.has(r))
    const deactivating = Boolean(patch.status) && patch.status !== 'active'
    return demoting || deactivating
  }

  const patchUser = async (patch, logAction, detail) => {
    if (!selected) return
    if (isLastAdministrator(selected.id, patch)) {
      setNotice(
        document.documentElement.lang === 'ar'
          ? 'هذا آخر مسؤول نشط — تم رفض الإجراء.'
          : 'This is the last active administrator — the action was refused.',
      )
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      await db.updateShared('governance_users', selected.id, patch)
      await logEvent({
        action: logAction,
        resourceType: 'user',
        resourceId: selected.id,
        target: selected.nameEn,
        detail,
      })
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  const toggleRole = (roleId) => {
    if (!selected || !can('users.roles')) return
    const current = selected.roleIds || []
    const next = current.includes(roleId) ? current.filter((r) => r !== roleId) : [...current, roleId]
    patchUser({ roleIds: next }, 'user.role_assigned', `${roleId} ${current.includes(roleId) ? 'removed' : 'added'}`)
  }

  const recordReview = async (decision) => {
    if (!selected || !can('governance.review')) return
    setBusy(true)
    try {
      const id = newId()
      await db.insertShared(
        'access_reviews',
        {
          id,
          userId: selected.id,
          reviewerId: me?.id || '',
          period: new Date().toISOString().slice(0, 7),
          decision,
          notes: '',
          decidedAt: new Date().toISOString(),
        },
        id,
        { visibleTo: 'public', writableBy: 'anyone' },
      )
      await logEvent({
        action: 'access.review_recorded',
        resourceType: 'access_review',
        resourceId: id,
        target: selected.nameEn,
        detail: `Decision: ${decision}`,
      })
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !users.length) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.users')} subtitle={t('page.users.sub')} />
        <Card className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loading')}</Card>
      </div>
    )
  }

  if (!can('users.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.users')} subtitle={t('page.users.sub')} />
        <NoAccess
          title={t('gov.noAccessTitle')}
          hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })}
        />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.users')} subtitle={t('page.users.sub')}>
        <button type="button" className="btn" onClick={() => setStatus(status === 'suspended' ? 'all' : 'suspended')}>
          <UserMinus size={13} />
          {t('usr.filterAttention')}
        </button>
        {can('users.create') || can('users.invite') ? (
          <button type="button" className="btn btn-primary" onClick={() => { setForm(blankUser); setFormOpen(true) }}>
            <Plus size={13} />
            {can('users.invite') ? t('usr.invite') : t('usr.add')}
          </button>
        ) : null}
      </PageIntro>

      {notice ? <Notice tone="warn" className="mb-3">{notice}</Notice> : null}

      <Grid cols={4} className="mb-4">
        <Kpi label={t('usr.kpiTotal')} value={fmt.num(visibleUsers.length)} hint={t('usr.kpiTotalHint')} icon={UsersIcon} />
        <Kpi label={t('usr.kpiActive')} value={fmt.num(stats.active)} tone="pos" icon={ShieldCheck} />
        <Kpi label={t('usr.kpiInvited')} value={fmt.num(stats.invited)} tone="info" icon={Mail} />
        <Kpi label={t('usr.kpiBlocked')} value={fmt.num(stats.blocked)} tone="warn" hint={t('usr.kpiTemporary', { n: fmt.num(stats.temporary) })} icon={UserMinus} />
      </Grid>

      <Card className="overflow-hidden">
        <div className="px-3 py-2.5 border-b border-[var(--line)] flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('usr.search')}
              className="input w-full ps-8 !h-8 !text-[11.5px]"
              aria-label={t('usr.search')}
            />
          </div>
          <div className="seg">
            {[
              { id: 'all', label: t('common.all') },
              { id: 'active', label: t('usr.status.active') },
              { id: 'invited', label: t('usr.status.invited') },
              { id: 'suspended', label: t('usr.status.suspended') },
            ].map((o) => (
              <button key={o.id} type="button" data-active={status === o.id} onClick={() => setStatus(o.id)}>
                {o.label}
              </button>
            ))}
          </div>
          <select
            className="input !h-8 !text-[11.5px]"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label={t('usr.role')}
          >
            <option value="all">{t('usr.allRoles')}</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{pick(r, 'name')}</option>
            ))}
          </select>
        </div>

        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('usr.colUser')}</th>
                <th className="hidden md:table-cell">{t('usr.role')}</th>
                <th className="hidden lg:table-cell">{t('usr.scope')}</th>
                <th className="hidden xl:table-cell">{t('usr.department')}</th>
                <th>{t('common.status')}</th>
                <th className="hidden md:table-cell">{t('usr.lastActivity')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const roleNames = (u.roleIds || []).map((rid) => {
                  const r = roles.find((x) => x.id === rid)
                  return r ? pick(r, 'name') : rid
                })
                const dept = units.find((x) => x.id === u.unitId)
                return (
                  <tr key={u.id} data-clickable="true" onClick={() => { setSelectedId(u.id); setTab('profile') }}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-full bg-[var(--navy)] text-white flex items-center justify-center text-[10px] font-semibold shrink-0">
                          {(u.nameEn || '?').charAt(0)}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[12px] font-medium text-[var(--ink)] truncate">{pick(u, 'name')}</span>
                          <span className="block text-[10.5px] text-[var(--muted)] truncate">{u.email}</span>
                        </span>
                      </div>
                    </td>
                    <td className="hidden md:table-cell">
                      <span className="text-[11.5px]">{roleNames.join(' · ') || <span className="text-[var(--muted)]">{t('usr.noRoles')}</span>}</span>
                    </td>
                    <td className="hidden lg:table-cell">
                      <span className="text-[11px] text-[var(--muted)]">{scopeText(u, branches, units, t)}</span>
                    </td>
                    <td className="hidden xl:table-cell">
                      <span className="text-[11px] text-[var(--muted)]">{dept ? pick(dept, 'name') : '—'}</span>
                    </td>
                    <td><StatusPill status={u.status} label={t(`usr.status.${u.status}`)} /></td>
                    <td className="hidden md:table-cell">
                      <span className="text-[11px] text-[var(--muted)]">{u.lastActive ? fmt.dateLabel(u.lastActive) : '—'}</span>
                    </td>
                    <td>
                      <ChevronRight size={13} className="text-[var(--muted)] rtl-flip" />
                    </td>
                  </tr>
                )
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-[11.5px] text-[var(--muted)] py-6">{t('usr.empty')}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-[var(--line)] text-[10.5px] text-[var(--muted)] flex items-center justify-between gap-2 flex-wrap">
          <span>{t('usr.showing', { n: fmt.num(rows.length), total: fmt.num(visibleUsers.length) })}</span>
          {me && (me.scopeType || 'tenant') !== 'tenant' ? (
            <span>{t('usr.scopedView', { scope: scopeText(me, branches, units, t) })}</span>
          ) : null}
        </div>
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSelectedId(null)}
        title={selected ? pick(selected, 'name') : ''}
        subtitle={selected ? `${selected.jobTitleEn || '—'} · ${selected.email}` : ''}
        wide
        footer={
          selected ? (
            <>
              {can('users.suspend') && selected.status === 'active' ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => patchUser({ status: 'suspended' }, 'user.suspended', 'Account suspended')}
                >
                  <UserMinus size={12} />
                  {t('usr.suspend')}
                </button>
              ) : null}
              {can('users.edit') && (selected.status === 'suspended' || selected.status === 'deactivated') ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => patchUser({ status: 'active' }, 'user.reactivated', 'Account reactivated')}
                >
                  <Check size={12} />
                  {t('usr.reactivate')}
                </button>
              ) : null}
              <button type="button" className="btn" onClick={() => setSelectedId(null)}>{t('common.close')}</button>
            </>
          ) : null
        }
      >
        {selected ? (
          <>
            <div className="flex items-center gap-2 flex-wrap mb-3">
              <StatusPill status={selected.status} label={t(`usr.status.${selected.status}`)} />
              {selected.tempUntil ? <Badge tone="warn">{t('usr.tempUntil', { date: selected.tempUntil })}</Badge> : null}
              {conflicts.length ? <Badge tone="neg">{t('gvc.sodFlag', { n: fmt.num(conflicts.length) })}</Badge> : null}
            </div>

            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'profile', label: t('usr.tabProfile') },
                { id: 'roles', label: t('usr.tabRoles'), count: (selected.roleIds || []).length },
                { id: 'scope', label: t('usr.tabScope') },
                { id: 'perms', label: t('usr.tabPerms'), count: effective.size },
                { id: 'activity', label: t('usr.tabActivity'), count: userAudit.length },
                { id: 'review', label: t('usr.tabReview'), count: userReviews.length },
              ]}
              className="mb-3"
            />

            {tab === 'profile' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-x-4">
                  {[
                    [t('usr.f.nameEn'), selected.nameEn],
                    [t('usr.f.nameAr'), selected.nameAr],
                    [t('usr.f.email'), selected.email],
                    [t('usr.f.jobTitle'), selected.jobTitleEn],
                    [t('usr.department'), (units.find((x) => x.id === selected.unitId) || {}).nameEn || '—'],
                    [t('usr.f.manager'), (users.find((x) => x.id === selected.managerId) || {}).nameEn || '—'],
                    [t('usr.f.lang'), selected.lang === 'ar' ? 'العربية' : 'English'],
                    [t('usr.f.created'), selected.createdAt ? fmt.dateLabel(selected.createdAt) : '—'],
                    [t('usr.lastActivity'), selected.lastActive ? fmt.dateLabel(selected.lastActive) : '—'],
                    [t('usr.f.invited'), selected.invitedAt ? fmt.dateLabel(selected.invitedAt) : '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="py-1.5 border-b border-[#f1f5f9]">
                      <p className="text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">{label}</p>
                      <p className="text-[11.5px] text-[var(--ink)] mt-0.5 break-words">{value || '—'}</p>
                    </div>
                  ))}
                </div>
                {selected.tempUntil ? (
                  <Notice tone="warn">
                    {t('usr.tempNote', { date: selected.tempUntil, reason: selected.tempReason || '—' })}
                  </Notice>
                ) : null}
                <Notice tone="info">{t('usr.privacyNote')}</Notice>
              </div>
            ) : null}

            {tab === 'roles' ? (
              <div className="space-y-2">
                {!can('users.roles') ? <Notice tone="warn">{t('usr.rolesLocked')}</Notice> : null}
                {roles.map((r) => {
                  const on = (selected.roleIds || []).includes(r.id)
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleRole(r.id)}
                      disabled={!can('users.roles') || busy}
                      className={`w-full text-start rounded-[var(--radius-sm)] border px-2.5 py-2 flex items-start gap-2 transition-colors ${
                        on ? 'border-[var(--teal)] bg-[var(--teal-soft)]' : 'border-[var(--line)] hover:bg-[var(--surface-2)]'
                      } ${!can('users.roles') ? 'opacity-70 cursor-not-allowed' : ''}`}
                    >
                      <span className={`w-4 h-4 rounded border mt-0.5 flex items-center justify-center shrink-0 ${on ? 'bg-[var(--teal)] border-[var(--teal)] text-[#06302c]' : 'border-[var(--line-strong)]'}`}>
                        {on ? <Check size={11} strokeWidth={3} /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11.5px] font-medium text-[var(--ink)]">
                          {pick(r, 'name')}
                          <span className="ms-1.5 text-[10px] font-normal text-[var(--muted)]">{(r.permissions || []).length} {t('rol.perms')}</span>
                        </span>
                        <span className="block text-[10.5px] text-[var(--muted)] leading-snug mt-0.5">{pick(r, 'desc')}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            ) : null}

            {tab === 'scope' ? (
              <div className="space-y-3">
                {!can('users.scope') ? <Notice tone="warn">{t('usr.scopeLocked')}</Notice> : null}
                <Field label={t('usr.f.scopeType')} hint={t('usr.scopeHint')}>
                  <Select
                    disabled={!can('users.scope')}
                    value={selected.scopeType || 'tenant'}
                    onChange={(e) =>
                      patchUser({ scopeType: e.target.value, scopeId: '' }, 'user.scope_changed', `scope type → ${e.target.value}`)
                    }
                    options={[
                      { value: 'tenant', label: t('scope.tenant') },
                      { value: 'region', label: t('scope.region') },
                      { value: 'area', label: t('scope.area') },
                      { value: 'location', label: t('scope.location') },
                      { value: 'department', label: t('scope.department') },
                    ]}
                  />
                </Field>
                {(selected.scopeType || 'tenant') !== 'tenant' ? (
                  <Field label={t('usr.f.scopeValue')}>
                    <Select
                      disabled={!can('users.scope')}
                      value={selected.scopeId || ''}
                      onChange={(e) => patchUser({ scopeId: e.target.value }, 'user.scope_changed', `scope → ${e.target.value}`)}
                      options={[{ value: '', label: '—' }].concat(
                        (selected.scopeType === 'region'
                          ? regions.map((r) => ({ value: r, label: r }))
                          : selected.scopeType === 'area'
                            ? areas
                            : selected.scopeType === 'location'
                              ? branches.map((b) => ({ value: b.id, label: b.nameEn }))
                              : units.filter((u) => ['department', 'team', 'business-unit'].includes(u.type)).map((u) => ({ value: u.id, label: u.nameEn }))),
                      )}
                    />
                  </Field>
                ) : null}
                <Field label={t('usr.department')}>
                  <Select
                    disabled={!can('users.edit')}
                    value={selected.unitId || ''}
                    onChange={(e) => patchUser({ unitId: e.target.value }, 'user.updated', `unit → ${e.target.value}`)}
                    options={[{ value: '', label: '—' }].concat(units.map((u) => ({ value: u.id, label: `${u.nameEn} (${u.type})` })))}
                  />
                </Field>
                <Notice tone="info">{t('usr.scopeInherit')}</Notice>
              </div>
            ) : null}

            {tab === 'perms' ? (
              <div className="space-y-2.5">
                {MODULES.map((m) => {
                  const granted = m.actions.filter((a) => effective.has(`${m.id}.${a}`))
                  if (!granted.length) return null
                  return (
                    <div key={m.id}>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] mb-1">{t(`mod2.${m.id}`)}</p>
                      <div className="flex flex-wrap gap-1">
                        {granted.map((a) => {
                          const via = permissionSource(`${m.id}.${a}`, selected.roleIds, roles)
                          return (
                            <span key={a} className="badge badge-neutral" title={via.map((r) => pick(r, 'name')).join(' · ')}>
                              {t(`act.${a}`)}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
                {effective.size === 0 ? <p className="text-[11.5px] text-[var(--muted)]">{t('usr.noPerms')}</p> : null}
                {conflicts.length ? (
                  <Notice tone="warn">
                    {t('usr.sodNote', { n: fmt.num(conflicts.length) })}
                  </Notice>
                ) : null}
              </div>
            ) : null}

            {tab === 'activity' ? (
              userAudit.length === 0 ? (
                <p className="text-[11.5px] text-[var(--muted)]">{t('usr.noActivity')}</p>
              ) : (
                <ol className="space-y-2.5">
                  {userAudit.map((e) => (
                    <li key={e.id} className="flex gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--teal)] mt-1.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11.5px] text-[var(--ink)]">{e.action}</p>
                        <p className="text-[10.5px] text-[var(--muted)]">
                          {lang === 'ar' ? e.actorAr || e.actorEn : e.actorEn} · {fmt.dateLabel(e.ts)}
                        </p>
                        {e.detail ? <p className="text-[10.5px] text-[var(--ink-soft)] mt-0.5">{e.detail}</p> : null}
                      </div>
                    </li>
                  ))}
                </ol>
              )
            ) : null}

            {tab === 'review' ? (
              <div className="space-y-3">
                {userReviews.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--muted)]">{t('usr.noReviews')}</p>
                ) : (
                  <div className="space-y-1.5">
                    {userReviews.map((r) => (
                      <div key={r.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-medium text-[var(--ink)]">{t(`gvc.decision.${r.decision}`)}</span>
                          <span className="text-[10.5px] text-[var(--muted)]">{r.period}</span>
                        </div>
                        {r.notes ? <p className="text-[10.5px] text-[var(--muted)] mt-1">{r.notes}</p> : null}
                        {r.decidedAt ? (
                          <p className="text-[10px] text-[var(--muted)] mt-1 num">{fmt.dateLabel(r.decidedAt)}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
                {can('governance.review') ? (
                  <div className="flex flex-wrap gap-1.5">
                    {['reviewed', 'approved', 'needs_change', 'revoked'].map((d) => (
                      <button key={d} type="button" className="btn !h-8 !text-[11px]" disabled={busy} onClick={() => recordReview(d)}>
                        {t(`gvc.decision.${d}`)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <Notice tone="warn">{t('usr.reviewLocked')}</Notice>
                )}
                <Notice tone="info">{t('usr.reviewNote')}</Notice>
              </div>
            ) : null}
          </>
        ) : null}
      </Drawer>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={t('usr.inviteTitle')}
        subtitle={t('usr.inviteSub')}
        width="lg"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setFormOpen(false)}>{t('gov.cancel')}</button>
            <button type="button" className="btn btn-primary" onClick={saveUser} disabled={busy}>
              {busy ? t('gov.saving') : t('gov.save')}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('usr.f.nameEn')}>
            <TextInput value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
          </Field>
          <Field label={t('usr.f.nameAr')}>
            <TextInput dir="rtl" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
          </Field>
          <Field label={t('usr.f.email')}>
            <TextInput type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label={t('usr.f.jobTitle')}>
            <TextInput value={form.jobTitleEn} onChange={(e) => setForm({ ...form, jobTitleEn: e.target.value })} />
          </Field>
          <Field label={t('common.status')}>
            <Select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={[
                { value: 'invited', label: t('usr.status.invited') },
                { value: 'active', label: t('usr.status.active') },
              ]}
            />
          </Field>
          <Field label={t('usr.department')}>
            <Select
              value={form.unitId}
              onChange={(e) => setForm({ ...form, unitId: e.target.value })}
              options={[{ value: '', label: '—' }].concat(units.map((u) => ({ value: u.id, label: `${u.nameEn} (${u.type})` })))}
            />
          </Field>
          <Field label={t('usr.f.scopeType')}>
            <Select
              value={form.scopeType}
              onChange={(e) => setForm({ ...form, scopeType: e.target.value, scopeId: '' })}
              options={[
                { value: 'tenant', label: t('scope.tenant') },
                { value: 'region', label: t('scope.region') },
                { value: 'area', label: t('scope.area') },
                { value: 'location', label: t('scope.location') },
                { value: 'department', label: t('scope.department') },
              ]}
            />
          </Field>
          {form.scopeType !== 'tenant' ? (
            <Field label={t('usr.f.scopeValue')}>
              <Select value={form.scopeId} onChange={(e) => setForm({ ...form, scopeId: e.target.value })} options={scopeOptions} />
            </Field>
          ) : null}
          <div className="sm:col-span-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1">{t('usr.role')}</p>
            <div className="flex flex-wrap gap-1.5">
              {roles.map((r) => {
                const on = form.roleIds.includes(r.id)
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        roleIds: on ? form.roleIds.filter((x) => x !== r.id) : [...form.roleIds, r.id],
                      })
                    }
                    className={`px-2 py-1 rounded-full border text-[11px] ${
                      on ? 'bg-[var(--teal-soft)] border-[var(--teal)] text-[#0d7d72] font-medium' : 'border-[var(--line)] text-[var(--muted)]'
                    }`}
                  >
                    {pick(r, 'name')}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
        <Notice tone="info" className="mt-3">{t('usr.inviteNote')}</Notice>
      </Modal>
    </div>
  )
}
