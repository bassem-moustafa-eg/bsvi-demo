import React from 'react'
import { useLocale } from '../i18n/LocaleProvider'

/**
 * BSVI Technology identity.
 *
 * The mark is original geometry — an analytical lattice: three connected nodes
 * on a rising arc closing onto a single apex node, inside a squared field.
 * It is drawn once here and reused everywhere (sidebar, header, About screen,
 * invitation and report signatures, exported SVG). It is deliberately NOT a
 * resemblance of any existing technology brand.
 */

export const BSVI_NAVY = '#10243A'
export const BSVI_TEAL = '#14B8A6'
export const BSVI_TEAL_LIGHT = '#5EEAD4'

function Lattice({ tone = 'color' }) {
  const stroke = tone === 'color' ? BSVI_TEAL : 'currentColor'
  const accent = tone === 'color' ? BSVI_TEAL_LIGHT : 'currentColor'
  return (
    <g>
      <path
        d="M9.4 21.6 L16 10.4 L22.6 21.6"
        fill="none"
        stroke={stroke}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={tone === 'color' ? 0.9 : 0.75}
      />
      <path
        d="M16 10.4 V21.6"
        stroke={accent}
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity={tone === 'color' ? 0.55 : 0.5}
      />
      <path
        d="M9.4 21.6 H22.6"
        stroke={stroke}
        strokeWidth="1"
        strokeLinecap="round"
        opacity={tone === 'color' ? 0.3 : 0.35}
      />
      <circle cx="16" cy="10.4" r="2.05" fill={accent} />
      <circle cx="9.4" cy="21.6" r="1.75" fill={stroke} opacity={tone === 'color' ? 0.85 : 0.8} />
      <circle cx="22.6" cy="21.6" r="1.75" fill={stroke} opacity={tone === 'color' ? 0.85 : 0.8} />
      <circle cx="16" cy="21.6" r="1.25" fill={accent} opacity={tone === 'color' ? 0.7 : 0.6} />
    </g>
  )
}

/** Symbol-only mark. */
export function BsviMark({ size = 32, tone = 'color', className = '', label = 'BSVI Technology' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} role="img" aria-label={label}>
      {tone === 'color' ? (
        <rect width="32" height="32" rx="8.5" fill={BSVI_NAVY} />
      ) : (
        <rect x="0.8" y="0.8" width="30.4" height="30.4" rx="7.7" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
      )}
      <Lattice tone={tone} />
    </svg>
  )
}

const inkOf = (tone) => (tone === 'color' ? BSVI_NAVY : undefined)

/** Horizontal lockup: mark + BSVI Technology wordmark. */
export function BsviLockup({ size = 30, tone = 'color', className = '', showTagline = false }) {
  const { lang } = useLocale()
  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      <BsviMark size={size} tone={tone} className="shrink-0" />
      <div className="min-w-0">
        <div
          className={`text-[13px] font-semibold leading-none tracking-[0.06em] ${tone === 'color' ? '' : 'text-current'}`}
          style={{ color: inkOf(tone) }}
        >
          BSVI <span style={{ color: tone === 'color' ? BSVI_TEAL : undefined }}>TECHNOLOGY</span>
        </div>
        <div
          className="text-[9px] leading-tight mt-1 truncate"
          style={{ color: tone === 'color' ? '#64748B' : undefined, opacity: tone === 'color' ? 1 : 0.7 }}
        >
          {showTagline
            ? lang === 'ar'
              ? 'نبني أنظمة ذكية لقرارات أعمال أفضل'
              : 'Building Intelligent Systems for Better Business Decisions'
            : lang === 'ar'
              ? 'أنظمة ذكية للأعمال'
              : 'Intelligent Systems'}
        </div>
      </div>
    </div>
  )
}

/** Product lockup: PVM mark + "PVM by BSVI Technology" signature. */
export function ProductSignature({ size = 30, tone = 'color', className = '' }) {
  const { t } = useLocale()
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <BsviMark size={size} tone={tone} />
      <div className="min-w-0 leading-tight">
        <div
          className="text-[13px] font-semibold tracking-[0.12em]"
          style={{ color: inkOf(tone) }}
        >
          PVM
        </div>
        <div className="text-[9.5px]" style={{ color: tone === 'color' ? '#64748B' : undefined, opacity: tone === 'color' ? 1 : 0.75 }}>
          {t('brand.by')}
        </div>
      </div>
    </div>
  )
}

/** Serializable SVG files for the brand screen. */
export function bsviSvg(kind = 'symbol', { size = 256, descriptor = 'INTELLIGENT SYSTEMS' } = {}) {
  const lattice =
    '<path d="M9.4 21.6 L16 10.4 L22.6 21.6" fill="none" stroke="#14B8A6" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>' +
    '<path d="M16 10.4 V21.6" stroke="#5EEAD4" stroke-width="1.2" stroke-linecap="round" opacity="0.55"/>' +
    '<path d="M9.4 21.6 H22.6" stroke="#14B8A6" stroke-width="1" stroke-linecap="round" opacity="0.3"/>' +
    '<circle cx="16" cy="10.4" r="2.05" fill="#5EEAD4"/>' +
    '<circle cx="9.4" cy="21.6" r="1.75" fill="#14B8A6" opacity="0.85"/>' +
    '<circle cx="22.6" cy="21.6" r="1.75" fill="#14B8A6" opacity="0.85"/>' +
    '<circle cx="16" cy="21.6" r="1.25" fill="#5EEAD4" opacity="0.7"/>'
  const symbol = `<rect width="32" height="32" rx="8.5" fill="${BSVI_NAVY}"/>${lattice}`

  if (kind === 'symbol') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" role="img" aria-label="BSVI Technology">${symbol}</svg>`
  }
  if (kind === 'mono') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" role="img" aria-label="BSVI Technology"><rect x="0.8" y="0.8" width="30.4" height="30.4" rx="7.7" fill="none" stroke="#FFFFFF" stroke-width="1.4" opacity="0.55"/><g stroke="#FFFFFF" fill="#FFFFFF">${
      '<path d="M9.4 21.6 L16 10.4 L22.6 21.6" fill="none" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>' +
      '<circle cx="16" cy="10.4" r="2.05" fill="#FFFFFF"/>' +
      '<circle cx="9.4" cy="21.6" r="1.75" fill="#FFFFFF" opacity="0.85"/>' +
      '<circle cx="22.6" cy="21.6" r="1.75" fill="#FFFFFF" opacity="0.85"/>'
    }</g></svg>`
  }
  if (kind === 'horizontal') {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round(size * 0.3)}" viewBox="0 0 146 44" role="img" aria-label="BSVI Technology">` +
      `<g transform="translate(3 6)">${symbol}</g>` +
      `<text x="43" y="21" font-family="Inter, Helvetica, Arial, sans-serif" font-size="11" font-weight="600" letter-spacing="0.6" fill="${BSVI_NAVY}">BSVI <tspan fill="#0d9488">TECHNOLOGY</tspan></text>` +
      `<text x="43" y="31" font-family="Inter, Helvetica, Arial, sans-serif" font-size="4.4" letter-spacing="0.3" fill="#64748B">${descriptor}</text>` +
      `</svg>`
    )
  }
  // product lockup
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round(size * 0.32)}" viewBox="0 0 156 50" role="img" aria-label="PVM by BSVI Technology">` +
    `<g transform="translate(4 9)">${symbol}</g>` +
    `<text x="44" y="22" font-family="Inter, Helvetica, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="2.4" fill="${BSVI_NAVY}">PVM</text>` +
    `<text x="44" y="33" font-family="Inter, Helvetica, Arial, sans-serif" font-size="5.6" letter-spacing="0.4" fill="#64748B">by BSVI Technology</text>` +
    `</svg>`
  )
}

/** Report / email signature block used on exports and invitations. */
export function reportSignature() {
  return 'PVM — Profit Visibility & Decision Intelligence\nDeveloped by BSVI Technology'
}

export default BsviMark
