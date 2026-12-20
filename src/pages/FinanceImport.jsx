import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, FileUp, Upload, XCircle } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice, Select } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useBranchLabel } from '../lib/branchLabel'
import { useFinance } from '../data/FinanceProvider'
import { IMPORT_FIELDS, detectMapping, mapRows, parseCsv } from '../data/finance'

export default function FinanceImport() {
  const { t, fmt, pick } = useLocale()
  const branchLabel = useBranchLabel()
  const navigate = useNavigate()
  const { can, branches, visibleEntries, importRows, settings, busy } = useFinance()

  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState([])
  const [rows, setRows] = useState([])
  const [mapping, setMapping] = useState({})
  const [message, setMessage] = useState(null)
  const [imported, setImported] = useState(null)

  // Viewing the import screen is a view right; committing rows is not.
  const canImport = can('financial.enter')
  const allowed = canImport || can('financial.view')

  const duplicates = useMemo(() => {
    const map = {}
    visibleEntries.forEach((e) => {
      if (e.externalRef) map[String(e.externalRef).toLowerCase()] = e.ref
    })
    return map
  }, [visibleEntries])

  const mapped = useMemo(() => {
    if (!rows.length) return []
    return mapRows(rows, mapping, { branches, duplicates }).slice(0, settings.importMaxRows || 200)
  }, [rows, mapping, branches, duplicates, settings.importMaxRows])

  const valid = mapped.filter((r) => r.errors.length === 0)
  const invalid = mapped.filter((r) => r.errors.length > 0)
  const dupes = valid.filter((r) => r.duplicateOf)

  const onFile = async (file) => {
    if (!file) return
    setMessage(null)
    setImported(null)
    setFileName(file.name)
    try {
      const text = await file.text()
      const parsed = parseCsv(text)
      if (parsed.length < 2) {
        setMessage({ tone: 'warn', text: t('fc.impNoRows') })
        setRows([])
        setHeaders([])
        return
      }
      const head = parsed[0].map((h) => String(h).trim())
      setHeaders(head)
      setRows(parsed)
      setMapping(detectMapping(head))
    } catch (err) {
      setMessage({ tone: 'warn', text: `${t('fc.impBadFile')} ${err?.message || ''}` })
    }
  }

  const commit = async () => {
    const payload = valid.map((r) => r.draft)
    const result = await importRows(payload)
    if (!result.ok) {
      setMessage({ tone: 'warn', text: t(`fc.v.${result.error.code}`, result.error.vars) })
      return
    }
    setImported(result.count)
    setMessage({ tone: 'info', text: t('fc.impDone', { n: result.count }) })
  }

  const history = useMemo(
    () => visibleEntries.filter((e) => e.source === 'import').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 8),
    [visibleEntries],
  )

  if (!allowed) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  return (
    <div className="rise">
      <PageIntro title={t('fc.impTitle')} subtitle={t('fc.impSub')} />

      {!canImport ? <Notice tone="info">{t('gov.viewOnly')}</Notice> : null}

      <fieldset disabled={!canImport} className="contents">

      {message ? <Notice tone={message.tone === 'info' ? 'info' : 'warn'}>{message.text}</Notice> : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel title={t('fc.impChoose')} hint={t('fc.impExpect')}>
          <label className="flex flex-col items-center justify-center gap-2 border border-dashed border-[var(--line-strong)] rounded-[var(--radius)] px-4 py-7 cursor-pointer hover:bg-[var(--surface-2)]">
            <FileUp size={20} className="text-[var(--muted)]" />
            <span className="text-[12px] font-medium text-[var(--navy)]">{fileName || t('fc.impChoose')}</span>
            <span className="text-[10.5px] text-[var(--muted)] text-center">{t('fc.impOptional')}</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <p className="text-[10.5px] text-[var(--muted)] mt-2.5">{t('fc.impNote')}</p>
        </Panel>

        <Panel className="lg:col-span-2" title={t('fc.impMapping')} hint={t('fc.impMappingHint')}>
          {headers.length === 0 ? (
            <Empty title={t('fc.impChoose')} hint={t('fc.impExpect')} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {IMPORT_FIELDS.map((field) => (
                <label key={field.id} className="block">
                  <span className="block text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1">
                    {t(field.labelKey)}
                    {field.required ? <span className="text-[var(--neg)]"> *</span> : null}
                  </span>
                  <Select
                    className="!h-8 !text-[11.5px]"
                    value={mapping[field.id] == null ? '' : String(mapping[field.id])}
                    onChange={(e) =>
                      setMapping((m) => ({ ...m, [field.id]: e.target.value === '' ? null : Number(e.target.value) }))
                    }
                    options={[
                      { value: '', label: t('fc.impNotMapped') },
                      ...headers.map((h, i) => ({ value: String(i), label: `${i + 1}. ${h}` })),
                    ]}
                  />
                </label>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {mapped.length ? (
        <>
          <Grid cols={3} className="mt-3">
            <Kpi label={t('fc.impValid')} value={fmt.num(valid.length)} tone="pos" />
            <Kpi label={t('fc.impInvalid')} value={fmt.num(invalid.length)} tone={invalid.length ? 'neg' : 'neutral'} />
            <Kpi label={t('fc.impDuplicate')} value={fmt.num(dupes.length)} tone={dupes.length ? 'warn' : 'neutral'} />
          </Grid>

          <Panel
            className="mt-3"
            bodyClass="!p-0"
            title={t('fc.impPreview')}
            hint={t('fc.count', { n: mapped.length })}
            action={
              <button
                type="button"
                className="btn btn-primary !h-8 !text-[11.5px]"
                disabled={busy || valid.length === 0}
                onClick={commit}
              >
                <Upload size={13} /> {t('fc.impCommit', { n: valid.length })}
              </button>
            }
          >
            <div className="tbl-scroll max-h-[420px]">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{t('fc.impRow', { n: '' })}</th>
                    <th>{t('fc.f.description')}</th>
                    <th>{t('fc.f.branch')}</th>
                    <th>{t('fc.f.category')}</th>
                    <th className="text-end">{t('fc.f.gross')}</th>
                    <th>{t('fc.colStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {mapped.map((row) => {
                    const branch = (branches || []).find((b) => b.id === row.draft.branchId)
                    return (
                      <tr key={row.rowNumber}>
                        <td className="num text-[11px] text-[var(--muted)]">{row.rowNumber}</td>
                        <td className="max-w-[220px] truncate text-[11.5px]">{row.draft.description || '—'}</td>
                        <td className="text-[11px] text-[var(--muted)]">{branch ? `${branch.code} · ${pick(branch, 'name')}` : '—'}</td>
                        <td className="text-[11px] text-[var(--muted)]">{row.draft.category || '—'}</td>
                        <td className="text-end num text-[11.5px]">{fmt.num(row.draft.grossAmount)}</td>
                        <td>
                          {row.errors.length ? (
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--neg)]">
                              <XCircle size={11} /> {t(`fc.v.${row.errors[0].code}`)}
                            </span>
                          ) : row.duplicateOf ? (
                            <Badge tone="warn">{t('fc.v.duplicate', { ref: row.duplicateOf })}</Badge>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-[#0a7a54]">
                              <CheckCircle2 size={11} /> {t('fc.impValid')}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
          <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('fc.impNote')}</p>
        </>
      ) : null}

      <Panel className="mt-3" bodyClass="!p-0" title={t('fc.impHistory')}>
        {history.length === 0 ? (
          <Empty title={t('fc.impHistoryEmpty')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('fc.colRef')}</th>
                  <th>{t('fc.colDate')}</th>
                  <th>{t('fc.colBranch')}</th>
                  <th className="text-end">{t('fc.colAmount')}</th>
                  <th>{t('fc.colStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id} data-clickable="true" onClick={() => navigate('/finance/records')}>
                    <td className="num text-[11.5px] text-[var(--navy)]">{row.ref}</td>
                    <td className="text-[11px] text-[var(--muted)]">{fmt.dateLabel(row.createdAt)}</td>
                    <td className="text-[11px] text-[var(--muted)]">{branchLabel(row.branchId, row.branchName)}</td>
                    <td className="text-end num text-[11.5px]">{fmt.money(row.grossAmount)}</td>
                    <td className="text-[11px] text-[var(--muted)]">{t(`fc.status.${row.status}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {imported != null ? (
        <p className="text-[11px] text-[#0a7a54] mt-2">{t('fc.impDone', { n: imported })}</p>
      ) : null}
      </fieldset>
    </div>
  )
}
