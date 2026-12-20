import { auditLabel } from '../lib/auditLabel'
import React, { useMemo, useState } from 'react'
import {
  AlertTriangle, CheckCircle2, ClipboardCheck, Clock3, FileLock2, KeyRound, ScrollText, ShieldAlert, Users,
} from 'lucide-react'
import { Badge, Card, Grid, Kpi, PageIntro } from '../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, Tabs, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { BROAD_PERMISSIONS, SOD_RULES, detectSodConflicts, effectivePermissions } from '../data/governance'
import { db } from '../lib/db'

const newId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `r-${Date.now().toString(36)}`)

const DECISIONS = ['reviewed', 'approved', 'needs_change', 'revoked', 'exception']

export default function Governance() {
  const { t, fmt, pick, lang } = useLocale()
  const { users, roles, reviews, audit, can, me, logEvent, refetch, loading } = useGovernance()

  const [tab, setTab] = useState('reviews')
  const [auditQuery, setAuditQuery] = useState('')
  const [outcomeFilter, setOutcomeFilter] = useState('all')
  const [decisionFor, setDecisionFor] = useState(null)
  const [decision, setDecision] = useState('reviewed')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const conflicts = useMemo(
    () => users.flatMap((u) => (u.status === 'active' ? detectSodConflicts(u, roles) : [])),
    [users, roles],
  )

  const broadRoles = useMemo(
    () =>
      roles
        .map((r) => ({
          role: r,
          perms: (r.permissions || []).filter((p) => BROAD_PERMISSIONS.includes(p)),
          holders: users.filter((u) => (u.roleIds || []).includes(r.id)),
        }))
        .filter((row) => row.perms.length > 0)
        .sort((a, b) => b.perms.length - a.perms.length),
    [roles, users],
  )

  const temporary = useMemo(() => users.filter((u) => u.tempUntil), [users])
  const pending = useMemo(() => reviews.filter((r) => r.decision === 'pending'), [reviews])
  const highConflicts = useMemo(() => conflicts.filter((c) => c.severity === 'high'), [conflicts])
  const expiringSoon = useMemo(() => {
    const soon = new Date()
    soon.setDate(soon.getDate() + 45)
    return temporary.filter((u) => u.tempUntil && new Date(u.tempUntil) <= soon)
  }, [temporary])

  const auditRows = useMemo(() => {
    const q = auditQuery.trim().toLowerCase()
    return audit.filter((e) => {
      if (outcomeFilter !== 'all' && e.outcome !== outcomeFilter) return false
      if (!q) return true
      return [e.action, e.actorEn, e.target, e.detail, e.resourceId]
        .some((v) => String(v || '').toLowerCase().includes(q))
    })
  }, [audit, auditQuery, outcomeFilter])

  const deniedExports = useMemo(() => audit.filter((e) => e.outcome === 'denied'), [audit])

  const openDecision = (review) => {
    setDecisionFor(review)
    setDecision('reviewed')
    setNote('')
    setNotice(null)
  }

  const recordDecision = async () => {
    if (!decisionFor) return
    setBusy(true)
    try {
      await db.updateShared('access_reviews', decisionFor.id, {
        decision,
        notes: note,
        reviewerId: me?.id || '',
        decidedAt: new Date().toISOString(),
      })
      await logEvent({
        action: 'access.review_recorded',
        resourceType: 'access_review',
        resourceId: decisionFor.id,
        target: (users.find((u) => u.id === decisionFor.userId) || {}).nameEn || decisionFor.userId,
        detail: `Decision: ${decision}${note ? ` — ${note}` : ''}`,
      })
      setDecisionFor(null)
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !users.length) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.governance')} subtitle={t('page.governance.sub')} />
        <Card className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loading')}</Card>
      </div>
    )
  }

  if (!can('governance.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.governance')} subtitle={t('page.governance.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const userName = (id) => {
    const u = users.find((x) => x.id === id)
    return u ? pick(u, 'name') : id
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.governance')} subtitle={t('page.governance.sub')} />

      <Grid cols={4} className="mb-4">
        <Kpi label={t('gvc.kpiPending')} value={fmt.num(pending.length)} tone={pending.length ? 'warn' : 'pos'} hint={t('gvc.kpiPendingHint')} icon={ClipboardCheck} />
        <Kpi label={t('gvc.kpiSod')} value={fmt.num(highConflicts.length)} tone={highConflicts.length ? 'neg' : 'pos'} hint={t('gvc.kpiSodHint')} icon={ShieldAlert} />
        <Kpi label={t('gvc.kpiBroad')} value={fmt.num(broadRoles.length)} tone="warn" hint={t('gvc.kpiBroadHint')} icon={KeyRound} />
        <Kpi label={t('gvc.kpiTemp')} value={fmt.num(temporary.length)} tone={expiringSoon.length ? 'warn' : 'info'} hint={t('gvc.kpiTempHint', { n: fmt.num(expiringSoon.length) })} icon={Clock3} />
      </Grid>

      <Card className="overflow-hidden">
        <div className="px-4 pt-3 pb-0">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'reviews', label: t('gvc.tabReviews'), count: pending.length },
              { id: 'sod', label: t('gvc.tabSod'), count: conflicts.length },
              { id: 'temp', label: t('gvc.tabTemp'), count: temporary.length },
              { id: 'audit', label: t('gvc.tabAudit'), count: audit.length },
            ]}
          />
        </div>

        <div className="p-4">
          {tab === 'reviews' ? (
            <div className="space-y-3">
              <Notice tone="info">{t('gvc.reviewNote')}</Notice>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('gvc.colUser')}</th>
                      <th>{t('gvc.colRoles')}</th>
                      <th>{t('gvc.colPeriod')}</th>
                      <th>{t('gvc.colDecision')}</th>
                      <th>{t('gvc.colNotes')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {reviews.map((r) => {
                      const u = users.find((x) => x.id === r.userId)
                      return (
                        <tr key={r.id}>
                          <td>
                            <span className="text-[12px] font-medium text-[var(--ink)]">{userName(r.userId)}</span>
                            {u ? <span className="block text-[10px] text-[var(--muted)]">{u.jobTitleEn || '—'}</span> : null}
                          </td>
                          <td>
                            <span className="text-[11px] text-[var(--muted)]">
                              {u ? (u.roleIds || []).map((rid) => {
                                const role = roles.find((x) => x.id === rid)
                                return role ? pick(role, 'name') : rid
                              }).join(' · ') || '—' : '—'}
                            </span>
                          </td>
                          <td className="num text-[11px]">{r.period}</td>
                          <td>
                            <Badge
                              tone={
                                r.decision === 'approved' ? 'pos'
                                  : r.decision === 'revoked' ? 'neg'
                                  : r.decision === 'needs_change' ? 'warn'
                                  : r.decision === 'reviewed' ? 'info'
                                  : 'neutral'
                              }
                            >
                              {t(`gvc.decision.${r.decision}`)}
                            </Badge>
                          </td>
                          <td className="max-w-[220px]">
                            <span className="text-[11px] text-[var(--muted)] line-clamp-2">{r.notes || '—'}</span>
                          </td>
                          <td className="text-end">
                            {can('governance.review') ? (
                              <button type="button" className="btn !h-7 !text-[11px]" onClick={() => openDecision(r)}>
                                {r.decision === 'pending' ? t('gvc.record') : t('gvc.update')}
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      )
                    })}
                    {reviews.length === 0 ? (
                      <tr><td colSpan={6} className="text-center text-[11.5px] text-[var(--muted)] py-6">{t('gvc.noReviews')}</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              <div>
                <p className="kicker mb-2">{t('gvc.broadAccess')}</p>
                <div className="space-y-1.5">
                  {broadRoles.map(({ role, perms, holders }) => (
                    <div key={role.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11.5px] font-medium text-[var(--ink)]">{pick(role, 'name')}</span>
                        <span className="text-[10.5px] text-[var(--muted)] num">
                          {perms.length} {t('gvc.broadPerms')} · {holders.length} {t('rol.users')}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {perms.map((p) => (
                          <span key={p} className="badge badge-warn">{p}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                  {broadRoles.length === 0 ? <p className="text-[11.5px] text-[var(--muted)]">{t('gvc.noBroad')}</p> : null}
                </div>
              </div>
            </div>
          ) : null}

          {tab === 'sod' ? (
            <div className="space-y-3">
              <Notice tone="warn">{t('gvc.sodNote')}</Notice>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('gvc.colUser')}</th>
                      <th>{t('gvc.colConflict')}</th>
                      <th>{t('gvc.colPair')}</th>
                      <th>{t('gvc.colSeverity')}</th>
                      <th>{t('gvc.colRoles')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conflicts.map((c) => (
                      <tr key={`${c.userId}-${c.id}`}>
                        <td className="text-[12px] font-medium text-[var(--ink)]">{userName(c.userId)}</td>
                        <td className="max-w-[260px]"><span className="text-[11.5px]">{lang === 'ar' ? c.nameAr : c.nameEn}</span></td>
                        <td className="text-[10.5px] text-[var(--muted)] num">{c.a} + {c.b}</td>
                        <td>
                          <Badge tone={c.severity === 'high' ? 'neg' : c.severity === 'medium' ? 'warn' : 'neutral'}>
                            {t(`gvc.sev.${c.severity}`)}
                          </Badge>
                        </td>
                        <td className="text-[11px] text-[var(--muted)]">
                          {c.viaRoles.map((rid) => {
                            const role = roles.find((x) => x.id === rid)
                            return role ? pick(role, 'name') : rid
                          }).join(' · ') || '—'}
                        </td>
                      </tr>
                    ))}
                    {conflicts.length === 0 ? (
                      <tr><td colSpan={5} className="text-center text-[11.5px] text-[var(--muted)] py-6">{t('gvc.noSod')}</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              <div>
                <p className="kicker mb-1.5">{t('gvc.rules')}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                  {SOD_RULES.map((r) => (
                    <div key={r.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                      <p className="text-[11px] text-[var(--ink)]">{lang === 'ar' ? r.nameAr : r.nameEn}</p>
                      <p className="text-[10px] text-[var(--muted)] num mt-0.5">{r.a} + {r.b}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {tab === 'temp' ? (
            <div className="space-y-3">
              <Notice tone="info">{t('gvc.tempNote')}</Notice>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('gvc.colUser')}</th>
                      <th>{t('gvc.colRoles')}</th>
                      <th>{t('gvc.colExpiry')}</th>
                      <th>{t('gvc.colReason')}</th>
                      <th>{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {temporary.map((u) => {
                      const expired = u.tempUntil && new Date(u.tempUntil) < new Date()
                      return (
                        <tr key={u.id}>
                          <td className="text-[12px] font-medium text-[var(--ink)]">{pick(u, 'name')}</td>
                          <td className="text-[11px] text-[var(--muted)]">
                            {(u.roleIds || []).map((rid) => {
                              const role = roles.find((x) => x.id === rid)
                              return role ? pick(role, 'name') : rid
                            }).join(' · ') || '—'}
                          </td>
                          <td className="num text-[11px]">{u.tempUntil}</td>
                          <td className="max-w-[240px]"><span className="text-[11px] text-[var(--muted)]">{u.tempReason || '—'}</span></td>
                          <td>
                            <Badge tone={expired ? 'neg' : 'warn'}>{expired ? t('gvc.expired') : t('gvc.activeTemp')}</Badge>
                          </td>
                        </tr>
                      )
                    })}
                    {temporary.length === 0 ? (
                      <tr><td colSpan={5} className="text-center text-[11.5px] text-[var(--muted)] py-6">{t('gvc.noTemp')}</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === 'audit' ? (
            <div className="space-y-3">
              {!can('governance.audit') ? <Notice tone="warn">{t('gvc.auditLocked')}</Notice> : null}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[170px]">
                  <input
                    value={auditQuery}
                    onChange={(e) => setAuditQuery(e.target.value)}
                    placeholder={t('gvc.auditSearch')}
                    className="input w-full !h-8 !text-[11.5px]"
                    aria-label={t('gvc.auditSearch')}
                  />
                </div>
                <div className="seg">
                  {[
                    { id: 'all', label: t('common.all') },
                    { id: 'success', label: t('gvc.outcome.success') },
                    { id: 'denied', label: t('gvc.outcome.denied') },
                  ].map((o) => (
                    <button key={o.id} type="button" data-active={outcomeFilter === o.id} onClick={() => setOutcomeFilter(o.id)}>
                      {o.label}
                    </button>
                  ))}
                </div>
                <span className="text-[10.5px] text-[var(--muted)] num">
                  {deniedExports.length} {t('gvc.deniedCount')}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('gvc.colWhen')}</th>
                      <th>{t('gvc.colActor')}</th>
                      <th>{t('gvc.colAction')}</th>
                      <th>{t('gvc.colTarget')}</th>
                      <th>{t('gvc.colOutcome')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditRows.map((e) => (
                      <tr key={e.id}>
                        <td className="num text-[10.5px] text-[var(--muted)] whitespace-nowrap">{fmt.dateLabel(e.ts)}</td>
                        <td className="text-[11.5px]">{lang === 'ar' ? e.actorAr || e.actorEn : e.actorEn}</td>
                        <td>
                          <span className="text-[11px] num text-[var(--ink)]">{auditLabel(e.action, lang)}</span>
                          {e.detail ? <span className="block text-[10px] text-[var(--muted)] max-w-[280px] truncate">{e.detail}</span> : null}
                        </td>
                        <td className="text-[11px] text-[var(--muted)] max-w-[160px] truncate">{e.target || e.resourceId || '—'}</td>
                        <td>
                          <Badge tone={e.outcome === 'denied' ? 'neg' : 'pos'}>{t(`gvc.outcome.${e.outcome || 'success'}`)}</Badge>
                        </td>
                      </tr>
                    ))}
                    {auditRows.length === 0 ? (
                      <tr><td colSpan={5} className="text-center text-[11.5px] text-[var(--muted)] py-6">{t('common.noData')}</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        <Notice tone="info">{t('gvc.enforcementNote')}</Notice>
        <Notice tone="warn">{t('gvc.demoNote')}</Notice>
      </div>

      <Modal
        open={!!decisionFor}
        onClose={() => setDecisionFor(null)}
        title={t('gvc.recordTitle')}
        subtitle={decisionFor ? userName(decisionFor.userId) : ''}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setDecisionFor(null)}>{t('gov.cancel')}</button>
            <button type="button" className="btn btn-primary" onClick={recordDecision} disabled={busy}>
              {busy ? t('gov.saving') : t('gov.save')}
            </button>
          </>
        }
      >
        {notice ? <Notice tone="warn" className="mb-3">{notice}</Notice> : null}
        <Field label={t('gvc.colDecision')}>
          <Select
            value={decision}
            onChange={(e) => setDecision(e.target.value)}
            options={DECISIONS.map((d) => ({ value: d, label: t(`gvc.decision.${d}`) }))}
          />
        </Field>
        <Field label={t('gvc.colNotes')} className="mt-3" hint={t('gvc.noteHint')}>
          <textarea
            className="input w-full !h-auto py-2"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Notice tone="info" className="mt-3">{t('gvc.reviewNote')}</Notice>
      </Modal>
    </div>
  )
}
