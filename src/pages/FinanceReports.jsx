import React, { useMemo, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { Badge, Empty, PageIntro, Panel, Segmented } from '../components/Ui'
import { Notice, NoAccess, Select } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useBranchLabel } from '../lib/branchLabel'
import { useFinance } from '../data/FinanceProvider'
import { download } from '../lib/download'
import { storage } from '../lib/storage'
import {
  CATEGORIES,
  agingRows,
  budgetFigure,
  contributionRows,
  countsAsActual,
  countsAsPending,
  csvFor,
  reportingAmount,
  round2,
} from '../data/finance'

const REPORTS = [
  'branch',
  'revenue',
  'expenses',
  'budget',
  'contribution',
  'aging',
  'pending',
  'returned',
  'operational',
]

export default function FinanceReports() {
  const { t, fmt, pick } = useLocale()
  const branchLabel = useBranchLabel()
  const {
    can,
    me,
    visibleEntries,
    operational,
    branches,
    months,
    budgetLines,
    revisions,
    settings,
    visibleBranchIds,
  } = useFinance()

  const [report, setReport] = useState('branch')
  const [period, setPeriod] = useState('all')
  const [branchId, setBranchId] = useState('all')
  const [flash, setFlash] = useState(null)

  const scopedBranches = (branches || []).filter((b) => (visibleBranchIds || []).includes(b.id))

  const base = useMemo(
    () =>
      visibleEntries
        .filter((e) => (period === 'all' ? true : e.period === period))
        .filter((e) => (branchId === 'all' ? true : e.branchId === branchId)),
    [visibleEntries, period, branchId],
  )

  const actual = base.filter((e) => countsAsActual(e.status))
  const pending = base.filter((e) => countsAsPending(e.status))

  const branchRows = useMemo(() => {
    const map = new Map()
    for (const e of actual) {
      if (!map.has(e.branchId)) map.set(e.branchId, { branchId: e.branchId, revenue: 0, expense: 0, capex: 0, count: 0 })
      const row = map.get(e.branchId)
      const amount = reportingAmount(e)
      row.count += 1
      if (e.type === 'revenue') row.revenue = round2(row.revenue + amount)
      else if (e.type === 'expense') row.expense = round2(row.expense + amount)
      else if (e.type === 'capex') row.capex = round2(row.capex + amount)
    }
    return [...map.values()].map((r) => {
      const branch = (branches || []).find((b) => b.id === r.branchId)
      return {
        ...r,
        name: branch ? pick(branch, 'name') : r.branchId,
        gov: branch ? pick(branch, 'gov') : '',
        contribution: round2(r.revenue - r.expense),
      }
    })
  }, [actual, branches, pick])

  const categoryRows = useMemo(() => {
    const type = report === 'revenue' ? 'revenue' : 'expense'
    return CATEGORIES.filter((c) => c.type === type)
      .map((c) => {
        const rows = actual.filter((e) => e.category === c.id)
        return {
          key: c.id,
          label: t(c.labelKey),
          count: rows.length,
          amount: round2(rows.reduce((s, e) => s + reportingAmount(e), 0)),
        }
      })
      .filter((r) => r.count > 0)
      .sort((a, b) => b.amount - a.amount)
  }, [actual, report, t])

  const budgetRows = useMemo(
    () =>
      budgetLines
        .filter((l) => (period === 'all' ? true : l.period === period))
        .filter((l) => (branchId === 'all' ? true : l.branchId === branchId))
        .filter((l) => (visibleBranchIds || []).includes(l.branchId))
        .map((l) => {
          const fig = budgetFigure(l, revisions, visibleEntries)
          const branch = (branches || []).find((b) => b.id === l.branchId)
          return {
            key: l.id,
            period: l.period,
            name: branch ? pick(branch, 'name') : l.branchId,
            category: t((CATEGORIES.find((c) => c.id === l.category) || {}).labelKey || ''),
            ...fig,
          }
        })
        .sort((a, b) => String(b.available).localeCompare(String(a.available))),
    [budgetLines, revisions, visibleEntries, branches, period, branchId, visibleBranchIds, pick, t],
  )

  const contribution = useMemo(() => contributionRows(base, branches), [base, branches])
  const aging = useMemo(() => agingRows(base), [base])
  const returned = base.filter((e) => e.status === 'returned' || e.status === 'rejected')
  const operationalRows = useMemo(
    () => operational.filter((e) => (period === 'all' ? true : e.period === period)),
    [operational, period],
  )

  if (!can('financial.view')) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  const reportLabels = {
    branch: t('fc.repBranch'),
    revenue: t('fc.repRevenue'),
    expenses: t('fc.repExpenses'),
    budget: t('fc.repBudget'),
    contribution: t('fc.repContribution'),
    aging: t('fc.repAging'),
    pending: t('fc.repPending'),
    returned: t('fc.repReturned'),
    operational: t('fc.repOperational'),
  }

  const exportRows = () => {
    if (report === 'branch') {
      return {
        columns: [
          { id: 'name', label: 'Location' },
          { id: 'gov', label: 'Governorate' },
          { id: 'revenue', label: 'Revenue (EGP)' },
          { id: 'expense', label: 'Expense (EGP)' },
          { id: 'contribution', label: 'Contribution (EGP)' },
          { id: 'count', label: 'Records' },
        ],
        rows: branchRows,
      }
    }
    if (report === 'revenue' || report === 'expenses') {
      return { columns: [{ id: 'label', label: 'Category' }, { id: 'amount', label: 'Amount (EGP)' }, { id: 'count', label: 'Records' }], rows: categoryRows }
    }
    if (report === 'budget') {
      return {
        columns: [
          { id: 'name', label: 'Location' },
          { id: 'category', label: 'Category' },
          { id: 'totalBudget', label: 'Budget' },
          { id: 'actual', label: 'Actual' },
          { id: 'pending', label: 'Pending' },
          { id: 'available', label: 'Available' },
        ],
        rows: budgetRows,
      }
    }
    if (report === 'contribution') {
      return {
        columns: [
          { id: 'nameEn', label: 'Location' },
          { id: 'revenue', label: 'Revenue' },
          { id: 'directCost', label: 'Direct cost' },
          { id: 'contribution', label: 'Contribution' },
        ],
        rows: contribution,
      }
    }
    return {
      columns: [
        { id: 'ref', label: 'Reference' },
        { id: 'period', label: 'Period' },
        { id: 'status', label: 'Status' },
        { id: 'description', label: 'Description' },
      ],
      rows: report === 'aging' ? aging : report === 'pending' ? pending : returned,
    }
  }

  const onExport = async () => {
    if (!can('financial.export')) {
      setFlash(t('fc.exportNoPerm'))
      return
    }
    const { columns, rows } = exportRows()
    try {
      const csv = csvFor(rows, columns)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const { url } = await storage.upload(blob, `pvm-${report}-${Date.now()}.csv`)
      await download.saveFile(url, `pvm-${report}.csv`)
      setFlash(t('fc.exportOk'))
    } catch (err) {
      setFlash(`${t('fc.exportFailed')} ${err?.say || err?.message || ''}`)
    }
  }

  return (
    <div className="rise">
      <PageIntro title={t('fc.repTitle')} subtitle={t('fc.repSub')}>
        <button type="button" className="btn !h-8 !text-[11.5px]" onClick={onExport}>
          <Download size={13} /> {t('fc.repExportThat')}
        </button>
      </PageIntro>

      {flash ? <Notice tone="info">{flash}</Notice> : null}

      <div className="flex flex-wrap items-center gap-2 mt-3 mb-3">
        <Select
          className="!h-8 !text-[11.5px] !w-auto"
          value={report}
          onChange={(e) => setReport(e.target.value)}
          options={REPORTS.map((r) => ({ value: r, label: reportLabels[r] }))}
        />
        <Select
          className="!h-8 !text-[11.5px] !w-auto"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          options={[{ value: 'all', label: t('fc.allPeriods') }, ...(months || []).slice().reverse().map((m) => ({ value: m, label: fmt.monthLabel(m) }))]}
        />
        <Select
          className="!h-8 !text-[11.5px] !w-auto"
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          options={[{ value: 'all', label: t('scope.tenant') }, ...scopedBranches.map((b) => ({ value: b.id, label: pick(b, 'name') }))]}
        />
      </div>

      <p className="text-[10.5px] text-[var(--muted)] mb-2">
        {t('fc.repMeta', {
          period: period === 'all' ? t('fc.allPeriods') : fmt.monthLabel(period),
          currency: settings.referenceCurrency,
          scope: branchId === 'all' ? t('scope.tenant') : (scopedBranches.find((b) => b.id === branchId)?.code || ''),
        })}{' '}
        · {t('fc.repGenerated', { when: fmt.dateLabel(new Date().toISOString()) })}
      </p>

      <Panel bodyClass="!p-0" title={reportLabels[report]} hint={t('fc.repApprovedOnly')}>
        {report === 'branch' ? (
          branchRows.length === 0 ? (
            <Empty title={t('fc.repNoData')} />
          ) : (
            <Table
              head={[t('fc.colBranch'), t('common.governorate'), t('fc.type.revenue'), t('fc.type.expense'), t('fc.repContribution'), t('fc.count', { n: '' })]}
              rows={branchRows.map((r) => [
                r.name,
                r.gov,
                fmt.moneyNumber(r.revenue),
                fmt.moneyNumber(r.expense),
                <span className={r.contribution < 0 ? 'text-[#b91c1c]' : ''}>{fmt.moneyNumber(r.contribution)}</span>,
                fmt.num(r.count),
              ])}
              numeric={[2, 3, 4, 5]}
            />
          )
        ) : null}

        {report === 'revenue' || report === 'expenses' ? (
          categoryRows.length === 0 ? (
            <Empty title={t('fc.repNoData')} />
          ) : (
            <Table
              head={[t('fc.colCategory'), t('fc.colAmount'), t('fc.count', { n: '' })]}
              rows={categoryRows.map((r) => [r.label, fmt.moneyNumber(r.amount), fmt.num(r.count)])}
              numeric={[1, 2]}
            />
          )
        ) : null}

        {report === 'budget' ? (
          budgetRows.length === 0 ? (
            <Empty title={t('fc.budEmpty')} hint={t('fc.budEmptyHint')} />
          ) : (
            <Table
              head={[t('fc.colBranch'), t('fc.colCategory'), t('fc.budOriginal'), t('fc.budActual'), t('fc.budPending'), t('fc.budAvailable')]}
              rows={budgetRows.map((r) => [
                r.name,
                r.category,
                fmt.moneyNumber(r.totalBudget),
                fmt.moneyNumber(r.actual),
                fmt.moneyNumber(r.pending),
                <span className={r.over ? 'text-[#b91c1c] font-medium' : ''}>{fmt.moneyNumber(r.available)}</span>,
              ])}
              numeric={[2, 3, 4, 5]}
            />
          )
        ) : null}

        {report === 'contribution' ? (
          contribution.length === 0 ? (
            <Empty title={t('fc.repNoData')} />
          ) : (
            <>
              <Table
                head={[t('fc.colBranch'), t('fc.type.revenue'), t('cost.direct'), t('fc.repContribution'), t('common.margin')]}
                rows={contribution.map((r) => [
                  pick(r, 'name'),
                  fmt.moneyNumber(r.revenue),
                  fmt.moneyNumber(r.directCost),
                  <span className={r.contribution < 0 ? 'text-[#b91c1c]' : ''}>{fmt.moneyNumber(r.contribution)}</span>,
                  r.margin == null ? '—' : fmt.pct(r.margin),
                ])}
                numeric={[1, 2, 3, 4]}
              />
              <p className="text-[10.5px] text-[var(--muted)] px-3 py-2.5 border-t border-[var(--line)]">{t('fc.repContributionNote')}</p>
            </>
          )
        ) : null}

        {report === 'aging' ? (
          aging.length === 0 ? (
            <Empty title={t('fc.repNoData')} />
          ) : (
            <Table
              head={[t('fc.colRef'), t('fc.colBranch'), t('fc.colStatus'), t('fc.colAmount'), t('fc.repAgingDays')]}
              rows={aging.map((r) => [r.ref, branchLabel(r.branchId, r.branchName), t(`fc.status.${r.status}`), fmt.moneyNumber(reportingAmount(r)), fmt.num(r.days)])}
              numeric={[3, 4]}
            />
          )
        ) : null}

        {report === 'pending' ? (
          pending.length === 0 ? (
            <Empty title={t('fc.repNoData')} />
          ) : (
            <Table
              head={[t('fc.colRef'), t('fc.colBranch'), t('fc.colStatus'), t('fc.colAmount')]}
              rows={pending.map((r) => [r.ref, branchLabel(r.branchId, r.branchName), t(`fc.status.${r.status}`), fmt.moneyNumber(reportingAmount(r))])}
              numeric={[3]}
            />
          )
        ) : null}

        {report === 'returned' ? (
          returned.length === 0 ? (
            <Empty title={t('fc.repNoData')} />
          ) : (
            <Table
              head={[t('fc.colRef'), t('fc.colBranch'), t('fc.colStatus'), t('fc.decisionNote')]}
              rows={returned.map((r) => [r.ref, branchLabel(r.branchId, r.branchName), t(`fc.status.${r.status}`), r.decisionNote || '—'])}
            />
          )
        ) : null}

        {report === 'operational' ? (
          operationalRows.length === 0 ? (
            <Empty title={t('fc.repNoData')} />
          ) : (
            <Table
              head={[t('fc.colRef'), t('fc.colBranch'), t('fc.opColCategory'), t('fc.opColValue'), t('fc.colStatus')]}
              rows={operationalRows.map((r) => [
                r.ref,
                r.branchName || r.branchId,
                t(`fc.ocat.${r.category}`),
                `${fmt.num1(r.value)} · ${t(r.unit || 'op.unit.count')}`,
                t(`fc.status.${r.status}`),
              ])}
            />
          )
        ) : null}
      </Panel>

      <p className="text-[10.5px] text-[var(--muted)] mt-2 flex items-center gap-1.5">
        <FileText size={11} />
        {t('fc.budTableNote')}
        {me ? <Badge tone="neutral">{pick(me, 'name')}</Badge> : null}
      </p>
    </div>
  )
}

function Table({ head, rows, numeric = [] }) {
  return (
    <div className="tbl-scroll">
      <table className="tbl">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={numeric.includes(i) ? 'text-end' : ''}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => (
                <td key={ci} className={`${numeric.includes(ci) ? 'text-end num' : ''} text-[11.5px]`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
