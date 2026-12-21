import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileDown } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { NoAccess, Notice } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { round2 } from '../../data/costModel'
import { exportCsv, Money, PeriodPicker, useCostCopy } from '../../components/cost/Parts'
import { exportReport } from '../../data/reportDoc'

export default function CompanyProfit() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches, month, metrics } = useData()
  const { can } = useGovernance()
  const { companyFor, periodsAvailable, entries, runs } = useCost()
  const navigate = useNavigate()
  const [period, setPeriod] = useState(month)
  const [pdfBusy, setPdfBusy] = useState(false)

  const company = useMemo(() => (period ? companyFor(period) : null), [period, companyFor])

  /**
   * The reconciliation's control total: every branch's reported revenue and
   * direct cost added up independently of the branch statements. If the two
   * agree, the statements are complete; if they differ, a branch was left out
   * and the difference is shown rather than smoothed away.
   */
  const control = useMemo(() => {
    if (!period) return null
    const rows = (metrics || []).filter((m) => m.month === period)
    const sum = (key) =>
      round2(
        rows.reduce((a, r) => {
          const v = r[key]
          return a + (v == null || v === '' || !Number.isFinite(Number(v)) ? 0 : Number(v))
        }, 0),
      )
    const revenue = sum('revenue')
    const direct = sum('directCost')
    return { revenue, direct, gross: round2(revenue - direct), branches: rows.length }
  }, [metrics, period])

  const rows = useMemo(() => {
    if (!company) return []
    const shareOf = new Map((company.shares || []).map((s) => [s.branchId, s]))
    return [...company.branches]
      .map((b) => ({ ...b, share: shareOf.get(b.branchId) || {} }))
      .sort((a, b) => (b.netProfit == null ? -Infinity : Number(b.netProfit)) - (a.netProfit == null ? -Infinity : Number(a.netProfit)))
  }, [company])

  const periodEntries = useMemo(() => (period ? entries.filter((e) => e.period === period) : []), [entries, period])
  const appliedRuns = useMemo(() => (period ? runs.filter((r) => r.period === period) : []), [runs, period])

  if (!can('financial.view')) return <NoAccess title={c('cost.company.title')} hint={c('cost.common.readOnly')} />

  const grossGap = company && control ? round2(Number(company.grossProfit || 0) - control.gross) : null
  const noRevenue = rows.filter((r) => r.grossRevenue == null).length
  const noCosts = rows.filter((r) => r.grossRevenue != null && r.variableExpenses == null).length
  const incomplete = company ? !company.allocationComplete : true

  const exportRows = () =>
    exportCsv(
      `company-profit-${period}.csv`,
      ['branch', 'revenue', 'cogs', 'grossProfit', 'grossMarginPct', 'contributionProfit', 'fixedDirect', 'allocatedCentral', 'operatingProfit', 'profitBeforeTax', 'netProfit', 'profitSharePct', 'revenueSharePct'],
      rows.map((r) => [
        pick(r, 'branchName'),
        r.netRevenue,
        r.cogs,
        r.grossProfit,
        r.grossMarginPct == null ? '' : round2(r.grossMarginPct),
        r.contributionProfit,
        r.fixedDirect,
        r.allocatedCentral,
        r.operatingProfit,
        r.profitBeforeTax,
        r.netProfit,
        r.share.profitSharePct == null ? '' : round2(r.share.profitSharePct),
        r.share.revenueSharePct == null ? '' : round2(r.share.revenueSharePct),
      ]),
    )

  return (
    <div className="rise">
      <PageIntro title={c('cost.company.title')} subtitle={c('cost.company.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!company || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport(
                  'company',
                  {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    view: company,
                    branches: (company.branches || []).map((b) => ({ ...b })),
                    state: company.allocationComplete ? 'complete' : 'incomplete',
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
        </div>
      </PageIntro>

      {!company || !rows.length ? (
        <Empty title={c('cost.common.noData')} />
      ) : (
        <>
          <Grid cols={5}>
            <Kpi label={c('cost.pnl.netRevenue')} value={company.netRevenue != null ? fmt.moneyCompact(company.netRevenue) : '—'} />
            <Kpi label={c('cost.pnl.stage.gross')} value={company.grossProfit != null ? fmt.moneyCompact(company.grossProfit) : '—'} />
            <Kpi label={c('cost.pnl.stage.operating')} value={company.operatingProfit != null ? fmt.moneyCompact(company.operatingProfit) : '—'} />
            <Kpi
              label={c('cost.pnl.stage.net')}
              value={company.netProfit != null ? fmt.moneyCompact(company.netProfit) : '—'}
              tone={company.netProfit != null && company.netProfit < 0 ? 'neg' : 'pos'}
              hint={company.netMarginPct != null ? fmt.pct(company.netMarginPct) : undefined}
            />
            <Kpi
              label={c('cost.company.branchSplit')}
              value={`${fmt.num(company.profitable)} / ${fmt.num(company.lossMaking)}`}
              hint={c('cost.company.branchSplitHint')}
            />
          </Grid>

          {incomplete ? (
            <Notice tone="warn" className="mt-3">
              {c('cost.pnl.centralIncomplete')}
            </Notice>
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
            <Panel title={c('cost.company.reconciliation')} hint={c('cost.common.total')}>
              <div className="space-y-2 text-[12px]">
                <Line label={c('cost.company.branchResults')} value={company.branchNetProfit} />
                <Line label={c('cost.company.centralIncome')} value={company.centralIncome} />
                <Line label={c('cost.company.unallocated')} value={-Math.abs(Number(company.unallocatedCentral || 0))} />
                <Line label={c('cost.company.adjustments')} value={company.adjustments} />
                <Line label={c('cost.company.tax')} value={-Math.abs(Number(company.taxProvision || 0))} />
                <div className="border-t border-[var(--line)] pt-2">
                  <Line label={c('cost.pnl.stage.net')} value={company.netProfit} strong />
                </div>
              </div>
              <p className="text-[10.5px] text-[var(--muted)] mt-3 leading-snug">{c('cost.company.reconciliationNote')}</p>
            </Panel>

            <Panel title={c('cost.company.completeness')} hint={`${fmt.num(rows.length)} ${c('cost.common.of')} ${fmt.num(control ? control.branches : rows.length)}`}>
              <div className="space-y-2 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-soft)]">{c('cost.company.controlRevenue')}</span>
                  <Money value={control ? control.revenue : null} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-soft)]">{c('cost.company.controlGross')}</span>
                  <Money value={control ? control.gross : null} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-soft)]">{c('cost.company.gap')}</span>
                  {grossGap == null ? (
                    <span className="text-[var(--muted)]">—</span>
                  ) : Math.abs(grossGap) < 0.01 ? (
                    <Badge tone="pos">{c('cost.company.gapNone')}</Badge>
                  ) : (
                    <Money value={grossGap} tone="neg" />
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-soft)]">{c('cost.company.noRevenue')}</span>
                  <span className="num">{fmt.num(noRevenue)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-soft)]">{c('cost.company.noCosts')}</span>
                  <span className="num">{fmt.num(noCosts)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-soft)]">{c('cost.company.allocations')}</span>
                  <span className="num">{fmt.num(appliedRuns.length)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ink-soft)]">{c('cost.company.entries')}</span>
                  <span className="num">{fmt.num(periodEntries.length)}</span>
                </div>
              </div>
            </Panel>

            <Panel title={c('cost.company.top')} hint={period ? fmt.monthLabel(period) : ''}>
              <div className="space-y-2">
                {rows.slice(0, 5).map((r, i) => (
                  <button
                    key={r.branchId}
                    className="flex w-full items-center justify-between gap-2 text-[12px] text-start"
                    onClick={() => navigate(`/cost/branch?branch=${r.branchId}`)}
                  >
                    <span className="truncate text-[var(--ink-soft)]">
                      {i + 1}. {pick(r, 'branchName')}
                    </span>
                    <Money value={r.netProfit} />
                  </button>
                ))}
              </div>
              <button className="btn mt-3 w-full" onClick={exportRows}>
                {c('cost.common.export')}
              </button>
            </Panel>
          </div>

          <Panel className="mt-3" title={c('cost.company.byBranch')} hint={c('cost.common.showing', { shown: fmt.num(rows.length), total: fmt.num(rows.length) })} bodyClass="!p-0">
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{c('cost.pnl.rank')}</th>
                    <th>{c('cost.common.branch')}</th>
                    <th className="text-end">{c('cost.pnl.netRevenue')}</th>
                    <th className="text-end">{c('cost.pnl.margin')}</th>
                    <th className="text-end">{c('cost.pnl.stage.central')}</th>
                    <th className="text-end">{c('cost.pnl.stage.net')}</th>
                    <th className="text-end">{c('cost.pnl.share')}</th>
                    <th className="text-end">{c('cost.pnl.revenueShare')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.branchId} data-clickable="true" onClick={() => navigate(`/cost/branch?branch=${r.branchId}`)}>
                      <td className="num text-[var(--muted)]">{r.share.rank || '—'}</td>
                      <td className="font-medium text-[var(--ink)]">
                        {r.code ? <span className="text-[10.5px] text-[var(--muted)] me-2">{r.code}</span> : null}
                        {pick(r, 'branchName')}
                      </td>
                      <td className="text-end num">
                        <Money value={r.netRevenue} />
                      </td>
                      <td className="text-end num">{r.grossMarginPct == null ? <span className="text-[var(--muted)]">—</span> : fmt.pct(r.grossMarginPct)}</td>
                      <td className="text-end num">
                        <Money value={r.allocatedCentral} />
                      </td>
                      <td className="text-end num font-medium">
                        <Money value={r.netProfit} />
                      </td>
                      <td className="text-end num">
                        {r.share.profitSharePct == null ? <span className="text-[var(--muted)]">—</span> : fmt.pct(r.share.profitSharePct)}
                      </td>
                      <td className="text-end num">
                        {r.share.revenueSharePct == null ? <span className="text-[var(--muted)]">—</span> : fmt.pct(r.share.revenueSharePct)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.company.shareNote')}</p>
        </>
      )}
    </div>
  )
}

function Line({ label, value, strong }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={strong ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-soft)]'}>{label}</span>
      <span className={strong ? 'font-semibold' : ''}>
        <Money value={value} />
      </span>
    </div>
  )
}
