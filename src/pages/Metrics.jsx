import React, { useMemo, useState } from 'react'
import { BookOpen, Search, Target } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Drawer, NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useLiveShared } from '../lib/useLive'
import { METRIC_CATEGORIES, METRIC_UNITS } from '../data/platform'

const unitTone = { currency: 'teal', percent: 'info', count: 'neutral', score: 'warn' }

export default function Metrics() {
  const { t, fmt, pick } = useLocale()
  const { can, me } = useGovernance()
  const { data, loading, error } = useLiveShared('metric_definitions', { order: 'category' })
  const metrics = data || []

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [openId, setOpenId] = useState(null)

  const q = query.trim().toLowerCase()
  const rows = useMemo(
    () =>
      metrics.filter((m) => {
        if (category !== 'all' && m.category !== category) return false
        if (!q) return true
        return [m.nameEn, m.nameAr, m.definitionEn, m.definitionAr, m.formula, m.source, m.ownerEn].some((v) =>
          String(v || '').toLowerCase().includes(q),
        )
      }),
    [metrics, category, q],
  )

  const selected = metrics.find((m) => m.id === openId) || null
  const withTarget = metrics.filter((m) => m.target != null).length
  const confidential = metrics.filter((m) => m.classification === 'confidential').length
  const categoryLabel = (id) => {
    const c = METRIC_CATEGORIES.find((x) => x.id === id)
    return c ? pick(c, 'label') : id || '—'
  }
  // A zero target is not a target unless someone stated it. Net profit's zero is
  // break-even; any other zero with no stated basis reads as "no target set",
  // which is what the reader needs to know before judging the figure.
  const targetText = (m) => {
    if (!m) return '—'
    if (m.targetBasis === 'breakEven') return t('mtr.breakEven')
    if (m.targetBasis === 'none' || m.target == null || (Number(m.target) === 0 && m.targetBasis !== 'stated')) return t('mtr.noTarget')
    const unit = String(m.unit || '')
    if (unit.includes('%')) return fmt.pct(Number(m.target), 1)
    if (unit === 'count') return fmt.num(Number(m.target))
    return fmt.money(Number(m.target))
  }
  const unitLabel = (id) => {
    const u = METRIC_UNITS.find((x) => x.id === id)
    return u ? pick(u, 'label') : id || '—'
  }

  if (!can('configuration.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.metrics')} subtitle={t('mtr.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.metrics')} subtitle={t('mtr.sub')} />

      <Grid cols={4} className="mb-3">
        <Kpi label={t('mtr.kpiTotal')} value={fmt.num(metrics.length)} hint={t('mtr.kpiTotalHint')} icon={BookOpen} />
        <Kpi label={t('mtr.kpiTarget')} value={fmt.num(withTarget)} hint={t('mtr.kpiTargetHint')} icon={Target} />
        <Kpi label={t('mtr.kpiCategories')} value={fmt.num(new Set(metrics.map((m) => m.category)).size)} hint={t('mtr.kpiCategoriesHint')} />
        <Kpi
          label={t('mtr.kpiConfidential')}
          value={fmt.num(confidential)}
          tone={confidential ? 'warn' : 'pos'}
          hint={t('mtr.kpiConfidentialHint')}
        />
      </Grid>

      <Notice className="mb-3">{t('mtr.semanticNote')}</Notice>

      <Panel
        title={t('mtr.registry')}
        hint={t('mtr.registryHint')}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('mtr.search')}
                className="input !h-8 !text-[11.5px] ps-8 w-44"
                aria-label={t('mtr.search')}
              />
            </div>
            <select
              className="input !h-8 !text-[11.5px]"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label={t('mtr.category')}
            >
              <option value="all">{t('common.all')}</option>
              {METRIC_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {pick(c, 'label')}
                </option>
              ))}
            </select>
          </div>
        }
        bodyClass="!p-0"
      >
        {loading && !metrics.length ? (
          <div className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loading')}</div>
        ) : error ? (
          <div className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loadError')}</div>
        ) : rows.length === 0 ? (
          <Empty title={t('mtr.empty')} hint={t('mtr.emptyHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('mtr.colMetric')}</th>
                  <th className="hidden md:table-cell">{t('mtr.category')}</th>
                  <th className="hidden sm:table-cell">{t('mtr.colUnit')}</th>
                  <th className="hidden lg:table-cell">{t('mtr.colOwner')}</th>
                  <th className="hidden xl:table-cell">{t('mtr.colTarget')}</th>
                  <th className="hidden md:table-cell">{t('mtr.colClass')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} data-clickable="true" onClick={() => setOpenId(m.id)}>
                    <td>
                      <div className="font-medium text-[var(--navy)]">{pick(m, 'name')}</div>
                      <div className="text-[10.5px] text-[var(--muted)] num">{m.id}</div>
                    </td>
                    <td className="hidden md:table-cell text-[11.5px]">{categoryLabel(m.category)}</td>
                    <td className="hidden sm:table-cell">
                      <Badge tone={unitTone[m.unit] || 'neutral'}>{unitLabel(m.unit)}</Badge>
                    </td>
                    <td className="hidden lg:table-cell text-[11.5px]">{pick(m, 'owner') || '—'}</td>
                    <td className="hidden xl:table-cell text-[11.5px] num">
                      {m.target == null ? '—' : m.unit === 'percent' ? fmt.pct(m.target, 0) : fmt.num(m.target)}
                    </td>
                    <td className="hidden md:table-cell">
                      <Badge tone={m.classification === 'confidential' ? 'warn' : 'neutral'}>
                        {t(`mtr.class.${m.classification || 'internal'}`)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Drawer open={!!selected} onClose={() => setOpenId(null)} title={selected ? pick(selected, 'name') : ''} subtitle={selected ? categoryLabel(selected.category) : ''}>
        {selected ? (
          <div className="space-y-3">
            <div>
              <div className="kicker mb-1">{t('mtr.definition')}</div>
              <p className="text-[12px] text-[var(--ink)] leading-relaxed">{pick(selected, 'definition')}</p>
            </div>

            <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
              <div className="kicker mb-1">{t('mtr.formula')}</div>
              <code className="block text-[11.5px] text-[var(--navy)] break-words" dir="ltr">
                {selected.formula}
              </code>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Card className="p-2.5">
                <div className="kicker mb-1">{t('mtr.numerator')}</div>
                <p className="text-[11.5px] text-[var(--ink-soft)] leading-snug">{pick(selected, 'numerator')}</p>
              </Card>
              <Card className="p-2.5">
                <div className="kicker mb-1">{t('mtr.denominator')}</div>
                <p className="text-[11.5px] text-[var(--ink-soft)] leading-snug">{pick(selected, 'denominator')}</p>
              </Card>
            </div>

            <dl className="text-[11.5px] divide-y divide-[#eef2f6]">
              {[
                [t('mtr.colUnit'), unitLabel(selected.unit)],
                [t('mtr.frequency'), selected.frequency || '—'],
                [t('mtr.aggregation'), selected.aggregation || '—'],
                [t('mtr.source'), selected.source || '—'],
                [t('mtr.colOwner'), pick(selected, 'owner') || '—'],
                [t('mtr.version'), `${selected.version || 'v1'} · ${selected.effectiveFrom || '—'}`],
                [
                  t('mtr.thresholds'),
                  selected.thresholdGood == null
                    ? '—'
                    : `${t('mtr.good')} ${fmt.pct(selected.thresholdGood, 0)} · ${t('mtr.warn')} ${fmt.pct(selected.thresholdWarn, 0)}`,
                ],
                [t('mtr.colClass'), t(`mtr.class.${selected.classification || 'internal'}`)],
                [t('mtr.target'), targetText(selected)],
                [t('mtr.weighting'), selected.weightingField || '—'],
                [t('mtr.missing'), t(`mtr.missing.${selected.missingDataBehavior || 'excluded'}`)],
                [t('mtr.refresh'), selected.refreshAt || '—'],
                [t('mtr.effective'), selected.effectiveTo ? `${selected.effectiveFrom || '—'} → ${selected.effectiveTo}` : `${selected.effectiveFrom || '—'} →`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 py-1.5">
                  <dt className="text-[var(--muted)] shrink-0">{k}</dt>
                  <dd className="text-[var(--navy)] font-medium text-end break-words">{v}</dd>
                </div>
              ))}
            </dl>

            <div>
              <div className="kicker mb-1">{t('mtr.dimensions')}</div>
              <div className="flex flex-wrap gap-1">
                {(selected.dimensions || []).map((d) => (
                  <span key={d} className="badge badge-neutral">
                    {d}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="kicker mb-1">{t('mtr.quality')}</div>
              <p className="text-[11.5px] text-[var(--muted)] leading-relaxed">{selected.quality}</p>
            </div>

            <Notice tone="warn">{t('mtr.readOnlyNote')}</Notice>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
