import React, { useState } from 'react'
import {
  Activity, ArrowDownRight, Bell, Building2, Check, ClipboardList, Copy, Download,
  LayoutDashboard, LineChart, Receipt, Search, Settings, ShieldCheck, Users, Wallet,
} from 'lucide-react'
import { Card, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import Brand, { BrandHorizontal, BrandMark, BrandStacked, brandSvg } from '../components/Brand'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { download } from '../lib/download'

const COLORS = [
  { token: '--navy', hex: '#10243A', nameKey: 'brd.cNavy', useKey: 'brd.cNavyUse', onDark: true },
  { token: '--navy-2', hex: '#183651', nameKey: 'brd.cNavy2', useKey: 'brd.cNavy2Use', onDark: true },
  { token: '--teal', hex: '#14B8A6', nameKey: 'brd.cTeal', useKey: 'brd.cTealUse' },
  { token: '--teal-soft', hex: '#E6F7F4', nameKey: 'brd.cTealSoft', useKey: 'brd.cTealSoftUse' },
  { token: '--bg', hex: '#F5F7FA', nameKey: 'brd.cBg', useKey: 'brd.cBgUse' },
  { token: '--ink', hex: '#1F2937', nameKey: 'brd.cInk', useKey: 'brd.cInkUse', onDark: true },
  { token: '--muted', hex: '#64748B', nameKey: 'brd.cMuted', useKey: 'brd.cMutedUse' },
  { token: '--line', hex: '#E2E8F0', nameKey: 'brd.cLine', useKey: 'brd.cLineUse' },
]

const STATUS_COLORS = [
  { hex: '#0E9F6E', key: 'brd.sPos' },
  { hex: '#DC2626', key: 'brd.sNeg' },
  { hex: '#C2740A', key: 'brd.sWarn' },
  { hex: '#2563EB', key: 'brd.sInfo' },
  { hex: '#94A3B8', key: 'brd.sNeutral' },
]

const ICONS = [LayoutDashboard, LineChart, Activity, Wallet, Receipt, ClipboardList, Users, ShieldCheck, Building2, Bell, Search, Settings]

export default function BrandSystem() {
  const { t, pick } = useLocale()
  const { can, me } = useGovernance()
  const [copied, setCopied] = useState(null)
  const [saveError, setSaveError] = useState(null)

  const save = async (kind, filename) => {
    setSaveError(null)
    try {
      const svg = brandSvg(kind, { descriptor: t('app.fullName') })
      await download.saveFile(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, filename)
    } catch (err) {
      setSaveError(err?.say || t('brd.saveFailed'))
    }
  }

  const copy = async (hex) => {
    try {
      await navigator.clipboard.writeText(hex)
      setCopied(hex)
      setTimeout(() => setCopied(null), 1400)
    } catch {
      setCopied(null)
    }
  }

  if (!can('configuration.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.brand')} subtitle={t('brd.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.brand')} subtitle={t('brd.sub')} />

      {saveError ? <Notice tone="warn" className="mb-3">{saveError}</Notice> : null}
      <Notice className="mb-3">{t('brd.originalNote')}</Notice>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-3 items-start">
        <div className="space-y-3">
          <Panel title={t('brd.logos')} hint={t('brd.logosHint')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-4 py-6 flex flex-col items-center gap-3">
                <BrandHorizontal size={34} />
                <span className="text-[10px] text-[var(--muted)]">{t('brd.horizontal')}</span>
                <button type="button" className="btn !h-7 !text-[11px]" onClick={() => save('horizontal', 'pvm-logo-horizontal.svg')}>
                  <Download size={11} /> SVG
                </button>
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-4 py-6 flex flex-col items-center gap-3">
                <BrandStacked size={44} />
                <span className="text-[10px] text-[var(--muted)]">{t('brd.stacked')}</span>
                <button type="button" className="btn !h-7 !text-[11px]" onClick={() => save('stacked', 'pvm-logo-stacked.svg')}>
                  <Download size={11} /> SVG
                </button>
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] px-4 py-6 flex flex-col items-center gap-3">
                <div className="flex items-end gap-4">
                  <BrandMark size={44} />
                  <BrandMark size={28} />
                  <BrandMark size={20} />
                </div>
                <span className="text-[10px] text-[var(--muted)]">{t('brd.symbol')}</span>
                <button type="button" className="btn !h-7 !text-[11px]" onClick={() => save('symbol', 'pvm-symbol.svg')}>
                  <Download size={11} /> SVG
                </button>
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--navy)] px-4 py-6 flex flex-col items-center gap-3">
                <div className="flex items-center gap-4 text-white">
                  <BrandMark size={40} tone="mono" className="text-white" />
                  <BrandHorizontal size={30} tone="mono" className="text-white" descriptor={false} />
                </div>
                <span className="text-[10px] text-white/60">{t('brd.monochrome')}</span>
                <button type="button" className="btn !h-7 !text-[11px]" onClick={() => save('symbol', 'pvm-symbol-mono.svg')}>
                  <Download size={11} /> SVG
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5">
                <div className="kicker mb-1">{t('brd.clearSpace')}</div>
                <div className="flex items-center justify-center py-2">
                  <div className="border border-dashed border-[var(--teal)] p-3 rounded">
                    <BrandMark size={36} />
                  </div>
                </div>
                <p className="text-[10.5px] text-[var(--muted)] leading-relaxed">{t('brd.clearSpaceBody')}</p>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2.5">
                <div className="kicker mb-1">{t('brd.minSize')}</div>
                <ul className="text-[10.5px] text-[var(--muted)] space-y-1 mt-1 leading-relaxed">
                  <li>· {t('brd.minSymbol')}</li>
                  <li>· {t('brd.minLockup')}</li>
                  <li>· {t('brd.iconNote')}</li>
                </ul>
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="text-[10px] text-[var(--muted)]">{t('brd.favicon')}</span>
                  <BrandMark size={16} />
                </div>
              </div>
            </div>
          </Panel>

          <Panel title={t('brd.colors')} hint={t('brd.colorsHint')}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.token}
                  type="button"
                  onClick={() => copy(c.hex)}
                  className="text-start rounded-[var(--radius-sm)] border border-[var(--line)] overflow-hidden hover:border-[var(--line-strong)]"
                  title={t('brd.copy')}
                >
                  <div className="h-12 flex items-end justify-end p-1.5" style={{ background: c.hex }}>
                    {copied === c.hex ? (
                      <Check size={12} className={c.onDark ? 'text-white' : 'text-[var(--navy)]'} />
                    ) : (
                      <Copy size={11} className={c.onDark ? 'text-white/70' : 'text-[var(--navy)]/50'} />
                    )}
                  </div>
                  <div className="px-2 py-1.5">
                    <div className="text-[11px] font-medium text-[var(--navy)]">{t(c.nameKey)}</div>
                    <div className="text-[10px] text-[var(--muted)] num">{c.hex}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-3">
              <div className="kicker mb-1.5">{t('brd.statusColors')}</div>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_COLORS.map((s) => (
                  <span
                    key={s.hex}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] px-2 py-0.5 text-[10.5px] text-[var(--ink-soft)]"
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.hex }} />
                    {t(s.key)}
                  </span>
                ))}
              </div>
              <p className="text-[10.5px] text-[var(--muted)] mt-1.5 leading-relaxed">{t('brd.statusNote')}</p>
            </div>
          </Panel>

          <Panel title={t('brd.typography')} hint={t('brd.typographyHint')}>
            <div className="space-y-2.5">
              <div>
                <div className="text-[10.5px] text-[var(--muted)] num">Inter · 600</div>
                <div className="text-[23px] font-semibold tracking-tight text-[var(--navy)]">Profit Visibility</div>
              </div>
              <div>
                <div className="text-[10.5px] text-[var(--muted)]">IBM Plex Sans Arabic · 600</div>
                <div className="text-[22px] font-semibold text-[var(--navy)]" dir="rtl">
                  وضوح الربح والقرار
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[10.5px] text-[var(--muted)]">{t('brd.tBody')}</div>
                  <p className="text-[12px] text-[var(--ink)] leading-relaxed">{t('brd.tBodySample')}</p>
                </div>
                <div>
                  <div className="text-[10.5px] text-[var(--muted)]">{t('brd.tNumbers')}</div>
                  <p className="text-[12px] text-[var(--navy)] num font-medium">1,284,500 · 18.4% · 92.1%</p>
                  <p className="text-[10px] text-[var(--muted)] mt-1">{t('brd.tNumbersNote')}</p>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="kicker mb-2">{t('brd.iconography')}</div>
            <div className="flex flex-wrap gap-2 text-[var(--navy)]">
              {ICONS.map((Icon, i) => (
                <span key={i} className="w-8 h-8 rounded-[var(--radius-sm)] border border-[var(--line)] flex items-center justify-center">
                  <Icon size={15} strokeWidth={1.8} />
                </span>
              ))}
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-2 leading-relaxed">{t('brd.iconBody')}</p>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('brd.charts')}</div>
            <div className="flex items-end gap-1.5 h-16">
              {[38, 62, 48, 74, 56, 88].map((h, i) => (
                <div
                  key={i}
                  className="flex-1 rounded-t-[3px]"
                  style={{ height: `${h}%`, background: i === 5 ? 'var(--teal)' : 'var(--navy-3)', opacity: i === 5 ? 1 : 0.75 }}
                />
              ))}
            </div>
            <div className="flex items-center gap-2 mt-2 text-[10.5px] text-[var(--muted)]">
              <ArrowDownRight size={11} className="text-[var(--neg)]" />
              {t('brd.chartNote')}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('brd.accessibility')}</div>
            <ul className="space-y-1.5">
              {['brd.a11y1', 'brd.a11y2', 'brd.a11y3', 'brd.a11y4'].map((k) => (
                <li key={k} className="flex gap-2 text-[11px] text-[var(--muted)] leading-relaxed">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--teal)] shrink-0" />
                  {t(k)}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('brd.assets')}</div>
            <p className="text-[10.5px] text-[var(--muted)] leading-relaxed mb-2">{t('brd.assetsNote')}</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="btn !h-7 !text-[11px]" onClick={() => save('app-icon', 'pvm-app-icon.svg')}>
                <Download size={11} /> {t('brd.appIcon')}
              </button>
              <button type="button" className="btn !h-7 !text-[11px]" onClick={() => save('symbol', 'pvm-favicon.svg')}>
                <Download size={11} /> {t('brd.favicon')}
              </button>
            </div>
            <div className="mt-2.5 pt-2.5 border-t border-[var(--line)] flex items-center gap-2">
              <Brand size={22} compact />
              <span className="text-[10.5px] text-[var(--muted)]">{t('brd.versionLine')}</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
