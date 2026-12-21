import React from 'react'
import { useLocale } from '../../i18n/LocaleProvider'
import { costCopy } from '../../i18n/costCopy'

/** The bilingual copy for the cost screens, with the language already applied. */
export function useCostCopy() {
  const { lang } = useLocale()
  return (key, vars) => {
    const dict = costCopy[lang] || costCopy.en
    let text = dict[key] != null ? dict[key] : costCopy.en[key] != null ? costCopy.en[key] : key
    if (vars) for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v))
    return text
  }
}

/** A period chooser that only offers periods the company actually has. */
export function PeriodPicker({ periods, value, onChange, label, className = '' }) {
  const { fmt } = useLocale()
  if (!periods || !periods.length) return null
  return (
    <label className={`inline-flex items-center gap-2 ${className}`}>
      {label ? <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">{label}</span> : null}
      <select
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px] text-[var(--ink)]"
      >
        {[...periods].reverse().map((p) => (
          <option key={p} value={p}>
            {fmt.monthLabel(p)}
          </option>
        ))}
      </select>
    </label>
  )
}

/** A money cell: right-aligned figures, negatives in the loss colour. */
export function Money({ value, tone, className = '' }) {
  const { fmt } = useLocale()
  if (value == null || !Number.isFinite(Number(value))) {
    return <span className={`text-[var(--muted)] ${className}`}>—</span>
  }
  const negative = Number(value) < 0
  const colour = tone === 'neg' || negative ? 'text-[#b91c1c]' : tone === 'pos' ? 'text-[#0f766e]' : ''
  return <span className={`num ${colour} ${className}`}>{fmt.moneyNumber(Math.round(Number(value)))}</span>
}

/** The mark a figure carries when its input was never recorded. */
export function Missing({ label }) {
  return (
    <span className="inline-flex items-center rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-[1px] text-[10px] text-[var(--muted)]">
      {label}
    </span>
  )
}

/** What the cost layer a line lands in is called, in the reader's language. */
export function LayerTag({ layer, c }) {
  const map = {
    variable: 'cost.exp.layer.variable',
    fixed: 'cost.exp.layer.fixed',
    semi: 'cost.exp.layer.semi',
    central: 'cost.exp.layer.central',
    corporate: 'cost.exp.layer.corporate',
    finance: 'cost.exp.layer.finance',
    tax: 'cost.exp.layer.tax',
  }
  if (!map[layer]) return null
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--line)] px-2 py-[1px] text-[10px] text-[var(--ink-soft)]">
      {c(map[layer])}
    </span>
  )
}

/** Turn the refusal codes the provider returns into a sentence. */
export function refuseText(c, error) {
  if (!error) return ''
  const code = String(error.code || '')
  if (code === 'notSaved') {
    const reason = (error.vars && error.vars.reason) || 'unknown'
    const known = ['unknown', 'offline', 'denied']
    return c('cost.common.notSaved', { reason: c(`cost.common.reason.${known.includes(reason) ? reason : 'unknown'}`) })
  }
  const key = `cost.common.refuse.${code}`
  const text = c(key)
  if (text !== key) return text
  return (error.message && String(error.message)) || c('cost.common.refuse.write')
}

/** Export rows to CSV through the browser, with a real file the reader keeps. */
export function exportCsv(filename, header, rows) {
  const escape = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const body = [header, ...rows].map((r) => r.map(escape).join(',')).join('\n')
  const blob = new Blob([`\ufeff${body}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
