import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, ArrowRightLeft, Clock, Search, UserCheck, UserRound, Users } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { Drawer, Field, Modal, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { govCopy } from '../i18n/govExtra'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useGovernance } from '../data/GovernanceProvider'
import {
  RACI_ROLES,
  RESPONSIBILITY_GROUPS,
  RESPONSIBILITY_STATE_TONE,
  SEED_RESPONSIBILITIES,
  isDelegated,
  responsibilityState,
} from '../data/geo'

const COLLECTION = 'responsibilities'
const WRITE = { visibleTo: 'public', writableBy: 'anyone' }

const blank = () => ({
  id: '',
  code: '',
  nameEn: '',
  nameAr: '',
  descEn: '',
  descAr: '',
  group: 'finance',
  raci: 'R',
  deptEn: '',
  deptAr: '',
  roleId: '',
  ownerId: '',
  ownerNameEn: '',
  ownerNameAr: '',
  deputyId: '',
  delegateId: '',
  delegateTo: '',
  delegateReason: '',
  scopeType: 'tenant',
  scopeId: '',
  priority: 'medium',
  status: 'draft',
  effectiveFrom: new Date().toISOString().slice(0, 10),
  effectiveTo: '',
  kpiEn: '',
  kpiAr: '',
  evidenceEn: '',
  evidenceAr: '',
  escalationEn: '',
  escalationAr: '',
  supervisorId: '',
  history: [],
})

export default function Responsibilities() {
  const { t, fmt, pick, lang } = useLocale()
  const g = (k) => govCopy[lang]?.[k] ?? govCopy.en[k] ?? k
  const { can, visibleUsers, roles, me, logEvent, superAdmin } = useGovernance()
  const { data, loading, error } = useLiveShared(COLLECTION, { order: 'code' })

  const rows = data || []
  const seeded = useRef(false)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('all')
  const [state, setState] = useState('all')
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(null)

  // Idempotent seed: fixed ids, written only after a load that actually succeeded.
  useEffect(() => {
    if (loading || error || seeded.current || rows.length) return
    seeded.current = true
    ;(async () => {
      for (const row of SEED_RESPONSIBILITIES) {
        try {
          await db.upsertShared(COLLECTION, { ...row, createdAt: new Date().toISOString() }, row.id, WRITE)
        } catch {
          /* seeding is best-effort; the screen still works with what exists */
        }
      }
    })()
  }, [loading, error, rows.length])

  const mayEdit = can('responsibilities.create') || can('responsibilities.edit') || can('governance.configure')
  const mayAssign = can('responsibilities.assign') || can('responsibilities.delegate') || can('users.roles')
  const mayView = can('responsibilities.view') || can('governance.view')

  const enriched = useMemo(
    () =>
      rows.map((r) => {
        const owner = visibleUsers.find((u) => u.id === r.ownerId)
        return {
          ...r,
          state: responsibilityState(r),
          ownerName: owner ? pick(owner, 'name') : '',
          roleName: (() => {
            const role = roles.find((x) => x.id === r.roleId)
            return role ? pick(role, 'name') : ''
          })(),
        }
      }),
    [rows, visibleUsers, roles, pick],
  )

  const counts = useMemo(() => {
    const active = enriched.filter((r) => r.state === 'active')
    return {
      active: active.length,
      unassigned: enriched.filter((r) => r.state === 'unassigned').length,
      delegated: enriched.filter((r) => isDelegated(r)).length,
      other: enriched.filter((r) => r.state === 'draft' || r.state === 'expired').length,
    }
  }, [enriched])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return enriched.filter((r) => {
      if (group !== 'all' && r.group !== group) return false
      if (state === 'unassigned' && r.state !== 'unassigned') return false
      if (state === 'delegated' && !isDelegated(r)) return false
      if (state === 'active' && r.state !== 'active') return false
      if (!q) return true
      return [r.code, r.nameEn, r.nameAr, r.deptEn, r.deptAr, r.ownerName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [enriched, query, group, state])

  /** People holding more than one live responsibility — a review prompt, not an error. */
  const overlaps = useMemo(() => {
    const map = new Map()
    enriched
      .filter((r) => r.state === 'active' || r.state === 'unassigned')
      .forEach((r) => {
        const key = r.ownerId || r.delegateId
        if (!key) return
        map.set(key, (map.get(key) || 0) + 1)
      })
    return visibleUsers
      .filter((u) => (map.get(u.id) || 0) > 2)
      .map((u) => ({ id: u.id, name: pick(u, 'name'), count: map.get(u.id) }))
  }, [enriched, visibleUsers, pick])

  const save = async (row, note) => {
    setBusy(true)
    const historyEntry = {
      at: new Date().toISOString(),
      by: me?.nameEn || 'unknown',
      byAr: me?.nameAr || 'غير معروف',
      note: note || '',
    }
    const next = {
      ...row,
      createdAt: row.createdAt || new Date().toISOString(),
      history: [...(row.history || []), historyEntry],
      updatedAt: new Date().toISOString(),
    }
    try {
      await db.upsertShared(COLLECTION, next, next.id, WRITE)
      await logEvent({
        action: note || 'responsibility.update',
        resourceType: 'responsibility',
        resourceId: next.code,
        detail: note ? `${next.code}: ${note}` : next.code,
      })
      setFlash({ tone: 'pos', text: row.createdAt ? g('gov.resp.updated') : g('gov.resp.created') })
      setDraft(null)
    } catch (err) {
      setFlash({ tone: 'neg', text: err?.say || err?.message || 'Save failed' })
    } finally {
      setBusy(false)
    }
  }

  if (!mayView && !superAdmin) {
    return <NoAccess title={g('gov.resp.title')} hint={g('gov.resp.readonly')} />
  }

  const openNew = () => {
    const seq = rows.length + 1
    setDraft({ ...blank(), id: `rsp-new-${Date.now()}`, code: `RSP-NEW-${String(seq).padStart(2, '0')}` })
  }

  return (
    <div className="rise">
      <PageIntro title={g('gov.resp.title')} subtitle={g('gov.resp.sub')} />

      <Notice tone="info">{g('gov.resp.notice')}</Notice>
      {flash && (
        <div className="mt-3">
          <Notice tone={flash.tone}>{flash.text}</Notice>
        </div>
      )}

      <Grid cols={4}>
        <Kpi label={g('gov.resp.active')} value={fmt.num(counts.active)} tone="pos" />
        <Kpi label={g('gov.resp.unassigned')} value={fmt.num(counts.unassigned)} tone={counts.unassigned ? 'warn' : 'pos'} />
        <Kpi label={g('gov.resp.delegated')} value={fmt.num(counts.delegated)} tone="info" />
        <Kpi label={g('gov.resp.needsReview')} value={fmt.num(counts.other)} tone={counts.other ? 'warn' : 'pos'} />
      </Grid>

      <div className="flex flex-col lg:flex-row lg:items-center gap-2 mt-4 mb-3">
        <div className="relative flex-1 min-w-0">
          <Search size={14} className="absolute top-1/2 -translate-y-1/2 start-3 text-[var(--muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={g('gov.resp.search')}
            aria-label={g('gov.resp.search')}
            className="w-full h-10 ps-9 pe-3 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[12px]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={state}
            onChange={setState}
            options={[
              { value: 'all', label: t('common.all'), count: enriched.length },
              { value: 'active', label: g('gov.resp.active') },
              { value: 'unassigned', label: g('gov.resp.unassigned') },
              { value: 'delegated', label: g('gov.resp.delegated') },
            ]}
          />
          {mayEdit && (
            <button type="button" onClick={openNew} className="btn btn-primary h-10 px-3 text-[12px]">
              {g('gov.resp.new')}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        <button
          type="button"
          onClick={() => setGroup('all')}
          className={`chip text-[11px] ${group === 'all' ? 'chip-on' : ''}`}
        >
          {g('gov.resp.allGroups')}
        </button>
        {RESPONSIBILITY_GROUPS.map((grp) => (
          <button
            key={grp.id}
            type="button"
            onClick={() => setGroup(grp.id)}
            className={`chip text-[11px] ${group === grp.id ? 'chip-on' : ''}`}
          >
            {lang === 'ar' ? grp.labelAr : grp.labelEn}
          </button>
        ))}
      </div>

      <Panel title={`${t('common.showing')} ${fmt.num(filtered.length)}`}>
        {loading ? (
          <Empty title={t('common.loading')} />
        ) : filtered.length === 0 ? (
          <Empty title={g('gov.resp.empty')} />
        ) : (
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="text-[var(--muted)] text-start">
                  <th className="text-start font-medium py-1.5 px-1">{g('gov.resp.code')}</th>
                  <th className="text-start font-medium py-1.5 px-1">{g('gov.resp.responsibility')}</th>
                  <th className="text-start font-medium py-1.5 px-1 hidden md:table-cell">{g('gov.resp.role')}</th>
                  <th className="text-start font-medium py-1.5 px-1">{g('gov.resp.owner')}</th>
                  <th className="text-start font-medium py-1.5 px-1 hidden lg:table-cell">{g('gov.resp.effective')}</th>
                  <th className="text-start font-medium py-1.5 px-1">{g('gov.resp.state')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setDraft(r)}
                    className="border-t border-[var(--line)] cursor-pointer hover:bg-[var(--surface-2)]"
                  >
                    <td className="py-2 px-1 num text-[var(--muted)] whitespace-nowrap">{r.code}</td>
                    <td className="py-2 px-1">
                      <span className="font-medium text-[var(--ink)]">{pick(r, 'name')}</span>
                      <span className="block text-[10.5px] text-[var(--muted)] truncate max-w-[28ch]">
                        {lang === 'ar' ? r.deptAr || r.deptEn : r.deptEn || r.deptAr}
                      </span>
                    </td>
                    <td className="py-2 px-1 hidden md:table-cell text-[var(--muted)]">{r.roleName || '—'}</td>
                    <td className="py-2 px-1">
                      {r.ownerName ? (
                        <span className="inline-flex items-center gap-1">
                          <UserRound size={11} className="text-[var(--muted)]" />
                          {r.ownerName}
                        </span>
                      ) : (
                        <Badge tone="warn">{g('gov.resp.nobody')}</Badge>
                      )}
                    </td>
                    <td className="py-2 px-1 hidden lg:table-cell num text-[var(--muted)] whitespace-nowrap">
                      {r.effectiveFrom || '—'}
                      {r.effectiveTo ? ` → ${r.effectiveTo}` : ''}
                    </td>
                    <td className="py-2 px-1">
                      <Badge tone={RESPONSIBILITY_STATE_TONE[r.state] || 'neutral'}>
                        {g(`gov.resp.${r.state === 'active' ? 'active' : r.state === 'unassigned' ? 'unassigned' : r.state === 'suspended' ? 'unassigned' : 'needsReview'}`)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
        <Panel title={g('gov.resp.matrix')} subtitle={g('gov.resp.matrixSub')}>
          <div className="space-y-1.5">
            {RACI_ROLES.map((role) => {
              const list = enriched.filter((r) => r.raci === role.id)
              return (
                <div key={role.id} className="flex items-start gap-2 border-b border-[var(--line)] pb-1.5 last:border-0">
                  <Badge tone={role.id === 'A' ? 'neg' : role.id === 'R' ? 'info' : 'neutral'}>
                    {lang === 'ar' ? role.labelAr : role.labelEn}
                  </Badge>
                  <div className="flex-1 min-w-0 text-[11px] text-[var(--muted)]">
                    {list.length
                      ? list.map((r) => pick(r, 'name')).join(' · ')
                      : '—'}
                  </div>
                  <span className="num text-[10.5px] text-[var(--muted)]">{fmt.num(list.length)}</span>
                </div>
              )
            })}
          </div>
        </Panel>

        <Panel title={g('gov.resp.overlap')}>
          {overlaps.length === 0 ? (
            <p className="text-[11.5px] text-[var(--muted)]">{g('gov.resp.overlapNone')}</p>
          ) : (
            <ul className="space-y-1.5">
              {overlaps.map((o) => (
                <li key={o.id} className="flex items-center justify-between text-[11.5px]">
                  <span className="flex items-center gap-1.5">
                    <Users size={12} className="text-[var(--muted)]" />
                    {o.name}
                  </span>
                  <span className="num text-[var(--muted)]">{fmt.num(o.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {draft && (
        <ResponsibilityDrawer
          row={draft}
          g={g}
          t={t}
          lang={lang}
          fmt={fmt}
          pick={pick}
          roles={roles}
          users={visibleUsers}
          mayEdit={mayEdit}
          mayAssign={mayAssign}
          busy={busy}
          onClose={() => setDraft(null)}
          onSave={save}
        />
      )}
    </div>
  )
}

function ResponsibilityDrawer({ row, g, t, lang, pick, roles, users, mayEdit, mayAssign, busy, onClose, onSave }) {
  const [form, setForm] = useState(row)
  const [delegating, setDelegating] = useState(false)
  const isNew = !row.createdAt

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const setOwner = (id) => {
    const u = users.find((x) => x.id === id)
    set({ ownerId: id, ownerNameEn: u?.nameEn || '', ownerNameAr: u?.nameAr || '' })
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={isNew ? g('gov.resp.new') : g('gov.resp.details')}
      subtitle={`${form.code} · ${pick(form, 'name') || '—'}`}
      wide
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {!isNew && mayEdit && form.status !== 'suspended' && (
              <button type="button" className="btn btn-ghost text-[11.5px]" onClick={() => onSave({ ...form, status: 'suspended' }, 'responsibility.suspend')}>
                {g('gov.resp.suspend')}
              </button>
            )}
            {!isNew && mayEdit && form.status === 'suspended' && (
              <button type="button" className="btn btn-ghost text-[11.5px]" onClick={() => onSave({ ...form, status: 'active' }, 'responsibility.reactivate')}>
                {g('gov.resp.reactivate')}
              </button>
            )}
            {!isNew && mayEdit && form.status !== 'archived' && (
              <button type="button" className="btn btn-ghost text-[11.5px]" onClick={() => onSave({ ...form, status: 'archived' }, 'responsibility.archive')}>
                <Archive size={12} className="me-1" />
                {g('gov.resp.archive')}
              </button>
            )}
            {mayAssign && (
              <button type="button" className="btn btn-ghost text-[11.5px]" onClick={() => setDelegating(true)}>
                <ArrowRightLeft size={12} className="me-1" />
                {g('gov.resp.delegate')}
              </button>
            )}
          </div>
          {mayEdit && (
            <button
              type="button"
              disabled={busy || !form.nameEn || !form.code}
              className="btn btn-primary text-[12px] disabled:opacity-50"
              onClick={() => onSave(form, isNew ? 'responsibility.create' : 'responsibility.update')}
            >
              {g('gov.resp.save')}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={g('gov.resp.nameEn')}>
            <TextInput value={form.nameEn || ''} disabled={!mayEdit} onChange={(e) => set({ nameEn: e.target.value })} />
          </Field>
          <Field label={g('gov.resp.nameAr')}>
            <TextInput value={form.nameAr || ''} disabled={!mayEdit} onChange={(e) => set({ nameAr: e.target.value })} />
          </Field>
        </div>

        <Field label={lang === 'ar' ? g('gov.resp.descAr') : g('gov.resp.descEn')}>
          <textarea
            value={(lang === 'ar' ? form.descAr : form.descEn) || ''}
            disabled={!mayEdit}
            onChange={(e) => set(lang === 'ar' ? { descAr: e.target.value } : { descEn: e.target.value })}
            rows={3}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] p-2 text-[12px]"
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={g('gov.resp.group')}>
            <Select
              value={form.group}
              disabled={!mayEdit}
              onChange={(e) => set({ group: e.target.value })}
              options={RESPONSIBILITY_GROUPS.map((x) => ({ value: x.id, label: lang === 'ar' ? x.labelAr : x.labelEn }))}
            />
          </Field>
          <Field label={g('gov.resp.raci')}>
            <Select
              value={form.raci}
              disabled={!mayEdit}
              onChange={(e) => set({ raci: e.target.value })}
              options={RACI_ROLES.map((x) => ({ value: x.id, label: lang === 'ar' ? x.labelAr : x.labelEn }))}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={g('gov.resp.assignOwner')} hint={mayAssign ? undefined : g('gov.resp.readonly')}>
            <Select
              value={form.ownerId || ''}
              disabled={!mayAssign}
              onChange={(e) => setOwner(e.target.value)}
              options={[{ value: '', label: g('gov.resp.nobody') }, ...users.map((u) => ({ value: u.id, label: pick(u, 'name') }))]}
            />
          </Field>
          <Field label={g('gov.resp.assignDeputy')}>
            <Select
              value={form.deputyId || ''}
              disabled={!mayAssign}
              onChange={(e) => set({ deputyId: e.target.value })}
              options={[{ value: '', label: g('gov.resp.nobody') }, ...users.map((u) => ({ value: u.id, label: pick(u, 'name') }))]}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={g('gov.resp.role')}>
            <Select
              value={form.roleId || ''}
              disabled={!mayEdit}
              onChange={(e) => set({ roleId: e.target.value })}
              options={[{ value: '', label: '—' }, ...roles.filter((r) => r.status !== 'inactive').map((r) => ({ value: r.id, label: pick(r, 'name') }))]}
            />
          </Field>
          <Field label={g('gov.resp.priority')}>
            <Select
              value={form.priority}
              disabled={!mayEdit}
              onChange={(e) => set({ priority: e.target.value })}
              options={[
                { value: 'high', label: t('plans.priority.high') },
                { value: 'medium', label: t('plans.priority.medium') },
                { value: 'low', label: t('plans.priority.low') },
              ]}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={g('gov.resp.from')}>
            <TextInput type="date" value={form.effectiveFrom || ''} disabled={!mayEdit} onChange={(e) => set({ effectiveFrom: e.target.value })} />
          </Field>
          <Field label={g('gov.resp.to')}>
            <TextInput type="date" value={form.effectiveTo || ''} disabled={!mayEdit} onChange={(e) => set({ effectiveTo: e.target.value })} />
          </Field>
        </div>

        <Field label={g('gov.resp.evidence')}>
          <textarea
            value={(lang === 'ar' ? form.evidenceAr : form.evidenceEn) || ''}
            disabled={!mayEdit}
            onChange={(e) => set(lang === 'ar' ? { evidenceAr: e.target.value } : { evidenceEn: e.target.value })}
            rows={2}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] p-2 text-[12px]"
          />
        </Field>

        <Field label={g('gov.resp.escalation')}>
          <textarea
            value={(lang === 'ar' ? form.escalationAr : form.escalationEn) || ''}
            disabled={!mayEdit}
            onChange={(e) => set(lang === 'ar' ? { escalationAr: e.target.value } : { escalationEn: e.target.value })}
            rows={2}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] p-2 text-[12px]"
          />
        </Field>

        {isDelegated(form) && (
          <Notice tone="info">
            <span className="inline-flex items-center gap-1.5">
              <Clock size={12} />
              {g('gov.resp.delegatedTo')}: {users.find((u) => u.id === form.delegateId)?.nameEn || form.delegateId} — {form.delegateTo}
            </span>
          </Notice>
        )}

        <div>
          <h3 className="text-[12px] font-semibold text-[var(--navy)] mb-1.5">{g('gov.resp.history')}</h3>
          {(form.history || []).length === 0 ? (
            <p className="text-[11px] text-[var(--muted)]">{g('gov.resp.noHistory')}</p>
          ) : (
            <ul className="space-y-1">
              {[...(form.history || [])].reverse().map((h, i) => (
                <li key={i} className="text-[11px] text-[var(--muted)] flex items-center justify-between gap-2 border-b border-[var(--line)] pb-1">
                  <span>{lang === 'ar' ? h.byAr : h.by}</span>
                  <span className="num">{new Date(h.at).toISOString().slice(0, 16).replace('T', ' ')}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {delegating && (
        <Modal
          open
          onClose={() => setDelegating(false)}
          title={g('gov.resp.delegate')}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost text-[12px]" onClick={() => setDelegating(false)}>
                {g('gov.resp.cancel')}
              </button>
              <button
                type="button"
                disabled={!form.delegateId || !form.delegateTo || !form.delegateReason}
                className="btn btn-primary text-[12px] disabled:opacity-50"
                onClick={() => {
                  setDelegating(false)
                  onSave({ ...form, delegateTo: form.delegateTo }, 'responsibility.delegate')
                }}
              >
                {g('gov.resp.delegate')}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <Field label={g('gov.resp.delegateTo')}>
              <Select
                value={form.delegateId || ''}
                onChange={(e) => set({ delegateId: e.target.value })}
                options={[{ value: '', label: g('gov.resp.nobody') }, ...users.map((u) => ({ value: u.id, label: pick(u, 'name') }))]}
              />
            </Field>
            <Field label={g('gov.resp.delegateUntil')}>
              <TextInput type="date" value={form.delegateTo || ''} onChange={(e) => set({ delegateTo: e.target.value })} />
            </Field>
            <Field label={g('gov.resp.delegateReason')}>
              <TextInput value={form.delegateReason || ''} onChange={(e) => set({ delegateReason: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </Drawer>
  )
}
