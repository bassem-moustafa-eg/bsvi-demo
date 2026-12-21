import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, ShieldAlert, Lock, Check, Minus, AlertTriangle } from 'lucide-react'
import { useLocale } from '../i18n/LocaleProvider'

const PORTAL_HOST = () => document.getElementById('app-shell') || document.body

export function Modal({ open, onClose, title, subtitle, children, footer, width = 'md' }) {
  const { t } = useLocale()
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  const max = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[width] || 'max-w-xl'

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-6"
      style={{ height: 'var(--visual-height, 100dvh)' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="absolute inset-0 bg-[#0a1826]/50" onClick={onClose} aria-hidden />
      <div
        className={`relative w-full ${max} bg-[var(--surface)] rounded-t-2xl md:rounded-xl border border-[var(--line)] shadow-2xl flex flex-col overflow-hidden`}
        style={{ maxHeight: 'calc(var(--visual-height, 100dvh) - 1rem)' }}
      >
        <div className="shrink-0 px-4 py-3 border-b border-[var(--line)] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-[var(--navy)] leading-tight">{title}</h2>
            {subtitle ? <p className="text-[11.5px] text-[var(--muted)] mt-1 leading-snug">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 -me-1 shrink-0 rounded-md hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--muted)]"
            aria-label={t('common.close')}
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">{children}</div>
        {footer ? (
          <div className="shrink-0 px-4 py-3 border-t border-[var(--line)] bg-[var(--surface-2)] flex items-center justify-end gap-2">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    PORTAL_HOST(),
  )
}

export function Drawer({ open, onClose, title, subtitle, children, footer, wide = false }) {
  const { t } = useLocale()
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50" style={{ height: 'var(--visual-height, 100dvh)' }}>
      <div className="absolute inset-0 bg-[#0a1826]/50" onClick={onClose} aria-hidden />
      <div
        className={`absolute inset-y-0 end-0 w-full ${wide ? 'md:w-[640px]' : 'md:w-[460px]'} bg-[var(--surface)] border-s border-[var(--line)] shadow-2xl flex flex-col`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="shrink-0 px-4 py-3 border-b border-[var(--line)] flex items-start justify-between gap-3 pt-[calc(env(safe-area-inset-top,0px)+12px)] md:pt-3">
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-[var(--navy)] leading-tight truncate">{title}</h2>
            {subtitle ? <p className="text-[11.5px] text-[var(--muted)] mt-1 leading-snug">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 -me-1 shrink-0 rounded-md hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--muted)]"
            aria-label={t('common.close')}
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)]">{children}</div>
        {footer ? (
          <div className="shrink-0 px-4 py-3 border-t border-[var(--line)] bg-[var(--surface-2)] flex items-center justify-end gap-2 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] md:pb-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    PORTAL_HOST(),
  )
}

export function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div className={`flex items-center gap-1 overflow-x-auto border-b border-[var(--line)] ${className}`} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          data-active={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={`shrink-0 px-2.5 pb-2 pt-1 text-[11.5px] font-medium border-b-2 -mb-px transition-colors ${
            value === tab.id
              ? 'border-[var(--teal)] text-[var(--navy)]'
              : 'border-transparent text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          {tab.label}
          {tab.count != null ? <span className="ms-1 num opacity-60">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1">
        {label}
      </span>
      {children}
      {hint ? <span className="block text-[10.5px] text-[var(--muted)] mt-1">{hint}</span> : null}
    </label>
  )
}

export function TextInput(props) {
  return <input {...props} className={`input w-full ${props.className || ''}`} />
}

export function Select({ options, children, ...props }) {
  // Two shapes are in use: a list of {value,label} pairs, and children written
  // out (optgroups, a placeholder option, options built from records). Both
  // render into the same control; neither may be assumed away.
  return (
    <select {...props} className={`input w-full ${props.className || ''}`}>
      {options
        ? options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))
        : null}
      {children}
    </select>
  )
}

export function StatusPill({ status, label }) {
  const tone =
    status === 'active'
      ? 'pos'
      : status === 'invited'
        ? 'info'
        : status === 'suspended'
          ? 'warn'
          : 'neutral'
  const cls = { pos: 'badge-pos', info: 'badge-info', warn: 'badge-warn', neutral: 'badge-neutral' }[tone]
  return <span className={`badge ${cls}`}>{label}</span>
}

export function SensitiveMark({ label }) {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--warn)]" title={label}>
      <AlertTriangle size={10} />
      {label}
    </span>
  )
}

export function NoAccess({ title, hint }) {
  return (
    <div className="card p-6 text-center">
      <div className="mx-auto w-10 h-10 rounded-full bg-[var(--warn-soft)] flex items-center justify-center mb-3">
        <Lock size={16} className="text-[var(--warn)]" />
      </div>
      <p className="text-[13px] font-semibold text-[var(--navy)]">{title}</p>
      <p className="text-[11.5px] text-[var(--muted)] mt-1.5 max-w-md mx-auto leading-relaxed">{hint}</p>
    </div>
  )
}

export function PermCell({ granted, restricted, denied, title }) {
  if (granted)
    return (
      <span
        className={`inline-flex items-center justify-center w-5 h-5 rounded ${
          restricted ? 'bg-[var(--info-soft)] text-[var(--info)]' : 'bg-[var(--pos-soft)] text-[#0a7a54]'
        }`}
        title={title}
      >
        <Check size={12} strokeWidth={2.6} />
      </span>
    )
  if (denied)
    return (
      <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-[var(--neg-soft)] text-[var(--neg)]" title={title}>
        <X size={12} strokeWidth={2.6} />
      </span>
    )
  return (
    <span className="inline-flex items-center justify-center w-5 h-5 rounded text-[var(--line-strong)]" title={title}>
      <Minus size={12} strokeWidth={2.6} />
    </span>
  )
}

export function Notice({ tone = 'info', children, className = '' }) {
  const map = {
    info: { bg: 'var(--info-soft)', border: 'rgba(37,99,235,0.18)', color: '#1d4ed8', Icon: ShieldAlert },
    warn: { bg: 'var(--warn-soft)', border: 'rgba(194,116,10,0.2)', color: 'var(--warn)', Icon: AlertTriangle },
    pos: { bg: 'var(--info-soft)', border: 'rgba(15,118,110,0.2)', color: '#0f766e', Icon: ShieldAlert },
    neg: { bg: 'var(--warn-soft)', border: 'rgba(185,28,28,0.22)', color: '#b91c1c', Icon: AlertTriangle },
  }[tone] || {
    bg: 'var(--info-soft)',
    border: 'rgba(37,99,235,0.18)',
    color: '#1d4ed8',
    Icon: ShieldAlert,
  }
  const Icon = map.Icon
  return (
    <div
      className={`flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2.5 ${className}`}
      style={{ background: map.bg, borderColor: map.border }}
    >
      <Icon size={13} className="shrink-0 mt-0.5" style={{ color: map.color }} />
      <p className="text-[11.5px] leading-relaxed" style={{ color: map.color }}>
        {children}
      </p>
    </div>
  )
}
