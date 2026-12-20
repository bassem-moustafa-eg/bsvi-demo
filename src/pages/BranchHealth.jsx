import React, { useEffect, useMemo, useState } from 'react'
import { useMonthSource } from '../data/monthSource'
import { Link, useSearchParams } from 'react-router-dom'
import { MapPin, UserRound, Users } from 'lucide-react'
import Chart from '../components/Chart'
import MonthSourceNote from '../components/MonthSourceNote'
import {
  Badge,
  Bar,
  Empty,
  Grid,
  HealthPill,
  Kpi,
  MonthSelect,
  PageIntro,
  Panel,
} from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import {
  branchRollup,
  branchTrend,
  healthBand,
  prevMonth,
  summarise,
  TOLERANCE,
} from '../data/analytics'
import { useSector, useTerm } from '../data/SectorProvider'
import { formatMetric, metricStatus, metricValue, sectorScore } from '../data/sectorAnalytics'

export default function BranchHealth() {
  const { t, fmt, pick } = useLocale()
  const branchWord = useTerm('branches', t('sec.branchWord'))
  const branchWordOne = useTerm('branch', t('common.branch'))
  const { branches, metrics, months, month, setMonth, loading, plans } = useData()
  const src = useMonthSource()
  const { sector, metrics: sectorMetrics, thresholds } = useSector()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('branch')

  const model = useMemo(() => {
    if (!month) return null
    const base = src.rowsFor(month)
    // Health comes from the sector's weights when the company has a sector.
    const rows = sector ? base.map((r) => ({ ...r, health: sectorScore(r, sector).score ?? r.health })) : base
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? src.rowsFor(prevKey) : []
    return { rows, prevRows, group: summarise(rows) }
  }, [branches, metrics, month, months, sector, src])

  const [local, setLocal] = useState(null)
  useEffect(() => {
    if (!selectedId && model?.rows?.length && local === null) {
      setLocal(model.rows[0].id)
    }
  }, [selectedId, model, local])

  if (loading || !model) return <Empty title={t('common.loading')} />
  if (!month || !model.rows.length) return <Empty title={t('common.noData')} />

  const { rows, prevRows, group } = model
  // The two metrics the sector actually warns on, shown where PAR and
  // collection used to sit. Empty for a company with no sector.
  const warnMetrics = sector
    ? sectorMetrics.filter((m) => thresholds?.metrics?.[m.id]).slice(0, 2)
    : []
  // Four sector figures in the profile card, in place of loan book language.
  const profileMetrics = sector ? sectorMetrics.slice(0, 4) : []
  const activeId = selectedId || local
  const active = rows.find((r) => r.id === activeId) || rows[0]
  const prevActive = prevRows.find((r) => r.id === active.id)
  const trend = branchTrend(metrics, active.id).filter((p) => p.month <= month).slice(-6)

  const sorted = [...rows].sort((a, b) => b.health - a.health)
  // The counts and the badges read the same band function, so a row badged
  // Strong can never be counted as at risk.
  const atRisk = rows.filter((r) => healthBand(r.health) === 'atRisk').length
  const watch = rows.filter((r) => healthBand(r.health) === 'watch').length
  const topScore = sorted[0]?.health
  const ties = rows.filter((r) => r.health === topScore).length
  const avgHealth = Math.round(rows.reduce((s, r) => s + r.health, 0) / rows.length)

  const select = (id) => {
    setLocal(id)
    const next = new URLSearchParams(params)
    next.set('branch', id)
    setParams(next, { replace: true })
  }

  const observations = []
  if (active.profit < 0) observations.push(t('health.obsLoss', { amount: fmt.moneyCompact(Math.abs(active.profit)) }))
  if (sector) {
    for (const m of sectorMetrics) {
      const value = metricValue(active, m.id)
      const st = metricStatus(m, value, thresholds)
      if (st.status !== 'warn' && st.status !== 'critical') continue
      observations.push(
        t('health.obsSector', {
          metric: pick(m, 'name'),
          value: formatMetric(fmt, m, value),
          limit: `${thresholds.metrics[m.id].warn}${String(m.unit || '').includes('%') ? '%' : ''}`,
        }),
      )
    }
  } else {
    if (active.par30 > TOLERANCE.par) observations.push(t('health.obsPar', { par: fmt.pct(active.par30), limit: fmt.pct(TOLERANCE.par, 0) }))
    if (active.collectionRate < TOLERANCE.collection) observations.push(t('health.obsCollection', { collection: fmt.pct(active.collectionRate) }))
  }
  if (active.margin < 12) observations.push(t('health.obsMargin', { margin: fmt.pct(active.margin) }))
  if (observations.length === 0) observations.push(t('health.obsGood'))

  return (
    <div className="rise">
      <PageIntro title={sector ? `${branchWordOne} ${t('common.health').toLowerCase()}` : t('nav.branchHealth')} subtitle={sector ? t('page.branchHealth.sub').replace(/branch/gi, branchWordOne.toLowerCase()) : t('page.branchHealth.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />


      <Grid cols={4}>
        <Kpi label={t('common.average') + ' · ' + t('common.health')} value={fmt.num(avgHealth)} tone={avgHealth >= 60 ? 'pos' : 'warn'} hint={t('health.outOf100')} />
        <Kpi label={t('health.atRisk')} value={fmt.num(atRisk)} tone={atRisk > 0 ? 'neg' : 'pos'} hint={`${fmt.num(rows.length)} ${branchWord}`} />
        <Kpi label={t('health.watch')} value={fmt.num(watch)} tone={watch > 0 ? 'warn' : 'pos'} hint={`${fmt.num(rows.length)} ${branchWord}`} />
        <Kpi label={sector ? `${t('exec.strongest').split(' ')[0]} ${branchWordOne.toLowerCase()}` : t('exec.strongest')} value={pick(sorted[0], 'name')} hint={`${t('common.health')}: ${fmt.num(topScore)}${ties > 1 ? ' · ' + t('health.ties', { n: fmt.num(ties) }) : ''}`} tone="teal" />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel className="lg:col-span-2" title={`${branchWordOne} ${t('common.health').toLowerCase()}`} hint={sector ? t('health.formulaSector') : t('health.formula')} bodyClass="!p-0">
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{branchWord}</th>
                  <th>{t('common.governorate')}</th>
                  <th>{t('common.health')}</th>
                  <th className="text-end">{t('common.profit')}</th>
                  <th className="text-end">{warnMetrics[0] ? pick(warnMetrics[0], 'name') : t('common.collection')}</th>
                  <th className="text-end">{warnMetrics[1] ? pick(warnMetrics[1], 'name') : t('common.par')}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((b) => (
                  <tr
                    key={b.id}
                    data-clickable="true"
                    onClick={() => select(b.id)}
                    className={b.id === active.id ? 'bg-[var(--teal-soft)]' : ''}
                  >
                    <td className="font-medium text-[var(--ink)]">{pick(b, 'name')}</td>
                    <td className="text-[var(--muted)]">{pick(b, 'gov')}</td>
                    <td>
                      <HealthPill score={b.health} />
                    </td>
                    <td className={`text-end num ${b.profit < 0 ? 'text-[#b91c1c]' : ''}`}>{fmt.moneyCompact(b.profit)}</td>
                    <td className={`text-end num ${warnMetrics[0] && metricStatus(warnMetrics[0], metricValue(b, warnMetrics[0].id), thresholds).status !== 'good' ? 'text-[#b91c1c]' : b.collectionRate < TOLERANCE.collection && !warnMetrics[0] ? 'text-[#b91c1c]' : ''}`}>
                      {warnMetrics[0] ? formatMetric(fmt, warnMetrics[0], metricValue(b, warnMetrics[0].id)) : fmt.pct(b.collectionRate)}
                    </td>
                    <td className={`text-end num ${warnMetrics[1] && metricStatus(warnMetrics[1], metricValue(b, warnMetrics[1].id), thresholds).status !== 'good' ? 'text-[#b91c1c]' : b.par30 > TOLERANCE.par && !warnMetrics[1] ? 'text-[#b91c1c]' : ''}`}>
                      {warnMetrics[1] ? formatMetric(fmt, warnMetrics[1], metricValue(b, warnMetrics[1].id)) : fmt.pct(b.par30)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title={`${branchWordOne} ${t('health.profile').split(' ').slice(1).join(' ') || 'profile'}`}
          hint={active ? `${pick(active, 'name')} · ${t('health.selected')}` : t('health.select')}
          action={<Badge tone={active.health >= 75 ? 'pos' : active.health >= 60 ? 'teal' : active.health >= 45 ? 'warn' : 'neg'}>{t(`health.${healthBand(active.health)}`)}</Badge>}
        >
          <div className="flex items-center gap-3">
            <div className="text-[30px] font-semibold leading-none text-[var(--navy)] num">{active.health}</div>
            <div className="flex-1">
              <Bar value={active.health} tone={active.health >= 75 ? 'pos' : active.health >= 60 ? 'teal' : active.health >= 45 ? 'warn' : 'neg'} />
              <div className="text-[10px] text-[var(--muted)] mt-1">{t('common.health')} / 100</div>
            </div>
          </div>

          <div className="mt-3 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 text-[var(--muted)]">
              <MapPin size={11} />
              <span>
                {pick(active, 'area')} · {pick(active, 'gov')}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--muted)]">
              <UserRound size={11} />
              <span>{pick(active, 'manager')}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--muted)]">
              <Users size={11} />
              <span className="num">
                {fmt.num(active.staff)} {t('common.staff')}{sector ? '' : ` · ${fmt.num(active.clients)} ${t('common.clients')}`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2 mt-3 pt-3 border-t border-[var(--line)]">
            <Stat label={t('common.revenue')} value={fmt.moneyCompact(active.revenue)} />
            <Stat label={t('common.profit')} value={fmt.moneyCompact(active.profit)} tone={active.profit < 0 ? 'neg' : 'pos'} />
            <Stat label={t('common.margin')} value={fmt.pct(active.margin)} />
            {profileMetrics.length ? (
              profileMetrics.map((m) => (
                <Stat key={m.id} label={pick(m, 'name')} value={formatMetric(fmt, m, metricValue(active, m.id))} />
              ))
            ) : (
              <>
                <Stat label={t('common.portfolio')} value={fmt.moneyCompact(active.portfolio)} />
                <Stat label={t('common.collection')} value={fmt.pct(active.collectionRate)} />
                <Stat label={t('common.par')} value={fmt.pct(active.par30)} />
              </>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-[var(--line)]">
            <div className="kicker mb-1.5">{t('health.trend')}</div>
            <Chart
              spec={{
                kind: 'line',
                labels: trend.map((p) => fmt.monthShort(p.month)),
                series: [
                  { name: t('common.revenue'), data: trend.map((p) => Math.round(p.revenue)) },
                  { name: t('common.profit'), data: trend.map((p) => Math.max(0, Math.round(p.profit))) },
                ],
              }}
            />
            <div className="mt-1 text-[10px] text-[var(--muted)]">
              {warnMetrics[0] ? `${pick(warnMetrics[0], 'name')} ${prevActive ? formatMetric(fmt, warnMetrics[0], metricValue(prevActive, warnMetrics[0].id)) : '—'} → ${formatMetric(fmt, warnMetrics[0], metricValue(active, warnMetrics[0].id))}` : `${t('common.collection')} ${prevActive ? fmt.pct(prevActive.collectionRate) : '—'} → ${fmt.pct(active.collectionRate)}`}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-[var(--line)]">
            <div className="kicker mb-1.5">{t('common.notes')}</div>
            <ul className="space-y-1.5">
              {observations.map((o) => (
                <li key={o} className="flex gap-1.5 text-[11px] text-[var(--ink-soft)] leading-snug">
                  <span className="mt-[5px] w-1 h-1 rounded-full bg-[var(--teal)] shrink-0" />
                  {o}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>
      <Panel
        className="mt-3"
        title={t('plans.branchTitle')}
        hint={t('plans.branchHint')}
      >
        {(() => {
          const mine = (plans || [])
            .filter((p) => String(p.branchId || '') === String(active.id) && p.status !== 'completed')
            .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))
          if (!mine.length) return <p className="text-[11.5px] text-[var(--muted)]">{t('plans.branchNone')}</p>
          return (
            <ul className="space-y-1.5">
              {mine.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                  <span className="min-w-0 flex-1 truncate">{pick(p, 'title')}</span>
                  <span className="text-[var(--muted)]">{pick(p, 'owner')}</span>
                  <span className="text-[var(--muted)]">{p.dueDate ? fmt.dateLabel(p.dueDate) : '—'}</span>
                  <Badge tone={p.status === 'at_risk' ? 'neg' : p.status === 'in_progress' ? 'info' : 'neutral'}>
                    {t(`plans.status.${p.status}`)}
                  </Badge>
                </li>
              ))}
            </ul>
          )
        })()}
        <Link to="/action-plans" className="mt-2 inline-block text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72]">
          {t('plans.openAll')}
        </Link>
      </Panel>

      <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('org.dataSource')} · {fmt.monthLabel(month)}</p>
    </div>
  )
}

function Stat({ label, value, tone }) {
  return (
    <div>
      <div className="text-[10px] text-[var(--muted)]">{label}</div>
      <div className={`text-[12.5px] font-medium num ${tone === 'neg' ? 'text-[#b91c1c]' : tone === 'pos' ? 'text-[#0a7a54]' : 'text-[var(--ink)]'}`}>
        {value}
      </div>
    </div>
  )
}
