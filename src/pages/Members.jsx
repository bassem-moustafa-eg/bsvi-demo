import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Search, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro } from '../components/Ui'
import { Drawer, Field, NoAccess, Notice, Select, Tabs, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useMembership } from '../data/MembershipProvider'
import { useData } from '../data/DataProvider'
import { MODULES, effectivePermissions, permissionSource, scopeLabel } from '../data/governance'
import { MEMBER_CATEGORIES, categoryById, inactiveDays, memberTone } from '../data/membership'

const STATUSES = ['active', 'invited', 'suspended', 'deactivated']

export default function Members() {
  const { t, fmt, pick } = useLocale()
  const { can, me, users, roles, units, reviews, audit } = useGovernance()
  const { members, guests, invitations, policy } = useMembership()
  const { branches } = useData()
  const { setMemberStatus } = useMembership()

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('all')
  const [openId, setOpenId] = useState(null)
  const [tab, setTab] = useState('profile')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return members.filter((m) => {
      if (status !== 'all' && m.status !== status) return false
      if (category !== 'all' && m.category !== category) return false
      if (!q) return true
      return (
        String(pick(m, 'name') || '').toLowerCase().includes(q) ||
        String(m.email || '').toLowerCase().includes(q) ||
        String(pick(m, 'jobTitle') || '').toLowerCase().includes(q)
      )
    })
  }, [members, query, status, category, pick])

  const open = members.find((m) => m.id === openId) || null

  const pending = invitations.filter((i) => i.status === 'ready' || i.status === 'sent' || i.status === 'awaiting-approval')

  const act = async (member, next, reason) => {
    setBusy(true)
    setNotice('')
    try {
      await setMemberStatus(member, next, reason)
      setNotice(t('mem.saved'))
    } catch (err) {
      setNotice(err?.message || t('mem.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (!can('users.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.members')} subtitle={t('mem.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const openMember = (id) => {
    setOpenId(id)
    setTab('profile')
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.members')} subtitle={t('mem.sub')}>
        <Link to="/admin/invitations" className="btn btn-teal">
          <UserPlus size={13} />
          {t('mem.invite')}
        </Link>
      </PageIntro>

      {/* The member count used to sit here as a card and again as the length of
          the table below it. The table says it once. */}
      <Grid cols={3} className="mb-3">
        <Kpi label={t('mem.kpiSeats')} value={`\u2066${fmt.num(members.filter((m) => !m.external).length)} / ${fmt.num(policy.seatLimit)}\u2069`} tone={members.filter((m) => !m.external).length > policy.seatLimit ? 'warn' : 'neutral'} hint={t('mem.kpiSeatsHint')} />
        <Kpi label={t('mem.kpiGuests')} value={`\u2066${fmt.num(guests.length)} / ${fmt.num(policy.guestAllowance)}\u2069`} tone={guests.length > policy.guestAllowance ? 'warn' : 'neutral'} hint={t('mem.kpiGuestsHint')} />
        <Kpi label={t('mem.kpiPending')} value={fmt.num(pending.length)} tone={pending.length ? 'warn' : 'neutral'} hint={t('mem.kpiPendingHint')} icon={UserPlus} />
      </Grid>

      {notice ? <Notice className="mb-3">{notice}</Notice> : null}

      <Card className="overflow-hidden">
        <div className="px-3 py-2.5 border-b border-[var(--line)] flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input className="input w-full ps-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('mem.search')} aria-label={t('mem.search')} />
          </div>
          <select className="input !h-8 !text-[11.5px]" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('mem.colStatus')}>
            <option value="all">{t('mem.allStatuses')}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`usr.status.${s}`)}
              </option>
            ))}
          </select>
          <select className="input !h-8 !text-[11.5px]" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('mem.colCategory')}>
            <option value="all">{t('mem.allCategories')}</option>
            {MEMBER_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {pick(c, '') || (t(`mem.cat.${c.id}`) !== `mem.cat.${c.id}` ? t(`mem.cat.${c.id}`) : c.en)}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <Empty title={t('mem.none')} hint={t('mem.noneHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('mem.colMember')}</th>
                  <th className="hidden md:table-cell">{t('mem.colCategory')}</th>
                  <th className="hidden lg:table-cell">{t('mem.colRoles')}</th>
                  <th className="hidden lg:table-cell">{t('mem.colScope')}</th>
                  <th>{t('mem.colStatus')}</th>
                  <th className="hidden md:table-cell">{t('mem.colLastActive')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => {
                  const roleNames = (m.roleIds || [])
                    .map((id) => {
                      const r = roles.find((x) => x.id === id)
                      return r ? pick(r, 'name') : id
                    })
                    .join(' · ')
                  const days = inactiveDays(m.lastActive)
                  return (
                    <tr key={m.id} data-clickable="true" onClick={() => openMember(m.id)}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-[var(--navy)] text-white flex items-center justify-center text-[10px] font-semibold shrink-0">
                            {String(m.nameEn || '?').charAt(0)}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-medium text-[var(--navy)] truncate">{pick(m, 'name')}</span>
                            <span className="block text-[10.5px] text-[var(--muted)] truncate" dir="ltr">
                              {m.email}
                            </span>
                          </span>
                          {m.external ? <Badge tone="info">{t('mem.guest')}</Badge> : null}
                        </div>
                      </td>
                      <td className="hidden md:table-cell text-[11.5px]">
                        {t(`mem.cat.${m.category}`) !== `mem.cat.${m.category}` ? t(`mem.cat.${m.category}`) : categoryById(m.category)?.en || '—'}
                      </td>
                      <td className="hidden lg:table-cell text-[11.5px] text-[var(--muted)] max-w-[220px] truncate">{roleNames || t('usr.noRoles')}</td>
                      <td className="hidden lg:table-cell text-[11.5px] text-[var(--muted)]">{scopeLabel(m, branches, units, t)}</td>
                      <td>
                        <Badge tone={memberTone(m.status)}>{t(`usr.status.${m.status}`)}</Badge>
                      </td>
                      <td className="hidden md:table-cell text-[11px] num text-[var(--muted)]">
                        {m.lastActive ? `${fmt.dateLabel(m.lastActive)}${days != null ? ` · ${t('mem.daysAgo', { n: fmt.num(days) })}` : ''}` : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer
        open={Boolean(open)}
        onClose={() => setOpenId(null)}
        title={open ? pick(open, 'name') : ''}
        subtitle={open ? `${open.email} · ${t(`mem.cat.${open.category}`) !== `mem.cat.${open.category}` ? t(`mem.cat.${open.category}`) : open.category}` : ''}
        wide
      >
        {open ? (
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'profile', label: t('mem.tabProfile') },
                { id: 'roles', label: t('mem.tabRoles'), count: (open.roleIds || []).length },
                { id: 'scope', label: t('mem.tabScope') },
                { id: 'perms', label: t('mem.tabPerms') },
                { id: 'activity', label: t('mem.tabActivity') },
                { id: 'review', label: t('mem.tabReview') },
              ]}
              className="mb-3"
            />

            {tab === 'profile' ? (
              <dl className="text-[11.5px] divide-y divide-[#eef2f6]">
                {[
                  [t('mem.email'), open.email || '—'],
                  [t('mem.jobTitle'), pick(open, 'jobTitle') || '—'],
                  [t('mem.manager'), (members.find((x) => x.id === open.managerId) && pick(members.find((x) => x.id === open.managerId), 'name')) || '—'],
                  [t('mem.colStatus'), t(`usr.status.${open.status}`)],
                  [t('mem.category'), t(`mem.cat.${open.category}`) !== `mem.cat.${open.category}` ? t(`mem.cat.${open.category}`) : open.category],
                  [t('mem.preferredLang'), open.lang === 'ar' ? 'العربية' : 'English'],
                  [t('mem.invitedAt'), open.invitedAt ? fmt.dateLabel(open.invitedAt) : '—'],
                  [t('mem.lastActive'), open.lastActive ? fmt.dateLabel(open.lastActive) : '—'],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 py-1.5">
                    <dt className="text-[var(--muted)] shrink-0">{k}</dt>
                    <dd className="text-[var(--navy)] font-medium text-end break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {tab === 'roles' ? (
              <div className="space-y-2">
                {(open.roleIds || []).length === 0 ? (
                  <p className="text-[11.5px] text-[var(--muted)]">{t('usr.noRoles')}</p>
                ) : (
                  (open.roleIds || []).map((rid) => {
                    const r = roles.find((x) => x.id === rid)
                    return (
                      <div key={rid} className="rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-[var(--navy)]">{r ? pick(r, 'name') : rid}</span>
                          <Badge tone="neutral">{r?.scopeType || 'tenant'}</Badge>
                        </div>
                        <p className="text-[10.5px] text-[var(--muted)] mt-0.5 leading-relaxed">{r ? pick(r, 'desc') : ''}</p>
                      </div>
                    )
                  })
                )}
              </div>
            ) : null}

            {tab === 'scope' ? (
              <div className="space-y-3">
                <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5">
                  <div className="kicker mb-1">{t('mem.effectiveScope')}</div>
                  <p className="text-[12.5px] font-medium text-[var(--navy)]">{scopeLabel(open, branches, units, t)}</p>
                  <p className="text-[10.5px] text-[var(--muted)] mt-1 leading-relaxed">{t('mem.scopeNote')}</p>
                </div>
                <Notice>{t('mem.scopeDown')}</Notice>
              </div>
            ) : null}

            {tab === 'perms' ? (
              <div className="space-y-3">
                <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('mem.permsNote')}</p>
                {MODULES.map((mod) => {
                  const held = [...effectivePermissions(open.roleIds, roles)].filter((p) => p.startsWith(mod.id + '.'))
                  if (!held.length) return null
                  return (
                    <div key={mod.id}>
                      <div className="kicker mb-1">{t(`perm.module.${mod.id}`)}</div>
                      <div className="flex flex-wrap gap-1">
                        {held.map((p) => {
                          const via = permissionSource(p, open.roleIds, roles)
                          return (
                            <span key={p} className="badge badge-neutral" title={via.map((r) => r.nameEn).join(', ')}>
                              {p.split('.')[1]}
                              <span className="opacity-50">·</span>
                              {via.length}
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : null}

            {tab === 'activity' ? (
              <div className="space-y-1.5">
                {audit
                  .filter((e) => e.actorId === open.id || e.target === open.email || e.resourceId === open.id)
                  .slice(0, 10)
                  .map((e) => (
                    <div key={e.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[var(--navy)]" dir="ltr">
                          {e.action}
                        </span>
                        <span className="text-[10px] text-[var(--muted)] num">{fmt.dateLabel(e.ts)}</span>
                      </div>
                      <p className="text-[10.5px] text-[var(--muted)] mt-0.5 truncate">{e.detail || e.target || '—'}</p>
                    </div>
                  ))}
                {audit.filter((e) => e.actorId === open.id || e.target === open.email || e.resourceId === open.id).length === 0 ? (
                  <Empty title={t('mem.noActivity')} hint={t('mem.noActivityHint')} />
                ) : null}
              </div>
            ) : null}

            {tab === 'review' ? (
              <div className="space-y-2">
                {reviews.filter((r) => r.userId === open.id).length === 0 ? (
                  <Empty title={t('mem.noReview')} hint={t('mem.noReviewHint')} />
                ) : (
                  reviews
                    .filter((r) => r.userId === open.id)
                    .map((r) => (
                      <div key={r.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-medium text-[var(--navy)]">{r.period}</span>
                          <Badge tone={r.decision === 'approved' ? 'pos' : r.decision === 'revoked' ? 'neg' : 'warn'}>{r.decision}</Badge>
                        </div>
                        {r.notes ? <p className="text-[10.5px] text-[var(--muted)] mt-1 leading-relaxed">{r.notes}</p> : null}
                        <p className="text-[10px] text-[var(--muted)] mt-1 num">{r.decidedAt ? fmt.dateLabel(r.decidedAt) : '—'}</p>
                      </div>
                    ))
                )}
                <Link to="/admin/governance" className="btn !h-8 !text-[11.5px] w-full">
                  <ShieldCheck size={12} />
                  {t('mem.toGovernance')}
                </Link>
              </div>
            ) : null}

            {can('users.suspend') ? (
              <div className="mt-4 pt-3 border-t border-[var(--line)] flex flex-wrap gap-2">
                {open.status === 'active' ? (
                  <button type="button" className="btn !text-[11.5px]" disabled={busy} onClick={() => act(open, 'suspended', t('mem.suspendReason'))}>
                    <UserMinus size={12} />
                    {t('mem.suspend')}
                  </button>
                ) : null}
                {open.status !== 'active' ? (
                  <button type="button" className="btn !text-[11.5px]" disabled={busy} onClick={() => act(open, 'active', t('mem.reactivateReason'))}>
                    {t('mem.reactivate')}
                  </button>
                ) : null}
                <button type="button" className="btn !text-[11.5px] !text-[var(--neg)]" disabled={busy} onClick={() => act(open, 'revoked', t('mem.revokeReason'))}>
                  {t('mem.revoke')}
                </button>
              </div>
            ) : (
              <p className="text-[10.5px] text-[var(--muted)] mt-3">{t('mem.noSuspendRight')}</p>
            )}
          </>
        ) : null}
      </Drawer>
    </div>
  )
}
