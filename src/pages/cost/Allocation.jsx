import React, { useMemo, useState } from 'react'
import { Play, Plus } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { FileDown } from 'lucide-react'
import { exportReport } from '../../data/reportDoc'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { DRIVERS, EXPENSE_CATEGORIES, categoryById, round2 } from '../../data/costModel'
import { Money, PeriodPicker, refuseText, useCostCopy } from '../../components/cost/Parts'

const emptyRule = () => ({
  id: '',
  nameEn: '',
  nameAr: '',
  driver: 'headcount',
  categoryIds: [],
  effectiveFrom: '',
  effectiveTo: '',
  status: 'active',
  reason: '',
})

export default function Allocation() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches, month } = useData()
  const { can } = useGovernance()
  const { rules, runs, entries, saveRule, runAllocation, busy, periodsAvailable } = useCost()

  const [period, setPeriod] = useState(month)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [ruleForm, setRuleForm] = useState(null)
  const [runFor, setRunFor] = useState(null)
  const [reason, setReason] = useState('')
  const [notice, setNotice] = useState(null)
  const [openRun, setOpenRun] = useState(null)

  const mayRun = can('financial.approve')
  const mayView = can('financial.view')

  const periodRuns = useMemo(() => (period ? runs.filter((r) => r.period === period) : []), [runs, period])

  const totals = useMemo(() => {
    const pool = round2(periodRuns.reduce((a, r) => a + (Number(r.poolAmount) || 0), 0))
    const allocated = round2(periodRuns.reduce((a, r) => a + (Number(r.allocated) || 0), 0))
    const unallocated = round2(periodRuns.reduce((a, r) => a + (Number(r.unallocated) || 0), 0))
    return { pool, allocated, unallocated }
  }, [periodRuns])

  const centralPool = useMemo(() => {
    if (!period) return 0
    return round2(
      entries
        .filter((e) => e.period === period && e.allocatable && ['posted', 'approved'].includes(e.status))
        .reduce((a, e) => a + (Number(e.grossAmount) || 0), 0),
    )
  }, [entries, period])

  const submitRule = async () => {
    if (!ruleForm) return
    if (!String(ruleForm.nameEn || '').trim() && !String(ruleForm.nameAr || '').trim()) {
      return setNotice({ tone: 'neg', text: c('cost.alloc.needName') })
    }
    if (!ruleForm.categoryIds.length) return setNotice({ tone: 'neg', text: c('cost.alloc.needCategories') })
    const result = await saveRule(ruleForm)
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setRuleForm(null)
    setNotice({ tone: 'pos', text: c('cost.common.saved') })
  }

  const doRun = async () => {
    if (!runFor) return
    const result = await runAllocation({ period, rule: runFor, reason })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setRunFor(null)
    setReason('')
    setNotice({
      tone: 'pos',
      text: c('cost.alloc.ran', {
        pool: fmt.moneyNumber(result.pool || 0),
        allocated: fmt.moneyNumber(result.allocated || 0),
        unallocated: fmt.moneyNumber(result.unallocated || 0),
      }),
    })
  }

  if (!mayView) return <NoAccess title={c('cost.alloc.title')} hint={c('cost.common.readOnly')} />

  const activeRun = openRun || periodRuns[0] || null
  const branchName = (id) => {
    const b = (branches || []).find((x) => x.id === id)
    return b ? pick(b, 'name') : id
  }

  return (
    <div className="rise">
      <PageIntro title={c('cost.alloc.title')} subtitle={c('cost.alloc.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!periodRuns.length || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport('allocation', {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    state: totals.unallocated > 0.009 ? 'incomplete' : 'complete',
                    runs: periodRuns.map((r) => ({
                      rule: lang === 'ar' ? r.ruleNameAr || r.ruleNameEn : r.ruleNameEn || r.ruleNameAr,
                      driver: r.driver,
                      pool: r.poolAmount,
                      allocated: r.allocated,
                      unallocated: r.unallocated,
                      status: r.status,
                    })),
                  }, lang)
              } finally {
                setPdfBusy(false)
              }
            }}
          >
            <FileDown size={14} /> {lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
          </button>

          {mayRun ? (
            <button className="btn btn-primary" onClick={() => setRuleForm(emptyRule())}>
              <Plus size={14} /> {c('cost.alloc.newRule')}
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
        <Kpi label={c('cost.alloc.pool')} value={fmt.moneyCompact(centralPool)} hint={c('cost.alloc.poolHint')} />
        <Kpi label={c('cost.alloc.allocated')} value={fmt.moneyCompact(totals.allocated)} />
        <Kpi
          label={c('cost.alloc.unallocated')}
          value={fmt.moneyCompact(round2(Math.max(0, centralPool - totals.allocated)))}
          tone={centralPool - totals.allocated > 0.5 ? 'warn' : 'pos'}
        />
        <Kpi label={c('cost.alloc.runs')} value={fmt.num(periodRuns.length)} />
      </Grid>

      {centralPool - totals.allocated > 0.5 ? (
        <Notice tone="warn" className="mt-3">
          {c('cost.alloc.unallocatedNote', { amount: fmt.moneyNumber(round2(centralPool - totals.allocated)) })}
        </Notice>
      ) : null}

      <Panel className="mt-3" title={c('cost.alloc.rules')} hint={c('cost.alloc.rulesHint')} bodyClass="!p-0">
        {!rules.length ? (
          <Empty title={c('cost.alloc.noRules')} hint={c('cost.alloc.noRulesHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.alloc.ruleName')}</th>
                  <th>{c('cost.alloc.driver')}</th>
                  <th>{c('cost.common.category')}</th>
                  <th className="text-end">{c('cost.alloc.version')}</th>
                  <th>{c('cost.alloc.from')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium text-[var(--ink)]">{pick(r, 'name')}</td>
                    <td className="text-[var(--muted)]">{c(`cost.alloc.driver.${r.driver}`)}</td>
                    <td className="text-[var(--muted)]">
                      {(r.categoryIds || []).length
                        ? (r.categoryIds || [])
                            .map((id) => {
                              const cat = categoryById(id)
                              return cat ? pick(cat, 'name') : id
                            })
                            .join(' · ')
                        : '—'}
                    </td>
                    <td className="text-end num">{r.version || 1}</td>
                    <td className="text-[var(--muted)]">{r.effectiveFrom || '—'}</td>
                    <td className="text-end">
                      {mayRun ? (
                        <button
                          className="btn btn-ghost"
                          disabled={busy}
                          onClick={() => {
                            setRunFor(r)
                            setReason('')
                          }}
                        >
                          <Play size={12} /> {c('cost.alloc.run')}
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

      {periodRuns.length ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
          <Panel
            className="lg:col-span-1"
            title={c('cost.alloc.results')}
            hint={period ? fmt.monthLabel(period) : ''}
          >
            <div className="space-y-2">
              {periodRuns.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setOpenRun(r)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-[12px] ${
                    activeRun && activeRun.id === r.id ? 'border-[var(--line-strong)] bg-[var(--bg)]' : 'border-transparent'
                  }`}
                >
                  <span className="truncate text-start text-[var(--ink-soft)]">
                    {r.ruleNameEn || r.ruleId} · {r.driver}
                  </span>
                  <span className="num">{fmt.moneyNumber(r.poolAmount)}</span>
                </button>
              ))}
            </div>
          </Panel>

          <Panel className="lg:col-span-2" title={c('cost.alloc.byBranch')} bodyClass="!p-0">
            {!activeRun ? (
              <Empty title={c('cost.common.noData')} />
            ) : (
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{c('cost.common.branch')}</th>
                      <th className="text-end">{c('cost.alloc.driverValue')}</th>
                      <th className="text-end">{c('cost.alloc.share')}</th>
                      <th className="text-end">{c('cost.alloc.charged')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(activeRun.results || {}).map(([branchId, amount]) => {
                      const driverValue = (activeRun.drivers || {})[branchId]
                      const share = activeRun.poolAmount ? (Number(amount) / Number(activeRun.poolAmount)) * 100 : null
                      return (
                        <tr key={branchId}>
                          <td className="text-[var(--ink)]">{branchName(branchId)}</td>
                          <td className="text-end num">{driverValue == null ? '—' : fmt.num(driverValue)}</td>
                          <td className="text-end num">{share == null ? '—' : fmt.pct(share)}</td>
                          <td className="text-end num font-medium">
                            <Money value={amount} />
                          </td>
                        </tr>
                      )
                    })}
                    <tr className="bg-[var(--bg)]">
                      <td className="font-semibold text-[var(--ink)]">{c('cost.common.total')}</td>
                      <td />
                      <td />
                      <td className="text-end font-semibold">
                        <Money value={activeRun.allocated} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {activeRun && (activeRun.unknownBranches || []).length ? (
        <Notice tone="warn" className="mt-3">
          {c('cost.alloc.unknown', { n: fmt.num((activeRun.unknownBranches || []).length) })}
        </Notice>
      ) : null}

      <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.alloc.note')}</p>

      <Modal
        open={Boolean(ruleForm)}
        onClose={() => setRuleForm(null)}
        width="lg"
        title={c('cost.alloc.newRule')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setRuleForm(null)}>
              {c('cost.common.cancel')}
            </button>
            <button className="btn btn-primary" onClick={submitRule} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.common.save')}
            </button>
          </div>
        }
      >
        {ruleForm ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={c('cost.cc.nameEn')}>
              <TextInput value={ruleForm.nameEn} onChange={(e) => setRuleForm({ ...ruleForm, nameEn: e.target.value })} />
            </Field>
            <Field label={c('cost.cc.nameAr')}>
              <TextInput dir="rtl" value={ruleForm.nameAr} onChange={(e) => setRuleForm({ ...ruleForm, nameAr: e.target.value })} />
            </Field>
            <Field label={c('cost.alloc.driver')} hint={c('cost.alloc.driverHint')}>
              <Select value={ruleForm.driver} onChange={(e) => setRuleForm({ ...ruleForm, driver: e.target.value })}>
                {DRIVERS.filter((d) => !['direct', 'time', 'usage', 'transactions'].includes(d.id)).map((d) => (
                  <option key={d.id} value={d.id}>
                    {lang === 'ar' ? d.nameAr : d.nameEn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={c('cost.alloc.from')}>
              <TextInput
                type="month"
                value={ruleForm.effectiveFrom || ''}
                onChange={(e) => setRuleForm({ ...ruleForm, effectiveFrom: e.target.value })}
              />
            </Field>
            <Field label={c('cost.common.category')} hint={c('cost.alloc.categoriesHint')} className="sm:col-span-2">
              <div className="max-h-56 overflow-auto rounded-md border border-[var(--line)] p-2 space-y-1">
                {EXPENSE_CATEGORIES.filter((cat) => cat.place === 'central').map((cat) => {
                  const checked = (ruleForm.categoryIds || []).includes(cat.id)
                  return (
                    <label key={cat.id} className="flex items-center gap-2 text-[11.5px] text-[var(--ink)]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setRuleForm({
                            ...ruleForm,
                            categoryIds: e.target.checked
                              ? [...(ruleForm.categoryIds || []), cat.id]
                              : (ruleForm.categoryIds || []).filter((x) => x !== cat.id),
                          })
                        }
                      />
                      <span className="num text-[var(--muted)]">{cat.code}</span>
                      {pick(cat, 'name')}
                    </label>
                  )
                })}
              </div>
            </Field>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(runFor)}
        onClose={() => setRunFor(null)}
        title={c('cost.alloc.run')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setRunFor(null)}>
              {c('cost.common.cancel')}
            </button>
            <button className="btn btn-primary" onClick={doRun} disabled={busy}>
              {busy ? c('cost.common.saving') : c('cost.alloc.run')}
            </button>
          </div>
        }
      >
        {runFor ? (
          <div className="space-y-3">
            <p className="text-[12px] text-[var(--ink-soft)]">
              {pick(runFor, 'name')} · {c(`cost.alloc.driver.${runFor.driver}`)} · {period ? fmt.monthLabel(period) : ''}
            </p>
            <p className="text-[11.5px] text-[var(--muted)]">{c('cost.alloc.poolShown', { amount: fmt.moneyNumber(centralPool) })}</p>
            <Field label={c('cost.alloc.reason')} hint={c('cost.alloc.reasonHint')}>
              <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <Badge tone="info">{c('cost.alloc.versionNote', { v: runFor.version || 1 })}</Badge>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
