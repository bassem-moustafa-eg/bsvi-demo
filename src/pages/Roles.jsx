import React, { useMemo, useState } from 'react'
import {
  AlertTriangle, Check, Copy, Layers, Pencil, Plus, Search, ShieldCheck, ShieldOff, Sparkles,
} from 'lucide-react'
import { Badge, Card, Grid, Kpi, PageIntro } from '../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, StatusPill, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import {
  BROAD_PERMISSIONS, MODULES, ROLE_TEMPLATES, SENSITIVE_PERMISSIONS, effectivePermissions, roleTemplate,
} from '../data/governance'
import { db } from '../lib/db'

const newId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `role-${Date.now().toString(36)}`)

const blank = {
  id: '', nameEn: '', nameAr: '', descEn: '', descAr: '', scopeType: 'assigned', permissions: [], status: 'active', type: 'custom',
}

export default function Roles() {
  const { t, fmt, pick, lang } = useLocale()
  const { roles, users, audit, can, me, logEvent, refetch, loading } = useGovernance()

  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [builderOpen, setBuilderOpen] = useState(false)
  const [draft, setDraft] = useState(blank)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const selected = useMemo(() => roles.find((r) => r.id === selectedId) || null, [roles, selectedId])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return roles.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false
      if (!q) return true
      return [r.nameEn, r.nameAr, r.descEn].some((v) => String(v || '').toLowerCase().includes(q))
    })
  }, [roles, query, typeFilter])

  const userCount = (roleId) => users.filter((u) => (u.roleIds || []).includes(roleId)).length

  const stats = useMemo(() => {
    const custom = roles.filter((r) => r.type === 'custom').length
    const assigned = users.filter((u) => (u.roleIds || []).length > 0).length
    const withSensitive = roles.filter((r) => (r.permissions || []).some((p) => SENSITIVE_PERMISSIONS[p])).length
    return { custom, assigned, withSensitive }
  }, [roles, users])

  const openCreate = (presetId) => {
    const preset = presetId ? roleTemplate(presetId) : null
    setEditing(false)
    setDraft(
      preset
        ? {
            ...blank,
            nameEn: `${preset.nameEn} (copy)`,
            nameAr: `${preset.nameAr} (نسخة)`,
            descEn: preset.descEn,
            descAr: preset.descAr,
            scopeType: preset.scopeType,
            permissions: [...preset.permissions],
          }
        : { ...blank },
    )
    setBuilderOpen(true)
    setNotice(null)
  }

  const openEdit = () => {
    if (!selected) return
    setEditing(true)
    setDraft({ ...blank, ...selected, permissions: [...(selected.permissions || [])] })
    setBuilderOpen(true)
    setNotice(null)
  }

  const duplicate = () => {
    if (!selected) return
    setEditing(false)
    setDraft({
      ...blank,
      ...selected,
      id: '',
      nameEn: `${selected.nameEn} (copy)`,
      nameAr: `${selected.nameAr} (نسخة)`,
      type: 'custom',
      permissions: [...(selected.permissions || [])],
    })
    setBuilderOpen(true)
  }

  const togglePerm = (perm) =>
    setDraft((d) => ({
      ...d,
      permissions: d.permissions.includes(perm) ? d.permissions.filter((p) => p !== perm) : [...d.permissions, perm],
    }))

  const toggleModule = (moduleId) => {
    const perms = MODULES.find((m) => m.id === moduleId)?.actions.map((a) => `${moduleId}.${a}`) || []
    const allOn = perms.every((p) => draft.permissions.includes(p))
    setDraft((d) => ({
      ...d,
      permissions: allOn
        ? d.permissions.filter((p) => !perms.includes(p))
        : [...new Set([...d.permissions, ...perms])],
    }))
  }

  const sensitiveInDraft = draft.permissions.filter((p) => SENSITIVE_PERMISSIONS[p])
  const broadInDraft = draft.permissions.filter((p) => BROAD_PERMISSIONS.includes(p))

  const saveRole = async () => {
    if (!draft.nameEn.trim()) {
      setNotice(t('rol.nameRequired'))
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const payload = {
        nameEn: draft.nameEn.trim(),
        nameAr: (draft.nameAr || draft.nameEn).trim(),
        descEn: draft.descEn || '',
        descAr: draft.descAr || '',
        scopeType: draft.scopeType,
        permissions: draft.permissions,
        status: draft.status || 'active',
        type: draft.type || 'custom',
        updatedAt: new Date().toISOString(),
      }
      if (editing && selected) {
        await db.updateShared('governance_roles', selected.id, payload)
        await logEvent({
          action: 'role.updated',
          resourceType: 'role',
          resourceId: selected.id,
          target: payload.nameEn,
          detail: `${payload.permissions.length} permissions, scope: ${payload.scopeType}`,
        })
      } else {
        const id = newId()
        await db.insertShared('governance_roles', { ...payload, id, inherits: '' }, id, {
          visibleTo: 'public',
          writableBy: 'anyone',
        })
        await logEvent({
          action: 'role.created',
          resourceType: 'role',
          resourceId: id,
          target: payload.nameEn,
          detail: `${payload.permissions.length} permissions, scope: ${payload.scopeType}`,
        })
        setSelectedId(id)
      }
      setBuilderOpen(false)
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  const toggleRoleStatus = async () => {
    if (!selected) return
    setBusy(true)
    try {
      const next = selected.status === 'active' ? 'inactive' : 'active'
      await db.updateShared('governance_roles', selected.id, { status: next })
      await logEvent({
        action: next === 'active' ? 'role.activated' : 'role.deactivated',
        resourceType: 'role',
        resourceId: selected.id,
        target: selected.nameEn,
        detail: `status → ${next}`,
      })
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !roles.length) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.roles')} subtitle={t('page.roles.sub')} />
        <Card className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loading')}</Card>
      </div>
    )
  }

  if (!can('roles.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.roles')} subtitle={t('page.roles.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const assignedUsers = selected ? users.filter((u) => (u.roleIds || []).includes(selected.id)) : []
  const roleHistory = selected ? audit.filter((e) => e.resourceId === selected.id) : []

  return (
    <div className="rise">
      <PageIntro title={t('nav.roles')} subtitle={t('page.roles.sub')}>
        {can('roles.create') ? (
          <button type="button" className="btn btn-primary" onClick={() => openCreate()}>
            <Plus size={13} />
            {t('rol.create')}
          </button>
        ) : null}
      </PageIntro>

      {notice ? <Notice tone="warn" className="mb-3">{notice}</Notice> : null}

      <Grid cols={4} className="mb-4">
        <Kpi label={t('rol.kpiTotal')} value={fmt.num(roles.length)} hint={t('rol.kpiTotalHint')} icon={Layers} />
        <Kpi label={t('rol.kpiCustom')} value={fmt.num(stats.custom)} tone="teal" icon={Sparkles} />
        <Kpi label={t('rol.kpiAssigned')} value={fmt.num(stats.assigned)} hint={t('rol.kpiAssignedHint', { total: fmt.num(users.length) })} icon={ShieldCheck} />
        <Kpi label={t('rol.kpiSensitive')} value={fmt.num(stats.withSensitive)} tone="warn" hint={t('rol.kpiSensitiveHint')} icon={AlertTriangle} />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-3 items-start">
        <Card className="overflow-hidden">
          <div className="px-3 py-2.5 border-b border-[var(--line)] space-y-2">
            <div className="relative">
              <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('rol.search')}
                className="input w-full ps-8 !h-8 !text-[11.5px]"
                aria-label={t('rol.search')}
              />
            </div>
            <div className="seg w-full">
              {[
                { id: 'all', label: t('common.all') },
                { id: 'system', label: t('rol.type.system') },
                { id: 'custom', label: t('rol.type.custom') },
              ].map((o) => (
                <button key={o.id} type="button" data-active={typeFilter === o.id} onClick={() => setTypeFilter(o.id)} className="flex-1">
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="max-h-[62vh] overflow-y-auto p-1.5 space-y-1">
            {rows.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-start rounded-[var(--radius-sm)] px-2.5 py-2 border transition-colors ${
                  selectedId === r.id
                    ? 'border-[var(--teal)] bg-[var(--teal-soft)]'
                    : 'border-transparent hover:bg-[var(--surface-2)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[var(--ink)] truncate">{pick(r, 'name')}</span>
                  {r.status !== 'active' ? <span className="badge badge-neutral">{t('gov.inactive')}</span> : null}
                </div>
                <div className="text-[10.5px] text-[var(--muted)] mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span>{r.type === 'system' ? t('rol.type.system') : t('rol.type.custom')}</span>
                  <span>·</span>
                  <span>{(r.permissions || []).length} {t('rol.perms')}</span>
                  <span>·</span>
                  <span>{fmt.num(userCount(r.id))} {t('rol.users')}</span>
                </div>
              </button>
            ))}
            {rows.length === 0 ? <p className="p-4 text-center text-[11.5px] text-[var(--muted)]">{t('common.noData')}</p> : null}
          </div>
        </Card>

        <Card className="overflow-hidden">
          {!selected ? (
            <p className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('rol.selectRole')}</p>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-[var(--line)] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[15px] font-semibold text-[var(--navy)]">{pick(selected, 'name')}</h2>
                    <Badge tone={selected.type === 'system' ? 'neutral' : 'teal'}>
                      {selected.type === 'system' ? t('rol.type.system') : t('rol.type.custom')}
                    </Badge>
                    <Badge tone="info">{selected.scopeType === 'tenant' ? t('scope.tenant') : t('rol.scopeAssigned')}</Badge>
                    <StatusPill status={selected.status === 'active' ? 'active' : 'deactivated'} label={selected.status === 'active' ? t('gov.active') : t('gov.inactive')} />
                  </div>
                  <p className="text-[11.5px] text-[var(--muted)] mt-1 leading-relaxed max-w-xl">{pick(selected, 'desc')}</p>
                </div>
                <div className="flex flex-col sm:flex-row items-end gap-1.5 shrink-0">
                  {can('roles.edit') ? (
                    <button type="button" className="btn !h-8 !text-[11px]" onClick={openEdit}>
                      <Pencil size={12} />
                      {t('gov.edit')}
                    </button>
                  ) : null}
                  {can('roles.create') ? (
                    <button type="button" className="btn !h-8 !text-[11px]" onClick={duplicate}>
                      <Copy size={12} />
                      {t('rol.duplicate')}
                    </button>
                  ) : null}
                  {can('roles.deactivate') ? (
                    <button type="button" className="btn !h-8 !text-[11px]" onClick={toggleRoleStatus} disabled={busy}>
                      <ShieldOff size={12} />
                      {selected.status === 'active' ? t('rol.deactivate') : t('rol.reactivate')}
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <p className="kicker mb-2">{t('rol.permissions')}</p>
                  <div className="space-y-2">
                    {MODULES.map((m) => {
                      const granted = m.actions.filter((a) => (selected.permissions || []).includes(`${m.id}.${a}`))
                      if (!granted.length) return null
                      return (
                        <div key={m.id}>
                          <p className="text-[10.5px] font-semibold text-[var(--muted)] uppercase tracking-[0.06em]">{t(`mod2.${m.id}`)}</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {granted.map((a) => {
                              const key = `${m.id}.${a}`
                              return (
                                <span
                                  key={a}
                                  className={`badge ${SENSITIVE_PERMISSIONS[key] ? 'badge-warn' : 'badge-neutral'}`}
                                  title={SENSITIVE_PERMISSIONS[key] ? t('rol.sensitiveTip') : undefined}
                                >
                                  {t(`act.${a}`)}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                    {(selected.permissions || []).length === 0 ? (
                      <p className="text-[11.5px] text-[var(--muted)]">{t('rol.noPerms')}</p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <p className="kicker mb-2">{t('rol.assignedUsers')} ({fmt.num(assignedUsers.length)})</p>
                    {assignedUsers.length === 0 ? (
                      <p className="text-[11.5px] text-[var(--muted)]">{t('rol.noUsers')}</p>
                    ) : (
                      <ul className="space-y-1">
                        {assignedUsers.map((u) => (
                          <li key={u.id} className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-2 py-1.5">
                            <span className="text-[11.5px] text-[var(--ink)] truncate">{pick(u, 'name')}</span>
                            <StatusPill status={u.status} label={t(`usr.status.${u.status}`)} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <p className="kicker mb-2">{t('rol.history')}</p>
                    {roleHistory.length === 0 ? (
                      <p className="text-[11.5px] text-[var(--muted)]">{t('rol.noHistory')}</p>
                    ) : (
                      <ol className="space-y-2">
                        {roleHistory.map((e) => (
                          <li key={e.id} className="flex gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--teal)] mt-1.5 shrink-0" />
                            <div>
                              <p className="text-[11px] text-[var(--ink)]">{e.action}</p>
                              <p className="text-[10px] text-[var(--muted)]">{lang === 'ar' ? e.actorAr || e.actorEn : e.actorEn} · {fmt.dateLabel(e.ts)}</p>
                              {e.detail ? <p className="text-[10px] text-[var(--ink-soft)]">{e.detail}</p> : null}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </Card>
      </div>

      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={editing ? t('rol.editTitle') : t('rol.createTitle')}
        subtitle={t('rol.builderSub')}
        width="xl"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setBuilderOpen(false)}>{t('gov.cancel')}</button>
            <button type="button" className="btn btn-primary" onClick={saveRole} disabled={busy}>
              {busy ? t('gov.saving') : t('gov.save')}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <Field label={t('rol.f.nameEn')}>
              <TextInput value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} />
            </Field>
            <Field label={t('rol.f.nameAr')}>
              <TextInput dir="rtl" value={draft.nameAr} onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })} />
            </Field>
            <Field label={t('rol.f.descEn')}>
              <textarea
                className="input w-full !h-auto py-2"
                rows={2}
                value={draft.descEn}
                onChange={(e) => setDraft({ ...draft, descEn: e.target.value })}
              />
            </Field>
            <Field label={t('rol.f.scope')} hint={t('rol.scopeHint')}>
              <Select
                value={draft.scopeType}
                onChange={(e) => setDraft({ ...draft, scopeType: e.target.value })}
                options={[
                  { value: 'tenant', label: t('scope.tenant') },
                  { value: 'assigned', label: t('rol.scopeAssigned') },
                ]}
              />
            </Field>
            {!editing ? (
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1.5">
                  {t('rol.startFromTemplate')}
                </p>
                <div className="flex flex-wrap gap-1">
                  {ROLE_TEMPLATES.slice(0, 7).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          permissions: [...tpl.permissions],
                          scopeType: tpl.scopeType,
                          descEn: d.descEn || tpl.descEn,
                          descAr: d.descAr || tpl.descAr,
                        }))
                      }
                      className="px-2 py-1 rounded-full border border-[var(--line)] text-[10.5px] text-[var(--muted)] hover:border-[var(--teal)] hover:text-[#0d7d72]"
                    >
                      {lang === 'ar' ? tpl.nameAr : tpl.nameEn}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">{t('rol.summary')}</p>
              <p className="text-[11.5px] text-[var(--ink)] mt-1 num">
                {fmt.num(draft.permissions.length)} {t('rol.perms')} · {draft.scopeType === 'tenant' ? t('scope.tenant') : t('rol.scopeAssigned')}
              </p>
              {sensitiveInDraft.length || broadInDraft.length ? (
                <div className="mt-2 space-y-1.5">
                  {broadInDraft.length ? (
                    <p className="text-[10.5px] text-[var(--warn)] flex items-start gap-1.5">
                      <AlertTriangle size={11} className="mt-0.5 shrink-0" />
                      {t('rol.warnBroad', { n: fmt.num(broadInDraft.length) })}
                    </p>
                  ) : null}
                  {sensitiveInDraft.length ? (
                    <p className="text-[10.5px] text-[var(--warn)] flex items-start gap-1.5">
                      <AlertTriangle size={11} className="mt-0.5 shrink-0" />
                      {t('rol.warnSensitive', { n: fmt.num(sensitiveInDraft.length) })}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">{t('rol.pickPerms')}</p>
              <span className="text-[10px] text-[var(--muted)] num">{draft.permissions.length}/{MODULES.reduce((n, m) => n + m.actions.length, 0)}</span>
            </div>
            <div className="max-h-[46vh] overflow-y-auto pe-1 space-y-2.5">
              {MODULES.map((m) => {
                const perms = m.actions.map((a) => `${m.id}.${a}`)
                const allOn = perms.every((p) => draft.permissions.includes(p))
                return (
                  <div key={m.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleModule(m.id)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[var(--surface-2)] hover:bg-[#f1f5f9]"
                    >
                      <span className="text-[11.5px] font-medium text-[var(--navy)]">{t(`mod2.${m.id}`)}</span>
                      <span className={`w-4 h-4 rounded border flex items-center justify-center ${allOn ? 'bg-[var(--teal)] border-[var(--teal)] text-[#06302c]' : 'border-[var(--line-strong)]'}`}>
                        {allOn ? <Check size={10} strokeWidth={3} /> : null}
                      </span>
                    </button>
                    <div className="grid grid-cols-2 gap-x-1 px-1.5 py-1.5">
                      {m.actions.map((a) => {
                        const key = `${m.id}.${a}`
                        const on = draft.permissions.includes(key)
                        const sensitive = Boolean(SENSITIVE_PERMISSIONS[key])
                        return (
                          <label
                            key={a}
                            className={`flex items-center gap-1.5 px-1.5 py-1 rounded cursor-pointer text-[11px] ${
                              on ? 'text-[var(--ink)]' : 'text-[var(--muted)]'
                            } hover:bg-[var(--surface-2)]`}
                          >
                            <input type="checkbox" checked={on} onChange={() => togglePerm(key)} className="accent-[var(--teal)]" />
                            <span className="truncate">{t(`act.${a}`)}</span>
                            {sensitive ? <AlertTriangle size={9} className="text-[var(--warn)] shrink-0" /> : null}
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
