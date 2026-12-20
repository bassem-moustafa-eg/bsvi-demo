import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Check, CreditCard, Layers, Save, Users2 } from 'lucide-react'
import { Badge, Card, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice, StatusPill } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { db } from '../lib/db'
import {
  PLANS,
  PRODUCT_MODULES,
  activeModules,
  entitlements,
  planById,
  readConfig,
} from '../data/platform'
import { scopeLabel } from '../data/governance'
import { useData } from '../data/DataProvider'

export default function Tenant() {
  const { t, fmt, pick, lang } = useLocale()
  const { settings, users, roles, can, me, logEvent, refetch } = useGovernance()
  const { branches } = useData()
  const cfg = useMemo(() => readConfig(settings), [settings])
  const [planId, setPlanId] = useState(cfg.planId)
  const [seatLimit, setSeatLimit] = useState(cfg.seatLimit)
  const [modules, setModules] = useState(() => activeModules(settings))
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')

  const canEdit = can('configuration.edit')
  const activeUsers = users.filter((u) => u.status === 'active')
  const ent = entitlements({ ...settings, planId, modules }, activeUsers.length)

  const dirty =
    planId !== cfg.planId ||
    +seatLimit !== +cfg.seatLimit ||
    JSON.stringify([...modules].sort()) !== JSON.stringify([...activeModules(settings)].sort())

  const toggleModule = (id) => {
    setModules((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]))
    setSaved(false)
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await db.updateShared('governance_settings', settings.id || 'main', {
        planId,
        seatLimit: +seatLimit,
        modules,
      })
      await logEvent({
        action: 'tenant.entitlements_updated',
        resourceType: 'configuration',
        resourceId: settings.id || 'main',
        target: planById(planId).nameEn,
        detail: `plan → ${planId}; seats ${seatLimit}; modules ${modules.join(', ')}`,
      })
      refetch?.()
      setSaved(true)
    } catch (err) {
      setError(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  if (!can('configuration.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.tenant')} subtitle={t('ten.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const q = query.trim().toLowerCase()
  const roster = users.filter((u) => {
    if (!q) return true
    return [u.nameEn, u.nameAr, u.email, u.jobTitleEn, u.jobTitleAr].some((v) =>
      String(v || '').toLowerCase().includes(q),
    )
  })

  const roleNames = (u) =>
    (u.roleIds || [])
      .map((id) => {
        const r = roles.find((x) => x.id === id)
        return r ? pick(r, 'name') : id
      })
      .filter(Boolean)
      .join(' · ')

  return (
    <div className="rise">
      <PageIntro title={t('nav.tenant')} subtitle={t('ten.sub')}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={!canEdit || busy || !dirty}>
          <Save size={13} />
          {busy ? t('common.saving') : t('common.save')}
        </button>
      </PageIntro>

      <Notice tone="warn" className="mb-3">
        <strong className="font-semibold">{t('ten.billingTitle')}</strong> {t('ten.billingBody')}
      </Notice>
      {saved && !dirty ? (
        <div className="mb-3 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[rgba(14,159,110,0.22)] bg-[var(--pos-soft)] px-3 py-2 text-[11.5px] text-[#0a7a54]">
          <Check size={13} /> {t('ten.saved')}
        </div>
      ) : null}
      {error ? <Notice tone="warn" className="mb-3">{error}</Notice> : null}

      <Grid cols={4} className="mb-3">
        <Kpi label={t('ten.plan')} value={pick(ent.plan, 'name')} hint={t('ten.planHint')} tone="teal" icon={CreditCard} />
        <Kpi
          label={t('ten.seats')}
          value={`\u2066${fmt.num(ent.seats.used)} / ${fmt.num(ent.seats.limit)}\u2069`}
          tone={ent.seats.exceeded ? 'neg' : 'pos'}
          hint={ent.seats.exceeded ? t('ten.seatsExceeded') : t('ten.seatsOk')}
          icon={Users2}
        />
        <Kpi
          label={t('ten.activeModules')}
          value={fmt.num(modules.length)}
          hint={t('ten.ofModules', { n: PRODUCT_MODULES.length })}
          icon={Layers}
        />
        <Kpi
          label={t('ten.gaps')}
          value={fmt.num(ent.notEntitled.length)}
          tone={ent.notEntitled.length ? 'warn' : 'pos'}
          hint={t('ten.gapsHint')}
        />
      </Grid>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-3 items-start">
        <div className="space-y-3">
          <Panel title={t('ten.plans')} hint={t('ten.plansHint')}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {PLANS.map((p) => {
                const active = p.id === planId
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (!canEdit) return
                      setPlanId(p.id)
                      setSeatLimit(Math.max(cfg.seatLimit, activeUsers.length))
                      setSaved(false)
                    }}
                    disabled={!canEdit}
                    className={`text-start rounded-[var(--radius-sm)] border p-3 transition-colors ${
                      active
                        ? 'border-[var(--teal)] bg-[var(--teal-soft)]'
                        : 'border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[var(--navy)]">{pick(p, 'name')}</span>
                      {active ? <span className="badge badge-teal">{t('ten.current')}</span> : null}
                    </div>
                    <div className="mt-1 text-[10.5px] text-[var(--muted)]">
                      {t('ten.seatLine', { n: fmt.num(p.seats) })}
                    </div>
                    <ul className="mt-2 space-y-1">
                      {(lang === 'ar' ? p.featuresAr : p.featuresEn).map((f) => (
                        <li key={f} className="flex gap-1.5 text-[10.5px] text-[var(--ink-soft)] leading-snug">
                          <Check size={10} className="mt-1 shrink-0 text-[var(--teal)]" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1">
                  {t('ten.seatLimit')}
                </span>
                <input
                  type="number"
                  min="1"
                  className="input num w-28"
                  value={seatLimit}
                  onChange={(e) => {
                    setSeatLimit(+e.target.value)
                    setSaved(false)
                  }}
                  disabled={!canEdit}
                />
              </label>
              <p className="text-[10.5px] text-[var(--muted)] max-w-md leading-relaxed pb-1">{t('ten.seatLimitHint')}</p>
            </div>
          </Panel>

          <Panel title={t('ten.modules')} hint={t('ten.modulesHint')}>
            <div className="space-y-1">
              {PRODUCT_MODULES.map((m) => {
                const on = modules.includes(m.id)
                const included = ent.plan.modules.includes(m.id)
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-[#eef2f6] last:border-0"
                  >
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[var(--ink)]">{pick(m, 'name')}</div>
                      <div className="text-[10.5px] text-[var(--muted)] mt-0.5">
                        {included ? t('ten.inPlan') : t('ten.notInPlan')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!included && on ? (
                        <span className="badge badge-warn" title={t('ten.notInPlanHint')}>
                          {t('ten.overEntitled')}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={pick(m, 'name')}
                        disabled={!canEdit}
                        onClick={() => toggleModule(m.id)}
                        className={`relative w-9 h-5 rounded-full transition-colors ${
                          !canEdit ? 'opacity-50 cursor-not-allowed' : ''
                        } ${on ? 'bg-[var(--teal)]' : 'bg-[var(--line-strong)]'}`}
                      >
                        <span
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${
                            on ? 'start-[18px]' : 'start-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-2.5 leading-relaxed">{t('ten.modulesNote')}</p>
          </Panel>

          <Panel
            title={t('ten.memberships')}
            hint={t('ten.membershipsHint')}
            action={
              <div className="flex items-center gap-2">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('ten.search')}
                  className="input !h-8 !text-[11.5px] w-40"
                  aria-label={t('ten.search')}
                />
                <Link to="/admin/users" className="btn !h-8 !text-[11.5px]">
                  {t('ten.manageUsers')}
                </Link>
              </div>
            }
            bodyClass="!p-0"
          >
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{t('usr.colUser')}</th>
                    <th className="hidden sm:table-cell">{t('ten.colOrgScope')}</th>
                    <th className="hidden md:table-cell">{t('usr.role')}</th>
                    <th>{t('common.status')}</th>
                    <th className="hidden lg:table-cell">{t('ten.colLastActive')}</th>
                  </tr>
                </thead>
                <tbody>
                  {roster.slice(0, 40).map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="font-medium text-[var(--navy)]">{pick(u, 'name')}</div>
                        <div className="text-[10.5px] text-[var(--muted)] truncate max-w-[190px]">{u.email}</div>
                      </td>
                      <td className="hidden sm:table-cell text-[11.5px]">{scopeLabel(u, branches, [], t)}</td>
                      <td className="hidden md:table-cell text-[11px] text-[var(--muted)] max-w-[220px] truncate">
                        {roleNames(u) || t('usr.noRoles')}
                      </td>
                      <td>
                        <StatusPill status={u.status} label={t(`usr.status.${u.status}`)} />
                        {u.status === 'invited' ? (
                          <div className="text-[9.5px] text-[var(--muted)] mt-1">{t('ten.inviteRecorded')}</div>
                        ) : null}
                      </td>
                      <td className="hidden lg:table-cell text-[11px] text-[var(--muted)] num">
                        {u.lastActive ? fmt.dateLabel(u.lastActive) : '—'}
                      </td>
                    </tr>
                  ))}
                  {!roster.length ? (
                    <tr>
                      <td colSpan={5} className="text-center text-[11.5px] text-[var(--muted)] py-6">
                        {t('common.searchEmpty')}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="kicker mb-2">{t('ten.entitlements')}</div>
            <div className="space-y-2">
              {ent.modules.map((m) => {
                const mod = PRODUCT_MODULES.find((x) => x.id === m.id)
                return (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="text-[var(--ink-soft)] truncate">{mod ? pick(mod, 'name') : m.id}</span>
                    <Badge tone={m.included ? 'pos' : 'warn'}>{m.included ? t('ten.entitled') : t('ten.overEntitled')}</Badge>
                  </div>
                )
              })}
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-2.5 leading-relaxed">{t('ten.entitlementsNote')}</p>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('ten.collaborators')}</div>
            <p className="text-[11px] text-[var(--muted)] leading-relaxed">{t('ten.collaboratorsBody')}</p>
            <div className="mt-2 flex items-start gap-2 rounded-[var(--radius-sm)] bg-[var(--warn-soft)] px-2.5 py-2">
              <AlertTriangle size={12} className="text-[var(--warn)] mt-0.5 shrink-0" />
              <p className="text-[10.5px] text-[var(--warn)] leading-relaxed">{t('ten.inviteNote')}</p>
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('ten.tenancyModel')}</div>
            <ul className="space-y-2">
              {['ten.tenancy1', 'ten.tenancy2', 'ten.tenancy3'].map((k) => (
                <li key={k} className="flex gap-2 text-[11px] text-[var(--muted)] leading-relaxed">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--teal)] shrink-0" />
                  {t(k)}
                </li>
              ))}
            </ul>
            <div className="mt-2.5 pt-2.5 border-t border-[var(--line)]">
              <Link to="/admin/governance" className="text-[11.5px] font-medium text-[var(--navy)] hover:underline">
                {t('ten.toGovernance')}
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
