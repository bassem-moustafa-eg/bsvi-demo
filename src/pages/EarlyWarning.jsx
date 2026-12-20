import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Info, ShieldAlert } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel, Segmented } from '../components/Ui'
import MonthSourceNote from '../components/MonthSourceNote'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { alertThresholds } from '../data/platform'
import { alertCopy, deriveAlerts, prevMonth, TOLERANCE } from '../data/analytics'
import { comparable, useMonthSource } from '../data/monthSource'
import { useSector } from '../data/SectorProvider'
import { sectorAlerts } from '../data/sectorAnalytics'
import { basisFor } from '../data/thresholdBasis'

const tone = { critical: 'neg', warning: 'warn', info: 'info' }

function SeverityIcon({ severity }) {
  const cls =
    severity === 'critical' ? 'text-[var(--neg)] bg-[var(--neg-soft)]' : severity === 'warning' ? 'text-[var(--warn)] bg-[var(--warn-soft)]' : 'text-[#1d4ed8] bg-[var(--info-soft)]'
  return (
    <span className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${cls}`}>
      {severity === 'info' ? <Info size={12.5} /> : <AlertTriangle size={12.5} />}
    </span>
  )
}

export default function EarlyWarning() {
  const { t, fmt, pick, lang } = useLocale()
  const { branches, metrics, month, months, setMonth, loading } = useData()
  const src = useMonthSource()
  const { settings } = useGovernance()
  const { sector, metrics: sectorMetrics, thresholds } = useSector()
  const [severity, setSeverity] = useState('all')

  const model = useMemo(() => {
    if (!month) return null
    const rows = src.rowsFor(month)
    // A company with a sector is warned on its own metrics, at the levels the
    // sector template sets; the base alerts stay for the universal cases.
    // The drop test compares this month with the imported month before, so a
    // branch whose figures now come from approved entries is left out of it.
    const comparableRows = comparable(rows, src.rowsFor(prevMonth(month))).rows
    const base = deriveAlerts(comparableRows, metrics, month, alertThresholds(settings))
    const alerts = sector && sectorMetrics.length ? [...sectorAlerts(rows, sector, month), ...base.filter((a) => a.kind === 'loss' || a.kind === 'drop')] : base
    return { rows, alerts, group: rows.reduce((s, r) => s + r.portfolio, 0) }
  }, [branches, metrics, month, settings, sector, sectorMetrics, src])

  if (loading || !model) return <Empty title={t('common.loading')} />
  if (!month || !model.rows.length) return <Empty title={t('common.noData')} />

  const { rows, alerts } = model
  const filtered = severity === 'all' ? alerts : alerts.filter((a) => a.severity === severity)
  const grouped = []
  const index = new Map()
  for (const alert of filtered) {
    if (!index.has(alert.branchId)) {
      index.set(alert.branchId, { branchId: alert.branchId, nameEn: alert.nameEn, nameAr: alert.nameAr, items: [] })
      grouped.push(index.get(alert.branchId))
    }
    index.get(alert.branchId).items.push(alert)
  }

  const branchById = new Map(rows.map((r) => [r.id, r]))
  const critical = alerts.filter((a) => a.severity === 'critical').length
  const warning = alerts.filter((a) => a.severity === 'warning').length
  const info = alerts.filter((a) => a.severity === 'info').length

  return (
    <div className="rise">
      <PageIntro title={t('nav.earlyWarning')} subtitle={t('page.earlyWarning.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />

      <Grid cols={4}>
        <Kpi label={t('common.critical')} value={fmt.num(critical)} tone={critical ? 'neg' : 'pos'} />
        <Kpi label={t('common.warning')} value={fmt.num(warning)} tone={warning ? 'warn' : 'pos'} />
        <Kpi label={t('common.info')} value={fmt.num(info)} tone="info" />
        <Kpi
          label={t('common.branch')}
          value={fmt.num(grouped.filter((g) => g.items.some((i) => i.severity !== 'info')).length)}
          hint={`${t('common.branchCount')}: ${fmt.num(rows.length)}`}
        />
      </Grid>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-4 mb-2">
        <div className="flex items-center gap-2">
          <ShieldAlert size={14} className="text-[var(--muted)]" />
          <span className="text-[11.5px] font-medium text-[var(--ink)]">{t('ew.filters')}</span>
        </div>
        <Segmented
          value={severity}
          onChange={setSeverity}
          options={[
            { value: 'all', label: t('common.all'), count: alerts.length },
            { value: 'critical', label: t('common.critical'), count: critical },
            { value: 'warning', label: t('common.warning'), count: warning },
            { value: 'info', label: t('common.info'), count: info },
          ]}
        />
      </div>

      {grouped.length === 0 ? (
        <Panel title={t('nav.earlyWarning')}>
          <Empty
            title={t('ew.none')}
            hint={
              sector && Object.keys(thresholds?.metrics || {}).length
                ? `${t('common.threshold')}: ${Object.entries(thresholds.metrics)
                    .map(([id, rule]) => `${(sectorMetrics.find((m) => m.id === id) || { nameEn: id }).nameEn} ${rule.warn}`)
                    .join(' · ')}`
                : `${t('common.threshold')}: ${t('common.par')} ${fmt.pct(TOLERANCE.par, 0)} · ${t('common.collection')} ${fmt.pct(TOLERANCE.collection, 0)}`
            }
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {grouped.map((group) => {
            const branch = branchById.get(group.branchId)
            return (
              <Panel
                key={group.branchId}
                title={pick(group, 'name')}
                hint={branch ? `${pick(branch, 'gov')} · ${pick(branch, 'area')}` : ''}
                action={
                  <Link
                    to={`/branch-health?branch=${group.branchId}`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72] whitespace-nowrap"
                  >
                    {t('ew.openBranch')}
                    <ArrowRight size={11} className="rtl-flip" />
                  </Link>
                }
                bodyClass="!p-0"
              >
                <div>
                  {group.items.map((alert) => {
                    const copy = alertCopy(alert, t, fmt, pick)
                    const basis = alert.kind === 'sector' ? basisFor(thresholds, alert.metricId, lang) : null
                    return (
                      <div key={alert.id} className="px-4 py-3 border-b border-[#eef2f6] last:border-0">
                        <div className="flex items-start gap-2">
                          <SeverityIcon severity={alert.severity} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[12px] font-semibold text-[var(--ink)]">{copy.title}</span>
                              <Badge tone={tone[alert.severity]}>
                                {t(alert.severity === 'critical' ? 'common.critical' : alert.severity === 'warning' ? 'common.warning' : 'common.info')}
                              </Badge>
                            </div>
                            <p className="text-[11.5px] text-[var(--muted)] mt-0.5 leading-snug">{copy.body}</p>
                            {basis ? (
                              <p className="text-[10px] text-[var(--muted)] mt-1 leading-snug" title={basis.basis}>
                                {t('ew.benchmark')}:{' '}
                                {basis.src ? (
                                  <a href={basis.src} target="_blank" rel="noreferrer" className="underline decoration-dotted hover:text-[var(--ink)]">
                                    {basis.name || basis.src}
                                  </a>
                                ) : (
                                  basis.name
                                )}
                              </p>
                            ) : null}
                            <div className="mt-1.5 rounded-sm bg-[var(--surface-2)] border border-[var(--line)] px-2 py-1.5">
                              <div className="text-[9.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">
                                {t('common.recommended')}
                              </div>
                              <p className="text-[11px] text-[var(--ink-soft)] leading-snug mt-0.5">{copy.action}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Panel>
            )
          })}
        </div>
      )}
      <p className="text-[10.5px] text-[var(--muted)] mt-3">
        {t('org.dataSource')} · {fmt.monthLabel(month)} ·{' '}
        {sector && Object.keys(thresholds?.metrics || {}).length
          ? `${t('common.threshold')}: ${Object.entries(thresholds.metrics)
              .map(([id, rule]) => `${(sectorMetrics.find((m) => m.id === id) || { nameEn: id }).nameEn} ${rule.warn}`)
              .join(', ')} · ${t('ew.sectorThresholds')}`
          : `${t('common.threshold')}: ${t('common.par')} ${fmt.pct(TOLERANCE.par, 0)}, ${t('common.collection')} ${fmt.pct(TOLERANCE.collection, 0)}`}
      </p>
    </div>
  )
}
