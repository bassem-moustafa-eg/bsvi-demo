import React, { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapPin, UserRound, Users } from 'lucide-react'
import Chart from '../components/Chart'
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

export default function BranchHealth() {
  const { t, fmt, pick } = useLocale()
  const { branches, metrics, months, month, setMonth, loading } = useData()
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('branch')

  const model = useMemo(() => {
    if (!month) return null
    const rows = branchRollup(branches, metrics, month)
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? branchRollup(branches, metrics, prevKey) : []
    return { rows, prevRows, group: summarise(rows) }
  }, [branches, metrics, month, months])

  const [local, setLocal] = useState(null)
  useEffect(() => {
    if (!selectedId && model?.rows?.length && local === null) {
      setLocal(model.rows[0].id)
    }
  }, [selectedId, model, local])

  if (loading || !model) return <Empty title={t('common.loading')} />
  if (!month || !model.rows.length) return <Empty title={t('common.noData')} />

  const { rows, prevRows, group } = model
  const activeId = selectedId || local
  const active = rows.find((r) => r.id === activeId) || rows[0]
  const prevActive = prevRows.find((r) => r.id === active.id)
  const trend = branchTrend(metrics, active.id).filter((p) => p.month <= month).slice(-6)

  const sorted = [...rows].sort((a, b) => b.health - a.health)
  const atRisk = rows.filter((r) => r.health < 45).length
  const watch = rows.filter((r) => r.health >= 45 && r.health < 60).length
  const avgHealth = Math.round(rows.reduce((s, r) => s + r.health, 0) / rows.length)

  const select = (id) => {
    setLocal(id)
    const next = new URLSearchParams(params)
    next.set('branch', id)
    setParams(next, { replace: true })
  }

  const observations = []
  if (active.profit < 0) observations.push(t('health.obsLoss', { amount: fmt.moneyCompact(Math.abs(active.profit)) }))
  if (active.par30 > TOLERANCE.par) observations.push(t('health.obsPar', { par: fmt.pct(active.par30), limit: fmt.pct(TOLERANCE.par, 0) }))
  if (active.collectionRate < TOLERANCE.collection) observations.push(t('health.obsCollection', { collection: fmt.pct(active.collectionRate) }))
  if (active.margin < 12) observations.push(t('health.obsMargin', { margin: fmt.pct(active.margin) }))
  if (observations.length === 0) observations.push(t('health.obsGood'))

  return (
    <div className="rise">
      <PageIntro title={t('nav.branchHealth')} subtitle={t('page.branchHealth.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <Grid cols={4}>
        <Kpi label={t('common.average') + ' · ' + t('common.health')} value={fmt.num(avgHealth)} tone={avgHealth >= 60 ? 'pos' : 'warn'} hint={t('common.branchCount')} />
        <Kpi label={t('health.atRisk')} value={fmt.num(atRisk)} tone={atRisk > 0 ? 'neg' : 'pos'} hint={`${t('common.branchCount')}: ${fmt.num(rows.length)}`} />
        <Kpi label={t('health.watch')} value={fmt.num(watch)} tone={watch > 0 ? 'warn' : 'pos'} />
        <Kpi label={t('exec.strongest')} value={pick(sorted[0], 'name')} hint={`${t('common.health')}: ${fmt.num(sorted[0].health)}`} tone="teal" />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel className="lg:col-span-2" title={t('common.health')} hint={t('health.formula')} bodyClass="!p-0">
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('common.branch')}</th>
                  <th>{t('common.governorate')}</th>
                  <th>{t('common.health')}</th>
                  <th className="text-end">{t('common.profit')}</th>
                  <th className="text-end">{t('common.collection')}</th>
                  <th className="text-end">{t('common.par')}</th>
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
                    <td className={`text-end num ${b.collectionRate < TOLERANCE.collection ? 'text-[#b91c1c]' : ''}`}>
                      {fmt.pct(b.collectionRate)}
                    </td>
                    <td className={`text-end num ${b.par30 > TOLERANCE.par ? 'text-[#b91c1c]' : ''}`}>{fmt.pct(b.par30)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title={t('health.profile')}
          hint={active ? pick(active, 'name') : t('health.select')}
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
                {fmt.num(active.staff)} {t('common.staff')} · {fmt.num(active.clients)} {t('common.clients')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2 mt-3 pt-3 border-t border-[var(--line)]">
            <Stat label={t('common.revenue')} value={fmt.moneyCompact(active.revenue)} />
            <Stat label={t('common.profit')} value={fmt.moneyCompact(active.profit)} tone={active.profit < 0 ? 'neg' : 'pos'} />
            <Stat label={t('common.margin')} value={fmt.pct(active.margin)} />
            <Stat label={t('common.portfolio')} value={fmt.moneyCompact(active.portfolio)} />
            <Stat label={t('common.collection')} value={fmt.pct(active.collectionRate)} />
            <Stat label={t('common.par')} value={fmt.pct(active.par30)} />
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
              {t('common.collection')} {prevActive ? fmt.pct(prevActive.collectionRate) : '—'} → {fmt.pct(active.collectionRate)}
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
