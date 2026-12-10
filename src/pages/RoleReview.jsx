import React, { useMemo, useState } from 'react'
import { AlertTriangle, Check, UserCheck } from 'lucide-react'
import { Badge, Card, Empty, PageIntro, Panel, Segmented } from '../components/Ui'
import { Modal, Notice, NoAccess } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useData } from '../data/DataProvider'
import { db } from '../lib/db'
import { TEMPLATE_BY_ROLE, inventoryFindings, reviewState } from '../data/company'
import { scopeLabel } from '../data/governance'

export default function RoleReview() {
  const { t, fmt, pick } = useLocale()
  const { can, me, users, roles, units, logEvent, refetch } = useGovernance()
  const { branches } = useData()

  const [filter, setFilter] = useState('all')
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const mayManage = can('users.roles')

  const rows = useMemo(
    () =>
      (users || []).map((u) => {
        const findings = inventoryFindings(u, roles)
        const firstRole = (u.roleIds || [])[0]
        const recommended = TEMPLATE_BY_ROLE[firstRole] || null
        return { user: u, findings, recommended, review: reviewState(u) }
      }),
    [users, roles],
  )

  const counts = useMemo(() => {
    const c = { all: rows.length, pending: 0, unreviewed: 0, confirmed: 0, noRole: 0 }
    rows.forEach((r) => {
      if (r.review === 'pending') c.pending += 1
      else if (r.review === 'confirmed') c.confirmed += 1
      else c.unreviewed += 1
      if (r.findings.includes('no-role')) c.noRole += 1
    })
    return c
  }, [rows])

  const visible = rows.filter((r) => {
    if (filter === 'all') return true
    if (filter === 'pending') return r.review === 'pending'
    if (filter === 'unreviewed') return r.review === 'unreviewed'
    if (filter === 'confirmed') return r.review === 'confirmed'
    return true
  })

  if (!mayManage) {
    return (
      <div className="rise">
        <PageIntro title={t('rr.title')} subtitle={t('rr.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const patchUser = async (user, patch, detail) => {
    setBusy(true)
    setMsg(null)
    try {
      await db.updateShared('governance_users', user.id, patch)
      await logEvent({
        action: 'access.role_review',
        resourceType: 'membership',
        resourceId: user.id,
        target: user.email || pick(user, 'name'),
        detail,
      })
      refetch?.()
      return true
    } catch (err) {
      setMsg({ ok: false, text: err?.say || t('gov.writeBlocked') })
      return false
    } finally {
      setBusy(false)
    }
  }

  const applyTemplate = async () => {
    if (!confirm) return
    const { user, recommended } = confirm
    const ok = await patchUser(
      user,
      { roleIds: [recommended], roleReview: 'confirmed', roleReviewedAt: new Date().toISOString(), roleReviewedBy: me?.id || '' },
      `template ${recommended} applied after review (previous: ${(user.roleIds || []).join(', ') || 'none'})`,
    )
    setConfirm(null)
    if (ok) setMsg({ ok: true, text: t('rr.applied') })
  }

  return (
    <div className="rise">
      <PageIntro title={t('rr.title')} subtitle={t('rr.sub')}>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('rr.f.all'), count: counts.all },
            { value: 'pending', label: t('rr.f.pending'), count: counts.pending },
            { value: 'unreviewed', label: t('rr.f.unreviewed'), count: counts.unreviewed },
            { value: 'confirmed', label: t('rr.f.confirmed'), count: counts.confirmed },
          ]}
        />
      </PageIntro>

      <Notice className="mb-3">{t('rr.rule')}</Notice>

      {msg ? <p className={`text-[11.5px] mb-3 ${msg.ok ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}`}>{msg.text}</p> : null}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        {[
          [t('rr.k.total'), counts.all, 'neutral'],
          [t('rr.k.confirmed'), counts.confirmed, 'pos'],
          [t('rr.k.pending'), counts.pending, 'warn'],
          [t('rr.k.noRole'), counts.noRole, 'neg'],
        ].map(([label, value, tone]) => (
          <Card key={label} className="px-4 py-3">
            <div className="kicker">{label}</div>
            <div className="mt-1 text-[20px] font-semibold num text-[var(--navy)]">{fmt.num(value)}</div>
            <div className="mt-1">
              <Badge tone={tone}>{t(`rr.k.${tone === 'neg' ? 'attention' : tone === 'warn' ? 'action' : tone === 'pos' ? 'ok' : 'info'}`)}</Badge>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_330px] gap-3 items-start">
        <Panel title={t('rr.tableTitle')} hint={t('rr.tableHint')} bodyClass="!p-0">
          {visible.length === 0 ? (
            <Empty title={t('rr.empty')} hint={t('rr.emptyHint')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{t('rr.colUser')}</th>
                    <th className="hidden md:table-cell">{t('rr.colRoles')}</th>
                    <th className="hidden lg:table-cell">{t('rr.colScope')}</th>
                    <th>{t('rr.colState')}</th>
                    <th>{t('rr.colActions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ user, findings, recommended, review }) => (
                    <tr key={user.id}>
                      <td>
                        <div className="text-[11.5px] font-medium text-[var(--navy)] truncate max-w-[170px]">{pick(user, 'name')}</div>
                        <div className="text-[10px] text-[var(--muted)] truncate max-w-[210px]" dir="ltr">
                          {user.email || '—'}
                        </div>
                      </td>
                      <td className="hidden md:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {(user.roleIds || []).length === 0 ? (
                            <Badge tone="neg">{t('rr.noRole')}</Badge>
                          ) : (
                            (user.roleIds || []).map((rid) => {
                              const r = roles.find((x) => x.id === rid)
                              return (
                                <span key={rid} className="badge badge-neutral">
                                  {r ? pick(r, 'name') : rid}
                                </span>
                              )
                            })
                          )}
                        </div>
                        {recommended && recommended !== (user.roleIds || [])[0] ? (
                          <div className="text-[9.5px] text-[var(--info)] mt-0.5">
                            {t('rr.suggest', { role: pick(roles.find((r) => r.id === recommended) || { nameEn: recommended, nameAr: recommended }, 'name') })}
                          </div>
                        ) : null}
                      </td>
                      <td className="hidden lg:table-cell text-[10.5px] text-[var(--muted)]">
                        {scopeLabel(user, branches, units, t)}
                      </td>
                      <td>
                        <Badge tone={review === 'confirmed' ? 'pos' : review === 'pending' ? 'warn' : 'neutral'}>
                          {t(`rr.st.${review}`)}
                        </Badge>
                        {findings.filter((f) => f !== 'review-pending' && f !== 'no-role').length ? (
                          <div className="text-[9.5px] text-[var(--warn)] mt-0.5">
                            {findings.filter((f) => f !== 'review-pending' && f !== 'no-role').map((f) => t(`rr.find.${f}`)).join(' · ')}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1">
                          {recommended && recommended !== (user.roleIds || [])[0] ? (
                            <button
                              type="button"
                              className="btn !h-6 !text-[10px]"
                              disabled={busy}
                              onClick={() => setConfirm({ user, recommended })}
                            >
                              <UserCheck size={10} />
                              {t('rr.apply')}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn !h-6 !text-[10px]"
                            disabled={busy}
                            onClick={() =>
                              patchUser(
                                user,
                                { roleReview: 'confirmed', roleReviewedAt: new Date().toISOString(), roleReviewedBy: me?.id || '' },
                                'role mapping confirmed by an administrator',
                              )
                            }
                          >
                            <Check size={10} />
                            {t('rr.confirm')}
                          </button>
                          {review !== 'pending' ? (
                            <button
                              type="button"
                              className="btn !h-6 !text-[10px]"
                              disabled={busy}
                              onClick={() => patchUser(user, { roleReview: 'pending' }, 'flagged for role review; elevated access withheld until reviewed')}
                            >
                              <AlertTriangle size={10} />
                              {t('rr.flag')}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="text-[12px] font-semibold text-[var(--navy)] mb-2">{t('rr.integrityTitle')}</div>
            <ul className="space-y-1.5 text-[10.5px] text-[var(--muted)] leading-relaxed">
              <li>{t('rr.integrity1')}</li>
              <li>{t('rr.integrity2')}</li>
              <li>{t('rr.integrity3')}</li>
            </ul>
          </Card>
          <Card className="p-3.5">
            <div className="text-[12px] font-semibold text-[var(--navy)] mb-2">{t('rr.meaningTitle')}</div>
            <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('rr.meaningBody')}</p>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={t('rr.confirmTitle')}
        subtitle={t('rr.confirmSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={applyTemplate}>
              {busy ? t('common.saving') : t('rr.apply')}
            </button>
          </>
        }
      >
        {confirm ? (
          <div className="space-y-2.5">
            <div className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2.5 text-[11px]">
              <div className="text-[var(--muted)]">{t('rr.colUser')}</div>
              <div className="text-[var(--navy)] font-medium">{pick(confirm.user, 'name')}</div>
              <div className="text-[var(--muted)] mt-1.5">{t('rr.from')}</div>
              <div className="text-[var(--ink)]">{(confirm.user.roleIds || []).join(', ') || '—'}</div>
              <div className="text-[var(--muted)] mt-1.5">{t('rr.to')}</div>
              <div className="text-[var(--ink)] font-medium">{confirm.recommended}</div>
            </div>
            <Notice tone="warn">{t('rr.confirmWarn')}</Notice>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
