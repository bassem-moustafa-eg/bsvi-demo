import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { translate as baseTranslate } from './messages'
import { sectorize } from './sectorWords'

/** Every translated string passes through the company's own words. */
const translate = (lang, key, vars) => sectorize(baseTranslate(lang, key, vars), lang)

const STORAGE_KEY = 'pvm.lang'

const LocaleContext = createContext(null)

function readInitialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'ar' || saved === 'en') return saved
  } catch {}
  try {
    if (String(navigator.language || '').toLowerCase().startsWith('ar')) return 'ar'
  } catch {}
  return 'en'
}

function makeFormatters(lang) {
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'
  const currencyLabel = lang === 'ar' ? 'ج.م' : 'EGP'

  const dec = (digits) =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const full = dec(0)
  const oneDecimal = dec(1)

  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
  const monthLong = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  const monthShort = new Intl.DateTimeFormat(locale, { month: 'short' })
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })

  const withLabel = (text) => (lang === 'ar' ? `${text} ${currencyLabel}` : `${currencyLabel} ${text}`)

  return {
    locale,
    num: (n) => (Number.isFinite(+n) ? full.format(+n) : '—'),
    num1: (n) => (Number.isFinite(+n) ? oneDecimal.format(+n) : '—'),
    money: (n) => (Number.isFinite(+n) ? withLabel(full.format(+n)) : '—'),
    /* A rate in money (cost per km, fare per passenger-km) keeps its decimal:
       rounding 8.3 to 8 loses the whole point of the figure. */
    money1: (n) => (Number.isFinite(+n) ? withLabel(oneDecimal.format(+n)) : '—'),
    moneyCompact: (n) => (Number.isFinite(+n) ? withLabel(compact.format(+n)) : '—'),
    moneyNumber: (n) => (Number.isFinite(+n) ? full.format(+n) : '—'),
    pct: (n, digits = 1) =>
      Number.isFinite(+n) ? `${dec(digits).format(+n)}%` : '—',
    pts: (n) => (Number.isFinite(+n) ? `${oneDecimal.format(+n)}` : '—'),
    monthLabel: (m) => {
      if (!m) return '—'
      const d = new Date(`${m}-01T00:00:00`)
      return Number.isNaN(d.getTime()) ? m : monthLong.format(d)
    },
    monthShort: (m) => {
      if (!m) return '—'
      const d = new Date(`${m}-01T00:00:00`)
      return Number.isNaN(d.getTime()) ? m : monthShort.format(d)
    },
    dateLabel: (iso) => {
      if (!iso) return '—'
      const d = new Date(iso)
      return Number.isNaN(d.getTime()) ? iso : dayMonth.format(d)
    },
  }
}

export function LocaleProvider({ children }) {
  const [lang, setLangState] = useState(readInitialLang)

  useEffect(() => {
    const dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
    document.documentElement.dir = dir
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {}
  }, [lang])

  const setLang = useCallback((next) => {
    if (next === 'ar' || next === 'en') setLangState(next)
  }, [])

  const value = useMemo(() => {
    const fmt = makeFormatters(lang)
    const t = (key, vars) => translate(lang, key, vars)
    /** Pick the localized value of a bilingual record field: pick({en, ar}) or pick(row, 'name') */
    const pick = (source, field) => {
      if (field && source) {
        return lang === 'ar' ? source[`${field}Ar`] || source[field] || source[`${field}En`] : source[`${field}En`] || source[field] || source[`${field}Ar`]
      }
      return ''
    }
    return { lang, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang, toggleLang: () => setLang(lang === 'ar' ? 'en' : 'ar'), t, fmt, pick }
  }, [lang, setLang])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale must be used inside LocaleProvider')
  return ctx
}

export default LocaleProvider
