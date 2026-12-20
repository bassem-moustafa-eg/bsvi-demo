import React, { useEffect, useMemo, useState } from 'react'
import { Copy, Check, Link2, Lock, MessageCircle, RefreshCw, ShieldOff, Trash2, Users } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { PrintButton, PrintHead, usePrintMeta, useTenantName } from '../components/Print'
import { useGovernance } from '../data/GovernanceProvider'
import { supabase, backendEnabled, backendTenantId } from '../lib/backend'
import { guestLinkFor, newGuestToken } from '../lib/guest'

const DURATIONS = [
  { id: '1', days: 1 },
  { id: '7', days: 7 },
  { id: '30', days: 30 },
]

const statusOf = (row) => {
  if (row.revoked) return 'revoked'
  if (new Date(row.expires_at).getTime() < Date.now()) return 'expired'
  return 'live'
}

const statusTone = { live: 'pos', expired: 'warn', revoked: 'neg' }

export default function InvestorLinks() {
  const { t, fmt, pick, lang } = useLocale()
  const { can, me, logEvent } = useGovernance()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState('7')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(null)
  const [justMade, setJustMade] = useState(null)

  // Reading the list of investor links is a view right; minting, copying and
  // revoking them is not.
  const canManage = can('users.invite') || can('configuration.edit')
  const allowed = canManage || can('users.view') || can('governance.view')

  const load = async () => {
    if (!backendEnabled) {
      setLoading(false)
      return
    }
    const { data, error: err } = await supabase
      .from('guest_links')
      .select('id, token, label, created_at, expires_at, revoked, revoked_at, opens, last_opened')
      .order('created_at', { ascending: false })
    if (err) setError(err.message)
    else setRows(data || [])
    setLoading(false)
  }

  useEffect(() => {
    if (allowed) load()
  }, [allowed])

  const live = useMemo(() => rows.filter((r) => statusOf(r) === 'live'), [rows])

  const create = async () => {
    setBusy(true)
    setError(null)
    const token = newGuestToken()
    const chosen = DURATIONS.find((d) => d.id === days) || DURATIONS[1]
    const expires = new Date(Date.now() + chosen.days * 86400000)
    const id = `gl-${Date.now().toString(36)}`
    const { error: err } = await supabase.from('guest_links').insert({
      id,
      token,
      label: label.trim().slice(0, 60) || null,
      expires_at: expires.toISOString(),
      created_by: me?.email || '',
      // A link belongs to the company that issued it: the read policy requires
      // the reader's tenant to match, so the tenant is written with the row.
      tenant_id: await backendTenantId(),
    })
    if (err) {
      setError(err.message)
      setBusy(false)
      return
    }
    await logEvent({
      action: 'guest_link.created',
      resourceType: 'guest_link',
      resourceId: id,
      detail: `${chosen.days} day link${label.trim() ? ` · ${label.trim()}` : ''}`,
    })
    setJustMade({ id, token })
    setLabel('')
    await load()
    setBusy(false)
  }

  const revoke = async (row) => {
    setBusy(true)
    setError(null)
    const { error: err } = await supabase
      .from('guest_links')
      .update({ revoked: true, revoked_at: new Date().toISOString() })
      .eq('id', row.id)
    if (err) setError(err.message)
    else {
      await logEvent({
        action: 'guest_link.revoked',
        resourceType: 'guest_link',
        resourceId: row.id,
        detail: 'link revoked',
      })
      await load()
    }
    setBusy(false)
  }

  const copy = async (token) => {
    try {
      await navigator.clipboard.writeText(guestLinkFor(token))
      setCopied(token)
      setTimeout(() => setCopied(null), 2200)
    } catch {
      setError(t('il.copyFailed'))
    }
  }

  const shareText = (token) => {
    const link = guestLinkFor(token)
    return lang === 'ar'
      ? `ده لينك نسخة العرض من التطبيق. بيفتح على طول من غير يوزر ولا باسورد، للقراءة فقط.\n${link}`
      : `Here is the demo link. It opens straight away, no login needed, read only.\n${link}`
  }

  const whatsappHref = (token) => `https://wa.me/?text=${encodeURIComponent(shareText(token))}`

  // The investor register prints as a record: company, the register, and the
  // date it was produced, so a printed copy says which links were live then.
  const printTenant = useTenantName()
  const printSource = `${t('il.liveLinks')}: ${fmt.num(live.length)} · ${t('il.totalLinks')}: ${fmt.num(rows.length)}`
  usePrintMeta({ head: `${printTenant} · ${t('nav.investorLinks')}`, period: '', source: printSource })

  if (!allowed) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.investorLinks')} subtitle={t('il.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.investorLinks')} subtitle={t('il.sub')}>
        <PrintButton />
      </PageIntro>

      <PrintHead tenant={printTenant} title={t('nav.investorLinks')} source={printSource} />

      <div className="flex items-start gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 mb-3">
        <Lock size={13} className="text-[var(--muted)] mt-0.5 shrink-0" />
        <p className="text-[11px] text-[var(--muted)] leading-snug">{t('il.note')}</p>
      </div>

      {error && (
        <div className="mb-3">
          <Notice tone="neg">{error}</Notice>
        </div>
      )}

      <Grid cols={3}>
        <Kpi label={t('il.liveLinks')} value={fmt.num(live.length)} tone={live.length ? 'pos' : 'neutral'} hint={t('il.liveHint')} />
        <Kpi label={t('il.totalLinks')} value={fmt.num(rows.length)} tone="teal" />
        <Kpi label={t('il.opens')} value={fmt.num(rows.reduce((n, r) => n + (r.opens || 0), 0))} tone="info" hint={t('il.opensHint')} />
      </Grid>

      <div className="mt-3">
        {!canManage ? <Notice tone="info">{t('gov.viewOnly')}</Notice> : null}
        {canManage && (
        <Panel title={t('il.create')} hint={t('il.createSub')}>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[180px]">
              <span className="block text-[10.5px] font-medium text-[var(--ink-soft)] mb-1">{t('il.label')}</span>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={t('il.labelPlaceholder')}
                maxLength={60}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px] text-[var(--ink)] outline-none focus:border-[var(--teal)]"
              />
            </label>
            <div>
              <span className="block text-[10.5px] font-medium text-[var(--ink-soft)] mb-1">{t('il.duration')}</span>
              <Segmented
                value={days}
                onChange={setDays}
                options={DURATIONS.map((d) => ({ value: d.id, label: t(`il.days.${d.id}`) }))}
              />
            </div>
            <button type="button" className="btn btn-primary !h-8" onClick={create} disabled={busy}>
              <Link2 size={13} />
              {busy ? t('common.saving') : t('il.createBtn')}
            </button>
          </div>

          {justMade && (
            <div className="mt-3 rounded-md border border-[var(--teal)] bg-[var(--teal-soft)] p-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink)]">
                <Check size={12} className="text-[var(--pos)]" />
                {t('il.justMade')}
              </div>
              <code className="mt-1.5 block break-all text-[10.5px] text-[var(--ink-soft)]" dir="ltr">
                {guestLinkFor(justMade.token)}
              </code>
              <div className="flex flex-wrap gap-2 mt-2">
                <button type="button" className="btn !h-7 !text-[11px]" onClick={() => copy(justMade.token)}>
                  <Copy size={11} />
                  {copied === justMade.token ? t('il.copied') : t('il.copy')}
                </button>
                <a className="btn btn-primary !h-7 !text-[11px]" href={whatsappHref(justMade.token)} target="_blank" rel="noreferrer">
                  <MessageCircle size={11} />
                  {t('il.whatsapp')}
                </a>
              </div>
            </div>
          )}
        </Panel>
        )}
      </div>

      <div className="mt-3">
        <Panel title={t('il.list')} hint={t('il.listSub')}>
          {loading ? (
            <Empty title={t('common.loading')} />
          ) : rows.length === 0 ? (
            <Empty title={t('il.empty')} />
          ) : (
            <div className="space-y-2">
              {rows.map((row) => {
                const status = statusOf(row)
                return (
                  <div key={row.id} className="rounded-md border border-[var(--line)] p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={statusTone[status]}>{t(`il.status.${status}`)}</Badge>
                      <span className="text-[11.5px] font-medium text-[var(--ink)]">
                        {row.label || t('il.untitled')}
                      </span>
                      <span className="text-[10px] text-[var(--muted)] num">
                        {t('il.createdOn')} {fmt.dateLabel(row.created_at)}
                      </span>
                      <span className="text-[10px] text-[var(--muted)] num">
                        {t('il.expiresOn')} {fmt.dateLabel(row.expires_at)}
                      </span>
                      <span className="text-[10px] text-[var(--muted)] num">
                        {t('il.openedTimes', { n: row.opens || 0 })}
                      </span>
                      <div className="ms-auto flex items-center gap-1.5">
                        {status === 'live' && canManage && (
                          <>
                            <button type="button" className="btn !h-7 !text-[11px]" onClick={() => copy(row.token)}>
                              <Copy size={11} />
                              {copied === row.token ? t('il.copied') : t('il.copy')}
                            </button>
                            <a
                              className="btn !h-7 !text-[11px]"
                              href={whatsappHref(row.token)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <MessageCircle size={11} />
                              {t('il.whatsapp')}
                            </a>
                            <button
                              type="button"
                              className="btn !h-7 !text-[11px] !text-[#b91c1c]"
                              onClick={() => revoke(row)}
                              disabled={busy}
                            >
                              <ShieldOff size={11} />
                              {t('il.revoke')}
                            </button>
                          </>
                        )}
                        {status !== 'live' && (
                          <span className="text-[10px] text-[var(--muted)]">
                            {status === 'revoked' && row.revoked_at
                              ? `${t('il.revokedOn')} ${fmt.dateLabel(row.revoked_at)}`
                              : t('il.deadHint')}
                          </span>
                        )}
                      </div>
                    </div>
                    <code className="mt-1 block break-all text-[9.5px] text-[var(--muted)]" dir="ltr">
                      {guestLinkFor(row.token)}
                    </code>
                  </div>
                )
              })}
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card className="p-3">
          <div className="flex items-center gap-1.5 mb-1">
            <Users size={12} className="text-[var(--teal)]" />
            <h3 className="text-[11.5px] font-semibold text-[var(--navy)]">{t('il.guestSees')}</h3>
          </div>
          <ul className="text-[11px] text-[var(--ink-soft)] space-y-1 list-disc ms-4">
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>{t(`il.sees.${n}`)}</li>
            ))}
          </ul>
        </Card>
        <Card className="p-3">
          <div className="flex items-center gap-1.5 mb-1">
            <ShieldOff size={12} className="text-[#b91c1c]" />
            <h3 className="text-[11.5px] font-semibold text-[var(--navy)]">{t('il.guestCannot')}</h3>
          </div>
          <ul className="text-[11px] text-[var(--ink-soft)] space-y-1 list-disc ms-4">
            {[1, 2, 3].map((n) => (
              <li key={n}>{t(`il.cannot.${n}`)}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
