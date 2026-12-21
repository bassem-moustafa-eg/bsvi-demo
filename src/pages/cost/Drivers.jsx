import React, { useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { NoAccess, Notice, Select } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { FileDown } from 'lucide-react'
import { exportReport } from '../../data/reportDoc'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { profitabilityDrivers, profitBridge, round2, shiftPeriod } from '../../data/costModel'
import { Money, PeriodPicker, useCostCopy } from '../../components/cost/Parts'

export default function Drivers() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches } = useData()
  const { can, visibleBranchIds } = useGovernance()
  const { pnlFor, companyFor, periodsAvailable } = useCost()

  const [period, setPeriod] = useState(periodsAvailable[periodsAvailable.length - 1] || '')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [branchId, setBranchId] = useState('all')

  const previous = useMemo(() => (period ? shiftPeriod(period, -1) : null), [period])

  const scopeBranches = useMemo(
    () => (branches || []).filter((b) => !visibleBranchIds || visibleBranchIds.includes(b.id)),
    [branches, visibleBranchIds],
  )

  const current = useMemo(() => {
    if (!period) return null
    if (branchId === 'all') {
      const view = companyFor(period)
      return view ? { ...view, fixedTotal: round2((view.fixedDirect || 0) + (view.allocatedCentral || 0) + (view.financeCosts || 0)) } : null
    }
    const pnl = pnlFor(branchId, period)
    const b = scopeBranches.find((x) => x.id === branchId)
    return { ...pnl, branchNameEn: b && b.nameEn, branchNameAr: b && b.nameAr, fixedTotal: round2((pnl.fixedDirect || 0) + (pnl.allocatedCentral || 0) + (pnl.financeCosts || 0)) }
  }, [period, branchId, companyFor, pnlFor, scopeBranches])

  const prior = useMemo(() => {
    if (!previous) return null
    if (branchId === 'all') {
      const view = companyFor(previous)
      return view ? { ...view, fixedTotal: round2((view.fixedDirect || 0) + (view.allocatedCentral || 0) + (view.financeCosts || 0)) } : null
    }
    const pnl = pnlFor(branchId, previous)
    return { ...pnl, fixedTotal: round2((pnl.fixedDirect || 0) + (pnl.allocatedCentral || 0) + (pnl.financeCosts || 0)) }
  }, [previous, branchId, companyFor, pnlFor])

  const bridge = useMemo(() => {
    if (!current || !prior) return null
    return profitBridge(
      { netRevenue: prior.netRevenue, contributionProfit: prior.contributionProfit, fixedTotal: prior.fixedTotal },
      { netRevenue: current.netRevenue, contributionProfit: current.contributionProfit, fixedTotal: current.fixedTotal },
    )
  }, [current, prior])

  const findings = useMemo(() => {
    if (!current || !prior) return []
    return profitabilityDrivers(
      {
        netRevenue: current.netRevenue,
        cogs: current.cogs,
        grossMarginPct: current.grossMarginPct,
        variableExpenses: current.variableExpenses,
        fixedDirect: current.fixedDirect,
        allocatedCentral: current.allocatedCentral,
        financeCosts: current.financeCosts,
      },
      {
        netRevenue: prior.netRevenue,
        cogs: prior.cogs,
        grossMarginPct: prior.grossMarginPct,
        variableExpenses: prior.variableExpenses,
        fixedDirect: prior.fixedDirect,
        allocatedCentral: prior.allocatedCentral,
        financeCosts: prior.financeCosts,
      },
    )
  }, [current, prior])

  if (!can('financial.view')) return <NoAccess title={c('cost.drv.title')} hint={c('cost.common.readOnly')} />

  const netChange = current && prior && current.netProfit != null && prior.netProfit != null ? round2(current.netProfit - prior.netProfit) : null
  const maxAbs = Math.max(1, ...(bridge && bridge.ok ? bridge.effects.map((e) => Math.abs(e.amount)) : [1]))

  return (
    <div className="rise">
      <PageIntro title={c('cost.drv.title')} subtitle={c('cost.drv.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="!py-1.5 !text-[12px]">
            <option value="all">{c('cost.common.company')}</option>
            {scopeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {pick(b, 'name')}
              </option>
            ))}
          </Select>
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!bridge || !bridge.ok || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport('drivers', {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    previousProfit: bridge && bridge.ok ? bridge.from : null,
                    currentProfit: bridge && bridge.ok ? bridge.to : null,
                    change: bridge && bridge.ok ? bridge.change : null,
                    closes: !!(bridge && bridge.ok && bridge.closes),
                    state: bridge && bridge.ok ? 'complete' : 'none',
                    effects: bridge && bridge.ok
                      ? bridge.effects.map((e) => ({
                          label:
                            e.id === 'volume'
                              ? (lang === 'ar' ? 'الإيراد والحجم' : 'Revenue and volume')
                              : e.id === 'margin'
                                ? (lang === 'ar' ? 'هامش المساهمة' : 'Contribution margin')
                                : (lang === 'ar' ? 'التكلفة الثابتة والمركزية' : 'Fixed and central cost'),
                          amount: e.amount,
                        }))
                      : [],
                  }, lang)
              } finally {
                setPdfBusy(false)
              }
            }}
          >
            <FileDown size={14} /> {lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
          </button>

        </div>
      </PageIntro>

      {!current || !prior ? (
        <Empty title={c('cost.common.noData')} hint={c('cost.drv.needTwo')} />
      ) : (
        <>
          <Grid cols={4}>
            <Kpi label={c('cost.drv.previous')} value={prior.netProfit != null ? fmt.moneyCompact(prior.netProfit) : '—'} hint={previous ? fmt.monthLabel(previous) : ''} />
            <Kpi label={c('cost.drv.current')} value={current.netProfit != null ? fmt.moneyCompact(current.netProfit) : '—'} hint={period ? fmt.monthLabel(period) : ''} />
            <Kpi
              label={c('cost.drv.change')}
              value={netChange == null ? '—' : fmt.moneyCompact(netChange)}
              tone={netChange != null && netChange < 0 ? 'neg' : 'pos'}
            />
            <Kpi
              label={c('cost.drv.closes')}
              value={bridge && bridge.ok && bridge.closes ? c('cost.drv.yes') : c('cost.drv.no')}
              tone={bridge && bridge.ok && bridge.closes ? 'pos' : 'warn'}
            />
          </Grid>

          <Panel className="mt-3" title={c('cost.drv.bridge')} hint={c('cost.drv.bridgeHint')}>
            {!bridge || !bridge.ok ? (
              <Notice tone="warn">{c('cost.drv.incomplete')}</Notice>
            ) : (
              <div className="space-y-2">
                {[
                  { id: 'volume', amount: bridge.effects.find((e) => e.id === 'volume').amount },
                  { id: 'margin', amount: bridge.effects.find((e) => e.id === 'margin').amount },
                  { id: 'fixed', amount: bridge.effects.find((e) => e.id === 'fixed').amount },
                ].map((e) => (
                  <div key={e.id} className="flex items-center gap-3">
                    <span className="w-[190px] shrink-0 text-[11.5px] text-[var(--ink-soft)]">{c(`cost.drv.effect.${e.id}`)}</span>
                    <div className="flex-1">
                      <div className="h-2.5 w-full rounded bg-[var(--bg)]">
                        <div
                          className="h-2.5 rounded"
                          style={{
                            width: `${Math.min(100, (Math.abs(e.amount) / maxAbs) * 100)}%`,
                            background: e.amount < 0 ? 'var(--neg, #b91c1c)' : 'var(--teal, #0f766e)',
                          }}
                        />
                      </div>
                    </div>
                    <span className="w-[110px] text-end">
                      <Money value={e.amount} tone={e.amount < 0 ? 'neg' : 'pos'} />
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-2 text-[12px]">
                  <span className="font-medium text-[var(--ink)]">{c('cost.drv.total')}</span>
                  <span className="flex items-center gap-2 font-semibold">
                    <Money value={bridge.total} />
                    <ArrowRight size={13} className="text-[var(--muted)]" />
                    <Money value={netChange} />
                  </span>
                </div>
                <p className="text-[10.5px] text-[var(--muted)]">{c('cost.drv.formula')}</p>
              </div>
            )}
          </Panel>

          <Panel className="mt-3" title={c('cost.drv.findings')} hint={c('cost.drv.findingsHint')} bodyClass="!p-0">
            {!findings.length ? (
              <Empty title={c('cost.drv.noFindings')} />
            ) : (
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{c('cost.drv.factor')}</th>
                      <th className="text-end">{c('cost.drv.previous')}</th>
                      <th className="text-end">{c('cost.drv.current')}</th>
                      <th className="text-end">{c('cost.drv.atStake')}</th>
                      <th>{c('cost.drv.weight')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {findings.map((f) => (
                      <tr key={f.id}>
                        <td className="text-[var(--ink)]">{c(`cost.drv.factor.${f.id}`)}</td>
                        <td className="text-end num">{f.previous == null ? '—' : fmt.moneyNumber(Math.round(f.previous))}</td>
                        <td className="text-end num">{f.current == null ? '—' : fmt.moneyNumber(Math.round(f.current))}</td>
                        <td className="text-end num">
                          <Money value={f.amount} tone={f.amount < 0 ? 'neg' : 'pos'} />
                        </td>
                        <td>
                          <Badge tone={f.severity === 'high' ? 'neg' : f.severity === 'med' ? 'warn' : 'neutral'}>
                            {c(`cost.drv.sev.${f.severity}`)}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.drv.note')}</p>
        </>
      )}
    </div>
  )
}
