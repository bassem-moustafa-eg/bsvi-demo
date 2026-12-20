import React, { useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'

/**
 * How much of the company is actually in this month's figures.
 *
 * A comparison between branches is only fair when the branches reported. This
 * states the count, the month and the names that are missing, before anyone reads
 * a ranking or a variance. It never estimates the missing branches to fill the gap.
 */
export default function DataCoverage({ className = '' }) {
  const { t, fmt } = useLocale()
  const { branches, metrics, month } = useData()
  const [open, setOpen] = useState(false)

  const { reporting, total, missing } = useMemo(() => {
    const rows = (metrics || []).filter((m) => !month || m.month === month)
    const reported = new Set(rows.map((m) => m.branchId).filter(Boolean))
    const all = branches || []
    const missingNames = all.filter((b) => !reported.has(b.id)).map((b) => b.nameAr || b.nameEn || b.id)
    return { reporting: reported.size, total: all.length, missing: missingNames }
  }, [branches, metrics, month])

  if (!total || !reporting) return null
  const full = reporting >= total
  const Icon = full ? CheckCircle2 : AlertCircle

  return (
    <div className={`no-print text-[11px] ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${full ? 'border-[#cfe9df] bg-[var(--pos-soft)] text-[#0f766e]' : 'border-[#f3e2c7] bg-[var(--warn-soft)] text-[#92400e]'}`}
        title={t('coverage.hint')}
      >
        <Icon size={12} />
        <span>
          {t('coverage.line', { n: fmt.num(reporting), m: fmt.num(total) })}
        </span>
      </button>
      {open && !full ? (
        <div className="mt-1 rounded-[var(--radius-sm)] border border-[var(--line)] bg-white px-2.5 py-2 text-[11px] text-[var(--ink-soft)]">
          <div className="mb-0.5 font-medium text-[var(--navy)]">{t('coverage.missing')}</div>
          <div>{missing.join(' · ')}</div>
          <div className="mt-1 text-[10.5px] text-[var(--muted)]">{t('coverage.noEstimate')}</div>
        </div>
      ) : null}
    </div>
  )
}
