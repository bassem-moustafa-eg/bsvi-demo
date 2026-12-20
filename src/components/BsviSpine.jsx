import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Compass } from 'lucide-react'
import { Badge } from './Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useBsviModel } from '../data/useBsviModel'
import { bandOf } from '../data/bsvi'

const bandTone = { strong: 'pos', stable: 'teal', watch: 'warn', 'at-risk': 'neg', unmeasured: 'neutral', partial: 'neutral' }

const shownBand = (dim) => (dim.score == null ? 'unmeasured' : dim.coverage < 50 ? 'partial' : bandOf(dim.score))

/**
 * The framework on the home surface: the five dimensions, the provisional
 * composite, and a way into the evidence. Numbers come from the same model the
 * diagnosis screen uses, so the two can never disagree.
 */
export default function BsviSpine() {
  const { t, pick, fmt } = useLocale()
  const { summary, composite, month, scopeRows } = useBsviModel()

  const measured = summary.filter((d) => d.score != null).length
  const band = bandOf(composite.value)

  return (
    <div className="card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass size={14} className="text-[var(--teal)] shrink-0" />
          <h2 className="text-[12.5px] font-semibold text-[var(--navy)]">{t('bsvi.spine')}</h2>
          <Badge tone="warn">{t('bsvi.provisional')}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[var(--muted)] num">{fmt.monthLabel(month)}</span>
          <span className="text-[10px] text-[var(--muted)]">
            {t('bsvi.spineMeasured', { n: measured, total: summary.length })}
          </span>
          <Link
            to="/bsvi/diagnose"
            className="text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72] flex items-center gap-1"
          >
            {t('bsvi.spineOpen')}
            <ArrowRight size={11} className="rtl:rotate-180" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 mt-3">
        {summary.map((dim) => (
          <div key={dim.id} className="spine-cell" data-band={shownBand(dim)}>
            <div className="flex items-center gap-1.5">
              <span className="grid h-4 w-4 place-items-center rounded bg-[var(--navy)] text-[9px] font-semibold text-white">
                {dim.letter}
              </span>
              <span className="text-[10px] text-[var(--muted)] truncate">{pick(dim, 'name')}</span>
            </div>
            <div className="text-[17px] font-semibold text-[var(--navy)] num leading-tight mt-0.5">
              {dim.score == null ? '—' : dim.score}
            </div>
            <div className="text-[9.5px] text-[var(--muted)] num">
              {t('bsvi.dimMeasured', { m: dim.measured, total: dim.total })} · {t(`bsvi.band.${shownBand(dim)}`)}
            </div>
          </div>
        ))}
        <div className="spine-cell" data-band={composite.provisional ? 'unmeasured' : band}>
          <div className="text-[10px] text-[var(--muted)] truncate">{t('bsvi.spineComposite')}</div>
          <div className="text-[17px] font-semibold text-[var(--navy)] num leading-tight mt-0.5">
            {composite.value == null ? '—' : composite.value}
            <span className="text-[10px] text-[var(--muted)] font-normal">/100</span>
          </div>
          <div className="text-[9.5px] text-[var(--muted)]">
            {composite.provisional ? t('bsvi.notConfirmed') : t(`bsvi.band.${band}`)} ·{' '}
            {t('bsvi.spineCoverage', { n: composite.coverage })}
          </div>
        </div>
      </div>
    </div>
  )
}
