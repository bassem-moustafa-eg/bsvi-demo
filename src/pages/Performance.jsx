import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Database, Info, Search } from 'lucide-react'
import { Badge, Bar, Card, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel } from '../components/Ui'
import MonthSourceNote from '../components/MonthSourceNote'
import { NoAccess, Notice, Tabs } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { branchRollup, delta, healthScore, monthsWithData, prevMonth, summarise } from '../data/analytics'
import { comparable, useMonthSource } from '../data/monthSource'
import { useLiveShared } from '../lib/useLive'

/** KPI id → value from an aggregated total. Percentages are recomputed from sums. */
const RESOLVERS = {
  revenue: (t) => t.revenue,
  direct_cost: (t) => t.directCost,
  opex: (t) => t.opex,
  net_profit: (t) => t.profit,
  profit_margin: (t) => t.margin,
  portfolio: (t) => t.portfolio,
  disbursed: (t) => t.disbursed,
  clients: (t) => t.clients,
  collection_rate: (t) => t.collectionRate,
  par30: (t) => t.par30,
  cost_per_client: (t) => t.costPerClient,
  health_score: (t) => healthScore(t),
}

const UNIT_OF = {
  revenue: 'currency',
  direct_cost: 'currency',
  opex: 'currency',
  net_profit: 'currency',
  portfolio: 'currency',
  disbursed: 'currency',
  cost_per_client: 'currency',
  profit_margin: 'percent',
  collection_rate: 'percent',
  par30: 'percent',
  clients: 'count',
  health_score: 'score',
}

const RATE_LIKE = /(_pct|_rate|_margin|_share|_factor|_yield|_hours|_min|_ppm|_utilisation|_per_[a-z0-9]+)$/
const RATE_EXACT = new Set([
  'occupancy', 'adr', 'revpar', 'cpor', 'avg_ticket', 'table_turns', 'basket_size',
  'conversion', 'stock_turn', 'out_of_stock', 'load_factor', 'class_fill',
  'trial_conversion', 'pt_attach', 'loyalty_share', 'repeat_passengers',
  'repeat_guests', 'repeat_rate', 'delivery_mix', 'cod_days',
])
const isRateMetric = (id, def) =>
  def?.unit === '%' || RATE_LIKE.test(id) || RATE_EXACT.has(id)

/**
 * A metric's value for a period. The twelve named resolvers cover the shared
 * financials; every other metric is a column the sector reports by name, which
 * the engine carries through in metricSums/metricAvg. Without this fallback a
 * sector's own indicators had no value and the table printed a row of dashes.
 */
const resolveMetric = (id, totalsRow, def) => {
  if (RESOLVERS[id]) return RESOLVERS[id](totalsRow)
  if (!totalsRow) return null
  const avg = totalsRow.metricAvg?.[id]
  const sum = totalsRow.metricSums?.[id]
  // A rate, a per-unit measure or a duration is averaged across locations; a
  // count, a quantity or an amount is summed. Summing a defect rate or a
  // changeover time across four plants prints a number no manager would read.
  if (isRateMetric(id, def)) return avg ?? null
  return sum ?? avg ?? null
}

const INDUSTRY_LIBRARY = [
  {
    id: 'microfinance',
    nameKey: 'ind.microfinance',
    measured: true,
    kpis: ['profit_margin', 'collection_rate', 'par30', 'cost_per_client', 'portfolio', 'clients'],
  },
  {
    id: 'hotels',
    nameKey: 'ind.hotels',
    measured: false,
    libraryEn: ['Occupancy %', 'ADR (average daily rate)', 'RevPAR', 'Revenue per occupied room', 'Departmental profit', 'F&B revenue mix', 'Guest satisfaction', 'Cancellation rate', 'Labour cost per occupied room', 'Energy per occupied room'],
    libraryAr: ['نسبة الإشغال', 'متوسط سعر الغرفة اليومي', 'الإيراد لكل غرفة متاحة', 'الإيراد لكل غرفة مشغولة', 'ربح الأقسام', 'مزيج إيراد الأطعمة', 'رضا النزلاء', 'نسبة الإلغاء', 'تكلفة العمل لكل غرفة مشغولة', 'الطاقة لكل غرفة مشغولة'],
  },
  {
    id: 'tourism',
    nameKey: 'ind.tourism',
    measured: false,
    libraryEn: ['Booking conversion', 'Cancellation rate', 'Revenue per booking', 'Acquisition cost', 'Repeat booking rate', 'Capacity utilisation', 'Supplier cost variance', 'Refund rate', 'On-time service rate'],
    libraryAr: ['تحويل الحجوزات', 'نسبة الإلغاء', 'الإيراد لكل حجز', 'تكلفة الاستقطاب', 'معدل الحجز المتكرر', 'استخدام الطاقة', 'انحراف تكلفة الموردين', 'نسبة المبالغ المستردة', 'نسبة الخدمة في الوقت'],
  },
  {
    id: 'restaurants',
    nameKey: 'ind.restaurants',
    measured: false,
    libraryEn: ['Sales', 'Average check', 'Food cost %', 'Beverage cost %', 'Labour cost %', 'Contribution margin', 'Table turnover', 'Sales per labour hour', 'Delivery profitability', 'Waste %', 'Order accuracy'],
    libraryAr: ['المبيعات', 'متوسط الفاتورة', 'نسبة تكلفة الطعام', 'نسبة تكلفة المشروبات', 'نسبة تكلفة العمل', 'هامش المساهمة', 'معدل دوران الطاولة', 'المبيعات لكل ساعة عمل', 'ربحية التوصيل', 'نسبة الفاقد', 'دقة الطلب'],
  },
  {
    id: 'retail',
    nameKey: 'ind.retail',
    measured: false,
    libraryEn: ['Same-store sales growth', 'Sales per square metre', 'Gross margin', 'Inventory turnover', 'Inventory ageing', 'Sell-through', 'Shrinkage', 'Basket size', 'Conversion rate', 'Returns %', 'Category profitability', 'Availability'],
    libraryAr: ['نمو مبيعات المتاجر القائمة', 'المبيعات لكل متر مربع', 'الهامش الإجمالي', 'دوران المخزون', 'تقادم المخزون', 'نسبة التصريف', 'الفاقد', 'حجم السلة', 'معدل التحويل', 'نسبة المرتجعات', 'ربحية الفئة', 'التوافر'],
  },
]

export default function Performance() {
  const { t, fmt, pick, lang } = useLocale()
  const { can, me, visibleBranchIds, settings } = useGovernance()
  const { branches, metrics, months, month, setMonth } = useData()

  const src = useMonthSource()
  const defsQ = useLiveShared('metric_definitions', { order: 'nameEn' })
  const defs = defsQ.data || []

  // Months whose reported rows actually fill this sector's indicators. A month
  // that carries only revenue and cost opens on a table of dashes, so the screen
  // does not open there, and says so plainly if he picks it.
  const coveredMonths = useMemo(() => {
    const out = []
    const allowedSet = new Set(visibleBranchIds || [])
    for (const m of months) {
      const rows = src.rowsFor(m).filter((r) => allowedSet.has(r.id))
      if (!rows.length) continue
      const monthTotals = summarise(rows)
      const filled = defs.filter((d) => resolveMetric(d.id, monthTotals, d) != null).length
      if (filled >= 2) out.push(m)
    }
    return out
  }, [months, metrics, defs, visibleBranchIds, src])

  const monthHasIndicators = coveredMonths.includes(month)
  const nearestFilled = useMemo(
    () => coveredMonths.filter((m) => m < month).pop() || coveredMonths.find((m) => m > month) || null,
    [coveredMonths, month],
  )
  const monthIsEmpty = !monthHasIndicators
  const jumped = useRef(false)
  useEffect(() => {
    if (jumped.current || monthHasIndicators || !nearestFilled) return
    jumped.current = true
    setMonth(nearestFilled)
  }, [monthHasIndicators, nearestFilled, setMonth])

  const [tab, setTab] = useState('registry')
  const [query, setQuery] = useState('')
  const [selectedKpi, setSelectedKpi] = useState('profit_margin')
  const [level, setLevel] = useState('region')
  const [industry, setIndustry] = useState(settings?.industry || 'microfinance')

  const allowed = new Set(visibleBranchIds || [])
  const scopeRows = useMemo(() => {
    if (!month) return []
    return src.rowsFor(month).filter((r) => allowed.has(r.id))
  }, [branches, metrics, month, visibleBranchIds, src])

  const totals = useMemo(() => summarise(scopeRows), [scopeRows])
  const prev = prevMonth(month)
  const prevRows = useMemo(() => {
    if (!prev) return []
    const all = src.rowsFor(prev).filter((r) => allowed.has(r.id))
    // A branch whose figures changed source between the two months cannot be
    // compared month to month, so it is dropped from the previous side.
    return comparable(scopeRows, all).prevRows
  }, [branches, metrics, prev, visibleBranchIds, scopeRows])
  const prevTotals = useMemo(() => summarise(prevRows), [prevRows])
  const droppedPrev = useMemo(() => {
    if (!prev) return 0
    const all = src.rowsFor(prev).filter((r) => allowed.has(r.id))
    return Math.max(0, all.length - prevRows.length)
  }, [prev, src, allowed, prevRows])

  const valueOf = (id, totalsRow, def) => resolveMetric(id, totalsRow, def)

  const formatKpi = (id, value, def) => {
    const declared = def?.unit
    const unit =
      UNIT_OF[id] ||
      (declared === '%' ? 'percent' : declared === 'count' ? 'count' : /egp|currency|money/i.test(String(declared || '')) ? 'currency' : undefined)
    if (value == null || Number.isNaN(+value)) return '—'
    if (unit === 'currency') return fmt.moneyCompact(value)
    if (unit === 'percent') return fmt.pct(value)
    if (unit === 'score') return fmt.num(Math.round(value))
    return fmt.num(value)
  }

  const kpiRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (defs.length ? defs : []).filter((d) => {
      if (!q) return true
      return String(pick(d, 'name') || '').toLowerCase().includes(q) || String(d.id).includes(q)
    })
  }, [defs, query, pick])

  const drill = useMemo(() => {
    if (!scopeRows.length) return []
    const keyOf = level === 'region' ? (b) => b.govEn : level === 'area' ? (b) => `${b.govEn}｜${b.areaEn}` : (b) => b.id
    const map = new Map()
    scopeRows.forEach((b) => {
      const key = keyOf(b)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(b)
    })
    return [...map.entries()]
      .map(([key, rows]) => {
        const agg = summarise(rows)
        return {
          key,
          labelEn: level === 'region' ? rows[0].govEn : level === 'area' ? `${rows[0].areaEn} (${rows[0].govEn})` : rows[0].nameEn,
          labelAr: level === 'region' ? rows[0].govAr : level === 'area' ? `${rows[0].areaAr} (${rows[0].govAr})` : rows[0].nameAr,
          value: valueOf(selectedKpi, agg),
          revenue: agg.revenue,
          clients: agg.clients,
          portfolio: agg.portfolio,
          locations: rows.length,
        }
      })
      .sort((a, b) => (b.value || 0) - (a.value || 0))
  }, [scopeRows, level, selectedKpi])

  const selectedDef = defs.find((d) => d.id === selectedKpi) || null
  const target = selectedDef?.target != null ? Number(selectedDef.target) : null
  const current = valueOf(selectedKpi, totals)
  const previous = valueOf(selectedKpi, prevTotals)
  const move = delta(current, previous)
  const unit = UNIT_OF[selectedKpi]

  const missing = useMemo(() => {
    const expected = scopeRows.length
    const reported = metrics.filter((m) => m.month === month && allowed.has(m.branchId)).length
    const zeroRevenue = scopeRows.filter((b) => !(b.revenue > 0)).length
    return { expected, reported, zeroRevenue }
  }, [scopeRows, metrics, month, allowed])

  if (!can('performance.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.performance')} subtitle={t('perf.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.performance')} subtitle={t('perf.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />

      {monthIsEmpty ? (
        <Notice tone="warn">
          {t('perf.emptyMonth', { month: fmt.monthLabel(month) })}{' '}
          {nearestFilled ? (
            <button
              type="button"
              className="font-medium underline"
              onClick={() => setMonth(nearestFilled)}
            >
              {t('perf.goToMonth', { month: fmt.monthLabel(nearestFilled) })}
            </button>
          ) : null}
        </Notice>
      ) : null}

      {droppedPrev > 0 && (
        <p className="mb-2 flex items-center gap-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
          <Badge tone="info">{t('src.changed')}</Badge>
          {t('src.skipped', { n: fmt.num(droppedPrev) })}
        </p>
      )}
      <Grid cols={4} className="mb-3">
        <Kpi label={t('perf.kpiKpis')} value={fmt.num(defs.length)} hint={t('perf.kpiKpisHint')} icon={Database} />
        <Kpi label={t('perf.kpiSelected')} value={formatKpi(selectedKpi, current)} tone={target == null ? 'neutral' : current >= target ? 'pos' : 'warn'} hint={selectedDef ? pick(selectedDef, 'name') : '—'} />
        <Kpi label={t('perf.kpiTarget')} value={target == null ? '—' : formatKpi(selectedKpi, target)} hint={t('perf.kpiTargetHint')} />
        <Kpi label={t('perf.kpiCoverage')} value={`\u2066${fmt.num(missing.reported)} / ${fmt.num(missing.expected)}\u2069`} tone={missing.reported === missing.expected ? 'pos' : 'warn'} hint={t('perf.kpiCoverageHint')} />
      </Grid>

      <Card className="p-0 overflow-hidden">
        <div className="px-3 pt-2">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'registry', label: t('perf.tabRegistry'), count: defs.length },
              { id: 'drill', label: t('perf.tabDrill') },
              { id: 'compare', label: t('perf.tabCompare') },
              { id: 'industry', label: t('perf.tabIndustry') },
            ]}
          />
        </div>

        {tab === 'registry' ? (
          <div>
            <div className="px-3 py-2.5 border-b border-[var(--line)] flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                <input className="input w-full ps-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('perf.searchKpi')} aria-label={t('perf.searchKpi')} />
              </div>
            </div>
            {kpiRows.length === 0 ? (
              <Empty title={t('perf.noKpis')} hint={t('perf.noKpisHint')} />
            ) : (
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('perf.colKpi')}</th>
                      <th className="hidden md:table-cell">{t('perf.colFormula')}</th>
                      <th className="hidden lg:table-cell">{t('perf.colAggregation')}</th>
                      <th>{t('perf.colActual')}</th>
                      <th className="hidden sm:table-cell">{t('perf.colTarget')}</th>
                      <th className="hidden xl:table-cell">{t('perf.colOwner')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kpiRows.map((d) => {
                      const v = valueOf(d.id, totals)
                      const tg = d.target != null ? Number(d.target) : null
                      const ok = tg == null || v == null ? null : v >= tg
                      return (
                        <tr key={d.id} data-clickable="true" onClick={() => { setSelectedKpi(d.id); setTab('drill') }}>
                          <td>
                            <div className="font-medium text-[var(--navy)]">{pick(d, 'name')}</div>
                          </td>
                          <td className="hidden md:table-cell text-[10.5px] text-[var(--muted)] max-w-[220px]" dir="ltr">
                            {d.formula}
                          </td>
                          <td className="hidden lg:table-cell text-[10.5px] text-[var(--muted)]">{d.aggregation}</td>
                          <td className="text-[12px] num font-medium text-[var(--navy)]">
                            {formatKpi(d.id, v, d)}
                            {ok != null ? (
                              <span className={`ms-1 text-[10px] ${ok ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}`}>{ok ? '▲' : '▼'}</span>
                            ) : null}
                          </td>
                          <td className="hidden sm:table-cell text-[11px] num text-[var(--muted)]">{tg == null ? '—' : formatKpi(d.id, tg, d)}</td>
                          <td className="hidden xl:table-cell text-[10.5px] text-[var(--muted)]">{pick(d, 'owner')}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="p-3 border-t border-[var(--line)]">
              <Notice>{t('perf.registryNote')}</Notice>
            </div>
          </div>
        ) : null}

        {tab === 'drill' ? (
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select className="input !h-8 !text-[11.5px]" value={selectedKpi} onChange={(e) => setSelectedKpi(e.target.value)} aria-label={t('perf.colKpi')}>
                {defs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {pick(d, 'name')}
                  </option>
                ))}
              </select>
              <div className="seg">
                {['region', 'area', 'location'].map((l) => (
                  <button key={l} type="button" data-active={level === l} onClick={() => setLevel(l)}>
                    {t(`perf.level.${l}`)}
                  </button>
                ))}
              </div>
              <span className="text-[10.5px] text-[var(--muted)] num">
                {fmt.monthLabel(month)} · {fmt.num(scopeRows.length)} {t('perf.locations')}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2">
                <div className="kicker">{t('perf.colActual')}</div>
                <div className="text-[16px] font-semibold text-[var(--navy)] num mt-0.5">{formatKpi(selectedKpi, current)}</div>
                <div className="text-[10.5px] text-[var(--muted)] num">{fmt.monthLabel(month)}</div>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2">
                <div className="kicker">{t('perf.vsPrev')}</div>
                <div className="text-[16px] font-semibold text-[var(--navy)] num mt-0.5 flex items-center gap-1">
                  {move.pct == null ? '—' : `${fmt.num1(Math.abs(move.pct))}%`}
                  {move.pct == null ? null : move.abs > 0 ? <ArrowUpRight size={13} className="text-[#0a7a54]" /> : <ArrowDownRight size={13} className="text-[var(--neg)]" />}
                </div>
                <div className="text-[10.5px] text-[var(--muted)]">{fmt.monthLabel(prev)}</div>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2">
                <div className="kicker">{t('perf.colTarget')}</div>
                <div className="text-[16px] font-semibold text-[var(--navy)] num mt-0.5">{target == null ? '—' : formatKpi(selectedKpi, target)}</div>
                <div className="text-[10.5px] text-[var(--muted)]">{t('perf.targetSource')}</div>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2">
                <div className="kicker">{t('perf.coverage')}</div>
                <div className="text-[16px] font-semibold text-[var(--navy)] num mt-0.5">
                  {fmt.num(missing.reported)}/{fmt.num(missing.expected)}
                </div>
                <div className="text-[10.5px] text-[var(--muted)]">{t('perf.coverageNote')}</div>
              </div>
            </div>

            {drill.length === 0 ? (
              <Empty title={t('perf.noRows')} hint={t('perf.noRowsHint')} />
            ) : (
              <div className="tbl-scroll rounded-[var(--radius-sm)] border border-[var(--line)]">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t(`perf.level.${level}`)}</th>
                      <th>{pick(selectedDef, 'name') || '—'}</th>
                      <th className="hidden sm:table-cell">{t('perf.colShare')}</th>
                      <th className="hidden md:table-cell">{t('perf.colLocations')}</th>
                      <th className="hidden lg:table-cell">{t('perf.colScale')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drill.map((row) => {
                      const share = totals.revenue > 0 ? (row.revenue / totals.revenue) * 100 : 0
                      return (
                        <tr key={row.key}>
                          <td className="font-medium text-[var(--navy)]">{lang === 'ar' ? row.labelAr : row.labelEn}</td>
                          <td className="text-[12px] num">{formatKpi(selectedKpi, row.value)}</td>
                          <td className="hidden sm:table-cell">
                            <div className="flex items-center gap-2 min-w-[110px]">
                              <span className="text-[10.5px] num text-[var(--muted)] w-9">{fmt.pct(share, 0)}</span>
                              <div className="flex-1 min-w-[44px]">
                                <Bar value={share} tone="teal" />
                              </div>
                            </div>
                          </td>
                          <td className="hidden md:table-cell text-[11px] num text-[var(--muted)]">{fmt.num(row.locations)}</td>
                          <td className="hidden lg:table-cell text-[10.5px] text-[var(--muted)] num">
                            {fmt.moneyCompact(row.revenue)} · {fmt.num(row.clients)} {t('perf.clients')}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {selectedDef ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3">
                <div className="kicker mb-1">{t('perf.definition')}</div>
                <p className="text-[11.5px] text-[var(--ink-soft)] leading-relaxed">{pick(selectedDef, 'definition')}</p>
                <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-[10.5px] text-[var(--muted)]">
                  <div dir="ltr">
                    <span className="font-semibold text-[var(--ink)]">{t('perf.formula')}: </span>
                    {selectedDef.formula}
                  </div>
                  <div>
                    <span className="font-semibold text-[var(--ink)]">{t('perf.quality')}: </span>
                    {selectedDef.quality}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'compare' ? (
          <div className="p-4 space-y-3">
            <Notice>{t('perf.compareNote')}</Notice>
            <div className="tbl-scroll rounded-[var(--radius-sm)] border border-[var(--line)]">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{t('perf.location')}</th>
                    <th>{pick(selectedDef, 'name') || '—'}</th>
                    <th className="hidden sm:table-cell">{t('perf.revenue')}</th>
                    <th className="hidden md:table-cell">{t('perf.clients')}</th>
                    <th className="hidden lg:table-cell">{t('perf.revenuePerClient')}</th>
                    <th>{t('perf.comparability')}</th>
                  </tr>
                </thead>
                <tbody>
                  {scopeRows
                    .slice()
                    .sort((a, b) => (valueOf(selectedKpi, b) || 0) - (valueOf(selectedKpi, a) || 0))
                    .map((b) => {
                      const v = valueOf(selectedKpi, b)
                      const small = b.clients < Math.max(40, totals.clients / Math.max(1, scopeRows.length) / 2)
                      return (
                        <tr key={b.id}>
                          <td>
                            <div className="font-medium text-[var(--navy)]">{pick(b, 'name')}</div>
                            <div className="text-[10px] text-[var(--muted)]">{pick(b, 'area')}</div>
                          </td>
                          <td className="text-[12px] num">{formatKpi(selectedKpi, v)}</td>
                          <td className="hidden sm:table-cell text-[11px] num text-[var(--muted)]">{fmt.moneyCompact(b.revenue)}</td>
                          <td className="hidden md:table-cell text-[11px] num text-[var(--muted)]">{fmt.num(b.clients)}</td>
                          <td className="hidden lg:table-cell text-[11px] num text-[var(--muted)]">{fmt.moneyCompact(b.revenue / Math.max(1, b.clients))}</td>
                          <td>
                            {small ? <Badge tone="warn">{t('perf.notComparable')}</Badge> : <Badge tone="pos">{t('perf.comparable')}</Badge>}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Card className="p-3">
                <div className="kicker mb-1.5">{t('perf.normalTitle')}</div>
                <ul className="space-y-1 text-[10.5px] text-[var(--muted)] leading-relaxed">
                  <li>{t('perf.normal1')}</li>
                  <li>{t('perf.normal2')}</li>
                  <li>{t('perf.normal3')}</li>
                </ul>
              </Card>
              <Card className="p-3">
                <div className="kicker mb-1.5">{t('perf.exceptions')}</div>
                <ul className="space-y-1 text-[10.5px] text-[var(--muted)] leading-relaxed">
                  <li>{t('perf.exc1', { n: fmt.num(missing.zeroRevenue) })}</li>
                  <li>{t('perf.exc2', { n: fmt.num(Math.max(0, missing.expected - missing.reported)) })}</li>
                  <li>{t('perf.exc3')}</li>
                </ul>
              </Card>
            </div>
          </div>
        ) : null}

        {tab === 'industry' ? (
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-[var(--muted)]">{t('perf.industry')}</span>
              <select className="input !h-8 !text-[11.5px]" value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label={t('perf.industry')}>
                {INDUSTRY_LIBRARY.map((i) => (
                  <option key={i.id} value={i.id}>
                    {t(i.nameKey)}
                  </option>
                ))}
              </select>
              <Badge tone={INDUSTRY_LIBRARY.find((i) => i.id === industry)?.measured ? 'pos' : 'warn'}>
                {INDUSTRY_LIBRARY.find((i) => i.id === industry)?.measured ? t('perf.measuredHere') : t('perf.libraryOnly')}
              </Badge>
            </div>
            <Notice tone="warn">{t('perf.industryNote')}</Notice>
            {(() => {
              const lib = INDUSTRY_LIBRARY.find((i) => i.id === industry)
              if (!lib) return null
              if (lib.measured) {
                return (
                  <div className="flex flex-wrap gap-1.5">
                    {lib.kpis.map((k) => {
                      const d = defs.find((x) => x.id === k)
                      return (
                        <span key={k} className="badge badge-teal">
                          {d ? pick(d, 'name') : k}
                        </span>
                      )
                    })}
                  </div>
                )
              }
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(lang === 'ar' ? lib.libraryAr : lib.libraryEn).map((name) => (
                    <div key={name} className="rounded-[var(--radius-sm)] border border-dashed border-[var(--line-strong)] px-2.5 py-2 flex items-center justify-between gap-2">
                      <span className="text-[11.5px] text-[var(--ink-soft)]">{name}</span>
                      <Badge tone="neutral">{t('perf.noData')}</Badge>
                    </div>
                  ))}
                </div>
              )
            })()}
            <div className="flex items-start gap-2 pt-2 border-t border-[var(--line)]">
              <Info size={12} className="text-[var(--muted)] shrink-0 mt-0.5" />
              <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('perf.industryFooter')}</p>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
