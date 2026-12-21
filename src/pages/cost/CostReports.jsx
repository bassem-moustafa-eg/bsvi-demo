import React, { useMemo, useRef, useState } from 'react'
import { Printer } from 'lucide-react'
import { Empty, PageIntro, Panel, Segmented } from '../../components/Ui'
import { NoAccess, Select } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { FileDown } from 'lucide-react'
import { exportReport } from '../../data/reportDoc'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { categoryById, expenseLayer, expenseTotals, round2 } from '../../data/costModel'
import { exportCsv, Money, PeriodPicker, useCostCopy } from '../../components/cost/Parts'

const STAGE_KEY = {
  grossRevenue: 'grossRevenue', netRevenue: 'netRevenue', cogs: 'cogs', grossProfit: 'gross', variableExpenses: 'variable',
  contributionProfit: 'contribution', fixedDirect: 'fixed', controllableProfit: 'controllable', allocatedCentral: 'central',
  operatingProfit: 'operating', financeCosts: 'finance', profitBeforeTax: 'pbt', taxProvision: 'tax', netProfit: 'net',
}

const STAGES = ['grossRevenue', 'netRevenue', 'cogs', 'grossProfit', 'variableExpenses', 'contributionProfit', 'fixedDirect', 'controllableProfit', 'allocatedCentral', 'operatingProfit', 'financeCosts', 'profitBeforeTax', 'taxProvision', 'netProfit']

export default function CostReports() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches } = useData()
  const { can } = useGovernance()
  const { entries, companyFor, pnlFor, periodsAvailable, runs } = useCost()

  const [period, setPeriod] = useState(periodsAvailable[periodsAvailable.length - 1] || '')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [kind, setKind] = useState('company')
  const [branchId, setBranchId] = useState('')
  const printRef = useRef(null)

  const mayView = can('financial.view')

  const company = useMemo(() => (period ? companyFor(period) : null), [period, companyFor])
  const branch = useMemo(() => (branchId && period ? pnlFor(branchId, period) : null), [branchId, period, pnlFor])
  const periodRuns = useMemo(() => (runs || []).filter((r) => r.period === period), [runs, period])
  const periodEntries = useMemo(() => (entries || []).filter((e) => e.period === period), [entries, period])

  const doPrint = () => {
    const root = document.documentElement
    const previous = {
      head: root.style.getPropertyValue('--print-head'),
      period: root.style.getPropertyValue('--print-period'),
      source: root.style.getPropertyValue('--print-source'),
    }
    root.style.setProperty('--print-head', c('cost.rep.title'))
    root.style.setProperty('--print-period', period ? fmt.monthLabel(period) : '')
    root.style.setProperty('--print-source', c('cost.rep.source'))
    window.print()
    root.style.setProperty('--print-head', previous.head)
    root.style.setProperty('--print-period', previous.period)
    root.style.setProperty('--print-source', previous.source)
  }

  if (!mayView) return <NoAccess title={c('cost.rep.title')} hint={c('cost.common.readOnly')} />

  const branchRow = (b) => (
    <tr key={b.branchId}>
      <td className="whitespace-nowrap text-[var(--ink)]">{b.code ? <span className="text-[10.5px] text-[var(--muted)] me-2">{b.code}</span> : null}{pick(b, 'branchName')}</td>
      {STAGES.map((s) => (
        <td key={s} className="text-end num">
          <Money value={b[s]} />
        </td>
      ))}
    </tr>
  )

  return (
    <div className="rise">
      <PageIntro title={c('cost.rep.title')} subtitle={c('cost.rep.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'company', label: c('cost.rep.company') },
              { value: 'branch', label: c('cost.rep.branch') },
              { value: 'allocation', label: c('cost.rep.allocation') },
              { value: 'expenses', label: c('cost.rep.expenses') },
            ]}
          />
          {kind === 'branch' ? (
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="!py-1.5 !text-[12px]">
              <option value="">{c('cost.common.none')}</option>
              {(branches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {pick(b, 'name')}
                </option>
              ))}
            </Select>
          ) : null}
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!company || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport('company', {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    view: company,
                    branches: (company.branches || []).map((b) => ({ ...b })),
                    state: company.allocationComplete ? 'complete' : 'incomplete',
                  }, lang)
              } finally {
                setPdfBusy(false)
              }
            }}
          >
            <FileDown size={14} /> {lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
          </button>

          <button className="btn" onClick={doPrint}>
            <Printer size={13} /> {c('cost.rep.print')}
          </button>
        </div>
      </PageIntro>

      <div ref={printRef} className="print-head">
        <div className="print-head__title">{c('cost.rep.title')}</div>
        <div className="print-head__meta">
          {period ? fmt.monthLabel(period) : ''} · {c('cost.rep.source')}
        </div>
      </div>

      {kind === 'company' ? (
        <Panel title={c('cost.rep.company')} hint={period ? fmt.monthLabel(period) : ''} bodyClass="!p-0">
          {!company || !company.branches.length ? (
            <Empty title={c('cost.common.noData')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{c('cost.common.branch')}</th>
                    {STAGES.map((s) => (
                      <th key={s} className="text-end">{c(`cost.pnl.stage.${STAGE_KEY[s] || s}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {company.branches.map(branchRow)}
                  <tr className="bg-[var(--bg)]">
                    <td className="font-semibold text-[var(--ink)]">{c('cost.common.total')}</td>
                    {STAGES.map((s) => (
                      <td key={s} className="text-end num font-semibold">
                        <Money value={company[s]} />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {kind === 'branch' ? (
        <Panel title={branch ? `${(branches || []).filter((b) => b.id === branchId).map((b) => pick(b, 'name'))[0] || ''}` : c('cost.rep.branch')} hint={period ? fmt.monthLabel(period) : ''} bodyClass="!p-0">
          {!branch ? (
            <Empty title={c('cost.pnl.pickBranch')} />
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.common.category')}</th>
                  <th className="text-end">{c('cost.common.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map((s) => (
                  <tr key={s}>
                    <td className="text-[var(--ink-soft)]">{c(`cost.pnl.stage.${STAGE_KEY[s] || s}`)}</td>
                    <td className="text-end num">
                      <Money value={branch[s]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      ) : null}

      {kind === 'allocation' ? (
        <Panel title={c('cost.rep.allocation')} hint={period ? fmt.monthLabel(period) : ''} bodyClass="!p-0">
          {!periodRuns.length ? (
            <Empty title={c('cost.common.noData')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{c('cost.alloc.ruleName')}</th>
                    <th>{c('cost.alloc.driver')}</th>
                    <th className="text-end">{c('cost.alloc.pool')}</th>
                    <th className="text-end">{c('cost.alloc.allocated')}</th>
                    <th className="text-end">{c('cost.alloc.unallocated')}</th>
                    <th>{c('cost.alloc.version')}</th>
                  </tr>
                </thead>
                <tbody>
                  {periodRuns.map((r) => (
                    <tr key={r.id}>
                      <td className="text-[var(--ink)]">{r.ruleNameEn || r.ruleId}</td>
                      <td className="text-[var(--muted)]">{c(`cost.alloc.driver.${r.driver}`)}</td>
                      <td className="text-end num"><Money value={r.poolAmount} /></td>
                      <td className="text-end num"><Money value={r.allocated} /></td>
                      <td className="text-end num"><Money value={r.unallocated} /></td>
                      <td className="num text-[var(--muted)]">{r.ruleVersion || 1}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {kind === 'expenses' ? (
        <Panel
          title={c('cost.rep.expenses')}
          hint={period ? fmt.monthLabel(period) : ''}
          bodyClass="!p-0"
          action={
            <button
              className="btn"
              disabled={!periodEntries.length}
              onClick={() =>
                exportCsv(
                  `expense-report-${period}.csv`,
                  ['ref', 'date', 'category', 'layer', 'gross', 'status'],
                  periodEntries.map((e) => [e.ref, e.date, e.categoryId, expenseLayer(e), e.grossAmount, e.status]),
                )
              }
            >
              {c('cost.common.export')}
            </button>
          }
        >
          {!periodEntries.length ? (
            <Empty title={c('cost.exp.empty')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{c('cost.exp.ref')}</th>
                    <th>{c('cost.exp.date')}</th>
                    <th>{c('cost.common.category')}</th>
                    <th>{c('cost.exp.layer')}</th>
                    <th className="text-end">{c('cost.exp.gross')}</th>
                    <th>{c('cost.common.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {periodEntries.map((e) => {
                    const cat = categoryById(e.categoryId)
                    return (
                      <tr key={e.id}>
                        <td className="num text-[var(--ink)]">{e.ref || '—'}</td>
                        <td className="num text-[var(--muted)]">{e.date || '—'}</td>
                        <td className="text-[var(--muted)]">{cat ? pick(cat, 'name') : e.categoryId}</td>
                        <td className="text-[var(--muted)]">{c(`cost.exp.layer.${expenseLayer(e)}`)}</td>
                        <td className="text-end num"><Money value={e.grossAmount} /></td>
                        <td className="text-[var(--muted)]">{e.status}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.rep.note')}</p>
    </div>
  )
}
