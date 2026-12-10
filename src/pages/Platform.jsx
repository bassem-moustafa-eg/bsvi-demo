import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Building2, Clock, Server, ShieldCheck, UserCog } from 'lucide-react'
import { Badge, Card, Empty, PageIntro, Panel } from '../components/Ui'
import { Field, Modal, Notice, NoAccess, Select, TextInput } from '../components/GovUi'
import { BsviLockup } from '../components/CompanyBrand'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { db } from '../lib/db'
import {
  PLATFORM_ROLES,
  SENSITIVE_SUPPORT_RESOURCES,
  SUPPORT_RESOURCES,
  grantState,
  grantTone,
  hoursFromNow,
} from '../data/company'
import { randomId } from '../data/membership'

export default function Platform() {
  const { t, pick, fmt } = useLocale()
  const { hasPlatformAccess, platformCan, isAppOwner, mySupportGrants, platformStaff, supportGrants, logEvent, refetch, settings, users, me } = useGovernance()

  const [form, setForm] = useState({ staffId: 'ps-support', resources: ['diagnostics'], reason: '', hours: 24 })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [confirmRevoke, setConfirmRevoke] = useState(null)

  const canGrant = platformCan('platform.support.grant')
  const canRevoke = platformCan('platform.support.revoke')

  const holders = useMemo(() => {
    const map = new Map()
    platformStaff.forEach((s) => {
      ;(s.platformRoleIds || []).forEach((rid) => {
        if (!map.has(rid)) map.set(rid, [])
        map.get(rid).push(s)
      })
    })
    return map
  }, [platformStaff])

  if (!hasPlatformAccess) {
    return (
      <div className="rise">
        <PageIntro title={t('plt.title')} subtitle={t('plt.sub')} />
        <NoAccess title={t('plt.noAccess')} hint={t('plt.noAccessBody')} />
      </div>
    )
  }

  const rows = [...supportGrants].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const sensitive = form.resources.some((r) => SENSITIVE_SUPPORT_RESOURCES.includes(r))

  const createGrant = async () => {
    setBusy(true)
    setMsg(null)
    try {
      if (!form.reason.trim()) throw new Error(t('plt.reasonRequired'))
      if (!form.resources.length) throw new Error(t('plt.resourcesRequired'))
      const staff = platformStaff.find((s) => s.id === form.staffId)
      const id = randomId('sg')
      const row = {
        id,
        staffId: form.staffId,
        tenant: t('org.name'),
        resources: form.resources,
        scopeType: 'tenant',
        scopeId: '',
        reason: form.reason.trim(),
        authorizedBy: me?.id || '',
        authorizedByName: me?.nameEn || '',
        createdAt: new Date().toISOString(),
        expiresAt: hoursFromNow(form.hours),
        hours: form.hours,
        status: 'active',
        sensitive,
      }
      await db.insertShared('support_grants', row, id, { visibleTo: 'public', writableBy: 'anyone' })
      await logEvent({
        action: 'platform.support_grant_created',
        resourceType: 'support_grant',
        resourceId: id,
        target: staff ? staff.nameEn : form.staffId,
        detail: `resources ${form.resources.join(', ')}; ${form.hours}h; customer-authorized`,
      })
      setForm({ ...form, reason: '' })
      setMsg({ ok: true, text: t('plt.grantCreated') })
      refetch?.()
    } catch (err) {
      setMsg({ ok: false, text: err?.say || err?.message || t('gov.writeBlocked') })
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (grant) => {
    setBusy(true)
    try {
      await db.updateShared('support_grants', grant.id, {
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revokedBy: me?.id || '',
      })
      await logEvent({
        action: 'platform.support_grant_revoked',
        resourceType: 'support_grant',
        resourceId: grant.id,
        target: grant.staffId,
        detail: `resources ${(grant.resources || []).join(', ')}`,
      })
      setConfirmRevoke(null)
      setMsg({ ok: true, text: t('plt.grantRevoked') })
      refetch?.()
    } catch (err) {
      setMsg({ ok: false, text: err?.say || t('gov.writeBlocked') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rise">
      <PageIntro title={t('plt.title')} subtitle={t('plt.sub')}>
        <Badge tone="teal">
          <ShieldCheck size={10} />
          {isAppOwner ? t('plt.ownerAccess') : t('plt.seatAccess')}
        </Badge>
      </PageIntro>

      <Notice className="mb-3">{t('plt.separation')}</Notice>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-3 items-start">
        <div className="space-y-3 min-w-0">
          <Panel title={t('plt.rolesTitle')} hint={t('plt.rolesHint')}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {PLATFORM_ROLES.map((role) => {
                const who = holders.get(role.id) || []
                return (
                  <Card key={role.id} className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[var(--navy)] leading-tight">{pick(role, 'name')}</div>
                        <div className="text-[9.5px] text-[var(--muted)] uppercase tracking-[0.08em] mt-0.5">{role.id}</div>
                      </div>
                      <Badge tone={role.badge === 'security' ? 'info' : role.badge === 'support' ? 'warn' : 'neutral'}>
                        {fmt.num((role.permissions || []).length)}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] mt-1.5 leading-relaxed">{pick(role, 'desc')}</p>
                    <div className="mt-2 pt-2 border-t border-[var(--line)]">
                      <div className="kicker mb-1">{t('plt.holders')}</div>
                      {who.length === 0 ? (
                        <p className="text-[10.5px] text-[var(--muted)]">{t('plt.noHolders')}</p>
                      ) : (
                        <ul className="space-y-1">
                          {who.map((s) => (
                            <li key={s.id} className="flex items-center justify-between gap-2 text-[10.5px]">
                              <span className="text-[var(--ink)] truncate">{pick(s, 'name')}</span>
                              {s.userId ? (
                                <Badge tone={s.demoLink ? 'warn' : 'pos'}>{s.demoLink ? t('plt.demoLink') : t('plt.linked')}</Badge>
                              ) : (
                                <Badge tone="neutral">{t('plt.unlinked')}</Badge>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </Card>
                )
              })}
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-3 leading-relaxed">{t('plt.rolesFooter')}</p>
          </Panel>

          <Panel title={t('plt.grantsTitle')} hint={t('plt.grantsHint')} bodyClass="!p-0">
            {rows.length === 0 ? (
              <Empty title={t('plt.noGrants')} hint={t('plt.noGrantsHint')} />
            ) : (
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('plt.colStaff')}</th>
                      <th className="hidden md:table-cell">{t('plt.colResources')}</th>
                      <th>{t('plt.colState')}</th>
                      <th className="hidden md:table-cell">{t('plt.colExpires')}</th>
                      <th>{t('plt.colActions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((g) => {
                      const state = grantState(g)
                      const staff = platformStaff.find((s) => s.id === g.staffId)
                      const sensitiveRow = (g.resources || []).some((r) => SENSITIVE_SUPPORT_RESOURCES.includes(r))
                      return (
                        <tr key={g.id}>
                          <td>
                            <div className="text-[11.5px] font-medium text-[var(--navy)] truncate max-w-[170px]">
                              {staff ? pick(staff, 'name') : g.staffId}
                            </div>
                            <div className="text-[10px] text-[var(--muted)] truncate max-w-[220px]">{g.reason}</div>
                          </td>
                          <td className="hidden md:table-cell">
                            <div className="flex flex-wrap gap-1">
                              {(g.resources || []).map((r) => (
                                <span key={r} className={`badge ${SENSITIVE_SUPPORT_RESOURCES.includes(r) ? 'badge-warn' : 'badge-neutral'}`}>
                                  {t(`plt.res.${r}`)}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <Badge tone={grantTone(state)}>{t(`plt.state.${state}`)}</Badge>
                            {sensitiveRow ? <div className="text-[9.5px] text-[var(--warn)] mt-0.5">{t('plt.sensitiveMark')}</div> : null}
                          </td>
                          <td className="hidden md:table-cell text-[11px] num text-[var(--muted)]">{fmt.dateLabel(g.expiresAt)}</td>
                          <td>
                            {state === 'active' && canRevoke ? (
                              <button type="button" className="btn !h-6 !text-[10px] !text-[var(--neg)]" onClick={() => setConfirmRevoke(g)}>
                                {t('plt.revoke')}
                              </button>
                            ) : (
                              <span className="text-[10.5px] text-[var(--muted)]">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-4 py-2.5 border-t border-[var(--line)] text-[10.5px] text-[var(--muted)] leading-relaxed">
              {t('plt.grantsFooter')}
            </div>
          </Panel>

          <Panel title={t('plt.auditTitle')} hint={t('plt.auditHint')}>
            <p className="text-[11.5px] text-[var(--muted)] leading-relaxed">
              {t('plt.auditBody')}{' '}
              <Link to="/admin/governance" className="text-[var(--navy)] font-medium hover:underline">
                {t('plt.auditLink')}
              </Link>
            </p>
          </Panel>
        </div>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[12px] font-semibold text-[var(--navy)]">{t('plt.tenantTitle')}</span>
              <Building2 size={13} className="text-[var(--muted)]" />
            </div>
            <dl className="text-[11px] divide-y divide-[#eef2f6]">
              {[
                [t('plt.t.org'), t('org.name')],
                [t('plt.t.industry'), t(`ind.${settings.industry || 'microfinance'}`) !== `ind.${settings.industry || 'microfinance'}` ? t(`ind.${settings.industry}`) : settings.industry],
                [t('plt.t.users'), fmt.num((users || []).length)],
                [t('plt.t.status'), t('plt.t.live')],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 py-1.5">
                  <dt className="text-[var(--muted)]">{k}</dt>
                  <dd className="text-[var(--navy)] font-medium text-end">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[10.5px] text-[var(--muted)] mt-2 leading-relaxed">{t('plt.tenantNote')}</p>
          </Card>

          <Panel title={t('plt.newGrant')} hint={t('plt.newGrantHint')}>
            {!canGrant ? (
              <p className="text-[11.5px] text-[var(--muted)] leading-relaxed">{t('plt.cannotGrant')}</p>
            ) : (
              <div className="space-y-2.5">
                <Field label={t('plt.staff')}>
                  <Select
                    value={form.staffId}
                    onChange={(e) => setForm({ ...form, staffId: e.target.value })}
                    options={platformStaff.filter((s) => s.status === 'active').map((s) => ({ value: s.id, label: pick(s, 'name') }))}
                  />
                </Field>
                <Field label={t('plt.resources')} hint={t('plt.resourcesHint')}>
                  <div className="flex flex-wrap gap-1.5">
                    {SUPPORT_RESOURCES.map((r) => {
                      const on = form.resources.includes(r)
                      const sens = SENSITIVE_SUPPORT_RESOURCES.includes(r)
                      return (
                        <button
                          key={r}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setForm({
                              ...form,
                              resources: on ? form.resources.filter((x) => x !== r) : [...form.resources, r],
                            })
                          }
                          className={`badge ${on ? (sens ? 'badge-warn' : 'badge-teal') : 'badge-neutral'}`}
                        >
                          {t(`plt.res.${r}`)}
                        </button>
                      )
                    })}
                  </div>
                </Field>
                <Field label={t('plt.hours')} hint={t('plt.hoursHint')}>
                  <TextInput
                    type="number"
                    min="1"
                    max="168"
                    value={form.hours}
                    onChange={(e) => setForm({ ...form, hours: Number(e.target.value) || 1 })}
                  />
                </Field>
                <Field label={t('plt.reason')}>
                  <textarea
                    className="input w-full !h-auto py-2"
                    rows={3}
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    placeholder={t('plt.reasonPlaceholder')}
                  />
                </Field>
                {sensitive ? <Notice tone="warn">{t('plt.sensitiveWarn')}</Notice> : null}
                <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={createGrant}>
                  <Clock size={12} />
                  {busy ? t('common.saving') : t('plt.createGrant')}
                </button>
                {msg ? (
                  <p className={`text-[11px] ${msg.ok ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}`}>{msg.text}</p>
                ) : null}
              </div>
            )}
          </Panel>

          <Card className="p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <UserCog size={13} className="text-[var(--teal)]" />
              <span className="text-[12px] font-semibold text-[var(--navy)]">{t('plt.denyTitle')}</span>
            </div>
            <ul className="space-y-1.5 text-[10.5px] text-[var(--muted)] leading-relaxed">
              <li>{t('plt.deny1')}</li>
              <li>{t('plt.deny2')}</li>
              <li>{t('plt.deny3')}</li>
            </ul>
            <div className="mt-3 pt-3 border-t border-[var(--line)]">
              <div className="kicker mb-1.5">{t('plt.myGrants')}</div>
              {mySupportGrants.length === 0 ? (
                <p className="text-[10.5px] text-[var(--muted)]">{t('plt.myGrantsNone')}</p>
              ) : (
                <ul className="space-y-1 text-[10.5px] text-[var(--ink)]">
                  {mySupportGrants.map((g) => (
                    <li key={g.id} className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--warn)]" />
                      {(g.resources || []).map((r) => t(`plt.res.${r}`)).join(' · ')}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="flex items-center gap-2">
              <Server size={13} className="text-[var(--muted)]" />
              <span className="text-[10.5px] text-[var(--muted)]">{t('plt.footerNote')}</span>
            </div>
            <div className="mt-2.5">
              <BsviLockup size={22} />
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(confirmRevoke)}
        onClose={() => setConfirmRevoke(null)}
        title={t('plt.revokeTitle')}
        subtitle={t('plt.revokeSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setConfirmRevoke(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => revoke(confirmRevoke)}>
              {t('plt.revoke')}
            </button>
          </>
        }
      >
        <div className="flex items-start gap-2">
          <AlertTriangle size={15} className="text-[var(--warn)] shrink-0 mt-0.5" />
          <p className="text-[11.5px] text-[var(--ink-soft)] leading-relaxed">{t('plt.revokeBody')}</p>
        </div>
        {confirmRevoke ? (
          <div className="mt-3 rounded-[var(--radius-sm)] border border-[var(--line)] p-2.5 text-[11px]">
            <div className="text-[var(--muted)]">{t('plt.colResources')}</div>
            <div className="text-[var(--ink)] font-medium">
              {(confirmRevoke.resources || []).map((r) => t(`plt.res.${r}`)).join(' · ')}
            </div>
            <div className="text-[var(--muted)] mt-1.5">{t('plt.reason')}</div>
            <div className="text-[var(--ink)]">{confirmRevoke.reason}</div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
