import React, { useState } from 'react'
import { AlertTriangle, Check, FileText, Paperclip, ShieldAlert, X } from 'lucide-react'
import { Badge } from './Ui'
import { Field, Notice } from './GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useBranchLabel } from '../lib/branchLabel'
import {
  REFERENCE_CURRENCY,
  approvalsNeeded,
  approvalRecords,
  approvalsRecorded,
  categoryById,
  entryTypeById,
  opCategoryById,
  resolvePolicy,
  round2,
  statusMeta,
} from '../data/finance'

/** Amount in the currency it was recorded in. Never silently converted. */
export function moneyOf(fmt, entry, key = 'grossAmount') {
  const amount = round2(entry?.[key] ?? entry?.amount ?? 0)
  const currency = entry?.currency || REFERENCE_CURRENCY
  if (currency === REFERENCE_CURRENCY) return fmt.money(amount)
  return `${fmt.num(amount)} ${currency}`
}

export function StatusPill({ status }) {
  const { t } = useLocale()
  const meta = statusMeta(status)
  return <Badge tone={meta.tone}>{t(meta.labelKey)}</Badge>
}

export function TypePill({ type }) {
  const { t } = useLocale()
  const meta = entryTypeById(type)
  const tone = type === 'revenue' ? 'pos' : type === 'expense' ? 'warn' : type === 'capex' ? 'info' : 'neutral'
  return <Badge tone={tone}>{meta ? t(meta.labelKey) : type}</Badge>
}

export function CategoryLabel({ category }) {
  const { t } = useLocale()
  const cat = categoryById(category)
  return <span>{cat ? t(cat.labelKey) : category || '—'}</span>
}

export function ApprovalProgress({ entry, policy }) {
  const { t } = useLocale()
  const needed = approvalsNeeded(policy || resolvePolicy(entry.grossAmount, [])) || 1
  const done = approvalsRecorded(entry)
  const tone = done >= needed ? 'badge-pos' : 'badge-warn'
  return (
    <span className={`badge ${tone}`}>
      {t('fc.approvalProgress', { n: done, m: needed })}
    </span>
  )
}

/**
 * Full record body: identity, assignment, financials, evidence, approvals and
 * the workflow history. Reused by the register drawer and the decision dialog so
 * a reviewer sees exactly what an auditor sees.
 */
export function RecordDetail({ entry, actions = [], onDecide }) {
  const { t, fmt, pick } = useLocale()
  // The record detail is rendered in the drawer, in the decision dialog and on
  // its own, so it resolves the branch name itself instead of relying on a
  // helper its caller happened to define.
  const branchLabel = useBranchLabel()
  if (!entry) return null
  const cat = categoryById(entry.category) || opCategoryById(entry.category)
  const policy = resolvePolicy(entry.grossAmount, [])
  const money = (v) => moneyOf(fmt, { ...entry, grossAmount: v })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusPill status={entry.status} />
        {entry.type ? <TypePill type={entry.type} /> : null}
        <Badge tone="neutral">{t('fc.demoFlag')}</Badge>
        {entry.awaitingAdditional ? <Badge tone="warn">{t('fc.awaitingSecond')}</Badge> : null}
      </div>

      {entry.status === 'posted' ? <Notice tone="info">{t('fc.lockedNote')}</Notice> : null}
      {entry.reversalOf ? (
        <Notice tone="warn">{t('fc.reversalOf', { ref: entry.reversalOfRef || entry.reversalOf })}</Notice>
      ) : null}

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
        <Row label={t('fc.f.description')} value={entry.description || '—'} />
        <Row label={t('fc.f.type')} value={entry.type ? t((entryTypeById(entry.type) || {}).labelKey || '') : '—'} />
        <Row label={t('fc.f.branch')} value={branchLabel(entry.branchId, entry.branchName)} />
        <Row label={t('fc.f.period')} value={fmt.monthLabel(entry.period)} />
        <Row label={t('fc.f.date')} value={fmt.dateLabel(entry.date)} />
        <Row label={t('fc.f.category')} value={cat ? t(cat.labelKey) : entry.category ? t('fc.issue.unmapped') : '—'} />
        <Row label={t('fc.f.net')} value={money(entry.netAmount)} />
        <Row label={t('fc.f.tax')} value={money(entry.taxAmount)} />
        <Row label={t('fc.f.gross')} value={money(entry.grossAmount)} strong />
        {entry.currency !== REFERENCE_CURRENCY ? (
          <Row
            label={t('fc.f.fxRate')}
            value={`${fmt.num1(entry.fxRate)} · ${fmt.money(entry.reportingAmount || 0)}`}
          />
        ) : null}
        <Row label={t('fc.f.externalRef')} value={entry.externalRef || '—'} />
        <Row label={t('fc.f.supplierRef')} value={entry.supplierRef || '—'} />
        <Row label={t('fc.colOwner')} value={pick(entry, 'createdByName') || entry.createdBy || '—'} />
        <Row label={t('fc.createdAt')} value={fmt.dateLabel(entry.createdAt)} />
        <Row label={t('fc.version')} value={String(entry.version || 1)} />
      </dl>

      {entry.purpose ? (
        <div>
          <p className="kicker mb-1">{t('fc.f.purpose')}</p>
          <p className="text-[12px] text-[var(--ink-soft)] leading-relaxed">{entry.purpose}</p>
        </div>
      ) : null}

      <div>
        <p className="kicker mb-1.5">{t('fc.attachments')}</p>
        {(entry.attachments || []).length === 0 ? (
          <p className="text-[11.5px] text-[var(--muted)]">{t('fc.missingEvidence')}</p>
        ) : (
          <ul className="space-y-1">
            {entry.attachments.map((file) => (
              <li key={file.url} className="flex items-center gap-2">
                <Paperclip size={12} className="text-[var(--muted)] shrink-0" />
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11.5px] text-[#1d4ed8] hover:underline truncate"
                >
                  {file.name || file.url}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <p className="kicker mb-1.5">{t('fc.approvalsTitle')}</p>
        {approvalRecords(entry).length === 0 ? (
          <p className="text-[11.5px] text-[var(--muted)]">{t('fc.noApprovals')}</p>
        ) : (
          <ul className="space-y-1.5">
            {approvalRecords(entry).map((a, i) => (
              <li key={`${a.by}-${i}`} className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-2 py-1.5">
                <Check size={12} className="text-[#0a7a54] mt-0.5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[11.5px] font-medium text-[var(--ink)]">{pick(a, 'byName') || a.by}</span>
                  <span className="block text-[10.5px] text-[var(--muted)]">
                    {fmt.dateLabel(a.at)}
                    {a.note ? ` · ${a.note}` : ''}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {entry.status === 'pending_approval' ? (
          <div className="mt-2">
            <ApprovalProgress entry={entry} policy={policy} />
          </div>
        ) : null}
      </div>

      <div>
        <p className="kicker mb-1.5">{t('fc.workflowHistory')}</p>
        {(entry.history || []).length === 0 ? (
          <p className="text-[11.5px] text-[var(--muted)]">{t('fc.noApprovals')}</p>
        ) : (
          <ol className="space-y-1.5 border-s border-[var(--line)] ps-3">
            {[...(entry.history || [])].reverse().map((h, i) => (
              <li key={`${h.at}-${i}`} className="relative">
                <span className="absolute -start-[17px] top-1.5 w-1.5 h-1.5 rounded-full bg-[var(--teal)]" aria-hidden />
                <span className="block text-[11.5px] text-[var(--ink)]">
                  {h.action === 'draft'
                    ? t('fc.status.draft')
                    : h.action === 'imported'
                      ? t('nav.finImport')
                      : t(`fc.t.${h.action}`)}
                  {h.to ? <span className="text-[var(--muted)]"> · {t(`fc.status.${h.to}`)}</span> : null}
                </span>
                <span className="block text-[10.5px] text-[var(--muted)]">
                  {pick(h, 'byName') || h.by || '—'} · {fmt.dateLabel(h.at)}
                  {h.note ? ` · ${h.note}` : ''}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      {actions.length ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {actions.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={Boolean(a.blocked)}
              onClick={() => !a.blocked && onDecide?.(entry, a)}
              title={a.blocked ? t(`fc.blocked${a.blocked.charAt(0).toUpperCase()}${a.blocked.slice(1)}`) : undefined}
              className={`btn ${a.id === 'reject' || a.id === 'reverse' ? 'btn-danger' : a.id === 'approve' || a.id === 'post' ? 'btn-primary' : ''} !h-8 !text-[11.5px]`}
            >
              {t(a.labelKey)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function Row({ label, value, strong }) {
  return (
    <div className="min-w-0">
      <dt className="kicker">{label}</dt>
      <dd className={`text-[12px] ${strong ? 'font-semibold text-[var(--navy)]' : 'text-[var(--ink)]'} truncate`}>{value}</dd>
    </div>
  )
}

/** Decision dialog: note is required for return/reject, and always shown. */
export function DecisionDialog({ entry, action, onClose, onSubmit, error, busy }) {
  const { t } = useLocale()
  const branchLabel = useBranchLabel()
  const [note, setNote] = useState('')
  if (!entry || !action) return null
  const needsNote = action.note === 'required'
  return (
    <div className="space-y-3">
      <RecordDetail entry={entry} />
      <div className="border-t border-[var(--line)] pt-3">
        <Field label={t('fc.decisionNote')} hint={t('fc.decisionNoteHint')}>
          <textarea
            className="input w-full min-h-[70px]"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label={t('fc.decisionNote')}
          />
        </Field>
        {error ? (
          <div className="mt-2 flex items-start gap-2 rounded-[var(--radius-sm)] bg-[var(--neg-soft)] px-2.5 py-2">
            <ShieldAlert size={13} className="text-[var(--neg)] mt-0.5 shrink-0" />
            <p className="text-[11.5px] text-[#b91c1c]">{error}</p>
          </div>
        ) : null}
        <div className="mt-3 flex items-center justify-end gap-2">
          <button type="button" className="btn !h-8 !text-[11.5px]" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className={`btn !h-8 !text-[11.5px] ${needsNote ? 'btn-primary' : 'btn-primary'}`}
            disabled={busy || (needsNote && !note.trim())}
            onClick={() => onSubmit?.(action, note.trim())}
          >
            {t(action.labelKey)}
          </button>
        </div>
      </div>
    </div>
  )
}

export function ValidationList({ errors = [], flags = [], t }) {
  if (!errors.length && !flags.length) {
    return (
      <p className="flex items-center gap-1.5 text-[11.5px] text-[#0a7a54]">
        <Check size={12} /> {t('fc.noErrors')}
      </p>
    )
  }
  return (
    <ul className="space-y-1.5">
      {errors.map((e, i) => (
        <li key={`e-${i}`} className="flex items-start gap-2">
          <X size={12} className="text-[var(--neg)] mt-0.5 shrink-0" />
          <span className="text-[11.5px] text-[#b91c1c]">{t(`fc.v.${e.code}`, e.vars)}</span>
        </li>
      ))}
      {flags.map((f, i) => (
        <li key={`f-${i}`} className="flex items-start gap-2">
          <AlertTriangle size={12} className="text-[var(--warn)] mt-0.5 shrink-0" />
          <span className="text-[11.5px] text-[var(--warn)]">{t(`fc.v.${f.code}`, f.vars)}</span>
        </li>
      ))}
    </ul>
  )
}

export function EvidenceIcon({ count }) {
  if (!count) return <FileText size={12} className="text-[var(--line-strong)]" />
  return (
    <span className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--muted)]">
      <Paperclip size={11} />
      <span className="num">{count}</span>
    </span>
  )
}
