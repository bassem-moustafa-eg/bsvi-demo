import React, { useMemo } from 'react'
import { comparable, useMonthSource } from '../data/monthSource'
import { Link } from 'react-router-dom'
import { ArrowRight, Lightbulb } from 'lucide-react'
import Chart from '../components/Chart'
import MonthSourceNote from '../components/MonthSourceNote'
import { Badge, Empty, Grid, HealthPill, Kpi, MonthSelect, PageIntro, Panel } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import {
  branchRollup,
  delta,
  govRollup,
  prevMonth,
  summarise,
  TOLERANCE,
} from '../data/analytics'
import { useSector, useTerm } from '../data/SectorProvider'
import { formatMetric, sectorScore } from '../data/sectorAnalytics'

export default function Executive() {
  const { t, fmt, pick } = useLocale()
  const { branches, metrics, months, month, setMonth, loading } = useData()
  const src = useMonthSource()
  const { sector, metrics: sectorMetrics, thresholds, primary } = useSector()
  const branchWord = useTerm('branches', t('sec.branchWord'))
  const branchWordOne = useTerm('branch', t('common.branch'))
  const financeSector = !sector || sector.id === 'microfinance'
  const scopeHint = `${fmt.num(new Set(branches.map((b) => b.govEn)).size)} ${t('common.governorate')} · ${fmt.num(branches.length)} ${branchWord}`

  const model = useMemo(() => {
    if (!month) return null
    const base = src.rowsFor(month)
    const rows = sector ? base.map((r) => ({ ...r, health: sectorScore(r, sector).score ?? r.health })) : base
    const prevKey = prevMonth(month)
    const prevAll = months.includes(prevKey) ? src.rowsFor(prevKey) : []
    // Only branches whose figures come from the same source in both months can
    // be compared month to month; the rest are reported as left out.
    const cmp = comparable(rows, prevAll)
    const govs = govRollup(rows)
    const sorted = [...rows].sort((a, b) => b.profit - a.profit)
    return { rows, sorted, govs, group: summarise(rows), prevGroup: summarise(cmp.prevRows), cmpGroup: summarise(cmp.rows), dropped: cmp.dropped }
  }, [branches, metrics, month, months, sector, src])

  if (loading || !model) return <Empty title={t('common.loading')} />
  if (!month || !model.rows.length) return <Empty title={t('common.noData')} />

  const { rows, sorted, govs, group, prevGroup, cmpGroup, dropped } = model
  const best = sorted[0]
  const worst = sorted[sorted.length - 1]
  const byMargin = [...rows].sort((a, b) => b.margin - a.margin)
  const highestMargin = byMargin[0]
  const lowestMargin = byMargin[byMargin.length - 1]
  const riskBranch = [...rows].sort((a, b) => b.par30 - a.par30)[0]
  const losses = rows.filter((r) => r.profit < 0)

  const sectorCols = sector ? sectorMetrics.filter((m) => thresholds?.metrics?.[m.id]).slice(0, 2) : []
  const sectorKpis = sectorCols.length
    ? sectorCols.map((m) => ({
        label: pick(m, 'name'),
        value: formatMetric(fmt, m, group.metricAvg?.[m.id]),
        hint: `${t('common.threshold')}: ${thresholds.metrics[m.id].warn}`,
        tone: 'warn',
      }))
    : [
        { label: t('common.par'), value: fmt.pct(group.par30), hint: `${t('common.threshold')}: ${fmt.pct(TOLERANCE.par, 0)}`, tone: group.par30 > TOLERANCE.par ? 'neg' : 'pos' },
        { label: t('common.collection'), value: fmt.pct(group.collectionRate), hint: `${t('common.total')} · ${fmt.num(group.clients)} ${t('common.clients')}`, tone: group.collectionRate >= TOLERANCE.collection ? 'pos' : 'neg' },
      ]

  // The worst sector metric against its own warning level, if any has crossed.
  const sectorRisk = (() => {
    if (!sector) return null
    let worst = null
    for (const b of rows) {
      for (const m of sectorCols) {
        const rule = thresholds.metrics[m.id]
        const v = b.metricAvg?.[m.id]
        if (v == null) continue
        const above = rule.dir !== 'below'
        const crossed = above ? v >= rule.warn : v <= rule.warn
        if (!crossed) continue
        const gap = above ? v - rule.warn : rule.warn - v
        if (!worst || gap > worst.gap) worst = { branch: b, metric: m, value: v, limit: rule.warn, gap, status: above ? (v >= rule.critical ? 'critical' : 'warn') : rule.critical != null && v <= rule.critical ? 'critical' : 'warn' }
      }
    }
    return worst
  })()

  const kpis = [
    { label: t('common.revenue'), value: fmt.moneyCompact(group.revenue), delta: prevGroup.revenue ? delta(cmpGroup.revenue, prevGroup.revenue) : null },
    { label: t('common.totalCost'), value: fmt.moneyCompact(group.cost), delta: prevGroup.cost ? delta(cmpGroup.cost, prevGroup.cost) : null, invertDelta: true, tone: 'warn' },
    { label: t('common.profit'), value: fmt.moneyCompact(group.profit), delta: prevGroup.profit ? delta(cmpGroup.profit, prevGroup.profit) : null, tone: 'pos' },
    { label: t('common.margin'), value: fmt.pct(group.margin), delta: prevGroup.margin ? delta(cmpGroup.margin, prevGroup.margin) : null, tone: 'teal' },
    ...sectorKpis,
  ]

  return (
    <div className="rise">
      <PageIntro title={t('nav.executive')} subtitle={t('page.executive.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />

      <Grid cols={6}>
        {kpis.map((k) => (
          <Kpi key={k.label} {...k} />
        ))}
      </Grid>
      {dropped > 0 && (
        <p className="mt-2 flex items-center gap-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
          <Badge tone="info">{t('src.changed')}</Badge>
          {t('src.skipped', { n: fmt.num(dropped) })}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel className="lg:col-span-2" title={t('exec.profitByGov')} hint={fmt.monthLabel(month)}>
          <Chart
            spec={{
              kind: 'bar',
              labels: govs.map((g) => pick(g, 'gov')),
              series: [{ name: t('common.profit'), data: govs.map((g) => Math.round(g.profit)) }],
            }}
          />
        </Panel>
        <Panel title={t('exec.share')} hint={t('common.revenue')}>
          <Chart
            spec={{
              kind: 'donut',
              labels: govs.map((g) => pick(g, 'gov')),
              series: [{ name: t('common.revenue'), data: govs.map((g) => Math.round(g.revenue)) }],
            }}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel className="lg:col-span-2" title={financeSector ? t('exec.league') : `${branchWordOne} league`} hint={fmt.num(branches.length)}>
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="w-8">#</th>
                  <th>{branchWordOne}</th>
                  <th>{t('common.governorate')}</th>
                  <th className="text-end">{t('common.profit')}</th>
                  <th className="text-end">{t('common.margin')}</th>
                  <th className="text-end">{sectorCols[0] ? pick(sectorCols[0], 'name') : t('common.collection')}</th>
                  <th className="text-end">{sectorCols[1] ? pick(sectorCols[1], 'name') : t('common.par')}</th>
                  <th>{t('common.health')}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((b, i) => (
                  <tr key={b.id}>
                    <td className="num text-[var(--muted)]">{i + 1}</td>
                    <td>
                      <Link to={`/branch-health?branch=${b.id}`} className="font-medium text-[var(--ink)] hover:text-[#0d7d72]">
                        {pick(b, 'name')}
                      </Link>
                    </td>
                    <td className="text-[var(--muted)]">{pick(b, 'gov')}</td>
                    <td className={`text-end num font-medium ${b.profit < 0 ? 'text-[#b91c1c]' : 'text-[var(--ink)]'}`}>
                      {fmt.moneyCompact(b.profit)}
                    </td>
                    <td className="text-end num">{fmt.pct(b.margin)}</td>
                    <td className="text-end num">
                      {sectorCols[0] ? formatMetric(fmt, sectorCols[0], b.metricAvg?.[sectorCols[0].id]) : fmt.pct(b.collectionRate)}
                    </td>
                    <td className="text-end num">
                      {sectorCols[1] ? formatMetric(fmt, sectorCols[1], b.metricAvg?.[sectorCols[1].id]) : fmt.pct(b.par30)}
                    </td>
                    <td>
                      <HealthPill score={b.health} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title={t('exec.insights')} hint={t('exec.profitByGov')}>
          <div className="space-y-2.5">
            <Insight
              icon={Lightbulb}
              tone="pos"
              label={financeSector ? t('exec.strongest') : `${t('exec.strongest').split(' ')[0]} ${branchWordOne.toLowerCase()}`}
              text={t('exec.insightTop', {
                name: pick(best, 'name'),
                share: fmt.pct((best.profit / group.profit) * 100),
              })}
            />
            <Insight
              icon={Lightbulb}
              tone="teal"
              label={t('exec.highestMargin')}
              text={t('exec.insightMargin', {
                name: pick(highestMargin, 'name'),
                margin: fmt.pct(highestMargin.margin),
                gap: fmt.pct(highestMargin.margin - group.margin),
                avg: fmt.pct(group.margin),
              })}
            />
            {sectorRisk ? (
              <Insight
                icon={Lightbulb}
                tone={sectorRisk.status === 'critical' ? 'neg' : 'warn'}
                label={t('common.risk')}
                text={t('exec.insightSectorRisk', {
                  name: pick(sectorRisk.branch, 'name'),
                  metric: pick(sectorRisk.metric, 'name'),
                  value: formatMetric(fmt, sectorRisk.metric, sectorRisk.value),
                  limit: `${sectorRisk.limit}${String(sectorRisk.metric.unit || '').includes('%') ? '%' : ''}`,
                })}
              />
            ) : (
              <Insight
                icon={Lightbulb}
                tone={riskBranch.par30 > TOLERANCE.par ? 'neg' : 'neutral'}
                label={t('common.risk')}
                text={t('exec.insightRisk', {
                  name: pick(riskBranch, 'name'),
                  par: fmt.pct(riskBranch.par30),
                  limit: fmt.pct(TOLERANCE.par, 0),
                })}
              />
            )}
            {losses.length > 0 && (
              <Insight
                icon={Lightbulb}
                tone="warn"
                label={financeSector ? t('exec.weakest') : `${t('exec.weakest').split(' ')[0]} ${branchWordOne.toLowerCase()}`}
                text={t('exec.insightLoss', { count: fmt.num(losses.length), amount: fmt.moneyCompact(losses.reduce((s, l) => s + Math.abs(l.profit), 0)) })}
              />
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--line)] space-y-1.5">
            <MiniRow label={financeSector ? t('exec.weakest') : `${t('exec.weakest').split(' ')[0]} ${branchWordOne.toLowerCase()}`} value={`${pick(worst, 'name')} · ${fmt.moneyCompact(worst.profit)}`} />
            <MiniRow label={t('exec.lowestMargin')} value={`${pick(lowestMargin, 'name')} · ${fmt.pct(lowestMargin.margin)}`} />
            {primary ? (
              <MiniRow label={pick(primary, 'name')} value={formatMetric(fmt, primary, group.metricAvg?.[primary.id])} />
            ) : (
              <MiniRow label={t('common.clients')} value={fmt.num(group.clients)} />
            )}
            <Link to="/early-warning" className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72] mt-2">
              {t('nav.earlyWarning')}
              <ArrowRight size={11} className="rtl-flip" />
            </Link>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
        <Panel title={t('exec.revenueCost')} hint={t('common.total')}>
          <Chart
            spec={{
              kind: 'bar',
              labels: govs.map((g) => pick(g, 'gov')),
              series: [
                { name: t('common.revenue'), data: govs.map((g) => Math.round(g.revenue)) },
                { name: t('common.totalCost'), data: govs.map((g) => Math.round(g.cost)) },
              ],
              options: { stacked: false },
            }}
          />
        </Panel>
        <Panel title={t('common.governorate')} hint={scopeHint} bodyClass="!p-0">
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('common.governorate')}</th>
                  <th className="text-end">{t('common.revenue')}</th>
                  <th className="text-end">{t('common.profit')}</th>
                  <th className="text-end">{t('common.margin')}</th>
                  <th className="text-end">{sectorCols[0] ? pick(sectorCols[0], 'name') : t('common.par')}</th>
                </tr>
              </thead>
              <tbody>
                {govs.map((g) => (
                  <tr key={g.key}>
                    <td className="font-medium text-[var(--ink)]">
                      {pick(g, 'gov')}
                      <span className="ms-1.5 text-[10px] text-[var(--muted)] num">({g.branches.length})</span>
                    </td>
                    <td className="text-end num">{fmt.moneyCompact(g.revenue)}</td>
                    <td className={`text-end num ${g.profit < 0 ? 'text-[#b91c1c]' : ''}`}>{fmt.moneyCompact(g.profit)}</td>
                    <td className="text-end num">{fmt.pct(g.margin)}</td>
                    <td className="text-end num">
                      {sectorCols[0] ? formatMetric(fmt, sectorCols[0], g.metricAvg?.[sectorCols[0].id]) : fmt.pct(g.par30)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  )
}

function Insight({ icon: Icon, tone = 'neutral', label, text }) {
  const tones = {
    pos: 'bg-[var(--pos-soft)] text-[#0a7a54]',
    neg: 'bg-[var(--neg-soft)] text-[#b91c1c]',
    warn: 'bg-[var(--warn-soft)] text-[var(--warn)]',
    teal: 'bg-[var(--teal-soft)] text-[#0d7d72]',
    neutral: 'bg-[var(--neutral-soft)] text-[var(--muted)]',
  }
  return (
    <div className="flex gap-2">
      <span className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${tones[tone]}`}>
        <Icon size={12.5} />
      </span>
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">{label}</div>
        <p className="text-[11.5px] text-[var(--ink-soft)] leading-snug mt-0.5">{text}</p>
      </div>
    </div>
  )
}

function MiniRow({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="font-medium text-[var(--ink)] truncate num">{value}</span>
    </div>
  )
}
