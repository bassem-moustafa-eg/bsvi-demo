import React, { useMemo, useState } from 'react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useBranchLabel } from '../lib/branchLabel'
import { useLiveShared } from '../lib/useLive'

/**
 * One register screen, driven by a description of the register.
 *
 * A register is a stored collection with a reference, a branch and a state.
 * The screen shows the rows that exist, counts them, and states plainly where
 * they come from: rows written by the application itself, or rows seeded for
 * the demo because no source system feeds this register yet. Nothing is
 * invented at render time.
 */
export const REGISTERS = {
  procurement: {
    collection: 'purchase_orders',
    columns: ['ref', 'vendor', 'branch', 'amount', 'status'],
    dates: ['requestedAt', 'deliveryDate'],
    search: ['ref', 'vendor', 'branchName', 'status'],
    money: 'amount',
  },
  collections: {
    collection: 'collection_cases',
    columns: ['ref', 'customer', 'amountDue', 'stage', 'owner'],
    dates: [],
    sub: { customer: ['branch'], amountDue: ['daysOverdue'], owner: ['nextAction'] },
    search: ['ref', 'customer', 'branchName', 'stage', 'owner'],
    money: 'amountDue',
  },
  legal: {
    collection: 'legal_cases',
    columns: ['ref', 'matter', 'counterparty', 'status', 'exposure'],
    dates: ['nextHearing'],
    sub: { matter: ['type'] },
    search: ['ref', 'matter', 'counterparty', 'status'],
    money: 'exposure',
  },
  quality: {
    collection: 'quality_checks',
    columns: ['ref', 'area', 'branch', 'score', 'status'],
    dates: ['checkedAt'],
    sub: { area: ['findings'], status: ['auditor'] },
    search: ['ref', 'area', 'branchName', 'auditor'],
  },
  dataQuality: {
    collection: 'platform_quality_findings',
    columns: ['ref', 'area', 'branch', 'severity', 'status'],
    dates: ['detectedAt'],
    sub: { area: ['detail'] },
    search: ['ref', 'area', 'severity', 'detail'],
  },
  systemHealth: {
    collection: 'system_health_checks',
    columns: ['ref', 'service', 'status', 'latencyMs'],
    dates: ['checkedAt'],
    sub: { service: ['note'] },
    search: ['ref', 'service', 'status', 'note'],
  },
}

const toneFor = (value) => {
  const v = String(value || '').toLowerCase()
  if (['approved', 'received', 'pass', 'ok', 'resolved', 'settled', 'closed', 'legal', 'done'].includes(v)) return 'pos'
  if (['draft', 'watch', 'degraded', 'open', 'call', 'reminder', 'medium', 'hearing', 'planned'].includes(v)) return 'warn'
  if (['cancelled', 'fail', 'failed', 'down', 'high', 'field-visit'].includes(v)) return 'neg'
  return 'neutral'
}

export default function Register({ id }) {
  const { t, fmt, pick } = useLocale()
  const branchLabel = useBranchLabel()
  const cfg = REGISTERS[id]
  const q = useLiveShared(cfg.collection, { limit: 500 })
  const rows = q.data || []
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')

  const statuses = useMemo(() => [...new Set(rows.map((r) => r.status || r.stage).filter(Boolean))], [rows])
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (status !== 'all' && (r.status || r.stage) !== status) return false
      if (!needle) return true
      return cfg.search.some((k) => String(r[k] || '').toLowerCase().includes(needle))
    })
  }, [rows, query, status, cfg.search])

  const seeded = rows.some((r) => r.seeded)
  const total = cfg.money ? rows.reduce((a, r) => a + (Number.isFinite(+r[cfg.money]) ? +r[cfg.money] : 0), 0) : null
  const openish = rows.filter((r) => ['open', 'draft', 'watch', 'degraded', 'fail', 'call', 'reminder', 'field-visit', 'hearing'].includes(String(r.status || r.stage || '').toLowerCase())).length

  const shortDate = (value) => {
    if (!value) return ''
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return String(value)
    const two = (n) => String(n).padStart(2, '0')
    return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`
  }
  const cell = (row, key) => {
    const value = row[key]
    if (cfg.sub && cfg.sub[key]) {
      // Extra facts ride under their column instead of widening the table past
      // a phone screen. Every register keeps five columns at most.
      return (
        <span>
          <span className="block">{value == null || value === '' ? '—' : String(value)}</span>
          {cfg.sub[key].map((field) => {
            const extra = row[field]
            if (extra == null || extra === '') return null
            const text = field === 'daysOverdue' ? t('reg.sub.daysOverdue', { n: fmt.num(extra) }) : field === 'branch' ? branchLabel(row.branchId, extra) : field === 'type' ? t(`reg.val.${String(extra).toLowerCase()}`) : String(extra)
            return (
              <span key={field} className="block text-[10.5px] leading-snug text-[var(--muted)]">
                {text}
              </span>
            )
          })}
        </span>
      )
    }
    if (key === 'ref') {
      // The date rides with the reference as a second line: a narrow trailing
      // date column was being cut to the year on a phone.
      const dates = (cfg.dates || []).map((k) => shortDate(row[k])).filter(Boolean)
      return (
        <span>
          <span className="block">{value == null || value === '' ? '—' : String(value)}</span>
          {dates.length > 0 && (
            <span className="block text-[10px] text-[var(--muted)] num" dir="ltr">
              {dates.join(' · ')}
            </span>
          )}
        </span>
      )
    }
    if (key === 'branch') return branchLabel(row.branchId, row.branchName)
    if (key === 'amount' || key === 'amountDue' || key === 'exposure') return fmt.money(value)
    if (key === 'score') return `${fmt.num(value)}%`
    if (key === 'latencyMs') return value ? `${fmt.num(value)} ms` : '—'
    if (key === 'daysOverdue') return fmt.num(value)
    if (['status', 'stage', 'severity', 'type', 'area', 'service'].includes(key)) {
      return <Badge tone={toneFor(value)}>{t(`reg.val.${String(value || '').toLowerCase()}`)}</Badge>
    }
    if (['requestedAt', 'deliveryDate', 'nextHearing', 'checkedAt', 'detectedAt'].includes(key)) {
      if (!value) return '—'
      const d = new Date(value)
      if (Number.isNaN(d.getTime())) return String(value)
      const two = (n) => String(n).padStart(2, '0')
      return <span className="num whitespace-nowrap" dir="ltr">{`${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`}</span>
    }
    return value == null || value === '' ? '—' : String(value)
  }

  return (
    <div className="rise">
      <PageIntro title={t(`reg.${id}.title`)} subtitle={t(`reg.${id}.sub`)} />

      <Grid cols={3}>
        <Kpi label={t('reg.kpi.rows')} value={fmt.num(rows.length)} tone="neutral" hint={t('reg.kpi.rowsHint')} />
        <Kpi label={t('reg.kpi.open')} value={fmt.num(openish)} tone={openish ? 'warn' : 'pos'} hint={t('reg.kpi.openHint')} />
        {cfg.money ? (
          <Kpi label={t('reg.kpi.value')} value={fmt.money(total)} tone="neutral" hint={t('reg.kpi.valueHint')} />
        ) : (
          <Kpi label={t('reg.kpi.source')} value={seeded ? t('reg.source.seeded') : t('reg.source.live')} tone="neutral" hint={t('reg.source.hint')} />
        )}
      </Grid>

      <Panel className="mt-4" title={t(`reg.${id}.title`)} hint={t('reg.panel.hint', { n: filtered.length })}>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <TextInput value={query} onChange={setQuery} placeholder={t('reg.search')} />
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('reg.col.status')}>
            <option value="all">{t('reg.allStates')}</option>
            {statuses.map((s) => (
              <option key={s} value={s}>{t(`reg.val.${String(s).toLowerCase()}`)}</option>
            ))}
          </select>
        </div>

        {rows.length === 0 ? (
          <Empty title={t(`reg.${id}.empty`)} hint={t(`reg.${id}.emptyHint`)} />
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-[var(--muted)] text-[11px] uppercase tracking-wide">
                  {cfg.columns.map((c) => (
                    <th key={c} className="text-start py-2 whitespace-nowrap">{t(`reg.col.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id || row.ref} className="border-t border-[var(--line)]">
                    {cfg.columns.map((c) => (
                      <td key={c} className="py-2 pe-3 align-top">{cell(row, c)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mt-4" title={t('reg.note.title')}>
        <p className="text-[12px] leading-relaxed text-[var(--muted)]">{t(`reg.${id}.note`)}</p>
        {seeded && <p className="text-[12px] leading-relaxed text-[var(--warn)] mt-2">{t('reg.seededNote')}</p>}
      </Panel>
    </div>
  )
}
