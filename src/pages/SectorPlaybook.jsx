import React from 'react'
import { BookOpen, ExternalLink } from 'lucide-react'
import { Badge, Panel, PageIntro } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { SECTORS, sectorById } from '../data/sectorProfiles'
import { SECTOR_SPECS, SOURCES } from '../data/sectorSpecs'
import { useSectorPref } from '../lib/sectorPref'

/**
 * The sector's own working rules, on one page.
 *
 * What a record is in this business, the figures its managers are judged on and
 * the formula behind each one, the cost lines that make up its cost structure,
 * the words it uses, the reports a manager takes to a review, and the entry
 * types the business actually writes. Every formula names the source it follows.
 */
export default function SectorPlaybook() {
  const { t, lang } = useLocale()
  const sectorId = useSectorPref()
  const profile = sectorById(sectorId) || SECTORS[0]
  const spec = SECTOR_SPECS[profile.id]
  const ar = lang === 'ar'
  const src = (key) => SOURCES[key] || null

  if (!spec) {
    return (
      <div className="rise">
        <PageIntro title={t('sector.playbook.title')} subtitle={t('sector.playbook.empty')} />
      </div>
    )
  }

  const SourceLink = ({ id }) => {
    const s = src(id)
    if (!s) return null
    return (
      <a
        href={s.url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-[10.5px] text-[var(--teal-600,#0d7d72)] hover:underline"
        title={s.label}
      >
        <ExternalLink size={10} />
        {s.short}
      </a>
    )
  }

  return (
    <div className="rise">
      <PageIntro
        title={`${t('sector.playbook.title')} · ${ar ? profile.ar : profile.en}`}
        subtitle={t('sector.playbook.sub')}
      />

      <Panel title={t('sector.playbook.record')} hint={t('sector.playbook.recordHint')}>
        <p className="text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
          {ar ? spec.whatCountsAsRecordAr : spec.whatCountsAsRecordEn}
        </p>
      </Panel>

      <Panel className="mt-3" title={t('sector.playbook.metrics')} hint={t('sector.playbook.metricsHint')} bodyClass="!p-0">
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('sector.playbook.colName')}</th>
                <th>{t('sector.playbook.colUnit')}</th>
                <th>{t('sector.playbook.colFormula')}</th>
                <th className="hidden md:table-cell">{t('sector.playbook.colWhy')}</th>
                <th>{t('sector.playbook.colSource')}</th>
              </tr>
            </thead>
            <tbody>
              {spec.metrics.map((m) => (
                <tr key={m.id}>
                  <td className="font-medium text-[var(--navy)]">{ar ? m.ar : m.en}</td>
                  <td className="num text-[11px] text-[var(--muted)]">{m.unit}</td>
                  <td className="text-[11.5px] text-[var(--ink-soft)]">{ar ? m.formulaAr : m.formulaEn}</td>
                  <td className="hidden md:table-cell text-[11px] text-[var(--muted)]">{ar ? m.whyAr : m.whyEn}</td>
                  <td><SourceLink id={m.source} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-3" title={t('sector.playbook.costs')} hint={t('sector.playbook.costsHint')} bodyClass="!p-0">
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('sector.playbook.colCost')}</th>
                <th>{t('sector.playbook.colFormula')}</th>
                <th>{t('sector.playbook.colSource')}</th>
              </tr>
            </thead>
            <tbody>
              {spec.costs.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium text-[var(--navy)]">{ar ? c.ar : c.en}</td>
                  <td className="text-[11.5px] text-[var(--ink-soft)]">{ar ? c.formulaAr : c.formulaEn}</td>
                  <td><SourceLink id={c.source} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-3" title={t('sector.playbook.terms')} hint={t('sector.playbook.termsHint')}>
        <div className="flex flex-wrap gap-1.5">
          {spec.terms.map((w) => (
            <span key={w.en} className="rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-[11.5px] text-[var(--ink-soft)]">
              {ar ? w.ar : w.en}
              <span className="ms-1.5 text-[10px] text-[var(--muted)]" dir={ar ? 'ltr' : 'rtl'}>{ar ? w.en : w.ar}</span>
            </span>
          ))}
        </div>
      </Panel>

      <Panel className="mt-3" title={t('sector.playbook.reports')} hint={t('sector.playbook.reportsHint')} bodyClass="!p-0">
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('sector.playbook.colReport')}</th>
                <th>{t('sector.playbook.colCadence')}</th>
                <th>{t('sector.playbook.colContains')}</th>
                <th>{t('sector.playbook.colSource')}</th>
              </tr>
            </thead>
            <tbody>
              {spec.reports.map((r) => (
                <tr key={r.id}>
                  <td className="font-medium text-[var(--navy)]">{ar ? r.ar : r.en}</td>
                  <td><Badge tone="info">{ar ? r.cadenceAr : r.cadenceEn}</Badge></td>
                  <td className="text-[11.5px] text-[var(--ink-soft)]">{ar ? r.containsAr : r.containsEn}</td>
                  <td><SourceLink id={r.source} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel className="mt-3" title={t('sector.playbook.entries')} hint={t('sector.playbook.entriesHint')} bodyClass="!p-0">
        <div className="tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('sector.playbook.colEntry')}</th>
                <th>{t('sector.playbook.colFields')}</th>
              </tr>
            </thead>
            <tbody>
              {spec.entries.map((e) => (
                <tr key={e.id}>
                  <td className="font-medium text-[var(--navy)]">{ar ? e.ar : e.en}</td>
                  <td className="text-[11.5px] text-[var(--ink-soft)]">{ar ? e.fieldsAr : e.fieldsEn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <p className="mt-4 flex items-start gap-2 rounded-md bg-[var(--surface-2)] px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
        <BookOpen size={13} className="mt-0.5 shrink-0" />
        {t('sector.playbook.note')}
      </p>
    </div>
  )
}
