import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Compass, Gauge, Info, ListChecks, RefreshCw, Scale, Sparkles } from 'lucide-react'
import { Badge, Bar, Card, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useData } from '../data/DataProvider'
import { useBsviModel } from '../data/useBsviModel'
import { useLiveShared } from '../lib/useLive'
import { BSVI_FRAMEWORK, bandOf } from '../data/bsvi'
import { alertThresholds } from '../data/platform'
import { delta, deriveAlerts, prevMonth, summarise } from '../data/analytics'
import { db } from '../lib/db'
import { backendEnabled, backendUpsert } from '../lib/backend'

const bandTone = { strong: 'pos', stable: 'teal', watch: 'warn', 'at-risk': 'neg', unmeasured: 'neutral' }

export default function BsviCycle() {
  const { t, fmt, pick, lang } = useLocale()
  const { can, me, logEvent } = useGovernance()
  const { metrics } = useData()
  const { month, months, setMonth, summary, composite, sov, totals, scopeRows, plans, reviews, settings } = useBsviModel()
  const cyclesQ = useLiveShared('bsvi_cycles', { order: '-createdAt' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(null)
  const [error, setError] = useState(null)

  const thresholds = useMemo(() => alertThresholds(settings), [settings])
  const warnings = useMemo(
    () => (month && scopeRows.length ? deriveAlerts(scopeRows, metrics, month, thresholds) : []),
    [scopeRows, metrics, month, thresholds],
  )

  const measuredDims = summary.filter((d) => d.score != null)
  const gapCount = summary.reduce(
    (n, d) => n + (d.gaps || []).filter((i) => (i.score == null ? !i.noTarget : i.score < 60)).length,
    0,
  )
  const openPlans = plans.filter((p) => p.status !== 'completed' && p.status !== 'cancelled')
  const atRisk = plans.filter((p) => p.status === 'at_risk')
  const completed = plans.filter((p) => p.status === 'completed')
  const avgProgress = openPlans.length
    ? Math.round(openPlans.reduce((s, p) => s + (Number(p.progress) || 0), 0) / openPlans.length)
    : 0
  const deliveredImpact = completed.reduce((s, p) => s + (Number(p.impact) || 0), 0)

  const prevMargin = useMemo(() => {
    const prev = prevMonth(month)
    if (!prev) return null
    const ids = new Set(scopeRows.map((r) => r.id))
    const rows = (metrics || []).filter((m) => m.month === prev && ids.has(m.branchId))
    return rows.length ? summarise(rows).margin : null
  }, [metrics, month, scopeRows])
  const marginMove = prevMargin == null ? null : totals.margin - prevMargin

  const scopeKey = scopeRows.length === 1 ? scopeRows[0].id : `n${scopeRows.length}`
  const cycleId = `cyc-${month}-${scopeKey}`
  const history = useMemo(
    () => (cyclesQ.data || []).filter((c) => c.scopeKey === scopeKey).slice(0, 6),
    [cyclesQ.data, scopeKey],
  )

  const stages = [
    {
      id: 'diagnose',
      icon: Compass,
      figure: composite.value == null ? '—' : String(composite.value),
      unit: '/100',
      detail: t('bsvi.cy.diagnoseDetail', { measured: measuredDims.length, gaps: gapCount }),
      to: '/bsvi/diagnose',
    },
    {
      id: 'decide',
      icon: Sparkles,
      figure: fmt.num(warnings.length),
      unit: '',
      detail: t('bsvi.cy.decideDetail', { critical: warnings.filter((w) => w.severity === 'critical').length }),
      to: '/decision-intelligence',
    },
    {
      id: 'act',
      icon: ListChecks,
      figure: fmt.num(openPlans.length),
      unit: '',
      detail: t('bsvi.cy.actDetail', { risk: atRisk.length, progress: avgProgress }),
      to: '/action-plans',
    },
    {
      id: 'measure',
      icon: Gauge,
      figure: marginMove == null ? '—' : `${marginMove > 0 ? '+' : ''}${fmt.pts(marginMove)}`,
      unit: t('bsvi.cy.pts'),
      detail: t('bsvi.cy.measureDetail', { margin: fmt.pct(totals.margin, 1), impact: fmt.moneyCompact(deliveredImpact) }),
      to: '/performance',
    },
    {
      id: 'learn',
      icon: Scale,
      figure: fmt.num(reviews.length),
      unit: '',
      detail: t('bsvi.cy.learnDetail', { last: reviews.length ? fmt.monthLabel(reviews[0].period) : '—' }),
      to: '/governance',
    },
  ]

  const recordCycle = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    setSaved(null)
    const row = {
      id: cycleId,
      scopeKey,
      scopeBranchId: scopeRows.length === 1 ? scopeRows[0].id : null,
      month,
      composite: composite.value,
      dimensions: summary.map((d) => ({ id: d.id, letter: d.letter, score: d.score, measured: d.measured, total: d.total })),
      weights: composite.parts,
      revenue: totals.revenue,
      margin: totals.margin,
      openActions: openPlans.length,
      atRiskActions: atRisk.length,
      warnings: warnings.length,
      note: note.trim(),
      recordedByEn: me?.nameEn || '',
      recordedByAr: me?.nameAr || '',
      createdAt: new Date().toISOString(),
    }
    try {
      if (backendEnabled) await backendUpsert('bsvi_cycles', cycleId, row, { branchId: row.scopeBranchId })
      await db.upsertShared('bsvi_cycles', row, cycleId, { visibleTo: 'public', writableBy: 'anyone' })
      await logEvent({
        action: 'bsvi.cycle_recorded',
        resourceType: 'bsvi_cycle',
        resourceId: cycleId,
        detail: `${month} · composite ${composite.value ?? '—'} · ${openPlans.length} open action(s)`,
      })
      cyclesQ.refetch?.()
      setSaved(cycleId)
      setNote('')
    } catch (err) {
      setError(err?.message || String(err))
    } finally {
      setBusy(false)
    }
  }

  if (!can('performance.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.bsviCycle')} subtitle={t('bsvi.cy.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const canRecord = can('performance.detail')

  return (
    <div className="rise">
      <PageIntro title={t('nav.bsviCycle')} subtitle={t('bsvi.cy.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Badge tone="warn">{t('bsvi.provisional')}</Badge>
        <span className="text-[10.5px] text-[var(--muted)]">{t('bsvi.cy.scopeLine', { month: fmt.monthLabel(month) })}</span>
        <a
          href={`https://doi.org/${BSVI_FRAMEWORK.doi}`}
          target="_blank"
          rel="noreferrer"
          className="text-[10.5px] text-[var(--muted)] hover:text-[var(--navy)] num"
          dir="ltr"
        >
          DOI {BSVI_FRAMEWORK.doi}
        </a>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2">
        {stages.map((stage, idx) => {
          const Icon = stage.icon
          return (
            <Link key={stage.id} to={stage.to} className="card p-3 flex flex-col hover:border-[var(--line-strong)]">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--surface-2)] text-[9px] num">{idx + 1}</span>
                  {t(`bsvi.cy.stage.${stage.id}`)}
                </span>
                <Icon size={13} className="text-[var(--teal)]" />
              </div>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-[22px] font-semibold text-[var(--navy)] num leading-none">{stage.figure}</span>
                {stage.unit && <span className="text-[10px] text-[var(--muted)]">{stage.unit}</span>}
              </div>
              <p className="text-[10.5px] text-[var(--muted)] leading-snug mt-1.5 flex-1">{stage.detail}</p>
              <span className="mt-2 text-[10.5px] font-medium text-[var(--navy)] flex items-center gap-1">
                {t('bsvi.cy.open')}
                <ArrowRight size={10} className="rtl:rotate-180" />
              </span>
            </Link>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <div className="lg:col-span-2">
          <Panel title={t('bsvi.cy.chain')} hint={t('bsvi.cy.chainSub')}>
            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              {summary.map((dim) => (
                <span
                  key={dim.id}
                  className="flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-1.5 py-1"
                >
                  <span className="grid h-4 w-4 place-items-center rounded bg-[var(--navy)] text-[9px] font-semibold text-white">
                    {dim.letter}
                  </span>
                  <span className="text-[10px] text-[var(--ink)] num">{dim.score == null ? '—' : dim.score}</span>
                </span>
              ))}
              <ArrowRight size={12} className="text-[var(--muted)] rtl:rotate-180" />
              <span className="rounded-md border border-[var(--teal)] bg-[var(--teal-soft)] px-1.5 py-1 text-[10px] font-medium text-[var(--ink)]">
                {t('bsvi.cy.mdi')}
              </span>
              <ArrowRight size={12} className="text-[var(--muted)] rtl:rotate-180" />
              <span className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-1.5 py-1 text-[10px] font-medium text-[var(--ink)]">
                {t('bsvi.cy.sov')}
              </span>
            </div>

            <div className="space-y-1.5">
              {sov.map((el) => {
                const band = bandOf(el.score)
                return (
                  <div key={el.id} className="flex items-center gap-2">
                    <span className="w-[42%] text-[11px] text-[var(--ink)] truncate">{pick(el, 'name')}</span>
                    <div className="flex-1">
                      {el.score == null ? (
                        <span className="text-[10px] text-[var(--muted)]">{t('bsvi.cy.unmeasured')}</span>
                      ) : (
                        <Bar value={el.score} tone={band === 'strong' ? 'pos' : band === 'stable' ? 'teal' : band === 'watch' ? 'warn' : 'neg'} />
                      )}
                    </div>
                    <span className="w-8 text-end text-[10.5px] num text-[var(--muted)]">{el.score == null ? '—' : el.score}</span>
                  </div>
                )
              })}
            </div>
            <p className="text-[10px] text-[var(--muted)] mt-2.5 leading-snug">{t('bsvi.cy.sovSub')}</p>
          </Panel>
        </div>

        <div>
          <Panel title={t('bsvi.cy.close')} hint={t('bsvi.cy.closeSub')}>
            {error && (
              <div className="mb-2">
                <Notice tone="neg">{error}</Notice>
              </div>
            )}
            <label className="block text-[10.5px] font-medium text-[var(--ink-soft)] mb-1" htmlFor="cycle-note">
              {t('bsvi.cy.closeNote')}
            </label>
            <textarea
              id="cycle-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={400}
              placeholder={t('bsvi.cy.closePlaceholder')}
              className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[11.5px] text-[var(--ink)] outline-none focus:border-[var(--teal)]"
            />
            <div className="flex items-center justify-between gap-2 mt-2">
              <span className="text-[9.5px] text-[var(--muted)] num">{note.length}/400</span>
              {saved ? (
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#0a7a54]">
                  <Check size={12} />
                  {t('bsvi.cy.closed')}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={recordCycle}
                  disabled={busy || !canRecord || composite.value == null}
                  className="btn !h-7 !text-[11px]"
                  title={!canRecord ? t('bsvi.cy.noPerm') : undefined}
                >
                  <RefreshCw size={12} />
                  {busy ? t('common.saving') : t('bsvi.cy.closeBtn')}
                </button>
              )}
            </div>
            {!canRecord && <p className="text-[10px] text-[var(--muted)] mt-1.5">{t('bsvi.cy.noPerm')}</p>}
            <p className="text-[10px] text-[var(--muted)] mt-2 leading-snug border-t border-[var(--line)] pt-2">
              {t('bsvi.cy.closeWhat', {
                composite: composite.value == null ? '—' : composite.value,
                actions: openPlans.length,
                month: fmt.monthLabel(month),
              })}
            </p>
          </Panel>
        </div>
      </div>

      <div className="mt-3">
        <Panel title={t('bsvi.cy.history')} hint={t('bsvi.cy.historySub')}>
          {history.length === 0 ? (
            <Empty title={t('bsvi.cy.empty')} />
          ) : (
            <div className="space-y-1.5">
              {history.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--line)] px-2 py-1.5">
                  <span className="text-[11px] font-medium text-[var(--ink)] min-w-[92px]">{fmt.monthLabel(c.month)}</span>
                  <Badge tone={bandTone[bandOf(c.composite)]}>
                    {t('bsvi.cy.composite')} <span className="num">{c.composite == null ? '—' : c.composite}</span>
                  </Badge>
                  <span className="flex items-center gap-1">
                    {(c.dimensions || []).map((d) => (
                      <span key={d.id} className="text-[9.5px] text-[var(--muted)] num">
                        {d.letter}
                        {d.score == null ? '—' : d.score}
                      </span>
                    ))}
                  </span>
                  <span className="text-[10px] text-[var(--muted)] num">
                    {t('bsvi.cy.actionsAtClose', { n: c.openActions ?? 0 })}
                  </span>
                  {c.note && (
                    <span className="text-[10.5px] text-[var(--ink-soft)] basis-full leading-snug">{c.note}</span>
                  )}
                  <span className="text-[9.5px] text-[var(--muted)] ms-auto num">{fmt.dateLabel(c.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
        <Info size={13} className="text-[var(--muted)] mt-0.5 shrink-0" />
        <p className="text-[10.5px] text-[var(--muted)] leading-snug">{lang === 'ar' ? BSVI_FRAMEWORK.noteAr : BSVI_FRAMEWORK.noteEn}</p>
      </div>
    </div>
  )
}
