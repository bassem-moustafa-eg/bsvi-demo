import React, { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { EXPENSE_CATEGORIES, categoryById, periodOf, round2 } from '../../data/costModel'
import { Money, PeriodPicker, refuseText, useCostCopy } from '../../components/cost/Parts'

const TAX_KINDS = ['corporate-income', 'vat-payable', 'vat-recoverable', 'withholding', 'provision', 'settlement']

const emptyFinance = (period) => ({
  id: '',
  scope: 'central',
  branchId: '',
  costCenterId: '',
  date: period ? `${period}-01` : '',
  period: period || '',
  categoryId: 'loan-interest',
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
  bank: '',
  facility: '',
  rate: '',
})

const emptyTax = (period) => ({
  id: '',
  period: period || '',
  scope: 'company',
  branchId: '',
  kind: 'corporate-income',
  amount: '',
  paidAmount: '',
  document: '',
  notes: '',
  status: 'open',
})

export default function FinanceTax() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches } = useData()
  const { can } = useGovernance()
  const { entries, taxPositions, periodsAvailable, saveExpense, saveTaxPosition, busy } = useCost()

  const [tab, setTab] = useState('finance')
  const [period, setPeriod] = useState(periodsAvailable[periodsAvailable.length - 1] || '')
  const [form, setForm] = useState(null)
  const [taxForm, setTaxForm] = useState(null)
  const [notice, setNotice] = useState(null)

  const mayEnter = can('financial.enter')
  const mayView = can('financial.view')

  const financeRows = useMemo(
    () => (entries || []).filter((e) => (e.kind === 'finance' || (categoryById(e.categoryId) || {}).group === 'finance') && (!period || e.period === period)),
    [entries, period],
  )
  const taxRows = useMemo(() => (taxPositions || []).filter((t) => !period || t.period === period), [taxPositions, period])

  const financeTotal = useMemo(
    () => round2(financeRows.filter((r) => ['posted', 'approved'].includes(r.status)).reduce((a, r) => a + (Number(r.grossAmount) || 0), 0)),
    [financeRows],
  )
  const taxTotals = useMemo(() => {
    const sum = (pred) => round2(taxRows.filter(pred).reduce((a, t) => a + (Number(t.amount) || 0), 0))
    return {
      payable: sum((t) => ['corporate-income', 'vat-payable', 'withholding'].includes(t.kind)),
      recoverable: sum((t) => t.kind === 'vat-recoverable'),
      provision: sum((t) => ['provision', 'settlement'].includes(t.kind)),
      paid: round2(taxRows.reduce((a, t) => a + (Number(t.paidAmount) || 0), 0)),
    }
  }, [taxRows])

  const financeCategories = EXPENSE_CATEGORIES.filter((cat) => cat.group === 'finance')
  const taxCategories = EXPENSE_CATEGORIES.filter((cat) => cat.group === 'tax')

  const submitFinance = async () => {
    if (!form) return
    const result = await saveExpense({
      ...form,
      kind: 'finance',
      amountBeforeTax: Number(form.amountBeforeTax),
      taxAmount: Number(form.taxAmount || 0),
      period: form.period || periodOf(form.date),
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setForm(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  const submitTax = async () => {
    if (!taxForm) return
    const result = await saveTaxPosition({
      ...taxForm,
      amount: Number(taxForm.amount),
      paidAmount: taxForm.paidAmount === '' ? null : Number(taxForm.paidAmount),
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setTaxForm(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  if (!mayView) return <NoAccess title={c('cost.ft.title')} hint={c('cost.common.readOnly')} />

  return (
    <div className="rise">
      <PageIntro title={c('cost.ft.title')} subtitle={c('cost.ft.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'finance', label: c('cost.ft.finance') },
              { value: 'tax', label: c('cost.ft.tax') },
            ]}
          />
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          {mayEnter ? (
            <button
              className="btn btn-primary"
              onClick={() => (tab === 'finance' ? setForm(emptyFinance(period)) : setTaxForm(emptyTax(period)))}
            >
              <Plus size={14} /> {tab === 'finance' ? c('cost.ft.newFinance') : c('cost.ft.newTax')}
            </button>
          ) : null}
        </div>
      </PageIntro>

      {notice ? (
        <Notice tone={notice.tone === 'neg' ? 'neg' : 'pos'} className="mb-3">
          {notice.text}
        </Notice>
      ) : null}

      {tab === 'finance' ? (
        <>
          <Grid cols={3}>
            <Kpi label={c('cost.ft.financeTotal')} value={fmt.moneyCompact(financeTotal)} />
            <Kpi label={c('cost.ft.lines')} value={fmt.num(financeRows.length)} />
            <Kpi label={c('cost.ft.separate')} value={c('cost.ft.separateValue')} />
          </Grid>
          <Panel className="mt-3" title={c('cost.ft.finance')} bodyClass="!p-0">
            {!financeRows.length ? (
              <Empty title={c('cost.ft.noFinance')} hint={c('cost.ft.noFinanceHint')} />
            ) : (
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{c('cost.exp.ref')}</th>
                      <th>{c('cost.exp.date')}</th>
                      <th>{c('cost.common.category')}</th>
                      <th>{c('cost.common.branch')}</th>
                      <th className="text-end">{c('cost.exp.gross')}</th>
                      <th>{c('cost.common.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {financeRows.map((r) => {
                      const cat = categoryById(r.categoryId)
                      const b = (branches || []).find((x) => x.id === r.branchId)
                      return (
                        <tr key={r.id}>
                          <td className="num text-[var(--ink)]">{r.ref || '—'}</td>
                          <td className="num text-[var(--muted)]">{r.date || '—'}</td>
                          <td className="text-[var(--muted)]">{cat ? pick(cat, 'name') : r.categoryId}</td>
                          <td className="text-[var(--muted)]">{b ? pick(b, 'name') : c('cost.common.company')}</td>
                          <td className="text-end num">
                            <Money value={r.grossAmount} />
                          </td>
                          <td className="text-[var(--muted)]">{r.status}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.ft.financeNote')}</p>
        </>
      ) : (
        <>
          <Grid cols={4}>
            <Kpi label={c('cost.ft.taxPayable')} value={fmt.moneyCompact(taxTotals.payable)} />
            <Kpi label={c('cost.ft.taxRecoverable')} value={fmt.moneyCompact(taxTotals.recoverable)} />
            <Kpi label={c('cost.ft.taxProvision')} value={fmt.moneyCompact(taxTotals.provision)} />
            <Kpi label={c('cost.ft.taxPaid')} value={fmt.moneyCompact(taxTotals.paid)} />
          </Grid>
          <Panel className="mt-3" title={c('cost.ft.tax')} bodyClass="!p-0">
            {!taxRows.length ? (
              <Empty title={c('cost.ft.noTax')} hint={c('cost.ft.noTaxHint')} />
            ) : (
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{c('cost.common.period')}</th>
                      <th>{c('cost.ft.taxKind')}</th>
                      <th>{c('cost.ft.scope')}</th>
                      <th className="text-end">{c('cost.common.amount')}</th>
                      <th className="text-end">{c('cost.ft.paid')}</th>
                      <th>{c('cost.exp.invoice')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {taxRows.map((t) => (
                      <tr key={t.id}>
                        <td className="num text-[var(--ink)]">{t.period}</td>
                        <td className="text-[var(--muted)]">{c(`cost.ft.kind.${t.kind}`)}</td>
                        <td className="text-[var(--muted)]">
                          {t.scope === 'branch' ? (branches || []).filter((b) => b.id === t.branchId).map((b) => pick(b, 'name'))[0] || '—' : c('cost.common.company')}
                        </td>
                        <td className="text-end num">
                          <Money value={t.amount} />
                        </td>
                        <td className="text-end num">
                          <Money value={t.paidAmount} />
                        </td>
                        <td className="text-[var(--muted)]">{t.document || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.ft.taxNote')}</p>
        </>
      )}

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        width="lg"
        title={c('cost.ft.newFinance')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setForm(null)}>{c('cost.common.cancel')}</button>
            <button className="btn btn-primary" onClick={submitFinance} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.common.save')}
            </button>
          </div>
        }
      >
        {form ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={c('cost.common.category')}>
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                {financeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} · {lang === 'ar' ? cat.nameAr : cat.nameEn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.ft.bank')}>
              <TextInput value={form.bank} onChange={(e) => setForm({ ...form, bank: e.target.value })} />
            </Field>
            <Field label={c('cost.ft.facility')}>
              <TextInput value={form.facility} onChange={(e) => setForm({ ...form, facility: e.target.value })} />
            </Field>
            <Field label={c('cost.ft.rate')}>
              <TextInput type="number" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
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
        open={Boolean(taxForm)}
        onClose={() => setTaxForm(null)}
        title={c('cost.ft.newTax')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setTaxForm(null)}>{c('cost.common.cancel')}</button>
            <button className="btn btn-primary" onClick={submitTax} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.common.save')}
            </button>
          </div>
        }
      >
        {taxForm ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={c('cost.common.period')}>
              <TextInput type="month" value={taxForm.period} onChange={(e) => setTaxForm({ ...taxForm, period: e.target.value })} />
            </Field>
            <Field label={c('cost.ft.taxKind')}>
              <Select value={taxForm.kind} onChange={(e) => setTaxForm({ ...taxForm, kind: e.target.value })}>
                {TAX_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {c(`cost.ft.kind.${k}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.ft.scope')}>
              <Select value={taxForm.scope} onChange={(e) => setTaxForm({ ...taxForm, scope: e.target.value })}>
                <option value="company">{c('cost.common.company')}</option>
                <option value="branch">{c('cost.common.branch')}</option>
              </Select>
            </Field>
            <Field label={c('cost.common.branch')}>
              <Select value={taxForm.branchId} onChange={(e) => setTaxForm({ ...taxForm, branchId: e.target.value })}>
                <option value="">{c('cost.common.none')}</option>
                {(branches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {pick(b, 'name')}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.common.amount')}>
              <TextInput type="number" value={taxForm.amount} onChange={(e) => setTaxForm({ ...taxForm, amount: e.target.value })} />
            </Field>
            <Field label={c('cost.ft.paid')}>
              <TextInput type="number" value={taxForm.paidAmount} onChange={(e) => setTaxForm({ ...taxForm, paidAmount: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.invoice')}>
              <TextInput value={taxForm.document} onChange={(e) => setTaxForm({ ...taxForm, document: e.target.value })} />
            </Field>
            <Field label={c('cost.exp.description')}>
              <TextInput value={taxForm.notes} onChange={(e) => setTaxForm({ ...taxForm, notes: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
