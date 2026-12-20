import React, { useMemo, useState } from 'react'
import { Check, Lock, Save, ShieldCheck, UserX } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Field, NoAccess, Notice, Select, Tabs, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useMembership } from '../data/MembershipProvider'
import { useData } from '../data/DataProvider'
import { scopeLabel } from '../data/governance'
import { isExternalCategory } from '../data/membership'

const READINESS = [
  { id: 'not-configured', labelKey: 'acc.readinessNone' },
  { id: 'supported-not-enabled', labelKey: 'acc.readinessAvailable' },
  { id: 'enabled', labelKey: 'acc.readinessEnabled' },
]

export default function AccessSettings({ initialTab = 'policy' }) {
  const { t, fmt, pick } = useLocale()
  const { can, me, roles, units } = useGovernance()
  const { policy, savePolicy, guests, members, setMemberStatus, busy } = useMembership()
  const { branches } = useData()

  const [tab, setTab] = useState(initialTab)
  const [draft, setDraft] = useState(null)
  const [message, setMessage] = useState(null)

  const current = draft || policy
  const canEdit = can('configuration.edit') || can('users.scope')

  const set = (key, value) => setDraft({ ...(draft || policy), [key]: value })

  const save = async () => {
    setMessage(null)
    const res = await savePolicy(draft || policy)
    if (res?.ok) {
      setMessage({ ok: true, text: t('acc.saved') })
      setDraft(null)
    } else {
      setMessage({ ok: false, text: res?.message || t('acc.saveFailed') })
    }
  }

  const externalMembers = useMemo(() => guests, [guests])

  if (!can('configuration.view') && !can('users.view')) {
    return (
      <div className="rise">
        <PageIntro title={initialTab === 'guests' ? t('nav.guests') : t('nav.accessSettings')} subtitle={initialTab === 'guests' ? t('acc.guestsSub') : t('acc.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={initialTab === 'guests' ? t('nav.guests') : t('nav.accessSettings')} subtitle={initialTab === 'guests' ? t('acc.guestsSub') : t('acc.sub')}>
        {canEdit ? (
          <button type="button" className="btn btn-teal" onClick={save} disabled={busy || !draft}>
            <Save size={13} />
            {t('common.save')}
          </button>
        ) : null}
      </PageIntro>

      <Grid cols={4} className="mb-3">
        <Kpi label={t('acc.kpiSeats')} value={`\u2066${fmt.num(members.filter((m) => !m.external).length)} / ${fmt.num(current.seatLimit)}\u2069`} tone={members.filter((m) => !m.external).length > current.seatLimit ? 'warn' : 'neutral'} />
        <Kpi label={t('acc.kpiGuests')} value={`\u2066${fmt.num(externalMembers.length)} / ${fmt.num(current.guestAllowance)}\u2069`} tone={externalMembers.length > current.guestAllowance ? 'warn' : 'neutral'} />
        <Kpi label={t('acc.kpiExternal')} value={current.allowExternal ? t('common.on') : t('common.off')} tone={current.allowExternal ? 'pos' : 'warn'} />
        <Kpi label={t('acc.kpiSelfReg')} value={current.selfRegistration ? t('common.on') : t('common.off')} tone={current.selfRegistration ? 'neg' : 'pos'} />
      </Grid>

      {message ? <Notice tone={message.ok ? 'info' : 'warn'} className="mb-3">{message.text}</Notice> : null}
      {!canEdit ? <Notice className="mb-3">{t('acc.readOnly')}</Notice> : null}

      <Card className="p-0 overflow-hidden">
        <div className="px-3 pt-2">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'policy', label: t('acc.tabPolicy') },
              { id: 'identity', label: t('acc.tabIdentity') },
            ]}
          />
        </div>

        {tab === 'policy' ? (
          <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <Toggle
                label={t('acc.allowExternal')}
                hint={t('acc.allowExternalHint')}
                checked={Boolean(current.allowExternal)}
                disabled={!canEdit}
                onChange={(v) => set('allowExternal', v)}
              />
              <Toggle
                label={t('acc.requireApproval')}
                hint={t('acc.requireApprovalHint')}
                checked={Boolean(current.requireApprovalForPrivileged)}
                disabled={!canEdit}
                onChange={(v) => set('requireApprovalForPrivileged', v)}
              />
              <Toggle
                label={t('acc.guestExport')}
                hint={t('acc.guestExportHint')}
                checked={Boolean(current.guestExport)}
                disabled={!canEdit}
                onChange={(v) => set('guestExport', v)}
              />
              <Toggle
                label={t('acc.selfRegistration')}
                hint={t('acc.selfRegistrationHint')}
                checked={Boolean(current.selfRegistration)}
                disabled
                onChange={() => {}}
                locked
              />
            </div>
            <div className="space-y-3">
              <Field label={t('acc.expiry')} hint={t('acc.expiryHint')}>
                <TextInput
                  type="number"
                  min="1"
                  max="90"
                  value={current.defaultExpiryDays}
                  disabled={!canEdit}
                  onChange={(e) => set('defaultExpiryDays', Number(e.target.value))}
                />
              </Field>
              <Field label={t('acc.guestMaxDays')} hint={t('acc.guestMaxDaysHint')}>
                <TextInput
                  type="number"
                  min="1"
                  max="180"
                  value={current.guestMaxDays}
                  disabled={!canEdit}
                  onChange={(e) => set('guestMaxDays', Number(e.target.value))}
                />
              </Field>
              <Field label={t('acc.domainAllowlist')} hint={t('acc.domainAllowlistHint')}>
                <TextInput
                  value={(current.domainAllowlist || []).join(', ')}
                  disabled={!canEdit}
                  onChange={(e) =>
                    set('domainAllowlist', e.target.value.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean))
                  }
                  placeholder="nilegrowth.demo, partner.example"
                  dir="ltr"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('acc.seatLimit')}>
                  <TextInput type="number" min="1" value={current.seatLimit} disabled={!canEdit} onChange={(e) => set('seatLimit', Number(e.target.value))} />
                </Field>
                <Field label={t('acc.guestAllowance')}>
                  <TextInput type="number" min="0" value={current.guestAllowance} disabled={!canEdit} onChange={(e) => set('guestAllowance', Number(e.target.value))} />
                </Field>
              </div>
            </div>
            <div className="lg:col-span-2">
              <Notice>{t('acc.entitlementNote')}</Notice>
            </div>
          </div>
        ) : null}

        {tab === 'guests' ? (
          <div>
            {externalMembers.length === 0 ? (
              <Empty title={t('acc.noGuests')} hint={t('acc.noGuestsHint')} />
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
                      <th>{t('inv.colActions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {externalMembers.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <div className="text-[11.5px] font-medium text-[var(--navy)]">{pick(m, 'name')}</div>
                          <div className="text-[10.5px] text-[var(--muted)]" dir="ltr">
                            {m.email}
                          </div>
                        </td>
                        <td className="hidden md:table-cell text-[11px]">
                          {t(`mem.cat.${m.category}`) !== `mem.cat.${m.category}` ? t(`mem.cat.${m.category}`) : m.category}
                        </td>
                        <td className="hidden lg:table-cell text-[11px] text-[var(--muted)] truncate max-w-[180px]">
                          {(m.roleIds || [])
                            .map((id) => {
                              const r = roles.find((x) => x.id === id)
                              return r ? pick(r, 'name') : id
                            })
                            .join(' · ') || '—'}
                        </td>
                        <td className="hidden lg:table-cell text-[11px] text-[var(--muted)]">{scopeLabel(m, branches, units, t)}</td>
                        <td>
                          <Badge tone={m.status === 'active' ? 'pos' : m.status === 'suspended' ? 'warn' : 'neutral'}>{t(`usr.status.${m.status}`)}</Badge>
                        </td>
                        <td>
                          {can('users.suspend') && m.status === 'active' ? (
                            <button type="button" className="btn !h-6 !text-[10px] !text-[var(--neg)]" onClick={() => setMemberStatus(m, 'revoked', t('acc.revokeGuest'))}>
                              <UserX size={10} />
                              {t('mem.revoke')}
                            </button>
                          ) : (
                            <span className="text-[10px] text-[var(--muted)]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="p-4 border-t border-[var(--line)]">
              <Notice>{t('acc.guestScopeNote')}</Notice>
            </div>
          </div>
        ) : null}

        {tab === 'identity' ? (
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--navy)]">{t('acc.mfa')}</span>
                  <Badge tone="warn">{t('acc.notConfigured')}</Badge>
                </div>
                <p className="text-[10.5px] text-[var(--muted)] mt-1 leading-relaxed">{t('acc.mfaBody')}</p>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--navy)]">{t('acc.sso')}</span>
                  <Badge tone="warn">{t('acc.notConfigured')}</Badge>
                </div>
                <p className="text-[10.5px] text-[var(--muted)] mt-1 leading-relaxed">{t('acc.ssoBody')}</p>
              </div>
            </div>
            <Field label={t('acc.ssoReadiness')}>
              <Select
                value={current.ssoReadiness}
                disabled={!canEdit}
                onChange={(e) => set('ssoReadiness', e.target.value)}
                options={READINESS.map((r) => ({ value: r.id, label: t(r.labelKey) }))}
              />
            </Field>
            <Field label={t('acc.mfaReadiness')}>
              <Select
                value={current.mfaReadiness}
                disabled={!canEdit}
                onChange={(e) => set('mfaReadiness', e.target.value)}
                options={READINESS.map((r) => ({ value: r.id, label: t(r.labelKey) }))}
              />
            </Field>
            <Notice tone="warn">{t('acc.identityNote')}</Notice>
            <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5 flex items-start gap-2">
              <ShieldCheck size={13} className="text-[var(--teal)] shrink-0 mt-0.5" />
              <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('acc.enforcementNote')}</p>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  )
}

function Toggle({ label, hint, checked, onChange, disabled, locked }) {
  return (
    <label className={`flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5 ${disabled ? 'opacity-70' : 'cursor-pointer'}`}>
      <span
        className={`mt-0.5 w-8 h-[18px] rounded-full shrink-0 relative transition-colors ${checked ? 'bg-[var(--teal)]' : 'bg-[var(--line-strong)]'}`}
        aria-hidden
      >
        <span
          className="absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white transition-all"
          style={{ insetInlineStart: checked ? '16px' : '2px' }}
        />
      </span>
      <input type="checkbox" className="sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-[var(--navy)] flex items-center gap-1.5">
          {label}
          {locked ? <Lock size={10} className="text-[var(--muted)]" /> : null}
        </span>
        <span className="block text-[10.5px] text-[var(--muted)] leading-relaxed mt-0.5">{hint}</span>
      </span>
    </label>
  )
}
