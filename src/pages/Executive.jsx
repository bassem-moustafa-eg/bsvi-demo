import React, { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Lightbulb } from 'lucide-react'
import Chart from '../components/Chart'
import { Empty, Grid, HealthPill, Kpi, MonthSelect, PageIntro, Panel } from '../components/Ui'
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

export default function Executive() {
  const { t, fmt, pick } = useLocale()
  const { branches, metrics, months, month, setMonth, loading } = useData()

  const model = useMemo(() => {
    if (!month) return null
    const rows = branchRollup(branches, metrics, month)
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? branchRollup(branches, metrics, prevKey) : []
    const govs = govRollup(rows)
    const sorted = [...rows].sort((a, b) => b.profit - a.profit)
    return { rows, sorted, govs, group: summarise(rows), prevGroup: summarise(prevRows) }
  }, [branches, metrics, month, months])

  if (loading || !model) return <Empty title={t('common.loading')} />
  if (!month || !model.rows.length) return <Empty title={t('common.noData')} />

  const { rows, sorted, govs, group, prevGroup } = model
  const best = sorted[0]
  const worst = sorted[sorted.length - 1]
  const byMargin = [...rows].sort((a, b) => b.margin - a.margin)
  const highestMargin = byMargin[0]
  const lowestMargin = byMargin[byMargin.length - 1]
  const riskBranch = [...rows].sort((a, b) => b.par30 - a.par30)[0]
  const losses = rows.filter((r) => r.profit < 0)

  const kpis = [
    { label: t('common.revenue'), value: fmt.moneyCompact(group.revenue), delta: prevGroup.revenue ? delta(group.revenue, prevGroup.revenue) : null },
    { label: t('common.totalCost'), value: fmt.moneyCompact(group.cost), delta: prevGroup.cost ? delta(group.cost, prevGroup.cost) : null, invertDelta: true, tone: 'warn' },
    { label: t('common.profit'), value: fmt.moneyCompact(group.profit), delta: prevGroup.profit ? delta(group.profit, prevGroup.profit) : null, tone: 'pos' },
    { label: t('common.margin'), value: fmt.pct(group.margin), delta: prevGroup.margin ? delta(group.margin, prevGroup.margin) : null, tone: 'teal' },
    { label: t('common.par'), value: fmt.pct(group.par30), hint: `${t('common.threshold')}: ${fmt.pct(TOLERANCE.par, 0)}`, tone: group.par30 > TOLERANCE.par ? 'neg' : 'pos' },
    { label: t('common.collection'), value: fmt.pct(group.collectionRate), hint: `${t('common.total')} · ${fmt.num(group.clients)} ${t('common.clients')}`, tone: group.collectionRate >= TOLERANCE.collection ? 'pos' : 'neg' },
  ]

  return (
    <div className="rise">
      <PageIntro title={t('nav.executive')} subtitle={t('page.executive.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <Grid cols={6}>
        {kpis.map((k) => (
          <Kpi key={k.label} {...k} />
        ))}
      </Grid>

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
        <Panel className="lg:col-span-2" title={t('exec.league')} hint={t('common.branchCount')}>
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="w-8">#</th>
                  <th>{t('common.branch')}</th>
                  <th>{t('common.governorate')}</th>
                  <th className="text-end">{t('common.profit')}</th>
                  <th className="text-end">{t('common.margin')}</th>
                  <th className="text-end">{t('common.collection')}</th>
                  <th className="text-end">{t('common.par')}</th>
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
                    <td className={`text-end num ${b.collectionRate < TOLERANCE.collection ? 'text-[#b91c1c]' : ''}`}>
                      {fmt.pct(b.collectionRate)}
                    </td>
                    <td className={`text-end num ${b.par30 > TOLERANCE.par ? 'text-[#b91c1c]' : ''}`}>{fmt.pct(b.par30)}</td>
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
              label={t('exec.strongest')}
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
            {losses.length > 0 && (
              <Insight
                icon={Lightbulb}
                tone="warn"
                label={t('exec.weakest')}
                text={t('exec.insightLoss', { count: fmt.num(losses.length), amount: fmt.moneyCompact(losses.reduce((s, l) => s + Math.abs(l.profit), 0)) })}
              />
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--line)] space-y-1.5">
            <MiniRow label={t('exec.weakest')} value={`${pick(worst, 'name')} · ${fmt.moneyCompact(worst.profit)}`} />
            <MiniRow label={t('exec.lowestMargin')} value={`${pick(lowestMargin, 'name')} · ${fmt.pct(lowestMargin.margin)}`} />
            <MiniRow label={t('common.clients')} value={fmt.num(group.clients)} />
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
        <Panel title={t('common.governorate')} hint={t('org.scope')} bodyClass="!p-0">
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('common.governorate')}</th>
                  <th className="text-end">{t('common.revenue')}</th>
                  <th className="text-end">{t('common.profit')}</th>
                  <th className="text-end">{t('common.margin')}</th>
                  <th className="text-end">{t('common.par')}</th>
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
                    <td className={`text-end num ${g.par30 > TOLERANCE.par ? 'text-[#b91c1c]' : ''}`}>{fmt.pct(g.par30)}</td>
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
