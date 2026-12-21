import React, { useMemo, useState } from 'react'
import { Building2, Plus, Search, Store } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { exportCsv, refuseText, useCostCopy } from '../../components/cost/Parts'

const TYPES = ['company', 'region', 'governorate', 'branch', 'headOffice', 'department']

const emptyForm = (parentId = '') => ({
  id: '',
  code: '',
  nameEn: '',
  nameAr: '',
  type: 'branch',
  parentId,
  branchId: '',
  owner: '',
  status: 'active',
  startDate: '',
  areaSqm: '',
  staff: '',
})

export default function CostCenters() {
  const { pick, fmt } = useLocale()
  const c = useCostCopy()
  const { branches } = useData()
  const { can } = useGovernance()
  const { centers, saveCenter, busy } = useCost()

  const [query, setQuery] = useState('')
  const [form, setForm] = useState(null)
  const [notice, setNotice] = useState(null)
  const [creating, setCreating] = useState(false)

  const mayEdit = can('organization.edit')
  const mayView = can('organization.view') || can('financial.view')

  const rows = useMemo(() => {
    const list = (centers || []).map((r) => ({ ...r }))
    const byId = new Map(list.map((r) => [r.id, r]))
    const depthOf = (r) => {
      let d = 0
      let cur = r
      const seen = new Set()
      while (cur && cur.parentId && byId.has(cur.parentId) && !seen.has(cur.id)) {
        seen.add(cur.id)
        cur = byId.get(cur.parentId)
        d += 1
        if (d > 8) break
      }
      return d
    }
    return list
      .map((r) => ({ ...r, depth: depthOf(r) }))
      .sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')))
  }, [centers])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) =>
      [r.code, r.nameEn, r.nameAr, r.owner, r.type].some((v) => String(v || '').toLowerCase().includes(q)),
    )
  }, [rows, query])

  const counts = useMemo(() => {
    const active = rows.filter((r) => (r.status || 'active') === 'active').length
    const branchCentres = rows.filter((r) => r.type === 'branch').length
    const uncovered = (branches || []).filter(
      (b) => (b.status || 'active') === 'active' && !rows.some((r) => r.branchId === b.id),
    )
    return { total: rows.length, active, branchCentres, uncovered: uncovered.length, uncoveredList: uncovered }
  }, [rows, branches])

  const openNew = (parentId = '') => {
    const next = String(rows.length + 1).padStart(3, '0')
    setForm({ ...emptyForm(parentId), code: `CC-${next}` })
    setNotice(null)
  }

  const submit = async () => {
    if (!form) return
    const nameEn = String(form.nameEn || '').trim()
    const nameAr = String(form.nameAr || '').trim()
    if (!nameEn && !nameAr) return setNotice({ tone: 'neg', text: c('cost.cc.needName') })
    const code = String(form.code || '').trim().toUpperCase()
    if (rows.some((r) => String(r.code || '').toUpperCase() === code && r.id !== form.id)) {
      return setNotice({ tone: 'neg', text: c('cost.cc.codeTaken') })
    }
    if (form.parentId && form.id && form.parentId === form.id) {
      return setNotice({ tone: 'neg', text: c('cost.cc.cycle') })
    }
    const result = await saveCenter({
      ...form,
      code,
      nameEn,
      nameAr,
      areaSqm: form.areaSqm === '' ? null : Number(form.areaSqm),
      staff: form.staff === '' ? null : Number(form.staff),
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setForm(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  const createForBranches = async () => {
    if (!counts.uncoveredList.length) return
    setCreating(true)
    let made = 0
    let failed = 0
    for (const b of counts.uncoveredList) {
      const seq = String(rows.length + made + 1).padStart(3, '0')
      const result = await saveCenter({
        id: '',
        code: `CC-BR-${String(b.code || seq).replace(/[^A-Za-z0-9-]/g, '').toUpperCase()}`,
        nameEn: b.nameEn || '',
        nameAr: b.nameAr || '',
        type: 'branch',
        parentId: '',
        branchId: b.id,
        owner: b.managerEn || b.managerAr || '',
        status: 'active',
        startDate: b.since || '',
        areaSqm: null,
        staff: b.staff == null ? null : Number(b.staff),
      })
      if (result.ok) made += 1
      else failed += 1
    }
    setCreating(false)
    setNotice({
      tone: failed ? 'neg' : 'pos',
      text: failed
        ? `${c('cost.cc.created', { n: made })} ${refuseText(c, { code: 'notSaved', vars: { reason: 'unknown' } })}`
        : c('cost.cc.created', { n: made }),
    })
  }

  const exportRows = () => {
    exportCsv(
      'cost-centres.csv',
      ['code', 'nameEn', 'nameAr', 'type', 'parent', 'branch', 'owner', 'status', 'areaSqm', 'staff'],
      filtered.map((r) => [
        r.code,
        r.nameEn,
        r.nameAr,
        r.type,
        (rows.find((x) => x.id === r.parentId) || {}).code || '',
        r.branchId || '',
        r.owner,
        r.status,
        r.areaSqm,
        r.staff,
      ]),
    )
  }

  if (!mayView) return <NoAccess title={c('cost.cc.title')} hint={c('cost.common.readOnly')} />

  return (
    <div className="rise">
      <PageIntro title={c('cost.cc.title')} subtitle={c('cost.cc.sub')}>
        {mayEdit ? (
          <button className="btn btn-primary" onClick={() => openNew()}>
            <Plus size={14} /> {c('cost.cc.add')}
          </button>
        ) : null}
      </PageIntro>

      {notice ? (
        <Notice tone={notice.tone === 'neg' ? 'neg' : 'pos'} className="mb-3">
          {notice.text}
        </Notice>
      ) : null}

      <Grid cols={4}>
        <Kpi label={c('cost.cc.title')} value={fmt.num(counts.total)} icon={Building2} />
        <Kpi label={c('cost.cc.active')} value={fmt.num(counts.active)} tone="pos" />
        <Kpi label={c('cost.cc.type.branch')} value={fmt.num(counts.branchCentres)} icon={Store} />
        <Kpi
          label={c('cost.cc.branchLink')}
          value={fmt.num(counts.uncovered)}
          tone={counts.uncovered ? 'warn' : 'pos'}
          hint={counts.uncovered ? c('cost.cc.branchMissing', { n: counts.uncovered }) : undefined}
        />
      </Grid>

      {counts.uncovered && mayEdit ? (
        <Notice tone="warn" className="mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{c('cost.cc.branchMissing', { n: counts.uncovered })}</span>
            <button className="btn" disabled={creating || busy} onClick={createForBranches}>
              {creating ? c('cost.common.saving') : c('cost.cc.createForBranches')}
            </button>
          </div>
        </Notice>
      ) : null}

      <Panel
        className="mt-3"
        title={c('cost.cc.tree')}
        hint={c('cost.cc.count', { n: filtered.length })}
        action={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute inset-y-0 start-2 my-auto text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={c('cost.common.search')}
                className="rounded-md border border-[var(--line)] bg-[var(--surface)] py-1.5 ps-7 pe-2 text-[12px] text-[var(--ink)] w-[240px]"
              />
            </div>
            <button className="btn" onClick={exportRows} disabled={!filtered.length}>
              {c('cost.common.export')}
            </button>
          </div>
        }
        bodyClass="!p-0"
      >
        {!filtered.length ? (
          <Empty title={c('cost.cc.empty')} hint={c('cost.cc.why')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.cc.code')}</th>
                  <th>{c('cost.cc.nameEn')}</th>
                  <th>{c('cost.cc.type')}</th>
                  <th>{c('cost.cc.parent')}</th>
                  <th>{c('cost.cc.owner')}</th>
                  <th className="text-end">{c('cost.cc.staff')}</th>
                  <th>{c('cost.cc.status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="num text-[var(--ink)]">{r.code || '—'}</td>
                    <td className="font-medium text-[var(--ink)]">
                      <span style={{ paddingInlineStart: `${(r.depth || 0) * 14}px` }}>{pick(r, 'name') || '—'}</span>
                    </td>
                    <td className="text-[var(--muted)]">{c(`cost.cc.type.${r.type}`)}</td>
                    <td className="text-[var(--muted)]">
                      {(rows.find((x) => x.id === r.parentId) || {}).code || '—'}
                    </td>
                    <td className="text-[var(--muted)]">{r.owner || '—'}</td>
                    <td className="text-end num">{r.staff == null || r.staff === '' ? '—' : fmt.num(r.staff)}</td>
                    <td>
                      <Badge tone={(r.status || 'active') === 'active' ? 'pos' : 'neutral'}>
                        {c((r.status || 'active') === 'active' ? 'cost.cc.active' : 'cost.cc.inactive')}
                      </Badge>
                    </td>
                    <td className="text-end">
                      {mayEdit ? (
                        <button className="btn btn-ghost" onClick={() => setForm({ ...emptyForm(), ...r })}>
                          {c('cost.common.edit')}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.cc.why')}</p>

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form && form.id ? c('cost.cc.edit') : c('cost.cc.add')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setForm(null)}>
              {c('cost.common.cancel')}
            </button>
            <button className="btn btn-primary" onClick={submit} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.common.save')}
            </button>
          </div>
        }
      >
        {form ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={c('cost.cc.code')}>
              <TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </Field>
            <Field label={c('cost.cc.type')}>
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {c(`cost.cc.type.${t}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.cc.nameEn')}>
              <TextInput value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
            </Field>
            <Field label={c('cost.cc.nameAr')}>
              <TextInput dir="rtl" value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} />
            </Field>
            <Field label={c('cost.cc.parent')}>
              <Select value={form.parentId || ''} onChange={(e) => setForm({ ...form, parentId: e.target.value })}>
                <option value="">{c('cost.common.none')}</option>
                {rows
                  .filter((r) => r.id !== form.id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} · {pick(r, 'name')}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label={c('cost.cc.branchLink')}>
              <Select value={form.branchId || ''} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                <option value="">{c('cost.common.none')}</option>
                {(branches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code ? `${b.code} · ` : ''}
                    {pick(b, 'name')}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.cc.owner')}>
              <TextInput value={form.owner || ''} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
            </Field>
            <Field label={c('cost.cc.start')}>
              <TextInput type="date" value={form.startDate || ''} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </Field>
            <Field label={c('cost.cc.area')} hint={c('cost.cc.why')}>
              <TextInput
                type="number"
                value={form.areaSqm ?? ''}
                onChange={(e) => setForm({ ...form, areaSqm: e.target.value })}
              />
            </Field>
            <Field label={c('cost.cc.staff')}>
              <TextInput
                type="number"
                value={form.staff ?? ''}
                onChange={(e) => setForm({ ...form, staff: e.target.value })}
              />
            </Field>
            <Field label={c('cost.cc.status')}>
              <Select value={form.status || 'active'} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">{c('cost.cc.active')}</option>
                <option value="inactive">{c('cost.cc.inactive')}</option>
              </Select>
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
