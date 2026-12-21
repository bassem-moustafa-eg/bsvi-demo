import { auditLabel } from '../lib/auditLabel'
import React, { useMemo, useState } from 'react'
import { Download, Info, Search, X } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useFinance } from '../data/FinanceProvider'
import { useData } from '../data/DataProvider'
import { select } from '../lib/store'

const STATES = ['draft', 'submitted', 'pending_approval', 'approved', 'posted', 'returned', 'rejected']
const APPROVED = new Set(['approved', 'posted'])
const tone = {
  approved: 'pos',
  posted: 'pos',
  pending_approval: 'warn',
  submitted: 'info',
  returned: 'warn',
  rejected: 'neg',
  draft: 'neutral',
}

const csvCell = (v) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * The ledger: every financial movement with the people who entered, reviewed
 * and approved it, the reason on anything sent back, and its state. Corrections
 * appear as their own rows that point at the original, because an approved row
 * is never rewritten.
 */
export default function Ledger() {
  const { t, fmt, pick, lang } = useLocale()
  const { can, me } = useGovernance()
  const { visibleEntries = [] } = useFinance() || {}
  const { branches = [] } = useData() || {}
  const allowed = can('financial.view') || can('reports.view')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [branchId, setBranchId] = useState('')
  const [state, setState] = useState('')
  const [person, setPerson] = useState('')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [q, setQ] = useState('')
  const [approvedOnly, setApprovedOnly] = useState(false)
  const [open, setOpen] = useState(null)

  const users = useMemo(() => select('governance_users', {}, { limit: 0 }) || [], [])
  const audits = useMemo(() => select('audit_events', {}, { limit: 0 }) || [], [])
  const branchName = (id) => {
    const b = branches.find((x) => x.id === id)
    return b ? pick(b, 'name') : id || '—'
  }
  const userName = (uid, email) => {
    if (email) return email
    const u = users.find((x) => x.id === uid)
    return u ? pick(u, 'name') : uid || '—'
  }

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (visibleEntries || [])
      .filter((e) => {
        if (approvedOnly && !APPROVED.has(e.status)) return false
        if (state && e.status !== state) return false
        if (branchId && e.branchId !== branchId) return false
        if (from && String(e.date || '') < from) return false
        if (to && String(e.date || '') > to) return false
        if (min && Number(e.netAmount || 0) < Number(min)) return false
        if (max && Number(e.netAmount || 0) > Number(max)) return false
        if (person) {
          const who = [e.createdBy, e.reviewerUid, e.approverUid, e.reviewerEmail, e.approverEmail].filter(Boolean)
          if (!who.includes(person)) return false
        }
        if (term) {
          const hay = [e.ref, e.description, e.descriptionEn, e.type, e.category, e.status, e.reason, e.decisionNote, branchName(e.branchId)]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          if (!hay.includes(term)) return false
        }
        return true
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  }, [visibleEntries, approvedOnly, state, branchId, from, to, min, max, person, q, branches])

  const totals = useMemo(() => {
    const approved = (visibleEntries || []).filter((e) => APPROVED.has(e.status))
    const waiting = (visibleEntries || []).filter((e) => ['submitted', 'pending_approval'].includes(e.status))
    const back = (visibleEntries || []).filter((e) => ['returned', 'rejected'].includes(e.status))
    return {
      approved: approved.reduce((n, e) => n + Number(e.reportingAmount || e.netAmount || 0), 0),
      approvedCount: approved.length,
      waiting: waiting.length,
      back: back.length,
    }
  }, [visibleEntries])

  const exportCsv = () => {
    const head = [
      t('lg.colDate'), t('lg.colRef'), t('lg.colBranch'), t('lg.colType'), t('lg.colDescription'),
      t('lg.colAmount'), t('lg.colState'), t('lg.colEnteredBy'), t('lg.colReviewedBy'), t('lg.colApprovedBy'), t('lg.colReason'),
    ]
    const lines = [head.map(csvCell).join(',')]
    rows.forEach((e) => {
      lines.push([
        e.date || '', e.ref || e.id, branchName(e.branchId), e.type || '', e.description || e.descriptionEn || '',
        e.netAmount || 0, e.status || '', userName(e.createdBy, e.authorEmail),
        userName(e.reviewerUid, e.reviewerEmail), userName(e.approverUid, e.approverEmail),
        e.reason || e.decisionNote || '',
      ].map(csvCell).join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ledger-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  /**
   * One timeline, not two. The audit rows are the server's own record of each
   * transition, so they lead; a step that appears in both the audit rows and
   * the entry's history is shown once. Identical repeats (same action, same
   * person, same second) collapse, so a replayed transition cannot look like a
   * second approval.
   */
  const trace = (entry) => {
    const auditRows = audits
      .filter((a) => String(a.resourceId || '') === `financial_entries:${entry.id}` || a.resourceId === entry.id)
      .slice()
      .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')))
    const seen = new Set()
    const timeline = []
    auditRows.forEach((a) => {
      const key = `${a.action}|${a.actorEmail || a.actor || ''}|${String(a.at || '').slice(0, 19)}`
      if (seen.has(key)) return
      seen.add(key)
      timeline.push({
        action: String(a.action || '').replace(/^finance\./, ''),
        by: a.actor,
        byEmail: a.actorEmail,
        at: a.at,
        reason: a.toStatus && a.fromStatus ? `${a.fromStatus} -> ${a.toStatus}` : a.detail || '',
      })
    })
    if (!timeline.length) {
      ;(entry.history || []).forEach((h) => {
        const key = `${h.action}|${h.byEmail || h.by || ''}|${String(h.at || '').slice(0, 19)}`
        if (seen.has(key)) return
        seen.add(key)
        timeline.push({ action: h.action, by: h.by, byEmail: h.byEmail, at: h.at, reason: h.reason || h.to || '' })
      })
    }
    return { timeline, auditRows: [] }
  }

  if (!allowed) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.ledger')} subtitle={t('lg.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.ledger')} subtitle={t('lg.sub')} />

      <Grid cols={4}>
        <Kpi label={t('lg.kpiApproved')} value={fmt.money(totals.approved)} tone="pos" hint={t('lg.kpiApprovedHint', { n: totals.approvedCount })} />
        <Kpi label={t('lg.kpiWaiting')} value={totals.waiting} tone="warn" hint={t('lg.kpiWaitingHint')} />
        <Kpi label={t('lg.kpiBack')} value={totals.back} tone="neg" hint={t('lg.kpiBackHint')} />
        <Kpi label={t('lg.kpiRows')} value={rows.length} tone="info" hint={t('lg.kpiRowsHint')} />
      </Grid>

      <div className="mt-3">
        <Panel
          title={t('lg.filters')}
          hint={t('lg.filtersHint')}
          action={
            <button type="button" className="btn !h-7 !text-[11px]" onClick={exportCsv} disabled={!rows.length}>
              <Download size={11} />
              {t('lg.export')}
            </button>
          }
        >
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.from')}</span>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.to')}</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.branch')}</span>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]">
                <option value="">{t('lg.all')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{pick(b, 'name')}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.state')}</span>
              <select value={state} onChange={(e) => setState(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]">
                <option value="">{t('lg.all')}</option>
                {STATES.map((s) => (
                  <option key={s} value={s}>{t(`fc.status.${s}`)}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.person')}</span>
              <select value={person} onChange={(e) => setPerson(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]">
                <option value="">{t('lg.all')}</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{pick(u, 'name')}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.minAmount')}</span>
              <input type="number" value={min} onChange={(e) => setMin(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.maxAmount')}</span>
              <input type="number" value={max} onChange={(e) => setMax(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('lg.search')}</span>
              <div className="flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1">
                <Search size={11} className="text-[var(--muted)]" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('lg.searchHint')}
                  className="w-full bg-transparent text-[11.5px] outline-none" />
              </div>
            </label>
          </div>
          <label className="mt-2 flex items-center gap-2 text-[11px] text-[var(--ink-soft)]">
            <input type="checkbox" checked={approvedOnly} onChange={(e) => setApprovedOnly(e.target.checked)} />
            {t('lg.approvedOnly')}
          </label>
        </Panel>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
        <Info size={13} className="mt-0.5 shrink-0 text-[var(--muted)]" />
        <p className="text-[11px] leading-snug text-[var(--muted)]">{t('lg.splitNote')}</p>
      </div>

      <div className="mt-3">
        <Panel title={t('lg.rows')} hint={t('lg.rowsHint', { n: rows.length })}>
          {!rows.length ? (
            <Empty title={t('lg.none')} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11.5px]">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wide text-[var(--muted)]">
                    <th className="px-2 py-1 text-start">{t('lg.colDate')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colRef')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colBranch')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colDescription')}</th>
                    <th className="px-2 py-1 text-end">{t('lg.colAmount')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colState')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colEnteredBy')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colReviewedBy')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colApprovedBy')}</th>
                    <th className="px-2 py-1 text-start">{t('lg.colReason')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 300).map((e) => (
                    <tr key={e.id} className="cursor-pointer border-t border-[var(--line)] hover:bg-[var(--surface-2)]"
                      onClick={() => setOpen(e)}>
                      <td className="px-2 py-1 text-[var(--muted)]" dir="ltr">{e.date || '—'}</td>
                      <td className="px-2 py-1 font-mono text-[10.5px]" dir="ltr">{e.ref || e.id}</td>
                      <td className="px-2 py-1">{branchName(e.branchId)}</td>
                      <td className="px-2 py-1 text-[var(--ink)]">{e.description || e.descriptionEn || e.type || '—'}</td>
                      <td className="px-2 py-1 text-end font-medium" dir="ltr">{fmt.moneyNumber(e.netAmount || 0)}</td>
                      <td className="px-2 py-1"><Badge tone={tone[e.status] || 'neutral'}>{t(`fc.status.${e.status}`)}</Badge></td>
                      <td className="px-2 py-1 text-[var(--muted)]">{userName(e.createdBy, e.authorEmail)}</td>
                      <td className="px-2 py-1 text-[var(--muted)]">{e.reviewerEmail || userName(e.reviewerUid) || '—'}</td>
                      <td className="px-2 py-1 text-[var(--muted)]">{e.approverEmail || userName(e.approverUid) || '—'}</td>
                      <td className="px-2 py-1 text-[var(--muted)]">{e.reason || e.decisionNote || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
                {rows.length > 300 && (
                  <p className="px-2 py-1.5 text-[11px] text-[var(--muted)]">{t('lg.showingFirst', { shown: 300, n: rows.length })}</p>
                )}
            </div>
          )}
        </Panel>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4" onClick={() => setOpen(null)}>
          <div className="mt-10 w-full max-w-2xl rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl"
            onClick={(ev) => ev.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[13px] font-semibold text-[var(--ink)]">{open.description || open.descriptionEn || open.type || '—'}</div>
                <div className="mt-0.5 font-mono text-[11px] text-[var(--muted)]" dir="ltr">{open.ref || ''}</div>
              </div>
              <button type="button" className="btn !h-7 !px-2" onClick={() => setOpen(null)}><X size={12} /></button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11.5px] sm:grid-cols-3">
              <div><span className="text-[var(--muted)]">{t('lg.colBranch')}: </span>{branchName(open.branchId)}</div>
              <div><span className="text-[var(--muted)]">{t('lg.colAmount')}: </span>{fmt.money(open.netAmount || 0)}</div>
              <div><span className="text-[var(--muted)]">{t('lg.colState')}: </span>{t(`fc.status.${open.status}`)}</div>
            </div>
            <div className="mt-3">
              <div className="mb-1 text-[11px] font-semibold text-[var(--ink)]">{t('lg.history')}</div>
              {trace(open).timeline.length === 0 ? (
                <p className="text-[11px] text-[var(--muted)]">{t('lg.noHistory')}</p>
              ) : (
                <ol className="space-y-1">
                  {trace(open).timeline.map((s, i) => (
                    <li key={i} className="rounded-md border border-[var(--line)] px-2 py-1 text-[11px]">
                      <span className="font-medium">{s.action}</span>
                      <span className="text-[var(--muted)]"> · {s.byEmail || userName(s.by)} · {String(s.at || '').slice(0, 16).replace('T', ' ')}</span>
                      {s.reason ? <span className="text-[var(--muted)]"> · {s.reason}</span> : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>
            {trace(open).auditRows.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-[11px] font-semibold text-[var(--ink)]">{t('lg.audit')}</div>
                <ul className="space-y-1">
                  {trace(open).auditRows.map((a, i) => (
                    <li key={i} className="rounded-md border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--muted)]">
                      {auditLabel(a.action, lang)} · {a.actorEmail || '—'} · {a.detail || ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
