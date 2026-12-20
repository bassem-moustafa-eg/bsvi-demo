import React, { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Info, Save, ShieldAlert } from 'lucide-react'
import { Badge, Bar, Card, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel } from '../components/Ui'
import { Notice, NoAccess, Tabs } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { alertThresholds } from '../data/platform'
import { branchRollup, deriveAlerts, summarise } from '../data/analytics'
import {
  BSVI_DIMENSIONS, BSVI_FRAMEWORK, DEFAULT_WEIGHTS, bandOf, bsviIndicators,
  buildMdiBrief, compositeIndex, dimensionSummary, sovView,
} from '../data/bsvi'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'

const bandTone = { strong: 'pos', stable: 'teal', watch: 'warn', 'at-risk': 'neg', unmeasured: 'neutral' }

export default function Bsvi() {
  const { t, fmt, pick } = useLocale()
  const { can, me, visibleBranchIds, reviews, audit, settings, logEvent } = useGovernance()
  const { branches, metrics, months, month, setMonth, loading, plans } = useData()
  const [tab, setTab] = useState('map')
  const [selected, setSelected] = useState('financial')
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS)
  const [saveMsg, setSaveMsg] = useState(null)

  const configQ = useLiveShared('bsvi_config')
  const defsQ = useLiveShared('metric_definitions')

  const allowed = new Set(visibleBranchIds || [])
  const scopeRows = useMemo(() => {
    if (!month) return []
    return branchRollup(branches, metrics, month).filter((r) => allowed.has(r.id))
  }, [branches, metrics, month, visibleBranchIds])

  const thresholds = useMemo(() => alertThresholds(settings), [settings])
  const warnings = useMemo(
    () => (month && scopeRows.length ? deriveAlerts(scopeRows, metrics, month, thresholds) : []),
    [scopeRows, metrics, month, thresholds],
  )

  const indicators = useMemo(
    () => bsviIndicators({ month, branchRows: scopeRows, metrics, plans, reviews, audit, metricDefs: defsQ.data || [], months }),
    [month, scopeRows, metrics, plans, reviews, audit, months, defsQ.data],
  )
  const summary = useMemo(() => dimensionSummary(indicators), [indicators])
  const composite = useMemo(() => compositeIndex(summary, weights), [summary, weights])
  const sov = useMemo(() => sovView(indicators), [indicators])
  const totals = useMemo(() => summarise(scopeRows), [scopeRows])
  const activeDim = summary.find((d) => d.id === selected) || summary[0]

  useEffect(() => {
    const row = (configQ.data || []).find((r) => r.id === 'main')
    if (row?.weights) setWeights({ ...DEFAULT_WEIGHTS, ...row.weights })
  }, [configQ.data])

  const brief = useMemo(
    () =>
      buildMdiBrief({
        month,
        branchRows: scopeRows,
        metrics,
        warnings,
        plans,
        thresholds,
        currency: 'EGP',
      }),
    [month, scopeRows, metrics, warnings, plans, thresholds],
  )

  const saveWeights = async () => {
    setSaveMsg(null)
    try {
      await db.upsertShared('bsvi_config', { id: 'main', weights, updatedAt: new Date().toISOString(), updatedBy: me?.id || '' }, 'main', {
        visibleTo: 'public',
        writableBy: 'anyone',
      })
      await logEvent({
        action: 'bsvi.weights_updated',
        resourceType: 'configuration',
        resourceId: 'bsvi_config',
        detail: Object.entries(weights).map(([k, v]) => `${k}=${v}`).join(', '),
      })
      configQ.refetch?.()
      setSaveMsg({ ok: true, text: t('bsvi.saved') })
    } catch (err) {
      setSaveMsg({ ok: false, text: err?.message || t('bsvi.saveFailed') })
    }
  }

  if (!can('performance.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.bsvi')} subtitle={t('bsvi.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.bsvi')} subtitle={t('bsvi.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <Badge tone="warn">{t('bsvi.provisional')}</Badge>
        <a href={`https://doi.org/${BSVI_FRAMEWORK.doi}`} target="_blank" rel="noreferrer" className="text-[10.5px] text-[var(--muted)] hover:text-[var(--navy)] num" dir="ltr">
          DOI {BSVI_FRAMEWORK.doi}
        </a>
        <span className="text-[10.5px] text-[var(--muted)] num">{BSVI_FRAMEWORK.version}</span>
      </div>

      <Card className="p-0 overflow-hidden mb-3">
        <div className="px-3 pt-2">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'map', label: t('bsvi.tabMap') },
              { id: 'dimensions', label: t('bsvi.tabDimensions') },
              { id: 'mdi', label: t('bsvi.tabMdi') },
              { id: 'sov', label: t('bsvi.tabSov') },
              { id: 'method', label: t('bsvi.tabMethod') },
            ]}
          />
        </div>

        {tab === 'map' ? (
          <div className="p-4 space-y-4">
            <Grid cols={4} className="!gap-3">
              <Kpi
                label={t('bsvi.kpiComposite')}
                value={composite.value == null ? '—' : `${fmt.num(composite.value)}/100`}
                tone={composite.provisional ? 'warn' : bandTone[bandOf(composite.value)]}
                hint={t('bsvi.coverageShort', { n: fmt.num(composite.coverage) })}
              />
              <Kpi label={t('bsvi.kpiDimensions')} value={`\u2066${fmt.num(summary.filter((d) => d.score != null).length)} / ${fmt.num(summary.length)}\u2069`} hint={t('bsvi.kpiDimensionsHint')} />
              <Kpi label={t('bsvi.kpiEvidence')} value={`\u2066${fmt.num(indicators.filter((i) => i.score != null).length)} / ${fmt.num(indicators.length)}\u2069`} hint={t('bsvi.kpiEvidenceHint')} />
              <Kpi label={t('bsvi.kpiMargin')} value={fmt.pct(totals.margin)} tone={totals.margin >= 18 ? 'pos' : totals.margin >= 10 ? 'warn' : 'neg'} hint={t('bsvi.kpiMarginHint')} />
            </Grid>

            <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 space-y-1">
              <p className="text-[11px] text-[var(--ink-soft)] leading-relaxed">
                {t('bsvi.coverage', { n: fmt.num(composite.coverage) })}
              </p>
              {composite.provisional ? (
                <p className="text-[11px] text-[var(--warn)] leading-relaxed">
                  {t('bsvi.penalty', {
                    p: fmt.num(composite.penalty),
                    raw: fmt.num(composite.raw),
                    min: fmt.num(composite.minCoverage),
                  })}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {summary.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelected(d.id)
                    setTab('dimensions')
                  }}
                  className="card p-3.5 text-start hover:border-[var(--line-strong)] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-6 h-6 rounded-[6px] bg-[var(--navy)] text-white text-[11px] font-semibold flex items-center justify-center">{d.letter}</span>
                    <Badge tone={bandTone[bandOf(d.score)]}>{t(`bsvi.band.${bandOf(d.score)}`)}</Badge>
                  </div>
                  <div className="mt-2 text-[12px] font-semibold text-[var(--navy)] leading-snug">{pick(d, 'name')}</div>
                  <div className="mt-1 text-[20px] font-semibold text-[var(--navy)] num leading-6">{d.score == null ? '—' : d.score}</div>
                  <div className="mt-1.5">
                    <Bar value={d.score || 0} tone={bandTone[bandOf(d.score)] === 'neutral' ? 'navy' : bandTone[bandOf(d.score)]} />
                  </div>
                  <div className="mt-1.5 text-[10px] text-[var(--muted)] num">
                    {t('bsvi.measured', { a: fmt.num(d.measured), b: fmt.num(d.total) })}
                  </div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-3">
              <Panel title={t('bsvi.flowTitle')} hint={t('bsvi.flowHint')}>
                <ol className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {['dims', 'mdi', 'decision', 'action', 'outcome', 'sov'].map((step, idx, arr) => (
                    <li key={step} className="flex items-center gap-1.5">
                      <span className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] px-2 py-1 text-[var(--navy)] font-medium">
                        {t(`bsvi.step.${step}`)}
                      </span>
                      {idx < arr.length - 1 ? <ArrowRight size={11} className="text-[var(--line-strong)] rtl-flip" /> : null}
                    </li>
                  ))}
                </ol>
                <p className="text-[10.5px] text-[var(--muted)] mt-3 leading-relaxed">{t('bsvi.flowNote')}</p>
              </Panel>

              <Card className="p-3.5">
                <div className="flex items-center gap-2 mb-2">
                  <ShieldAlert size={13} className="text-[var(--warn)]" />
                  <span className="text-[12px] font-semibold text-[var(--navy)]">{t('bsvi.caveatTitle')}</span>
                </div>
                <ul className="space-y-1.5 text-[10.5px] text-[var(--muted)] leading-relaxed">
                  <li>{t('bsvi.caveat1')}</li>
                  <li>{t('bsvi.caveat2')}</li>
                  <li>{t('bsvi.caveat3')}</li>
                </ul>
              </Card>
            </div>
          </div>
        ) : null}

        {tab === 'dimensions' ? (
          <div className="p-4 grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] gap-4">
            <div className="space-y-1">
              {summary.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelected(d.id)}
                  className={`w-full text-start rounded-[var(--radius-sm)] border px-2.5 py-2 ${d.id === selected ? 'border-[var(--teal)] bg-[var(--teal-soft)]' : 'border-[var(--line)] hover:bg-[var(--surface-2)]'}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-medium text-[var(--navy)]">{pick(d, 'name')}</span>
                    <span className="text-[11px] num text-[var(--muted)]">{d.score == null ? '—' : d.score}</span>
                  </span>
                </button>
              ))}
            </div>

            {activeDim ? (
              <div className="min-w-0 space-y-3">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--navy)]">{pick(activeDim, 'name')}</h3>
                  <p className="text-[11.5px] text-[var(--muted)] mt-1 leading-relaxed">{pick(activeDim, 'def')}</p>
                  <p className="text-[11px] text-[var(--ink-soft)] mt-2 italic">{pick(activeDim, 'ask')}</p>
                </div>

                <div className="tbl-scroll rounded-[var(--radius-sm)] border border-[var(--line)]">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>{t('bsvi.colIndicator')}</th>
                        <th className="hidden sm:table-cell">{t('bsvi.colValue')}</th>
                        <th className="hidden md:table-cell">{t('bsvi.colTarget')}</th>
                        <th>{t('bsvi.colScore')}</th>
                        <th className="hidden lg:table-cell">{t('bsvi.colEvidence')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeDim.indicators.map((i) => (
                        <tr key={i.id}>
                          <td>
                            <div className="text-[11.5px] font-medium text-[var(--navy)]">{pick(i, 'name')}</div>
                            <div className="text-[9.5px] text-[var(--muted)]">{t(`bsvi.prov.${i.provenance || 'none'}`)}</div>
                            {i.caveatKey ? <div className="text-[9.5px] text-[var(--warn)]">{t(`dx.${i.caveatKey}`)}</div> : null}
                          </td>
                          <td className="hidden sm:table-cell text-[11.5px] num">
                            {i.value == null
                              ? '—'
                              : i.unit === 'percent'
                                ? fmt.pct(i.value)
                                : i.unit === 'percentDelta'
                                  ? `${fmt.num1(i.value)}%`
                                  : i.unit === 'currency'
                                    ? fmt.moneyCompact(i.value)
                                    : i.unit === 'month'
                                      ? fmt.monthLabel(i.value)
                                      : fmt.num(i.value)}
                          </td>
                          <td className="hidden md:table-cell text-[11px] num text-[var(--muted)]">
                            {i.target == null ? '—' : i.unit === 'percent' ? fmt.pct(i.target, 0) : fmt.num(i.target)}
                          </td>
                          <td>
                            {i.score == null ? (
                              <Badge tone="neutral">{t('bsvi.notMeasured')}</Badge>
                            ) : (
                              <div className="flex items-center gap-1.5 min-w-[70px]">
                                <span className="text-[11px] num w-6">{Math.round(i.score)}</span>
                                <div className="flex-1 min-w-[36px]">
                                  <Bar value={i.score} tone={i.score >= 60 ? 'pos' : i.score >= 45 ? 'warn' : 'neg'} />
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="hidden lg:table-cell text-[10px] text-[var(--muted)] max-w-[220px]">{i.evidence}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Card className="p-3">
                    <div className="kicker mb-1.5">{t('bsvi.strengths')}</div>
                    {activeDim.indicators.filter((i) => i.score != null && i.score >= 60).length === 0 ? (
                      <p className="text-[11px] text-[var(--muted)]">{t('bsvi.none')}</p>
                    ) : (
                      <ul className="space-y-1">
                        {activeDim.indicators
                          .filter((i) => i.score != null && i.score >= 60)
                          .map((i) => (
                            <li key={i.id} className="text-[11px] text-[var(--ink-soft)] flex gap-1.5">
                              <span className="mt-1.5 w-1 h-1 rounded-full bg-[#0a7a54] shrink-0" />
                              {pick(i, 'name')}
                            </li>
                          ))}
                      </ul>
                    )}
                  </Card>
                  <Card className="p-3">
                    <div className="kicker mb-1.5">{t('bsvi.gaps')}</div>
                    {activeDim.gaps.length === 0 ? (
                      <p className="text-[11px] text-[var(--muted)]">{t('bsvi.none')}</p>
                    ) : (
                      <ul className="space-y-1">
                        {activeDim.gaps.map((i) => (
                          <li key={i.id} className="text-[11px] text-[var(--ink-soft)] flex gap-1.5">
                            <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--warn)] shrink-0" />
                            {pick(i, 'name')}
                            <span className="text-[10px] text-[var(--muted)]">
                              {i.score == null ? `· ${t('bsvi.notMeasured')}` : `· ${Math.round(i.score)}`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                </div>
                <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('bsvi.dimensionNote')}</p>
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === 'mdi' ? (
          <div className="p-4 space-y-3">
            <Notice>{t('bsvi.mdiNote')}</Notice>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <Panel title={t('bsvi.mdiFacts')} hint={t('bsvi.mdiFactsHint')}>
                <ul className="space-y-1.5">
                  {brief.facts.map((f) => (
                    <li key={f.key} className="text-[11.5px] text-[var(--ink-soft)] flex gap-2 leading-relaxed">
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--navy)] shrink-0" />
                      {t(f.key, f.vars)}
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={t('bsvi.mdiOptions')} hint={t('bsvi.mdiOptionsHint')}>
                <ul className="space-y-2">
                  {brief.options.map((o) => (
                    <li key={o.key} className="rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                      <div className="text-[11.5px] font-medium text-[var(--navy)]">{t(o.key)}</div>
                      {o.target ? (
                        <div className="text-[10.5px] text-[var(--muted)] mt-0.5" dir="ltr">
                          {o.target}
                        </div>
                      ) : null}
                      <div className="text-[10px] text-[var(--muted)] mt-0.5">{t(o.evidence)}</div>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={t('bsvi.mdiAssumptions')} hint={t('bsvi.mdiSeparate')}>
                <ul className="space-y-1.5">
                  {brief.assumptions.map((a) => (
                    <li key={a} className="text-[11px] text-[var(--ink-soft)] flex gap-2 leading-relaxed">
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--warn)] shrink-0" />
                      {t(a)}
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={t('bsvi.mdiUnknowns')} hint={t('bsvi.mdiUnknownsHint')}>
                <ul className="space-y-1.5">
                  {brief.unknowns.map((u) => (
                    <li key={u} className="text-[11px] text-[var(--ink-soft)] flex gap-2 leading-relaxed">
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--line-strong)] shrink-0" />
                      {t(u)}
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={t('bsvi.mdiRisks')} hint={t('bsvi.mdiRisksHint')}>
                {brief.risks.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)]">{t('bsvi.none')}</p>
                ) : (
                  <ul className="space-y-1">
                    {brief.risks.map((r, idx) => (
                      <li key={idx} className="text-[11px] flex items-center gap-2">
                        <Badge tone={r.severity === 'critical' ? 'neg' : 'warn'}>{t(`sev.${r.severity}`)}</Badge>
                        <span className="text-[var(--ink-soft)]">{t(r.key)}</span>
                        <span className="text-[var(--muted)] truncate">· {pick(r, 'branch')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title={t('bsvi.mdiMeasures')} hint={t('bsvi.mdiApproval')}>
                <ul className="space-y-1.5">
                  {brief.successMeasures.map((m) => (
                    <li key={m} className="text-[11px] text-[var(--ink-soft)] flex gap-2 leading-relaxed">
                      <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--teal)] shrink-0" />
                      {t(m)}
                    </li>
                  ))}
                </ul>
                <div className="mt-2 pt-2 border-t border-[var(--line)] text-[10.5px] text-[var(--muted)] num">
                  {t('bsvi.mdiGenerated', { date: fmt.dateLabel(brief.generatedAt), period: fmt.monthLabel(brief.month) })}
                </div>
              </Panel>
            </div>
          </div>
        ) : null}

        {tab === 'sov' ? (
          <div className="p-4 space-y-3">
            <Notice>{t('bsvi.sovNote')}</Notice>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sov.map((s) => (
                <div key={s.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--navy)]">{pick(s, 'name')}</span>
                    {s.score == null ? <Badge tone="neutral">{t('bsvi.notMeasured')}</Badge> : <Badge tone={bandTone[bandOf(s.score)]}>{s.score}</Badge>}
                  </div>
                  {s.score != null ? (
                    <div className="mt-2">
                      <Bar value={s.score} tone={s.score >= 60 ? 'pos' : s.score >= 45 ? 'warn' : 'neg'} />
                    </div>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(s.evidence || []).map((e) => (
                      <span key={e.id} className="badge badge-neutral text-[9.5px]">
                        {pick(e, 'name')}
                      </span>
                    ))}
                    {s.score == null ? <span className="text-[10px] text-[var(--muted)]">{t('bsvi.noIndicator')}</span> : null}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('bsvi.sovCaveat')}</p>
          </div>
        ) : null}

        {tab === 'method' ? (
          <div className="p-4 space-y-3">
            <Notice tone="warn">{t('bsvi.provisionalNote')}</Notice>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <Panel title={t('bsvi.weightsTitle')} hint={t('bsvi.weightsHint')} action={
                can('configuration.edit') ? (
                  <button type="button" className="btn !h-7 !text-[11px]" onClick={saveWeights}>
                    <Save size={11} />
                    {t('common.save')}
                  </button>
                ) : null
              }>
                <div className="space-y-2">
                  {BSVI_DIMENSIONS.map((d) => (
                    <label key={d.id} className="flex items-center gap-2">
                      <span className="text-[11.5px] text-[var(--ink-soft)] flex-1">{pick(d, 'name')}</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className="input !h-7 !text-[11px] w-[70px]"
                        value={weights[d.id]}
                        disabled={!can('configuration.edit')}
                        onChange={(e) => setWeights((w) => ({ ...w, [d.id]: Number(e.target.value) }))}
                      />
                      <span className="text-[10.5px] text-[var(--muted)]">%</span>
                    </label>
                  ))}
                </div>
                {saveMsg ? (
                  <p className={`text-[10.5px] mt-2 ${saveMsg.ok ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}`}>{saveMsg.text}</p>
                ) : null}
                <p className="text-[10.5px] text-[var(--muted)] mt-2 leading-relaxed">{t('bsvi.weightCovered', { n: fmt.num(composite.weightCovered) })}</p>
              </Panel>

              <Panel title={t('bsvi.methodTitle')} hint={t('bsvi.methodHint')}>
                <ol className="space-y-2 text-[11px] text-[var(--ink-soft)] leading-relaxed list-decimal ps-4">
                  <li>{t('bsvi.method1')}</li>
                  <li>{t('bsvi.method2')}</li>
                  <li>{t('bsvi.method3')}</li>
                  <li>{t('bsvi.method4')}</li>
                  <li>{t('bsvi.method5')}</li>
                </ol>
                <div className="mt-3 pt-2.5 border-t border-[var(--line)] flex items-start gap-2">
                  <Info size={11} className="text-[var(--muted)] shrink-0 mt-0.5" />
                  <p className="text-[10px] text-[var(--muted)] leading-relaxed">{t('bsvi.versionNote')}</p>
                </div>
              </Panel>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
