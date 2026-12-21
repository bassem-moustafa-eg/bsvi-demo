import React, { useMemo, useRef, useState } from 'react'
import { FileDown, Upload } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../../components/Ui'
import { NoAccess, Notice } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { db } from '../../lib/db'
import { classifySaveError, saveOutcome } from '../../lib/store'
import { useLiveShared } from '../../lib/useLive'
import { parseCsv } from '../../data/finance'
import { exportCsv, useCostCopy } from '../../components/cost/Parts'

/**
 * The geographic register as a working document.
 *
 * The seed ships the 27 governorates and 249 units; a tenant that needs
 * villages, districts or its own local units imports them here, with the same
 * code, parent and source fields the seed writes, and no code change. The
 * screen never calls a partly failed import a success: every row keeps its own
 * answer from the server and the refused ones are listed with their reason.
 */

const COLLECTION = 'geo_units'
const WRITE = { visibleTo: 'public', writableBy: 'anyone' }

const LEVELS = ['governorate', 'city', 'markaz', 'district', 'quarter', 'village', 'local-unit', 'new-city']

const CODE = /^EG-[A-Z0-9]+(-[A-Z0-9]+)+$/

const HEADER = ['code', 'level', 'nameEn', 'nameAr', 'parentCode', 'status']

export default function GeoRegister() {
  const { pick, lang } = useLocale()
  const c = useCostCopy()
  const { branches } = useData()
  const { can, superAdmin } = useGovernance()
  const { data, loading, error } = useLiveShared(COLLECTION, { order: 'nameEn' })

  const rows = useMemo(() => data || [], [data])
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState('all')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('')
  const [preview, setPreview] = useState(null)
  const [outcome, setOutcome] = useState(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef(null)

  const mayView = can('geography.view') || can('organization.view') || can('financial.view') || superAdmin
  const mayEdit = can('geography.create') || can('geography.edit') || can('organization.edit') || superAdmin

  const byCode = useMemo(() => {
    const map = new Map()
    for (const r of rows) if (r.code) map.set(String(r.code), r)
    return map
  }, [rows])

  const counts = useMemo(() => {
    const out = { total: rows.length, governorate: 0, city: 0, markaz: 0, newCity: 0, inactive: 0 }
    for (const r of rows) {
      if (r.level === 'governorate') out.governorate += 1
      if (r.level === 'city') out.city += 1
      if (r.level === 'markaz') out.markaz += 1
      if (r.level === 'new-city') out.newCity += 1
      if (r.status && r.status !== 'active') out.inactive += 1
    }
    return out
  }, [rows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (level !== 'all' && r.level !== level) return false
      if (!q) return true
      return [r.code, r.nameEn, r.nameAr, r.parentCode].some((v) => String(v || '').toLowerCase().includes(q))
    })
  }, [rows, query, level])

  // ── export ───────────────────────────────────────────────────

  const exportRegister = () => {
    const header = ['code', 'level', 'nameEn', 'nameAr', 'parentCode', 'status', 'source', 'asOf', 'updatedAt']
    const body = filtered.map((r) => [
      r.code || '',
      r.level || '',
      r.nameEn || '',
      r.nameAr || '',
      r.parentCode || '',
      r.status || '',
      r.source || '',
      r.asOf || '',
      r.updatedAt || r.createdAt || '',
    ])
    exportCsv(`geo-register-${new Date().toISOString().slice(0, 10)}.csv`, header, body)
  }

  const exportBranches = () => {
    const header = ['code', 'nameAr', 'nameEn', 'govAr', 'govEn', 'areaAr', 'areaEn', 'managerAr', 'managerEn', 'status']
    const body = (branches || []).map((b) => [
      b.code || '',
      b.nameAr || '',
      b.nameEn || '',
      b.govAr || '',
      b.govEn || '',
      b.areaAr || '',
      b.areaEn || '',
      b.managerAr || '',
      b.managerEn || '',
      b.status || '',
    ])
    exportCsv(`branch-directory-${new Date().toISOString().slice(0, 10)}.csv`, header, body)
  }

  const exportTemplate = () => {
    exportCsv('geo-import-template.csv', HEADER, [
      ['EG-CITY-13-002', 'city', 'Port Fouad', 'بورفؤاد', 'EG-GOV-13', 'active'],
      ['EG-VIL-13-003', 'village', 'El Manakh', 'المناخ', 'EG-GOV-13', 'active'],
    ])
  }

  // ── import ───────────────────────────────────────────────────

  const readFile = (file) => {
    if (!file) return
    setFileName(file.name)
    setOutcome(null)
    const reader = new FileReader()
    reader.onload = () => setText(String(reader.result || ''))
    reader.onerror = () => {
      setPreview({ error: 'read', rows: [] })
      setText('')
    }
    reader.readAsText(file, 'utf-8')
  }

  /** Read the pasted rows and say, row by row, what would happen. Nothing is written yet. */
  const check = () => {
    setOutcome(null)
    const table = parseCsv(text).filter((r) => r.some((v) => String(v).trim() !== ''))
    if (!table.length) return setPreview({ error: 'empty', rows: [] })
    const head = table[0].map((h) => String(h).trim().toLowerCase().replace(/\s+/g, ''))
    const at = (names) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1
    const col = {
      code: at(['code', 'geographicid']),
      level: at(['level', 'unittype', 'type']),
      nameEn: at(['nameen', 'englishname']),
      nameAr: at(['namear', 'arabicname']),
      parentCode: at(['parentcode', 'parent']),
      status: at(['status', 'state']),
    }
    if (col.code < 0 || col.nameEn < 0 || col.nameAr < 0) return setPreview({ error: 'header', rows: [] })

    const cell = (r, i) => (i >= 0 ? String(r[i] == null ? '' : r[i]).trim() : '')
    const seen = new Set()
    const out = []
    for (let i = 1; i < table.length; i += 1) {
      const r = table[i]
      const code = cell(r, col.code)
      const unitLevel = cell(r, col.level) || 'city'
      const nameEn = cell(r, col.nameEn)
      const nameAr = cell(r, col.nameAr)
      const parentCode = cell(r, col.parentCode)
      const status = cell(r, col.status) || 'active'
      const existing = byCode.get(code) || null
      const problems = []
      if (!code) problems.push('code')
      else if (!CODE.test(code)) problems.push('codeFormat')
      if (code && seen.has(code)) problems.push('dupe')
      if (code) seen.add(code)
      if (!LEVELS.includes(unitLevel)) problems.push('level')
      if (!nameEn) problems.push('nameEn')
      if (!nameAr) problems.push('nameAr')
      if (unitLevel !== 'governorate' && !parentCode) problems.push('parent')
      else if (unitLevel !== 'governorate' && !byCode.get(parentCode) && !seen.has(parentCode)) problems.push('parent')
      const same =
        existing &&
        !problems.length &&
        existing.level === unitLevel &&
        existing.nameEn === nameEn &&
        existing.nameAr === nameAr &&
        String(existing.parentCode || '') === parentCode &&
        String(existing.status || 'active') === status
      out.push({
        line: i + 1,
        code,
        level: unitLevel,
        nameEn,
        nameAr,
        parentCode,
        status,
        existing,
        problems,
        state: problems.length ? 'error' : same ? 'same' : existing ? 'update' : 'new',
      })
    }
    setPreview({ error: '', rows: out, name: fileName || '' })
  }

  const apply = async () => {
    if (!preview || preview.error || !mayEdit) return
    const todo = preview.rows.filter((r) => r.state === 'new' || r.state === 'update')
    if (!todo.length) return
    setBusy(true)
    const now = new Date().toISOString()
    const source = `${c('cost.geo.importSource')}: ${preview.name || 'CSV'} · ${now.slice(0, 10)}`
    const results = []
    for (const row of todo) {
      const id = row.existing ? row.existing.id : `geo::EG::${row.code}`
      const doc = {
        ...(row.existing || {}),
        id,
        countryCode: (row.existing && row.existing.countryCode) || 'EG',
        level: row.level,
        code: row.code,
        nameEn: row.nameEn,
        nameAr: row.nameAr,
        parentCode: row.parentCode,
        status: row.status,
        source,
        asOf: now.slice(0, 10),
        createdAt: (row.existing && row.existing.createdAt) || now,
        updatedAt: now,
      }
      let answer
      try {
        const stored = await saveOutcome(db.upsertShared(COLLECTION, doc, id, WRITE))
        answer = stored && stored.ok !== false
          ? { ok: true }
          : { ok: false, reason: (stored && stored.reason) || c('cost.common.refuse.write') }
      } catch (err) {
        answer = { ok: false, reason: classifySaveError(err) || c('cost.common.refuse.write') }
      }
      results.push({ ...row, answer })
    }
    setBusy(false)
    const saved = results.filter((r) => r.answer.ok).length
    const failed = results.filter((r) => !r.answer.ok)
    setOutcome({
      saved,
      failed: failed.length,
      unchanged: preview.rows.filter((r) => r.state === 'same').length,
      rejected: preview.rows.filter((r) => r.state === 'error').length,
      failures: failed.map((r) => ({ code: r.code, line: r.line, reason: r.answer.reason })),
    })
    setPreview({ ...preview, rows: preview.rows.map((r) => {
      const hit = results.find((x) => x.line === r.line)
      if (!hit) return r
      return { ...r, state: hit.answer.ok ? 'done' : 'error', problems: hit.answer.ok ? [] : [String(hit.answer.reason || '')] }
    }) })
  }

  if (!mayView) return <NoAccess title={c('cost.geo.title')} hint={c('cost.common.readOnly')} />

  const levelLabel = (l) => c(`cost.geo.level.${l}`)

  const previewRows = preview && preview.rows ? preview.rows.slice(0, 200) : []

  return (
    <div className="rise">
      <PageIntro title={c('cost.geo.title')} subtitle={c('cost.geo.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-ghost" onClick={exportRegister}>
            <FileDown size={14} /> {c('cost.geo.exportRegister')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportBranches}>
            <FileDown size={14} /> {c('cost.geo.exportBranches')}
          </button>
        </div>
      </PageIntro>

      <Grid cols={5}>
        <Kpi label={c('cost.geo.kpi.units')} value={counts.total} />
        <Kpi label={c('cost.geo.kpi.governorates')} value={counts.governorate} />
        <Kpi label={c('cost.geo.kpi.cities')} value={counts.city} />
        <Kpi label={c('cost.geo.kpi.markaz')} value={counts.markaz} />
        <Kpi label={c('cost.geo.kpi.newCity')} value={counts.newCity} />
      </Grid>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Panel title={c('cost.geo.importTitle')} hint={c('cost.geo.importHint')}>
          {!mayEdit ? <Notice tone="info">{c('cost.common.readOnly')}</Notice> : null}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => readFile(e.target.files && e.target.files[0])}
            />
            <button type="button" className="btn btn-ghost" disabled={!mayEdit} onClick={() => fileRef.current && fileRef.current.click()}>
              <Upload size={14} /> {c('cost.geo.pickFile')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={exportTemplate}>
              {c('cost.geo.template')}
            </button>
            {fileName ? <span className="text-[12px] text-[var(--muted)]">{fileName}</span> : null}
          </div>
          <textarea
            className="mt-2 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] p-2 text-[12px] num"
            rows={6}
            dir="ltr"
            placeholder={`code,level,nameEn,nameAr,parentCode,status\nEG-CITY-13-002,city,Port Fouad,بورفؤاد,EG-GOV-13,active`}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setPreview(null)
              setOutcome(null)
            }}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={check} disabled={!text.trim()}>
              {c('cost.geo.check')}
            </button>
            {preview && preview.rows && preview.rows.some((r) => r.state === 'new' || r.state === 'update') ? (
              <button type="button" className="btn btn-primary" onClick={apply} disabled={busy || !mayEdit}>
                {busy ? c('cost.common.saving') : c('cost.geo.apply', { n: preview.rows.filter((r) => r.state === 'new' || r.state === 'update').length })}
              </button>
            ) : null}
          </div>

          {preview && preview.error ? (
            <div className="mt-3">
              <Notice tone="neg">{c(`cost.geo.err.${preview.error}`)}</Notice>
            </div>
          ) : null}

          {preview && preview.rows && preview.rows.length ? (
            <div className="mt-3">
              <div className="text-[12px] text-[var(--muted)]">
                {c('cost.geo.summary', {
                  added: preview.rows.filter((r) => r.state === 'new').length,
                  updated: preview.rows.filter((r) => r.state === 'update').length,
                  same: preview.rows.filter((r) => r.state === 'same').length,
                  bad: preview.rows.filter((r) => r.state === 'error').length,
                })}
              </div>
            </div>
          ) : null}

          {outcome ? (
            <div className="mt-3 space-y-2">
              <Notice tone={outcome.failed ? 'neg' : 'pos'}>
                {outcome.failed
                  ? c('cost.geo.partial', { saved: outcome.saved, failed: outcome.failed })
                  : c('cost.geo.saved', { saved: outcome.saved })}
              </Notice>
              {outcome.failures.length ? (
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{c('cost.geo.col.code')}</th>
                      <th>{c('cost.geo.col.line')}</th>
                      <th>{c('cost.geo.col.reason')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outcome.failures.map((f) => (
                      <tr key={`${f.line}-${f.code}`}>
                        <td className="num">{f.code || '—'}</td>
                        <td className="num">{f.line}</td>
                        <td className="text-[var(--neg)]">{f.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
          ) : null}
        </Panel>

        <Panel title={c('cost.geo.previewTitle')} hint={c('cost.geo.previewHint')}
          bodyClass="!p-0"
        >
          {!previewRows.length ? (
            <Empty title={c('cost.geo.nothing')} hint={c('cost.geo.nothingHint')} />
          ) : (
            <div className="tbl-scroll max-h-[420px] overflow-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{c('cost.geo.col.line')}</th>
                    <th>{c('cost.geo.col.code')}</th>
                    <th>{c('cost.geo.col.level')}</th>
                    <th>{c('cost.geo.col.name')}</th>
                    <th>{c('cost.geo.col.parent')}</th>
                    <th>{c('cost.geo.col.state')}</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r) => (
                    <tr key={`${r.line}-${r.code}`}>
                      <td className="num">{r.line}</td>
                      <td className="num">{r.code || '—'}</td>
                      <td>{levelLabel(r.level)}</td>
                      <td>{lang === 'ar' ? r.nameAr : r.nameEn}</td>
                      <td className="num">{r.parentCode || '—'}</td>
                      <td>
                        <Badge tone={r.state === 'error' ? 'neg' : r.state === 'done' ? 'pos' : r.state === 'same' ? 'neutral' : 'warn'}>
                          {c(`cost.geo.state.${r.state}`)}
                        </Badge>
                        {r.problems && r.problems.length ? (
                          <span className="ms-2 text-[11px] text-[var(--muted)]">{r.problems.map((p) => c(`cost.geo.err.${p}`)).join(' · ')}</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <Panel
        className="mt-4"
        title={c('cost.geo.registerTitle')}
        hint={c('cost.geo.registerHint', { shown: Math.min(filtered.length, 300), total: rows.length })}
        bodyClass="!p-0"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="input"
              placeholder={c('cost.common.search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Segmented
              value={level}
              onChange={setLevel}
              options={[{ value: 'all', label: c('cost.geo.all') }, ...LEVELS.map((l) => ({ value: l, label: levelLabel(l) }))]}
            />
          </div>
        }
      >
        {loading ? (
          <div className="py-6 text-center text-[12px] text-[var(--muted)]">{c('cost.common.loading')}</div>
        ) : error ? (
          <Notice tone="neg">{String(error.message || error)}</Notice>
        ) : !filtered.length ? (
          <Empty title={c('cost.common.noData')} />
        ) : (
          <div className="tbl-scroll max-h-[520px] overflow-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.geo.col.code')}</th>
                  <th>{c('cost.geo.col.level')}</th>
                  <th>{c('cost.geo.col.nameAr')}</th>
                  <th>{c('cost.geo.col.nameEn')}</th>
                  <th>{c('cost.geo.col.parent')}</th>
                  <th>{c('cost.geo.col.status')}</th>
                  <th>{c('cost.geo.col.source')}</th>
                  <th>{c('cost.geo.col.updated')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 300).map((r) => (
                  <tr key={r.id || r.code}>
                    <td className="num">{r.code || '—'}</td>
                    <td>{r.level ? levelLabel(r.level) : '—'}</td>
                    <td>{r.nameAr || '—'}</td>
                    <td>{r.nameEn || '—'}</td>
                    <td className="num">{r.parentCode || '—'}</td>
                    <td>
                      <Badge tone={r.status === 'active' || !r.status ? 'pos' : 'neutral'}>{r.status === 'active' || !r.status ? c('cost.geo.statusActive') : c('cost.geo.statusInactive')}</Badge>
                    </td>
                    <td className="max-w-[240px] truncate text-[11px] text-[var(--muted)]" title={r.source || ''}>
                      {r.source ? String(r.source).slice(0, 90) : c('cost.common.missing')}
                    </td>
                    <td className="num text-[11px]">{(r.updatedAt || r.asOf || r.createdAt || '').slice(0, 10) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="mt-3 text-[12px] text-[var(--muted)]">{c('cost.geo.note')}</p>
    </div>
  )
}
