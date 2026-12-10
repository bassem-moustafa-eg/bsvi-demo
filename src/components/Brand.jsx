import React from 'react'
import { useLocale } from '../i18n/LocaleProvider'

/**
 * PVM brand system.
 * One geometry (a rising three-bar signal on a baseline, inside a squared
 * field) drawn at every size, in colour and in single-colour variants.
 * Nothing here is re-generated per session — these are the approved marks.
 */

const NAVY = '#10243A'
const TEAL = '#14B8A6'
const TEAL_LIGHT = '#5EEAD4'

function Bars({ tone = 'color', x = 0, y = 0 }) {
  const c = tone === 'color' ? { low: 0.5, mid: 1, high: TEAL_LIGHT } : { low: 0.55, mid: 0.85, high: 1 }
  return (
    <g transform={`translate(${x} ${y})`} fill="currentColor">
      <rect x="8" y="18.5" width="3.4" height="6" rx="1" fill={tone === 'color' ? TEAL : 'currentColor'} opacity={c.low} />
      <rect x="14.3" y="13.5" width="3.4" height="11" rx="1" fill={tone === 'color' ? TEAL : 'currentColor'} opacity={c.mid} />
      <rect x="20.6" y="8" width="3.4" height="16.5" rx="1" fill={tone === 'color' ? TEAL_LIGHT : 'currentColor'} opacity={c.high} />
      <path
        d="M8 27.2h16"
        stroke={tone === 'color' ? TEAL_LIGHT : 'currentColor'}
        strokeOpacity={tone === 'color' ? 0.35 : 0.4}
        strokeWidth="1"
        strokeLinecap="round"
      />
    </g>
  )
}

/** The symbol on its own: app icon, favicon source, sidebar compact. */
export function BrandMark({ size = 32, className = '', tone = 'color' }) {
  const bg = tone === 'color' ? NAVY : 'none'
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} role="img" aria-label="PVM">
      {tone === 'color' ? (
        <rect width="32" height="32" rx="8" fill={bg} />
      ) : (
        <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
      )}
      <g style={{ color: tone === 'color' ? TEAL : 'currentColor' }}>
        <Bars tone={tone === 'color' ? 'color' : 'mono'} />
      </g>
    </svg>
  )
}

/** Horizontal lockup: symbol + wordmark + descriptor. */
export function BrandHorizontal({ size = 32, tone = 'color', descriptor = true, className = '' }) {
  const { t } = useLocale()
  const ink = tone === 'color' ? NAVY : 'currentColor'
  const sub = tone === 'color' ? '#64748B' : 'currentColor'
  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      <BrandMark size={size} tone={tone} className="shrink-0" />
      <div className="min-w-0">
        <div className="text-[15px] font-semibold leading-none tracking-[0.14em]" style={{ color: ink }}>
          PVM
        </div>
        {descriptor ? (
          <div className="text-[9.5px] leading-tight mt-1 truncate" style={{ color: sub, opacity: tone === 'color' ? 1 : 0.75 }}>
            {t('app.fullName')}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** Stacked lockup: for square placements, report covers, login screens. */
export function BrandStacked({ size = 48, tone = 'color', descriptor = true, className = '' }) {
  const { t } = useLocale()
  const ink = tone === 'color' ? NAVY : 'currentColor'
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <BrandMark size={size} tone={tone} />
      <div className="text-[17px] font-semibold tracking-[0.2em] text-center" style={{ color: ink }}>
        PVM
      </div>
      {descriptor ? (
        <div
          className="text-[9px] uppercase tracking-[0.14em] text-center max-w-[190px] leading-snug"
          style={{ color: tone === 'color' ? '#64748B' : 'currentColor', opacity: tone === 'color' ? 1 : 0.75 }}
        >
          {t('app.fullName')}
        </div>
      ) : null}
    </div>
  )
}

/** Serialised SVG for downloads (asset export in the brand screen). */
export function brandSvg(kind = 'symbol', { descriptor = 'PROFIT VISIBILITY & DECISION INTELLIGENCE', size = 256 } = {}) {
  const bar = (x, y, h, o) =>
    `<rect x="${x}" y="${y}" width="3.4" height="${h}" rx="1" fill="#14B8A6" opacity="${o}"/>`
  const symbol =
    `<rect width="32" height="32" rx="8" fill="${NAVY}"/>` +
    bar(8, 18.5, 6, 0.55) +
    bar(14.3, 13.5, 11, 1) +
    `<rect x="20.6" y="8" width="3.4" height="16.5" rx="1" fill="${TEAL_LIGHT}"/>` +
    `<path d="M8 27.2h16" stroke="${TEAL_LIGHT}" stroke-opacity="0.35" stroke-width="1" stroke-linecap="round"/>`

  if (kind === 'symbol' || kind === 'app-icon') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" role="img" aria-label="PVM">${symbol}</svg>`
  }

  if (kind === 'horizontal') {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round(size * 0.28)}" viewBox="0 0 128 36" role="img" aria-label="PVM — Profit Visibility & Decision Intelligence">` +
      `<g transform="translate(2 2) scale(1)">${symbol}</g>` +
      `<text x="42" y="17" font-family="Inter, Helvetica, Arial, sans-serif" font-size="12" font-weight="600" letter-spacing="2.2" fill="${NAVY}">PVM</text>` +
      `<text x="42" y="27" font-family="Inter, Helvetica, Arial, sans-serif" font-size="4.2" letter-spacing="0.2" fill="#64748B">${descriptor}</text>` +
      `</svg>`
    )
  }

  // stacked
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" role="img" aria-label="PVM">` +
    `<g transform="translate(16 6)">${symbol}</g>` +
    `<text x="32" y="52" text-anchor="middle" font-family="Inter, Helvetica, Arial, sans-serif" font-size="8" font-weight="600" letter-spacing="2.6" fill="${NAVY}">PVM</text>` +
    `<text x="32" y="59" text-anchor="middle" font-family="Inter, Helvetica, Arial, sans-serif" font-size="2.6" letter-spacing="0.3" fill="#64748B">${descriptor}</text>` +
    `</svg>`
  )
}

export default function Brand({ compact = false, inverted = false }) {
  const { t } = useLocale()
  if (compact) return <BrandMark size={30} tone={inverted ? 'mono' : 'color'} className={inverted ? 'text-white' : ''} />
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <BrandMark size={32} className="shrink-0" />
      <div className="min-w-0">
        <div className={`text-[15px] font-semibold leading-none tracking-[0.14em] ${inverted ? 'text-white' : 'text-[var(--navy)]'}`}>
          PVM
        </div>
        <div className={`text-[9.5px] leading-tight mt-1 truncate ${inverted ? 'text-white/55' : 'text-[var(--muted)]'}`}>
          {t('app.fullName')}
        </div>
        <div className={`text-[8.5px] leading-tight mt-[3px] truncate uppercase tracking-[0.1em] ${inverted ? 'text-teal-300/70' : 'text-[#0d7d72]'}`}>
          {t('brand.by')}
        </div>
      </div>
    </div>
  )
}
