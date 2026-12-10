import React, { useMemo, useState } from 'react'
import {
  Archive,
  Ban,
  CheckCircle2,
  MapPin,
  Pencil,
  Plus,
  Search,
} from 'lucide-react'
import { Badge, Card, Empty, PageIntro, Panel } from '../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { db } from '../lib/db'

const STATUSES = [
  { id: 'active', tone: 'pos' },
  { id: 'deactivated', tone: 'warn' },
  { id: 'archived', tone: 'neutral' },
]

const EMPTY = {
  code: '',
  nameEn: '',
  nameAr: '',
  govEn: '',
  govAr: '',
  areaEn: '',
  areaAr: '',
  managerEn: '',
  managerAr: '',
  staff: '',
  since: '',
  country: 'Egypt',
  currency: 'EGP',
  timezone: 'Africa/Cairo',
  effectiveFrom: '',
  effectiveTo: '',
  status: 'active',
  demo: true,
}

const norm = (v) => String(v || '').trim()
const bil = (lang, en, ar) => (lang === 'ar' ? norm(ar) || norm(en) : norm(en) || norm(ar))
const codeKey = (v) => norm(v).toUpperCase().replace(/\s+/g, '')

export default function Branches() {
  const { t, pick, fmt, lang } = useLocale()
  const { branches, metrics } = useData()
  const { can, units, logEvent, me } = useGovernance()

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [govFilter, setGovFilter] = useState('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const [confirm, setConfirm] = useState(null)

  const mayView = can('organization.view')
  const mayCreate = can('organization.create')
  const mayEdit = can('organization.edit')
  const mayDeactivate = can('organization.deactivate')

  const reported = useMemo(() => {
    const m = new Map()
    metrics.forEach((row) => m.set(row.branchId, (m.get(row.branchId) || 0) + 1))
    return m
  }, [metrics])

  const governors = useMemo(
    () => [...new Set(branches.map((b) => norm(b.govEn)).filter(Boolean))].sort(),
    [branches],
  )

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return branches.filter((b) => {
      if (statusFilter !== 'all' && (b.status || 'active') !== statusFilter) return false
      if (govFilter !== 'all' && norm(b.govEn) !== govFilter) return false
      if (!q) return true
      return [b.nameEn, b.nameAr, b.code, b.govEn, b.govAr, b.areaEn, b.areaAr, b.managerEn, b.managerAr]
        .some((v) => norm(v).toLowerCase().includes(q))
    })
  }, [branches, query, statusFilter, govFilter])

  const counts = useMemo(() => {
    const active = branches.filter((b) => (b.status || 'active') === 'active').length
    const archived = branches.filter((b) => b.status === 'archived').length
    const withData = branches.filter((b) => reported.has(b.id)).length
    return { total: branches.length, active, archived, withData }
  }, [branches, reported])

  const statusTone = (status) => (STATUSES.find((s) => s.id === (status || 'active')) || STATUSES[0]).tone

  const openCreate = () => {
    setEditing(null)
    setForm({ ...EMPTY })
    setNotice(null)
    setFormOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    setForm({ ...EMPTY, ...row, staff: row.staff ?? '', since: row.since ?? '' })
    setNotice(null)
    setFormOpen(true)
  }

  /** A code must identify exactly one location — never a duplicate. */
  const duplicateOf = (code, selfId) => {
    const key = codeKey(code)
    if (!key) return null
    const branchHit = branches.find((b) => codeKey(b.code) === key && b.id !== selfId)
    if (branchHit) return { kind: 'location', row: branchHit }
    const unitHit = (units || []).find((u) => codeKey(u.code) === key)
    if (unitHit) return { kind: 'unit', row: unitHit }
    return null
  }

  const save = async () => {
    setNotice(null)
    if (!norm(form.nameEn) && !norm(form.nameAr)) {
      setNotice({ ok: false, text: t('br.nameRequired') })
      return
    }
    const code = codeKey(form.code)
    if (!code) {
      setNotice({ ok: false, text: t('br.codeRequired') })
      return
    }
    const dup = duplicateOf(code, editing?.id)
    if (dup) {
      setNotice({
        ok: false,
        text: dup.kind === 'unit'
          ? t('br.codeTakenUnit', { code, name: pick(dup.row, 'name') })
          : t('br.codeTaken', { code, name: pick(dup.row, 'name') }),
      })
      return
    }
    const payload = {
      code,
      nameEn: norm(form.nameEn) || norm(form.nameAr),
      nameAr: norm(form.nameAr) || norm(form.nameEn),
      govEn: norm(form.govEn),
      govAr: norm(form.govAr) || norm(form.govEn),
      areaEn: norm(form.areaEn),
      areaAr: norm(form.areaAr) || norm(form.areaEn),
      managerEn: norm(form.managerEn),
      managerAr: norm(form.managerAr) || norm(form.managerEn),
      staff: Number(form.staff) || 0,
      since: Number(form.since) || new Date().getFullYear(),
      country: norm(form.country) || 'Egypt',
      currency: norm(form.currency) || 'EGP',
      timezone: norm(form.timezone) || 'Africa/Cairo',
      effectiveFrom: norm(form.effectiveFrom),
      effectiveTo: norm(form.effectiveTo),
      status: form.status || 'active',
      demo: Boolean(form.demo),
    }
    setBusy(true)
    try {
      if (editing) {
        await db.updateShared('branches', editing.id, payload)
        await logEvent({
          action: 'location.updated',
          resourceType: 'location',
          resourceId: editing.id,
          target: payload.nameEn,
          detail: `code ${payload.code}; status ${payload.status}; ${payload.govEn || '—'} / ${payload.areaEn || '—'}`,
        })
      } else {
        const id = `loc-${code.toLowerCase()}`
        await db.insertShared('branches', { ...payload, id }, id, { visibleTo: 'public', writableBy: 'anyone' })
        await logEvent({
          action: 'location.created',
          resourceType: 'location',
          resourceId: id,
          target: payload.nameEn,
          detail: `code ${payload.code}; ${payload.demo ? 'demo location' : 'operational location'}; no performance periods yet`,
        })
      }
      setFormOpen(false)
      setNotice({ ok: true, text: editing ? t('br.savedEdit') : t('br.savedNew') })
    } catch (err) {
      setNotice({ ok: false, text: err?.say || t('gov.writeBlocked') })
    } finally {
      setBusy(false)
    }
  }

  const applyStatus = async () => {
    if (!confirm) return
    const { row, next } = confirm
    setBusy(true)
    try {
      await db.updateShared('branches', row.id, { status: next })
      await logEvent({
        action: next === 'active' ? 'location.activated' : next === 'archived' ? 'location.archived' : 'location.deactivated',
        resourceType: 'location',
        resourceId: row.id,
        target: pick(row, 'name'),
        detail: `status → ${next}; historical records preserved`,
      })
      setConfirm(null)
      setNotice({
        ok: true,
        text: next === 'active' ? t('br.activatedOk') : next === 'archived' ? t('br.archivedOk') : t('br.deactivatedOk'),
      })
    } catch (err) {
      setNotice({ ok: false, text: err?.say || t('gov.writeBlocked') })
    } finally {
      setBusy(false)
    }
  }

  if (!mayView) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.branches')} subtitle={t('br.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const statusLabel = (status) => t(`br.status.${status || 'active'}`)

  return (
    <div className="rise">
      <PageIntro title={t('nav.branches')} subtitle={t('br.sub')}>
        {mayCreate ? (
          <button type="button" onClick={openCreate} className="btn btn-primary">
            <Plus size={13} />
            {t('br.new')}
          </button>
        ) : null}
      </PageIntro>

      <Notice className="mb-3">{t('br.rule')}</Notice>

      {notice ? (
        <Notice tone={notice.ok ? 'info' : 'warn'} className="mb-3">
          <span className="flex items-start gap-2">
            <span className="flex-1">{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="shrink-0 text-[10.5px] underline">
              {t('common.close')}
            </button>
          </span>
        </Notice>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-3">
        {[
          [t('br.k.total'), counts.total, 'neutral'],
          [t('br.k.active'), counts.active, 'pos'],
          [t('br.k.reporting'), counts.withData, 'info'],
          [t('br.k.archived'), counts.archived, 'warn'],
        ].map(([label, value, tone]) => (
          <Card key={label} className="px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">{label}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[19px] font-semibold text-[var(--navy)] num">{fmt.num(value)}</span>
              <Badge tone={tone}>{t('br.locations')}</Badge>
            </div>
          </Card>
        ))}
      </div>

      <Panel title={t('br.listTitle')} hint={t('br.listHint')} bodyClass="!p-0">
        <div className="px-3.5 py-2.5 border-b border-[var(--line)] flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('br.search')}
              className="input w-full ps-8"
              aria-label={t('br.search')}
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: t('br.allStatuses') },
              ...STATUSES.map((s) => ({ value: s.id, label: t(`br.status.${s.id}`) })),
            ]}
            className="!w-auto"
          />
          <Select
            value={govFilter}
            onChange={(e) => setGovFilter(e.target.value)}
            options={[{ value: 'all', label: t('br.allGovernorates') }, ...governors.map((g) => ({ value: g, label: g }))]}
            className="!w-auto"
          />
        </div>

        {rows.length === 0 ? (
          <div className="p-4">
            <Empty title={t('br.empty')} hint={t('br.emptyHint')} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="text-[10px] uppercase tracking-[0.07em] text-[var(--muted)] border-b border-[var(--line)] bg-[var(--surface-2)]">
                  <th className="text-start px-3 py-2">{t('br.colCode')}</th>
                  <th className="text-start px-3 py-2">{t('br.colName')}</th>
                  <th className="text-start px-3 py-2 hidden md:table-cell">{t('br.colPlace')}</th>
                  <th className="text-start px-3 py-2 hidden lg:table-cell">{t('br.colManager')}</th>
                  <th className="text-start px-3 py-2 hidden lg:table-cell">{t('br.colCurrency')}</th>
                  <th className="text-start px-3 py-2">{t('br.colStatus')}</th>
                  <th className="text-start px-3 py-2 hidden md:table-cell">{t('br.colData')}</th>
                  <th className="text-end px-3 py-2">{t('br.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const periods = reported.get(row.id) || 0
                  const status = row.status || 'active'
                  return (
                    <tr key={row.id} className="border-b border-[#eef2f6] last:border-0">
                      <td className="px-3 py-2 num text-[var(--ink-soft)]" dir="ltr">
                        {row.code}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-[var(--navy)]">{pick(row, 'name')}</div>
                        <div className="text-[10px] text-[var(--muted)]">
                          {row.demo ? t('br.demoLocation') : t('br.liveLocation')}
                          {row.effectiveFrom ? ` · ${t('br.since')} ${row.effectiveFrom}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2 hidden md:table-cell text-[var(--ink-soft)]">
                        <span className="flex items-center gap-1">
                          <MapPin size={11} className="text-[var(--muted)]" />
                          {[bil(lang, row.govEn, row.govAr), bil(lang, row.areaEn, row.areaAr)].filter(Boolean).join(' · ') || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2 hidden lg:table-cell text-[var(--ink-soft)]">
                        {bil(lang, row.managerEn, row.managerAr) || '—'}
                      </td>
                      <td className="px-3 py-2 hidden lg:table-cell num text-[var(--muted)]" dir="ltr">
                        {row.currency || 'EGP'} · {row.timezone || 'Africa/Cairo'}
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
                      </td>
                      <td className="px-3 py-2 hidden md:table-cell">
                        {periods ? (
                          <span className="text-[10.5px] text-[var(--muted)] num">{t('br.periods', { n: fmt.num(periods) })}</span>
                        ) : (
                          <span className="text-[10.5px] text-[var(--warn)]">{t('br.noPeriods')}</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-1">
                          {mayEdit ? (
                            <button
                              type="button"
                              onClick={() => openEdit(row)}
                              className="btn !h-6 !text-[10px]"
                              title={t('common.edit')}
                            >
                              <Pencil size={10} />
                              {t('common.edit')}
                            </button>
                          ) : null}
                          {mayDeactivate && status !== 'active' ? (
                            <button
                              type="button"
                              onClick={() => setConfirm({ row, next: 'active' })}
                              className="btn !h-6 !text-[10px]"
                            >
                              <CheckCircle2 size={10} />
                              {t('br.activate')}
                            </button>
                          ) : null}
                          {mayDeactivate && status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => setConfirm({ row, next: 'deactivated' })}
                              className="btn !h-6 !text-[10px]"
                            >
                              <Ban size={10} />
                              {t('br.deactivate')}
                            </button>
                          ) : null}
                          {mayDeactivate && status !== 'archived' ? (
                            <button
                              type="button"
                              onClick={() => setConfirm({ row, next: 'archived' })}
                              className="btn !h-6 !text-[10px] !text-[var(--muted)]"
                            >
                              <Archive size={10} />
                              {t('br.archive')}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-3.5 py-2.5 border-t border-[var(--line)] text-[10.5px] text-[var(--muted)] leading-relaxed">
          {t('br.footer')}
        </div>
      </Panel>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('br.editTitle') : t('br.newTitle')}
        subtitle={t('br.formSub')}
        width="lg"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setFormOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
              {busy ? t('common.saving') : editing ? t('common.save') : t('br.create')}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={t('br.f.code')} hint={t('br.f.codeHint')}>
              <TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} dir="ltr" placeholder="DMO-21" />
            </Field>
            <Field label={t('br.f.status')}>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                options={STATUSES.map((s) => ({ value: s.id, label: t(`br.status.${s.id}`) }))}
              />
            </Field>
            <Field label={t('br.f.nameEn')}>
              <TextInput value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.nameAr')}>
              <TextInput value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} dir="rtl" />
            </Field>
            <Field label={t('br.f.govEn')}>
              <TextInput value={form.govEn} onChange={(e) => setForm({ ...form, govEn: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.govAr')}>
              <TextInput value={form.govAr} onChange={(e) => setForm({ ...form, govAr: e.target.value })} dir="rtl" />
            </Field>
            <Field label={t('br.f.areaEn')}>
              <TextInput value={form.areaEn} onChange={(e) => setForm({ ...form, areaEn: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.areaAr')}>
              <TextInput value={form.areaAr} onChange={(e) => setForm({ ...form, areaAr: e.target.value })} dir="rtl" />
            </Field>
            <Field label={t('br.f.managerEn')}>
              <TextInput value={form.managerEn} onChange={(e) => setForm({ ...form, managerEn: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.managerAr')}>
              <TextInput value={form.managerAr} onChange={(e) => setForm({ ...form, managerAr: e.target.value })} dir="rtl" />
            </Field>
            <Field label={t('br.f.staff')}>
              <TextInput type="number" min="0" value={form.staff} onChange={(e) => setForm({ ...form, staff: e.target.value })} />
            </Field>
            <Field label={t('br.f.since')}>
              <TextInput type="number" min="1950" max="2100" value={form.since} onChange={(e) => setForm({ ...form, since: e.target.value })} />
            </Field>
            <Field label={t('br.f.country')}>
              <TextInput value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.currency')}>
              <TextInput value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.timezone')}>
              <TextInput value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.effectiveFrom')}>
              <TextInput type="date" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} dir="ltr" />
            </Field>
            <Field label={t('br.f.effectiveTo')} hint={t('br.f.effectiveToHint')}>
              <TextInput type="date" value={form.effectiveTo} onChange={(e) => setForm({ ...form, effectiveTo: e.target.value })} dir="ltr" />
            </Field>
          </div>

          <label className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.demo)}
              onChange={(e) => setForm({ ...form, demo: e.target.checked })}
              className="mt-0.5"
            />
            <span className="min-w-0">
              <span className="block text-[11.5px] font-medium text-[var(--navy)]">{t('br.f.demo')}</span>
              <span className="block text-[10.5px] text-[var(--muted)] leading-relaxed">{t('br.f.demoHint')}</span>
            </span>
          </label>

          <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('br.formNote')}</p>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={
          confirm?.next === 'active'
            ? t('br.confirmActivate')
            : confirm?.next === 'archived'
              ? t('br.confirmArchive')
              : t('br.confirmDeactivate')
        }
        subtitle={t('br.confirmSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={applyStatus}>
              {busy ? t('common.saving') : t('common.confirm')}
            </button>
          </>
        }
      >
        {confirm ? (
          <div className="space-y-2.5">
            <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5">
              <div className="text-[11.5px] font-medium text-[var(--navy)]">{pick(confirm.row, 'name')}</div>
              <div className="text-[10.5px] text-[var(--muted)] mt-0.5 num" dir="ltr">
                {confirm.row.code}
              </div>
            </div>
            <p className="text-[11.5px] text-[var(--ink-soft)] leading-relaxed">
              {confirm.next === 'active'
                ? t('br.activateBody')
                : confirm.next === 'archived'
                  ? t('br.archiveBody')
                  : t('br.deactivateBody')}
            </p>
            {reported.get(confirm.row.id) ? (
              <Notice tone="warn">{t('br.hasHistory', { n: fmt.num(reported.get(confirm.row.id)) })}</Notice>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
