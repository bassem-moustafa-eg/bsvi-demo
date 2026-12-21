import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import SaveStatus from './SaveStatus'
import { messages } from '../i18n/messages'
import { sectorById } from '../data/sectorProfiles'
import { useSectorPref } from '../lib/sectorPref'
import {
  Bell,
  ChevronRight,
  Globe,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
  AlertTriangle,
  ChevronDown,
  Layers,
  LogOut,
  UserRound,
  Palette,
  Check,
  Eye,
} from 'lucide-react'
import Brand from './Brand'
import RouteBoundary from './RouteBoundary'
import CopilotDock from './CopilotDock'
import { Modal } from './GovUi'
import { useGovernance } from '../data/GovernanceProvider'
import { useAuth } from '../auth/AuthProvider'
import { guestExpiry } from '../lib/guest'
import { useLocale } from '../i18n/LocaleProvider'
import { useTerm } from '../data/SectorProvider'
import { useTheme } from '../theme/ThemeProvider'
import { NAV, findNavItem } from '../data/nav'
import { navForRoles } from '../data/navByRole'
import { Skeleton } from './Ui'
import DataCoverage from './DataCoverage'
import { useData } from '../data/DataProvider'
import { auth } from '../lib/auth'
import { branchRollup, deriveAlerts, alertCopy } from '../data/analytics'
import { alertThresholds } from '../data/platform'
import { supabase } from '../lib/backend'
import { select } from '../lib/store'

const PORTAL_HOST = () => document.getElementById('app-shell') || document.body

function useScrollReset(ref) {
  const { pathname } = useLocation()
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0
  }, [pathname, ref])
}

const NAV_OPEN_KEY = 'pvm.nav.openGroup'

function NavItems({ collapsed, onNavigate }) {
  const { t } = useLocale()
  // Subscribes the menu to the sector so its labels pick up the company's own
  // words as soon as the sector row arrives, not on the next navigation.
  useTerm('branches', '')
  const location = useLocation()
  const { user } = useAuth()
  // An investor-link guest sees a trimmed menu; the demo guest is shown the
  // whole product read-only, because the point of the demo is the whole product.
  const guest = Boolean(user?.isGuest) && !user?.isDemoTenant
  const GUEST_HIDDEN = new Set(['administration', 'access', 'operations'])
  // A signed-in person sees the part of the product their role works in, in the
  // order that role works in. The demo guest keeps the whole product, because
  // the demo is the product; an investor-link guest keeps the trimmed menu.
  // Neither the sector nor the role removes access — routes stay reachable.
  const roleIds = user?.roleIds || (user?.role ? [user.role] : [])
  const roleSections = useMemo(
    () => (guest || !roleIds.length ? NAV : navForRoles(roleIds)),
    [guest, roleIds.join(',')],
  )
  const baseSections = guest ? NAV.filter((sec) => !GUEST_HIDDEN.has(sec.id)) : roleSections
  // The chosen sector decides the order of the groups, which screens it puts
  // first, and which screens it leaves out of the menu because that sector does
  // not work in them. A route left out of the menu still opens if it is typed:
  // the sector arranges the work, it does not take access away.
  const sectorId = useSectorPref()
  const profile = sectorById(sectorId)
  const sections = useMemo(() => {
    if (!profile) return baseSections
    const groupRank = (id) => {
      const at = profile.navOrder.indexOf(id)
      return at === -1 ? 99 : at
    }
    const screenRank = (item) => {
      const at = profile.firstScreens.indexOf(item.path)
      return at === -1 ? 99 : at
    }
    return [...baseSections]
      .sort((a, b) => groupRank(a.id) - groupRank(b.id))
      .map((sec) => ({
        ...sec,
        items: sec.items
          .filter((item) => !profile.hidden.includes(item.path))
          .sort((a, b) => screenRank(a) - screenRank(b)),
      }))
  }, [baseSections, profile])
  const current = findNavItem(location.pathname)
  const currentSection = current?.section || sections[0]?.id

  // One group at a time: the one this screen belongs to, unless the reader
  // opened another. The choice survives a reload.
  const [openId, setOpenId] = useState(() => {
    try {
      return localStorage.getItem(NAV_OPEN_KEY) || currentSection
    } catch {
      return currentSection
    }
  })
  const [query, setQuery] = useState('')

  // Follow the screen when it moves to another group, but leave the reader's
  // remembered choice alone on a plain reload.
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    if (!currentSection) return
    setOpenId(currentSection)
    try {
      localStorage.setItem(NAV_OPEN_KEY, currentSection)
    } catch {
      /* private mode: the group still follows the screen for this visit */
    }
  }, [currentSection])

  function chooseGroup(id) {
    const next = openId === id ? null : id
    setOpenId(next)
    try {
      if (next) localStorage.setItem(NAV_OPEN_KEY, next)
      else localStorage.removeItem(NAV_OPEN_KEY)
    } catch {
      /* private mode */
    }
  }

  const q = query.trim().toLowerCase()
  const labelOf = (item) => t(`nav.${item.id}`)
  const groupOf = (section) => t(`nav.section.${section.id}`)
  const matches = (section, item) =>
    !q ||
    labelOf(item).toLowerCase().includes(q) ||
    groupOf(section).toLowerCase().includes(q) ||
    item.path.toLowerCase().includes(q)

  function renderLink(item) {
    // `/admin` is a section landing page — it must not stay highlighted
    // on every page beneath it, so it matches exactly.
    const active =
      item.path === '/' || item.id === 'adminHome'
        ? location.pathname === item.path
        : location.pathname === item.path || location.pathname.startsWith(item.path + '/')
    const Icon = item.icon
    return (
      <Link
        key={item.id}
        to={item.path}
        onClick={onNavigate}
        data-active={active}
        title={collapsed ? labelOf(item) : undefined}
        className={`navlink ${collapsed ? 'justify-center px-0' : ''}`}
      >
        <Icon size={15} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" />
        {!collapsed && (
          <>
            <span className="truncate flex-1">{labelOf(item)}</span>
            {!item.live && (
              <span
                aria-label={t('common.planned')}
                title={t('common.planned')}
                className="w-1.5 h-1.5 rounded-full bg-white/25 shrink-0"
              />
            )}
          </>
        )}
        {collapsed && !item.live && (
          <span className="absolute top-1.5 end-1.5 w-1 h-1 rounded-full bg-white/30" />
        )}
      </Link>
    )
  }

  // Collapsed to icons: there is no room for groups or a filter, so every
  // screen stays one click away in its own section order.
  if (collapsed) {
    return (
      <>
        {sections.map((section) => (
          <div key={section.id} className="mb-2 space-y-0.5">
            {section.items.map((item) => renderLink(item))}
          </div>
        ))}
      </>
    )
  }

  const anyMatch = sections.some((section) => section.items.some((item) => matches(section, item)))

  return (
    <>
      <div className="px-1 mb-2">
        <div className="relative">
          <Search size={13} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('nav.filter')}
            aria-label={t('nav.filter')}
            className="w-full rounded-md bg-white/10 ps-7 pe-2 py-1.5 text-[11.5px] text-white placeholder:text-white/40 outline-none focus:bg-white/15"
          />
        </div>
      </div>

      {sections.map((section) => {
        const items = q ? section.items.filter((item) => matches(section, item)) : section.items
        if (!items.length) return null
        const isOpen = q ? true : openId === section.id
        return (
          <div key={section.id} className="mb-1">
            <button
              type="button"
              onClick={() => (q ? undefined : chooseGroup(section.id))}
              aria-expanded={isOpen}
              className="w-full flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.11em] text-white/40 transition hover:text-white/75"
            >
              <span className="truncate flex-1 text-start">{groupOf(section)}</span>
              <span className="num text-[9.5px] text-white/25">{section.items.length}</span>
              <ChevronDown size={12} className={`shrink-0 transition ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen ? <div className="mt-0.5 space-y-0.5">{items.map((item) => renderLink(item))}</div> : null}
          </div>
        )
      })}

      {q && !anyMatch ? <p className="px-2.5 py-2 text-[11px] text-white/45">{t('nav.noMatch')}</p> : null}
    </>
  )
}

function OrgContext({ collapsed }) {
  const { t, lang } = useLocale()
  // The company the signed-in person belongs to. Postgres only ever returns
  // their own tenant row, so this cannot leak another company's name.
  const [tenant, setTenant] = useState(null)
  useEffect(() => {
    let live = true
    supabase
      .from('tenants')
      .select('id,name,name_ar,sector_id')
      .limit(1)
      .then(({ data }) => {
        if (live) setTenant(data?.[0] || null)
      })
    return () => {
      live = false
    }
  }, [])
  const name = tenant ? (lang === 'ar' ? tenant.name_ar || tenant.name : tenant.name) : t('org.name')
  const initials = (tenant?.name || 'PVM')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase()
  const branches = select('branches', {}, { limit: 0 }) || []
  const branchWord = useTerm('branches', t('sec.branchWord'))
  // Counted from the rows in scope, for every company. The line used to be a
  // fixed sentence for one tenant ("9 governorates · 18 branches · 8 onboarding"),
  // which drifted from the data and was the first thing a visitor read.
  const activeBranches = branches.filter((b) => (b.status || 'active') === 'active').length
  const onboarding = branches.length - activeBranches
  const governorates = new Set(branches.map((b) => b.govEn).filter(Boolean)).size
  const scope = [
    `${branches.length} ${branchWord}`,
    governorates ? `${governorates} ${t('org.govWord')}` : null,
    onboarding ? `${onboarding} ${t('org.onboardingWord')}` : null,
  ].filter(Boolean).join(' · ')
  if (collapsed) {
    return (
      <div className="mx-auto mb-3 w-9 h-9 rounded-md bg-white/5 border border-white/10 flex items-center justify-center text-[10px] font-semibold text-teal-200">
        {tenant ? initials : 'NGF'}
      </div>
    )
  }
  return (
    <div className="mb-3 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[11.5px] font-semibold text-white/90 truncate">{name}</span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 rounded-sm bg-teal-400/15 px-1.5 py-[1px] text-[9px] font-medium text-teal-200 border border-teal-300/20">
          <span className="w-1 h-1 rounded-full bg-teal-300" />
          {t('org.demo')}
        </span>
        <span className="text-[9.5px] text-white/40">{scope}</span>
      </div>
    </div>
  )
}

function IdentityBlock({ collapsed }) {
  const { t, pick } = useLocale()
  const { me, users, roles, setIdentity } = useGovernance()
  const [open, setOpen] = useState(false)

  if (!me) return null
  const roleNames = (me.roleIds || [])
    .map((id) => {
      const r = roles.find((x) => x.id === id)
      return r ? pick(r, 'name') : id
    })
    .join(' · ')
  const initial = String(me.nameEn || '?').charAt(0).toUpperCase()
  const scopeText = !me.scopeType || me.scopeType === 'tenant' ? t('scope.tenant') : me.scopeId || '—'

  return (
    <>
      {collapsed ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mx-auto mb-2 w-9 h-9 rounded-full bg-[var(--teal)] text-[#06302c] flex items-center justify-center text-[11px] font-bold"
          title={me.nameEn}
          aria-label={t('gov.actingAs')}
        >
          {initial}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full mb-2 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-2 text-start hover:bg-white/[0.08]"
        >
          <span className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[var(--teal)] text-[#06302c] flex items-center justify-center text-[10px] font-bold shrink-0">
              {initial}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-white/90 truncate">{pick(me, 'name')}</span>
              <span className="block text-[9.5px] text-white/45 truncate">{roleNames || t('usr.noRoles')}</span>
            </span>
            <ChevronUpDownIcon />
          </span>
          <span className="mt-1 flex items-center gap-1 text-[9px] text-white/40">
            <span className="w-1 h-1 rounded-full bg-[var(--teal)]" />
            {t('gov.actingAs')} · {scopeText}
          </span>
        </button>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('gov.switchIdentity')}
        subtitle={t('gov.switchIdentitySub')}
      >
        <div className="space-y-1">
          {users.map((u) => {
            const roleName = (u.roleIds || [])
              .map((id) => {
                const r = roles.find((x) => x.id === id)
                return r ? pick(r, 'name') : id
              })
              .join(' · ')
            const active = u.id === me.id
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setIdentity(u.id)
                  setOpen(false)
                }}
                className={`w-full flex items-center gap-2 rounded-[var(--radius-sm)] border px-2.5 py-2 text-start ${
                  active ? 'border-[var(--teal)] bg-[var(--teal-soft)]' : 'border-[var(--line)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <span className="w-6 h-6 rounded-full bg-[var(--navy)] text-white flex items-center justify-center text-[10px] font-semibold shrink-0">
                  {String(u.nameEn || '?').charAt(0)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11.5px] font-medium text-[var(--ink)] truncate">{pick(u, 'name')}</span>
                  <span className="block text-[10px] text-[var(--muted)] truncate">{roleName || t('usr.noRoles')}</span>
                </span>
                {u.status !== 'active' ? (
                  <span className="badge badge-neutral shrink-0">{t(`usr.status.${u.status}`)}</span>
                ) : null}
              </button>
            )
          })}
        </div>
      </Modal>
    </>
  )
}

function ChevronUpDownIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-white/40 shrink-0">
      <path d="M8 9l4-4 4 4M8 15l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SidebarFooter({ collapsed, onToggleCollapse }) {
  const { t, lang, setLang } = useLocale()
  if (collapsed) {
    return (
      <div className="pt-2 border-t border-white/10 flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
          className="w-9 h-9 rounded-md hover:bg-white/10 flex items-center justify-center text-white/70"
          title={lang === 'ar' ? 'English' : 'العربية'}
          aria-label={t('common.language')}
        >
          <Globe size={15} />
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="w-9 h-9 rounded-md hover:bg-white/10 flex items-center justify-center text-white/60"
          aria-label={t('common.expand')}
          title={t('common.expand')}
        >
          <PanelLeftOpen size={15} />
        </button>
      </div>
    )
  }
  return (
    <div className="pt-2 border-t border-white/10 space-y-2">
      <div className="flex items-center gap-1.5 px-2 text-[9.5px] text-white/35">
        <span className="w-1.5 h-1.5 rounded-full bg-white/25" />
        {t('common.planned')}
      </div>
      <div className="flex items-center gap-1.5">
        <div className="seg !bg-white/5 !border-white/10 flex-1">
          <button
            type="button"
            data-active={lang === 'en'}
            onClick={() => setLang('en')}
            className={lang === 'en' ? '!text-white' : '!text-white/50'}
          >
            English
          </button>
          <button
            type="button"
            data-active={lang === 'ar'}
            onClick={() => setLang('ar')}
            className={lang === 'ar' ? '!text-white' : '!text-white/50'}
          >
            العربية
          </button>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="w-8 h-8 rounded-md hover:bg-white/10 flex items-center justify-center text-white/60"
          aria-label={t('common.collapse')}
          title={t('common.collapse')}
        >
          <PanelLeftClose size={15} />
        </button>
      </div>
    </div>
  )
}

function SidebarBody({ collapsed, onToggleCollapse, onNavigate }) {
  return (
    <div className={`flex flex-col h-full ${collapsed ? 'px-2' : 'px-2.5'} py-3`}>
      <div className={collapsed ? 'flex justify-center mb-3' : 'px-1 mb-3'}>
        <Brand compact={collapsed} inverted />
      </div>
      <OrgContext collapsed={collapsed} />
      <nav className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
        <NavItems collapsed={collapsed} onNavigate={onNavigate} />
      </nav>
      <IdentityBlock collapsed={collapsed} />
      <SidebarFooter collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
    </div>
  )
}

function MobileDrawer({ open, onClose }) {
  const { t } = useLocale()
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 md:hidden">
      <div className="absolute inset-0 bg-[#0a1826]/55" onClick={onClose} aria-hidden />
      <div
        className="absolute inset-y-0 start-0 w-[268px] bg-[var(--navy)] shadow-2xl flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label={t('common.menu')}
      >
        <div className="flex items-center justify-between px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-2">
          <Brand inverted />
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-md text-white/70 hover:bg-white/10 flex items-center justify-center"
            aria-label={t('common.close')}
          >
            <X size={17} />
          </button>
        </div>
        <div className="flex-1 min-h-0 px-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+10px)]">
          <OrgContext collapsed={false} />
          <div className="h-full overflow-y-auto -mx-1 px-1 pb-4">
            <NavItems collapsed={false} onNavigate={onClose} />
          </div>
          <IdentityBlock collapsed={false} />
        </div>
      </div>
    </div>,
    PORTAL_HOST(),
  )
}

function NotificationsPanel({ alerts, onClose, onOpenAll }) {
  const { t, fmt, pick } = useLocale()
  return (
    <div className="absolute end-0 top-[calc(100%+8px)] w-[320px] max-w-[calc(100vw-24px)] card shadow-[var(--shadow-md)] overflow-hidden z-40">
      <div className="px-3 py-2.5 border-b border-[var(--line)] flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[var(--navy)]">{t('common.notifications')}</span>
        <span className="badge badge-neutral num">{fmt.num(alerts.length)}</span>
      </div>
      <div className="max-h-[300px] overflow-y-auto">
        {alerts.length === 0 ? (
          <div className="px-3 py-6 text-center text-[11.5px] text-[var(--muted)]">{t('myWorld.noAlerts')}</div>
        ) : (
          alerts.slice(0, 4).map((alert) => {
            const copy = alertCopy(alert, t, fmt, pick)
            return (
              <button
                key={alert.id}
                type="button"
                onClick={onOpenAll}
                className="w-full text-start px-3 py-2.5 border-b border-[#eef2f6] last:border-0 hover:bg-[#f8fafc] flex gap-2"
              >
                <AlertTriangle
                  size={14}
                  className={
                    alert.severity === 'critical'
                      ? 'text-[var(--neg)] shrink-0 mt-0.5'
                      : alert.severity === 'warning'
                        ? 'text-[var(--warn)] shrink-0 mt-0.5'
                        : 'text-[var(--info)] shrink-0 mt-0.5'
                  }
                />
                <span className="min-w-0">
                  <span className="block text-[11.5px] font-medium text-[var(--ink)] leading-snug">{copy.title}</span>
                  <span className="block text-[10.5px] text-[var(--muted)] leading-snug mt-0.5 truncate">{copy.body}</span>
                </span>
              </button>
            )
          })
        )}
      </div>
      <button
        type="button"
        onClick={onOpenAll}
        className="w-full text-center px-3 py-2 text-[11.5px] font-medium text-[var(--navy)] bg-[var(--surface-2)] hover:bg-[#f1f5f9] border-t border-[var(--line)]"
      >
        {t('common.viewAll')}
      </button>
    </div>
  )
}

function GlobalSearch({ mobileOpen, onClose }) {
  const { t, pick, fmt } = useLocale()
  const sectorWord = useTerm('branches', t('sec.branchWord'))
  const navigate = useNavigate()
  const { branches, plans, metrics, month } = useData()
  const { settings } = useGovernance()
  const [query, setQuery] = useState('')

  const alerts = useMemo(() => {
    if (!branches.length || !metrics.length || !month) return []
    return deriveAlerts(branchRollup(branches, metrics, month), metrics, month, alertThresholds(settings))
  }, [branches, metrics, month, settings])

  const q = query.trim().toLowerCase()
  const results = useMemo(() => {
    if (q.length < 1) return []
    const find = (rows, field) =>
      rows.filter((r) => String(pick(r, field) || '').toLowerCase().includes(q)).slice(0, 4)
    // Only locations that actually reported a period can be opened — an
    // onboarding branch has no figures to show yet.
    const reported = new Set(metrics.map((m) => m.branchId))
    return [
      {
        id: 'branches',
        label: t('search.branches'),
        items: find(branches.filter((b) => reported.has(b.id)), 'name').map((b) => ({ id: b.id, label: pick(b, 'name'), to: `/branch-health?branch=${b.id}` })),
      },
      { id: 'plans', label: t('search.plans'), items: find(plans, 'title').map((p) => ({ id: p.id, label: pick(p, 'title'), to: '/action-plans' })) },
      {
        id: 'alerts',
        label: t('search.alerts'),
        items: alerts
          .filter((a) => {
            const copy = alertCopy(a, t, fmt, pick)
            return copy.body.toLowerCase().includes(q) || copy.title.toLowerCase().includes(q)
          })
          .slice(0, 3)
          .map((a) => ({ id: a.id, label: pick(a, 'name'), to: '/early-warning' })),
      },
    ].filter((g) => g.items.length)
  }, [q, branches, plans, alerts, t, pick, fmt])

  const go = (to) => {
    setQuery('')
    onClose?.()
    navigate(to)
  }

  const body = (
    <div className="relative w-full">
      <Search size={14} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
      <input
        autoFocus={mobileOpen}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={sectorWord ? `${t('common.search').split(' ')[0]} ${sectorWord.toLowerCase()}, plans, warnings…` : t('common.search')}
        className="input w-full ps-8"
        aria-label={t('common.search')}
      />
      {q.length > 0 && (
        <div className="absolute start-0 end-0 top-[calc(100%+6px)] card shadow-[var(--shadow-md)] z-40 max-h-[340px] overflow-y-auto">
          {results.length === 0 ? (
            <div className="px-3 py-5 text-center text-[11.5px] text-[var(--muted)]">{t('common.searchEmpty')}</div>
          ) : (
            results.map((group) => (
              <div key={group.id}>
                <div className="px-3 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--muted)] bg-[var(--surface-2)] border-y border-[var(--line)]">
                  {group.label}
                </div>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.to)}
                    className="w-full text-start px-3 py-2 text-[12px] text-[var(--ink-soft)] hover:bg-[#f8fafc]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )

  if (mobileOpen) {
    return createPortal(
      <div className="fixed inset-x-0 top-0 z-50 md:hidden">
        <div className="bg-[var(--surface)] border-b border-[var(--line)] px-3 pt-[calc(env(safe-area-inset-top,0px)+8px)] pb-2.5 flex items-center gap-2">
          {body}
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 shrink-0 rounded-md hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--muted)]"
            aria-label={t('common.close')}
          >
            <X size={16} />
          </button>
        </div>
        <div className="fixed inset-0 top-[60px] bg-[#0a1826]/30" onClick={onClose} aria-hidden />
      </div>,
      PORTAL_HOST(),
    )
  }

  return <div className="hidden md:block w-[248px]">{body}</div>
}

/**
 * The sector, in the header on every screen.
 *
 * The sidebar item is easy to miss, and on a phone the sidebar is a drawer, so
 * the current sector sits in the top bar with its name visible and opens the
 * picker when pressed. It is a selector, not a label: the chevron says so.
 */
function SectorPill() {
  const { t, lang } = useLocale()
  const navigate = useNavigate()
  const profile = sectorById(useSectorPref())
  if (!profile) return null
  const name = lang === 'ar' ? profile.ar : profile.en
  return (
    <button
      type="button"
      onClick={() => navigate('/sector')}
      data-testid="sector-switch"
      title={`${name} · ${t('sector.switch')}`}
      aria-label={`${t('sector.switch')}: ${name}`}
      className="inline-flex h-9 max-w-[10.5rem] shrink items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2 text-[11px] font-medium text-[var(--ink-soft)] transition hover:border-[var(--teal)] hover:text-[var(--navy)] md:h-8 md:max-w-none md:px-2.5"
    >
      <Layers size={13} className="shrink-0 text-[#0d7d72]" />
      <span className="flex min-w-0 flex-col items-start leading-[1.15] md:flex-row md:items-center md:gap-1">
        <span className="max-w-full truncate text-[11px] font-semibold text-[var(--navy)]">{name}</span>
        <span className="max-w-full truncate text-[9px] text-[var(--muted)] md:text-[10.5px] md:font-normal">
          <span className="hidden md:inline">· </span>
          {t('sector.switch')}
        </span>
      </span>
      <ChevronDown size={12} className="shrink-0 text-[var(--muted)]" />
    </button>
  )
}

function AccountButton() {
  const { t, lang, setLang, pick } = useLocale()
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  if (!user) return null
  const name = pick(user, 'name') || user.email
  const initial = String(name).trim().charAt(0).toUpperCase()
  const roleLabel = (user.roleIds || []).join(' · ')
  const scopeLabel = pick(user, 'scopeLabel') || user.scopeId

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-lg ps-1 pe-2 py-1 transition-colors hover:bg-[var(--neutral-soft)]"
      >
        <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--navy)] text-[11px] font-semibold text-white">
          {initial}
        </span>
        <span className="hidden max-w-[150px] text-start leading-tight lg:block">
          <span className="block truncate text-[11.5px] font-medium text-[var(--navy)]">{name}</span>
          <span className="block truncate text-[10px] text-[var(--muted)]">{roleLabel}</span>
        </span>
        <ChevronDown size={13} className="hidden text-[var(--muted)] lg:block" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute end-0 top-[calc(100%+8px)] z-50 w-[268px] overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-[var(--shadow-md)]"
        >
          <div className="border-b border-[var(--line)] px-3.5 py-3">
            <div className="text-[12.5px] font-semibold text-[var(--navy)]">{name}</div>
            <div className="mt-0.5 truncate text-[11px] text-[var(--muted)]" dir="ltr">{user.email}</div>
            <dl className="mt-2.5 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <dt className="text-[10px] uppercase tracking-wide text-[var(--muted)]">{t('shell.role')}</dt>
                <dd className="max-w-[150px] text-end text-[10.5px] font-medium text-[var(--ink-soft)]">{roleLabel || '—'}</dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-[10px] uppercase tracking-wide text-[var(--muted)]">{t('shell.scope')}</dt>
                <dd className="max-w-[150px] text-end text-[10.5px] font-medium text-[var(--ink-soft)]">{scopeLabel}</dd>
              </div>
            </dl>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            className="flex w-full items-center gap-2 px-3.5 py-2.5 text-start text-[12px] text-[var(--ink-soft)] hover:bg-[var(--surface-2)]"
          >
            <Globe size={14} className="text-[var(--muted)]" />
            {t('shell.language')}
            <span className="ms-auto text-[11px] font-semibold text-[var(--navy)]">{lang === 'ar' ? 'العربية' : 'English'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => { setOpen(false); signOut() }}
            className="flex w-full items-center gap-2 border-t border-[var(--line)] px-3.5 py-2.5 text-start text-[12px] font-medium text-[#b91c1c] hover:bg-[var(--neg-soft)]"
          >
            <LogOut size={14} />
            {t('shell.signOut')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

/**
 * The bundle file the browser actually loaded. Two builds of this app look
 * identical on screen, so the footer names the file: if it does not match the
 * one just deployed, the reader is looking at a cached copy.
 */
const BUILD_FILE = (() => {
  try {
    const name = new URL(import.meta.url).pathname.split('/').pop() || ''
    return /^index-[A-Za-z0-9_-]+\.js$/.test(name) ? name : ''
  } catch {
    return ''
  }
})()

export default function AppShell() {
  const { t, lang } = useLocale()
  const location = useLocation()
  const scrollRef = useRef(null)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('pvm.collapsed') === '1'
    } catch {
      return false
    }
  })
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const notifRef = useRef(null)

  useScrollReset(scrollRef)

  // Corporate signature in the browser tab — the shell owns the document title.
  useEffect(() => {
    document.title = 'PVM — Profit Visibility & Decision Intelligence · BSVI Technology'
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('pvm.collapsed', collapsed ? '1' : '0')
    } catch {}
  }, [collapsed])

  useEffect(() => {
    setDrawerOpen(false)
    setNotifOpen(false)
  }, [location.pathname])

  const { branches, metrics, month, loading: dataLoading, error: dataError, refetch } = useData()
  const { settings } = useGovernance()
  const alerts = useMemo(() => {
    if (!branches.length || !metrics.length || !month) return []
    return deriveAlerts(branchRollup(branches, metrics, month), metrics, month, alertThresholds(settings))
  }, [branches, metrics, month, settings])

  const current = findNavItem(location.pathname)
  const sectionKey = current ? `nav.section.${current.section}` : null
  const criticalCount = alerts.filter((a) => a.severity === 'critical').length

  return (
    <div className="h-full flex bg-[var(--bg)]">
      <aside
        className={`app-sidebar hidden md:flex shrink-0 bg-[var(--navy)] transition-[width] duration-200 ${collapsed ? 'w-[64px]' : 'w-[248px]'}`}
      >
        <div className="w-full">
          <SidebarBody
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            onNavigate={() => {}}
          />
        </div>
      </aside>

      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="app-topbar shrink-0 bg-[var(--surface)] border-b border-[var(--line)] pt-[env(safe-area-inset-top,0px)] relative z-30">
          <div className="h-[54px] px-3 md:px-6 flex items-center gap-2 md:gap-4">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden w-9 h-9 -ms-1 rounded-md hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--navy)]"
              aria-label={t('common.menu')}
            >
              <Menu size={18} />
            </button>

            <div className="min-w-0 flex-1">
              <nav className="hidden md:flex items-center gap-1.5 text-[10.5px] text-[var(--muted)]" aria-label="Breadcrumb">
                <Link to="/" className="hover:text-[var(--navy)]">
                  {t('app.name')}
                </Link>
                {sectionKey && (
                  <>
                    <ChevronRight size={11} className="rtl-flip" />
                    <span>{t(sectionKey)}</span>
                  </>
                )}
                {current && (
                  <>
                    <ChevronRight size={11} className="rtl-flip" />
                    <span className="text-[var(--navy)] font-medium">{t(`nav.${current.id}`)}</span>
                  </>
                )}
              </nav>
              <div className="md:hidden text-[13px] font-semibold text-[var(--navy)] truncate">
                {current ? t(`nav.${current.id}`) : t('app.name')}
              </div>
            </div>

            <GlobalSearch mobileOpen={searchOpen} onClose={() => setSearchOpen(false)} />

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="md:hidden w-9 h-9 rounded-md hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--muted)]"
              aria-label={t('common.search')}
            >
              <Search size={17} />
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="w-9 h-9 rounded-md hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--muted)] relative"
                aria-label={t('common.notifications')}
                aria-expanded={notifOpen}
              >
                <Bell size={17} />
                {alerts.length > 0 && (
                  <span
                    className={`absolute top-1 end-1 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-semibold text-white flex items-center justify-center ${
                      criticalCount > 0 ? 'bg-[var(--neg)]' : 'bg-[var(--warn)]'
                    }`}
                  >
                    {alerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} aria-hidden />
                  <NotificationsPanel
                    alerts={alerts}
                    onClose={() => setNotifOpen(false)}
                    onOpenAll={() => {
                      setNotifOpen(false)
                      window.location.hash = '#/early-warning'
                    }}
                  />
                </>
              )}
            </div>

            <SectorPill />
            <ThemeMenu />
            <LanguageToggle />
            <AccountButton />
          </div>
        </header>

        <DemoDataBanner />
        <div className="mx-auto w-full max-w-[1420px] px-4 md:px-7 pt-3">
          <DataCoverage />
        </div>

        <main ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1420px] px-4 md:px-7 py-5 md:py-7 pb-16 md:pb-10">
            <GuestBanner />
            <SaveStatus />
            {dataError ? (
              <div className="mb-4 card border-[#f3d4d4] bg-[var(--neg-soft)] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-[11.5px] text-[#b91c1c]">{t('common.loadError')}</span>
                <button type="button" onClick={() => refetch && refetch()} className="btn !h-7 !text-[11px]">
                  {t('common.retry')}
                </button>
              </div>
            ) : null}
            {dataLoading && !dataError && !metrics.length ? (
              /* First hydrate: show the shape of a screen instead of empty tables.
                 Once rows are in memory this never renders again on navigation. */
              <div className="rise" aria-busy="true" aria-live="polite">
                <span className="sr-only">{t('common.loading')}</span>
                <div className="mb-5 space-y-2">
                  <Skeleton lines={1} block className="h-7 w-56" />
                  <Skeleton lines={1} block className="h-4 w-80" />
                </div>
                <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} lines={1} block className="h-24" />
                  ))}
                </div>
                <Skeleton lines={1} block className="h-64" />
              </div>
            ) : (
              <RouteBoundary routeKey={location.pathname}>
                <Outlet />
              </RouteBoundary>
            )}
            <p className="app-footer no-print mt-8 pt-4 border-t border-[var(--line)] text-[10.5px] text-[var(--muted)] flex flex-wrap items-center gap-x-2 gap-y-1">
              {BUILD_FILE ? (
                <>
                  <span className="num" dir="ltr" title={t('common.build')}>
                    {BUILD_FILE}
                  </span>
                  <span aria-hidden>·</span>
                </>
              ) : null}
              <span>{t('common.footer')}</span>
              <span aria-hidden>·</span>
              <span className="font-medium text-[var(--ink-soft)]">PVM {t('brand.by')}</span>
              <a href="#/about" className="hover:underline">
                {t('nav.about')}
              </a>
              <span aria-hidden>·</span>
              <a
                href="https://bsvi-technology.github.io/"
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
                title={t('common.companySite')}
              >
                {t('common.companySite')}
              </a>
              <span aria-hidden>·</span>
              <span className="num" dir="ltr">
                {lang === 'ar' ? 'ع' : 'EN'}
              </span>
            </p>
          </div>
        </main>
        <CopilotDock />
      </div>
    </div>
  )
}

/**
 * The demonstration company holds invented figures. This strip sits between the
 * top bar and the scrolling area, so it stays on screen on every route, and it
 * carries both languages whatever the interface language is.
 */
function DemoDataBanner() {
  const { t, lang } = useLocale()
  const { user } = useAuth()
  if (!user?.isDemoTenant) return null
  return (
    <div
      data-testid="demo-data-notice"
      className="demo-notice no-print shrink-0 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 border-b border-[#efd9a4] bg-[#fdf6e3] px-3 py-1.5 text-center text-[10.5px] leading-snug text-[#8a5a00]"
    >
      <span className="font-semibold">{t('demo.dataNotice')}</span>
      <span className="opacity-75" dir={lang === 'ar' ? 'ltr' : 'rtl'}>
        {(messages[lang === 'ar' ? 'en' : 'ar'] || {})['demo.dataNotice'] || ''}
      </span>
    </div>
  )
}

function GuestBanner() {
  const { t, fmt } = useLocale()
  const { user } = useAuth()
  if (!user?.isGuest || user?.isDemoTenant) return null
  const expires = guestExpiry()
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-[var(--teal)] bg-[var(--teal-soft)] px-3 py-2">
      <Eye size={13} className="text-[#0d7d72]" />
      <span className="text-[11.5px] font-semibold text-[var(--ink)]">{t('guest.banner')}</span>
      <span className="text-[11px] text-[var(--ink-soft)]">{t('guest.bannerBody')}</span>
      {expires && (
        <span className="ms-auto text-[10.5px] text-[var(--muted)] num">
          {t('guest.expires', { date: fmt.dateLabel(expires) })}
        </span>
      )}
    </div>
  )
}

function ThemeMenu() {
  const { t, pick } = useLocale()
  const { themeId, setTheme, themes } = useTheme()
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-8 px-2 rounded-md border border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] flex items-center gap-1.5 text-[11px] font-semibold text-[var(--navy)]"
        aria-label={t('theme.label')}
        aria-expanded={open}
        title={t('theme.label')}
      >
        <Palette size={13} className="text-[var(--muted)]" />
      </button>
      {open && (
        <div className="absolute end-0 top-10 z-40 w-[236px] rounded-lg border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-md)] p-1.5">
          <div className="px-1.5 pb-1 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--muted)]">
            {t('theme.label')}
          </div>
          {themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className="theme-opt"
              data-active={theme.id === themeId}
              onClick={() => {
                setTheme(theme.id)
                setOpen(false)
              }}
            >
              <span className="theme-dots">
                {theme.swatch.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-medium text-[var(--ink)] leading-tight">{pick(theme, 'name')}</span>
                <span className="block text-[9.5px] text-[var(--muted)] leading-tight truncate">{pick(theme, 'hint')}</span>
              </span>
              {theme.id === themeId && <Check size={12} className="text-[var(--teal)] shrink-0" />}
            </button>
          ))}
          <div className="px-1.5 pt-1 mt-1 border-t border-[var(--line)] text-[9.5px] text-[var(--muted)] leading-snug">
            {t('theme.hint')}
          </div>
        </div>
      )}
    </div>
  )
}

function LanguageToggle() {
  const { lang, setLang, t } = useLocale()
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      className="h-8 px-2 rounded-md border border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-2)] flex items-center gap-1.5 text-[11px] font-semibold text-[var(--navy)]"
      aria-label={t('common.language')}
      title={t('common.language')}
    >
      <Globe size={13} className="text-[var(--muted)]" />
      <span className="num">{lang === 'ar' ? 'EN' : 'ع'}</span>
    </button>
  )
}
