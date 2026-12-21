import React, { useMemo, useState } from 'react'
import { Filter, Plus, Search } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { FileDown } from 'lucide-react'
import { exportReport } from '../../data/reportDoc'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import {
  EXPENSE_GROUPS,
  categoryById,
  expenseGross,
  expenseLayer,
  expenseTotals,
  periodOf,
  round2,
  validateExpense,
} from '../../data/costModel'
import { exportCsv, LayerTag, Money, PeriodPicker, refuseText, useCostCopy } from '../../components/cost/Parts'

const STATUS_TONE = {
  draft: 'neutral',
  submitted: 'info',
  under_review: 'info',
  pending_approval: 'warn',
  approved: 'pos',
  posted: 'pos',
  returned: 'warn',
  rejected: 'neg',
  cancelled: 'neutral',
  reversed: 'neg',
}

const PAYMENT = ['accrued', 'paid', 'prepaid']
const METHODS = ['bank-transfer', 'cash', 'cheque', 'card', 'internal']

const emptyForm = (period) => ({
  id: '',
  scope: 'branch',
  branchId: '',
  costCenterId: '',
  date: '',
  period: period || '',
  categoryId: 'commissions',
  amountBeforeTax: '',
  taxAmount: '0',
  currency: 'EGP',
  vendor: '',
  invoiceNo: '',
  paymentMethod: 'bank-transfer',
  paymentStatus: 'accrued',
  description: '',
  attachmentRef: '',
  allocatable: false,
  taxTreatment: 'expense',
  behavior: '',
  place: '',
})

export default function Expenses() {
  const { t, pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches, month } = useData()
  const { can } = useGovernance()
  const { categories, entries, centers, periodsAvailable, saveExpense, decideExpense, busy } = useCost()

  const [period, setPeriod] = useState(month)
  const [branchFilter, setBranchFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [form, setForm] = useState(null)
  const [notice, setNotice] = useState(null)
  const [reasonFor, setReasonFor] = useState(null)
  const [reason, setReason] = useState('')

  const mayView = can('financial.view')
  const mayEnter = can('financial.enter')
  const mayDecide = can('financial.approve')

  const [pdfBusy, setPdfBusy] = useState(false)
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (entries || [])
      .filter((e) => (period ? e.period === period : true))
      .filter((e) => (branchFilter === 'all' ? true : e.branchId === branchFilter))
      .filter((e) => (statusFilter === 'all' ? true : e.status === statusFilter))
      .filter((e) => {
        if (!q) return true
        const cat = categoryById(e.categoryId)
        return [e.ref, e.vendor, e.invoiceNo, e.description, cat && cat.nameEn, cat && cat.nameAr]
          .some((v) => String(v || '').toLowerCase().includes(q))
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.ref || '').localeCompare(String(a.ref || '')))
  }, [entries, period, branchFilter, statusFilter, query])

  const totals = useMemo(() => expenseTotals(rows), [rows])
  const pending = useMemo(
    () => rows.filter((r) => ['submitted', 'under_review', 'pending_approval', 'approved'].includes(r.status)).length,
    [rows],
  )

  const branchName = (id) => {
    const b = (branches || []).find((x) => x.id === id)
    return b ? pick(b, 'name') : '—'
  }
  const centerName = (id) => {
    const cc = (centers || []).find((x) => x.id === id)
    return cc ? `${cc.code} · ${pick(cc, 'name')}` : '—'
  }

  const openNew = () => {
    const activeBranch = branchFilter !== 'all' ? branchFilter : (branches || [])[0]
    setForm({
      ...emptyForm(period),
      branchId: activeBranch ? activeBranch.id : '',
      date: period ? `${period}-01` : '',
    })
    setNotice(null)
  }

  const openEdit = (row) => {
    setForm({ ...emptyForm(period), ...row, amountBeforeTax: row.amountBeforeTax ?? '', taxAmount: row.taxAmount ?? 0 })
    setNotice(null)
  }

  const submitForm = async () => {
    if (!form) return
    const draft = {
      ...form,
      amountBeforeTax: Number(form.amountBeforeTax),
      taxAmount: Number(form.taxAmount || 0),
      period: form.period || periodOf(form.date),
    }
    const errors = validateExpense(draft, { forSubmit: false })
    if (errors.length) {
      setNotice({ tone: 'neg', text: c('cost.exp.missingForSubmit', { fields: errors.map((e) => c(`cost.exp.field.${e.field}`)).join('، ') }) })
      return
    }
    const saved = await saveExpense(draft)
    if (!saved.ok) return setNotice({ tone: 'neg', text: refuseText(c, saved.error) })
    setForm(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  const act = async (row, action, note) => {
    const result = await decideExpense(row, action, note)
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setReasonFor(null)
    setReason('')
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  const askReason = (row, action) => {
    setReasonFor({ row, action })
    setReason('')
  }

  const submitRow = async (row) => {
    const errors = validateExpense(row, { forSubmit: true })
    if (errors.length) {
      return setNotice({
        tone: 'neg',
        text: c('cost.exp.missingForSubmit', { fields: errors.map((e) => c(`cost.exp.field.${e.field}`)).join('، ') }),
      })
    }
    await act(row, 'submit')
  }

  const actionsFor = (row) => {
    const out = []
    if (!mayDecide && row.status !== 'draft') return out
    if (['draft', 'returned'].includes(row.status)) {
      out.push({ id: 'submit', label: c('cost.exp.submit'), run: () => submitRow(row) })
      out.push({ id: 'cancel', label: c('cost.exp.cancelAction'), run: () => askReason(row, 'cancel') })
    }
    if (row.status === 'submitted') out.push({ id: 'review', label: c('cost.exp.review'), run: () => act(row, 'review') })
    if (['submitted', 'pending_approval'].includes(row.status)) {
      out.push({ id: 'return', label: c('cost.exp.return'), run: () => askReason(row, 'return') })
      out.push({ id: 'reject', label: c('cost.exp.reject'), run: () => askReason(row, 'reject') })
    }
    if (row.status === 'pending_approval') out.push({ id: 'approve', label: c('cost.exp.approve'), run: () => act(row, 'approve') })
    if (row.status === 'approved') out.push({ id: 'post', label: c('cost.exp.post'), run: () => act(row, 'post') })
    if (row.status === 'posted') out.push({ id: 'reverse', label: c('cost.exp.reverse'), run: () => askReason(row, 'reverse') })
    return out
  }

  const exportRows = () =>
    exportCsv(
      `expenses-${period || 'all'}.csv`,
      ['ref', 'date', 'period', 'branch', 'costCenter', 'category', 'layer', 'beforeTax', 'tax', 'gross', 'currency', 'vendor', 'document', 'status'],
      rows.map((r) => [
        r.ref,
        r.date,
        r.period,
        branchName(r.branchId),
        centerName(r.costCenterId),
        categoryById(r.categoryId) ? (lang === 'ar' ? categoryById(r.categoryId).nameAr : categoryById(r.categoryId).nameEn) : r.categoryId,
        expenseLayer(r),
        r.amountBeforeTax,
        r.taxAmount,
        r.grossAmount != null ? r.grossAmount : expenseGross(r),
        r.currency,
        r.vendor,
        r.invoiceNo,
        r.status,
      ]),
    )

  if (!mayView) return <NoAccess title={c('cost.exp.title')} hint={c('cost.common.readOnly')} />

  const categoriesByGroup = EXPENSE_GROUPS.map((g) => ({
    group: g,
    list: (categories || []).filter((cat) => cat.group === g.id),
  }))

  const layerOfForm = form ? expenseLayer({ ...form, kind: undefined }) : null

  return (
    <div className="rise">
      <PageIntro title={c('cost.exp.title')} subtitle={c('cost.exp.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!rows.length || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport(
                  'expenses',
                  {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    scopeLabel: { en: 'Entire company', ar: 'الشركة بالكامل' },
                    totals,
                    state: rows.some((r) => !['posted', 'approved'].includes(r.status)) ? 'pending' : 'complete',
                    rows: rows.slice(0, 400).map((r) => ({
                      ref: r.ref,
                      date: r.date,
                      branch: r.branchId ? (branchName(r.branchId) || r.branchId) : (lang === 'ar' ? 'مركزي' : 'Central'),
                      category: r.categoryId,
                      status: r.status,
                      amount: r.grossAmount,
                    })),
                  },
                  lang,
                )
              } finally {
                setPdfBusy(false)
              }
            }}
          >
            <FileDown size={14} /> {lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
          </button>
          {mayEnter ? (
            <button className="btn btn-primary" onClick={openNew}>
              <Plus size={14} /> {c('cost.exp.new')}
            </button>
          ) : null}
        </div>
      </PageIntro>

      {notice ? (
        <Notice tone={notice.tone === 'neg' ? 'neg' : 'pos'} className="mb-3">
          {notice.text}
        </Notice>
      ) : null}

      <Grid cols={4}>
        <Kpi label={c('cost.exp.totals')} value={fmt.moneyCompact(totals.total)} hint={c('cost.exp.count', { n: fmt.num(rows.length), amount: '' })} />
        <Kpi label={c('cost.exp.layer.variable')} value={fmt.moneyCompact(totals.variable)} />
        <Kpi label={c('cost.exp.layer.fixed')} value={fmt.moneyCompact(round2(totals.fixed + totals.semi))} />
        <Kpi label={c('cost.exp.layer.central')} value={fmt.moneyCompact(totals.central)} hint={c('cost.exp.pending', { n: fmt.num(pending) })} tone={pending ? 'warn' : 'neutral'} />
      </Grid>

      <Panel
        className="mt-3"
        title={c('cost.exp.title')}
        hint={c('cost.common.showing', { shown: fmt.num(rows.length), total: fmt.num(rows.length) })}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute inset-y-0 start-2 my-auto text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={c('cost.common.search')}
                className="rounded-md border border-[var(--line)] bg-[var(--surface)] py-1.5 ps-7 pe-2 text-[12px] text-[var(--ink)] w-[220px]"
              />
            </div>
            <Select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="!py-1.5 !text-[12px]">
              <option value="all">{c('cost.common.allBranches')}</option>
              {(branches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {pick(b, 'name')}
                </option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="!py-1.5 !text-[12px]">
              <option value="all">{c('cost.exp.filter.all')}</option>
              {Object.keys(STATUS_TONE).map((s) => (
                <option key={s} value={s}>
                  {t(`fc.status.${s}`)}
                </option>
              ))}
            </Select>
            <button className="btn" onClick={exportRows} disabled={!rows.length}>
              {c('cost.common.export')}
            </button>
          </div>
        }
        bodyClass="!p-0"
      >
        {!rows.length ? (
          <Empty title={c('cost.exp.empty')} hint={c('cost.exp.emptyHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.exp.ref')}</th>
                  <th>{c('cost.exp.date')}</th>
                  <th>{c('cost.common.branch')}</th>
                  <th>{c('cost.common.category')}</th>
                  <th>{c('cost.exp.layer')}</th>
                  <th className="text-end">{c('cost.exp.beforeTax')}</th>
                  <th className="text-end">{c('cost.exp.tax')}</th>
                  <th className="text-end">{c('cost.exp.gross')}</th>
                  <th>{c('cost.common.status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const cat = categoryById(r.categoryId)
                  const actions = actionsFor(r)
                  return (
                    <tr key={r.id}>
                      <td className="num text-[var(--ink)]">{r.ref || '—'}</td>
                      <td className="num text-[var(--muted)]">{r.date || '—'}</td>
                      <td className="text-[var(--ink)]">
                        {r.scope === 'central' ? centerName(r.costCenterId) : branchName(r.branchId)}
                      </td>
                      <td className="text-[var(--muted)]">{cat ? pick(cat, 'name') : r.categoryId}</td>
                      <td>
                        <LayerTag layer={expenseLayer(r)} c={c} />
                      </td>
                      <td className="text-end num">
                        <Money value={r.amountBeforeTax} />
                      </td>
                      <td className="text-end num">
                        <Money value={r.taxAmount} />
                      </td>
                      <td className="text-end num font-medium">
                        <Money value={r.grossAmount != null ? r.grossAmount : expenseGross(r)} />
                      </td>
                      <td>
                        <Badge tone={STATUS_TONE[r.status] || 'neutral'}>{t(`fc.status.${r.status}`)}</Badge>
                      </td>
                      <td className="text-end whitespace-nowrap">
                        {['draft', 'returned'].includes(r.status) && mayEnter ? (
                          <button className="btn btn-ghost" onClick={() => openEdit(r)}>
                            {c('cost.exp.edit')}
                          </button>
                        ) : null}
                        {actions.map((a) => (
                          <button key={a.id} className="btn btn-ghost" onClick={a.run} disabled={busy}>
                            {a.label}
                          </button>
                        ))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
        <p className="text-[10.5px] text-[var(--muted)]">{c('cost.exp.postedOnly')}</p>
        <p className="text-[10.5px] text-[var(--muted)]">{c('cost.exp.draftNote')}</p>
      </div>

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        width="lg"
        title={form && form.id ? c('cost.exp.edit') : c('cost.exp.new')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setForm(null)}>
              {c('cost.common.cancel')}
            </button>
            <button className="btn btn-primary" onClick={submitForm} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.common.save')}
            </button>
          </div>
        }
      >
        {form ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={c('cost.exp.scope')}>
              <Select value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
                <option value="branch">{c('cost.exp.scope.branch')}</option>
                <option value="central">{c('cost.exp.scope.central')}</option>
              </Select>
            </Field>
            {form.scope === 'central' ? (
              <Field label={c('cost.exp.center')}>
                <Select value={form.costCenterId || ''} onChange={(e) => setForm({ ...form, costCenterId: e.target.value })}>
                  <option value="">{c('cost.common.none')}</option>
                  {(centers || []).map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.code} · {pick(cc, 'name')}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label={c('cost.common.branch')}>
                <Select value={form.branchId || ''} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  <option value="">{c('cost.common.none')}</option>
                  {(branches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {pick(b, 'name')}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label={c('cost.exp.date')}>
              <TextInput
                type="date"
                value={form.date || ''}
                onChange={(e) => setForm({ ...form, date: e.target.value, period: periodOf(e.target.value) })}
              />
            </Field>
            <Field label={c('cost.exp.period')} hint={c('cost.exp.periodHint')}>
              <TextInput type="month" value={form.period || ''} onChange={(e) => setForm({ ...form, period: e.target.value })} />
            </Field>
            <Field label={c('cost.common.category')}>
              <Select
                value={form.categoryId}
                onChange={(e) => {
                  const cat = categoryById(e.target.value)
                  setForm({ ...form, categoryId: e.target.value, behavior: cat ? cat.behavior : '', place: cat ? cat.place : '' })
                }}
              >
                {categoriesByGroup.map(({ group, list }) => (
                  <optgroup key={group.id} label={lang === 'ar' ? group.nameAr : group.nameEn}>
                    {list.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.code} · {lang === 'ar' ? cat.nameAr : cat.nameEn}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.exp.layer')}>
              <div className="pt-2">
                <LayerTag layer={layerOfForm} c={c} />
              </div>
            </Field>
            <Field label={c('cost.exp.beforeTax')}>
              <TextInput
                type="number"
                value={form.amountBeforeTax}
                onChange={(e) => setForm({ ...form, amountBeforeTax: e.target.value })}
              />
            </Field>
            <Field label={c('cost.exp.tax')}>
              <TextInput type="number" value={form.taxAmount} onChange={(e) => setForm({ ...form, taxAmount: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.gross')}>
              <div className="pt-2 num text-[13px] text-[var(--ink)]">
                {fmt.moneyNumber(round2(Number(form.amountBeforeTax || 0) + Number(form.taxAmount || 0)))}
              </div>
            </Field>
            <Field label={c('cost.exp.taxTreatment')} hint={c('cost.exp.taxNote')}>
              <Select value={form.taxTreatment} onChange={(e) => setForm({ ...form, taxTreatment: e.target.value })}>
                <option value="expense">{c('cost.exp.tax.expense')}</option>
                <option value="recoverable">{c('cost.exp.tax.recoverable')}</option>
                <option value="liability">{c('cost.exp.tax.liability')}</option>
              </Select>
            </Field>
            <Field label={c('cost.exp.vendor')}>
              <TextInput value={form.vendor || ''} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.invoice')}>
              <TextInput value={form.invoiceNo || ''} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.method')}>
              <Select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`fc.pm.${m}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.exp.paymentStatus')}>
              <Select value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}>
                {PAYMENT.map((p) => (
                  <option key={p} value={p}>
                    {c(`cost.exp.payment.${p}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.exp.description')} className="sm:col-span-2">
              <TextInput value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.attachment')} hint={c('cost.exp.attachmentHint')} className="sm:col-span-2">
              <TextInput value={form.attachmentRef || ''} onChange={(e) => setForm({ ...form, attachmentRef: e.target.value })} />
            </Field>
            {form.scope === 'central' ? (
              <Field label={c('cost.exp.allocatable')} hint={c('cost.exp.allocatableHint')} className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-[12px] text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={Boolean(form.allocatable)}
                    onChange={(e) => setForm({ ...form, allocatable: e.target.checked })}
                  />
                  {c('cost.exp.allocatable')}
                </label>
              </Field>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(reasonFor)}
        onClose={() => setReasonFor(null)}
        title={reasonFor ? c(`cost.exp.${reasonFor.action === 'cancel' ? 'cancelAction' : reasonFor.action}`) : ''}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setReasonFor(null)}>
              {c('cost.common.cancel')}
            </button>
            <button
              className="btn btn-primary"
              disabled={!reason.trim() || busy}
              onClick={() => reasonFor && act(reasonFor.row, reasonFor.action, reason)}
            >
              {c('cost.common.save')}
            </button>
          </div>
        }
      >
        <Field label={c('cost.exp.reasonPrompt')} hint={c('cost.exp.reasonRequired')}>
          <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Modal>
    </div>
  )
}
