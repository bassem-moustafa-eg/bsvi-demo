import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Info } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { NoAccess, Notice, Select } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { FileDown } from 'lucide-react'
import { exportReport } from '../../data/reportDoc'
import { useData } from '../../data/DataProvider'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { periodOf } from '../../data/costModel'
import { Missing, Money, PeriodPicker, useCostCopy } from '../../components/cost/Parts'

/** The statement, stage by stage: every row names the source of its figure. */
const STAGES = [
  { id: 'grossRevenue', kind: 'in', label: 'grossRevenue', source: 'cost.pnl.source.branch_metrics.revenue' },
  { id: 'returns', kind: 'out', label: 'returns', source: 'cost.pnl.source.computed', optional: true },
  { id: 'netRevenue', kind: 'sub', label: 'netRevenue', source: 'cost.pnl.source.computed' },
  { id: 'cogs', kind: 'out', label: 'cogs', source: 'cost.pnl.source.branch_metrics.directCost' },
  { id: 'grossProfit', kind: 'total', label: 'gross', source: 'cost.pnl.source.computed' },
  { id: 'variableExpenses', kind: 'out', label: 'variable', source: 'cost.pnl.source.ledger' },
  { id: 'contributionProfit', kind: 'total', label: 'contribution', source: 'cost.pnl.source.computed' },
  { id: 'fixedDirect', kind: 'out', label: 'fixed', source: 'cost.pnl.source.ledger' },
  { id: 'controllableProfit', kind: 'total', label: 'controllable', source: 'cost.pnl.source.computed' },
  { id: 'allocatedCentral', kind: 'out', label: 'central', source: 'cost.pnl.source.allocation_runs' },
  { id: 'operatingProfit', kind: 'total', label: 'operating', source: 'cost.pnl.source.computed' },
  { id: 'financeCosts', kind: 'out', label: 'finance', source: 'cost.pnl.source.ledger', optional: true },
  { id: 'profitBeforeTax', kind: 'total', label: 'pbt', source: 'cost.pnl.source.computed' },
  { id: 'taxProvision', kind: 'out', label: 'tax', source: 'cost.pnl.source.tax_positions', optional: true },
  { id: 'netProfit', kind: 'grand', label: 'net', source: 'cost.pnl.source.computed' },
]

export default function BranchProfit() {
  const { pick, fmt, lang } = useLocale()
  const c = useCostCopy()
  const { branches, month } = useData()
  const { can, visibleBranchIds } = useGovernance()
  const { pnlFor, companyFor, periodsAvailable, entriesFor } = useCost()
  const navigate = useNavigate()

  const scopeBranches = useMemo(
    () => (branches || []).filter((b) => !visibleBranchIds || visibleBranchIds.includes(b.id)),
    [branches, visibleBranchIds],
  )
  const [branchId, setBranchId] = useState('')
  const [period, setPeriod] = useState(month)
  const [pdfBusy, setPdfBusy] = useState(false)

  const activeBranch = branchId || (scopeBranches[0] && scopeBranches[0].id) || ''
  const pnl = useMemo(() => (activeBranch && period ? pnlFor(activeBranch, period) : null), [activeBranch, period, pnlFor])
  const company = useMemo(() => (period ? companyFor(period) : null), [period, companyFor])
  const entries = useMemo(() => (activeBranch && period ? entriesFor({ period, branchId: activeBranch }) : []), [activeBranch, period, entriesFor])

  if (!can('financial.view')) return <NoAccess title={c('cost.pnl.title')} hint={c('cost.common.readOnly')} />

  const branch = scopeBranches.find((b) => b.id === activeBranch)
  const share = company && company.shares ? company.shares.find((s) => s.branchId === activeBranch) : null
  const companyNet = company ? company.netProfit : null

  const missingLabels = (pnl ? pnl.missing : []).map((f) => c(`cost.exp.field.${f}`) !== `cost.exp.field.${f}` ? c(`cost.exp.field.${f}`) : f)

  return (
    <div className="rise">
      <PageIntro title={c('cost.pnl.title')} subtitle={c('cost.pnl.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={activeBranch} onChange={(e) => setBranchId(e.target.value)} className="!py-1.5 !text-[12px]">
            {scopeBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code ? `${b.code} · ` : ''}
                {pick(b, 'name')}
              </option>
            ))}
          </Select>
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!pnl || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport(
                  'branch',
                  {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    branchNameEn: branch ? branch.nameEn : '',
                    branchNameAr: branch ? branch.nameAr : '',
                    pnl,
                    state: pnl && pnl.grossRevenue == null ? 'none' : pnl && pnl.missing && pnl.missing.length ? 'incomplete' : 'complete',
                  },
                  lang,
                )
              } finally {
                setPdfBusy(false)
              }
            }}
          >
            <FileDown size={14} /> {lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
          </button>
        </div>
      </PageIntro>

      {!activeBranch ? <Empty title={c('cost.pnl.pickBranch')} /> : null}

      {pnl && pnl.grossRevenue == null ? (
        <Notice tone="warn" className="mb-3">
          {c('cost.pnl.noRevenue')}
        </Notice>
      ) : null}

      {pnl && pnl.missing.length ? (
        <Notice tone="warn" className="mb-3">
          <div className="flex items-start gap-2">
            <Info size={13} className="mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">{c('cost.pnl.missingTitle')}</div>
              <div className="text-[11.5px] leading-snug">{c('cost.pnl.missingBody', { fields: missingLabels.join('، ') })}</div>
            </div>
          </div>
        </Notice>
      ) : null}

      {pnl && !pnl.allocationComplete ? (
        <Notice tone="warn" className="mb-3">
          {c('cost.pnl.centralIncomplete')}
        </Notice>
      ) : null}

      <Grid cols={4}>
        <Kpi label={c('cost.pnl.netRevenue')} value={pnl && pnl.netRevenue != null ? fmt.moneyCompact(pnl.netRevenue) : '—'} />
        <Kpi
          label={c('cost.pnl.margin')}
          value={pnl && pnl.grossMarginPct != null ? fmt.pct(pnl.grossMarginPct) : c('cost.pnl.notAvailable')}
          hint={pnl && pnl.grossMarginPct == null ? c('cost.pnl.notAvailableWhy') : undefined}
        />
        <Kpi
          label={c('cost.pnl.stage.contribution')}
          value={pnl && pnl.contributionProfit != null ? fmt.moneyCompact(pnl.contributionProfit) : '—'}
          hint={pnl && pnl.contributionMarginPct != null ? fmt.pct(pnl.contributionMarginPct) : undefined}
        />
        <Kpi
          label={c('cost.pnl.stage.net')}
          value={pnl && pnl.netProfit != null ? fmt.moneyCompact(pnl.netProfit) : '—'}
          tone={pnl && pnl.netProfit != null && pnl.netProfit < 0 ? 'neg' : 'pos'}
        />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel
          className="lg:col-span-2"
          title={`${branch ? pick(branch, 'name') : ''} · ${period ? fmt.monthLabel(period) : ''}`}
          hint={c('cost.pnl.rows', { n: fmt.num(entries.length) })}
          bodyClass="!p-0"
        >
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{c('cost.common.category')}</th>
                  <th>{c('cost.common.source')}</th>
                  <th className="text-end">{c('cost.common.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map((s) => {
                  const value = pnl ? pnl[s.id] : null
                  const isMissing = pnl ? pnl.missing.includes(s.id) : false
                  const strong = ['total', 'grand'].includes(s.kind)
                  return (
                    <tr key={s.id} className={s.kind === 'grand' ? 'bg-[var(--bg)]' : undefined}>
                      <td className={`${strong ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-soft)]'} ${s.kind === 'sub' ? 'ps-4' : ''}`}>
                        {c(`cost.pnl.stage.${s.label}`)}
                      </td>
                      <td className="text-[10.5px] text-[var(--muted)]">
                        {isMissing ? <Missing label={c('cost.common.missing')} /> : c(s.source)}
                      </td>
                      <td className={`text-end ${strong ? 'font-semibold' : ''}`}>
                        {isMissing || value == null ? <span className="text-[var(--muted)]">—</span> : <Money value={value} />}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel title={c('cost.common.company')} hint={period ? fmt.monthLabel(period) : ''}>
            <div className="space-y-2 text-[12px]">
              <Row label={c('cost.pnl.share')}>
                {share && share.profitSharePct != null ? (
                  fmt.pct(share.profitSharePct)
                ) : (
                  <span className="text-[var(--muted)]">{companyNet != null && companyNet <= 0 ? c('cost.pnl.companyLoss') : c('cost.pnl.notAvailable')}</span>
                )}
              </Row>
              <Row label={c('cost.pnl.revenueShare')}>
                {share && share.revenueSharePct != null ? fmt.pct(share.revenueSharePct) : <span className="text-[var(--muted)]">{c('cost.pnl.notAvailable')}</span>}
              </Row>
              <Row label={c('cost.pnl.rank')}>
                {share && share.rank ? `${share.rank} ${c('cost.common.of')} ${fmt.num(company ? company.branchCount : 0)}` : '—'}
              </Row>
              <Row label={c('cost.pnl.stage.net')}>
                {company && company.netProfit != null ? <Money value={company.netProfit} /> : '—'}
              </Row>
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-3 leading-snug">{c('cost.pnl.attribution')}</p>
          </Panel>

          <Panel title={c('cost.exp.totalsByLayer')}>
            <div className="space-y-2">
              {[
                ['variable', pnl ? pnl.variableExpenses : null],
                ['fixed', pnl ? pnl.fixedDirect : null],
                ['central', pnl ? pnl.allocatedCentral : null],
                ['finance', pnl ? pnl.financeCosts : null],
              ].map(([layer, value]) => (
                <div key={layer} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[var(--ink-soft)]">{c(`cost.exp.layer.${layer}`)}</span>
                  <Money value={value} />
                </div>
              ))}
            </div>
            <button className="btn mt-3 w-full" onClick={() => navigate(`/cost/expenses?branch=${activeBranch}&period=${period || ''}`)}>
              {c('cost.pnl.drill')}
            </button>
          </Panel>
        </div>
      </div>

      {pnl && !entries.length ? <p className="text-[10.5px] text-[var(--muted)] mt-2">{c('cost.pnl.noEntries')}</p> : null}
    </div>
  )
}

function Row({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[var(--ink-soft)]">{label}</span>
      <span className="num text-[var(--ink)]">{children}</span>
    </div>
  )
}
