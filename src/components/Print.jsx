import React, { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { supabase } from '../lib/backend'
import { useLocale } from '../i18n/LocaleProvider'

/**
 * Printing.
 *
 * Every printable screen sets the running head and the foot for the paper it
 * produces: the tenant and the report on top, the period, the source line and
 * "page n of m" at the bottom. The values reach the @page margin boxes in
 * index.css as custom properties, so they follow the reader's language and
 * direction: Arabic paper is right-to-left with the same four lines.
 *
 * The screen shows the same four facts in a head block above the report, so the
 * sheet on paper and the sheet on screen cannot disagree.
 */

const PRINT_VARS = ['--print-head', '--print-period', '--print-source']

export function usePrintMeta({ head, period, source }) {
  const { lang } = useLocale()
  useEffect(() => {
    const root = document.documentElement
    const put = (name, value) => {
      if (value) root.style.setProperty(name, JSON.stringify(String(value)))
      else root.style.removeProperty(name)
    }
    put('--print-head', head)
    put('--print-period', period)
    put('--print-source', source)
    root.style.setProperty('--print-page-label', JSON.stringify(lang === 'ar' ? 'صفحة' : 'Page'))
    root.style.setProperty('--print-of-label', JSON.stringify(lang === 'ar' ? 'من' : 'of'))
    return () => {
      PRINT_VARS.forEach((name) => root.style.removeProperty(name))
    }
  }, [head, period, source, lang])
}

// One short, honest line for the foot of every page: where the figures came
// from. The full sentence stays in the report body where it can be read.
export function shortSource(info, { t, fmt }) {
  const derived = (info && info.derived) || []
  const imported = (info && info.imported) || []
  if (!derived.length && !imported.length) return t('print.src.none')
  if (!imported.length) return t('print.src.entries', { n: fmt.num(derived.length) })
  if (!derived.length) return t('print.src.imported', { n: fmt.num(imported.length) })
  return t('print.src.mixed', { n: fmt.num(derived.length), m: fmt.num(imported.length) })
}

// The company the signed-in person belongs to. Postgres returns only their own
// tenant row, so the name on paper cannot be another company's.
export function useTenantName() {
  const { lang, t } = useLocale()
  const [tenant, setTenant] = useState(null)
  useEffect(() => {
    let live = true
    supabase
      .from('tenants')
      .select('id,name,name_ar')
      .limit(1)
      .then(({ data }) => {
        if (live) setTenant(data?.[0] || null)
      })
    return () => {
      live = false
    }
  }, [])
  if (!tenant) return t('org.name')
  return lang === 'ar' ? tenant.name_ar || tenant.name : tenant.name
}

export function PrintButton({ className = '' }) {
  const { t } = useLocale()
  return (
    <button
      type="button"
      className={`btn !h-8 !text-[11.5px] no-print ${className}`}
      onClick={() => window.print()}
      title={t('print.hint')}
    >
      <Printer size={13} /> {t('print.action')}
    </button>
  )
}

// On paper only: the document head that says what this sheet is.
export function PrintHead({ tenant, title, period, scope }) {
  const { t, fmt } = useLocale()
  const meta = [period, scope].filter(Boolean).join(' · ')
  return (
    <div className="print-only print-head">
      <div className="print-head__row">
        <span className="print-head__tenant">{tenant}</span>
        <span className="print-head__brand">PVM</span>
      </div>
      <div className="print-head__title">{title}</div>
      <div className="print-head__meta">{meta}</div>
      <div className="print-head__meta">
        {t('print.generated', { when: fmt.dateLabel(new Date().toISOString()) })}
      </div>
    </div>
  )
}
