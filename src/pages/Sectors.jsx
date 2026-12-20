import React, { useEffect, useMemo, useState } from 'react'
import { Copy, Layers, Plus, Save, Sparkles } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { supabase, backendEnabled } from '../lib/backend'

const DIMENSIONS = ['S', 'B', 'F', 'O', 'A']

/**
 * Sectors are the template a company is created from: the metric registry, the
 * branch-health weights, the early-warning thresholds and the wording. BSVI
 * stays the scoring frame; the indicators under each dimension come from here.
 */
export default function Sectors() {
  const { t, pick, fmt } = useLocale()
  const { can, me } = useGovernance()
  // Reading the sector templates is not the same right as editing them: a
  // read-only account opens the screen and sees the inputs disabled.
  const canEdit = can('configuration.edit') || can('organization.edit')
  const allowed = canEdit || can('configuration.view') || can('organization.view')
  const [rows, setRows] = useState([])
  const [tenantId, setTenantId] = useState('')
  const [active, setActive] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const [weights, setWeights] = useState({})
  const [warn, setWarn] = useState('')
  const [critical, setCritical] = useState('')

  const load = async () => {
    if (!backendEnabled) return
    const [sec, ten] = await Promise.all([
      supabase.from('sectors').select('*').order('tenant_id', { ascending: true, nullsFirst: true }),
      supabase.from('tenants').select('id').limit(1),
    ])
    if (sec.error) setError(sec.error.message)
    setRows(sec.data || [])
    setTenantId(ten.data?.[0]?.id || '')
    const first = (sec.data || []).find((r) => r.tenant_id) || (sec.data || [])[0]
    if (first) open(first)
  }

  const open = (row) => {
    setActive(row)
    setWeights(row.weights || {})
    setWarn(String(row.thresholds?.warnPct ?? ''))
    setCritical(String(row.thresholds?.criticalPct ?? ''))
    setSaved(false)
  }

  useEffect(() => {
    if (allowed) load()
  }, [allowed])

  const mine = useMemo(() => rows.filter((r) => r.tenant_id), [rows])
  const templates = useMemo(() => rows.filter((r) => !r.tenant_id), [rows])
  const totalMetrics = useMemo(
    () => rows.reduce((n, r) => n + (Array.isArray(r.metrics) ? r.metrics.length : 0), 0),
    [rows]
  )

  const duplicate = async (row) => {
    setBusy(true)
    setError(null)
    const id = `${row.id}-${Math.random().toString(36).slice(2, 6)}`
    const { error: err } = await supabase.from('sectors').insert({
      id,
      name_en: `${row.name_en} (mine)`,
      name_ar: `${row.name_ar} (نسختي)`,
      tenant_id: tenantId,
      is_template: false,
      terminology: row.terminology,
      metrics: row.metrics,
      weights: row.weights,
      thresholds: row.thresholds,
      reports: row.reports,
    })
    if (err) setError(err.message)
    else await load()
    setBusy(false)
  }

  const save = async () => {
    if (!active || !active.tenant_id) return
    setBusy(true)
    setError(null)
    const total = DIMENSIONS.reduce((n, d) => n + Number(weights[d] || 0), 0)
    if (Math.abs(total - 1) > 0.02) {
      setError(t('sec.weightsMustSum'))
      setBusy(false)
      return
    }
    const { error: err } = await supabase
      .from('sectors')
      .update({
        weights,
        thresholds: {
          ...(active.thresholds || {}),
          warnPct: Number(warn || 0),
          criticalPct: Number(critical || 0),
        },
      })
      .eq('id', active.id)
    if (err) setError(err.message)
    else {
      setSaved(true)
      await load()
    }
    setBusy(false)
  }

  if (!allowed) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.sectors')} subtitle={t('sec.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const label = (row) => pick({ nameEn: row.name_en, nameAr: row.name_ar }, 'name')

  return (
    <div className="rise">
      <PageIntro title={t('nav.sectors')} subtitle={t('sec.sub')} />

      {!canEdit ? (
        <div className="mb-3">
          <Notice tone="info">{t('gov.viewOnly')}</Notice>
        </div>
      ) : null}

      {error && (
        <div className="mb-3">
          <Notice tone="neg">{error}</Notice>
        </div>
      )}

      <Grid cols={3}>
        <Kpi label={t('sec.kpiTemplates')} value={templates.length} tone="teal" hint={t('sec.kpiTemplatesHint')} />
        <Kpi label={t('sec.kpiMine')} value={mine.length} tone={mine.length ? 'pos' : 'neutral'} hint={t('sec.kpiMineHint')} />
        <Kpi label={t('sec.kpiMetrics')} value={totalMetrics} tone="info" hint={t('sec.kpiMetricsHint')} />
      </Grid>

      <div className="mt-3 grid gap-3 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          <Panel title={t('sec.templates')} hint={t('sec.templatesHint')}>
            <div className="space-y-1.5">
              {templates.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => open(row)}
                  className={`w-full rounded-md border px-2.5 py-2 text-start transition ${
                    active?.id === row.id ? 'border-[var(--teal)] bg-[var(--teal-soft)]' : 'border-[var(--line)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--ink)]">{label(row)}</span>
                    <Badge tone="info">{(row.metrics || []).length}</Badge>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--muted)]">{t('sec.metricsCount', { n: (row.metrics || []).length })}</div>
                </button>
              ))}
            </div>
          </Panel>

          {mine.length > 0 && (
            <Panel title={t('sec.mine')} hint={t('sec.mineHint')}>
              <div className="space-y-1.5">
                {mine.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => open(row)}
                    className={`w-full rounded-md border px-2.5 py-2 text-start transition ${
                      active?.id === row.id ? 'border-[var(--teal)] bg-[var(--teal-soft)]' : 'border-[var(--line)] hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[var(--ink)]">{label(row)}</span>
                      <Badge tone="pos">{t('sec.editable')}</Badge>
                    </div>
                  </button>
                ))}
              </div>
            </Panel>
          )}
        </div>

        {!active ? (
          <Card>
            <Empty title={t('sec.pick')} />
          </Card>
        ) : (
          <div className="space-y-3">
            <Panel
              title={label(active)}
              hint={active.tenant_id ? t('sec.ownHint') : t('sec.templateHint')}
              action={
                !canEdit ? undefined : active.tenant_id ? (
                  <button type="button" className="btn btn-primary !h-7 !text-[11px]" onClick={save} disabled={busy}>
                    <Save size={11} />
                    {saved ? t('common.saved') : t('common.save')}
                  </button>
                ) : (
                  <button type="button" className="btn !h-7 !text-[11px]" onClick={() => duplicate(active)} disabled={busy || !tenantId}>
                    <Copy size={11} />
                    {t('sec.duplicate')}
                  </button>
                )
              }
            >
              <div className="grid grid-cols-5 gap-2">
                {DIMENSIONS.map((d) => (
                  <label key={d} className="block">
                    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">{d}</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1"
                      value={weights[d] ?? ''}
                      onChange={(e) => setWeights({ ...weights, [d]: Number(e.target.value) })}
                      disabled={!active.tenant_id || !canEdit}
                      className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[12px] text-[var(--ink)] disabled:opacity-60"
                    />
                  </label>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <label className="block">
                  <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('sec.warnPct')}</span>
                  <input
                    type="number"
                    value={warn}
                    onChange={(e) => setWarn(e.target.value)}
                    disabled={!active.tenant_id || !canEdit}
                    className="w-24 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[12px] disabled:opacity-60"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('sec.criticalPct')}</span>
                  <input
                    type="number"
                    value={critical}
                    onChange={(e) => setCritical(e.target.value)}
                    disabled={!active.tenant_id || !canEdit}
                    className="w-24 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[12px] disabled:opacity-60"
                  />
                </label>
                <p className="flex-1 text-[10.5px] leading-snug text-[var(--muted)]">{t('sec.weightsHint')}</p>
              </div>
            </Panel>

            <Panel title={t('sec.registry')} hint={t('sec.registryHint', { n: (active.metrics || []).length })}>
              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px]">
                  <thead>
                    <tr className="text-start text-[10px] uppercase tracking-wide text-[var(--muted)]">
                      <th className="px-2 py-1 text-start">{t('sec.colMetric')}</th>
                      <th className="px-2 py-1 text-start">{t('sec.colDim')}</th>
                      <th className="px-2 py-1 text-start">{t('sec.colUnit')}</th>
                      <th className="px-2 py-1 text-start">{t('sec.colFormula')}</th>
                      <th className="px-2 py-1 text-start">{t('sec.colTarget')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(active.metrics || []).map((met) => (
                      <tr key={met.id} className="border-t border-[var(--line)]">
                        <td className="px-2 py-1 font-medium text-[var(--ink)]">{pick({ nameEn: met.nameEn, nameAr: met.nameAr }, 'name')}</td>
                        <td className="px-2 py-1"><Badge tone="teal">{met.dimension}</Badge></td>
                        <td className="px-2 py-1 text-[var(--muted)]">{met.unit}</td>
                        <td className="px-2 py-1 font-mono text-[10.5px] text-[var(--muted)]" dir="ltr">{met.formula}</td>
                        <td className="px-2 py-1 text-[var(--muted)]">
                          {met.target ?? '—'} <span className="text-[10px]">{met.direction === 'down' ? '↓' : '↑'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel title={t('sec.reports')} hint={t('sec.reportsHint')}>
              <div className="flex flex-wrap gap-1.5">
                {(active.reports || []).map((r) => (
                  <Badge key={typeof r === 'string' ? r : r.id} tone="info">
                    {typeof r === 'string' ? r : pick({ nameEn: r.en, nameAr: r.ar }, 'name')}
                  </Badge>
                ))}
              </div>
              <p className="mt-2 text-[10.5px] leading-snug text-[var(--muted)]">{t('sec.reportsDataNote')}</p>
            </Panel>

            <Panel title={t('sec.starter')} hint={t('sec.starterHint')}>
              {active.seed ? (
                <div className="space-y-2">
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11.5px]">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wide text-[var(--muted)]">
                          <th className="px-2 py-1 text-start">{t('sec.colFigure')}</th>
                          <th className="px-2 py-1 text-end">{t('sec.colFirstMonth')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          ['revenue', t('sec.revenue'), fmt.money(active.seed.revenue)],
                          ['directCost', t('sec.directCost'), fmt.money(Math.round(active.seed.revenue * active.seed.directCostPct))],
                          ['opex', t('sec.opex'), fmt.money(Math.round(active.seed.revenue * active.seed.opexPct))],
                          ['profit', t('sec.profit'), fmt.money(Math.round(active.seed.revenue * (1 - active.seed.directCostPct - active.seed.opexPct)))],
                          ...(active.metrics || [])
                            .filter((m) => active.seed.metrics && active.seed.metrics[m.id] != null)
                            .slice(0, 6)
                            .map((m) => {
                              const v = active.seed.metrics[m.id]
                              const unit = String(m.unit || '')
                              const shown = unit.includes('%')
                                ? fmt.pct(v, 1)
                                : unit === 'EGP'
                                  ? fmt.money(v)
                                  : unit === 'x' || unit === 'hours' || unit === 'days' || unit === 'min'
                                    ? fmt.num1(v)
                                    : fmt.num(v)
                              return [m.id, pick({ nameEn: m.nameEn, nameAr: m.nameAr }, 'name'), shown]
                            }),
                        ].map(([id, label, value]) => (
                          <tr key={id} className="border-t border-[var(--line)]">
                            <td className="px-2 py-1 text-[var(--ink-soft)]">{label}</td>
                            <td className="px-2 py-1 text-end num text-[var(--ink)]">{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[10.5px] leading-snug text-[var(--muted)]">{t('sec.starterNote')}</p>
                </div>
              ) : (
                <Empty title={t('sec.starterMissing')} hint={t('sec.starterMissingHint')} />
              )}
            </Panel>
          </div>
        )}
      </div>
    </div>
  )
}
