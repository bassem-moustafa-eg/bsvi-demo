import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../../components/Ui'
import { NoAccess, Notice } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { breakEven, categoryById, expenseLayer, expenseTotals, round2, shiftPeriod } from '../../data/costModel'
import { exportCsv, Money, PeriodPicker, useCostCopy } from '../../components/cost/Parts'

export default function CostAnalysis() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches, month } = useData()
  const { can } = useGovernance()
  const { entries, companyFor, periodsAvailable, reported } = useCost()
  const navigate = useNavigate()
  const [period, setPeriod] = useState(month)
  const [tab, setTab] = useState('expenses')

  const rows = useMemo(() => (period ? entries.filter((e) => e.period === period) : []), [entries, period])
  const previous = useMemo(() => (period ? shiftPeriod(period, -1) : null), [period])
  const prevRows = useMemo(() => (previous ? entries.filter((e) => e.period === previous) : []), [entries, previous])

  const totals = useMemo(() => expenseTotals(rows), [rows])
  const prevTotals = useMemo(() => expenseTotals(prevRows), [prevRows])
  const company = useMemo(() => (period ? companyFor(period) : null), [period, companyFor])

  const topCategories = useMemo(() => {
    const map = new Map()
    for (const e of rows) {
      if (!['posted', 'approved'].includes(e.status)) continue
      const key = e.categoryId
      map.set(key, round2((map.get(key) || 0) + (Number(e.grossAmount) || 0)))
    }
    return [...map.entries()]
      .map(([id, amount]) => ({ id, amount, cat: categoryById(id) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
  }, [rows])

  const perBranch = useMemo(() => {
    if (!company) return []
    return company.branches.map((b) => {
      const branchRows = rows.filter((e) => e.branchId === b.branchId)
      const t = expenseTotals(branchRows)
      const be = breakEven({
        fixedCosts: b.fixedDirect,
        contributionProfit: b.contributionProfit,
        netRevenue: b.netRevenue,
        actualRevenue: b.netRevenue,
      })
      return { ...b, spend: t.total, lines: branchRows.length, breakEven: be }
    })
  }, [company, rows])

  const ranked = useMemo(() => {
    const byMargin = [...perBranch].filter((r) => r.grossMarginPct != null).sort((a, b) => b.grossMarginPct - a.grossMarginPct)
    const byRevenue = [...perBranch].filter((r) => r.netRevenue != null).sort((a, b) => b.netRevenue - a.netRevenue)
    const bySpend = [...perBranch].sort((a, b) => b.spend - a.spend)
    return { byMargin, byRevenue, bySpend }
  }, [perBranch])

  const ratio = useMemo(() => {
    if (!company || company.netRevenue == null || company.netRevenue === 0) return null
    return (totals.total / company.netRevenue) * 100
  }, [company, totals])

  if (!can('financial.view')) return <NoAccess title={c('cost.an.title')} hint={c('cost.common.readOnly')} />

  const branchName = (id) => {
    const b = (branches || []).find((x) => x.id === id)
    return b ? pick(b, 'name') : '—'
  }

  const exportRows = () =>
    exportCsv(
      `expense-analysis-${period}.csv`,
      ['category', 'layer', 'amount', 'entries'],
      [...new Map(rows.filter((e) => ['posted', 'approved'].includes(e.status)).map((e) => [e.categoryId, e])).keys()].map((id) => {
        const cat = categoryById(id)
        const list = rows.filter((e) => e.categoryId === id)
        return [cat ? (lang === 'ar' ? cat.nameAr : cat.nameEn) : id, expenseLayer({ categoryId: id }), expenseTotals(list).total, list.length]
      }),
    )

  return (
    <div className="rise">
      <PageIntro title={c('cost.an.title')} subtitle={c('cost.an.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'expenses', label: c('cost.an.tab.expenses') },
              { value: 'benchmark', label: c('cost.an.tab.benchmark') },
              { value: 'breakeven', label: c('cost.an.tab.breakEven') },
            ]}
          />
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
        </div>
      </PageIntro>

      {tab === 'expenses' ? (
        <>
          <Grid cols={4}>
            <Kpi label={c('cost.an.spend')} value={fmt.moneyCompact(totals.total)} hint={c('cost.exp.count', { n: fmt.num(totals.count), amount: '' })} />
            <Kpi
              label={c('cost.an.change')}
              value={prevTotals.total ? fmt.pct(((totals.total - prevTotals.total) / prevTotals.total) * 100) : '—'}
              tone={totals.total > prevTotals.total ? 'warn' : 'pos'}
              hint={previous ? fmt.monthLabel(previous) : undefined}
            />
            <Kpi label={c('cost.an.toRevenue')} value={ratio == null ? c('cost.pnl.notAvailable') : fmt.pct(ratio)} />
            <Kpi label={c('cost.an.lines')} value={fmt.num(rows.length)} />
          </Grid>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
            <Panel title={c('cost.exp.totalsByLayer')} bodyClass="!p-0">
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{c('cost.exp.layer')}</th>
                      <th className="text-end">{c('cost.common.amount')}</th>
                      <th className="text-end">{c('cost.an.shareOfSpend')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['variable', 'semi', 'fixed', 'central', 'corporate', 'finance', 'tax'].map((layer) => {
                      const value = totals[layer] || 0
                      if (!value) return null
                      return (
                        <tr key={layer}>
                          <td className="text-[var(--ink-soft)]">{c(`cost.exp.layer.${layer}`)}</td>
                          <td className="text-end num">
                            <Money value={value} />
                          </td>
                          <td className="text-end num">{totals.total ? fmt.pct((value / totals.total) * 100) : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel title={c('cost.an.top')} action={<button className="btn" onClick={exportRows} disabled={!rows.length}>{c('cost.common.export')}</button>} bodyClass="!p-0">
              {!topCategories.length ? (
                <Empty title={c('cost.exp.empty')} hint={c('cost.exp.emptyHint')} />
              ) : (
                <div className="tbl-scroll">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>{c('cost.common.category')}</th>
                        <th>{c('cost.exp.layer')}</th>
                        <th className="text-end">{c('cost.common.amount')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topCategories.map((t) => (
                        <tr key={t.id}>
                          <td className="text-[var(--ink)]">{t.cat ? pick(t.cat, 'name') : t.id}</td>
                          <td className="text-[var(--muted)]">{c(`cost.exp.layer.${expenseLayer({ categoryId: t.id })}`)}</td>
                          <td className="text-end num">
                            <Money value={t.amount} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>

          <Panel className="mt-3" title={c('cost.an.byBranch')} bodyClass="!p-0">
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{c('cost.common.branch')}</th>
                    <th className="text-end">{c('cost.an.spend')}</th>
                    <th className="text-end">{c('cost.pnl.netRevenue')}</th>
                    <th className="text-end">{c('cost.an.toRevenue')}</th>
                    <th className="text-end">{c('cost.an.lines')}</th>
                  </tr>
                </thead>
                <tbody>
                  {perBranch.map((r) => (
                    <tr key={r.branchId} data-clickable="true" onClick={() => navigate(`/cost/branch?branch=${r.branchId}`)}>
                      <td className="font-medium text-[var(--ink)]">{pick(r, 'branchName')}</td>
                      <td className="text-end num">
                        <Money value={r.spend} />
                      </td>
                      <td className="text-end num">
                        <Money value={r.netRevenue} />
                      </td>
                      <td className="text-end num">
                        {r.netRevenue && r.spend ? fmt.pct((r.spend / r.netRevenue) * 100) : <span className="text-[var(--muted)]">—</span>}
                      </td>
                      <td className="text-end num">{fmt.num(r.lines)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : null}

      {tab === 'benchmark' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Panel title={c('cost.an.byMargin')} bodyClass="!p-0">
            <RankTable rows={ranked.byMargin} valueOf={(r) => (r.grossMarginPct == null ? null : fmt.pct(r.grossMarginPct))} c={c} pick={pick} navigate={navigate} />
          </Panel>
          <Panel title={c('cost.an.byRevenue')} bodyClass="!p-0">
            <RankTable rows={ranked.byRevenue} valueOf={(r) => <Money value={r.netRevenue} />} c={c} pick={pick} navigate={navigate} />
          </Panel>
          <Panel title={c('cost.an.bySpend')} bodyClass="!p-0">
            <RankTable rows={ranked.bySpend} valueOf={(r) => <Money value={r.spend} />} c={c} pick={pick} navigate={navigate} />
          </Panel>
          <Panel title={c('cost.an.losses')}>
            {company && company.lossMaking ? (
              <div className="space-y-2">
                {perBranch
                  .filter((r) => r.netProfit != null && r.netProfit < 0)
                  .map((r) => (
                    <div key={r.branchId} className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="text-[var(--ink-soft)]">{pick(r, 'branchName')}</span>
                      <Money value={r.netProfit} />
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--muted)]">{c('cost.an.noLosses')}</p>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === 'breakeven' ? (
        <Panel title={c('cost.an.tab.breakEven')} hint={c('cost.an.breakEvenHint')} bodyClass="!p-0">
          {!perBranch.length ? (
            <Empty title={c('cost.common.noData')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{c('cost.common.branch')}</th>
                    <th className="text-end">{c('cost.pnl.contributionMargin')}</th>
                    <th className="text-end">{c('cost.an.required')}</th>
                    <th className="text-end">{c('cost.an.actual')}</th>
                    <th className="text-end">{c('cost.an.gap')}</th>
                    <th>{c('cost.common.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {perBranch.map((r) => {
                    const be = r.breakEven
                    return (
                      <tr key={r.branchId}>
                        <td className="text-[var(--ink)]">{pick(r, 'branchName')}</td>
                        <td className="text-end num">{be.ok ? fmt.pct(be.ratio * 100) : <span className="text-[var(--muted)]">{c('cost.pnl.notAvailable')}</span>}</td>
                        <td className="text-end num">{be.ok ? <Money value={be.requiredRevenue} /> : <span className="text-[var(--muted)]">—</span>}</td>
                        <td className="text-end num">{be.ok ? <Money value={be.actualRevenue} /> : <span className="text-[var(--muted)]">—</span>}</td>
                        <td className="text-end num">{be.ok ? <Money value={be.gap} tone={be.gap < 0 ? 'neg' : 'pos'} /> : <span className="text-[var(--muted)]">—</span>}</td>
                        <td>
                          {!be.ok ? (
                            <Badge tone="warn">{c(`cost.an.reason.${be.reason}`)}</Badge>
                          ) : be.gap >= 0 ? (
                            <Badge tone="pos">{c('cost.an.above')}</Badge>
                          ) : (
                            <Badge tone="neg">{c('cost.an.below')}</Badge>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {tab === 'breakeven' ? (
        <Notice tone="info" className="mt-3">
          {c('cost.an.breakEvenNote')}
        </Notice>
      ) : null}
    </div>
  )
}

function RankTable({ rows, valueOf, c, pick, navigate }) {
  if (!rows.length) return <Empty title={c('cost.common.noData')} />
  return (
    <div className="tbl-scroll">
      <table className="tbl">
        <thead>
          <tr>
            <th>{c('cost.pnl.rank')}</th>
            <th>{c('cost.common.branch')}</th>
            <th className="text-end">{c('cost.common.amount')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 10).map((r, i) => (
            <tr key={r.branchId} data-clickable="true" onClick={() => navigate(`/cost/branch?branch=${r.branchId}`)}>
              <td className="num text-[var(--muted)]">{i + 1}</td>
              <td className="text-[var(--ink)]">{pick(r, 'branchName')}</td>
              <td className="text-end num">{valueOf(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
