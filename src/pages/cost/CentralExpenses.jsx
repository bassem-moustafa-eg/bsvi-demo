import React, { useMemo, useState } from 'react'
import { Plus, Repeat } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { EXPENSE_CATEGORIES, categoryById, periodOf, round2, shiftPeriod } from '../../data/costModel'
import { Money, PeriodPicker, refuseText, useCostCopy } from '../../components/cost/Parts'

const FREQUENCIES = ['monthly', 'quarterly', 'annual']

const emptyCentral = (period) => ({
  id: '',
  scope: 'central',
  branchId: '',
  costCenterId: '',
  date: period ? `${period}-01` : '',
  period: period || '',
  categoryId: 'rent-ho',
  amountBeforeTax: '',
  taxAmount: '0',
  currency: 'EGP',
  vendor: '',
  invoiceNo: '',
  paymentMethod: 'bank-transfer',
  paymentStatus: 'accrued',
  description: '',
  allocatable: true,
  taxTreatment: 'expense',
})

const emptySchedule = (period) => ({
  id: '',
  nameEn: '',
  nameAr: '',
  categoryId: 'rent-ho',
  amount: '',
  frequency: 'monthly',
  startDate: period ? `${period}-01` : '',
  endDate: '',
  escalationPct: '',
  vendor: '',
  scope: 'central',
  branchId: '',
  costCenterId: '',
  status: 'active',
})

export default function CentralExpenses() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { can } = useGovernance()
  const { entries, centers, recurring, periodsAvailable, saveExpense, saveRecurring, busy, periodEntries } = useCost()

  const [period, setPeriod] = useState(periodsAvailable[periodsAvailable.length - 1] || '')
  const [form, setForm] = useState(null)
  const [schedule, setSchedule] = useState(null)
  const [notice, setNotice] = useState(null)

  const mayEnter = can('financial.enter')
  const mayView = can('financial.view')

  const rows = useMemo(
    () => (entries || []).filter((e) => e.scope === 'central' && (!period || e.period === period)),
    [entries, period],
  )

  const totals = useMemo(() => {
    const live = rows.filter((e) => ['posted', 'approved'].includes(e.status))
    const total = round2(live.reduce((a, e) => a + (Number(e.grossAmount) || 0), 0))
    const allocatable = round2(live.filter((e) => e.allocatable).reduce((a, e) => a + (Number(e.grossAmount) || 0), 0))
    return { total, allocatable, retained: round2(total - allocatable) }
  }, [rows])

  const dueSchedules = useMemo(
    () => (recurring || []).filter((s) => (s.status || 'active') === 'active'),
    [recurring],
  )

  const centralCategories = EXPENSE_CATEGORIES.filter((cat) => cat.place === 'central' || cat.place === 'corporate')

  const submit = async () => {
    if (!form) return
    const result = await saveExpense({
      ...form,
      amountBeforeTax: Number(form.amountBeforeTax),
      taxAmount: Number(form.taxAmount || 0),
      period: form.period || periodOf(form.date),
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setForm(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  const submitSchedule = async () => {
    if (!schedule) return
    if (!String(schedule.nameEn || '').trim() && !String(schedule.nameAr || '').trim()) {
      return setNotice({ tone: 'neg', text: c('cost.cc.needName') })
    }
    const result = await saveRecurring({ ...schedule, amount: Number(schedule.amount) })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setSchedule(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  /** Post a schedule into the chosen period, once: the document id is the key. */
  const postSchedule = async (row) => {
    const target = period || periodOf(row.startDate)
    if (!target) return setNotice({ tone: 'neg', text: c('cost.rec.needPeriod') })
    const already = (entries || []).some((e) => e.scheduleId === row.id && e.period === target)
    if (already) return setNotice({ tone: 'neg', text: c('cost.rec.alreadyPosted', { period: target }) })
    const cat = categoryById(row.categoryId)
    const result = await saveExpense({
      id: '',
      scope: row.scope || 'central',
      branchId: row.branchId || '',
      costCenterId: row.costCenterId || '',
      date: `${target}-01`,
      period: target,
      categoryId: row.categoryId,
      amountBeforeTax: Number(row.amount),
      taxAmount: 0,
      currency: 'EGP',
      vendor: row.vendor || '',
      invoiceNo: '',
      paymentMethod: 'bank-transfer',
      paymentStatus: 'accrued',
      description: `${pick(row, 'name')} · ${target}`,
      allocatable: Boolean(cat && cat.place === 'central'),
      taxTreatment: 'expense',
      scheduleId: row.id,
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setNotice({ tone: 'pos', text: c('cost.rec.posted', { period: target }) })
  }

  if (!mayView) return <NoAccess title={c('cost.central.title')} hint={c('cost.common.readOnly')} />

  return (
    <div className="rise">
      <PageIntro title={c('cost.central.title')} subtitle={c('cost.central.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          {mayEnter ? (
            <>
              <button className="btn btn-primary" onClick={() => setForm(emptyCentral(period))}>
                <Plus size={14} /> {c('cost.central.new')}
              </button>
              <button className="btn" onClick={() => setSchedule(emptySchedule(period))}>
                <Repeat size={14} /> {c('cost.rec.new')}
              </button>
            </>
          ) : null}
        </div>
      </PageIntro>

      {notice ? (
        <Notice tone={notice.tone === 'neg' ? 'neg' : 'pos'} className="mb-3">
          {notice.text}
        </Notice>
      ) : null}

      <Grid cols={4}>
        <Kpi label={c('cost.central.total')} value={fmt.moneyCompact(totals.total)} />
        <Kpi label={c('cost.central.allocatable')} value={fmt.moneyCompact(totals.allocatable)} tone="warn" />
        <Kpi label={c('cost.central.retained')} value={fmt.moneyCompact(totals.retained)} />
        <Kpi label={c('cost.rec.active')} value={fmt.num(dueSchedules.length)} />
      </Grid>

      <Panel className="mt-3" title={c('cost.central.title')} hint={period ? fmt.monthLabel(period) : ''} bodyClass="!p-0">
        {!rows.length ? (
          <Empty title={c('cost.central.empty')} hint={c('cost.central.emptyHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.exp.ref')}</th>
                  <th>{c('cost.exp.date')}</th>
                  <th>{c('cost.common.category')}</th>
                  <th>{c('cost.exp.center')}</th>
                  <th>{c('cost.exp.allocatable')}</th>
                  <th className="text-end">{c('cost.exp.gross')}</th>
                  <th>{c('cost.common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const cat = categoryById(r.categoryId)
                  return (
                    <tr key={r.id}>
                      <td className="num text-[var(--ink)]">{r.ref || '—'}</td>
                      <td className="num text-[var(--muted)]">{r.date || '—'}</td>
                      <td className="text-[var(--muted)]">{cat ? pick(cat, 'name') : r.categoryId}</td>
                      <td className="text-[var(--muted)]">
                        {(centers || []).find((x) => x.id === r.costCenterId)
                          ? `${(centers || []).find((x) => x.id === r.costCenterId).code} · ${pick((centers || []).find((x) => x.id === r.costCenterId), 'name')}`
                          : '—'}
                      </td>
                      <td>
                        <Badge tone={r.allocatable ? 'info' : 'neutral'}>
                          {r.allocatable ? c('cost.central.shared') : c('cost.central.kept')}
                        </Badge>
                      </td>
                      <td className="text-end num">
                        <Money value={r.grossAmount} />
                      </td>
                      <td className="text-[var(--muted)]"><Badge tone={r.status === 'posted' ? 'pos' : r.status === 'draft' ? 'neutral' : 'warn'}>{c(`cost.common.st.${r.status}`)}</Badge></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mt-3" title={c('cost.rec.title')} hint={c('cost.rec.sub')} bodyClass="!p-0">
        {!dueSchedules.length ? (
          <Empty title={c('cost.rec.empty')} hint={c('cost.rec.emptyHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.rec.name')}</th>
                  <th>{c('cost.common.category')}</th>
                  <th>{c('cost.rec.frequency')}</th>
                  <th>{c('cost.rec.start')}</th>
                  <th className="text-end">{c('cost.common.amount')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {dueSchedules.map((s) => {
                  const cat = categoryById(s.categoryId)
                  return (
                    <tr key={s.id}>
                      <td className="font-medium text-[var(--ink)]">{pick(s, 'name')}</td>
                      <td className="text-[var(--muted)]">{cat ? pick(cat, 'name') : s.categoryId}</td>
                      <td className="text-[var(--muted)]">{c(`cost.rec.${s.frequency}`)}</td>
                      <td className="num text-[var(--muted)]">{s.startDate || '—'}</td>
                      <td className="text-end num">
                        <Money value={s.amount} />
                      </td>
                      <td className="text-end">
                        {mayEnter ? (
                          <button className="btn btn-ghost" disabled={busy} onClick={() => postSchedule(s)}>
                            {c('cost.rec.post')}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.central.note')}</p>

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        width="lg"
        title={c('cost.central.new')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setForm(null)}>{c('cost.common.cancel')}</button>
            <button className="btn btn-primary" onClick={submit} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.common.save')}
            </button>
          </div>
        }
      >
        {form ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            <Field label={c('cost.common.category')}>
              <Select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                {centralCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} · {lang === 'ar' ? cat.nameAr : cat.nameEn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.exp.date')}>
              <TextInput type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value, period: periodOf(e.target.value) })} />
            </Field>
            <Field label={c('cost.exp.period')}>
              <TextInput type="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.beforeTax')}>
              <TextInput type="number" value={form.amountBeforeTax} onChange={(e) => setForm({ ...form, amountBeforeTax: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.tax')}>
              <TextInput type="number" value={form.taxAmount} onChange={(e) => setForm({ ...form, taxAmount: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.vendor')}>
              <TextInput value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.invoice')}>
              <TextInput value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.description')} className="sm:col-span-2">
              <TextInput value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.allocatable')} hint={c('cost.exp.allocatableHint')} className="sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-[12px] text-[var(--ink)]">
                <input type="checkbox" checked={Boolean(form.allocatable)} onChange={(e) => setForm({ ...form, allocatable: e.target.checked })} />
                {c('cost.exp.allocatable')}
              </label>
            </Field>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(schedule)}
        onClose={() => setSchedule(null)}
        width="lg"
        title={c('cost.rec.new')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setSchedule(null)}>{c('cost.common.cancel')}</button>
            <button className="btn btn-primary" onClick={submitSchedule} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.common.save')}
            </button>
          </div>
        }
      >
        {schedule ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={c('cost.cc.nameEn')}>
              <TextInput value={schedule.nameEn} onChange={(e) => setSchedule({ ...schedule, nameEn: e.target.value })} />
            </Field>
            <Field label={c('cost.cc.nameAr')}>
              <TextInput dir="rtl" value={schedule.nameAr} onChange={(e) => setSchedule({ ...schedule, nameAr: e.target.value })} />
            </Field>
            <Field label={c('cost.common.category')}>
              <Select value={schedule.categoryId} onChange={(e) => setSchedule({ ...schedule, categoryId: e.target.value })}>
                {centralCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} · {lang === 'ar' ? cat.nameAr : cat.nameEn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.common.amount')}>
              <TextInput type="number" value={schedule.amount} onChange={(e) => setSchedule({ ...schedule, amount: e.target.value })} />
            </Field>
            <Field label={c('cost.rec.frequency')}>
              <Select value={schedule.frequency} onChange={(e) => setSchedule({ ...schedule, frequency: e.target.value })}>
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {c(`cost.rec.${f}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.rec.start')}>
              <TextInput type="date" value={schedule.startDate} onChange={(e) => setSchedule({ ...schedule, startDate: e.target.value })} />
            </Field>
            <Field label={c('cost.rec.end')}>
              <TextInput type="date" value={schedule.endDate} onChange={(e) => setSchedule({ ...schedule, endDate: e.target.value })} />
            </Field>
            <Field label={c('cost.rec.escalation')}>
              <TextInput type="number" value={schedule.escalationPct} onChange={(e) => setSchedule({ ...schedule, escalationPct: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
