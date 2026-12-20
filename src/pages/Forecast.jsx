import React, { useMemo, useState } from 'react'
import { Badge, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel, Segmented } from '../components/Ui'
import MonthSourceNote from '../components/MonthSourceNote'
import { useLocale } from '../i18n/LocaleProvider'
import { intelCopy } from '../i18n/intelCopy'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useSector } from '../data/SectorProvider'
import { deriveAlerts, prevMonth } from '../data/analytics'
import { comparable, useMonthSource } from '../data/monthSource'
import { alertThresholds } from '../data/platform'
import { sectorAlerts } from '../data/sectorAnalytics'
import {
  costOfInaction, dataQuality, detectAnomalies, rankActions, seasonalForecast, seriesFor,
} from '../data/predict'

const makeT = (lang) => (key, vars) => {
  const raw = intelCopy[lang]?.[key] ?? intelCopy.en?.[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const BASE_KEYS = ['revenue', 'profit', 'margin']

export default function Forecast() {
  const { lang, fmt, pick } = useLocale()
  const f = makeT(lang)
  const { branches, metrics, month, months, setMonth, loading } = useData()
  const src = useMonthSource()
  const { settings } = useGovernance()
  const { sector, metrics: sectorMetrics, thresholds } = useSector()
  const [tab, setTab] = useState('forecast')

  // The columns this screen measures: the universal three plus whatever the
  // sector's own template declares, so a restaurant is scored on covers and food
  // cost as well, and a lender on portfolio quality.
  const keys = useMemo(() => {
    const sectorKeys = (sectorMetrics || []).map((m) => m.key).filter(Boolean)
    return [...new Set([...BASE_KEYS, ...sectorKeys])]
  }, [sectorMetrics])

  const model = useMemo(() => {
    if (!month) return null
    // Profit and margin are not stored columns: they are the stored revenue
    // minus the stored direct cost and opex, so they are derived here once and
    // every section below reads the same figures.
    const enriched = metrics.map((r) => {
      const revenue = Number.isFinite(+r.revenue) ? +r.revenue : 0
      const cost = (Number.isFinite(+r.directCost) ? +r.directCost : 0) + (Number.isFinite(+r.opex) ? +r.opex : 0)
      const profit = revenue - cost
      return { ...r, profit, margin: revenue > 0 ? (profit / revenue) * 100 : 0 }
    })
    const rows = src.rowsFor(month)
    const byId = new Map(rows.map((r) => [r.id, r]))
    const comparableRows = comparable(rows, src.rowsFor(prevMonth(month))).rows
    const base = deriveAlerts(comparableRows, enriched, month, alertThresholds(settings))
    const alerts = sector && sectorMetrics.length
      ? [...sectorAlerts(rows, sector, month), ...base.filter((a) => a.kind === 'loss' || a.kind === 'drop')]
      : base

    // Cost of inaction for every alert, with its arithmetic attached.
    const costs = alerts.map((a) => {
      const row = byId.get(a.branchId)
      return { alert: a, row, cost: costOfInaction(a, row, null) }
    })

    // Forecast the profit line per branch, from that branch's own periods.
    const forecasts = rows.map((b) => {
      const series = seriesFor(enriched, b.id, 'profit')
      return { branch: b, series, fit: seasonalForecast(series, 3) }
    })

    const anomalies = detectAnomalies(enriched, branches, month, keys)
    const quality = dataQuality(enriched, branches, month, keys)

    // One ranked list: each measured cost becomes an action with the number of
    // stored figures a manager has to move to close it.
    const actions = rankActions(
      costs.filter((c) => c.cost.measurable).map((c) => ({
        id: c.alert.id,
        kind: c.alert.kind,
        branchId: c.alert.branchId,
        nameEn: c.alert.nameEn,
        nameAr: c.alert.nameAr,
        pct: c.alert.pct,
        threshold: c.alert.threshold,
        impact: c.cost.monthly,
        effort: c.alert.kind === 'loss' ? 2 : 1,
        working: c.cost.working,
      })),
    )

    const totalImpact = actions.reduce((a, x) => a + x.impact, 0)
    return { rows, costs, forecasts, anomalies, quality, actions, totalImpact }
  }, [branches, metrics, month, months, settings, sector, sectorMetrics, keys, src])

  if (loading || !model) return <Empty title={f('fc.loading')} />
  if (!month || !model.rows.length) return <Empty title={f('fc.noData')} />

  const { costs, forecasts, anomalies, quality, actions, totalImpact } = model

  // What the seasonality step did on this data, printed under the table: either
  // the factors it applied and how many months they rest on, or the reason it
  // applied none.
  const applied = forecasts.filter((x) => x.fit.ok && x.fit.seasonalApplied)
  const shortHistory = forecasts.find((x) => x.fit.ok && x.fit.seasonal && !x.fit.seasonal.ok)
  const seasonalNote = applied.length
    ? f('fc.forecast.seasonalOn', { n: applied[0].fit.seasonal.months, b: applied.length, total: forecasts.length })
    : shortHistory
      ? f('fc.forecast.seasonalOff', { n: shortHistory.fit.seasonal.observed, need: shortHistory.fit.seasonal.needed })
      : f('fc.forecast.seasonalNone')
  const measurable = costs.filter((c) => c.cost.measurable)
  const unmeasurable = costs.filter((c) => !c.cost.measurable)

  const kindLabel = (k) => {
    const known = intelCopy[lang]?.[`fc.kind.${k}`] ?? intelCopy.en?.[`fc.kind.${k}`]
    return known || k
  }

  const metricLabel = (key) => {
    const m = (sectorMetrics || []).find((x) => x.key === key)
    if (m) return lang === 'ar' ? m.nameAr || m.nameEn : m.nameEn
    return f(`fc.key.${key}`)
  }

  const workingLine = (working) =>
    working.map((w) => `${f(`fc.w.${w.key}`)} ${fmt.num(w.value)}`).join(' · ')

  return (
    <div className="rise">
      <PageIntro
        title={f('fc.title')}
        subtitle={f('fc.sub')}
      >
        <MonthSelect value={month} months={months} onChange={setMonth} />
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />

      <Grid cols={4}>
        <Kpi label={f('fc.kpi.period')} value={month} tone="neutral" />
        <Kpi label={f('fc.kpi.cost')} value={fmt.money(measurable.reduce((a, c) => a + c.cost.monthly, 0))} tone="neg" hint={f('fc.kpi.costHint', { n: measurable.length })} />
        <Kpi label={f('fc.kpi.anomalies')} value={fmt.num(anomalies.length)} tone={anomalies.length ? 'warn' : 'pos'} hint={f('fc.kpi.anomaliesHint')} />
        <Kpi label={f('fc.kpi.quality')} value={`${quality.overall}%`} tone={quality.overall >= 95 ? 'pos' : 'warn'} hint={f('fc.kpi.qualityHint', { n: quality.rows })} />
      </Grid>

      <div className="mt-4">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'forecast', label: f('fc.tab.forecast') },
            { value: 'cost', label: f('fc.tab.cost') },
            { value: 'anomaly', label: f('fc.tab.anomaly') },
            { value: 'actions', label: f('fc.tab.actions') },
            { value: 'quality', label: f('fc.tab.quality') },
          ]}
        />
      </div>

      <Panel className="mt-4" title={f(`fc.method.${tab}`)}>
        <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">{f(`fc.methodBody.${tab}`)}</p>
      </Panel>

      {tab === 'forecast' && (
        <Panel className="mt-4" title={f('fc.forecast.title')} hint={f('fc.forecast.sub', { n: forecasts.length })}>
          <div className="overflow-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-[var(--muted)] text-[11px] uppercase tracking-wide">
                  <th className="text-start py-2">{f('fc.col.branch')}</th>
                  <th className="text-end py-2">{f('fc.col.last')}</th>
                  <th className="text-end py-2">{f('fc.col.next1')}</th>
                  <th className="text-end py-2">{f('fc.col.next2')}</th>
                  <th className="text-end py-2">{f('fc.col.next3')}</th>
                  <th className="text-end py-2">{f('fc.col.band')}</th>
                  <th className="text-end py-2">{f('fc.col.fit')}</th>
                </tr>
              </thead>
              <tbody>
                {forecasts.map(({ branch, fit }) => (
                  <tr key={branch.id} className="border-t border-[var(--line)]">
                    <td className="py-2">{pick(branch, 'name')}</td>
                    {fit.ok && fit.r2 < 0.25 ? (
                      <>
                        <td className="py-2 text-end tabular-nums">{fmt.money(fit.lastValue)}</td>
                        <td className="py-2 text-[11.5px] text-[var(--muted)]" colSpan={5}>
                          {f('fc.forecast.weak', { r2: Math.round(fit.r2 * 100), n: fit.periods })}
                        </td>
                      </>
                    ) : fit.ok ? (
                      <>
                        <td className="py-2 text-end tabular-nums">{fmt.money(fit.lastValue)}</td>
                        {fit.projected.map((p, j) => {
                          // The assumption behind this very number: the fitted
                          // monthly step carried forward from the value before it.
                          const prevValue = j === 0 ? fit.lastValue : fit.projected[j - 1].value
                          const step = p.value - prevValue
                          return (
                            <td key={p.month} className="py-2 text-end tabular-nums">
                              {fmt.money(p.value)}
                              <span className="block text-[10px] text-[var(--muted)]">
                                {f('fc.assump.step', { step: `${step >= 0 ? '+' : '−'}${fmt.money(Math.abs(step))}` })}
                              </span>
                            </td>
                          )
                        })}
                        <td className="py-2 text-end tabular-nums text-[var(--muted)]">
                          ± {fmt.money(fit.projected[0].half)}
                          <span className="block text-[10px]">{f('fc.assump.band')}</span>
                        </td>
                        <td className="py-2 text-end tabular-nums">
                          <Badge tone={fit.r2 >= 0.5 ? 'pos' : fit.r2 >= 0.2 ? 'warn' : 'neutral'}>{Math.round(fit.r2 * 100)}%</Badge>
                        </td>
                      </>
                    ) : (
                      <td className="py-2 text-[var(--muted)]" colSpan={6}>
                        {f('fc.forecast.notEnough', { n: fit.periods })}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">{f('fc.assump.slopeNote')}</p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
            {f('fc.forecast.assume', { n: forecasts.find((x) => x.fit.ok)?.fit.n || 0, t: (forecasts.find((x) => x.fit.ok)?.fit.t || 0).toFixed(3) })}
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--muted)]">{seasonalNote}</p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--muted)]">{f('fc.forecast.notModelled')}</p>
        </Panel>
      )}

      {tab === 'cost' && (
        <Panel className="mt-4" title={f('fc.cost.title')} sub={f('fc.cost.sub')}>
          {costs.length === 0 && <Empty title={f('fc.cost.none')} />}
          <div className="space-y-2">
            {costs.map(({ alert, cost }) => (
              <div key={alert.id} className="rounded-lg border border-[var(--line)] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-medium">
                      {lang === 'ar' ? alert.nameAr || alert.nameEn : alert.nameEn} · {kindLabel(alert.kind)}
                    </div>
                    <div className="text-[11.5px] text-[var(--muted)] mt-0.5">
                      {f('fc.cost.reported')} {fmt.pct(alert.pct, 2)}
                      {alert.threshold != null ? ` · ${f('fc.cost.threshold')} ${fmt.pct(alert.threshold, 2)}` : ''}
                    </div>
                  </div>
                  <div className="text-end">
                    {cost.measurable ? (
                      <div className="text-[15px] font-semibold tabular-nums text-[var(--neg)]">{fmt.money(cost.monthly)}</div>
                    ) : (
                      <div className="text-[11.5px] text-[var(--muted)] max-w-[180px]">{f('fc.cost.notMeasurable')}</div>
                    )}
                    <div className="text-[10.5px] text-[var(--muted)]">{f('fc.cost.perMonth')}</div>
                  </div>
                </div>
                {cost.measurable && (
                  <div className="mt-2 text-[11px] text-[var(--muted)] tabular-nums">{workingLine(cost.working)}</div>
                )}
              </div>
            ))}
          </div>
          {unmeasurable.length > 0 && (
            <p className="mt-3 text-[11.5px] text-[var(--muted)]">{f('fc.cost.unmeasured', { n: unmeasurable.length })}</p>
          )}
        </Panel>
      )}

      {tab === 'anomaly' && (
        <Panel className="mt-4" title={f('fc.anomaly.title')} sub={f('fc.anomaly.sub')}>
          {anomalies.length === 0 ? (
            <Empty title={f('fc.anomaly.none')} />
          ) : (
            <div className="overflow-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-[var(--muted)] text-[11px] uppercase tracking-wide">
                    <th className="text-start py-2">{f('fc.col.branch')}</th>
                    <th className="text-start py-2">{f('fc.col.metric')}</th>
                    <th className="text-end py-2">{f('fc.col.value')}</th>
                    <th className="text-end py-2">{f('fc.col.ownZ')}</th>
                    <th className="text-end py-2">{f('fc.col.peerZ')}</th>
                  </tr>
                </thead>
                <tbody>
                  {anomalies.map((a) => (
                    <tr key={a.id} className="border-t border-[var(--line)]">
                      <td className="py-2">{lang === 'ar' ? a.nameAr || a.nameEn : a.nameEn}</td>
                      <td className="py-2">{metricLabel(a.key)}</td>
                      <td className="py-2 text-end tabular-nums">{fmt.num(a.value)}</td>
                      <td className="py-2 text-end tabular-nums">
                        <Badge tone={Math.abs(a.ownZ) >= 2 ? 'warn' : 'neutral'}>{a.ownZ.toFixed(2)}σ</Badge>
                      </td>
                      <td className="py-2 text-end tabular-nums">
                        <Badge tone={Math.abs(a.peerZ) >= 2 ? 'warn' : 'neutral'}>{a.peerZ.toFixed(2)}σ</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-[11.5px] text-[var(--muted)]">{f('fc.anomaly.note')}</p>
        </Panel>
      )}

      {tab === 'actions' && (
        <Panel className="mt-4" title={f('fc.actions.title')} hint={f('fc.actions.sub', { total: fmt.money(totalImpact) })}>
          {actions.length === 0 ? (
            <Empty title={f('fc.actions.none')} />
          ) : (
            <ol className="space-y-2">
              {actions.map((a, i) => (
                <li key={a.id} className="rounded-lg border border-[var(--line)] p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[13px] font-medium">
                        <span className="text-[var(--muted)] me-2">{i + 1}.</span>
                        {lang === 'ar' ? a.nameAr || a.nameEn : a.nameEn} · {kindLabel(a.kind)}
                      </div>
                      <div className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">{workingLine(a.working)}</div>
                    </div>
                    <div className="text-end shrink-0">
                      <div className="text-[14px] font-semibold tabular-nums">{fmt.money(a.impact)}</div>
                      <div className="text-[10.5px] text-[var(--muted)]">
                        {f('fc.actions.effort', { n: a.effort })} · {fmt.money(a.perEffort)}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}

      {tab === 'quality' && (
        <Panel className="mt-4" title={f('fc.quality.title')} hint={f('fc.quality.sub', { score: quality.overall, fields: keys.length })}>
          <div className="overflow-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-[var(--muted)] text-[11px] uppercase tracking-wide">
                  <th className="text-start py-2">{f('fc.col.branch')}</th>
                  <th className="text-end py-2">{f('fc.col.score')}</th>
                  <th className="text-start py-2">{f('fc.col.missing')}</th>
                  <th className="text-start py-2">{f('fc.col.outliers')}</th>
                </tr>
              </thead>
              <tbody>
                {quality.entries.map((e) => (
                  <tr key={e.id} className="border-t border-[var(--line)]">
                    <td className="py-2">{lang === 'ar' ? e.nameAr || e.nameEn : e.nameEn}</td>
                    <td className="py-2 text-end tabular-nums">
                      <Badge tone={e.score === 100 ? 'pos' : e.score >= 80 ? 'warn' : 'neg'}>{e.score}%</Badge>
                    </td>
                    <td className="py-2 text-[11.5px] text-[var(--muted)]">
                      {e.missing.length ? e.missing.map(metricLabel).join('، ') : f('fc.quality.none')}
                    </td>
                    <td className="py-2 text-[11.5px] text-[var(--muted)]">
                      {e.outliers.length ? e.outliers.map(metricLabel).join('، ') : f('fc.quality.none')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  )
}
