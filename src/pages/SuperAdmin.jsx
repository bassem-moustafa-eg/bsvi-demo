import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Crown, KeyRound, Lock, ShieldCheck, ShieldQuestion, UserRound } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice, Tabs } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { govCopy } from '../i18n/govExtra'
import { auth } from '../lib/auth'
import { useGovernance } from '../data/GovernanceProvider'
import { ALL_PERMISSIONS, MODULES, SUPER_ADMIN_USERNAME } from '../data/governance'

const PRIVILEGED_ACTIONS = /^(users|roles|role|invitation|access|geography|organization|configuration|responsibility|platform)\.|superuser/i

export default function SuperAdmin() {
  const { t, fmt, lang } = useLocale()
  const g = (k) => govCopy[lang]?.[k] ?? govCopy.en[k] ?? k
  /** Only show a translated label when the dictionary actually holds it. */
  const tl = (key, fallback) => {
    const v = t(key)
    return !v || v === key ? fallback : v
  }
  const { superAdmin, isAppOwner, audit, me, roles, users } = useGovernance()
  const [tab, setTab] = useState('account')
  const [signingIn, setSigningIn] = useState(false)

  const privileged = useMemo(
    () => (audit || []).filter((e) => PRIVILEGED_ACTIONS.test(String(e.action || ''))).slice(0, 40),
    [audit],
  )

  const groups = useMemo(
    () =>
      MODULES.map((m) => ({
        id: m.id,
        actions: m.actions,
        granted: m.actions.filter((a) => ALL_PERMISSIONS.includes(`${m.id}.${a}`)),
      })),
    [],
  )

  const activeAdmins = useMemo(() => {
    const adminRoles = ['tenant-admin', 'tenant-owner', 'platform-super-admin']
    return (users || []).filter(
      (u) => u.status === 'active' && (u.roleIds || []).some((r) => adminRoles.includes(r)),
    )
  }, [users])

  const signIn = async () => {
    setSigningIn(true)
    try {
      await auth.signIn()
    } catch {
      /* the modal owns its own error reporting */
    } finally {
      setSigningIn(false)
    }
  }

  return (
    <div className="rise">
      <PageIntro title={g('gov.sa.title')} subtitle={g('gov.sa.sub')} />

      <div className="card p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="w-11 h-11 rounded-lg grid place-items-center bg-[var(--navy)] text-white shrink-0">
            <Crown size={18} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold text-[var(--navy)] num">{SUPER_ADMIN_USERNAME}</span>
              <Badge tone={superAdmin ? 'pos' : 'neutral'}>
                {superAdmin ? g('gov.sa.stateActive') : g('gov.sa.stateInactive')}
              </Badge>
              {superAdmin && (
                <Badge tone="info">
                  <ShieldCheck size={10} className="me-1" />
                  {g('gov.sa.scope')}
                </Badge>
              )}
            </div>
            <p className="text-[11.5px] text-[var(--muted)] mt-1 leading-snug">{g('gov.sa.notPassword')}</p>
            {!superAdmin && (
              <button
                type="button"
                onClick={signIn}
                disabled={signingIn}
                className="btn btn-primary text-[12px] mt-2 disabled:opacity-60"
              >
                {g('gov.sa.signInHint')}
              </button>
            )}
          </div>
        </div>
      </div>

      <Grid cols={3} className="mt-3">
        <Kpi label={g('gov.sa.username')} value={SUPER_ADMIN_USERNAME} tone="teal" hint={g('gov.sa.holder')} />
        <Kpi
          label={g('gov.sa.holder')}
          value={isAppOwner ? t('common.yes') || '✓' : '—'}
          tone={isAppOwner ? 'pos' : 'neutral'}
          hint={g('gov.sa.holderValue')}
        />
        <Kpi
          label={g('gov.home.roles')}
          value={fmt.num(activeAdmins.length)}
          tone={activeAdmins.length ? 'info' : 'warn'}
          hint={`${g('gov.home.users')}: ${fmt.num((users || []).length)}`}
        />
      </Grid>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'account', label: g('gov.sa.account') },
          { value: 'powers', label: g('gov.sa.powers') },
          { value: 'audit', label: g('gov.sa.audit') },
        ]}
      />

      <div className="mt-3">
        {tab === 'account' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Panel title={g('gov.sa.account')}>
              <dl className="space-y-2 text-[11.5px]">
                <Row k={g('gov.sa.username')} v={<span className="num font-medium">{SUPER_ADMIN_USERNAME}</span>} />
                <Row k={g('gov.sa.holder')} v={g('gov.sa.holderValue')} />
                <Row k={g('gov.sa.scope')} v={g('gov.sa.scopeValue')} />
                <Row
                  k={g('gov.sa.state')}
                  v={
                    <Badge tone={superAdmin ? 'pos' : 'neutral'}>
                      {superAdmin ? g('gov.sa.stateActive') : g('gov.sa.stateInactive')}
                    </Badge>
                  }
                />
                <Row
                  k={t('nav.users')}
                  v={
                    <Link to="/admin/users" className="text-[var(--navy)] underline">
                      {me ? me.nameEn : '—'}
                    </Link>
                  }
                />
              </dl>
            </Panel>

            <Panel title={g('gov.sa.controls')}>
              <ul className="space-y-2">
                {['control1', 'control2', 'control3', 'control4', 'control5', 'control6'].map((k) => (
                  <li key={k} className="flex items-start gap-2 text-[11.5px] text-[var(--muted)] leading-snug">
                    <Lock size={11} className="mt-0.5 shrink-0 text-[var(--navy)]" />
                    <span>{g(`gov.sa.${k}`)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        )}

        {tab === 'powers' && (
          <Panel title={g('gov.sa.powersList')} subtitle={g('gov.sa.sub')}>
            <div className="space-y-2.5">
              {groups.map((grp) => {
                const mod = MODULES.find((m) => m.id === grp.id)
                return (
                  <div key={grp.id} className="border-b border-[var(--line)] pb-2 last:border-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[var(--ink)]">{tl(`perm.module.${grp.id}`, grp.id)}</span>
                      <span className="num text-[10.5px] text-[var(--muted)]">
                        {fmt.num(grp.granted.length)} / {fmt.num((mod?.actions || []).length)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {(mod?.actions || []).map((a) => (
                        <span key={a} className="chip text-[10px] inline-flex items-center gap-1">
                          <KeyRound size={8} />
                          {tl(`perm.action.${a}`, a)}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mt-3">
              <Notice tone="warn">
                {lang === 'ar'
                  ? 'الصلاحيات المنصّية تُمنح لمالك التطبيق فقط ولا تُسند من شاشة الأدوار.'
                  : 'Platform powers attach to the verified app owner only — they are never assigned from a role screen.'}
              </Notice>
            </div>
          </Panel>
        )}

        {tab === 'audit' && (
          <Panel title={g('gov.sa.audit')}>
            {privileged.length === 0 ? (
              <Empty title={g('gov.sa.none')} />
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {privileged.map((e) => (
                  <li key={e.id || `${e.ts}-${e.action}`} className="py-1.5 flex flex-wrap items-center gap-2 text-[11.5px]">
                    <ShieldQuestion size={11} className="text-[var(--muted)]" />
                    <span className="font-medium text-[var(--ink)]">{e.action}</span>
                    <span className="text-[var(--muted)]">{lang === 'ar' ? e.actorAr : e.actorEn}</span>
                    {e.detail && <span className="text-[var(--muted)] truncate max-w-[40ch]">{e.detail}</span>}
                    <span className="ms-auto num text-[10.5px] text-[var(--muted)]">
                      {e.ts ? new Date(e.ts).toISOString().slice(0, 16).replace('T', ' ') : '—'}
                    </span>
                    <Badge tone={e.outcome === 'success' ? 'pos' : 'neg'}>{e.outcome || '—'}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>

      {!superAdmin && (
        <div className="mt-3">
          <Notice tone="warn">{g('gov.sa.signInHint')}</Notice>
        </div>
      )}
    </div>
  )
}

function Row({ k, v }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-[var(--muted)] shrink-0">{k}</dt>
      <dd className="text-end text-[var(--ink)]">{v}</dd>
    </div>
  )
}
