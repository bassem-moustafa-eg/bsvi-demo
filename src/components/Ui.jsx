import React from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { useLocale } from '../i18n/LocaleProvider'

export function Card({ className = '', children, as: Tag = 'div', ...rest }) {
  return (
    <Tag className={`card ${className}`} {...rest}>
      {children}
    </Tag>
  )
}

export function SectionHead({ title, hint, action, className = '' }) {
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold text-[var(--navy)] leading-tight">{title}</h2>
        {hint ? <p className="text-[11.5px] text-[var(--muted)] mt-1 leading-snug">{hint}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function Panel({ title, hint, action, children, className = '', bodyClass = '' }) {
  return (
    <Card className={`flex flex-col ${className}`}>
      <div className="px-4 pt-3.5 pb-2.5 border-b border-[var(--line)] flex items-start justify-between gap-2 flex-wrap">
        <SectionHead title={title} hint={hint} />
        {action}
      </div>
      <div className={`p-4 ${bodyClass}`}>{children}</div>
    </Card>
  )
}

const toneMap = {
  pos: { border: 'var(--pos)', text: 'text-[#0a7a54]', badge: 'badge-pos' },
  neg: { border: 'var(--neg)', text: 'text-[#b91c1c]', badge: 'badge-neg' },
  warn: { border: 'var(--warn)', text: 'text-[var(--warn)]', badge: 'badge-warn' },
  info: { border: 'var(--info)', text: 'text-[#1d4ed8]', badge: 'badge-info' },
  teal: { border: 'var(--teal)', text: 'text-[#0d7d72]', badge: 'badge-teal' },
  neutral: { border: 'var(--line-strong)', text: 'text-[var(--muted)]', badge: 'badge-neutral' },
}

export function Badge({ tone = 'neutral', children, className = '' }) {
  const t = toneMap[tone] || toneMap.neutral
  return <span className={`badge ${t.badge} ${className}`}>{children}</span>
}

export function Delta({ value, invert = false, label, className = '' }) {
  const { fmt, t } = useLocale()
  if (!value || value.pct == null) {
    return <span className={`text-[11px] text-[var(--muted)] ${className}`}>{label || ''}</span>
  }
  const positive = invert ? value.abs < 0 : value.abs > 0
  const negative = invert ? value.abs > 0 : value.abs < 0
  const Icon = value.flat ? Minus : value.abs > 0 ? ArrowUpRight : ArrowDownRight
  const color = positive ? 'text-[#0a7a54]' : negative ? 'text-[#b91c1c]' : 'text-[var(--muted)]'
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${color} ${className}`}>
      <Icon size={13} strokeWidth={2.2} />
      <span className="num">{fmt.num1(Math.abs(value.pct))}%</span>
      <span className="text-[var(--muted)] font-normal truncate">{label || t('common.vsPrev')}</span>
    </span>
  )
}

export function Kpi({ label, value, delta, hint, tone = 'neutral', invertDelta = false, icon: Icon }) {
  const t = toneMap[tone] || toneMap.neutral
  return (
    <div className="card px-4 py-3.5 relative overflow-hidden">
      <span
        aria-hidden
        className="absolute inset-y-0 start-0 w-[3px]"
        style={{ background: tone === 'neutral' ? 'var(--line)' : t.border }}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="kicker">{label}</span>
        {Icon ? <Icon size={14} className="text-[var(--line-strong)]" strokeWidth={2} /> : null}
      </div>
      <div className="mt-1.5 text-[21px] leading-7 font-semibold tracking-tight text-[var(--navy)] num">{value}</div>
      <div className="mt-1 min-h-[16px] flex items-center">
        {delta ? <Delta value={delta} invert={invertDelta} /> : hint ? <span className="text-[11px] text-[var(--muted)]">{hint}</span> : null}
      </div>
    </div>
  )
}

export function Bar({ value, tone = 'teal', className = '' }) {
  const pct = Math.max(0, Math.min(100, value || 0))
  const colors = {
    teal: 'var(--teal)',
    pos: 'var(--pos)',
    neg: 'var(--neg)',
    warn: 'var(--warn)',
    navy: 'var(--navy)',
    info: 'var(--info)',
  }
  return (
    <div className={`bar-track ${className}`}>
      <div className="bar-fill" style={{ width: `${pct}%`, background: colors[tone] || colors.teal }} />
    </div>
  )
}

export function Segmented({ options, value, onChange, className = '' }) {
  return (
    <div className={`seg ${className}`} role="group">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          data-active={value === opt.value}
          onClick={() => onChange(opt.value)}
          aria-pressed={value === opt.value}
        >
          {opt.label}
          {opt.count != null ? <span className="ms-1 opacity-60 num">{opt.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function MonthSelect({ months, value, onChange, className = '' }) {
  const { fmt, t } = useLocale()
  return (
    <label className={`inline-flex items-center gap-2 ${className}`}>
      <span className="text-[11px] font-medium text-[var(--muted)] whitespace-nowrap">{t('common.period')}</span>
      <select className="input" value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={t('common.period')}>
        {months.map((m) => (
          <option key={m} value={m}>
            {fmt.monthLabel(m)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Empty({ title, hint, why }) {
  return (
    <div className="empty-note">
      <div className="mx-auto w-9 h-9 rounded-full bg-[var(--neutral-soft)] flex items-center justify-center mb-3">
        <span className="text-[var(--muted)] text-sm">–</span>
      </div>
      <p className="empty-note__title">{title}</p>
      {hint ? <p className="empty-note__why">{hint}</p> : null}
      {why ? <p className="empty-note__why">{why}</p> : null}
    </div>
  )
}

/** One loading shape for the whole app: it takes the form of what is coming. */
export function Skeleton({ lines = 3, block = false, className = '' }) {
  if (block) return <div className={`skeleton skeleton-block ${className}`} aria-hidden />
  return (
    <div className={className} aria-hidden>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton skeleton-line" style={{ width: `${100 - i * 12}%` }} />
      ))}
    </div>
  )
}

export function HealthPill({ score }) {
  const { t } = useLocale()
  const tone = score >= 75 ? 'pos' : score >= 60 ? 'teal' : score >= 45 ? 'warn' : 'neg'
  const band = score >= 75 ? 'health.strong' : score >= 60 ? 'health.stable' : score >= 45 ? 'health.watch' : 'health.atRisk'
  return (
    <div className="flex items-center gap-2 min-w-[104px]">
      <span className="num text-[12.5px] font-semibold text-[var(--navy)] w-7 text-end">{score}</span>
      <div className="flex-1">
        <Bar value={score} tone={tone} />
      </div>
      <span className="text-[10.5px] text-[var(--muted)] whitespace-nowrap">{t(band)}</span>
    </div>
  )
}

export function PageIntro({ title, subtitle, children }) {
  return (
    <div className="no-print flex flex-col md:flex-row md:items-end md:justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h1 className="text-[20px] md:text-[23px] font-semibold tracking-tight text-[var(--navy)] leading-tight">{title}</h1>
        <p className="text-[12.5px] text-[var(--muted)] mt-1 max-w-2xl leading-relaxed">{subtitle}</p>
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  )
}

export function Grid({ cols = 4, children, className = '' }) {
  const map = {
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-2 lg:grid-cols-4',
    5: 'grid-cols-2 lg:grid-cols-5',
    6: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6',
  }
  return <div className={`grid ${map[cols] || map[4]} gap-3 ${className}`}>{children}</div>
}
