import React, { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { FileDown } from 'lucide-react'
import { exportReport } from '../../data/reportDoc'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { EXPENSE_CATEGORIES, categoryById, expenseTotals, round2 } from '../../data/costModel'
import { exportCsv, Money, PeriodPicker, refuseText, useCostCopy } from '../../components/cost/Parts'

export default function Budget() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches } = useData()
  const { can } = useGovernance()
  const { budgets, entries, periodsAvailable, saveBudget, busy } = useCost()

  const [period, setPeriod] = useState(periodsAvailable[periodsAvailable.length - 1] || '')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [branchId, setBranchId] = useState('all')
  const [form, setForm] = useState(null)
  const [notice, setNotice] = useState(null)

  const mayEnter = can('financial.enter')
  const mayView = can('financial.view')

  const rows = useMemo(() => (budgets || []).filter((b) => (!period || b.period === period) && (branchId === 'all' || b.branchId === branchId)), [budgets, period, branchId])

  const actualFor = useMemo(() => {
    const map = new Map()
    for (const e of entries || []) {
      if (!period || e.period !== period) continue
      if (!['posted', 'approved'].includes(e.status)) continue
      const key = `${e.branchId || 'company'}:${e.categoryId}`
      map.set(key, round2((map.get(key) || 0) + (Number(e.grossAmount) || 0)))
    }
    return map
  }, [entries, period])

  const lines = useMemo(
    () =>
      rows
        .map((b) => {
          const actual = actualFor.get(`${b.branchId || 'company'}:${b.categoryId}`) || 0
          const budget = Number(b.amount) || 0
          return { ...b, actual, variance: round2(budget - actual), usedPct: budget > 0 ? (actual / budget) * 100 : null }
        })
        .sort((a, b) => (b.usedPct || 0) - (a.usedPct || 0)),
    [rows, actualFor],
  )

  const totals = useMemo(() => {
    const budget = round2(lines.reduce((a, l) => a + (Number(l.amount) || 0), 0))
    const actual = round2(lines.reduce((a, l) => a + l.actual, 0))
    return { budget, actual, variance: round2(budget - actual), usedPct: budget > 0 ? (actual / budget) * 100 : null }
  }, [lines])

  const submit = async () => {
    if (!form) return
    const result = await saveBudget({
      ...form,
      amount: Number(form.amount),
      period: form.period || period,
      status: 'approved',
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setForm(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  if (!mayView) return <NoAccess title={c('cost.bud.title')} hint={c('cost.common.readOnly')} />

  const overBudget = lines.filter((l) => l.usedPct != null && l.usedPct > 100).length

  return (
    <div className="rise">
      <PageIntro title={c('cost.bud.title')} subtitle={c('cost.bud.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!lines.length || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport('budget', {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    planned: totals.budget,
                    actual: totals.actual,
                    difference: totals.variance,
                    state: 'complete',
                    rows: lines.map((l) => ({
                      branch: l.branchId ? ((branches.find((b) => b.id === l.branchId) || {})[lang === 'ar' ? 'nameAr' : 'nameEn'] || l.branchId) : (lang === 'ar' ? 'الشركة' : 'Company'),
                      category: l.categoryId,
                      budget: l.amount,
                      actual: l.actual,
                      variance: l.variance,
                      usedPct: l.usedPct,
                    })),
                  }, lang)
              } finally {
                setPdfBusy(false)
              }
            }}
          >
            <FileDown size={14} /> {lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
          </button>

          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="!py-1.5 !text-[12px]">
            <option value="all">{c('cost.common.allBranches')}</option>
            {(branches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {pick(b, 'name')}
              </option>
            ))}
          </Select>
          {mayEnter ? (
            <button
              className="btn btn-primary"
              onClick={() => setForm({ id: '', period, branchId: branchId === 'all' ? '' : branchId, categoryId: 'rent-branch', amount: '' })}
            >
              <Plus size={14} /> {c('cost.bud.new')}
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
        <Kpi label={c('cost.bud.budget')} value={fmt.moneyCompact(totals.budget)} />
        <Kpi label={c('cost.bud.actual')} value={fmt.moneyCompact(totals.actual)} />
        <Kpi label={c('cost.bud.variance')} value={fmt.moneyCompact(totals.variance)} tone={totals.variance < 0 ? 'neg' : 'pos'} />
        <Kpi
          label={c('cost.bud.used')}
          value={totals.usedPct == null ? c('cost.pnl.notAvailable') : fmt.pct(totals.usedPct)}
          tone={totals.usedPct != null && totals.usedPct > 100 ? 'warn' : 'neutral'}
          hint={overBudget ? c('cost.bud.over', { n: fmt.num(overBudget) }) : undefined}
        />
      </Grid>

      <Panel className="mt-3" title={c('cost.bud.lines')} hint={period ? fmt.monthLabel(period) : ''} bodyClass="!p-0"
        action={
          <button className="btn" disabled={!lines.length} onClick={() => exportCsv(`budget-${period}.csv`, ['branch', 'category', 'budget', 'actual', 'variance', 'usedPct'], lines.map((l) => [(branches || []).filter((b) => b.id === l.branchId).map((b) => pick(b, 'name'))[0] || 'company', l.categoryId, l.amount, l.actual, l.variance, l.usedPct == null ? '' : round2(l.usedPct)]))}>
            {c('cost.common.export')}
          </button>
        }
      >
        {!lines.length ? (
          <Empty title={c('cost.bud.empty')} hint={c('cost.bud.emptyHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.common.branch')}</th>
                  <th>{c('cost.common.category')}</th>
                  <th className="text-end">{c('cost.bud.budget')}</th>
                  <th className="text-end">{c('cost.bud.actual')}</th>
                  <th className="text-end">{c('cost.bud.variance')}</th>
                  <th className="text-end">{c('cost.bud.used')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const cat = categoryById(l.categoryId)
                  const b = (branches || []).find((x) => x.id === l.branchId)
                  return (
                    <tr key={l.id}>
                      <td className="text-[var(--ink)]">{b ? pick(b, 'name') : c('cost.common.company')}</td>
                      <td className="text-[var(--muted)]">{cat ? pick(cat, 'name') : l.categoryId}</td>
                      <td className="text-end num">
                        <Money value={l.amount} />
                      </td>
                      <td className="text-end num">
                        <Money value={l.actual} />
                      </td>
                      <td className="text-end num">
                        <Money value={l.variance} tone={l.variance < 0 ? 'neg' : 'pos'} />
                      </td>
                      <td className="text-end num">
                        {l.usedPct == null ? (
                          <span className="text-[var(--muted)]">—</span>
                        ) : l.usedPct > 100 ? (
                          <Badge tone="neg">{fmt.pct(l.usedPct)}</Badge>
                        ) : (
                          fmt.pct(l.usedPct)
                        )}
                      </td>
                      <td className="text-end">
                        {mayEnter ? (
                          <button className="btn btn-ghost" onClick={() => setForm({ ...l })}>
                            {c('cost.common.edit')}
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

      <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.bud.note')}</p>

      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={c('cost.bud.new')}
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
            <Field label={c('cost.common.period')}>
              <TextInput type="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
            </Field>
            <Field label={c('cost.common.branch')}>
              <Select value={form.branchId || ''} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                <option value="">{c('cost.common.company')}</option>
                {(branches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {pick(b, 'name')}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.common.category')}>
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} · {lang === 'ar' ? cat.nameAr : cat.nameEn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.bud.budget')}>
              <TextInput type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
