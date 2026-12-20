import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Copy, KeyRound, Link2, Mail, MessageCircle, RotateCw, Send, UserPlus, X } from 'lucide-react'
import { Badge, Card, Empty, PageIntro, Panel } from '../components/Ui'
import { Field, Modal, Notice, NoAccess, Select, Tabs, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useMembership } from '../data/MembershipProvider'
import { useData } from '../data/DataProvider'
import { supabase, backendInviteMail } from '../lib/backend'
import { SCOPE_TYPES, effectivePermissions, scopeLabel } from '../data/governance'
import {
  MEMBER_CATEGORIES, PRIVILEGED_ROLES, categoryById, delegationCheck, inviteState,
  inviteTone, isExternalCategory, parseEmailList, validateEmail,
} from '../data/membership'

const ACTIVE_STATES = ['awaiting-approval', 'ready', 'sent', 'failed']
const ARCHIVE_STATES = ['accepted', 'revoked', 'expired']

export default function Invitations() {
  const { t, fmt, pick, lang } = useLocale()
  const { can, me, roles, units, tree } = useGovernance()
  const { branches } = useData()
  const {
    invitations, policy, createInvitations, sendInvitation, resendInvitation,
    approveInvitation, revokeInvitation, busy, lastError,
  } = useMembership()

  const [tab, setTab] = useState('active')
  const [emails, setEmails] = useState('')
  const [category, setCategory] = useState('employee')
  const [roleId, setRoleId] = useState(policy.defaultRoleId || 'analyst')
  const [scopeType, setScopeType] = useState('tenant')
  const [scopeId, setScopeId] = useState('')
  const [expiryDays, setExpiryDays] = useState(policy.defaultExpiryDays)
  const [note, setNote] = useState('')
  const [review, setReview] = useState(false)
  const [result, setResult] = useState(null)
  const [channel, setChannel] = useState('email')
  const [delivered, setDelivered] = useState([])
  const [copied, setCopied] = useState('')
  const [rowLinks, setRowLinks] = useState({})
  const [actionMsg, setActionMsg] = useState('')

  const [confirmCancel, setConfirmCancel] = useState(null)
  const [cancelMsg, setCancelMsg] = useState(null)

  const role = roles.find((r) => r.id === roleId)
  // The owner holds everything: the member row for an owner can carry no role
  // list at all, and that must never stop them handing out a real role.
  const inviterPerms = useMemo(
    () =>
      me?.isOwner
        ? new Set((roles || []).flatMap((r) => r.permissions || []))
        : effectivePermissions(me?.roleIds, roles),
    [me, roles],
  )
  const delegation = useMemo(() => delegationCheck(inviterPerms, role?.permissions || []), [inviterPerms, role])
  const addresses = parseEmailList(emails)
  const privileged = PRIVILEGED_ROLES.includes(roleId)

  const scopeOptions = useMemo(() => {
    if (scopeType === 'region') {
      const regions = [...new Set(branches.map((b) => b.govEn))]
      return regions.map((r) => ({ value: r, label: r }))
    }
    if (scopeType === 'area') {
      const areas = [...new Set(branches.map((b) => `${b.govEn}::${b.areaEn}`))]
      return areas.map((a) => ({ value: a, label: a.split('::').join(' · ') }))
    }
    if (scopeType === 'location') return branches.map((b) => ({ value: b.id, label: pick(b, 'name') }))
    if (scopeType === 'department') {
      const deps = tree.flat.filter((n) => n.type === 'department')
      return deps.map((d) => ({ value: d.id, label: pick(d, 'name') }))
    }
    return []
  }, [scopeType, branches, tree, pick])

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
      setTimeout(() => setCopied(''), 1500)
    } catch {}
  }

  const submit = async (andSend) => {
    setResult(null)
    setDelivered([])
    setReview(false)
    setActionMsg('')
    try {
      const out = await createInvitations({ emails, category, roleIds: roleId ? [roleId] : [], scopeType, scopeId, expiryDays, note })
      setResult(out)
      if (andSend && out.created.length) {
        const rows = []
        for (const inv of out.created) {
          const res = await sendInvitation(inv, { channel })
          rows.push({ email: inv.email, ...res })
        }
        setDelivered(rows)
        const failed = rows.filter((r) => !r.ok).length
        setActionMsg(
          failed === 0
            ? (channel === 'email' ? t('inv.sentAllMail') : t('inv.sentAllLink'))
            : t('inv.sentSome', { n: fmt.num(rows.length - failed), m: fmt.num(failed) }),
        )
      }
      setEmails('')
      setNote('')
    } catch (err) {
      setActionMsg(err?.message || t('inv.createFailed'))
    }
  }

  // The message names the company the invitee is joining, taken from the tenant
  // row Postgres returns for the signed-in person, so a WhatsApp invite never
  // names another company.
  const [tenantName, setTenantName] = useState('')
  useEffect(() => {
    let live = true
    supabase
      .from('tenants')
      .select('name,name_ar')
      .limit(1)
      .then(({ data }) => {
        if (!live) return
        const row = data?.[0]
        setTenantName(row ? (lang === 'ar' ? row.name_ar || row.name : row.name) : '')
      })
    return () => {
      live = false
    }
  }, [lang])

  /**
   * One-tap WhatsApp: the button opens WhatsApp on this device with the invite
   * link and the app name already in the message, addressed to the invitee's
   * number when one has been typed for that invitation. Nothing is sent from
   * the server, so it costs nothing and needs no business number.
   */
  /**
   * A minted link is mailed from the app: the invitation email goes out from the
   * verified company sender, and the link stays on screen as the fallback.
   */
  const mailLink = async (email, link) => {
    if (!email || !link) return null
    try {
      const out = await backendInviteMail({
        email,
        link,
        company: tenantName || t('org.name'),
        inviter: me ? (lang === 'ar' ? me.nameAr : me.nameEn) : '',
        role: '',
      })
      setActionMsg(t('inv.mailSent', { email, id: out?.messageId || '—' }))
      return out
    } catch (err) {
      setActionMsg(t('inv.mailFailed', { email, code: err?.detail?.message || err?.message || '—' }))
      return null
    }
  }

  const whatsappHref = (link, phone) => {
    const digits = String(phone || '').replace(/[^0-9]/g, '')
    const text = encodeURIComponent(`${t('inv.shareText', { company: tenantName || t('org.name') })}\n${link}`)
    return digits ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`
  }

  const [phones, setPhones] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem('pvm.invPhones') || '{}') || {}
    } catch {
      return {}
    }
  })
  const setPhone = (key, value) => {
    setPhones((prev) => {
      const next = { ...prev, [key]: value }
      try {
        window.localStorage.setItem('pvm.invPhones', JSON.stringify(next))
      } catch {
        /* private browsing keeps it for this page only */
      }
      return next
    })
  }

  const doCancel = async () => {
    if (!confirmCancel) return
    const res = await revokeInvitation(confirmCancel)
    setCancelMsg(res?.ok ? { ok: true } : { ok: false })
    setConfirmCancel(null)
    setTab('active')
  }

  // Reading the invitation ledger is a view right; minting and cancelling
  // invitations is not.
  const canInvite = can('users.invite')
  if (!canInvite && !can('users.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.inviteMembers')} subtitle={t('inv.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const sorted = invitations.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const activeRows = sorted.filter((inv) => ACTIVE_STATES.includes(inviteState(inv)))
  const archiveRows = sorted.filter((inv) => ARCHIVE_STATES.includes(inviteState(inv)))
  const rows = tab === 'active' ? activeRows : archiveRows

  const stateLabel = (inv) => t(`inv.state.${inviteState(inv)}`)

  const roleNameOf = (inv) => {
    const r = roles.find((x) => x.id === ((inv.roleIds || [])[0] || inv.roleId))
    return r ? pick(r, 'name') : '—'
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.inviteMembers')} subtitle={t('inv.sub')} />

      <Notice tone="warn" className="mb-3">{t('inv.mailNote')}</Notice>

      {cancelMsg ? (
        <div
          className={`mb-3 flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2.5 ${
            cancelMsg.ok ? 'border-[rgba(14,159,110,0.25)] bg-[var(--pos-soft)]' : 'border-[rgba(194,116,10,0.2)] bg-[var(--warn-soft)]'
          }`}
          role="status"
          aria-live="polite"
        >
          <Check size={13} className={`shrink-0 mt-0.5 ${cancelMsg.ok ? 'text-[#0a7a54]' : 'hidden'}`} />
          <AlertTriangle size={13} className={`shrink-0 mt-0.5 ${cancelMsg.ok ? 'hidden' : 'text-[var(--warn)]'}`} />
          <p className={`text-[11.5px] leading-relaxed ${cancelMsg.ok ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}`}>
            {cancelMsg.ok ? t('inv.cancelledOk') : t('inv.cancelFailed')}
          </p>
          <button
            type="button"
            onClick={() => setCancelMsg(null)}
            className="ms-auto shrink-0 text-[var(--muted)] hover:text-[var(--ink)]"
            aria-label={t('common.close')}
          >
            <X size={12} />
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-3 items-start">
        <div className="space-y-3 min-w-0">
          {!canInvite ? <Notice tone="info">{t('gov.viewOnly')}</Notice> : null}
          {canInvite && (
          <Panel title={t('inv.formTitle')} hint={t('inv.formHint')}>
            <div className="space-y-3">
              <Field label={t('inv.emails')} hint={t('inv.emailsHint')}>
                <textarea
                  className="input w-full !h-auto py-2"
                  rows={3}
                  value={emails}
                  onChange={(e) => setEmails(e.target.value)}
                  placeholder="name@company.com, second@company.com"
                  dir="ltr"
                />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('inv.category')} hint={t('inv.categoryHint')}>
                  <Select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    options={MEMBER_CATEGORIES.map((c) => ({
                      value: c.id,
                      label: t(`mem.cat.${c.id}`) !== `mem.cat.${c.id}` ? t(`mem.cat.${c.id}`) : c.en,
                    }))}
                  />
                </Field>
                <Field label={t('inv.role')} hint={t('inv.roleHint')}>
                  <Select
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    options={roles
                      .filter((r) => r.status !== 'inactive')
                      .map((r) => ({ value: r.id, label: pick(r, 'name') }))}
                  />
                </Field>
                <Field label={t('inv.scopeType')}>
                  <Select
                    value={scopeType}
                    onChange={(e) => {
                      setScopeType(e.target.value)
                      setScopeId('')
                    }}
                    options={SCOPE_TYPES.map((s) => ({ value: s.id, label: t(s.labelKey) }))}
                  />
                </Field>
                {scopeOptions.length ? (
                  <Field label={t('inv.scope')}>
                    <Select value={scopeId} onChange={(e) => setScopeId(e.target.value)} options={[{ value: '', label: '—' }, ...scopeOptions]} />
                  </Field>
                ) : null}
                <Field label={t('inv.expiry')} hint={t('inv.expiryHint')}>
                  <TextInput type="number" min="1" max="90" value={expiryDays} onChange={(e) => setExpiryDays(e.target.value)} />
                </Field>
              </div>

              <Field label={t('inv.note')} hint={t('inv.noteHint')}>
                <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('inv.notePlaceholder')} />
              </Field>

              <Field label={t('inv.channel')} hint={channel === 'email' ? t('inv.channelEmailHint') : t('inv.channelLinkHint')}>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'email', label: t('inv.channelEmail'), icon: Mail },
                    { id: 'link', label: t('inv.channelLink'), icon: Link2 },
                  ].map((opt) => {
                    const Icon = opt.icon
                    const on = channel === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChannel(opt.id)}
                        className={`btn !h-8 ${on ? 'btn-teal' : ''}`}
                        aria-pressed={on}
                      >
                        <Icon size={12} />
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </Field>

              {!delegation.ok ? (
                <Notice tone="warn">
                  {t('inv.delegationBlock', { n: fmt.num(delegation.blocked.length), list: delegation.blocked.slice(0, 4).join(', ') })}
                </Notice>
              ) : null}
              {privileged && policy.requireApprovalForPrivileged ? (
                <Notice tone="warn">{t('inv.privileged')}</Notice>
              ) : null}
              {isExternalCategory(category) && !policy.allowExternal ? (
                <Notice tone="warn">{t('inv.externalDisabled')}</Notice>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  className="btn btn-teal"
                  disabled={!addresses.length || !delegation.ok || busy}
                  onClick={() => setReview(true)}
                >
                  <UserPlus size={13} />
                  {t('inv.review')}
                </button>
                <span className="text-[11px] text-[var(--muted)] num">
                  {t('inv.recipients', { n: fmt.num(addresses.filter((a) => validateEmail(a)).length) })}
                </span>
              </div>
            </div>
          </Panel>
          )}

          {actionMsg ? <Notice className="mb-0">{actionMsg}</Notice> : null}

          {delivered.length ? (
            <Card className="p-3.5 border-[rgba(20,184,166,0.35)] bg-[var(--teal-soft)]">
              <div className="flex items-start gap-2 mb-2">
                <Send size={14} className="text-[#0d7d72] shrink-0 mt-0.5" />
                <p className="text-[11.5px] text-[#0d7d72] leading-relaxed">
                  {delivered.some((d) => d.link) ? t('inv.linkOnce') : t('inv.mailSentNote')}
                </p>
              </div>
              <div className="space-y-1.5">
                {delivered.map((row) => (
                  <div key={row.email} className="rounded-[var(--radius-sm)] bg-white border border-[var(--line)] px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--ink)] truncate flex-1" dir="ltr">
                        {row.email}
                      </span>
                      <Badge tone={row.ok ? 'info' : 'warn'}>{row.ok ? t('inv.state.sent') : t('inv.state.failed')}</Badge>
                      <span className="text-[10px] text-[var(--muted)]">{row.channel === 'link' ? t('inv.channelLink') : t('inv.channelEmail')}</span>
                    </div>
                    {row.link ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <button type="button" className="btn !h-6 !text-[10px]" onClick={() => copy(row.link)}>
                          {copied === row.link ? <Check size={10} /> : <Copy size={10} />}
                          {t('inv.copyLink')}
                        </button>
                        <input
                          value={phones[row.email] || ''}
                          onChange={(e) => setPhone(row.email, e.target.value)}
                          placeholder={t('inv.phonePlaceholder')}
                          aria-label={t('inv.phoneLabel')}
                          dir="ltr"
                          inputMode="tel"
                          className="h-6 w-28 rounded-md border border-[var(--line)] bg-white px-1.5 text-[10.5px] text-[var(--ink)]"
                        />
                        <a
                          className="btn btn-teal !h-6 !text-[10px]"
                          href={whatsappHref(row.link, phones[row.email])}
                          target="_blank"
                          rel="noreferrer"
                          title={t('inv.openWhatsappHint')}
                        >
                          <MessageCircle size={10} />
                          {t('inv.openWhatsapp')}
                        </a>
                        <p className="w-full text-[9.5px] leading-relaxed text-[var(--muted)]">{t('inv.openWhatsappHint')}</p>
                        <code className="block w-full text-[9.5px] text-[var(--ink)] break-all whitespace-pre-wrap select-all leading-relaxed" dir="ltr">
                          {row.link}
                        </code>
                      </div>
                    ) : null}
                    {!row.ok ? (
                      <p className="text-[10px] text-[var(--warn)] mt-1" dir="auto">
                        {row.reason || row.code}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <Panel
            title={t('inv.listTitle')}
            hint={tab === 'active' ? t('inv.listHint') : t('inv.archiveHint')}
            bodyClass="!p-0"
            action={
              <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: 'active', label: t('inv.tabActive'), count: activeRows.length },
                  { id: 'archive', label: t('inv.tabArchive'), count: archiveRows.length },
                ]}
                className="border-b-0"
              />
            }
          >
            {rows.length === 0 ? (
              <Empty title={tab === 'active' ? t('inv.noInvites') : t('inv.archiveEmpty')} hint={tab === 'active' ? t('inv.noInvitesHint') : t('inv.archiveEmptyHint')} />
            ) : (
              <div className="tbl-scroll">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t('inv.colEmail')}</th>
                      <th className="hidden md:table-cell">{t('inv.colRole')}</th>
                      <th className="hidden lg:table-cell">{t('inv.colScope')}</th>
                      <th className="hidden md:table-cell">{t('inv.colChannel')}</th>
                      <th>{t('inv.colState')}</th>
                      <th className="hidden md:table-cell">{tab === 'active' ? t('inv.colExpires') : t('inv.colClosed')}</th>
                      <th>{t('inv.colActions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((inv) => {
                      const state = inviteState(inv)
                      return (
                        <tr key={inv.id}>
                          <td>
                            <div className="text-[11.5px] font-medium text-[var(--navy)] truncate max-w-[210px]" dir="ltr">
                              {inv.email}
                            </div>
                            <div className="text-[10px] text-[var(--muted)]">
                              {t(`mem.cat.${inv.category}`) !== `mem.cat.${inv.category}` ? t(`mem.cat.${inv.category}`) : categoryById(inv.category)?.en || inv.category}
                            </div>
                          </td>
                          <td className="hidden md:table-cell text-[11px]">{roleNameOf(inv)}</td>
                          <td className="hidden lg:table-cell text-[11px] text-[var(--muted)]">
                            {inv.scopeType === 'tenant' ? t('scope.tenant') : `${inv.scopeType} · ${inv.scopeId}`}
                          </td>
                          <td className="hidden md:table-cell text-[10.5px] text-[var(--muted)]">
                            {inv.channel === 'link' ? t('inv.channelLink') : inv.channel === 'email' ? t('inv.channelEmail') : '—'}
                          </td>
                          <td>
                            <Badge tone={inviteTone(state)}>{stateLabel(inv)}</Badge>
                            {inv.openedAt && state === 'sent' ? (
                              <div className="text-[9.5px] text-[var(--muted)] mt-0.5">{t('inv.openedAt', { d: fmt.dateLabel(inv.openedAt) })}</div>
                            ) : null}
                            {inv.lastErrorCode ? (
                              <div className="text-[9.5px] text-[var(--warn)] mt-0.5" dir="ltr">
                                {inv.lastErrorCode}
                              </div>
                            ) : null}
                            {rowLinks[inv.email] ? (
                              <div className="mt-1.5 space-y-1">
                                <button type="button" className="btn !h-6 !text-[10px]" onClick={() => copy(rowLinks[inv.email])}>
                                  {copied === rowLinks[inv.email] ? <Check size={10} /> : <Copy size={10} />}
                                  {t('inv.copyLink')}
                                </button>
                                <code className="block w-full text-[9.5px] text-[var(--ink)] break-all whitespace-pre-wrap select-all leading-relaxed" dir="ltr">{rowLinks[inv.email]}</code>
                                <p className="text-[9.5px] text-[var(--muted)] leading-relaxed">{t('inv.linkOnceRow')}</p>
                              </div>
                            ) : null}
                          </td>
                          <td className="hidden md:table-cell text-[11px] num text-[var(--muted)]">
                            {tab === 'active' ? fmt.dateLabel(inv.expiresAt) : fmt.dateLabel(inv.cancelledAt || inv.revokedAt || inv.acceptedAt || inv.expiresAt)}
                          </td>
                          <td>
                            <div className="flex flex-wrap items-center gap-1">
                              {tab === 'archive' ? (
                                <span className="text-[10.5px] text-[var(--muted)]">{t(`inv.state.${state}`)}</span>
                              ) : (
                                <>
                                  {state === 'awaiting-approval' && can('governance.review') ? (
                                    <button type="button" className="btn !h-6 !text-[10px]" onClick={() => approveInvitation(inv)}>
                                      {t('inv.approve')}
                                    </button>
                                  ) : null}
                                  {state === 'ready' || state === 'failed' ? (
                                    <button
                                      type="button"
                                      className="btn !h-6 !text-[10px]"
                                      onClick={async () => {
                                        const res = await sendInvitation(inv, { channel })
                                        setActionMsg(`${inv.email}: ${res?.ok ? t('inv.delivered') : t(`inv.err.${res?.code || 'generic'}`) !== `inv.err.${res?.code || 'generic'}` ? t(`inv.err.${res?.code || 'generic'}`) : res?.reason || t('inv.notDelivered')}`)
                                        if (res?.link) setDelivered([{ email: inv.email, ...res }])
                                      }}
                                    >
                                      <Send size={10} />
                                      {t('inv.send')}
                                    </button>
                                  ) : null}
                                  {['ready', 'failed', 'sent', 'opened'].includes(state) ? (
                                    <button
                                      type="button"
                                      className="btn !h-6 !text-[10px]"
                                      onClick={async () => {
                                        const res = await resendInvitation(inv, 'link')
                                        if (res?.ok && res.link) {
                                          setRowLinks((prev) => ({ ...prev, [inv.email]: res.link }))
                                          setActionMsg(`${inv.email}: ${t('inv.linkReady')}`)
                                        } else {
                                          setActionMsg(
                                            t(`inv.err.${res?.code || 'generic'}`) !== `inv.err.${res?.code || 'generic'}`
                                              ? t(`inv.err.${res?.code || 'generic'}`, { n: fmt.num(res?.limit || res?.minutes || 0) })
                                              : t('inv.notDelivered'),
                                          )
                                        }
                                      }}
                                    >
                                      <Link2 size={10} />
                                      {t('inv.linkAction')}
                                    </button>
                                  ) : null}
                                  {state === 'sent' || state === 'opened' ? (
                                    <>
                                      <button
                                        type="button"
                                        className="btn !h-6 !text-[10px]"
                                        onClick={async () => {
                                          const res = await resendInvitation(inv, 'email')
                                          setActionMsg(
                                            res.ok
                                              ? `${inv.email}: ${t('inv.resentMail')}`
                                              : t(`inv.err.${res.code || 'generic'}`) !== `inv.err.${res.code || 'generic'}`
                                                ? t(`inv.err.${res.code || 'generic'}`, { n: fmt.num(res.limit || res.minutes || 0) })
                                                : t('inv.notDelivered'),
                                          )
                                        }}
                                      >
                                        <RotateCw size={10} />
                                        {t('inv.resend')}
                                      </button>
                                      <button
                                        type="button"
                                        className="btn !h-6 !text-[10px]"
                                        onClick={async () => {
                                          const res = await resendInvitation(inv, 'link')
                                          if (res.ok && res.link) {
                                            mailLink(inv.email, res.link)
                                            setDelivered([{ email: inv.email, ok: true, channel: 'link', link: res.link, state: 'sent' }])
                                            setActionMsg(`${inv.email}: ${t('inv.linkReady')}`)
                                          } else {
                                            setActionMsg(t(`inv.err.${res.code || 'generic'}`) !== `inv.err.${res.code || 'generic'}` ? t(`inv.err.${res.code || 'generic'}`, { n: fmt.num(res.limit || res.minutes || 0) }) : t('inv.notDelivered'))
                                          }
                                        }}
                                      >
                                        <MessageCircle size={10} />
                                        {t('inv.shareWhatsApp')}
                                      </button>
                                    </>
                                  ) : null}
                                  {canInvite && (
                                  <button
                                    type="button"
                                    className="btn !h-6 !text-[10px] !text-[var(--neg)]"
                                    onClick={() => setConfirmCancel(inv)}
                                  >
                                    <X size={10} />
                                    {t('inv.cancel')}
                                  </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-4 py-2.5 border-t border-[var(--line)] text-[10.5px] text-[var(--muted)] leading-relaxed">
              {t('inv.historyNote')}
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <KeyRound size={13} className="text-[var(--teal)]" />
              <span className="text-[12px] font-semibold text-[var(--navy)]">{t('inv.flowTitle')}</span>
            </div>
            <ol className="space-y-1.5 text-[10.5px] text-[var(--muted)] leading-relaxed list-decimal ms-4">
              <li>{t('inv.flow1')}</li>
              <li>{t('inv.flow2')}</li>
              <li>{t('inv.flow3')}</li>
            </ol>
            <p className="text-[10px] text-[var(--muted)] mt-2 leading-relaxed border-t border-[var(--line)] pt-2">{t('inv.flowFoot')}</p>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('inv.previewTitle')}</div>
            <dl className="text-[11px] divide-y divide-[#eef2f6]">
              {[
                [t('inv.category'), t(`mem.cat.${category}`) !== `mem.cat.${category}` ? t(`mem.cat.${category}`) : category],
                [t('inv.role'), role ? pick(role, 'name') : '—'],
                [t('inv.permissions'), fmt.num((role?.permissions || []).length)],
                [t('inv.scope'), scopeType === 'tenant' ? t('scope.tenant') : `${scopeType} · ${scopeId || '—'}`],
                [t('inv.expiry'), t('inv.days', { n: fmt.num(expiryDays) })],
                [t('inv.approval'), privileged && policy.requireApprovalForPrivileged ? t('inv.required') : t('inv.notRequired')],
                [t('inv.guestExport'), isExternalCategory(category) ? (policy.guestExport ? t('common.on') : t('common.off')) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 py-1.5">
                  <dt className="text-[var(--muted)]">{k}</dt>
                  <dd className="text-[var(--navy)] font-medium text-end">{v}</dd>
                </div>
              ))}
            </dl>
            {!delegation.ok ? (
              <p className="text-[10.5px] text-[var(--warn)] mt-2 leading-relaxed">
                <AlertTriangle size={10} className="inline me-1" />
                {t('inv.delegationShort', { n: fmt.num(delegation.blocked.length) })}
              </p>
            ) : null}
          </Card>

          <Card className="p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <Mail size={13} className="text-[var(--teal)]" />
              <span className="text-[12px] font-semibold text-[var(--navy)]">{t('inv.policyTitle')}</span>
            </div>
            <ul className="space-y-1.5 text-[10.5px] text-[var(--muted)] leading-relaxed">
              <li>{t('inv.policy1')}</li>
              <li>{t('inv.policy2', { n: fmt.num(policy.defaultExpiryDays) })}</li>
              <li>{policy.requireApprovalForPrivileged ? t('inv.policy3') : t('inv.policy3off')}</li>
              <li>{policy.domainAllowlist.length ? t('inv.policy4', { list: policy.domainAllowlist.join(', ') }) : t('inv.policy4off')}</li>
            </ul>
            <a href="#/admin/access" className="mt-2.5 pt-2.5 border-t border-[var(--line)] inline-block text-[11.5px] font-medium text-[var(--navy)] hover:underline">
              {t('inv.toPolicy')}
            </a>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(confirmCancel)}
        onClose={() => setConfirmCancel(null)}
        title={t('inv.cancelTitle')}
        subtitle={t('inv.cancelSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setConfirmCancel(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={doCancel}>
              {t('inv.cancelConfirm')}
            </button>
          </>
        }
      >
        <div className="flex items-start gap-2">
          <AlertTriangle size={15} className="text-[var(--warn)] shrink-0 mt-0.5" />
          <p className="text-[11.5px] text-[var(--ink-soft)] leading-relaxed">{t('inv.cancelBody')}</p>
        </div>
        {confirmCancel ? (
          <div className="mt-3 rounded-[var(--radius-sm)] border border-[var(--line)] p-2.5">
            <div className="text-[11px] text-[var(--navy)] font-medium" dir="ltr">
              {confirmCancel.email}
            </div>
            <div className="text-[10.5px] text-[var(--muted)] mt-0.5">{roleNameOf(confirmCancel)}</div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={review}
        onClose={() => setReview(false)}
        title={t('inv.reviewTitle')}
        subtitle={t('inv.reviewSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setReview(false)}>
              {t('common.close')}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => submit(false)}>
              {t('inv.createOnly')}
            </button>
            <button type="button" className="btn btn-teal" disabled={busy} onClick={() => submit(true)}>
              <Send size={12} />
              {t('inv.createSend')}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5">
            <div className="kicker mb-1">{t('inv.recipients', { n: fmt.num(addresses.length) })}</div>
            <ul className="text-[11.5px] text-[var(--ink)] space-y-0.5" dir="ltr">
              {addresses.map((a) => {
                const ok = validateEmail(a)
                return (
                  <li key={a} className={ok ? '' : 'text-[var(--neg)]'}>
                    {a} {ok ? '' : `· ${t('inv.invalid')}`}
                  </li>
                )
              })}
            </ul>
          </div>
          <dl className="text-[11.5px] divide-y divide-[#eef2f6]">
            {[
              [t('inv.category'), t(`mem.cat.${category}`) !== `mem.cat.${category}` ? t(`mem.cat.${category}`) : category],
              [t('inv.role'), role ? pick(role, 'name') : '—'],
              [t('inv.scope'), scopeType === 'tenant' ? t('scope.tenant') : scopeLabel({ scopeType, scopeId }, branches, units, t)],
              [t('inv.expiry'), t('inv.days', { n: fmt.num(expiryDays) })],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2 py-1.5">
                <dt className="text-[var(--muted)]">{k}</dt>
                <dd className="text-[var(--navy)] font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <div className="kicker mb-1">{t('inv.permissions')}</div>
            <div className="flex flex-wrap gap-1">
              {(role?.permissions || []).map((p) => (
                <span key={p} className="badge badge-neutral">
                  {p}
                </span>
              ))}
            </div>
          </div>
          {privileged && policy.requireApprovalForPrivileged ? <Notice tone="warn">{t('inv.privileged')}</Notice> : null}
          <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('inv.reviewNote')}</p>
        </div>
      </Modal>

      {result && result.blocked?.length ? (
        <Notice tone="warn" className="mt-3">
          {result.blocked.map((b) => `${b.email}: ${b.reason}`).join(' · ')}
        </Notice>
      ) : null}
    </div>
  )
}
