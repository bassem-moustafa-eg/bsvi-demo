import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import Chart from '../components/Chart'
import { Badge, Empty, MonthSelect, PageIntro, Panel } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { branchRollup, govRollup, summarise } from '../data/analytics'

export default function Profit() {
  const { t, fmt, pick } = useLocale()
  const { branches, metrics, months, month, setMonth, loading } = useData()
  const navigate = useNavigate()
  const [govFilter, setGovFilter] = useState('')
  const [expanded, setExpanded] = useState({})

  const model = useMemo(() => {
    if (!month) return null
    const rows = branchRollup(branches, metrics, month)
    return { rows, govs: govRollup(rows), group: summarise(rows) }
  }, [branches, metrics, month])

  if (loading || !model) return <Empty title={t('common.loading')} />
  if (!month || !model.rows.length) return <Empty title={t('common.noData')} />

  const { rows, govs, group } = model
  const shownGovs = govFilter ? govs.filter((g) => g.key === govFilter) : govs
  const chartRows = (govFilter ? rows.filter((r) => r.govEn === govFilter) : rows)
    .slice()
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10)

  const toggle = (key) => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }))

  const bridge = [
    { label: t('common.revenue'), value: group.revenue, tone: 'navy' },
    { label: t('common.directCost'), value: group.directCost, tone: 'warn' },
    { label: t('common.opex'), value: group.opex, tone: 'warn' },
    { label: t('common.profit'), value: group.profit, tone: 'pos' },
  ]

  return (
    <div className="rise">
      <PageIntro title={t('nav.profit')} subtitle={t('page.profit.sub')}>
        <select
          className="input"
          value={govFilter}
          onChange={(e) => setGovFilter(e.target.value)}
          aria-label={t('common.governorate')}
        >
          <option value="">{t('common.all')} · {t('common.governorate')}</option>
          {govs.map((g) => (
            <option key={g.key} value={g.key}>
              {pick(g, 'gov')}
            </option>
          ))}
        </select>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
        {bridge.map((item) => (
          <div key={item.label} className="card px-3.5 py-3">
            <div className="kicker">{item.label}</div>
            <div
              className={`mt-1 text-[18px] font-semibold num ${
                item.tone === 'pos' ? 'text-[#0a7a54]' : item.tone === 'warn' ? 'text-[var(--ink)]' : 'text-[var(--navy)]'
              }`}
            >
              {fmt.moneyCompact(item.value)}
            </div>
            <div className="text-[10.5px] text-[var(--muted)] num mt-0.5">
              {group.revenue > 0 ? fmt.pct((item.value / group.revenue) * 100) : '—'} · {t('common.revenue')}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <Panel className="lg:col-span-2" title={t('profit.bridge')} hint={t('profit.bridgeNote')}>
          <Chart
            spec={{
              kind: 'bar',
              labels: bridge.map((b) => b.label),
              series: [{ name: t('common.period'), data: bridge.map((b) => Math.round(b.value)) }],
            }}
          />
        </Panel>
        <Panel title={t('profit.byBranch')} hint={govFilter ? pick(govs.find((g) => g.key === govFilter), 'gov') : t('profit.drill')}>
          <Chart
            spec={{
              kind: 'hbar',
              labels: chartRows.map((r) => pick(r, 'name')),
              series: [
                { name: t('common.revenue'), data: chartRows.map((r) => Math.round(r.revenue)) },
                { name: t('common.totalCost'), data: chartRows.map((r) => Math.round(r.cost)) },
              ],
            }}
          />
        </Panel>
      </div>

      <Panel className="mt-3" title={t('profit.table')} hint={t('profit.expandHint')} bodyClass="!p-0">
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('common.branch')}</th>
                <th className="text-end">{t('common.revenue')}</th>
                <th className="text-end">{t('common.directCost')}</th>
                <th className="text-end">{t('common.opex')}</th>
                <th className="text-end">{t('common.profit')}</th>
                <th className="text-end">{t('common.margin')}</th>
              </tr>
            </thead>
            <tbody>
              {shownGovs.map((gov) => {
                const isOpen = !!expanded[gov.key]
                const govBranches = rows
                  .filter((r) => r.govEn === gov.key)
                  .sort((a, b) => b.profit - a.profit)
                return (
                  <React.Fragment key={gov.key}>
                    <tr data-clickable="true" onClick={() => toggle(gov.key)} className="bg-[var(--surface-2)]">
                      <td>
                        <div className="flex items-center gap-1.5">
                          <ChevronDown
                            size={13}
                            className={`text-[var(--muted)] transition-transform ${isOpen ? '' : 'chev-collapsed'}`}
                          />
                          <span className="font-semibold text-[var(--navy)]">{pick(gov, 'gov')}</span>
                          <span className="text-[10px] text-[var(--muted)] num">
                            ({govBranches.length} {t('common.branchCount')})
                          </span>
                        </div>
                      </td>
                      <td className="text-end num font-medium">{fmt.moneyNumber(gov.revenue)}</td>
                      <td className="text-end num">{fmt.moneyNumber(gov.directCost)}</td>
                      <td className="text-end num">{fmt.moneyNumber(gov.opex)}</td>
                      <td className={`text-end num font-semibold ${gov.profit < 0 ? 'text-[#b91c1c]' : 'text-[#0a7a54]'}`}>
                        {fmt.moneyNumber(gov.profit)}
                      </td>
                      <td className="text-end num font-medium">{fmt.pct(gov.margin)}</td>
                    </tr>
                    {isOpen &&
                      govBranches.map((b) => (
                        <tr
                          key={b.id}
                          data-clickable="true"
                          onClick={() => navigate(`/branch-health?branch=${b.id}`)}
                        >
                          <td>
                            <div className="ps-6 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[var(--ink)]">{pick(b, 'name')}</span>
                              <span className="text-[10px] text-[var(--muted)]">· {pick(b, 'area')}</span>
                              {b.margin < group.margin - 5 && (
                                <Badge tone="warn">{t('profit.marginFlag')}</Badge>
                              )}
                            </div>
                          </td>
                          <td className="text-end num">{fmt.moneyNumber(b.revenue)}</td>
                          <td className="text-end num">{fmt.moneyNumber(b.directCost)}</td>
                          <td className="text-end num">{fmt.moneyNumber(b.opex)}</td>
                          <td className={`text-end num ${b.profit < 0 ? 'text-[#b91c1c]' : 'text-[var(--ink)]'}`}>
                            {fmt.moneyNumber(b.profit)}
                          </td>
                          <td className={`text-end num ${b.margin < 0 ? 'text-[#b91c1c]' : ''}`}>{fmt.pct(b.margin)}</td>
                        </tr>
                      ))}
                  </React.Fragment>
                )
              })}
              <tr className="bg-[#f4f7fa]">
                <td className="font-semibold text-[var(--navy)]">{t('common.total')}</td>
                <td className="text-end num font-semibold">{fmt.moneyNumber(shownGovs.reduce((s, g) => s + g.revenue, 0))}</td>
                <td className="text-end num">{fmt.moneyNumber(shownGovs.reduce((s, g) => s + g.directCost, 0))}</td>
                <td className="text-end num">{fmt.moneyNumber(shownGovs.reduce((s, g) => s + g.opex, 0))}</td>
                <td className="text-end num font-semibold text-[#0a7a54]">
                  {fmt.moneyNumber(shownGovs.reduce((s, g) => s + g.profit, 0))}
                </td>
                <td className="text-end num font-semibold">
                  {fmt.pct(
                    (() => {
                      const rev = shownGovs.reduce((s, g) => s + g.revenue, 0)
                      const p = shownGovs.reduce((s, g) => s + g.profit, 0)
                      return rev > 0 ? (p / rev) * 100 : 0
                    })(),
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('org.dataSource')} · {t('common.period')}: {fmt.monthLabel(month)}</p>
    </div>
  )
}
