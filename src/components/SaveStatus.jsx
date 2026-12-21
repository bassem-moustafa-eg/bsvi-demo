import React, { useEffect, useState } from 'react'
import { AlertTriangle, RefreshCw, X } from 'lucide-react'
import { useLocale } from '../i18n/LocaleProvider'
import { failedSaves, pendingSaves, retryAllSaves, dismissSave, subscribeSaves } from '../lib/store'

/**
 * The honest state of a write.
 *
 * A row the browser shows is not a row the server accepted. When a save fails
 * this bar says so, names the reason in plain words, and offers to send it
 * again — the same document id, so a retry can never create a second record.
 * The user's input stays where it was; nothing here clears a form.
 */
export default function SaveStatus() {
  const { t } = useLocale()
  const [failures, setFailures] = useState(() => failedSaves())
  const [pending, setPending] = useState(() => pendingSaves().length)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const read = () => {
      setFailures(failedSaves())
      setPending(pendingSaves().length)
    }
    read()
    const sub = subscribeSaves(read)
    return () => sub.unsubscribe()
  }, [])

  if (!failures.length) return null

  const latest = failures[failures.length - 1][1]
  const reasonKey = `save.reason.${latest.reason || 'unknown'}`

  const retry = async () => {
    setBusy(true)
    try {
      await retryAllSaves()
    } finally {
      setBusy(false)
    }
  }

  const dismissAll = () => {
    for (const [key] of failures) dismissSave(key)
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="save-status"
      data-save-failures={failures.length}
      className="mb-4 card border-[#f3d4d4] bg-[var(--neg-soft)] px-3.5 py-2.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#b91c1c]" />
          <div>
            <p className="text-[11.5px] font-semibold text-[#b91c1c]">{t('save.notSavedTitle', { n: failures.length })}</p>
            <p className="mt-0.5 text-[11px] text-[var(--ink-soft)]">{t(reasonKey)}</p>
            <p className="mt-0.5 text-[10.5px] text-[var(--muted)]">{t('save.notSavedHint')}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={retry}
            disabled={busy}
            data-testid="save-retry"
            className="btn !h-7 !text-[11px] inline-flex items-center gap-1.5"
          >
            <RefreshCw size={12} className={busy ? 'animate-spin' : ''} />
            {busy ? t('save.retrying') : t('save.retry')}
          </button>
          <button
            type="button"
            onClick={dismissAll}
            aria-label={t('save.dismiss')}
            title={t('save.dismiss')}
            className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--neutral-soft)]"
          >
            <X size={13} />
          </button>
        </div>
      </div>
      {pending ? <p className="mt-1.5 text-[10px] text-[var(--muted)]">{t('save.stillSaving', { n: pending })}</p> : null}
    </div>
  )
}
