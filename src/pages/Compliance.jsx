import React, { useMemo, useState } from 'react'
import { CalendarClock, ClipboardCheck, Landmark, Search, ShieldAlert } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Drawer, Field, NoAccess, Notice, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'

const riskTone = { high: 'neg', medium: 'warn', low: 'info' }
const statusTone = { implemented: 'pos', in_progress: 'info', gap: 'neg', not_assessed: 'neutral' }
const DECISIONS = [
  { id: 'compliant', tone: 'pos' },
  { id: 'partial', tone: 'warn' },
  { id: 'non_compliant', tone: 'neg' },
  { id: 'not_applicable', tone: 'neutral' },
]

export default function Compliance() {
  const { t, fmt, pick } = useLocale()
  const { can, canAny, me, logEvent } = useGovernance()
  const reqsQ = useLiveShared('compliance_requirements', { order: 'ref' })
  const revsQ = useLiveShared('compliance_reviews', { order: '-reviewedAt', limit: 200 })

  const requirements = reqsQ.data || []
  const reviews = revsQ.data || []

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [risk, setRisk] = useState('all')
  const [openId, setOpenId] = useState(null)
  const [decision, setDecision] = useState('compliant')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)

  const today = new Date().toISOString().slice(0, 10)
  const latestReview = useMemo(() => {
    const map = new Map()
    reviews.forEach((r) => {
      if (!map.has(r.requirementId)) map.set(r.requirementId, r)
    })
    return map
  }, [reviews])

  const q = query.trim().toLowerCase()
  const rows = requirements.filter((r) => {
    if (status !== 'all' && r.status !== status) return false
    if (risk !== 'all' && r.risk !== risk) return false
    if (!q) return true
    return [r.ref, r.requirementEn, r.requirementAr, r.framework, r.jurisdiction, r.ownerEn, r.area].some((v) =>
      String(v || '').toLowerCase().includes(q),
    )
  })

  const gaps = requirements.filter((r) => r.status === 'gap').length
  const inProgress = requirements.filter((r) => r.status === 'in_progress').length
  const overdue = requirements.filter((r) => r.reviewDate && r.reviewDate < today && r.status !== 'implemented').length

  const selected = requirements.find((r) => r.id === openId) || null
  const selectedReview = selected ? latestReview.get(selected.id) : null

  const recordReview = async () => {
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      const row = {
        id: `review-${selected.id}-${Date.now()}`,
        requirementId: selected.id,
        ref: selected.ref || '',
        decision,
        notes: notes.trim(),
        reviewerId: me?.id || 'unknown',
        reviewerEn: me?.nameEn || '',
        reviewerAr: me?.nameAr || '',
        reviewedAt: new Date().toISOString(),
      }
      await db.insertShared('compliance_reviews', row, row.id, {
        visibleTo: 'public',
        writableBy: 'anyone',
      })
      await logEvent({
        action: 'compliance.review_recorded',
        resourceType: 'compliance_requirement',
        resourceId: selected.id,
        target: selected.ref || pick(selected, 'requirement'),
        detail: `review → ${decision}`,
      })
      setSaved(true)
      setNotes('')
      revsQ.refetch?.()
    } catch (err) {
      setError(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  if (!canAny('governance')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.compliance')} subtitle={t('cmp.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.compliance')} subtitle={t('cmp.sub')} />

      <Grid cols={4} className="mb-3">
        <Kpi label={t('cmp.kpiTotal')} value={fmt.num(requirements.length)} hint={t('cmp.kpiTotalHint')} icon={Landmark} />
        <Kpi label={t('cmp.kpiGaps')} value={fmt.num(gaps)} tone={gaps ? 'neg' : 'pos'} hint={t('cmp.kpiGapsHint')} icon={ShieldAlert} />
        <Kpi label={t('cmp.kpiInProgress')} value={fmt.num(inProgress)} tone="warn" hint={t('cmp.kpiInProgressHint')} />
        <Kpi
          label={t('cmp.kpiOverdue')}
          value={fmt.num(overdue)}
          tone={overdue ? 'warn' : 'pos'}
          hint={t('cmp.kpiOverdueHint')}
          icon={CalendarClock}
        />
      </Grid>

      <Notice tone="warn" className="mb-3">{t('cmp.noCertification')}</Notice>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-3 items-start">
        <Panel
          title={t('cmp.registry')}
          hint={t('cmp.registryHint')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('cmp.search')}
                  className="input !h-8 !text-[11.5px] ps-8 w-40"
                  aria-label={t('cmp.search')}
                />
              </div>
              <select className="input !h-8 !text-[11.5px]" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('common.status')}>
                <option value="all">{t('cmp.allStatus')}</option>
                {['implemented', 'in_progress', 'gap', 'not_assessed'].map((s) => (
                  <option key={s} value={s}>
                    {t(`cmp.status.${s}`)}
                  </option>
                ))}
              </select>
              <select className="input !h-8 !text-[11.5px]" value={risk} onChange={(e) => setRisk(e.target.value)} aria-label={t('cmp.risk')}>
                <option value="all">{t('cmp.allRisk')}</option>
                {['high', 'medium', 'low'].map((r) => (
                  <option key={r} value={r}>
                    {t(`cmp.risk.${r}`)}
                  </option>
                ))}
              </select>
            </div>
          }
          bodyClass="!p-0"
        >
          {reqsQ.loading && !requirements.length ? (
            <div className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loading')}</div>
          ) : rows.length === 0 ? (
            <Empty title={t('cmp.empty')} hint={t('cmp.emptyHint')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th className="w-16">{t('cmp.ref')}</th>
                    <th>{t('cmp.requirement')}</th>
                    <th className="hidden lg:table-cell">{t('cmp.framework')}</th>
                    <th className="hidden md:table-cell">{t('cmp.colOwner')}</th>
                    <th>{t('cmp.risk')}</th>
                    <th>{t('common.status')}</th>
                    <th className="hidden xl:table-cell">{t('cmp.reviewDate')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const overdueRow = r.reviewDate && r.reviewDate < today && r.status !== 'implemented'
                    const rev = latestReview.get(r.id)
                    return (
                      <tr key={r.id} data-clickable="true" onClick={() => { setOpenId(r.id); setSaved(false); setError(null); setDecision(rev?.decision || 'compliant') }}>
                        <td className="num text-[11px] text-[var(--muted)]">{r.ref || '—'}</td>
                        <td>
                          <div className="font-medium text-[var(--navy)] leading-snug">{pick(r, 'requirement')}</div>
                          <div className="text-[10.5px] text-[var(--muted)]">{r.area || '—'}</div>
                        </td>
                        <td className="hidden lg:table-cell text-[11px] text-[var(--muted)] max-w-[180px] truncate">{r.framework || '—'}</td>
                        <td className="hidden md:table-cell text-[11.5px]">{pick(r, 'owner') || '—'}</td>
                        <td>
                          <Badge tone={riskTone[r.risk] || 'neutral'}>{t(`cmp.risk.${r.risk || 'low'}`)}</Badge>
                        </td>
                        <td>
                          <Badge tone={statusTone[r.status] || 'neutral'}>{t(`cmp.status.${r.status || 'not_assessed'}`)}</Badge>
                        </td>
                        <td className="hidden xl:table-cell text-[11px] num">
                          <span className={overdueRow ? 'text-[var(--warn)] font-medium' : 'text-[var(--muted)]'}>
                            {r.reviewDate ? fmt.dateLabel(r.reviewDate) : '—'}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="kicker mb-2">{t('cmp.byFramework')}</div>
            <div className="space-y-1.5">
              {[...new Set(requirements.map((r) => r.framework))].filter(Boolean).slice(0, 6).map((f) => {
                const list = requirements.filter((r) => r.framework === f)
                const open = list.filter((r) => r.status !== 'implemented').length
                return (
                  <div key={f} className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="text-[var(--ink-soft)] truncate">{f}</span>
                    <span className="num text-[var(--muted)] shrink-0">
                      {fmt.num(list.length - open)}/{fmt.num(list.length)}
                    </span>
                  </div>
                )
              })}
              {!requirements.length ? <p className="text-[11px] text-[var(--muted)]">—</p> : null}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('cmp.recentReviews')}</div>
            <div className="space-y-2">
              {reviews.slice(0, 4).map((r) => (
                <div key={r.id} className="flex items-start gap-2">
                  <ClipboardCheck size={12} className="mt-0.5 text-[var(--teal)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--navy)] truncate">
                      {r.ref || r.requirementId} · {t(`cmp.decision.${r.decision}`)}
                    </div>
                    <div className="text-[10px] text-[var(--muted)] num">
                      {pick(r, 'reviewer') || '—'} · {fmt.dateLabel(r.reviewedAt)}
                    </div>
                  </div>
                </div>
              ))}
              {!reviews.length ? <p className="text-[11px] text-[var(--muted)]">{t('cmp.noReviews')}</p> : null}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('cmp.scope')}</div>
            <p className="text-[11px] text-[var(--muted)] leading-relaxed">{t('cmp.scopeBody')}</p>
          </Card>
        </div>
      </div>

      <Drawer
        open={!!selected}
        onClose={() => setOpenId(null)}
        title={selected ? `${selected.ref || ''} · ${pick(selected, 'requirement')}` : ''}
        subtitle={selected ? `${selected.jurisdiction || '—'} · ${selected.framework || '—'}` : ''}
      >
        {selected ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={statusTone[selected.status] || 'neutral'}>{t(`cmp.status.${selected.status || 'not_assessed'}`)}</Badge>
              <Badge tone={riskTone[selected.risk] || 'neutral'}>{t(`cmp.risk.${selected.risk || 'low'}`)}</Badge>
              {selected.area ? <Badge tone="neutral">{selected.area}</Badge> : null}
              <Badge tone="info">{selected.jurisdiction || '—'}</Badge>
            </div>

            <div>
              <div className="kicker mb-1">{t('cmp.requirement')}</div>
              <p className="text-[12px] text-[var(--ink)] leading-relaxed">{pick(selected, 'requirement')}</p>
            </div>

            <dl className="text-[11.5px] divide-y divide-[#eef2f6]">
              {[
                [t('cmp.colOwner'), pick(selected, 'owner') || '—'],
                [t('cmp.evidence'), pick(selected, 'evidence') || '—'],
                [t('cmp.reviewDate'), selected.reviewDate ? fmt.dateLabel(selected.reviewDate) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 py-1.5">
                  <dt className="text-[var(--muted)] shrink-0">{k}</dt>
                  <dd className="text-[var(--navy)] font-medium text-end break-words">{v}</dd>
                </div>
              ))}
            </dl>

            {pick(selected, 'gap') ? (
              <div className="rounded-[var(--radius-sm)] border border-[rgba(220,38,38,0.2)] bg-[var(--neg-soft)] px-3 py-2">
                <div className="kicker mb-1 text-[#b91c1c]">{t('cmp.gap')}</div>
                <p className="text-[11.5px] text-[#b91c1c] leading-relaxed">{pick(selected, 'gap')}</p>
              </div>
            ) : null}

            <div className="pt-1 border-t border-[var(--line)]">
              <div className="kicker mb-1.5">{t('cmp.latestReview')}</div>
              {selectedReview ? (
                <div className="rounded-[var(--radius-sm)] bg-[var(--surface-2)] border border-[var(--line)] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-medium text-[var(--navy)]">{t(`cmp.decision.${selectedReview.decision}`)}</span>
                    <span className="text-[10.5px] text-[var(--muted)] num">{fmt.dateLabel(selectedReview.reviewedAt)}</span>
                  </div>
                  <div className="text-[10.5px] text-[var(--muted)] mt-0.5">{pick(selectedReview, 'reviewer') || '—'}</div>
                  {selectedReview.notes ? (
                    <p className="text-[11px] text-[var(--ink-soft)] mt-1 leading-relaxed">{selectedReview.notes}</p>
                  ) : null}
                </div>
              ) : (
                <p className="text-[11.5px] text-[var(--muted)]">{t('cmp.noReviews')}</p>
              )}
            </div>

            {can('governance.review') ? (
              <div className="pt-2 border-t border-[var(--line)] space-y-2">
                <div className="kicker">{t('cmp.recordReview')}</div>
                <Field label={t('cmp.decisionLabel')}>
                  <select className="input w-full" value={decision} onChange={(e) => setDecision(e.target.value)}>
                    {DECISIONS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {t(`cmp.decision.${d.id}`)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t('cmp.notes')} hint={t('cmp.notesHint')}>
                  <TextInput value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('cmp.notesPlaceholder')} />
                </Field>
                {error ? <Notice tone="warn">{error}</Notice> : null}
                {saved ? (
                  <div className="text-[11px] text-[#0a7a54] flex items-center gap-1.5">
                    <ClipboardCheck size={12} /> {t('cmp.saved')}
                  </div>
                ) : null}
                <button type="button" className="btn btn-primary w-full" onClick={recordReview} disabled={busy}>
                  {busy ? t('common.saving') : t('cmp.recordReviewAction')}
                </button>
                <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('cmp.recordNote')}</p>
              </div>
            ) : (
              <Notice tone="warn">{t('cmp.reviewLocked')}</Notice>
            )}
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
