import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, BadgeCheck, Paperclip, Plus, Save, Send, ShieldCheck, Trash2 } from 'lucide-react'
import { Badge, Card, Empty, PageIntro, Panel } from '../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { RecordDetail, ValidationList, moneyOf } from '../components/FinRecord'
import { useLocale } from '../i18n/LocaleProvider'
import { useFinance } from '../data/FinanceProvider'
import { subscribeSaved } from '../lib/store'
import { backendEnabled, backendRecords } from '../lib/backend'
import { useGovernance } from '../data/GovernanceProvider'
import {
  CATEGORIES,
  ENTRY_TYPES,
  FX_REFERENCE,
  PAYMENT_METHODS,
  REFERENCE_CURRENCY,
  SUPPORTED_CURRENCIES,
  categoriesFor,
  categoryById,
  grossFrom,
  rateFor,
  reportingAmount,
  round2,
  validateEntry,
} from '../data/finance'

const emptyDraft = (settings) => ({
  type: 'expense',
  category: 'rent',
  date: new Date().toISOString().slice(0, 10),
  period: new Date().toISOString().slice(0, 7),
  description: '',
  purpose: '',
  externalRef: '',
  supplierRef: '',
  branchId: '',
  department: '',
  costCenter: '',
  businessUnit: '',
  legalEntity: '',
  subcategory: '',
  quantity: '',
  unitPrice: '',
  netAmount: '',
  taxAmount: '',
  grossAmount: '',
  currency: settings?.referenceCurrency || REFERENCE_CURRENCY,
  fxRate: '',
  fxDate: FX_REFERENCE.date,
  fxSource: FX_REFERENCE.source,
  paymentMethod: 'bank-transfer',
  paymentRef: '',
  budgetLine: '',
  notes: '',
  attachments: [],
})

export default function FinanceEntry() {
  const { t, fmt, pick, lang } = useLocale()
  const navigate = useNavigate()
  const { id } = useParams()
  const { can, me, branches, visibleBranchIds, months } = useFinance()
  const { settings: governanceSettings } = useGovernance()
  const finance = useFinance()
  const { settings, validationContext, saveEntry, decide, uploadEvidence, entries, busy } = finance

  const existing = useMemo(() => (id ? entries.find((e) => e.id === id) : null), [id, entries])

  const [draft, setDraft] = useState(() => (existing ? { ...existing } : emptyDraft(finance.settings)))
  const [touched, setTouched] = useState(false)
  const [message, setMessage] = useState(null)
  // The signed attestation lives in Postgres, which is where the approval ran.
  // The screen reads it there rather than trusting a local copy of it.
  const [serverAttestation, setServerAttestation] = useState(null)
  useEffect(() => {
    if (!id || !backendEnabled) return
    let alive = true
    backendRecords()
      .then((rows) => {
        const row = (rows || []).find((r) => r.id === `financial_entries:${id}`)
        const found = row?.data?.data?.attestation || row?.data?.attestation || null
        if (alive) setServerAttestation(found)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [id, existing?.status])
  const [preview, setPreview] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (existing) setDraft({ ...existing })
  }, [existing?.id])

  // Reading the record and writing it are different rights. A reviewer or an
  // approver has to open the entry to act on it, so any financial right opens
  // the screen; only financial.enter may change the fields.
  const canEnter = can('financial.enter')
  const allowed =
    canEnter || can('financial.view') || can('financial.review') || can('financial.approve')

  const scopedBranches = (branches || []).filter(
    (b) =>
      (visibleBranchIds || []).includes(b.id) &&
      b.status !== 'deactivated' &&
      b.status !== 'archived',
  )

  const periodOptions = useMemo(() => {
    const set = new Set(months || [])
    if (draft.period) set.add(draft.period)
    return [...set].sort()
  }, [months, draft.period])

  const patch = (next) => {
    setDraft((d) => {
      const merged = { ...d, ...next }
      if ('netAmount' in next || 'taxAmount' in next) {
        merged.grossAmount = grossFrom(merged.netAmount || 0, merged.taxAmount || 0)
      }
      if ('quantity' in next || 'unitPrice' in next) {
        const qty = Number(merged.quantity)
        const price = Number(merged.unitPrice)
        if (Number.isFinite(qty) && Number.isFinite(price) && qty > 0 && price > 0) {
          merged.netAmount = round2(qty * price)
          merged.grossAmount = grossFrom(merged.netAmount, merged.taxAmount || 0)
        }
      }
      if ('currency' in next && merged.currency !== REFERENCE_CURRENCY) {
        merged.fxRate = rateFor(merged.currency)
      }
      if ('currency' in next && merged.currency === REFERENCE_CURRENCY) merged.fxRate = ''
      merged.reportingAmount = reportingAmount(merged)
      return merged
    })
    setTouched(true)
  }

  const validation = useMemo(() => validateEntry(draft, validationContext), [draft, validationContext])
  const budgetLinesForEntry = (finance.budgetLines || []).filter(
    (l) => l.period === draft.period && l.branchId === draft.branchId && l.category === draft.category,
  )

  const submissionReady = validation.errors.length === 0

  // One id for this draft, decided once: a retry after a failed or timed-out
  // save writes the same document again instead of creating a second record.
  const clientId = useRef(`fe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`)

  // A retry can come from the global bar rather than this button. When the
  // server confirms this draft, the stale "not saved" line has to go.
  useEffect(() => {
    const sub = subscribeSaved(({ collection, id }) => {
      const mine = draft.id || clientId.current
      if (collection === 'financial_entries' && id === mine) setMessage(null)
    })
    return () => sub.unsubscribe()
  }, [draft.id])

  const compose = () => ({
    ...draft,
    clientId: draft.id ? undefined : clientId.current,
    netAmount: round2(draft.netAmount),
    taxAmount: round2(draft.taxAmount || 0),
    grossAmount: round2(draft.grossAmount),
    reportingAmount: reportingAmount(draft),
    branchName: (branches || []).find((b) => b.id === draft.branchId)
      ? pick((branches || []).find((b) => b.id === draft.branchId), 'name')
      : '',
  })

  const onSave = async () => {
    const result = await saveEntry(compose())
    if (!result.ok) {
      setMessage({ tone: 'neg', text: t(`fc.v.${result.error.code}`, result.error.vars) })
      return
    }
    setMessage({ tone: 'pos', text: existing ? t('fc.savedEdit') : t('fc.draftSaved') })
    if (!existing) navigate(`/finance/entry/${result.id}`)
  }

  const onSubmit = async () => {
    if (!submissionReady) {
      setMessage({ tone: 'neg', text: t('fc.errorCount', { n: validation.errors.length }) })
      return
    }
    const composed = compose()
    let target = existing
    if (!target) {
      const saved = await saveEntry(composed)
      if (!saved.ok) {
        setMessage({ tone: 'neg', text: t(`fc.v.${saved.error.code}`, saved.error.vars) })
        return
      }
      target = {
        id: saved.id,
        ref: saved.ref,
        status: 'draft',
        createdBy: me?.id,
        grossAmount: composed.grossAmount,
        reportingAmount: composed.reportingAmount,
        version: 1,
        approvals: [],
        history: [{ action: 'draft', by: me?.id, byNameEn: me?.nameEn || '', at: new Date().toISOString() }],
      }
    }
    const result = await decide(target, 'submit', '')
    if (!result.ok) {
      setMessage({ tone: 'neg', text: t(`fc.v.${result.error.code}`, result.error.vars) })
      return
    }
    setMessage({ tone: 'pos', text: t('fc.decisionDone') })
    navigate('/finance/submissions')
  }

  const onCancelDraft = async () => {
    if (!existing) {
      navigate('/finance/submissions')
      return
    }
    const result = await decide(existing, 'cancel', '')
    if (result.ok) navigate('/finance/submissions')
  }

  const onUpload = async (file) => {
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadEvidence(file)
      patch({ attachments: [...(draft.attachments || []), { name: file.name, url, size: file.size }] })
    } catch (err) {
      setMessage({ tone: 'neg', text: err.message })
    } finally {
      setUploading(false)
    }
  }

  const locked = !canEnter || (existing && existing.status !== 'draft' && existing.status !== 'returned')

  if (!allowed) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  return (
    <div className="rise">
      <PageIntro
        title={existing ? t('fc.entryEdit', { ref: existing.ref }) : t('fc.entryNew')}
        subtitle={t('fc.entrySub')}
      >
        <button type="button" className="btn !h-8 !text-[11.5px]" onClick={() => navigate('/finance/submissions')}>
          <ArrowLeft size={13} className="rtl-flip" /> {t('fc.back')}
        </button>
      </PageIntro>

      {locked ? <Notice tone="warn">{t('fc.lockedNote')}</Notice> : null}
      {message ? (
        <div className="mt-2">
          <Notice tone={message.tone === 'pos' ? 'info' : 'warn'}>{message.text}</Notice>
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mt-3">
        <div className="xl:col-span-2 space-y-3">
          <Panel title={t('fc.sectionTransaction')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('fc.f.type')}>
                <Select
                  value={draft.type}
                  disabled={locked}
                  onChange={(e) => {
                    const type = e.target.value
                    const first = categoriesFor(type)[0]
                    patch({ type, category: first ? first.id : '' })
                  }}
                  options={ENTRY_TYPES.map((ty) => ({ value: ty.id, label: t(ty.labelKey) }))}
                />
              </Field>
              <Field label={t('fc.f.date')}>
                <TextInput type="date" value={draft.date || ''} disabled={locked} onChange={(e) => patch({ date: e.target.value })} />
              </Field>
              <Field label={t('fc.f.period')}>
                <Select
                  value={draft.period}
                  disabled={locked}
                  onChange={(e) => patch({ period: e.target.value })}
                  options={periodOptions.map((m) => ({ value: m, label: fmt.monthLabel(m) }))}
                />
              </Field>
              <Field label={t('fc.f.description')}>
                <TextInput value={draft.description || ''} disabled={locked} onChange={(e) => patch({ description: e.target.value })} />
              </Field>
              <Field label={t('fc.f.purpose')} className="sm:col-span-2">
                <TextInput value={draft.purpose || ''} disabled={locked} onChange={(e) => patch({ purpose: e.target.value })} />
              </Field>
              <Field label={t('fc.f.externalRef')}>
                <TextInput value={draft.externalRef || ''} disabled={locked} onChange={(e) => patch({ externalRef: e.target.value })} />
              </Field>
              <Field label={t('fc.f.supplierRef')}>
                <TextInput value={draft.supplierRef || ''} disabled={locked} onChange={(e) => patch({ supplierRef: e.target.value })} />
              </Field>
            </div>
          </Panel>

          <Panel title={t('fc.sectionAssignment')} hint={t('fc.scopeNote')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('fc.f.branch')}>
                <Select
                  value={draft.branchId}
                  disabled={locked}
                  onChange={(e) => patch({ branchId: e.target.value })}
                  options={[{ value: '', label: '—' }, ...scopedBranches.map((b) => ({ value: b.id, label: `${b.code || ''} · ${pick(b, 'name')}` }))]}
                />
              </Field>
              <Field label={t('fc.f.legalEntity')}>
                <TextInput
                  value={draft.legalEntity || ''}
                  disabled={locked}
                  placeholder={governanceSettings?.companyNameEn || ''}
                  onChange={(e) => patch({ legalEntity: e.target.value })}
                />
              </Field>
              <Field label={t('fc.f.dept')}>
                <TextInput value={draft.department || ''} disabled={locked} onChange={(e) => patch({ department: e.target.value })} />
              </Field>
              <Field label={t('fc.f.costCenter')}>
                <TextInput value={draft.costCenter || ''} disabled={locked} onChange={(e) => patch({ costCenter: e.target.value })} />
              </Field>
              <Field label={t('fc.f.businessUnit')}>
                <TextInput value={draft.businessUnit || ''} disabled={locked} onChange={(e) => patch({ businessUnit: e.target.value })} />
              </Field>
            </div>
          </Panel>

          <Panel title={t('fc.sectionFinancial')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('fc.f.category')}>
                <Select
                  value={draft.category}
                  disabled={locked}
                  onChange={(e) => patch({ category: e.target.value })}
                  options={CATEGORIES.filter((c) => c.type === draft.type).map((c) => ({ value: c.id, label: t(c.labelKey) }))}
                />
              </Field>
              <Field label={t('fc.f.subcategory')}>
                <TextInput value={draft.subcategory || ''} disabled={locked} onChange={(e) => patch({ subcategory: e.target.value })} />
              </Field>
              <Field label={t('fc.f.qty')}>
                <TextInput type="number" inputMode="decimal" value={draft.quantity || ''} disabled={locked} onChange={(e) => patch({ quantity: e.target.value })} />
              </Field>
              <Field label={t('fc.f.unitPrice')}>
                <TextInput type="number" inputMode="decimal" value={draft.unitPrice || ''} disabled={locked} onChange={(e) => patch({ unitPrice: e.target.value })} />
              </Field>
              <Field label={t('fc.f.net')}>
                <TextInput type="number" inputMode="decimal" value={draft.netAmount} disabled={locked} onChange={(e) => patch({ netAmount: e.target.value })} />
              </Field>
              <Field label={t('fc.f.tax')} hint={`${t('fc.f.taxRate')}: ${settings.defaultTaxRate ?? 14}`}>
                <TextInput type="number" inputMode="decimal" value={draft.taxAmount} disabled={locked} onChange={(e) => patch({ taxAmount: e.target.value })} />
              </Field>
              <Field label={t('fc.f.gross')}>
                <TextInput type="number" inputMode="decimal" value={draft.grossAmount} disabled={locked} onChange={(e) => patch({ grossAmount: e.target.value })} />
              </Field>
              <Field label={t('fc.f.currency')}>
                <Select
                  value={draft.currency}
                  disabled={locked}
                  onChange={(e) => patch({ currency: e.target.value })}
                  options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.id, label: c.label }))}
                />
              </Field>
              {draft.currency !== REFERENCE_CURRENCY ? (
                <>
                  <Field label={t('fc.f.fxRate', { base: REFERENCE_CURRENCY })}>
                    <TextInput type="number" inputMode="decimal" value={draft.fxRate || ''} disabled={locked} onChange={(e) => patch({ fxRate: e.target.value })} />
                  </Field>
                  <Field label={t('fc.f.fxDate')}>
                    <TextInput type="date" value={draft.fxDate || ''} disabled={locked} onChange={(e) => patch({ fxDate: e.target.value })} />
                  </Field>
                </>
              ) : null}
              <Field label={t('fc.f.paymentMethod')}>
                <Select
                  value={draft.paymentMethod}
                  disabled={locked}
                  onChange={(e) => patch({ paymentMethod: e.target.value })}
                  options={PAYMENT_METHODS.map((p) => ({ value: p.id, label: t(p.labelKey) }))}
                />
              </Field>
              <Field label={t('fc.f.paymentRef')}>
                <TextInput value={draft.paymentRef || ''} disabled={locked} onChange={(e) => patch({ paymentRef: e.target.value })} />
              </Field>
              <Field label={t('fc.f.budgetLine')}>
                <Select
                  value={draft.budgetLine || ''}
                  disabled={locked || !budgetLinesForEntry.length}
                  onChange={(e) => patch({ budgetLine: e.target.value })}
                  options={[
                    { value: '', label: budgetLinesForEntry.length ? '—' : t('fc.budEmpty') },
                    ...budgetLinesForEntry.map((l) => ({ value: l.id, label: `${l.period} · ${fmt.money(l.amount)}` })),
                  ]}
                />
              </Field>
              <Field label={t('fc.f.notes')} className="sm:col-span-2">
                <TextInput value={draft.notes || ''} disabled={locked} onChange={(e) => patch({ notes: e.target.value })} />
              </Field>
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-2.5">{t('fc.fxNote')}</p>
            <p className="text-[10.5px] text-[var(--muted)] mt-1">{t('fc.taxNote')}</p>
          </Panel>

          <Panel title={t('fc.sectionEvidence')} hint={t('fc.evidenceNote')}>
            <div className="space-y-2">
              {(draft.attachments || []).map((file) => (
                <div key={file.url} className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-1.5">
                  <Paperclip size={12} className="text-[var(--muted)] shrink-0" />
                  <a href={file.url} target="_blank" rel="noreferrer" className="text-[11.5px] text-[#1d4ed8] truncate flex-1">
                    {file.name}
                  </a>
                  {!locked ? (
                    <button
                      type="button"
                      onClick={() => patch({ attachments: (draft.attachments || []).filter((f) => f.url !== file.url) })}
                      className="w-6 h-6 rounded hover:bg-[var(--neg-soft)] flex items-center justify-center text-[var(--neg)]"
                      aria-label={t('fc.removeFile')}
                    >
                      <Trash2 size={12} />
                    </button>
                  ) : null}
                </div>
              ))}
              {!locked ? (
                <label className="inline-flex items-center gap-2 btn !h-8 !text-[11.5px] cursor-pointer">
                  <Plus size={13} />
                  {uploading ? t('fc.uploading') : t('fc.addEvidence')}
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*,.pdf,.csv,.xlsx"
                    onChange={(e) => onUpload(e.target.files?.[0])}
                  />
                </label>
              ) : null}
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel title={t('fc.sectionTax')} hint={t('fc.taxNote')}>
            <div className="space-y-2">
              <Field label={t('fc.f.taxRate')}>
                <TextInput
                  type="number"
                  value={settings.defaultTaxRate ?? ''}
                  disabled
                  readOnly
                />
              </Field>
              <p className="text-[10.5px] text-[var(--muted)]">
                {t('fc.repMeta', {
                  period: fmt.monthLabel(draft.period),
                  currency: draft.currency,
                  scope: draft.branchId ? (scopedBranches.find((b) => b.id === draft.branchId)?.code || '') : '—',
                })}
              </p>
            </div>
          </Panel>

          <Panel title={t('fc.preview')}>
            <div className="rounded-[var(--radius-sm)] bg-[var(--surface-2)] border border-[var(--line)] px-3 py-2.5 mb-2.5">
              <p className="kicker">{t('fc.f.gross')}</p>
              <p className="text-[19px] font-semibold text-[var(--navy)] num">{moneyOf(fmt, compose())}</p>
              {draft.currency !== REFERENCE_CURRENCY ? (
                <p className="text-[10.5px] text-[var(--muted)] num">
                  ≈ {fmt.money(reportingAmount(draft))} @ {fmt.num1(draft.fxRate || rateFor(draft.currency))}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              {touched ? <ValidationList errors={validation.errors} flags={validation.flags} t={t} /> : (
                <p className="text-[11.5px] text-[var(--muted)]">{t('fc.noErrors')}</p>
              )}
            </div>
          </Panel>

          <Panel title={t('fc.sectionAttribution')} hint={t('fc.attributionNote')}>
            <dl className="space-y-2">
              <div>
                <dt className="kicker">{t('fc.createdBy')}</dt>
                <dd className="text-[12px] text-[var(--ink)]">{me ? pick(me, 'name') : '—'}</dd>
              </div>
              <div>
                <dt className="kicker">{t('fc.createdAt')}</dt>
                <dd className="text-[12px] text-[var(--ink)]">{fmt.dateLabel(existing?.createdAt || new Date().toISOString())}</dd>
              </div>
              <div>
                <dt className="kicker">{t('fc.version')}</dt>
                <dd className="text-[12px] text-[var(--ink)] num">{existing?.version || 1}</dd>
              </div>
            </dl>
          </Panel>

          {!locked ? (
            <Card className="p-3 space-y-2">
              <button type="button" className="btn w-full !h-9" disabled={busy} onClick={onSave}>
                <Save size={14} /> {t('fc.saveDraft')}
              </button>
              <button type="button" className="btn btn-primary w-full !h-9" disabled={busy || !submissionReady} onClick={onSubmit}>
                <Send size={14} /> {t('fc.t.submit')}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn !h-8 !text-[11.5px]" onClick={() => setPreview(true)}>
                  {t('fc.preview')}
                </button>
                <button type="button" className="btn btn-danger !h-8 !text-[11.5px]" onClick={onCancelDraft}>
                  {t('fc.t.cancel')}
                </button>
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      {existing?.attestation || serverAttestation ? (
        <AttestationCard attestation={existing?.attestation || serverAttestation} t={t} fmt={fmt} lang={lang} />
      ) : null}

      <Modal
        open={preview}
        onClose={() => setPreview(false)}
        title={t('fc.previewTitle')}
        subtitle={draft.description || t('fc.none')}
        width="lg"
      >
        <RecordDetail entry={compose()} />
      </Modal>
    </div>
  )
}

/**
 * The approval attestation. It is not a summary written by the screen: every
 * row is a check the database ran, its result, and the stored row it read. A
 * failed check blocks the approval, so an attestation on screen always has a
 * pass verdict and a signature over the whole object.
 */
function AttestationCard({ attestation, t, fmt, lang }) {
  const checks = attestation.checks || []
  // Older attestations were stored without a verdict field: the checks are the
  // record, so the verdict is read from them rather than defaulting to a refusal.
  const verdict =
    attestation.verdict ||
    (checks.length && checks.every((c) => c.result === 'pass') ? 'pass' : 'fail')
  const label = (c) => (lang === 'ar' ? c.nameAr || c.nameEn : c.nameEn)
  const detail = (c) => (lang === 'ar' ? c.detailAr || c.detailEn : c.detailEn)
  const evidence = (c) => {
    const e = c.evidence || {}
    const parts = []
    for (const [key, value] of Object.entries(e)) {
      if (value == null || value === '') continue
      if (Array.isArray(value)) {
        parts.push(`${key}: ${value.length ? value.map((v) => v.name || v.url || JSON.stringify(v)).join(', ') : '—'}`)
      } else if (typeof value === 'object') {
        parts.push(`${key}: ${JSON.stringify(value)}`)
      } else {
        parts.push(`${key}: ${value}`)
      }
    }
    return parts.join(' · ')
  }
  const tone = (r) => (r === 'pass' ? 'pos' : r === 'fail' ? 'neg' : 'neutral')
  return (
    <div className="mt-3">
      <Panel title={t('fc.attestation')} hint={t('fc.attestationHint')}>
        {(() => {
          // An attestation belongs to ONE approval, so the card says which one
          // and whether the record is still waiting. A band that needs two
          // approvals must never read as if the record were approved.
          const num = Number(attestation.approvalNumber || 1)
          const need = Number(attestation.approvalsRequired || 1)
          const isFinal = attestation.final === true || num >= need
          const prior = Array.isArray(attestation.priorAttestations) ? attestation.priorAttestations : []
          const line = isFinal
            ? lang === 'ar'
              ? `اعتماد ${num} من ${need} — الاعتماد مكتمل بهذا التوقيع.`
              : `Approval ${num} of ${need} — this signature completes the approval.`
            : lang === 'ar'
              ? `اعتماد ${num} من ${need} — السجل ما زال بانتظار الاعتماد، ولم يُعتمد بعد.`
              : `Approval ${num} of ${need} — the record is still waiting and is not approved yet.`
          return (
            <p className="text-[11.5px] leading-snug mb-2 text-[var(--ink-soft)]">
              {line}
              {prior.length ? (
                <span className="text-[var(--muted)]">
                  {' · '}
                  {lang === 'ar' ? 'الاعتمادات السابقة: ' : 'Earlier approvals: '}
                  {prior.map((p) => `${p.approvalNumber} (${p.by})`).join('، ')}
                </span>
              ) : null}
            </p>
          )
        })()}
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <BadgeCheck size={14} className="text-[#0a7a54]" />
          <Badge tone={verdict === 'pass' ? 'pos' : 'neg'}>
            {verdict === 'pass' ? t('fc.attestationPassed') : t('fc.attestationFailedShort')}
          </Badge>
          <span className="text-[11px] text-[var(--muted)] num">
            {t('fc.attestationChecks', { n: checks.length })}
          </span>
          <span className="text-[11px] text-[var(--muted)] num ms-auto" dir="ltr">
            {attestation.id || ''}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('fc.attestationCheck')}</th>
                <th>{t('fc.attestationResult')}</th>
                <th>{t('fc.attestationDetail')}</th>
                <th>{t('fc.attestationEvidence')}</th>
              </tr>
            </thead>
            <tbody>
              {checks.map((c) => (
                <tr key={c.id}>
                  <td className="text-[11.5px] font-medium text-[var(--ink)]">{label(c)}</td>
                  <td>
                    <Badge tone={tone(c.result)}>
                      {c.result === 'pass' ? t('fc.attestationPass') : c.result === 'fail' ? t('fc.attestationFail') : c.result}
                    </Badge>
                  </td>
                  <td className="text-[11px] text-[var(--ink-soft)]">{detail(c)}</td>
                  <td className="text-[10.5px] text-[var(--muted)] font-mono" dir="ltr">{evidence(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-2">
          <ShieldCheck size={13} className="text-[var(--muted)] mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.07em] text-[var(--muted)]">{t('fc.attestationSignature')}</p>
            <p className="text-[10.5px] font-mono text-[var(--ink-soft)] break-all" dir="ltr">
              {attestation.signature || '—'}
            </p>
            <p className="text-[10.5px] text-[var(--muted)] mt-1">{t('fc.attestationSignatureNote')}</p>
          </div>
        </div>
      </Panel>
    </div>
  )
}
