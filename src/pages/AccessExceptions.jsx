import React, { useMemo, useState } from 'react'
import { AlertTriangle, ShieldAlert, UserRound } from 'lucide-react'
import { Badge, Card, Empty, PageIntro, Panel } from '../components/Ui'
import { Field, Modal, Notice, NoAccess, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { db } from '../lib/db'
import { MODULES, SENSITIVE_PERMISSIONS, effectivePermissions } from '../data/governance'
import { randomId } from '../data/membership'

function permissionLabel(perm, t) {
  const [, action] = perm.split('.')
  const key = `act.${action}`
  const label = t(key)
  return label === key ? perm : label
}

function exceptionState(row, now = Date.now()) {
  if (row.status !== 'active') return row.status
  if (row.expiresAt && new Date(row.expiresAt).getTime() < now) return 'expired'
  return 'active'
}

export default function AccessExceptions() {
  const { t, fmt, pick } = useLocale()
  const { can, me, users, roles, exceptions, logEvent, refetch } = useGovernance()

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ userId: '', permissions: [], days: 7, reason: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [confirm, setConfirm] = useState(null)

  // Reading the exception list is a view right; granting and revoking one is not.
  const mayManage = can('users.roles') || can('roles.assign')
  const mayView = mayManage || can('users.view') || can('roles.view')

  const myPerms = useMemo(() => effectivePermissions(me?.roleIds, roles), [me, roles])

  /** Only permissions the approver holds themselves, and that the target lacks. */
  const eligible = useMemo(() => {
    const target = users.find((u) => u.id === form.userId)
    const targetPerms = effectivePermissions(target?.roleIds, roles)
    return MODULES.map((m) => ({
      ...m,
      actions: m.actions.filter((a) => {
        const key = `${m.id}.${a}`
        return myPerms.has(key) && !targetPerms.has(key)
      }),
    })).filter((m) => m.actions.length)
  }, [myPerms, users, roles, form.userId])

  const rows = useMemo(
    () =>
      [...exceptions].sort((a, b) => {
        const sa = exceptionState(a) === 'active' ? 0 : 1
        const sb = exceptionState(b) === 'active' ? 0 : 1
        if (sa !== sb) return sa - sb
        return String(b.createdAt).localeCompare(String(a.createdAt))
      }),
    [exceptions],
  )

  if (!mayView) {
    return (
      <div className="rise">
        <PageIntro title={t('pex.title')} subtitle={t('pex.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const targeted = users.find((u) => u.id === form.userId)
  const sensitivePicked = form.permissions.filter((p) => SENSITIVE_PERMISSIONS[p])

  const create = async () => {
    setBusy(true)
    setMsg(null)
    try {
      if (!form.userId) throw new Error(t('pex.pickUser'))
      if (!form.permissions.length) throw new Error(t('pex.pickPermission'))
      if (!form.reason.trim()) throw new Error(t('pex.reasonRequired'))
      const id = randomId('pex')
      const expires = new Date()
      expires.setUTCDate(expires.getUTCDate() + Number(form.days || 1))
      const row = {
        id,
        userId: form.userId,
        userNameEn: targeted?.nameEn || '',
        userNameAr: targeted?.nameAr || '',
        permissions: form.permissions,
        scopeType: targeted?.scopeType || 'tenant',
        scopeId: targeted?.scopeId || '',
        reason: form.reason.trim(),
        approvedBy: me?.id || '',
        approvedByName: me?.nameEn || '',
        createdAt: new Date().toISOString(),
        startsAt: new Date().toISOString(),
        expiresAt: expires.toISOString(),
        status: 'active',
        sensitive: sensitivePicked.length > 0,
      }
      await db.insertShared('permission_exceptions', row, id, { visibleTo: 'public', writableBy: 'anyone' })
      await logEvent({
        action: 'access.exception_granted',
        resourceType: 'permission_exception',
        resourceId: id,
        target: targeted?.email || form.userId,
        detail: `${form.permissions.join(', ')} until ${expires.toISOString().slice(0, 10)}`,
      })
      setOpen(false)
      setForm({ userId: '', permissions: [], days: 7, reason: '' })
      setMsg({ ok: true, text: t('pex.created') })
      refetch?.()
    } catch (err) {
      setMsg({ ok: false, text: err?.say || err?.message || t('gov.writeBlocked') })
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (row) => {
    setBusy(true)
    try {
      await db.updateShared('permission_exceptions', row.id, {
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revokedBy: me?.id || '',
      })
      await logEvent({
        action: 'access.exception_revoked',
        resourceType: 'permission_exception',
        resourceId: row.id,
        target: row.userNameEn || row.userId,
        detail: (row.permissions || []).join(', '),
      })
      setConfirm(null)
      setMsg({ ok: true, text: t('pex.revoked') })
      refetch?.()
    } catch (err) {
      setMsg({ ok: false, text: err?.say || t('gov.writeBlocked') })
    } finally {
      setBusy(false)
    }
  }

  const activeCount = rows.filter((r) => exceptionState(r) === 'active').length

  return (
    <div className="rise">
      <PageIntro title={t('pex.title')} subtitle={t('pex.sub')}>
        {mayManage && (
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
            {t('pex.new')}
          </button>
        )}
      </PageIntro>

      <Notice className="mb-3">{t('pex.rule')}</Notice>
      {!mayManage ? <Notice tone="info" className="mb-3">{t('gov.viewOnly')}</Notice> : null}

      {msg ? (
        <p className={`text-[11.5px] mb-3 ${msg.ok ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}`}>{msg.text}</p>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-3 items-start">
        <Panel title={t('pex.listTitle')} hint={t('pex.listHint')} bodyClass="!p-0">
          {rows.length === 0 ? (
            <Empty title={t('pex.empty')} hint={t('pex.emptyHint')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{t('pex.colUser')}</th>
                    <th>{t('pex.colPermissions')}</th>
                    <th className="hidden md:table-cell">{t('pex.colWindow')}</th>
                    <th>{t('pex.colState')}</th>
                    <th>{t('pex.colActions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const state = exceptionState(row)
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className="text-[11.5px] font-medium text-[var(--navy)] truncate max-w-[170px]">
                            {pick({ nameEn: row.userNameEn, nameAr: row.userNameAr }, 'name') || row.userId}
                          </div>
                          <div className="text-[10px] text-[var(--muted)] truncate max-w-[230px]">{row.reason}</div>
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            {(row.permissions || []).map((p) => (
                              <span key={p} className={`badge ${SENSITIVE_PERMISSIONS[p] ? 'badge-warn' : 'badge-neutral'}`}>
                                {permissionLabel(p, t)}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="hidden md:table-cell text-[10.5px] text-[var(--muted)] num">
                          {fmt.dateLabel(row.startsAt)} → {fmt.dateLabel(row.expiresAt)}
                          <div className="text-[9.5px]">
                            {t('pex.approvedBy', { name: row.approvedByName || '—' })}
                          </div>
                        </td>
                        <td>
                          <Badge tone={state === 'active' ? 'teal' : state === 'expired' ? 'warn' : 'neutral'}>
                            {t(`pex.state.${state}`)}
                          </Badge>
                        </td>
                        <td>
                          {mayManage && state === 'active' ? (
                            <button type="button" className="btn !h-6 !text-[10px] !text-[var(--neg)]" onClick={() => setConfirm(row)}>
                              {t('pex.revoke')}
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
        </Panel>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <UserRound size={13} className="text-[var(--teal)]" />
              <span className="text-[12px] font-semibold text-[var(--navy)]">{t('pex.summary')}</span>
            </div>
            <dl className="text-[11px] divide-y divide-[#eef2f6]">
              {[
                [t('pex.sumActive'), fmt.num(activeCount)],
                [t('pex.sumTotal'), fmt.num(rows.length)],
                [t('pex.sumSensitive'), fmt.num(rows.filter((r) => r.sensitive && exceptionState(r) === 'active').length)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 py-1.5">
                  <dt className="text-[var(--muted)]">{k}</dt>
                  <dd className="text-[var(--navy)] font-medium num">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card className="p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <ShieldAlert size={13} className="text-[var(--warn)]" />
              <span className="text-[12px] font-semibold text-[var(--navy)]">{t('pex.limits')}</span>
            </div>
            <ul className="space-y-1.5 text-[10.5px] text-[var(--muted)] leading-relaxed">
              <li>{t('pex.limit1')}</li>
              <li>{t('pex.limit2')}</li>
              <li>{t('pex.limit3')}</li>
            </ul>
          </Card>
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('pex.newTitle')}
        subtitle={t('pex.newSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={create}>
              {busy ? t('common.saving') : t('pex.create')}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t('pex.user')}>
            <Select
              value={form.userId}
              onChange={(e) => setForm({ ...form, userId: e.target.value, permissions: [] })}
              options={[
                { value: '', label: '—' },
                ...users
                  .filter((u) => u.status === 'active')
                  .map((u) => ({ value: u.id, label: `${pick(u, 'name')} — ${u.email || ''}` })),
              ]}
            />
          </Field>

          {form.userId ? (
            eligible.length === 0 ? (
              <Notice tone="warn">{t('pex.nothingEligible')}</Notice>
            ) : (
              <Field label={t('pex.permissions')} hint={t('pex.permissionsHint')}>
                <div className="space-y-2 max-h-[240px] overflow-y-auto pe-1">
                  {eligible.map((m) => (
                    <div key={m.id}>
                      <div className="kicker mb-1">{t(`mod2.${m.id}`)}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {m.actions.map((a) => {
                          const key = `${m.id}.${a}`
                          const on = form.permissions.includes(key)
                          const sens = Boolean(SENSITIVE_PERMISSIONS[key])
                          return (
                            <button
                              key={key}
                              type="button"
                              aria-pressed={on}
                              onClick={() =>
                                setForm({
                                  ...form,
                                  permissions: on ? form.permissions.filter((p) => p !== key) : [...form.permissions, key],
                                })
                              }
                              className={`badge ${on ? (sens ? 'badge-warn' : 'badge-teal') : 'badge-neutral'}`}
                            >
                              {permissionLabel(key, t)}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </Field>
            )
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <Field label={t('pex.days')}>
              <TextInput
                type="number"
                min="1"
                max="180"
                value={form.days}
                onChange={(e) => setForm({ ...form, days: Number(e.target.value) || 1 })}
              />
            </Field>
            <Field label={t('pex.target')}>
              <TextInput value={targeted ? `${targeted.scopeType || 'tenant'} · ${targeted.scopeId || '—'}` : '—'} readOnly />
            </Field>
          </div>

          <Field label={t('pex.reason')} hint={t('pex.reasonHint')}>
            <textarea
              className="input w-full !h-auto py-2"
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder={t('pex.reasonPlaceholder')}
            />
          </Field>

          {sensitivePicked.length ? (
            <Notice tone="warn">
              <AlertTriangle size={11} className="inline me-1" />
              {t('pex.sensitiveWarn', { n: fmt.num(sensitivePicked.length) })}
            </Notice>
          ) : null}
          <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('pex.footNote')}</p>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={t('pex.revokeTitle')}
        subtitle={t('pex.revokeSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => revoke(confirm)}>
              {t('pex.revoke')}
            </button>
          </>
        }
      >
        <p className="text-[11.5px] text-[var(--ink-soft)] leading-relaxed">{t('pex.revokeBody')}</p>
      </Modal>
    </div>
  )
}
