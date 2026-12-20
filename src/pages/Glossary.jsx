import React, { useEffect, useMemo, useState } from 'react'
import { Search, BookOpen, ExternalLink } from 'lucide-react'
import { Badge, Panel, PageIntro } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { SECTORS, sectorById } from '../data/sectorProfiles'
import { SECTOR_SPECS, SOURCES } from '../data/sectorSpecs'
import { useSectorPref } from '../lib/sectorPref'
import { supabase, backendEnabled } from '../lib/backend'

/**
 * The dictionary.
 *
 * One place that answers "what does this word mean here, how is this figure
 * calculated, and who says so". Two readers use it: the operator who has to
 * understand a screen, and the person who has to defend a number in a review.
 * The words come from the sector's own vocabulary, the figures from the sector
 * spec, and every figure carries the formula and the published source it follows.
 */
export default function Glossary() {
  const { t, lang } = useLocale()
  const sectorId = useSectorPref()
  const ar = lang === 'ar'
  const mine = sectorById(sectorId) || SECTORS[0]
  const [scope, setScope] = useState('mine')
  const [tab, setTab] = useState('metrics')
  const [q, setQ] = useState('')
  // The sector rows are the wording of record: a company edits its own copy,
  // and the dictionary has to print what the company actually sees on screen,
  // not the wording the bundle was built with.
  const [sectorRows, setSectorRows] = useState({})
  useEffect(() => {
    if (!backendEnabled) return
    let live = true
    supabase
      .from('sectors')
      .select('id,name_en,name_ar,metrics,terminology')
      .then(({ data }) => {
        if (!live) return
        const map = {}
        for (const row of data || []) map[row.id] = row
        setSectorRows(map)
      })
    return () => {
      live = false
    }
  }, [])

  const sectors = scope === 'mine' ? [mine] : SECTORS

  const entries = useMemo(() => {
    const rows = []
    for (const profile of sectors) {
      const spec = SECTOR_SPECS[profile.id]
      if (!spec) continue
      const sectorName = ar ? profile.nameAr || profile.ar : profile.nameEn || profile.en
      const row = sectorRows[profile.reportSetKey || profile.id]
      if (tab === 'metrics' && row && Array.isArray(row.metrics) && row.metrics.length) {
        for (const m of row.metrics) {
          const specMetric = (spec.metrics || []).find((x) => x.id === m.id || x.en === m.nameEn)
          rows.push({
            key: `${profile.id}:metric:${m.id}`,
            kind: 'metric',
            sector: sectorName,
            title: ar ? m.nameAr || m.nameEn : m.nameEn || m.nameAr,
            alt: ar ? m.nameEn : m.nameAr,
            unit: m.unit || '',
            why: specMetric ? (ar ? specMetric.whyAr : specMetric.whyEn) : '',
            formula: specMetric ? (ar ? specMetric.formulaAr : specMetric.formulaEn) : '',
            source: specMetric ? specMetric.source : '',
          })
        }
      } else if (tab === 'metrics') {
        for (const m of spec.metrics || []) {
          rows.push({
            key: `${profile.id}:metric:${m.id}`,
            kind: 'metric',
            sector: sectorName,
            title: ar ? m.ar : m.en,
            alt: ar ? m.en : m.ar,
            unit: m.unit || '',
            why: ar ? m.whyAr : m.whyEn,
            formula: ar ? m.formulaAr : m.formulaEn,
            source: m.source,
          })
        }
      } else if (tab === 'costs') {
        for (const c of spec.costs || []) {
          rows.push({
            key: `${profile.id}:cost:${c.id}`,
            kind: 'cost',
            sector: sectorName,
            title: ar ? c.ar : c.en,
            alt: ar ? c.en : c.ar,
            unit: '',
            why: '',
            formula: ar ? c.formulaAr : c.formulaEn,
            source: c.source,
          })
        }
      } else {
        for (const term of spec.terms || []) {
          rows.push({
            key: `${profile.id}:term:${term.en}`,
            kind: 'term',
            sector: sectorName,
            title: ar ? term.ar : term.en,
            alt: ar ? term.en : term.ar,
            unit: '',
            why: '',
            formula: '',
            source: '',
          })
        }
      }
    }
    const needle = q.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((r) =>
      [r.title, r.alt, r.why, r.formula, r.sector].join(' ').toLowerCase().includes(needle),
    )
  }, [sectors, tab, q, ar, sectorRows])

  const tabs = [
    { id: 'metrics', label: t('glossary.tab.metrics') },
    { id: 'costs', label: t('glossary.tab.costs') },
    { id: 'terms', label: t('glossary.tab.terms') },
  ]

  return (
    <div className="rise">
      <PageIntro title={t('glossary.title')} subtitle={t('glossary.subtitle')} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400" style={{ insetInlineStart: 12 }} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('glossary.search')}
            aria-label={t('glossary.search')}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 text-sm text-slate-800 outline-none focus:border-teal-500"
            style={{ paddingInlineStart: 36, paddingInlineEnd: 12 }}
          />
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {['mine', 'all'].map((id) => (
            <button
              key={id}
              onClick={() => setScope(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${scope === id ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
            >
              {t(`glossary.scope.${id}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${tab === item.id ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-200 bg-white text-slate-600'}`}
          >
            {item.label}
          </button>
        ))}
        <span className="ms-auto self-center text-xs text-slate-500">
          {t('glossary.count', { n: entries.length })}
        </span>
      </div>

      {!entries.length ? (
        <Panel>
          <p className="py-6 text-center text-sm text-slate-500">{t('glossary.empty')}</p>
        </Panel>
      ) : (
        <div className="space-y-3">
          {entries.map((row) => {
            const src = row.source ? SOURCES[row.source] : null
            return (
              <Panel key={row.key}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="text-[15px] font-semibold text-slate-900">{row.title}</h3>
                  <span className="text-xs text-slate-500" dir="ltr">{row.alt}</span>
                  {row.unit ? <Badge>{row.unit}</Badge> : null}
                  <span className="ms-auto text-[11px] text-slate-400">{row.sector}</span>
                </div>
                {row.why ? <p className="mt-1.5 text-[13px] leading-6 text-slate-600">{row.why}</p> : null}
                {row.formula ? (
                  <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2">
                    <div className="text-[11px] font-medium text-slate-500">{t('glossary.formula')}</div>
                    <div className="mt-0.5 text-[13px] leading-6 text-slate-800" dir={ar ? 'rtl' : 'ltr'}>{row.formula}</div>
                  </div>
                ) : null}
                {src ? (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-teal-700 hover:underline"
                  >
                    <BookOpen size={13} />
                    {t('glossary.source')}: {ar ? src.ar || src.label : src.label || src.en}
                    <ExternalLink size={11} />
                  </a>
                ) : null}
              </Panel>
            )
          })}
        </div>
      )}
    </div>
  )
}
