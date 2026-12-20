import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, MapPin, Plus, Search, Store } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { govCopy } from '../i18n/govExtra'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { COUNTRIES, EGYPT_GOVERNORATES, geoLabels } from '../data/geo'

const COLLECTION = 'geo_units'
const WRITE = { visibleTo: 'public', writableBy: 'anyone' }

export default function Geography() {
  const { t, fmt, pick, lang } = useLocale()
  const g = (k) => govCopy[lang]?.[k] ?? govCopy.en[k] ?? k
  const { can, logEvent, superAdmin } = useGovernance()
  const { branches } = useData()
  const { data, loading, error } = useLiveShared(COLLECTION, { order: 'nameEn' })

  const rows = data || []
  const [country, setCountry] = useState('EG')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState('')
  const [editor, setEditor] = useState(null)
  const [flash, setFlash] = useState(null)
  const [busy, setBusy] = useState(false)
  const seeded = useRef(false)

  // Governorates are seeded once, idempotently, with fixed ids.
  useEffect(() => {
    if (loading || error || seeded.current) return
    const hasGovs = rows.some((r) => r.countryCode === 'EG' && r.level === 'governorate')
    if (hasGovs) return
    seeded.current = true
    ;(async () => {
      for (const gov of EGYPT_GOVERNORATES) {
        try {
          await db.upsertShared(
            COLLECTION,
            {
              id: `geo::EG::${gov.code}`,
              countryCode: 'EG',
              level: 'governorate',
              code: gov.code,
              nameEn: gov.nameEn,
              nameAr: gov.nameAr,
              parentCode: '',
              status: 'active',
              createdAt: new Date().toISOString(),
            },
            `geo::EG::${gov.code}`,
            WRITE,
          )
        } catch {
          /* best-effort seed */
        }
      }
    })()
  }, [loading, error, rows])

  const labels = geoLabels(country)

  const govs = useMemo(() => {
    const list = rows.filter((r) => r.countryCode === country && r.level === 'governorate')
    return list
      .map((gov) => {
        const cities = rows.filter((r) => r.countryCode === country && r.level === 'city' && r.parentCode === gov.code)
        const branchCount = branches.filter((b) => b.govEn === gov.nameEn).length
        return { ...gov, cities, branchCount }
      })
      .sort((a, b) => String(a.nameEn).localeCompare(String(b.nameEn)))
  }, [rows, country, branches])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return govs.filter((gov) => {
      if (filter === 'with' && gov.branchCount === 0) return false
      if (filter === 'without' && gov.branchCount > 0) return false
      if (!q) return true
      return (
        String(gov.nameEn).toLowerCase().includes(q) ||
        String(gov.nameAr).includes(query.trim()) ||
        gov.cities.some((c) => String(c.nameEn).toLowerCase().includes(q))
      )
    })
  }, [govs, query, filter])

  const totals = useMemo(
    () => ({
      govs: govs.length,
      cities: govs.reduce((s, x) => s + x.cities.length, 0),
      covered: govs.filter((x) => x.branchCount > 0).length,
      branches: branches.length,
    }),
    [govs, branches],
  )

  const mayEdit = can('geography.create') || can('geography.edit') || can('organization.edit') || superAdmin
  const mayView = can('geography.view') || can('organization.view') || superAdmin

  const save = async (row) => {
    setBusy(true)
    const dupe = rows.find(
      (r) => r.countryCode === row.countryCode && r.level === row.level && r.code === row.code && r.id !== row.id,
    )
    if (dupe) {
      setFlash({ tone: 'neg', text: g('gov.geo.duplicate') })
      setBusy(false)
      return
    }
    const next = { ...row, updatedAt: new Date().toISOString() }
    try {
      await db.upsertShared(COLLECTION, next, next.id, WRITE)
      await logEvent({
        action: row.createdAt ? 'geography.update' : 'geography.create',
        resourceType: 'geography',
        resourceId: `${next.countryCode}:${next.code}`,
        detail: next.nameEn,
      })
      setFlash({ tone: 'pos', text: g('gov.geo.saved') })
      setEditor(null)
    } catch (err) {
      setFlash({ tone: 'neg', text: err?.say || err?.message || 'Save failed' })
    } finally {
      setBusy(false)
    }
  }

  const toggleStatus = async (row) => {
    const next = { ...row, status: row.status === 'active' ? 'inactive' : 'active', updatedAt: new Date().toISOString() }
    try {
      await db.upsertShared(COLLECTION, next, next.id, WRITE)
      await logEvent({
        action: 'geography.status',
        resourceType: 'geography',
        resourceId: `${row.countryCode}:${row.code}`,
        detail: `${row.nameEn} → ${next.status}`,
      })
    } catch (err) {
      setFlash({ tone: 'neg', text: err?.say || err?.message || 'Update failed' })
    }
  }

  if (!mayView) {
    return <NoAccess title={g('gov.geo.title')} hint={g('gov.geo.readonly')} />
  }

  return (
    <div className="rise">
      <PageIntro title={g('gov.geo.title')} subtitle={g('gov.geo.sub')} />

      <Notice tone="info">{g('gov.geo.notice')}</Notice>
      {flash && (
        <div className="mt-3">
          <Notice tone={flash.tone}>{flash.text}</Notice>
        </div>
      )}

      <Grid cols={4}>
        <Kpi label={`${g('gov.geo.governorates')} · ${labels.gov.en}`} value={fmt.num(totals.govs)} tone="teal" />
        <Kpi label={`${g('gov.geo.cities')} · ${labels.city.en}`} value={fmt.num(totals.cities)} tone="info" />
        <Kpi label={g('gov.geo.coverage')} value={`\u2066${fmt.num(totals.covered)} / ${fmt.num(totals.govs)}\u2069`} tone="pos" />
        <Kpi label={g('gov.geo.branches')} value={fmt.num(totals.branches)} tone="neutral" />
      </Grid>

      <div className="flex flex-col lg:flex-row lg:items-center gap-2 mt-4 mb-3">
        <div className="relative flex-1 min-w-0">
          <Search size={14} className="absolute top-1/2 -translate-y-1/2 start-3 text-[var(--muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={g('gov.geo.search')}
            aria-label={g('gov.geo.search')}
            className="w-full h-10 ps-9 pe-3 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[12px]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            aria-label={g('gov.geo.country')}
            options={COUNTRIES.map((c) => ({ value: c.code, label: lang === 'ar' ? c.nameAr : c.nameEn }))}
            className="h-10 text-[12px]"
          />
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: g('gov.geo.all'), count: govs.length },
              { value: 'with', label: g('gov.geo.withBranches') },
              { value: 'without', label: g('gov.geo.withoutBranches') },
            ]}
          />
          {mayEdit && (
            <button
              type="button"
              className="btn btn-primary h-10 px-3 text-[12px]"
              onClick={() =>
                setEditor({
                  id: `geo::${country}::new-${Date.now()}`,
                  countryCode: country,
                  level: 'governorate',
                  code: '',
                  nameEn: '',
                  nameAr: '',
                  parentCode: '',
                  status: 'active',
                })
              }
            >
              <Plus size={13} className="me-1" />
              {g('gov.geo.addGov')}
            </button>
          )}
        </div>
      </div>

      <Panel title={`${labels.gov[lang] || labels.gov.en} · ${fmt.num(filtered.length)}`}>
        {loading ? (
          <Empty title={t('common.loading')} />
        ) : filtered.length === 0 ? (
          <Empty title={g('gov.geo.empty')} />
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {filtered.map((gov) => {
              const expanded = open === gov.id
              return (
                <div key={gov.id}>
                  <div className="flex items-center gap-2 py-2">
                    <button
                      type="button"
                      onClick={() => setOpen(expanded ? '' : gov.id)}
                      aria-expanded={expanded}
                      aria-label={expandLabel(gov, lang)}
                      className="w-7 h-7 grid place-items-center rounded-md hover:bg-[var(--surface-2)]"
                    >
                      {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} className="rtl:-scale-x-100" />}
                    </button>
                    <MapPin size={13} className="text-[var(--muted)] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="text-[12px] font-medium text-[var(--ink)]">{lang === 'ar' ? gov.nameAr : gov.nameEn}</span>
                      <span className="num text-[10.5px] text-[var(--muted)] ms-2">{gov.code}</span>
                    </div>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] text-[var(--muted)]">
                      <Store size={11} />
                      <span className="num">{fmt.num(gov.branchCount)}</span>
                    </span>
                    <Badge tone={gov.status === 'active' ? 'pos' : 'neutral'}>
                      {gov.status === 'active' ? g('gov.geo.active') : g('gov.geo.inactive')}
                    </Badge>
                    {mayEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditor({
                            id: `geo::${country}::${gov.code}::new-${Date.now()}`,
                            countryCode: country,
                            level: 'city',
                            code: '',
                            nameEn: '',
                            nameAr: '',
                            parentCode: gov.code,
                            status: 'active',
                          })
                        }
                        className="btn btn-ghost h-7 px-2 text-[10.5px]"
                      >
                        {g('gov.geo.addCity')}
                      </button>
                    )}
                  </div>

                  {expanded && (
                    <div className="ps-9 pb-2.5 space-y-1.5">
                      {gov.cities.length === 0 ? (
                        <p className="text-[11px] text-[var(--muted)]">
                          {gov.branchCount === 0 ? g('gov.geo.noBranch') : '—'}
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {gov.cities.map((city) => {
                            const cityBranches = branches.filter((b) => b.govEn === gov.nameEn && b.areaEn === city.nameEn)
                            return (
                              <li key={city.id} className="flex items-center gap-2 text-[11.5px]">
                                <span className="w-1 h-1 rounded-full bg-[var(--muted)]" />
                                <span className="text-[var(--ink)]">{lang === 'ar' ? city.nameAr : city.nameEn}</span>
                                <span className="num text-[10px] text-[var(--muted)]">{city.code}</span>
                                <span className="ms-auto num text-[10.5px] text-[var(--muted)]">{fmt.num(cityBranches.length)}</span>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {gov.branchCount > 0
                          ? branches
                              .filter((b) => b.govEn === gov.nameEn)
                              .slice(0, 8)
                              .map((b) => (
                                <span key={b.id} className="chip text-[10px] inline-flex items-center gap-1">
                                  <Store size={9} />
                                  {pick(b, 'name')}
                                </span>
                              ))
                          : null}
                        {mayEdit && (
                          <button
                            type="button"
                            onClick={() => toggleStatus(gov)}
                            className="btn btn-ghost h-7 px-2 text-[10.5px]"
                          >
                            {gov.status === 'active' ? g('gov.geo.deactivate') : g('gov.geo.activate')}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Panel>

      <p className="text-[10.5px] text-[var(--muted)] mt-2">{g('gov.geo.seedNote')}</p>

      {editor && (
        <Modal
          open
          onClose={() => setEditor(null)}
          title={editor.level === 'city' ? g('gov.geo.addCity') : g('gov.geo.addGov')}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost text-[12px]" onClick={() => setEditor(null)}>
                {g('gov.geo.cancel')}
              </button>
              <button
                type="button"
                disabled={busy || !editor.code || !editor.nameEn}
                className="btn btn-primary text-[12px] disabled:opacity-50"
                onClick={() =>
                  save({
                    ...editor,
                    id:
                      editor.level === 'governorate'
                        ? `geo::${editor.countryCode}::${editor.code}`
                        : `geo::${editor.countryCode}::${editor.parentCode}::${editor.code}`,
                    createdAt: editor.createdAt || new Date().toISOString(),
                  })
                }
              >
                {g('gov.geo.save')}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            {editor.level === 'city' && (
              <Field label={g('gov.geo.parent')}>
                <TextInput value={editor.parentCode} disabled />
              </Field>
            )}
            <Field label={`${g('gov.geo.code')} · ${editor.level === 'city' ? labels.city.en : labels.gov.en}`}>
              <TextInput
                value={editor.code}
                onChange={(e) => setEditor({ ...editor, code: e.target.value.toUpperCase() })}
                placeholder={editor.level === 'governorate' ? 'EG-XXX' : 'CITY-01'}
              />
            </Field>
            <Field label={g('gov.geo.nameEn')}>
              <TextInput value={editor.nameEn} onChange={(e) => setEditor({ ...editor, nameEn: e.target.value })} />
            </Field>
            <Field label={g('gov.geo.nameAr')}>
              <TextInput value={editor.nameAr} onChange={(e) => setEditor({ ...editor, nameAr: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  )
}

function expandLabel(gov, lang) {
  return lang === 'ar' ? `توسيع ${gov.nameAr}` : `Expand ${gov.nameEn}`
}
