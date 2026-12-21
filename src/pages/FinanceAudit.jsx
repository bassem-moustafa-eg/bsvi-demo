import { auditLabel } from '../lib/auditLabel'
import React, { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Badge, Empty, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useFinance } from '../data/FinanceProvider'

export default function FinanceAudit() {
  const { t, fmt, pick, lang } = useLocale()
  const { audit } = useGovernance()
  const { can } = useFinance()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')

  const matched = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (audit || [])
      .filter((e) => String(e.action || '').startsWith('finance.') || String(e.action || '').startsWith('operations.'))
      .filter((e) => (kind === 'all' ? true : String(e.action).startsWith(kind)))
      .filter((e) => {
        if (!q) return true
        return [e.action, e.resourceId, e.detail, e.actorEn, e.actorAr].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
      })
      .sort((a, b) => String(b.ts).localeCompare(String(a.ts)))
  }, [audit, kind, query])

  // The table draws at most AUDIT_ROWS; when it is showing a part it says so,
  // so a reader never mistakes a page of the trail for the whole trail.
  const AUDIT_ROWS = 200
  const events = matched.slice(0, AUDIT_ROWS)

  if (!can('financial.view') && !can('governance.audit')) {
    return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />
  }

  return (
    <div className="rise">
      <PageIntro title={t('fc.audTitle')} subtitle={t('fc.audSub')} />

      <Panel
        bodyClass="!p-0"
        title={t('fc.audTitle')}
        hint={t('fc.count', { n: events.length })}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative">
              <Search size={12} className="absolute start-2 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <TextInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('fc.filterSearch')}
                className="!h-8 !text-[11.5px] !w-[220px] !ps-7"
                aria-label={t('fc.filterSearch')}
              />
            </span>
            <Select
              className="!h-8 !text-[11.5px] !w-auto"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              options={[
                { value: 'all', label: t('common.all') },
                { value: 'finance.', label: t('fc.regTitle') },
                { value: 'operations.', label: t('fc.regOpTitle') },
              ]}
            />
          </div>
        }
      >
        {events.length === 0 ? (
          <Empty title={t('fc.audEmpty')} hint={t('fc.audSub')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('fc.audActor')}</th>
                  <th>{t('fc.audAction')}</th>
                  <th>{t('fc.audResource')}</th>
                  <th>{t('fc.audOutcome')}</th>
                  <th>{t('fc.colUpdated')}</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id || `${event.ts}-${event.action}`}>
                    <td className="text-[11.5px] text-[var(--ink)] max-w-[150px] truncate">{pick(event, 'actor') || event.actorId}</td>
                    <td className="max-w-[280px]">
                      <span className="block text-[11px] text-[var(--navy)]">{auditLabel(event.action, lang)}</span>
                      <span className="block text-[9.5px] text-[var(--muted)]">{String(event.action).split('.')[0]}</span>
                      {event.detail ? <span className="block text-[10.5px] text-[var(--muted)] truncate">{event.detail}</span> : null}
                    </td>
                    <td className="text-[10.5px] text-[var(--muted)] max-w-[160px] truncate">
                      {event.resourceType ? `${event.resourceType} · ${event.resourceId || '—'}` : '—'}
                    </td>
                    <td>
                      <Badge tone={event.outcome === 'success' ? 'pos' : 'warn'}>{event.outcome === 'success' ? (lang === 'ar' ? 'تم' : 'Done') : event.outcome === 'denied' ? (lang === 'ar' ? 'مرفوض' : 'Refused') : event.outcome || '—'}</Badge>
                    </td>
                    <td className="text-[10.5px] text-[var(--muted)] whitespace-nowrap">{fmt.dateLabel(event.ts)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {matched.length > AUDIT_ROWS && (
              <p className="px-3 py-2 text-[11px] text-[var(--muted)]">{t('fc.audShowing', { shown: AUDIT_ROWS, n: matched.length })}</p>
            )}
          </div>
        )}
      </Panel>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('fc.audSub')}</p>
    </div>
  )
}
