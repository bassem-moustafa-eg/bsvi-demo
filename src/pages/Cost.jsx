import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Info } from 'lucide-react'
import Chart from '../components/Chart'
import MonthSourceNote from '../components/MonthSourceNote'
import { Badge, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel, Segmented } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { branchRollup, govRollup, summarise } from '../data/analytics'
import { useMonthSource } from '../data/monthSource'

export default function Cost() {
  const { t, fmt, pick } = useLocale()
  const { branches, metrics, months, month, setMonth, loading } = useData()
  const src = useMonthSource()
  const navigate = useNavigate()
  const [sortKey, setSortKey] = useState('cost')

  const model = useMemo(() => {
    if (!month) return null
    const rows = src.rowsFor(month)
    return { rows, govs: govRollup(rows), group: summarise(rows) }
  }, [branches, metrics, month, src])

  if (loading || !model) return <Empty title={t('common.loading')} />
  if (!month || !model.rows.length) return <Empty title={t('common.noData')} />

  const { rows, govs, group } = model
  const sortedRows = [...rows].sort((a, b) => {
    if (sortKey === 'opex') return b.opexRatio - a.opexRatio
    if (sortKey === 'direct') return b.directRatio - a.directRatio
    if (sortKey === 'client') return b.costPerClient - a.costPerClient
    return b.cost - a.cost
  })
  const worstOpex = [...rows].sort((a, b) => b.opexRatio - a.opexRatio)[0]

  return (
    <div className="rise">
      <PageIntro title={t('nav.cost')} subtitle={t('page.cost.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />

      <Grid cols={5}>
        <Kpi label={t('common.totalCost')} value={fmt.moneyCompact(group.cost)} tone="warn" />
        <Kpi label={t('cost.direct')} value={fmt.moneyCompact(group.directCost)} hint={fmt.pct(group.directRatio)} />
        <Kpi label={t('cost.operating')} value={fmt.moneyCompact(group.opex)} hint={fmt.pct(group.opexRatio)} />
        <Kpi
          label={t('cost.toIncome')}
          value={fmt.pct(group.revenue > 0 ? (group.cost / group.revenue) * 100 : 0)}
          tone={group.cost / Math.max(group.revenue, 1) > 0.92 ? 'neg' : 'pos'}
        />
        <Kpi label={t('cost.perClient')} value={fmt.money(Math.round(group.costPerClient))} hint={fmt.num(group.clients) + ' ' + t('common.clients')} />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel className="lg:col-span-2" title={t('cost.structure')} hint={fmt.monthLabel(month)}>
          <Chart
            spec={{
              kind: 'bar',
              labels: govs.map((g) => pick(g, 'gov')),
              series: [
                { name: t('cost.direct'), data: govs.map((g) => Math.round(g.directCost)) },
                { name: t('cost.operating'), data: govs.map((g) => Math.round(g.opex)) },
              ],
              options: { stacked: true },
            }}
          />
        </Panel>

        <Panel title={t('cost.efficiency')}>
          <div className="flex items-start gap-2 rounded-md bg-[var(--info-soft)] px-2.5 py-2 mb-3">
            <Info size={13} className="text-[#1d4ed8] mt-0.5 shrink-0" />
            <p className="text-[11px] text-[#1e40af] leading-snug">{t('cost.note')}</p>
          </div>
          <div className="text-[11.5px] text-[var(--ink-soft)] leading-relaxed">
            {t('cost.highOpex', { name: pick(worstOpex, 'name'), ratio: fmt.pct(worstOpex.opexRatio) })}
          </div>
          <div className="mt-3 space-y-2">
            {govs.map((g) => (
              <div key={g.key} className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--muted)] w-[92px] truncate">{pick(g, 'gov')}</span>
                <div className="flex-1 bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.min(100, g.revenue > 0 ? (g.cost / g.revenue) * 100 : 0)}%`,
                      background: g.cost / Math.max(g.revenue, 1) > 0.92 ? 'var(--neg)' : 'var(--teal)',
                    }}
                  />
                </div>
                <span className="text-[10.5px] text-[var(--ink)] num w-[42px] text-end">
                  {fmt.pct(g.revenue > 0 ? (g.cost / g.revenue) * 100 : 0, 0)}
                </span>
              </div>
            ))}
            <p className="text-[10px] text-[var(--muted)] pt-1">{t('cost.toIncome')}</p>
          </div>
        </Panel>
      </div>

      <Panel
        className="mt-3"
        title={t('cost.ratios')}
        hint={t('common.sortBy')}
        action={
          <Segmented
            value={sortKey}
            onChange={setSortKey}
            options={[
              { value: 'cost', label: t('common.totalCost') },
              { value: 'direct', label: t('cost.direct') },
              { value: 'opex', label: t('cost.operating') },
            ]}
          />
        }
        bodyClass="!p-0"
      >
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('common.branch')}</th>
                <th>{t('common.governorate')}</th>
                <th className="text-end">{t('common.totalCost')}</th>
                <th className="text-end">{t('cost.direct')}</th>
                <th className="text-end">{t('cost.operating')}</th>
                <th className="text-end">{t('cost.toIncome')}</th>
                <th className="text-end">{t('cost.perClient')}</th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((b) => (
                <tr key={b.id} data-clickable="true" onClick={() => navigate(`/branch-health?branch=${b.id}`)}>
                  <td className="font-medium text-[var(--ink)]">{pick(b, 'name')}</td>
                  <td className="text-[var(--muted)]">{pick(b, 'gov')}</td>
                  <td className="text-end num">{fmt.moneyNumber(b.cost)}</td>
                  <td className="text-end num">{fmt.pct(b.directRatio)}</td>
                  <td className="text-end num">
                    <span className="inline-flex items-center gap-1.5 justify-end">
                      {b.opexRatio > 85 ? <Badge tone="neg">{t('common.critical')}</Badge> : null}
                      {fmt.pct(b.opexRatio)}
                    </span>
                  </td>
                  <td className={`text-end num ${b.cost > b.revenue ? 'text-[#b91c1c] font-medium' : ''}`}>
                    {fmt.pct(b.revenue > 0 ? (b.cost / b.revenue) * 100 : 0, 0)}
                  </td>
                  <td className="text-end num">{fmt.moneyNumber(Math.round(b.costPerClient))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('org.dataSource')} · {fmt.monthLabel(month)}</p>
    </div>
  )
}
