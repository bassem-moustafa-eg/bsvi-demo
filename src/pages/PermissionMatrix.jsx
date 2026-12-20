import React, { useMemo, useState } from 'react'
import { Check, Info, Lock, Minus, Search, X } from 'lucide-react'
import { Card, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice, PermCell } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { MODULES, SENSITIVE_PERMISSIONS, effectivePermissions } from '../data/governance'

export default function PermissionMatrix() {
  const { t, fmt, pick } = useLocale()
  const { roles, users, can, me, loading } = useGovernance()

  const [query, setQuery] = useState('')
  const [moduleFilter, setModuleFilter] = useState('all')
  const [userFocus, setUserFocus] = useState('')
  const [compareIds, setCompareIds] = useState(['tenant-admin', 'cfo', 'branch-manager'])

  const compare = useMemo(() => {
    const picked = roles.filter((r) => compareIds.includes(r.id))
    return picked.length ? picked : roles.slice(0, 3)
  }, [roles, compareIds])

  const focusUser = useMemo(() => users.find((u) => u.id === userFocus) || null, [users, userFocus])
  const focusPerms = useMemo(() => (focusUser ? effectivePermissions(focusUser.roleIds, roles) : null), [focusUser, roles])

  const toggleCompare = (id) =>
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const q = query.trim().toLowerCase()
  const visibleModules = MODULES.filter((m) => moduleFilter === 'all' || m.id === moduleFilter)

  if (loading && !roles.length) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.permissions')} subtitle={t('page.permissions.sub')} />
        <Card className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loading')}</Card>
      </div>
    )
  }

  if (!can('roles.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.permissions')} subtitle={t('page.permissions.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.permissions')} subtitle={t('page.permissions.sub')} />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-3 items-start">
        <Card className="overflow-hidden">
          <div className="px-3 py-2.5 border-b border-[var(--line)] flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[170px]">
              <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('mx.search')}
                className="input w-full ps-8 !h-8 !text-[11.5px]"
                aria-label={t('mx.search')}
              />
            </div>
            <select
              className="input !h-8 !text-[11.5px]"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              aria-label={t('mx.module')}
            >
              <option value="all">{t('mx.allModules')}</option>
              {MODULES.map((m) => (
                <option key={m.id} value={m.id}>{t(`mod2.${m.id}`)}</option>
              ))}
            </select>
            <select
              className="input !h-8 !text-[11.5px]"
              value={userFocus}
              onChange={(e) => setUserFocus(e.target.value)}
              aria-label={t('mx.effectiveFor')}
            >
              <option value="">{t('mx.effectiveFor')}</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{pick(u, 'name')}</option>
              ))}
            </select>
          </div>

          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="sticky start-0 bg-[var(--surface-2)] z-10 min-w-[190px]">{t('mx.permission')}</th>
                  {compare.map((r) => (
                    <th key={r.id} className="text-center min-w-[92px]">
                      <span className="block truncate normal-case tracking-normal text-[11px] text-[var(--navy)]">{pick(r, 'name')}</span>
                      <span className="block text-[9.5px] font-normal text-[var(--muted)] normal-case tracking-normal">
                        {r.scopeType === 'tenant' ? t('scope.tenant') : t('rol.scopeAssigned')}
                      </span>
                    </th>
                  ))}
                  {focusUser ? <th className="text-center min-w-[92px]">{t('mx.effective')}</th> : null}
                </tr>
              </thead>
              <tbody>
                {visibleModules.map((m) => {
                  const actions = m.actions.filter((a) => {
                    if (!q) return true
                    return (
                      t(`act.${a}`).toLowerCase().includes(q) ||
                      `${m.id}.${a}`.includes(q) ||
                      t(`mod2.${m.id}`).toLowerCase().includes(q)
                    )
                  })
                  if (!actions.length) return null
                  return (
                    <React.Fragment key={m.id}>
                      <tr>
                        <td colSpan={compare.length + (focusUser ? 2 : 1)} className="bg-[var(--surface-2)] !py-1.5">
                          <span className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">
                            {t(`mod2.${m.id}`)}
                          </span>
                        </td>
                      </tr>
                      {actions.map((a) => {
                        const key = `${m.id}.${a}`
                        const sensitive = Boolean(SENSITIVE_PERMISSIONS[key])
                        return (
                          <tr key={key}>
                            <td className="sticky start-0 bg-[var(--surface)] z-10">
                              <span className="text-[11.5px] text-[var(--ink)] flex items-center gap-1.5">
                                {t(`act.${a}`)}
                                {sensitive ? <span className="w-1.5 h-1.5 rounded-full bg-[var(--warn)]" title={t('rol.sensitiveTip')} /> : null}
                              </span>
                              <span className="text-[9.5px] text-[var(--muted)] num" title={t('mx.codeHint', { code: key })}>
                                {key.split('.').slice(1).join(' ')}
                              </span>
                            </td>
                            {compare.map((r) => {
                              const granted = (r.permissions || []).includes(key)
                              const restricted = granted && r.scopeType === 'assigned'
                              return (
                                <td key={r.id} className="text-center">
                                  <PermCell
                                    granted={granted}
                                    restricted={restricted}
                                    title={granted ? (restricted ? t('mx.restricted') : t('mx.granted')) : t('mx.notGranted')}
                                  />
                                </td>
                              )
                            })}
                            {focusUser ? (
                              <td className="text-center">
                                <PermCell granted={focusPerms.has(key)} title={focusPerms.has(key) ? t('mx.granted') : t('mx.notGranted')} />
                              </td>
                            ) : null}
                          </tr>
                        )
                      })}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="px-3 py-2 border-t border-[var(--line)] flex flex-wrap items-center gap-3 text-[10.5px] text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-4 h-4 rounded bg-[var(--pos-soft)] text-[#0a7a54]"><Check size={10} strokeWidth={3} /></span>
              {t('mx.granted')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-4 h-4 rounded bg-[var(--info-soft)] text-[var(--info)]"><Check size={10} strokeWidth={3} /></span>
              {t('mx.restricted')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-4 h-4 rounded text-[var(--line-strong)]"><Minus size={10} strokeWidth={3} /></span>
              {t('mx.notGranted')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--warn)]" />
              {t('mx.sensitive')}
            </span>
          </div>
        </Card>

        <div className="space-y-3">
          <Panel title={t('mx.compare')} hint={t('mx.compareHint')}>
            <div className="space-y-1">
              {roles.map((r) => {
                const on = compareIds.includes(r.id)
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleCompare(r.id)}
                    className={`w-full flex items-center gap-2 rounded-[var(--radius-sm)] px-1.5 py-1.5 text-start ${
                      on ? 'bg-[var(--teal-soft)]' : 'hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-[var(--teal)] border-[var(--teal)] text-[#06302c]' : 'border-[var(--line-strong)]'}`}>
                      {on ? <Check size={9} strokeWidth={3} /> : null}
                    </span>
                    <span className="text-[11.5px] text-[var(--ink)] truncate flex-1">{pick(r, 'name')}</span>
                    <span className="text-[10px] text-[var(--muted)] num">{(r.permissions || []).length}</span>
                  </button>
                )
              })}
            </div>
          </Panel>

          {focusUser ? (
            <Panel title={t('mx.effectiveFor')} hint={`${focusUser.nameEn} · ${focusUser.jobTitleEn || '—'}`}>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--muted)]">{t('mx.permCount')}</span>
                  <span className="text-[12px] font-semibold text-[var(--navy)] num">{fmt.num(focusPerms.size)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--muted)]">{t('mx.scopeLabel')}</span>
                  <span className="text-[11px] text-[var(--ink)]">{focusUser.scopeType === 'tenant' ? t('scope.tenant') : focusUser.scopeId || '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--muted)]">{t('mx.roleCount')}</span>
                  <span className="text-[11px] text-[var(--ink)] num">{(focusUser.roleIds || []).length}</span>
                </div>
              </div>
            </Panel>
          ) : null}

          <Notice tone="info">{t('mx.note')}</Notice>
        </div>
      </div>
    </div>
  )
}
