import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Clock3, Lock } from 'lucide-react'
import { Badge, Card, PageIntro, Panel } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { LIVE_MODULES, findNavItem } from '../data/nav'

export default function ModulePage() {
  const { t } = useLocale()
  const location = useLocation()
  const item = findNavItem(location.pathname)

  if (!item) {
    return (
      <div className="rise">
        <PageIntro title={t('common.noData')} subtitle={t('app.tagline')}>
          <Link to="/" className="btn btn-primary">
            {t('soon.back')}
          </Link>
        </PageIntro>
        <Card className="p-5">
          <p className="text-[12px] text-[var(--muted)]">{location.pathname}</p>
        </Card>
      </div>
    )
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

        <Panel title={t('soon.today')} hint={t('common.aboutBody').slice(0, 90) + '…'}>
          <ul className="space-y-1">
            {LIVE_MODULES.map((mod) => (
              <li key={mod.id}>
                <Link
                  to={mod.path}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-2 hover:bg-[var(--surface-2)] group"
                >
                  <span className="text-[11.5px] font-medium text-[var(--ink)] group-hover:text-[var(--navy)]">
                    {t(`nav.${mod.id}`)}
                  </span>
                  <ArrowRight size={12} className="text-[var(--muted)] rtl-flip" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
