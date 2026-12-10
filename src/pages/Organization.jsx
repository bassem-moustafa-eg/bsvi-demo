import React, { useEffect, useMemo, useState } from 'react'
import {
  Building2, ChevronDown, ChevronRight, Download, Factory, Globe2, Layers,
  Pencil, Plus, Search, Settings2, ShieldOff, UserRound, Users, Network,
} from 'lucide-react'
import { Badge, Card, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Drawer, Field, Modal, NoAccess, Notice, Select, StatusPill, Tabs, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useData } from '../data/DataProvider'
import { INDUSTRIES, DEFAULT_HIERARCHY } from '../data/governance'
import { db } from '../lib/db'
import { download } from '../lib/download'

const newId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `u-${Date.now().toString(36)}`)

const emptyForm = {
  nameEn: '', nameAr: '', code: '', type: 'department', parentId: '', status: 'active',
  country: 'EG', currency: 'EGP', timezone: 'Africa/Cairo', effectiveFrom: '', effectiveTo: '',
  managerEn: '', managerAr: '', notesEn: '', notesAr: '',
}

function TreeNode({ row, openSet, toggle, selectedId, onSelect, labelOf, t, lang }) {
  const node = row
  const hasChildren = node.children.length > 0
  const isOpen = openSet.has(node.id)
  const active = selectedId === node.id
  const Icon = node.type === 'tenant' || node.type === 'legal-entity' ? Building2
    : node.type === 'country' ? Globe2
    : node.type === 'region' || node.type === 'area' ? Layers
    : node.type === 'location' ? Factory
    : node.type === 'cost-center' ? Network
    : Users
  const label = labelOf(node.type)

  return (
    <div>
      <div
        className={`group flex items-center gap-1 rounded-[var(--radius-sm)] pe-1 ${active ? 'bg-[var(--teal-soft)]' : 'hover:bg-[var(--surface-2)]'}`}
        style={{ paddingInlineStart: `${node.depth * 14}px` }}
      >
        <button
          type="button"
          onClick={() => hasChildren && toggle(node.id)}
          className={`w-5 h-7 shrink-0 flex items-center justify-center ${hasChildren ? 'text-[var(--muted)]' : 'text-transparent'}`}
          aria-label={isOpen ? t('orgn.collapseNode') : t('orgn.expandNode')}
          tabIndex={hasChildren ? 0 : -1}
        >
          {hasChildren ? (
            isOpen ? <ChevronDown size={13} className="rtl-flip" /> : <ChevronRight size={13} className="rtl-flip" />
          ) : (
            <span className="w-1" />
          )}
        </button>
        <button
          type="button"
          onClick={() => onSelect(node)}
          className="flex-1 min-w-0 flex items-center gap-1.5 py-1.5 text-start"
        >
          <Icon size={13} className={active ? 'text-[#0d7d72]' : 'text-[var(--muted)]'} strokeWidth={1.9} />
          <span className={`truncate text-[12px] ${active ? 'font-semibold text-[var(--navy)]' : 'text-[var(--ink-soft)]'}`}>
            {lang === 'ar' ? node.nameAr || node.nameEn : node.nameEn}
          </span>
          {node.status !== 'active' ? <span className="w-1.5 h-1.5 rounded-full bg-[var(--line-strong)] shrink-0" /> : null}
        </button>
        <span className="hidden sm:block text-[9.5px] text-[var(--muted)] shrink-0 opacity-0 group-hover:opacity-100">
          {label ? label.labelEn : node.type}
        </span>
      </div>
      {hasChildren && isOpen ? (
        <div>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              row={child}
              openSet={openSet}
              toggle={toggle}
              selectedId={selectedId}
              onSelect={onSelect}
              labelOf={labelOf}
              t={t}
              lang={lang}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function FieldRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 border-b border-[#f1f5f9] last:border-0">
      <span className="text-[11px] text-[var(--muted)] shrink-0">{label}</span>
      <span className="text-[11.5px] text-[var(--ink)] text-end break-words">{value || '—'}</span>
    </div>
  )
}

export default function Organization() {
  const { t, pick, fmt, lang } = useLocale()
  const { tree, units, users, roles, settings, audit, can, me, logEvent, refetch, loading } = useGovernance()
  const { branches } = useData()

  const [openSet, setOpenSet] = useState(new Set())
  const [selectedId, setSelectedId] = useState(null)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('overview')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsDraft, setSettingsDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const canView = can('organization.view')

  useEffect(() => {
    if (!tree.flat.length) return
    setOpenSet((prev) => {
      if (prev.size) return prev
      const next = new Set()
      tree.flat.forEach((n) => {
        if (n.depth < 2) next.add(n.id)
      })
      return next
    })
    if (!selectedId) setSelectedId(tree.roots[0]?.id || null)
  }, [tree, selectedId])

  const labelOf = tree.labelOf
  // Nodes in `flat` carry their breadcrumb path and children; the raw map
  // entries do not, so selection reads from `flat`.
  const selected = selectedId ? tree.flat.find((n) => n.id === selectedId) || null : null

  const toggle = (id) =>
    setOpenSet((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // Search: keep ancestors of matches expanded
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    const keep = new Set()
    tree.flat.forEach((node) => {
      const hit = [node.nameEn, node.nameAr, node.code].some((v) => String(v || '').toLowerCase().includes(q))
      if (hit) {
        node.path.forEach((p) => keep.add(p.id))
      }
    })
    return keep
  }, [query, tree])

  useEffect(() => {
    if (filtered) setOpenSet(new Set(filtered))
  }, [filtered])

  const unitsById = useMemo(() => {
    const m = new Map()
    units.forEach((u) => m.set(u.id, u))
    return m
  }, [units])

  const nodeUsers = useMemo(() => {
    if (!selected) return []
    return users.filter((u) => {
      if (selected.source === 'branch') return u.scopeType === 'location' && u.scopeId === selected.refId
      if (selected.type === 'region') return u.scopeType === 'region' && u.scopeId === selected.nameEn
      if (selected.type === 'area') return u.scopeType === 'area' && String(u.scopeId).includes(selected.nameEn)
      return u.unitId === selected.id || (selected.type === 'tenant' && u.scopeType === 'tenant')
    })
  }, [selected, users])

  const history = useMemo(() => {
    if (!selected) return []
    const ref = selected.source === 'branch' ? selected.refId : selected.id
    return audit.filter((e) => e.resourceId === ref || (selected.children || []).some((c) => c.id === e.resourceId))
  }, [selected, audit])

  const counts = useMemo(() => {
    const active = tree.flat.filter((n) => n.status === 'active').length
    const locations = tree.flat.filter((n) => n.type === 'location' || n.source === 'branch').length
    return { total: tree.flat.length, active, locations }
  }, [tree])

  const industryLabel = useMemo(() => {
    const ind = INDUSTRIES.find((i) => i.id === settings.industry)
    return ind ? (lang === 'ar' ? ind.labelAr : ind.labelEn) : settings.industry || '—'
  }, [settings.industry, lang])

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, parentId: selected && selected.source === 'unit' ? selected.id : '' })
    setFormOpen(true)
  }

  const openEdit = () => {
    if (!selected || selected.source !== 'unit') return
    const u = unitsById.get(selected.id)
    if (!u) return
    setEditing(u)
    setForm({ ...emptyForm, ...u })
    setFormOpen(true)
  }

  const save = async () => {
    if (!form.nameEn.trim() && !form.nameAr.trim()) {
      setNotice(t('orgn.nameRequired'))
      return
    }
    setBusy(true)
    setNotice(null)
    const payload = {
      ...form,
      nameEn: form.nameEn.trim(),
      nameAr: (form.nameAr || form.nameEn).trim(),
      code: (form.code || '').trim().toUpperCase(),
      parentId: form.parentId || null,
    }
    try {
      if (editing) {
        await db.updateShared('org_units', editing.id, payload)
        await logEvent({
          action: 'org.unit_updated',
          resourceType: 'org_unit',
          resourceId: editing.id,
          target: payload.nameEn,
          detail: `${t('orgn.logUpdated')} — ${payload.type}, code ${payload.code || '—'}`,
        })
      } else {
        // A code identifies exactly one entity: refuse a duplicate instead of
        // silently overwriting whatever already carries it (an insert with the
        // same derived id would replace that row).
        const clash = payload.code
          ? [...units, ...branches].find(
              (row) => String(row.code || '').trim().toUpperCase() === payload.code,
            )
          : null
        if (clash) {
          setNotice(
            t('orgn.codeTaken', {
              code: payload.code,
              name: clash.nameEn || clash.nameAr || '—',
            }),
          )
          setBusy(false)
          return
        }
        const id = payload.code ? `${payload.type}-${payload.code.toLowerCase()}` : newId()
        await db.insertShared('org_units', { ...payload, id }, id, { visibleTo: 'public', writableBy: 'anyone' })
        await logEvent({
          action: 'org.unit_created',
          resourceType: 'org_unit',
          resourceId: id,
          target: payload.nameEn,
          detail: `${payload.type} created under ${payload.parentId || '—'}`,
        })
      }
      setFormOpen(false)
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  const toggleStatus = async () => {
    if (!selected || selected.source !== 'unit') return
    const u = unitsById.get(selected.id)
    if (!u) return
    const next = u.status === 'active' ? 'deactivated' : 'active'
    setBusy(true)
    try {
      await db.updateShared('org_units', u.id, { status: next })
      await logEvent({
        action: next === 'active' ? 'org.unit_activated' : 'org.unit_deactivated',
        resourceType: 'org_unit',
        resourceId: u.id,
        target: pick(u, 'name'),
        detail: `status → ${next}`,
      })
      refetch?.()
      setNotice(null)
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  const openSettings = () => {
    setSettingsDraft({
      ...settings,
      hierarchy: settings.hierarchy && settings.hierarchy.length ? settings.hierarchy : DEFAULT_HIERARCHY,
    })
    setSettingsOpen(true)
  }

  const saveSettings = async () => {
    setBusy(true)
    try {
      await db.updateShared('governance_settings', settings.id || 'main', {
        industry: settingsDraft.industry,
        subIndustry: settingsDraft.subIndustry || '',
        businessModel: settingsDraft.businessModel || '',
        baseCurrency: settingsDraft.baseCurrency || 'EGP',
        reportingCurrency: settingsDraft.reportingCurrency || settingsDraft.baseCurrency || 'EGP',
        fiscalYearStart: settingsDraft.fiscalYearStart || '01-01',
        hierarchy: settingsDraft.hierarchy,
      })
      await logEvent({
        action: 'configuration.updated',
        resourceType: 'configuration',
        resourceId: settings.id || 'main',
        target: t('orgn.industryConfig'),
        detail: `industry → ${settingsDraft.industry}; hierarchy labels updated`,
      })
      setSettingsOpen(false)
      refetch?.()
    } catch (err) {
      setNotice(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  const exportStructure = async () => {
    if (!can('organization.export')) return
    const rows = tree.flat.map((n) => ({
      id: n.id,
      type: n.type,
      code: n.code,
      nameEn: n.nameEn,
      nameAr: n.nameAr,
      parent: n.path.length > 1 ? n.path[n.path.length - 2].nameEn : '',
      status: n.status,
      managerEn: n.managerEn || '',
    }))
    const json = JSON.stringify({ organization: t('org.name'), generatedAt: new Date().toISOString(), units: rows }, null, 2)
    try {
      await download.saveFile(`data:application/json;charset=utf-8,${encodeURIComponent(json)}`, 'pvm-organization.json')
      await logEvent({
        action: 'export.generated',
        resourceType: 'export',
        resourceId: `export-org-${Date.now()}`,
        target: t('nav.organization'),
        detail: `${rows.length} rows exported`,
      })
    } catch (err) {
      setNotice(err?.say || t('gov.exportFailed'))
    }
  }

  if (loading && !units.length) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.organization')} subtitle={t('page.organization.sub')} />
        <Card className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('common.loading')}</Card>
      </div>
    )
  }

  if (!canView) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.organization')} subtitle={t('page.organization.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const typeOptions = (settings.hierarchy || DEFAULT_HIERARCHY).map((h) => ({
    value: h.type,
    label: lang === 'ar' ? h.labelAr : h.labelEn,
  }))
  const parentOptions = [{ value: '', label: t('orgn.noParent') }].concat(
    tree.flat
      .filter((n) => n.source === 'unit')
      .map((n) => ({ value: n.id, label: `${n.nameEn} (${labelOf(n.type)?.labelEn || n.type})` })),
  )

  return (
    <div className="rise">
      <PageIntro title={t('nav.organization')} subtitle={t('page.organization.sub')}>
        {can('configuration.edit') ? (
          <button type="button" className="btn" onClick={openSettings}>
            <Settings2 size={13} />
            {t('orgn.industryConfig')}
          </button>
        ) : null}
        {can('organization.export') ? (
          <button type="button" className="btn" onClick={exportStructure}>
            <Download size={13} />
            {t('gov.export')}
          </button>
        ) : null}
        {can('organization.create') ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={13} />
            {t('orgn.addEntity')}
          </button>
        ) : null}
      </PageIntro>

      {notice ? <Notice tone="warn" className="mb-3">{notice}</Notice> : null}

      <Grid cols={4} className="mb-4">
        <Kpi label={t('orgn.kpiEntities')} value={fmt.num(counts.total)} hint={t('orgn.kpiEntitiesHint')} icon={Network} />
        <Kpi label={t('orgn.kpiActive')} value={fmt.num(counts.active)} tone="pos" hint={t('orgn.kpiActiveHint')} icon={ShieldOff} />
        <Kpi label={t('orgn.kpiLocations')} value={fmt.num(counts.locations)} tone="teal" hint={t('orgn.kpiLocationsHint')} icon={Building2} />
        <Kpi label={t('orgn.kpiIndustry')} value={industryLabel} hint={settings.subIndustry || '—'} icon={Factory} />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)] gap-3 items-start">
        <Card className="overflow-hidden">
          <div className="px-3 py-2.5 border-b border-[var(--line)]">
            <div className="relative">
              <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('orgn.searchTree')}
                className="input w-full ps-8 !h-8 !text-[11.5px]"
                aria-label={t('orgn.searchTree')}
              />
            </div>
            <div className="mt-2 flex items-center gap-2 text-[10px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[var(--pos)]" />{t('gov.active')}</span>
              <span className="inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-[var(--line-strong)]" />{t('gov.inactive')}</span>
              <span className="ms-auto">{t('orgn.derivedNote')}</span>
            </div>
          </div>
          <div className="max-h-[62vh] overflow-y-auto p-1.5">
            {tree.roots.length === 0 ? (
              <p className="p-4 text-center text-[11.5px] text-[var(--muted)]">{t('common.noData')}</p>
            ) : (
              tree.roots.map((root) => (
                <TreeNode
                  key={root.id}
                  row={root}
                  openSet={openSet}
                  toggle={toggle}
                  selectedId={selectedId}
                  onSelect={(n) => {
                    setSelectedId(n.id)
                    setTab('overview')
                  }}
                  labelOf={labelOf}
                  t={t}
                  lang={lang}
                />
              ))
            )}
          </div>
        </Card>

        <Card className="overflow-hidden">
          {!selected ? (
            <p className="p-6 text-center text-[11.5px] text-[var(--muted)]">{t('orgn.selectNode')}</p>
          ) : (
            <>
              <div className="px-4 pt-3.5 pb-2 border-b border-[var(--line)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[15px] font-semibold text-[var(--navy)] truncate">
                        {lang === 'ar' ? selected.nameAr || selected.nameEn : selected.nameEn}
                      </h2>
                      <Badge tone="neutral">{labelOf(selected.type)?.labelEn || selected.type}</Badge>
                      <StatusPill status={selected.status} label={selected.status === 'active' ? t('gov.active') : t('gov.inactive')} />
                      {selected.source !== 'unit' ? <Badge tone="teal">{t('orgn.derived')}</Badge> : null}
                    </div>
                    <p className="text-[11px] text-[var(--muted)] mt-1">
                      {selected.code || '—'} · {selected.path.map((p) => p.nameEn).join(' › ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {selected.source === 'unit' && can('organization.edit') ? (
                      <button type="button" className="btn !h-8 !text-[11.5px]" onClick={openEdit}>
                        <Pencil size={12} />
                        {t('gov.edit')}
                      </button>
                    ) : null}
                    {selected.source === 'unit' && can('organization.deactivate') ? (
                      <button type="button" className="btn !h-8 !text-[11.5px]" onClick={toggleStatus} disabled={busy}>
                        <ShieldOff size={12} />
                        {selected.status === 'active' ? t('orgn.deactivate') : t('orgn.reactivate')}
                      </button>
                    ) : null}
                  </div>
                </div>
                <Tabs
                  className="mt-2.5"
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { id: 'overview', label: t('common.overview') },
                    { id: 'hierarchy', label: t('orgn.tabHierarchy'), count: selected.children.length },
                    { id: 'users', label: t('orgn.tabUsers'), count: nodeUsers.length },
                    { id: 'config', label: t('orgn.tabConfig') },
                    { id: 'history', label: t('orgn.tabHistory'), count: history.length },
                  ]}
                />
              </div>

              <div className="p-4">
                {tab === 'overview' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                    <div>
                      <FieldRow label={t('orgn.f.code')} value={selected.code} />
                      <FieldRow label={t('orgn.f.type')} value={labelOf(selected.type)?.labelEn || selected.type} />
                      <FieldRow label={t('orgn.f.parent')} value={selected.path.length > 1 ? selected.path[selected.path.length - 2].nameEn : '—'} />
                      <FieldRow label={t('common.status')} value={selected.status === 'active' ? t('gov.active') : t('gov.inactive')} />
                      <FieldRow label={t('orgn.f.manager')} value={lang === 'ar' ? selected.managerAr || selected.managerEn : selected.managerEn} />
                    </div>
                    <div>
                      <FieldRow label={t('orgn.f.country')} value={selected.country} />
                      <FieldRow label={t('orgn.f.currency')} value={selected.currency} />
                      <FieldRow label={t('orgn.f.timezone')} value={selected.timezone} />
                      <FieldRow label={t('orgn.f.effectiveFrom')} value={selected.effectiveFrom} />
                      <FieldRow label={t('orgn.f.effectiveTo')} value={selected.effectiveTo} />
                    </div>
                    {(selected.notesEn || selected.notesAr) ? (
                      <div className="md:col-span-2 mt-3">
                        <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1">
                          {t('common.notes')}
                        </p>
                        <p className="text-[11.5px] text-[var(--ink-soft)] leading-relaxed">
                          {lang === 'ar' ? selected.notesAr || selected.notesEn : selected.notesEn || selected.notesAr}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {tab === 'hierarchy' ? (
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-3">
                      {selected.path.map((p, i) => (
                        <React.Fragment key={p.id}>
                          {i > 0 ? <ChevronRight size={11} className="text-[var(--muted)] rtl-flip" /> : null}
                          <button
                            type="button"
                            onClick={() => setSelectedId(p.id)}
                            className={`text-[11.5px] ${p.id === selected.id ? 'font-semibold text-[var(--navy)]' : 'text-[var(--muted)] hover:text-[var(--navy)]'}`}
                          >
                            {p.nameEn}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                    {selected.children.length === 0 ? (
                      <p className="text-[11.5px] text-[var(--muted)] py-4 text-center">{t('orgn.noChildren')}</p>
                    ) : (
                      <div className="space-y-1">
                        {selected.children.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedId(c.id)}
                            className="w-full flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2 hover:bg-[var(--surface-2)] text-start"
                          >
                            <span className="min-w-0">
                              <span className="block text-[11.5px] font-medium text-[var(--ink)] truncate">{c.nameEn}</span>
                              <span className="block text-[10.5px] text-[var(--muted)]">
                                {labelOf(c.type)?.labelEn || c.type} · {c.code || '—'}
                              </span>
                            </span>
                            <StatusPill status={c.status} label={c.status === 'active' ? t('gov.active') : t('gov.inactive')} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}

                {tab === 'users' ? (
                  <div>
                    {nodeUsers.length === 0 ? (
                      <p className="text-[11.5px] text-[var(--muted)] py-4 text-center">{t('orgn.noUsers')}</p>
                    ) : (
                      <div className="space-y-1">
                        {nodeUsers.map((u) => (
                          <div key={u.id} className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-medium text-[var(--ink)] truncate">{pick(u, 'name')}</div>
                              <div className="text-[10.5px] text-[var(--muted)] truncate">
                                {(u.roleIds || []).map((rid) => {
                                  const r = roles.find((x) => x.id === rid)
                                  return r ? pick(r, 'name') : rid
                                }).join(' · ') || t('usr.noRoles')}
                              </div>
                            </div>
                            <StatusPill status={u.status} label={t(`usr.status.${u.status}`)} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}

                {tab === 'config' ? (
                  <div>
                    <FieldRow label={t('orgn.f.currency')} value={selected.currency} />
                    <FieldRow label={t('orgn.f.timezone')} value={selected.timezone} />
                    <FieldRow label={t('orgn.f.effectiveFrom')} value={selected.effectiveFrom} />
                    <FieldRow label={t('orgn.f.effectiveTo')} value={selected.effectiveTo} />
                    <FieldRow label={t('orgn.f.industry')} value={industryLabel} />
                    <p className="text-[10.5px] text-[var(--muted)] mt-3 leading-relaxed">{t('orgn.configNote')}</p>
                  </div>
                ) : null}

                {tab === 'history' ? (
                  <div>
                    {history.length === 0 ? (
                      <p className="text-[11.5px] text-[var(--muted)] py-4 text-center">{t('orgn.noHistory')}</p>
                    ) : (
                      <ol className="space-y-2.5">
                        {history.map((e) => (
                          <li key={e.id} className="flex gap-2.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--teal)] mt-1.5 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[11.5px] text-[var(--ink)]">{e.action}</p>
                              <p className="text-[10.5px] text-[var(--muted)]">
                                {(lang === 'ar' ? e.actorAr || e.actorEn : e.actorEn)} · {fmt.dateLabel(e.ts)}
                              </p>
                              {e.detail ? <p className="text-[10.5px] text-[var(--ink-soft)] mt-0.5">{e.detail}</p> : null}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                ) : null}
              </div>
            </>
          )}
        </Card>
      </div>

      <p className="mt-3 text-[10.5px] text-[var(--muted)] leading-relaxed max-w-3xl">{t('orgn.derivedNoteLong')}</p>

      <Drawer
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('orgn.editEntity') : t('orgn.addEntity')}
        subtitle={t('orgn.formSub')}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setFormOpen(false)}>{t('gov.cancel')}</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
              {busy ? t('gov.saving') : t('gov.save')}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t('orgn.f.nameEn')} className="sm:col-span-1">
            <TextInput value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} />
          </Field>
          <Field label={t('orgn.f.nameAr')}>
            <TextInput value={form.nameAr} onChange={(e) => setForm({ ...form, nameAr: e.target.value })} dir="rtl" />
          </Field>
          <Field label={t('orgn.f.code')}>
            <TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="DEP-XXX" />
          </Field>
          <Field label={t('orgn.f.type')}>
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              options={typeOptions}
            />
          </Field>
          <Field label={t('orgn.f.parent')} className="sm:col-span-2">
            <Select value={form.parentId || ''} onChange={(e) => setForm({ ...form, parentId: e.target.value })} options={parentOptions} />
          </Field>
          <Field label={t('common.status')}>
            <Select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={[
                { value: 'active', label: t('gov.active') },
                { value: 'deactivated', label: t('gov.inactive') },
              ]}
            />
          </Field>
          <Field label={t('orgn.f.country')}>
            <TextInput value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
          </Field>
          <Field label={t('orgn.f.currency')}>
            <TextInput value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
          </Field>
          <Field label={t('orgn.f.timezone')}>
            <TextInput value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
          </Field>
          <Field label={t('orgn.f.effectiveFrom')}>
            <TextInput type="date" value={form.effectiveFrom || ''} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
          </Field>
          <Field label={t('orgn.f.effectiveTo')} hint={t('orgn.f.effectiveToHint')}>
            <TextInput type="date" value={form.effectiveTo || ''} onChange={(e) => setForm({ ...form, effectiveTo: e.target.value })} />
          </Field>
          <Field label={t('orgn.f.manager')} className="sm:col-span-2" hint={can('organization.assign') ? t('orgn.managerHint') : t('orgn.managerLocked')}>
            <Select
              disabled={!can('organization.assign')}
              value={form.managerEn || ''}
              onChange={(e) => {
                const u = users.find((x) => x.nameEn === e.target.value)
                setForm({ ...form, managerEn: e.target.value, managerAr: u ? u.nameAr : '' })
              }}
              options={[{ value: '', label: t('orgn.noManager') }].concat(
                users.filter((u) => u.status === 'active').map((u) => ({ value: u.nameEn, label: `${u.nameEn} — ${u.jobTitleEn}` })),
              )}
            />
          </Field>
          <Field label={t('orgn.f.notesEn')} className="sm:col-span-2">
            <textarea
              className="input w-full !h-auto py-2"
              rows={2}
              value={form.notesEn || ''}
              onChange={(e) => setForm({ ...form, notesEn: e.target.value })}
            />
          </Field>
        </div>
        <Notice tone="info" className="mt-3">{t('orgn.formNote')}</Notice>
      </Drawer>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={t('orgn.industryConfig')}
        subtitle={t('orgn.configSub')}
        width="lg"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setSettingsOpen(false)}>{t('gov.cancel')}</button>
            <button type="button" className="btn btn-primary" onClick={saveSettings} disabled={busy}>
              {busy ? t('gov.saving') : t('gov.save')}
            </button>
          </>
        }
      >
        {settingsDraft ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('orgn.f.industry')}>
                <Select
                  value={settingsDraft.industry}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, industry: e.target.value })}
                  options={INDUSTRIES.map((i) => ({ value: i.id, label: lang === 'ar' ? i.labelAr : i.labelEn }))}
                />
              </Field>
              <Field label={t('orgn.f.subIndustry')}>
                <TextInput
                  value={settingsDraft.subIndustry || ''}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, subIndustry: e.target.value })}
                />
              </Field>
              <Field label={t('orgn.f.businessModel')}>
                <TextInput
                  value={settingsDraft.businessModel || ''}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, businessModel: e.target.value })}
                />
              </Field>
              <Field label={t('orgn.f.fiscalYear')}>
                <TextInput
                  value={settingsDraft.fiscalYearStart || ''}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, fiscalYearStart: e.target.value })}
                  placeholder="07-01"
                />
              </Field>
              <Field label={t('orgn.f.currency')}>
                <TextInput
                  value={settingsDraft.baseCurrency || ''}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, baseCurrency: e.target.value })}
                />
              </Field>
            </div>

            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1.5">
                {t('orgn.f.hierarchyLabels')}
              </p>
              <div className="space-y-1.5">
                {(settingsDraft.hierarchy || []).map((level, idx) => (
                  <div key={level.type} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                    <input
                      className="input w-full !h-8 !text-[11.5px]"
                      value={level.labelEn}
                      onChange={(e) => {
                        const hierarchy = settingsDraft.hierarchy.map((h, i) => (i === idx ? { ...h, labelEn: e.target.value } : h))
                        setSettingsDraft({ ...settingsDraft, hierarchy })
                      }}
                      aria-label={`${level.type} EN`}
                    />
                    <input
                      className="input w-full !h-8 !text-[11.5px]"
                      dir="rtl"
                      value={level.labelAr}
                      onChange={(e) => {
                        const hierarchy = settingsDraft.hierarchy.map((h, i) => (i === idx ? { ...h, labelAr: e.target.value } : h))
                        setSettingsDraft({ ...settingsDraft, hierarchy })
                      }}
                      aria-label={`${level.type} AR`}
                    />
                    <span className="text-[10px] text-[var(--muted)] num w-[92px] truncate">{level.type}</span>
                  </div>
                ))}
              </div>
              <p className="text-[10.5px] text-[var(--muted)] mt-1.5">{t('orgn.hierarchyNote')}</p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
