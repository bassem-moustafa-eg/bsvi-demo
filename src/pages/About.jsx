import React, { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Info, ShieldCheck } from 'lucide-react'
import { Badge, Card, PageIntro, Panel } from '../components/Ui'
import { Field, Notice, Select, TextInput } from '../components/GovUi'
import { BsviLockup, BsviMark, ProductSignature, BSVI_NAVY, BSVI_TEAL, bsviSvg } from '../components/CompanyBrand'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { COMPANY_FIELDS, readCompany } from '../data/company'

const ASSETS = [
  { id: 'horizontal', labelKey: 'brand.asset.horizontal' },
  { id: 'symbol', labelKey: 'brand.asset.symbol' },
  { id: 'mono', labelKey: 'brand.asset.mono' },
  { id: 'product', labelKey: 'brand.asset.product' },
]

export default function About() {
  const { t, lang, setLang, pick } = useLocale()
  const { can, platformCan, me, isAppOwner, logEvent } = useGovernance()
  const identityQ = useLiveShared('company_identity')
  const stored = (identityQ.data || []).find((r) => r.id === 'main') || null
  const company = useMemo(() => readCompany(stored), [stored])

  const mayEdit = can('configuration.edit') || platformCan('platform.config.edit') || isAppOwner

  const [draft, setDraft] = useState(company)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [copied, setCopied] = useState('')

  useEffect(() => {
    setDraft(company)
  }, [company])

  const save = async () => {
    setBusy(true)
    setMsg(null)
    try {
      const payload = { id: 'main', updatedAt: new Date().toISOString() }
      COMPANY_FIELDS.forEach((key) => {
        payload[key] = draft[key] ?? ''
      })
      if (stored) await db.updateShared('company_identity', 'main', payload)
      else await db.upsertShared('company_identity', payload, 'main', { visibleTo: 'public', writableBy: 'anyone' })
      await logEvent({
        action: 'company.identity_updated',
        resourceType: 'company_identity',
        resourceId: 'main',
        target: payload.companyNameEn,
        detail: `product ${payload.productName}; default language ${payload.defaultLanguage}`,
      })
      identityQ.refetch?.()
      setMsg({ ok: true })
    } catch (err) {
      setMsg({ ok: false, text: err?.say || t('gov.writeBlocked') })
    } finally {
      setBusy(false)
    }
  }

  const copy = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(id)
      setTimeout(() => setCopied(''), 1600)
    } catch {
      setMsg({ ok: false, text: t('brand.copyFailed') })
    }
  }

  const notProvided = t('brand.notProvided')

  return (
    <div className="rise">
      <PageIntro title={t('brand.title')} subtitle={t('brand.sub')} />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-3 items-start">
        <div className="space-y-3 min-w-0">
          <Card className="p-5 md:p-7 relative overflow-hidden">
            <div
              aria-hidden
              className="absolute inset-0 opacity-[0.06] pointer-events-none"
              style={{ background: `radial-gradient(560px 220px at 12% 0%, ${BSVI_TEAL}, transparent 70%)` }}
            />
            <div className="relative flex flex-col md:flex-row md:items-center gap-5 md:gap-8">
              <BsviMark size={64} />
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  {t('brand.developer')}
                </div>
                <h2 className="text-[24px] md:text-[28px] font-semibold tracking-tight text-[var(--navy)] leading-tight mt-1">
                  {lang === 'ar' ? company.companyNameAr : company.companyNameEn}
                </h2>
                <p className="text-[12.5px] text-[var(--muted)] mt-1.5 leading-relaxed max-w-xl">
                  {lang === 'ar' ? company.taglineAr : company.taglineEn}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge tone="teal">{pick({ aEn: company.signatureEn, aAr: company.signatureAr }, 'a')}</Badge>
                  <span className="text-[11px] text-[var(--muted)]">
                    {company.productName} — {lang === 'ar' ? company.productFullAr : company.productFullEn}
                  </span>
                </div>
              </div>
            </div>
            <p className="relative text-[11px] text-[var(--muted)] mt-5 pt-4 border-t border-[var(--line)] leading-relaxed">
              {t('brand.claimNote')}
            </p>
          </Card>

          <Panel title={t('brand.assetsTitle')} hint={t('brand.assetsHint')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ASSETS.map((asset) => (
                <div key={asset.id} className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3 bg-[var(--surface-2)]">
                  <div className="h-[52px] flex items-center justify-center rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--line)] mb-2 overflow-hidden">
                    <AssetPreview kind={asset.id} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[var(--ink)]">{t(asset.labelKey)}</span>
                    <button
                      type="button"
                      className="btn !h-6 !text-[10px]"
                      onClick={() => copy(bsviSvg(asset.id, { size: 256 }), asset.id)}
                    >
                      {copied === asset.id ? <Check size={10} /> : <Copy size={10} />}
                      {copied === asset.id ? t('brand.copied') : t('brand.copySvg')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <Notice className="mt-3">{t('brand.iconNote')}</Notice>
          </Panel>

          <Panel title={t('brand.rulesTitle')} hint={t('brand.rulesHint')}>
            <ul className="space-y-2 text-[11.5px] text-[var(--ink-soft)] leading-relaxed">
              <li className="flex gap-2">
                <Info size={12} className="text-[var(--teal)] shrink-0 mt-0.5" />
                {t('brand.rule1')}
              </li>
              <li className="flex gap-2">
                <Info size={12} className="text-[var(--teal)] shrink-0 mt-0.5" />
                {t('brand.rule2')}
              </li>
              <li className="flex gap-2">
                <ShieldCheck size={12} className="text-[var(--teal)] shrink-0 mt-0.5" />
                {t('brand.rule3')}
              </li>
            </ul>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              {[
                ['#10243A', t('brand.c.navy')],
                ['#183651', t('brand.c.darkBlue')],
                ['#14B8A6', t('brand.c.teal')],
                ['#F5F7FA', t('brand.c.bg')],
              ].map(([hex, label]) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => copy(hex, hex)}
                  className="rounded-[var(--radius-sm)] border border-[var(--line)] overflow-hidden text-start hover:border-[var(--line-strong)]"
                >
                  <span className="block h-8" style={{ background: hex }} />
                  <span className="block px-2 py-1.5">
                    <span className="block text-[10px] text-[var(--muted)]">{label}</span>
                    <span className="block text-[10.5px] font-medium text-[var(--ink)] num" dir="ltr">
                      {hex}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-2.5">{t('brand.typography')}</p>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel title={t('brand.identityTitle')} hint={t('brand.identityHint')}>
            {!mayEdit ? (
              <div className="text-[11.5px] text-[var(--muted)] leading-relaxed">
                {t('brand.identityReadOnly', { role: me ? pick(me, 'name') : '—' })}
                <dl className="mt-2 divide-y divide-[#eef2f6] text-[11px]">
                  {[
                    [t('brand.f.company'), company.companyNameEn],
                    [t('brand.f.product'), `${company.productName} — ${company.productFullEn}`],
                    [t('brand.f.support'), company.supportEmail || notProvided],
                    [t('brand.f.website'), company.website || notProvided],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2 py-1.5">
                      <dt className="text-[var(--muted)]">{k}</dt>
                      <dd className="text-[var(--ink)] font-medium text-end truncate max-w-[170px]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <div className="space-y-2.5">
                <Field label={t('brand.f.company')}>
                  <div className="grid grid-cols-2 gap-2">
                    <TextInput value={draft.companyNameEn} onChange={(e) => setDraft({ ...draft, companyNameEn: e.target.value })} dir="ltr" aria-label="Company name (English)" />
                    <TextInput value={draft.companyNameAr} onChange={(e) => setDraft({ ...draft, companyNameAr: e.target.value })} dir="rtl" aria-label="اسم الشركة" />
                  </div>
                </Field>
                <Field label={t('brand.f.tagline')}>
                  <div className="space-y-2">
                    <TextInput value={draft.taglineEn} onChange={(e) => setDraft({ ...draft, taglineEn: e.target.value })} dir="ltr" />
                    <TextInput value={draft.taglineAr} onChange={(e) => setDraft({ ...draft, taglineAr: e.target.value })} dir="rtl" />
                  </div>
                </Field>
                <Field label={t('brand.f.signature')}>
                  <div className="grid grid-cols-2 gap-2">
                    <TextInput value={draft.signatureEn} onChange={(e) => setDraft({ ...draft, signatureEn: e.target.value })} dir="ltr" />
                    <TextInput value={draft.signatureAr} onChange={(e) => setDraft({ ...draft, signatureAr: e.target.value })} dir="rtl" />
                  </div>
                </Field>
                <Field label={t('brand.f.support')} hint={t('brand.f.contactHint')}>
                  <TextInput value={draft.supportEmail} onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })} dir="ltr" placeholder={notProvided} />
                </Field>
                <Field label={t('brand.f.website')} hint={t('brand.f.contactHint')}>
                  <TextInput value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} dir="ltr" placeholder={notProvided} />
                </Field>
                <Field label={t('brand.f.reportFooter')}>
                  <div className="space-y-2">
                    <TextInput value={draft.reportFooterEn} onChange={(e) => setDraft({ ...draft, reportFooterEn: e.target.value })} dir="ltr" placeholder={`${company.signatureEn}`} />
                    <TextInput value={draft.reportFooterAr} onChange={(e) => setDraft({ ...draft, reportFooterAr: e.target.value })} dir="rtl" placeholder={`${company.signatureAr}`} />
                  </div>
                </Field>
                <Field label={t('brand.f.language')}>
                  <Select
                    value={draft.defaultLanguage}
                    onChange={(e) => setDraft({ ...draft, defaultLanguage: e.target.value })}
                    options={[
                      { value: 'en', label: 'English' },
                      { value: 'ar', label: 'العربية' },
                    ]}
                  />
                </Field>
                <div className="flex items-center gap-2 pt-1">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
                    {busy ? t('common.saving') : t('common.save')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setDraft(company)
                      setLang(company.defaultLanguage === 'ar' ? 'ar' : 'en')
                    }}
                  >
                    {t('brand.applyDefaultLang')}
                  </button>
                </div>
                {msg ? (
                  <p className={`text-[11px] ${msg.ok ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}`}>
                    {msg.ok ? t('brand.saved') : msg.text}
                  </p>
                ) : null}
              </div>
            )}
          </Panel>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('brand.usageTitle')}</div>
            <ul className="space-y-1.5 text-[11px] text-[var(--muted)] leading-relaxed">
              <li>{t('brand.usage1')}</li>
              <li>{t('brand.usage2')}</li>
              <li>{t('brand.usage3')}</li>
            </ul>
            <div className="mt-3 pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2">
              <BsviLockup size={24} />
              <span className="text-[10px] text-[var(--muted)] num" dir="ltr">
                PVM v1 · {new Date().getFullYear()}
              </span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function AssetPreview({ kind }) {
  if (kind === 'symbol') return <BsviMark size={34} />
  if (kind === 'mono') {
    return (
      <div className="px-3 py-2 rounded bg-[var(--navy)]">
        <BsviMark size={26} tone="mono" className="text-white" />
      </div>
    )
  }
  if (kind === 'horizontal') return <BsviLockup size={26} />
  return <ProductSignature size={26} />
}
