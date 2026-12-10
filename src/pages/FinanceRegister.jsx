import React, { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Download, Plus } from 'lucide-react'
import { Badge, Empty, Kpi, PageIntro, Panel, Grid, Segmented } from '../components/Ui'
import { Drawer, Modal, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { DecisionDialog, RecordDetail, StatusPill, TypePill, moneyOf } from '../components/FinRecord'
import { useLocale } from '../i18n/LocaleProvider'
import { useFinance } from '../data/FinanceProvider'
import { download } from '../lib/download'
import { storage } from '../lib/storage'
import {
  CATEGORIES,
  ENTRY_TYPES,
  STATUSES,
  countsAsActual,
  countsAsPending,
  csvFor,
  reportingAmount,
  round2,
} from '../data/finance'

export default function FinanceRegister({ initialTab = 'financial' }) {
  const { t, fmt, pick } = useLocale()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const {
    me,
    can,
    visibleEntries,
    operational,
    actionsFor,
    operationalActionsFor,
    decide,
    decideOperational,
    months,
    busy,
  } = useFinance()

  const [tab, setTab] = useState(params.get('tab') === 'operational' ? 'operational' : initialTab)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('all')
  const [period, setPeriod] = useState('all')
  const [detail, setDetail] = useState(null)
  const [decision, setDecision] = useState(null)
  const [error, setError] = useState(null)
  const [flash, setFlash] = useState(null)

  const allowed = can('financial.view') || can('operations.view')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return visibleEntries
      .filter((e) => (status === 'all' ? true : e.status === status))
      .filter((e) => (type === 'all' ? true : e.type === type))
      .filter((e) => (period === 'all' ? true : e.period === period))
      .filter((e) => {
        if (!q) return true
        return [e.ref, e.description, e.externalRef, e.supplierRef, e.branchName, e.branchId, e.purpose]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.ref).localeCompare(String(a.ref)))
  }, [visibleEntries, status, type, period, query])

  const filteredOps = useMemo(() => {
    const q = query.trim().toLowerCase()
    return operational
      .filter((e) => (status === 'all' ? true : e.status === status))
      .filter((e) => (period === 'all' ? true : e.period === period))
      .filter((e) => {
        if (!q) return true
        return [e.ref, e.note, e.source, e.branchName, e.branchId].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
      })
  }, [operational, status, period, query])

  const totals = useMemo(() => {
    const actual = filtered.filter((e) => countsAsActual(e.status))
    const pending = filtered.filter((e) => countsAsPending(e.status))
    const revenue = actual.filter((e) => e.type === 'revenue').reduce((s, e) => s + reportingAmount(e), 0)
    const expense = actual.filter((e) => e.type === 'expense').reduce((s, e) => s + reportingAmount(e), 0)
    return {
      revenue: round2(revenue),
      expense: round2(expense),
      contribution: round2(revenue - expense),
      pending: round2(pending.reduce((s, e) => s + reportingAmount(e), 0)),
    }
  }, [filtered])

  const onExport = async () => {
    if (!can('financial.export')) {
      setFlash({ tone: 'warn', text: t('fc.exportNoPerm') })
      return
    }
    try {
      const columns = [
        { id: 'ref', label: 'Reference' },
        { id: 'date', label: 'Date' },
        { id: 'period', label: 'Period' },
        { id: 'type', label: 'Type' },
        { id: 'category', label: 'Category' },
        { id: 'branch', label: 'Location' },
        { id: 'description', label: 'Description' },
        { id: 'net', label: 'Net' },
        { id: 'tax', label: 'Tax' },
        { id: 'gross', label: 'Gross' },
        { id: 'currency', label: 'Currency' },
        { id: 'reporting', label: 'Reporting amount' },
        { id: 'status', label: 'Status' },
        { id: 'owner', label: 'Recorded by' },
      ]
      const rows = filtered.map((e) => ({
        ref: e.ref,
        date: e.date,
        period: e.period,
        type: e.type,
        category: e.category,
        branch: e.branchId,
        description: e.description,
        net: e.netAmount,
        tax: e.taxAmount,
        gross: e.grossAmount,
        currency: e.currency,
        reporting: reportingAmount(e),
        status: e.status,
        owner: e.createdByNameEn || e.createdBy,
      }))
      const csv = csvFor(rows, columns)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const { url } = await storage.upload(blob, `financial-records-${Date.now()}.csv`)
      await download.saveFile(url, 'financial-records.csv')
      setFlash({ tone: 'info', text: t('fc.exportOk') })
    } catch (err) {
      setFlash({ tone: 'warn', text: `${t('fc.exportFailed')} ${err?.say || err?.message || ''}` })
    }
  }

  const act = async (action, note) => {
    const entry = decision.entry
    const isOps = entry.value !== undefined && !entry.grossAmount
    const result = await (isOps ? decideOperational : decide)(entry, action.id, note)
    if (!result.ok) {
      setError(t(`fc.v.${result.error.code}`, result.error.vars))
      return
    }
    setDecision(null)
    setDetail(null)
    setError(null)
  }

  if (!allowed) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  const rows = tab === 'financial' ? filtered : filteredOps

  return (
    <div className="rise">
      <PageIntro title={tab === 'financial' ? t('fc.regTitle') : t('fc.regOpTitle')} subtitle={tab === 'financial' ? t('fc.regSub') : t('fc.regOpSub')}>
        {tab === 'financial' ? (
          <button type="button" className="btn !h-8 !text-[11.5px]" onClick={onExport}>
            <Download size={13} /> {t('fc.exportTitle')}
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-primary !h-8 !text-[11.5px]"
          onClick={() => navigate(tab === 'financial' ? '/finance/new' : '/finance/new/operational')}
        >
          <Plus size={13} /> {tab === 'financial' ? t('nav.finNew') : t('nav.finNewOp')}
        </button>
      </PageIntro>

      {flash ? <Notice tone={flash.tone === 'info' ? 'info' : 'warn'}>{flash.text}</Notice> : null}

      <Segmented
        className="mb-3 mt-3"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'financial', label: t('nav.finRecords'), count: filtered.length },
          { value: 'operational', label: t('nav.finOpRecords'), count: filteredOps.length },
        ]}
      />

      {tab === 'financial' ? (
        <Grid cols={4} className="mb-3">
          <Kpi label={t('fc.type.revenue')} value={fmt.moneyCompact(totals.revenue)} tone="pos" hint={t('fc.repApprovedOnly')} />
          <Kpi label={t('fc.type.expense')} value={fmt.moneyCompact(totals.expense)} tone="warn" hint={t('fc.repApprovedOnly')} />
          <Kpi label={t('fc.repContribution')} value={fmt.moneyCompact(totals.contribution)} tone={totals.contribution >= 0 ? 'teal' : 'neg'} />
          <Kpi label={t('fc.budPending')} value={fmt.moneyCompact(totals.pending)} tone="info" hint={t('fc.budSub')} />
        </Grid>
      ) : null}

      <Panel
        bodyClass="!p-0"
        title={tab === 'financial' ? t('fc.regTitle') : t('fc.regOpTitle')}
        hint={t('fc.count', { n: rows.length })}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <TextInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('fc.filterSearch')}
              className="!h-8 !text-[11.5px] !w-[220px]"
              aria-label={t('fc.filterSearch')}
            />
            <Select
              className="!h-8 !text-[11.5px] !w-auto"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              options={[{ value: 'all', label: t('fc.allStatuses') }, ...STATUSES.map((s) => ({ value: s.id, label: t(s.labelKey) }))]}
            />
            {tab === 'financial' ? (
              <Select
                className="!h-8 !text-[11.5px] !w-auto"
                value={type}
                onChange={(e) => setType(e.target.value)}
                options={[{ value: 'all', label: t('fc.allTypes') }, ...ENTRY_TYPES.map((x) => ({ value: x.id, label: t(x.labelKey) }))]}
              />
            ) : null}
            <Select
              className="!h-8 !text-[11.5px] !w-auto"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              options={[{ value: 'all', label: t('fc.allPeriods') }, ...(months || []).slice().reverse().map((m) => ({ value: m, label: fmt.monthLabel(m) }))]}
            />
          </div>
        }
      >
        {rows.length === 0 ? (
          <Empty title={t('fc.noRecords')} hint={t('fc.noRecordsHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('fc.colRef')}</th>
                  <th>{t('fc.colDate')}</th>
                  <th>{tab === 'financial' ? t('fc.colCategory') : t('fc.opColCategory')}</th>
                  <th>{t('fc.colBranch')}</th>
                  <th className="text-end">{tab === 'financial' ? t('fc.colAmount') : t('fc.opColValue')}</th>
                  <th>{t('fc.colStatus')}</th>
                  <th>{t('fc.colOwner')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const ops = tab === 'operational'
                  return (
                    <tr key={row.id} data-clickable="true" onClick={() => setDetail(row)}>
                      <td className="num text-[11.5px] font-medium text-[var(--navy)] whitespace-nowrap">{row.ref}</td>
                      <td className="text-[11px] text-[var(--muted)] whitespace-nowrap">{fmt.dateLabel(row.date)}</td>
                      <td className="max-w-[200px]">
                        <span className="block truncate text-[11.5px] text-[var(--ink)]">
                          {ops
                            ? t(`fc.ocat.${row.category}`)
                            : t((CATEGORIES.find((c) => c.id === row.category) || {}).labelKey || 'fc.issue.unmapped')}
                        </span>
                        {!ops ? <span className="mt-0.5 block"><TypePill type={row.type} /></span> : null}
                      </td>
                      <td className="text-[11.5px] text-[var(--muted)]">{pick(row, 'branchName') || row.branchId}</td>
                      <td className="text-end num text-[11.5px]">
                        {ops ? `${fmt.num1(row.value)} · ${t(row.unit || 'op.unit.count')}` : moneyOf(fmt, row)}
                      </td>
                      <td>
                        <StatusPill status={row.status} />
                      </td>
                      <td className="text-[11px] text-[var(--muted)] truncate max-w-[130px]">{pick(row, 'createdByName') || row.createdBy}</td>
                      <td className="text-end">
                        <ChevronRight size={14} className="rtl-flip inline text-[var(--muted)]" />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="text-[10.5px] text-[var(--muted)] mt-2 flex flex-wrap items-center gap-x-2">
        <Badge tone="neutral">{t('fc.demoFlag')}</Badge>
        <span>{t('fc.demoNote')}</span>
        {me ? <span>· {t('fc.colOwner')}: {pick(me, 'name')}</span> : null}
      </p>

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={t('fc.detail')}
        subtitle={detail?.ref}
        wide
      >
        {detail ? (
          <RecordDetail
            entry={detail}
            actions={(detail.value !== undefined && !detail.grossAmount ? operationalActionsFor(detail) : actionsFor(detail)).filter((a) => !a.blocked)}
            onDecide={(entry, action) => {
              setDecision({ entry, action })
              setError(null)
            }}
          />
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(decision)}
        onClose={() => setDecision(null)}
        title={t('fc.decisionTitle', { ref: decision?.entry?.ref || '' })}
        width="lg"
      >
        {decision ? (
          <DecisionDialog
            entry={decision.entry}
            action={decision.action}
            error={error}
            busy={busy}
            onClose={() => setDecision(null)}
            onSubmit={(action, note) => act(action, note)}
          />
        ) : null}
      </Modal>
    </div>
  )
}
