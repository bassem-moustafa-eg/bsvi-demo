import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Info, ListPlus, TriangleAlert } from 'lucide-react'
import { Badge, Bar, Card, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useBsviModel } from '../data/useBsviModel'
import { basisKey, estimateImpact, moveFor } from '../data/bsviMoves'
import { BSVI_FRAMEWORK, bandOf } from '../data/bsvi'
import { db } from '../lib/db'
import { backendEnabled, backendUpsert } from '../lib/backend'

const bandTone = { strong: 'pos', stable: 'teal', watch: 'warn', 'at-risk': 'neg', unmeasured: 'neutral', partial: 'neutral' }
const WATCH_LINE = 60
const shownBand = (dim) => (dim.score == null ? 'unmeasured' : dim.coverage < 50 ? 'partial' : bandOf(dim.score))
const prioTone = { high: 'neg', medium: 'warn', low: 'neutral' }

function valueText(fmt, ind) {
  if (ind.value == null) return '—'
  if (ind.unit === 'percent') return fmt.pct(ind.value, 1)
  if (ind.unit === 'percentDelta') return `${ind.value > 0 ? '+' : ''}${fmt.pct(ind.value, 1)}`
  if (ind.unit === 'currency') return fmt.moneyCompact(ind.value)
  if (ind.unit === 'month') return String(ind.value)
  return fmt.num(ind.value)
}

export default function BsviDiagnose() {
  const { t, fmt, pick, lang } = useLocale()
  const { can, me, logEvent } = useGovernance()
  const { month, months, setMonth, summary, composite, totals, scopeRows, loading } = useBsviModel()
  const [selected, setSelected] = useState('financial')
  const [added, setAdded] = useState({})
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  const activeDim = summary.find((d) => d.id === selected) || summary[0]
  const singleBranch = scopeRows.length === 1 ? scopeRows[0] : null
  const scopeName = singleBranch ? pick(singleBranch, 'name') : t('bsvi.dx.scopeAll')

  const moves = useMemo(() => {
    if (!activeDim) return []
    return (activeDim.indicators || [])
      .filter((ind) => (ind.score == null ? !ind.noTarget : ind.score < WATCH_LINE))
      .sort((a, b) => (a.score == null ? -1 : a.score) - (b.score == null ? -1 : b.score))
      .slice(0, 3)
      .map((ind) => {
        const cat = moveFor(ind.id)
        return {
          key: `${activeDim.id}:${ind.id}`,
          dimension: activeDim.id,
          indicatorId: ind.id,
          indicator: ind,
          priority: cat.priority,
          days: cat.days,
          basis: cat.basis,
          impact: estimateImpact(cat.basis, totals),
          titleEn: cat.titleEn,
          titleAr: cat.titleAr,
          descEn: cat.descEn,
          descAr: cat.descAr,
        }
      })
  }, [activeDim, totals])

  const addMove = async (move) => {
    if (busy) return
    setBusy(move.key)
    setError(null)
    const id = `ap-${Date.now().toString(36)}-${move.indicatorId.slice(0, 6)}`
    const due = new Date()
    due.setDate(due.getDate() + move.days)
    const basisLine = t(basisKey(move.basis), { rate: `${((move.basis?.rate || 0) * 100).toFixed(1)}%` })
    const row = {
      id,
      branchId: singleBranch ? singleBranch.id : null,
      titleEn: move.titleEn,
      titleAr: move.titleAr,
      descEn: `${move.descEn} Raised from BSVI diagnosis (${move.indicator.nameEn}, ${month}). Estimate basis: ${basisLine}.`,
      descAr: `${move.descAr} أُنشئ من تشخيص BSVI (${move.indicator.nameAr}، ${month}). أساس التقدير: ${basisLine}.`,
      status: 'planned',
      priority: move.priority,
      progress: 0,
      dueDate: due.toISOString().slice(0, 10),
      impact: move.impact,
      ownerEn: me?.nameEn || me?.name || '',
      ownerAr: me?.nameAr || me?.nameEn || '',
      dimension: move.dimension,
      indicatorId: move.indicatorId,
      source: 'bsvi-diagnosis',
      createdAt: new Date().toISOString(),
    }
    try {
      // Write to the server first: the row is only claimed as saved once
      // Postgres accepted it under this account's scope.
      if (backendEnabled) await backendUpsert('action_plans', id, row, { branchId: row.branchId })
      await db.insertShared('action_plans', row, id, { visibleTo: 'public', writableBy: 'anyone' })
      await logEvent({
        action: 'bsvi.move_created',
        resourceType: 'action_plan',
        resourceId: id,
        detail: `${move.indicatorId} → ${move.titleEn} (${month})`,
      })
      setAdded((prev) => ({ ...prev, [move.key]: id }))
    } catch (err) {
      setError(err?.message || String(err))
    } finally {
      setBusy(null)
    }
  }

  if (!can('performance.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.bsviDiagnose')} subtitle={t('bsvi.dx.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.bsviDiagnose')} subtitle={t('bsvi.dx.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Badge tone="warn">{t('bsvi.provisional')}</Badge>
        <span className="text-[10.5px] text-[var(--muted)]">
          {t('bsvi.dx.scopeLine', { scope: scopeName, month: fmt.monthLabel(month) })}
        </span>
        <span className="text-[10.5px] text-[var(--muted)] num" dir="ltr">
          {BSVI_FRAMEWORK.version}
        </span>
      </div>

      {error && (
        <div className="mb-3">
          <Notice tone="neg">{error}</Notice>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2 mb-4">
        {summary.map((dim) => {
          const band = shownBand(dim)
          const active = dim.id === activeDim?.id
          return (
            <button
              key={dim.id}
              type="button"
              onClick={() => setSelected(dim.id)}
              className={`card p-2.5 text-start transition ${active ? 'ring-1' : ''}`}
              style={active ? { borderColor: 'var(--teal)', boxShadow: '0 0 0 1px var(--teal)' } : undefined}
              aria-pressed={active}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-[var(--navy)] text-[11px] font-semibold text-white">
                  {dim.letter}
                </span>
                <span className="text-[15px] font-semibold text-[var(--navy)] num">{dim.score == null ? '—' : dim.score}</span>
              </div>
              <div className="mt-1.5 text-[11px] font-medium text-[var(--ink)] leading-tight">{pick(dim, 'name')}</div>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge tone={bandTone[band]}>{t(`bsvi.band.${band}`)}</Badge>
                <span className="text-[9.5px] text-[var(--muted)] num">
                  {dim.measured}/{dim.total}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      {activeDim && (
        <>
          <Card className="p-3 mb-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-[13px] font-semibold text-[var(--navy)]">{pick(activeDim, 'name')}</h2>
                <p className="text-[11.5px] text-[var(--ink-soft)] leading-snug mt-0.5 max-w-[68ch]">{pick(activeDim, 'def')}</p>
                <p className="text-[11px] text-[var(--muted)] mt-1.5 italic">“{pick(activeDim, 'ask')}”</p>
              </div>
              <div className="text-end shrink-0">
                <div className="text-[24px] font-semibold text-[var(--navy)] num leading-none">
                  {activeDim.score == null ? '—' : activeDim.score}
                </div>
                <div className="text-[10px] text-[var(--muted)] mt-1">{t('bsvi.dx.score')}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
              <Kpi label={t('bsvi.dx.measured')} value={`${activeDim.measured}/${activeDim.total}`} tone="teal" />
              <Kpi label={t('bsvi.dx.gaps')} value={fmt.num(moves.length)} tone={moves.length ? 'warn' : 'pos'} />
              <Kpi label={t('bsvi.dx.weight')} value={fmt.pct(composite.parts.find((p) => p.id === activeDim.id)?.weight ?? 0, 0)} />
              <Kpi label={t('bsvi.dx.band')} value={t(`bsvi.band.${shownBand(activeDim)}`)} tone={bandTone[shownBand(activeDim)]} />
            </div>
          </Card>

          <Grid cols={1} className="!grid-cols-1">
            <Panel title={t('bsvi.dx.evidence')} hint={t('bsvi.dx.evidenceSub')}>
              <div className="overflow-x-auto -mx-1">
                <table className="w-full text-[11px] border-collapse min-w-[640px]">
                  <thead>
                    <tr className="text-[var(--muted)] text-[10px] uppercase tracking-wide">
                      <th className="text-start font-medium py-1.5 px-1.5">{t('bsvi.dx.indicator')}</th>
                      <th className="text-end font-medium py-1.5 px-1.5">{t('bsvi.dx.value')}</th>
                      <th className="text-end font-medium py-1.5 px-1.5">{t('bsvi.dx.target')}</th>
                      <th className="text-start font-medium py-1.5 px-1.5 w-[130px]">{t('bsvi.dx.scoreCol')}</th>
                      <th className="text-start font-medium py-1.5 px-1.5">{t('bsvi.dx.source')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeDim.indicators.map((ind) => (
                      <tr key={ind.id} className="border-t border-[var(--line)] align-top">
                        <td className="py-1.5 px-1.5">
                          <div className="font-medium text-[var(--ink)]">{pick(ind, 'name')}</div>
                          <div className="text-[10px] text-[var(--muted)]">
                            {ind.status === 'measured' ? t('bsvi.dx.statusMeasured') : t('bsvi.dx.statusMissing')}
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-end num whitespace-nowrap">{valueText(fmt, ind)}</td>
                        <td className="py-1.5 px-1.5 text-end num whitespace-nowrap text-[var(--muted)]">
                          {ind.target == null
                            ? t('bsvi.dx.noTarget')
                            : ind.unit === 'percent'
                              ? fmt.pct(ind.target, 0)
                              : fmt.num(ind.target)}
                        </td>
                        <td className="py-1.5 px-1.5">
                          {ind.score == null ? (
                            <span className="text-[10px] text-[var(--muted)]">—</span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Bar value={ind.score} tone={ind.score >= 60 ? 'teal' : ind.score >= 45 ? 'warn' : 'neg'} className="w-[70px]" />
                              <span className="num text-[10px] text-[var(--muted)]">{Math.round(ind.score)}</span>
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-1.5">
                          <code className="text-[9.5px] text-[var(--muted)] leading-tight block" dir="ltr">
                            {ind.evidence}
                          </code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </Grid>

          <div className="mt-3">
            <Panel
              title={t('bsvi.dx.moves')}
              hint={t('bsvi.dx.movesSub')}
              action={
                <Link to="/action-plans" className="text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72] flex items-center gap-1">
                  {t('bsvi.dx.openPlan')}
                  <ArrowRight size={11} className="rtl:rotate-180" />
                </Link>
              }
            >
              {moves.length === 0 ? (
                <div className="flex items-start gap-2 text-[11.5px] text-[var(--ink-soft)]">
                  <Check size={13} className="text-[var(--pos)] mt-0.5 shrink-0" />
                  <span>{t('bsvi.dx.noMoves')}</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {moves.map((move) => {
                    const doneId = added[move.key]
                    return (
                      <div key={move.key} className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-[12px] font-semibold text-[var(--ink)] leading-snug">
                              {lang === 'ar' ? move.titleAr : move.titleEn}
                            </h3>
                            <p className="text-[11px] text-[var(--ink-soft)] leading-snug mt-1 max-w-[80ch]">
                              {lang === 'ar' ? move.descAr : move.descEn}
                            </p>
                          </div>
                          <Badge tone={prioTone[move.priority]}>{t(`plans.priority.${move.priority}`)}</Badge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2.5 text-[10.5px]">
                          <div>
                            <div className="text-[var(--muted)] uppercase tracking-wide text-[9.5px] mb-0.5">{t('bsvi.dx.why')}</div>
                            <div className="text-[var(--ink)]">
                              {pick(move.indicator, 'name')}
                              <span className="text-[var(--muted)] num">
                                {' · '}
                                {valueText(fmt, move.indicator)}
                              </span>
                            </div>
                          </div>
                          <div>
                            <div className="text-[var(--muted)] uppercase tracking-wide text-[9.5px] mb-0.5">{t('bsvi.dx.impact')}</div>
                            <div className="text-[var(--ink)] num">
                              {move.impact ? fmt.moneyCompact(move.impact) : '—'}
                            </div>
                            <div className="text-[9.5px] text-[var(--muted)] leading-tight">
                              {t(basisKey(move.basis), { rate: `${((move.basis?.rate || 0) * 100).toFixed(1)}%` })}
                            </div>
                          </div>
                          <div>
                            <div className="text-[var(--muted)] uppercase tracking-wide text-[9.5px] mb-0.5">{t('bsvi.dx.due')}</div>
                            <div className="text-[var(--ink)] num">
                              {fmt.dateLabel(new Date(Date.now() + move.days * 86400000).toISOString())}
                            </div>
                            <div className="text-[9.5px] text-[var(--muted)]">{t('bsvi.dx.daysFromNow', { n: move.days })}</div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-[var(--line)]">
                          <span className="text-[10px] text-[var(--muted)]">{t('bsvi.dx.note')}</span>
                          {doneId ? (
                            <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#0a7a54] shrink-0">
                              <Check size={12} />
                              {t('bsvi.dx.added')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addMove(move)}
                              disabled={busy === move.key}
                              className="btn !h-7 !text-[11px] shrink-0"
                            >
                              <ListPlus size={12} />
                              {busy === move.key ? t('common.saving') : t('bsvi.dx.addPlan')}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Panel>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
            <Info size={13} className="text-[var(--muted)] mt-0.5 shrink-0" />
            <p className="text-[10.5px] text-[var(--muted)] leading-snug">
              {lang === 'ar' ? BSVI_FRAMEWORK.noteAr : BSVI_FRAMEWORK.noteEn}
            </p>
          </div>
        </>
      )}

      {loading && !summary.length && <Empty title={t('common.loading')} />}
    </div>
  )
}
