import React from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Clock3, Lock } from 'lucide-react'
import { Badge, Card, PageIntro, Panel } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { findNavItem } from '../data/nav'

export default function ModulePage() {
  const { t } = useLocale()
  const location = useLocation()
  const item = findNavItem(location.pathname)

  if (!item) {
    // An address this build does not have is not an empty screen: send the reader
    // to the dashboard rather than showing a "no data" page for a page that is not there.
    return <Navigate to="/" replace />
  }

  const id = item.id
  const title = t(`nav.${id}`)
  const desc = t(`mod.${id}.desc`)

  return (
    <div className="rise">
      <PageIntro title={title} subtitle={desc}>
        <Badge tone="warn">
          <Clock3 size={11} />
          {t('soon.badge')}
        </Badge>
      </PageIntro>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <Card className="lg:col-span-2 p-5">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-md bg-[var(--neutral-soft)] flex items-center justify-center shrink-0">
              <Lock size={15} className="text-[var(--muted)]" />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--navy)]">{t('soon.title')}</h2>
              <p className="text-[12px] text-[var(--muted)] leading-relaxed mt-1.5 max-w-xl">{t('soon.body')}</p>
              <p className="text-[11px] text-[var(--muted)] mt-2">{t('soon.roadmap')}</p>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--navy)] hover:text-[#0d7d72] mt-3"
              >
                <ArrowLeft size={12} className="rtl-flip" />
                {t('soon.back')}
              </Link>
            </div>
          </div>
        </Card>

      </div>
    </div>
  )
}
