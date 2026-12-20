import { auditLabel } from '../lib/auditLabel'
import React, { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, CalendarDays, MapPin, Plus, UserRound } from 'lucide-react'
import { Badge, Bar, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { Notice, NoAccess } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { workCopy } from '../i18n/workCopy'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useFinance } from '../data/FinanceProvider'
import { useWork } from '../data/WorkProvider'
import { branchTrend, healthScore, healthTone } from '../data/analytics'
import {
  agingRows,
  budgetFigure,
  categoryById,
  countsAsActual,
  countsAsPending,
  qualityIssues,
  round2,
} from '../data/finance'

const makeT = (lang) => (key, vars) => {
  const raw = workCopy[lang]?.[key] ?? workCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const TABS = ['overview', 'financial', 'budget', 'operations', 'approvals', 'quality', 'tasks', 'audit']

export default function BranchWorkspace() {
  const { branchId } = useParams()
  const { t: ft, lang, fmt, pick } = useLocale()
  const w = makeT(lang)
  const { branches, metrics, month, months } = useData()
  const { visibleBranchIds, can } = useGovernance()
  const finance = useFinance()
  const work = useWork()
  const [tab, setTab] = useState('overview')

  const branch = branches.find((b) => b.id === branchId)
  const allowed = (visibleBranchIds || []).includes(branchId)

  const trend = useMemo(
    () => (branchId ? branchTrend(metrics.filter((m) => m.branchId === branchId), branchId) : []),
    [metrics, branchId],
  )
  const current = trend.length ? trend[trend.length - 1] : null
  const period = month || (trend.length ? trend[trend.length - 1].month : null)

  const entries = useMemo(
    () => (finance.visibleEntries || []).filter((e) => e.branchId === branchId),
    [finance.visibleEntries, branchId],
  )
  const approved = entries.filter((e) => countsAsActual(e.status))
  const pending = entries.filter((e) => countsAsPending(e.status))
  const approvedTotal = round2(approved.reduce((s, e) => s + Number(e.reportingAmount || e.grossAmount || 0), 0))

  const budgetLines = useMemo(
    () => (finance.budgetLines || []).filter((l) => l.branchId === branchId),
    [finance.budgetLines, branchId],
  )

  const operational = useMemo(
    () => (finance.operational || []).filter((o) => o.branchId === branchId),
    [finance.operational, branchId],
  )

  const issues = useMemo(
    () =>
      qualityIssues(entries, {
        branches,
        settings: finance.settings,
        entries: finance.visibleEntries,
      }).filter((i) => i.branchId === branchId),
    [entries, branches, finance.settings, finance.visibleEntries, branchId],
  )

  const tasks = useMemo(() => (work.tasks || []).filter((t) => t.branchId === branchId), [work.tasks, branchId])

  const history = useMemo(() => {
    const rows = []
    entries.forEach((e) => {
      ;(e.history || []).forEach((h) => {
        rows.push({
          at: h.at,
          ref: e.ref,
          action: h.action,
          to: h.to,
          by: pick(h, 'byName') || h.by || '',
          note: h.note || '',
          id: `${e.id}-${h.at}-${h.action}`,
        })
      })
    })
    return rows.sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 80)
  }, [entries, pick])

  if (!branch) {
    return (
      <div className="rise">
        <PageIntro title={w('wk.bw.title')} subtitle={w('wk.bw.sub')}>
          <Link to="/admin/branches" className="btn !h-8 !text-[11.5px]">
            <ArrowLeft size={13} /> {w('wk.bw.back')}
          </Link>
        </PageIntro>
        <Panel title={w('wk.bw.title')}>
          <Empty title={w('wk.bw.notFound')} />
        </Panel>
      </div>
    )
  }

  if (!allowed) {
    return (
      <div className="rise">
        <PageIntro title={w('wk.bw.title')} subtitle={w('wk.bw.sub')} />
        <NoAccess title={w('wk.bw.noAccess')} hint={w('wk.bw.noAccessHint')} />
      </div>
    )
  }

  const totals = current
    ? {
        revenue: current.revenue,
        cost: current.cost,
        profit: current.profit,
        margin: current.margin,
        clients: current.clients,
        portfolio: current.portfolio,
        par: current.par30,
        collection: current.collectionRate,
      }
    : null
  const health = current ? healthScore(current) : 0

  return (
    <div className="rise">
      <PageIntro title={`${pick(branch, 'name')} · ${w('wk.bw.title')}`} subtitle={w('wk.bw.sub')}>
        <Link to="/admin/branches" className="btn !h-8 !text-[11.5px]">
          <ArrowLeft size={13} /> {w('wk.bw.back')}
        </Link>
        {can('financial.enter') ? (
          <Link to={`/finance/new?branch=${branchId}`} className="btn btn-primary !h-8 !text-[11.5px]">
            <Plus size={13} /> {w('wk.bw.addEntry')}
          </Link>
        ) : null}
      </PageIntro>

      {branch.demo ? <Notice>{w('wk.bw.demoNote')}</Notice> : null}

      <div className="card p-4 mt-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px]">
          <span className="flex items-center gap-1.5 text-[var(--ink)] font-medium">
            <Building2 size={13} className="text-[var(--muted)]" />
            <span className="num">{branch.code || '—'}</span>
          </span>
          <span className="flex items-center gap-1.5 text-[var(--muted)]">
            <MapPin size={13} />
            {pick(branch, 'gov')} · {pick(branch, 'area')}
          </span>
          <span className="flex items-center gap-1.5 text-[var(--muted)]">
            <UserRound size={13} />
            {pick(branch, 'manager') || '—'}
          </span>
          <span className="flex items-center gap-1.5 text-[var(--muted)]">
            <CalendarDays size={13} />
            {branch.since || branch.effectiveFrom || '—'}
          </span>
          <Badge tone={branch.status === 'active' || !branch.status ? 'pos' : 'neutral'}>
            {branch.status ? branch.status : 'active'}
          </Badge>
          {branch.currency ? <span className="text-[var(--muted)] num">{branch.currency}</span> : null}
          {branch.timezone ? <span className="text-[var(--muted)] num">{branch.timezone}</span> : null}
          {branch.staff ? (
            <span className="text-[var(--muted)]">
              {w('wk.bw.staff')}: <span className="num">{fmt.num(branch.staff)}</span>
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-4">
        <Segmented
          value={tab}
          onChange={setTab}
          options={TABS.map((id) => ({ value: id, label: w(`wk.bw.${id === 'audit' ? 'audit' : id}`) }))}
        />
      </div>

      {tab === 'overview' ? (
        <div className="mt-4 space-y-3">
          {!totals ? (
            <Panel title={w('wk.bw.overview')}>
              <Empty title={w('wk.bw.noMetrics')} />
            </Panel>
          ) : (
            <>
              <Grid cols={4}>
                <Kpi label={w('wk.bw.revenue')} value={fmt.moneyCompact(totals.revenue)} tone="teal" hint={fmt.monthLabel(period)} />
                <Kpi label={w('wk.bw.cost')} value={fmt.moneyCompact(totals.cost)} tone="warn" />
                <Kpi label={w('wk.bw.profit')} value={fmt.moneyCompact(totals.profit)} tone={totals.profit >= 0 ? 'pos' : 'neg'} />
                <Kpi label={w('wk.bw.health')} value={fmt.num(health)} tone={healthTone(health)} />
              </Grid>
              <Grid cols={4}>
                <Kpi label={w('wk.bw.margin')} value={fmt.pct(totals.margin)} tone={totals.margin >= 0 ? 'pos' : 'neg'} />
                <Kpi label={w('wk.bw.clients')} value={fmt.num(totals.clients)} tone="neutral" />
                <Kpi label={w('wk.bw.par')} value={fmt.pct(totals.par)} tone={totals.par > 5 ? 'neg' : 'pos'} />
                <Kpi label={w('wk.bw.collection')} value={fmt.pct(totals.collection)} tone={totals.collection < 90 ? 'warn' : 'pos'} />
              </Grid>
            </>
          )}

          <Panel title={w('wk.bw.trend')} hint={w('wk.bw.scopeNote')} bodyClass="!p-0">
            {trend.length === 0 ? (
              <Empty title={w('wk.bw.noMetrics')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px]">
                  <thead>
                    <tr className="bg-[var(--surface-2)] text-[var(--muted)]">
                      {['wk.col.period', 'wk.bw.revenue', 'wk.bw.cost', 'wk.bw.profit', 'wk.bw.margin', 'wk.bw.collection'].map(
                        (k) => (
                          <th key={k} scope="col" className="px-3 py-2 font-semibold text-end first:text-start whitespace-nowrap">
                            {w(k)}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {[...trend].reverse().map((row) => (
                      <tr key={row.month} className="border-t border-[var(--line)]">
                        <td className="px-3 py-1.5 whitespace-nowrap">{fmt.monthLabel(row.month)}</td>
                        <td className="px-3 py-1.5 text-end num">{fmt.moneyNumber(row.revenue)}</td>
                        <td className="px-3 py-1.5 text-end num">{fmt.moneyNumber(row.cost)}</td>
                        <td className={`px-3 py-1.5 text-end num ${row.profit < 0 ? 'text-[#b91c1c]' : ''}`}>
                          {fmt.moneyNumber(row.profit)}
                        </td>
                        <td className="px-3 py-1.5 text-end num">{fmt.pct(row.margin)}</td>
                        <td className="px-3 py-1.5 text-end num">{fmt.pct(row.collectionRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === 'financial' ? (
        <div className="mt-4 space-y-3">
          <Grid cols={4}>
            <Kpi label={w('wk.bw.entries')} value={fmt.num(entries.length)} tone="info" />
            <Kpi label={w('wk.bw.approved')} value={fmt.moneyCompact(approvedTotal)} tone="pos" />
            <Kpi label={w('wk.bw.pending')} value={fmt.num(pending.length)} tone="warn" />
            <Kpi label={w('wk.bw.returned')} value={fmt.num(entries.filter((e) => e.status === 'returned').length)} tone="neg" />
          </Grid>
          <Panel title={w('wk.bw.recent')} hint={w('wk.bw.scopeNote')} bodyClass="!p-0">
            {entries.length === 0 ? (
              <Empty title={w('wk.bw.noEntries')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px]">
                  <thead>
                    <tr className="bg-[var(--surface-2)] text-[var(--muted)]">
                      {['wk.col.reference', 'wk.col.period', 'wk.col.category', 'wk.col.approved', 'wk.col.status'].map((k) => (
                        <th key={k} scope="col" className="px-3 py-2 font-semibold text-start whitespace-nowrap">
                          {w(k)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {entries
                      .slice()
                      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
                      .slice(0, 40)
                      .map((e) => {
                        const cat = categoryById(e.category)
                        return (
                          <tr key={e.id} className="border-t border-[var(--line)]">
                            <td className="px-3 py-1.5 whitespace-nowrap num">{e.ref}</td>
                            <td className="px-3 py-1.5 whitespace-nowrap">{e.period ? fmt.monthLabel(e.period) : '—'}</td>
                            <td className="px-3 py-1.5">{cat ? (lang === 'ar' ? cat.labelAr || cat.labelEn : cat.labelEn) : e.category}</td>
                            <td className="px-3 py-1.5 num whitespace-nowrap">
                              {fmt.moneyNumber(Number(e.reportingAmount || e.grossAmount || 0))}
                            </td>
                            <td className="px-3 py-1.5">
                              <Badge tone={countsAsActual(e.status) ? 'pos' : countsAsPending(e.status) ? 'warn' : 'neutral'}>
                                {ft(`fc.status.${e.status}`)}
                              </Badge>
                            </td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          <Link to="/finance/records" className="text-[11.5px] font-medium text-[var(--navy)] hover:text-[#0d7d72]">
            {w('wk.bw.openRegister')}
          </Link>
        </div>
      ) : null}

      {tab === 'budget' ? (
        <div className="mt-4">
          <Panel title={w('wk.bw.budget')} hint={w('wk.rep.budgetHint')} bodyClass="!p-0">
            {budgetLines.length === 0 ? (
              <Empty title={w('wk.rep.noRows')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px]">
                  <thead>
                    <tr className="bg-[var(--surface-2)] text-[var(--muted)]">
                      {['wk.col.period', 'wk.col.category', 'wk.col.budget', 'wk.col.actual', 'wk.col.remaining', 'wk.col.utilization'].map(
                        (k) => (
                          <th key={k} scope="col" className="px-3 py-2 font-semibold text-start whitespace-nowrap">
                            {w(k)}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {budgetLines.map((line) => {
                      const fig = budgetFigure(line, finance.revisions, finance.visibleEntries)
                      const cat = categoryById(line.category)
                      return (
                        <tr key={line.id} className="border-t border-[var(--line)]">
                          <td className="px-3 py-1.5 whitespace-nowrap">{fmt.monthLabel(line.period)}</td>
                          <td className="px-3 py-1.5">{cat ? (lang === 'ar' ? cat.labelAr || cat.labelEn : cat.labelEn) : line.category}</td>
                          <td className="px-3 py-1.5 num">{fmt.moneyNumber(fig.totalBudget)}</td>
                          <td className="px-3 py-1.5 num">{fmt.moneyNumber(fig.actual)}</td>
                          <td className={`px-3 py-1.5 num ${fig.available < 0 ? 'text-[#b91c1c]' : ''}`}>
                            {fmt.moneyNumber(fig.available)}
                          </td>
                          <td className="px-3 py-1.5">
                            <div className="flex items-center gap-2 min-w-[110px]">
                              <Bar value={fig.utilization} tone={fig.over ? 'neg' : 'teal'} className="flex-1" />
                              <span className="num text-[10.5px] text-[var(--muted)]">{fmt.pct(fig.utilization, 0)}</span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === 'operations' ? (
        <div className="mt-4">
          <Panel title={w('wk.bw.operations')} bodyClass="!p-0">
            {operational.length === 0 ? (
              <Empty title={w('wk.rep.noRows')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px]">
                  <thead>
                    <tr className="bg-[var(--surface-2)] text-[var(--muted)]">
                      {['wk.col.reference', 'wk.col.period', 'wk.col.category', 'wk.col.value', 'wk.col.status'].map((k) => (
                        <th key={k} scope="col" className="px-3 py-2 font-semibold text-start whitespace-nowrap">
                          {w(k)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {operational.map((o) => (
                      <tr key={o.id} className="border-t border-[var(--line)]">
                        <td className="px-3 py-1.5 num whitespace-nowrap">{o.ref}</td>
                        <td className="px-3 py-1.5 whitespace-nowrap">{o.period || '—'}</td>
                        <td className="px-3 py-1.5">{o.category || '—'}</td>
                        <td className="px-3 py-1.5 num">
                          {fmt.num(Number(o.value || 0))} {o.unit || ''}
                        </td>
                        <td className="px-3 py-1.5">{o.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === 'approvals' ? (
        <div className="mt-4">
          <Panel title={w('wk.bw.approvals')} hint={w('wk.rep.approvalHint')} bodyClass="!p-0">
            {agingRows(entries).length === 0 ? (
              <Empty title={w('wk.rep.noRows')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px]">
                  <thead>
                    <tr className="bg-[var(--surface-2)] text-[var(--muted)]">
                      {['wk.col.reference', 'wk.col.status', 'wk.col.age', 'wk.col.owner'].map((k) => (
                        <th key={k} scope="col" className="px-3 py-2 font-semibold text-start whitespace-nowrap">
                          {w(k)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {agingRows(entries).map((e) => (
                      <tr key={e.id} className="border-t border-[var(--line)]">
                        <td className="px-3 py-1.5 num whitespace-nowrap">{e.ref}</td>
                        <td className="px-3 py-1.5">{ft(`fc.status.${e.status}`)}</td>
                        <td className="px-3 py-1.5 num">{fmt.num(e.days)}</td>
                        <td className="px-3 py-1.5">{e.createdByNameEn || e.createdBy || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === 'quality' ? (
        <div className="mt-4">
          <Panel title={w('wk.bw.quality')} hint={w('wk.rep.qualityHint')} bodyClass="!p-0">
            {issues.length === 0 ? (
              <Empty title={w('wk.rep.noRows')} />
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {issues.map((i) => (
                  <div key={i.id} className="px-3.5 py-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-medium text-[var(--ink)]">
                        {i.ref} · {i.issue}
                      </p>
                      <p className="text-[10.5px] text-[var(--muted)]">
                        {i.status} · {i.ownerEn || i.ownerId || '—'}
                      </p>
                    </div>
                    <Badge tone={i.severity === 'high' ? 'neg' : i.severity === 'medium' ? 'warn' : 'neutral'}>
                      {i.severity}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === 'tasks' ? (
        <div className="mt-4">
          <Panel title={w('wk.bw.tasks')} hint={w('wk.tasks.notice')} bodyClass="!p-0">
            {tasks.length === 0 ? (
              <Empty title={w('wk.tasks.empty')} hint={w('wk.tasks.emptyHint')} />
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {tasks.map((task) => (
                  <Link key={task.id} to="/tasks" className="px-3.5 py-2 flex items-start justify-between gap-3 hover:bg-[var(--surface-2)]">
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-medium text-[var(--ink)] truncate">
                        {task.code} · {pick(task, 'title')}
                      </p>
                      <p className="text-[10.5px] text-[var(--muted)]">
                        {task.ownerNameEn || w('wk.tasks.unassignedOwner')} · {task.dueDate || '—'}
                      </p>
                    </div>
                    <Badge tone={task.overdue ? 'neg' : 'info'}>{w(`wk.status.${task.status}`)}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </Panel>
        </div>
      ) : null}

      {tab === 'audit' ? (
        <div className="mt-4">
          <Panel title={w('wk.bw.audit')} hint={w('wk.rep.auditHint')} bodyClass="!p-0">
            {history.length === 0 ? (
              <Empty title={w('wk.rep.noRows')} />
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {history.map((h) => (
                  <div key={h.id} className="px-3.5 py-2 text-[11.5px]">
                    <span className="font-medium text-[var(--ink)]">{h.ref}</span>
                    <span className="text-[var(--muted)]">
                      {' '}
                      · {auditLabel(h.action, lang)}
                      {h.to ? ` → ${h.to}` : ''} · {h.by || '—'} · {fmt.dateLabel(h.at)}
                    </span>
                    {h.note ? <span className="block text-[10.5px] text-[var(--muted)]">{h.note}</span> : null}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      ) : null}
    </div>
  )
}
