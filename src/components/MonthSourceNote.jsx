import React from 'react'
import { useLocale } from '../i18n/LocaleProvider'

/**
 * One visible line, in the reader's language, saying where this month's figures
 * came from: approved entries, or the imported history for the branches that
 * have no approved entries yet. It is the same wording everywhere it appears,
 * so a fallback can never pass for a derived figure.
 */
export function sourceText(info, { t, fmt, pick }) {
  if (!info) return ''
  const derived = info.derived || []
  const imported = info.imported || []
  if (!derived.length && !imported.length) return ''
  const names = imported.map((r) => pick(r, 'name') || r.id)
  const list = names.slice(0, 4).join(' · ') + (names.length > 4 ? ` +${names.length - 4}` : '')
  const body =
    imported.length === 0
      ? t('src.all', { n: fmt.num(derived.length) })
      : t('src.mixed', { n: fmt.num(derived.length), m: fmt.num(imported.length), list })
  return derived.length > 0 && imported.length > 0 ? `${body} ${t('src.metrics')}` : body
}

export default function MonthSourceNote({ info, className = '' }) {
  const { t, fmt, pick } = useLocale()
  const body = sourceText(info, { t, fmt, pick })
  if (!body) return null
  return <p className={`text-[11.5px] leading-relaxed text-[var(--muted)] ${className}`}>{body}</p>
}
