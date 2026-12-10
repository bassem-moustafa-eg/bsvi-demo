import React, { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  BadgeCheck,
  Building2,
  ClipboardCheck,
  KeyRound,
  Mail,
  MapPin,
  ShieldAlert,
  Store,
  Users,
} from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { govCopy } from '../i18n/govExtra'
import { useLiveShared } from '../lib/useLive'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { detectSodConflicts } from '../data/governance'

const DAY = 86400000

export default function AdminHome() {
  const { t, fmt, lang } = useLocale()
  const g = (k) => govCopy[lang]?.[k] ?? govCopy.en[k] ?? k
  const { users, roles, reviews, audit, units, exceptions, can, superAdmin, loading } = useGovernance()
  const { branches } = useData()
  const invitesQ = useLiveShared('membership_invitations', { order: '-createdAt' })
  const rspQ = useLiveShared('responsibilities', { order: 'code' })
  const geoQ = useLiveShared('geo_units', { order: 'nameEn' })
  const policiesQ = useLiveShared('approval_policies')

  const invites = invitesQ.data || []
  const responsibilities = rspQ.data || []
  const geo = geoQ.data || []
  const policies = policiesQ.data || []

  const stats = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === 'active')
    const inactiveUsers = users.filter((u) => u.status !== 'active')
    const pendingInvites = invites.filter((i) => ['pending', 'sent', 'draft'].includes(i.status))
    const deadInvites = invites.filter((i) => ['expired', 'revoked', 'failed'].includes(i.status))
    const activeRoles = roles.filter((r) => r.status !== 'inactive')
    const rspActive = responsibilities.filter((r) => r.status === 'active')
    const rspUnassigned = responsibilities.filter((r) => !r.ownerId && r.status !== 'archived')

    const govs = geo.filter((x) => x.level === 'governorate')
    const govsUsed = govs.filter((x) => branches.some((b) => b.govEn === x.nameEn))
    const depts = units.filter((u) => u.type === 'department' || u.type === 'team')

    const conflicts = []
    users.forEach((u) => {
      detectSodConflicts(u, roles).forEach((c) => conflicts.push({ ...c, user: u }))
    })

    const soon = Date.now() + 30 * DAY
    const expiring = exceptions.filter(
      (e) => e.status === 'active' && e.expiresAt && new Date(e.expiresAt).getTime() < soon,
    )

    const pendingReviews = reviews.filter((r) => r.status !== 'complete' && r.status !== 'completed')

    const securityEvents = audit.filter((e) => /^(users|roles|invitation|access|geography|platform)\./.test(String(e.action || '')))

    const dormant = users.filter((u) => {
      const last = u.lastActivity || u.lastActiveAt || u.lastLoginAt
      if (!last) return false
      return Date.now() - new Date(last).getTime() > 90 * DAY
    })

    return {
      activeUsers,
      inactiveUsers,
      pendingInvites,
      deadInvites,
      activeRoles,
      rspActive,
      rspUnassigned,
      govs,
      govsUsed,
      depts,
      conflicts,
      expiring,
      pendingReviews,
      securityEvents,
      dormant,
    }
  }, [users, roles, reviews, audit, units, exceptions, invites, responsibilities, geo, branches])

  if (!can('users.view') && !can('governance.view') && !superAdmin) {
    return <NoAccess title={g('gov.home.title')} hint={g('gov.resp.readonly')} />
  }

  const recent = (audit || []).slice(0, 8)

  return (
    <div className="rise">
      <PageIntro title={g('gov.home.title')} subtitle={g('gov.home.sub')} />

      <Grid cols={4}>
        <Card to="/admin/users" icon={Users} label={g('gov.home.users')} value={stats.activeUsers.length} hint={`${g('gov.home.activeUsers')} · ${fmt.num(users.length)} ${g('gov.home.users')}`} tone="teal" fmt={fmt} />
        <Card to="/admin/invitations" icon={Mail} label={g('gov.home.invitesPending')} value={stats.pendingInvites.length} hint={`${fmt.num(stats.deadInvites.length)} ${g('gov.home.invitesExpired')}`} tone={stats.pendingInvites.length ? 'warn' : 'pos'} fmt={fmt} />
        <Card to="/admin/roles" icon={KeyRound} label={g('gov.home.roles')} value={stats.activeRoles.length} hint={`${fmt.num(roles.length)} ${g('gov.home.roles')}`} tone="info" fmt={fmt} />
        <Card to="/admin/responsibilities" icon={ClipboardCheck} label={g('gov.home.respUnassigned')} value={stats.rspUnassigned.length} hint={`${fmt.num(stats.rspActive.length)} ${g('gov.home.respActive')}`} tone={stats.rspUnassigned.length ? 'warn' : 'pos'} fmt={fmt} />
      </Grid>

      <Grid cols={4} className="mt-3">
        <Card to="/admin/branches" icon={Store} label={g('gov.home.branches')} value={branches.length} hint={`${fmt.num(stats.govsUsed.length)} / ${fmt.num(stats.govs.length)} ${g('gov.home.governorates')}`} tone="neutral" fmt={fmt} />
        <Card to="/admin/geography" icon={MapPin} label={g('gov.home.governorates')} value={stats.govs.length} hint={`${fmt.num(stats.govsUsed.length)} ${g('gov.geo.withBranches')}`} tone="info" fmt={fmt} />
        <Card to="/admin/organization" icon={Building2} label={g('gov.home.departments')} value={stats.depts.length} hint={`${fmt.num(units.length)} ${g('nav.organization')}`} tone="teal" fmt={fmt} />
        <Card to="/admin/exceptions" icon={ShieldAlert} label={g('gov.home.anomalies')} value={stats.conflicts.length} hint={`${fmt.num(stats.expiring.length)} ${g('gov.home.expiring')}`} tone={stats.conflicts.length ? 'neg' : 'pos'} fmt={fmt} />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
        <Panel title={g('gov.home.reviews')}>
          {loading ? (
            <Empty title={t('common.loading')} />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[var(--muted)]">{g('gov.home.reviews')}</span>
                <Badge tone={stats.pendingReviews.length ? 'warn' : 'pos'}>{fmt.num(stats.pendingReviews.length)}</Badge>
              </div>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[var(--muted)]">{g('gov.home.dormant')}</span>
                <span className="num">{fmt.num(stats.dormant.length)}</span>
              </div>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[var(--muted)]">{g('gov.home.security')}</span>
                <span className="num">{fmt.num(stats.securityEvents.length)}</span>
              </div>
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-[var(--muted)]">{g('gov.home.wfConfigured')}</span>
                <Badge tone={policies.length ? 'pos' : 'warn'}>
                  {policies.length ? fmt.num(policies.length) : g('gov.home.wfMissing')}
                </Badge>
              </div>
              <Link to="/admin/governance" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--navy)] hover:underline pt-1">
                {g('gov.home.open')} · {t('nav.governance')}
              </Link>
            </div>
          )}
        </Panel>

        <Panel title={g('gov.home.recent')}>
          {recent.length === 0 ? (
            <Empty title={g('gov.home.none')} />
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {recent.map((e) => (
                <li key={e.id || `${e.ts}-${e.action}`} className="py-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                  <BadgeCheck size={11} className={e.outcome === 'success' ? 'text-[#0a7a54]' : 'text-[#b42318]'} />
                  <span className="font-medium text-[var(--ink)]">{e.action}</span>
                  <span className="text-[var(--muted)] truncate max-w-[22ch]">{lang === 'ar' ? e.actorAr : e.actorEn}</span>
                  <span className="ms-auto num text-[10px] text-[var(--muted)]">
                    {e.ts ? new Date(e.ts).toISOString().slice(0, 16).replace('T', ' ') : '—'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-3">
        <Notice tone="info">
          {lang === 'ar'
            ? 'هذه الأعداد محسوبة من السجلات الموجودة فعلًا، ولا تُعرض أي بطاقة لا يمكن حسابها.'
            : 'Every number here is computed from records that actually exist. Nothing that could not be calculated is shown.'}
        </Notice>
      </div>
    </div>
  )
}

function Card({ to, icon: Icon, label, value, hint, tone, fmt }) {
  return (
    <Link to={to} className="card p-3.5 block hover:border-[var(--navy)] transition-colors">
      <div className="flex items-start justify-between gap-2">
        <Kpi label={label} value={fmt.num(value)} tone={tone} hint={hint} />
        <Icon size={14} className="text-[var(--muted)] shrink-0 mt-0.5" />
      </div>
    </Link>
  )
}
