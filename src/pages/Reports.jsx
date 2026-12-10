import React, { useMemo, useState } from 'react'
import { Download, FileText, Search } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice, Select } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { workCopy } from '../i18n/workCopy'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useFinance } from '../data/FinanceProvider'
import { useWork } from '../data/WorkProvider'
import { useLiveShared } from '../lib/useLive'
import { storage } from '../lib/storage'
import { download } from '../lib/download'
import {
  agingRows,
  budgetFigure,
  categoryById,
  contributionRows,
  countsAsActual,
  countsAsPending,
  csvFor,
  qualityIssues,
  round2,
} from '../data/finance'
import { branchRollup } from '../data/analytics'
import { FLAT_NAV } from '../data/nav'

const makeT = (lang) => (key, vars) => {
  const raw = workCopy[lang]?.[key] ?? workCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const REPORTS = [
  { id: 'exec', titleKey: 'wk.rep.exec', hintKey: 'wk.rep.execHint', status: 'mixed' },
  { id: 'financial', titleKey: 'wk.rep.financial', hintKey: 'wk.rep.financialHint', status: 'mixed' },
  { id: 'revenue', titleKey: 'wk.rep.revenue', hintKey: 'wk.rep.revenueHint', status: 'final' },
  { id: 'expense', titleKey: 'wk.rep.expense', hintKey: 'wk.rep.expenseHint', status: 'final' },
  { id: 'budget', titleKey: 'wk.rep.budget', hintKey: 'wk.rep.budgetHint', status: 'mixed' },
  { id: 'contribution', titleKey: 'wk.rep.contribution', hintKey: 'wk.rep.contributionHint', status: 'final' },
  { id: 'locations', titleKey: 'wk.rep.locations', hintKey: 'wk.rep.locationsHint', status: 'final' },
  { id: 'approval', titleKey: 'wk.rep.approval', hintKey: 'wk.rep.approvalHint', status: 'mixed' },
  { id: 'operations', titleKey: 'wk.rep.operations', hintKey: 'wk.rep.operationsHint', status: 'mixed' },
  { id: 'quality', titleKey: 'wk.rep.quality', hintKey: 'wk.rep.qualityHint', status: 'records' },
  { id: 'tasks', titleKey: 'wk.rep.tasks', hintKey: 'wk.rep.tasksHint', status: 'records' },
  { id: 'access', titleKey: 'wk.rep.access', hintKey: 'wk.rep.accessHint', status: 'records' },
  { id: 'audit', titleKey: 'wk.rep.audit', hintKey: 'wk.rep.auditHint', status: 'records' },
]

/** Route → purpose → permission → data source, for the registry tab. */
const ROUTE_META = {
  '/': { perm: 'performance.view', src: 'branch_metrics · action_plans' },
  '/executive': { perm: 'performance.view', src: 'branch_metrics · financial_entries' },
  '/performance': { perm: 'performance.view', src: 'branch_metrics · metric_definitions' },
  '/copilot': { perm: 'configuration.view', src: 'AI gateway · demo aggregates' },
  '/bsvi': { perm: 'performance.view', src: 'branch_metrics · financial_entries' },
  '/profit': { perm: 'financial.view', src: 'financial_entries' },
  '/cost': { perm: 'financial.view', src: 'financial_entries' },
  '/early-warning': { perm: 'performance.view', src: 'branch_metrics · thresholds' },
  '/branch-health': { perm: 'performance.view', src: 'branch_metrics' },
  '/action-plans': { perm: 'decisions.view', src: 'action_plans' },
  '/tasks': { perm: 'decisions.view', src: 'tasks · responsibilities' },
  '/notifications': { perm: 'decisions.view', src: 'derived live' },
  '/reports': { perm: 'reports.view', src: 'all authorised collections' },
  '/finance/new': { perm: 'financial.enter', src: 'financial_entries' },
  '/finance/new/operational': { perm: 'operations.enter', src: 'operational_entries' },
  '/finance/submissions': { perm: 'financial.view', src: 'financial_entries' },
  '/finance/review': { perm: 'financial.review', src: 'financial_entries' },
  '/finance/approvals': { perm: 'financial.approve', src: 'financial_entries' },
  '/finance/records': { perm: 'financial.view', src: 'financial_entries' },
  '/finance/operational': { perm: 'operations.view', src: 'operational_entries' },
  '/finance/documents': { perm: 'financial.view', src: 'private storage' },
  '/finance/import': { perm: 'financial.enter', src: 'financial_entries' },
  '/finance/data-quality': { perm: 'financial.view', src: 'financial_entries' },
  '/finance/budgets': { perm: 'financial.view', src: 'budget_lines · budget_revisions' },
  '/finance/reports': { perm: 'reports.view', src: 'financial_entries' },
  '/finance/audit': { perm: 'governance.audit', src: 'audit_events' },
  '/admin': { perm: 'governance.view', src: 'governance_* · tasks' },
  '/admin/super-admin': { perm: 'platform.view', src: 'governance_roles · audit_events' },
  '/admin/members': { perm: 'users.view', src: 'governance_users' },
  '/admin/invitations': { perm: 'users.invite', src: 'membership_invitations' },
  '/admin/guests': { perm: 'users.view', src: 'governance_users · policy' },
  '/admin/access': { perm: 'configuration.edit', src: 'governance_settings' },
  '/admin/organization': { perm: 'organization.view', src: 'org_units · branches' },
  '/admin/branches': { perm: 'organization.view', src: 'branches' },
  '/admin/geography': { perm: 'geography.view', src: 'governorates' },
  '/admin/responsibilities': { perm: 'responsibilities.view', src: 'responsibilities' },
  '/admin/users': { perm: 'users.view', src: 'governance_users' },
  '/admin/roles': { perm: 'roles.view', src: 'governance_roles' },
  '/admin/permissions': { perm: 'roles.view', src: 'governance_roles' },
  '/admin/governance': { perm: 'governance.view', src: 'access_reviews · audit_events' },
  '/admin/metrics': { perm: 'configuration.view', src: 'metric_definitions' },
  '/admin/compliance': { perm: 'governance.view', src: 'compliance_requirements' },
  '/admin/ai': { perm: 'configuration.view', src: 'ai_usage · provider config' },
  '/admin/tenant': { perm: 'configuration.view', src: 'company_identity' },
  '/admin/settings': { perm: 'configuration.edit', src: 'governance_settings' },
  '/admin/brand': { perm: 'configuration.view', src: 'brand assets' },
  '/admin/exceptions': { perm: 'governance.review', src: 'permission_exceptions' },
  '/admin/role-review': { perm: 'governance.review', src: 'governance_users' },
  '/about': { perm: '—', src: 'static identity' },
  '/platform': { perm: 'platform.view', src: 'platform_* collections' },
}

export default function Reports() {
  const { t: navT, lang, fmt, pick } = useLocale()
  const w = makeT(lang)
  const { branches, metrics, months, month } = useData()
  const { can, users, roles, audit, visibleBranchIds, visibleUsers } = useGovernance()
  const finance = useFinance()
  const work = useWork()
  const respQ = useLiveShared('responsibilities', { order: 'code' })

  const [tab, setTab] = useState('reports')
  const [report, setReport] = useState('exec')
  const [period, setPeriod] = useState(month || 'all')
  const [branchId, setBranchId] = useState('all')
  const [flash, setFlash] = useState('')
  const [busy, setBusy] = useState(false)
  const [registryQuery, setRegistryQuery] = useState('')

  const mayView = can('reports.view') || can('performance.view')
  const mayExport = can('reports.export') || can('financial.export') || can('organization.export')

  const scopedBranches = useMemo(
    () => branches.filter((b) => (visibleBranchIds || []).includes(b.id)),
    [branches, visibleBranchIds],
  )

  const entries = useMemo(() => {
    let rows = finance.visibleEntries || []
    if (period !== 'all') rows = rows.filter((e) => e.period === period)
    if (branchId !== 'all') rows = rows.filter((e) => e.branchId === branchId)
    return rows
  }, [finance.visibleEntries, period, branchId])

  const branchName = (id) => {
    const b = branches.find((x) => x.id === id)
    return b ? b.nameEn : id
  }

  const columns = useMemo(
    () => ({
      metric: { id: 'metric', labelKey: 'wk.col.metric' },
      value: { id: 'value', labelKey: 'wk.col.value', kind: 'num' },
      share: { id: 'share', labelKey: 'wk.col.share', kind: 'pct' },
      branch: { id: 'branch', labelKey: 'wk.col.branch' },
      category: { id: 'category', labelKey: 'wk.col.category' },
      period: { id: 'period', labelKey: 'wk.col.period' },
      approved: { id: 'approved', labelKey: 'wk.col.approved', kind: 'money' },
      pending: { id: 'pending', labelKey: 'wk.col.pending', kind: 'money' },
      count: { id: 'count', labelKey: 'wk.col.count', kind: 'num' },
      budget: { id: 'budget', labelKey: 'wk.col.budget', kind: 'money' },
      revisions: { id: 'revisions', labelKey: 'wk.col.revisions', kind: 'money' },
      actual: { id: 'actual', labelKey: 'wk.col.actual', kind: 'money' },
      remaining: { id: 'remaining', labelKey: 'wk.col.remaining', kind: 'money' },
      utilization: { id: 'utilization', labelKey: 'wk.col.utilization', kind: 'pct' },
      contribution: { id: 'contribution', labelKey: 'wk.col.contribution', kind: 'money' },
      margin: { id: 'margin', labelKey: 'wk.col.margin', kind: 'pct' },
      reference: { id: 'reference', labelKey: 'wk.col.reference' },
      status: { id: 'status', labelKey: 'wk.col.status' },
      age: { id: 'age', labelKey: 'wk.col.age', kind: 'num' },
      owner: { id: 'owner', labelKey: 'wk.col.owner' },
      due: { id: 'due', labelKey: 'wk.col.due' },
      severity: { id: 'severity', labelKey: 'wk.col.severity' },
      type: { id: 'type', labelKey: 'wk.col.type' },
      record: { id: 'record', labelKey: 'wk.col.record' },
      role: { id: 'role', labelKey: 'wk.col.role' },
      scope: { id: 'scope', labelKey: 'wk.col.scope' },
      when: { id: 'when', labelKey: 'wk.col.when' },
      actor: { id: 'actor', labelKey: 'wk.col.actor' },
      action: { id: 'action', labelKey: 'wk.col.action' },
      detail: { id: 'detail', labelKey: 'wk.col.detail' },
      title: { id: 'title', labelKey: 'wk.f.title' },
      priority: { id: 'priority', labelKey: 'wk.f.priority' },
      revenue: { id: 'revenue', labelKey: 'wk.bw.revenue', kind: 'money' },
      cost: { id: 'cost', labelKey: 'wk.bw.cost', kind: 'money' },
      profit: { id: 'profit', labelKey: 'wk.bw.profit', kind: 'money' },
      health: { id: 'health', labelKey: 'wk.bw.health', kind: 'num' },
    }),
    [],
  )

  const table = useMemo(() => {
    const approvedOf = (rows) => round2(rows.filter((e) => countsAsActual(e.status)).reduce((s, e) => s + Number(e.reportingAmount || e.grossAmount || 0), 0))
    const pendingOf = (rows) => round2(rows.filter((e) => countsAsPending(e.status)).reduce((s, e) => s + Number(e.reportingAmount || e.grossAmount || 0), 0))

    if (report === 'exec') {
      const rev = entries.filter((e) => e.type === 'revenue')
      const exp = entries.filter((e) => e.type === 'expense')
      const capex = entries.filter((e) => e.type === 'capex')
      const revenue = approvedOf(rev)
      const cost = approvedOf(exp)
      const contribution = round2(revenue - cost)
      const dq = qualityIssues(entries, { branches, settings: finance.settings, entries }).length
      const locations = new Set(entries.map((e) => e.branchId)).size
      return {
        cols: ['metric', 'value'],
        rows: [
          { metric: w('wk.bw.revenue'), value: revenue },
          { metric: w('wk.bw.cost'), value: cost },
          { metric: w('wk.col.contribution'), value: contribution },
          { metric: w('wk.bw.margin'), value: revenue > 0 ? round2((contribution / revenue) * 100) : 0 },
          { metric: `${w('wk.rep.financial')} — ${w('wk.col.pending')}`, value: pendingOf(entries) },
          { metric: `${w('wk.rep.financial')} — ${w('wk.col.count')}`, value: entries.length },
          { metric: w('wk.col.branch'), value: locations },
          { metric: w('wk.rep.quality'), value: dq },
          { metric: w('wk.rep.tasks'), value: work.summary.open },
          { metric: w('wk.tasks.overdue'), value: work.summary.overdue },
          { metric: `${w('wk.col.approved')} (capex)`, value: approvedOf(capex) },
        ],
      }
    }

    if (report === 'financial' || report === 'revenue' || report === 'expense') {
      const subset =
        report === 'revenue' ? entries.filter((e) => e.type === 'revenue')
          : report === 'expense' ? entries.filter((e) => e.type === 'expense')
            : entries
      const map = new Map()
      subset.forEach((e) => {
        const key = e.category || 'other'
        if (!map.has(key)) map.set(key, [])
        map.get(key).push(e)
      })
      const rows = [...map.entries()].map(([key, list]) => {
        const cat = categoryById(key)
        return {
          category: cat ? (lang === 'ar' ? cat.labelAr || cat.labelEn : cat.labelEn) : key,
          approved: approvedOf(list),
          pending: pendingOf(list),
          count: list.length,
        }
      })
      const cols = report === 'financial' ? ['category', 'approved', 'pending', 'count'] : ['category', 'approved', 'share']
      if (report !== 'financial') {
        const total = rows.reduce((s, r) => s + r.approved, 0)
        rows.forEach((r) => {
          r.share = total > 0 ? round2((r.approved / total) * 100) : 0
          delete r.pending
          delete r.count
        })
      }
      return { cols, rows: rows.sort((a, b) => b.approved - a.approved) }
    }

    if (report === 'budget') {
      const lines = (finance.budgetLines || []).filter((l) => {
        if (period !== 'all' && l.period !== period) return false
        if (branchId !== 'all' && l.branchId !== branchId) return false
        return (visibleBranchIds || []).includes(l.branchId)
      })
      return {
        cols: ['period', 'branch', 'category', 'budget', 'revisions', 'actual', 'remaining', 'utilization'],
        rows: lines.map((line) => {
          const fig = budgetFigure(line, finance.revisions, entries)
          const cat = categoryById(line.category)
          return {
            period: fmt.monthLabel(line.period),
            branch: branchName(line.branchId),
            category: cat ? (lang === 'ar' ? cat.labelAr || cat.labelEn : cat.labelEn) : line.category,
            budget: fig.original,
            revisions: fig.approvedRevisions,
            actual: fig.actual,
            remaining: fig.available,
            utilization: round2(fig.utilization),
          }
        }),
      }
    }

    if (report === 'contribution') {
      const rows = contributionRows(entries, branches)
        .filter((r) => (visibleBranchIds || []).includes(r.branchId))
        .map((r) => ({
          branch: branchName(r.branchId),
          revenue: round2(r.revenue),
          cost: round2(r.directCost),
          contribution: round2(r.contribution !== undefined ? r.contribution : r.revenue - r.directCost),
          count: r.count,
        }))
      return { cols: ['branch', 'revenue', 'cost', 'contribution', 'count'], rows }
    }

    if (report === 'locations') {
      const rows = branchRollup(branches, metrics, period === 'all' ? month : period)
        .filter((b) => (visibleBranchIds || []).includes(b.id))
        .map((b) => ({
          branch: b.nameEn,
          revenue: round2(b.revenue),
          cost: round2(b.cost),
          profit: round2(b.profit),
          margin: round2(b.margin),
          health: b.health,
        }))
      return { cols: ['branch', 'revenue', 'cost', 'profit', 'margin', 'health'], rows }
    }

    if (report === 'approval') {
      const rows = agingRows(entries).map((e) => ({
        reference: e.ref,
        category: categoryById(e.category)?.labelEn || e.category,
        status: e.status,
        age: e.days,
        owner: e.createdByNameEn || e.createdBy || '',
      }))
      return { cols: ['reference', 'category', 'status', 'age', 'owner'], rows }
    }

    if (report === 'operations') {
      const rows = (finance.operational || []).filter((o) => {
        if (period !== 'all' && o.period !== period) return false
        if (branchId !== 'all' && o.branchId !== branchId) return false
        return true
      })
      return {
        cols: ['reference', 'category', 'period', 'value', 'status'],
        rows: rows.map((o) => ({
          reference: o.ref,
          category: o.category || '',
          period: o.period || '',
          value: Number(o.value || 0),
          status: o.status,
        })),
      }
    }

    if (report === 'quality') {
      const issues = qualityIssues(entries, { branches, settings: finance.settings, entries })
      return {
        cols: ['severity', 'type', 'record', 'status', 'owner'],
        rows: issues.map((i) => ({
          severity: i.severity,
          type: i.issue,
          record: i.ref,
          status: i.status,
          owner: i.ownerEn || i.ownerId || '',
        })),
      }
    }

    if (report === 'tasks') {
      return {
        cols: ['reference', 'title', 'status', 'owner', 'due', 'priority'],
        rows: work.tasks.map((t) => ({
          reference: t.code,
          title: lang === 'ar' ? t.titleAr || t.titleEn : t.titleEn,
          status: t.status,
          owner: t.ownerNameEn || '',
          due: t.dueDate || '',
          priority: t.priority,
        })),
      }
    }

    if (report === 'access') {
      const rows = (visibleUsers || []).map((u) => ({
        record: u.nameEn,
        role: (u.roleIds || []).map((id) => roles.find((r) => r.id === id)?.nameEn || id).join(', '),
        scope: u.scopeType === 'tenant' || !u.scopeType ? 'tenant' : `${u.scopeType}: ${u.scopeId || ''}`,
        status: u.status,
      }))
      const unassigned = (respQ.data || []).filter((r) => !r.ownerId).length
      return {
        cols: ['record', 'role', 'scope', 'status'],
        rows: rows.concat([
          { record: `${w('wk.rep.access')} — ${w('wk.tasks.unassigned')}`, role: '', scope: '', status: String(unassigned) },
        ]),
      }
    }

    if (report === 'audit') {
      return {
        cols: ['when', 'actor', 'action', 'detail'],
        rows: (audit || []).slice(0, 100).map((a) => ({
          when: fmt.dateLabel(a.ts),
          actor: a.actorEn || a.actorId || '',
          action: a.action,
          detail: a.detail || '',
        })),
      }
    }

    return { cols: [], rows: [] }
  }, [report, entries, branches, metrics, month, period, branchId, finance, work.tasks, work.summary, visibleBranchIds, visibleUsers, roles, audit, respQ.data, fmt, lang, w])

  const activeReport = REPORTS.find((r) => r.id === report) || REPORTS[0]
  const colDefs = table.cols.map((c) => columns[c]).filter(Boolean)

  const onExport = async () => {
    if (!mayExport) {
      setFlash(w('wk.rep.exportNoPerm'))
      return
    }
    setBusy(true)
    try {
      const exportCols = colDefs.map((c) => ({ id: c.id, label: w(c.labelKey) }))
      const csv = csvFor(
        table.rows.map((r) => {
          const out = {}
          colDefs.forEach((c) => {
            out[c.id] = r[c.id] == null ? '' : r[c.id]
          })
          return out
        }),
        exportCols,
      )
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const { url } = await storage.upload(blob, `pvm-${report}-${Date.now()}.csv`)
      await download.saveFile(url, `pvm-${report}.csv`)
      setFlash(w('wk.rep.exportOk'))
    } catch (err) {
      setFlash(`${w('wk.rep.exportFailed')} ${err?.say || err?.message || ''}`)
    } finally {
      setBusy(false)
    }
  }

  const registry = useMemo(() => {
    const q = registryQuery.trim().toLowerCase()
    return FLAT_NAV.filter((item) => {
      if (!q) return true
      return [item.path, item.id, navT(`nav.${item.id}`)].some((v) => String(v).toLowerCase().includes(q))
    })
  }, [registryQuery, lang, navT])

  if (!mayView) {
    return (
      <div className="rise">
        <PageIntro title={w('wk.rep.title')} subtitle={w('wk.rep.sub')} />
        <NoAccess title={w('wk.rep.noAccess')} hint={w('wk.rep.noAccessHint')} />
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={w('wk.rep.title')} subtitle={w('wk.rep.sub')}>
        <button type="button" className="btn !h-8 !text-[11.5px]" onClick={onExport} disabled={busy || !table.rows.length}>
          <Download size={13} /> {w('wk.rep.export')}
        </button>
      </PageIntro>

      <Notice>{w('wk.rep.notice')}</Notice>
      {flash ? (
        <div className="mt-3">
          <Notice tone="warn">{flash}</Notice>
        </div>
      ) : null}

      <div className="flex items-center gap-1 mt-4 border-b border-[var(--line)]" role="tablist">
        {['reports', 'registry'].map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`px-2.5 pb-2 pt-1 text-[11.5px] font-medium border-b-2 -mb-px ${
              tab === id ? 'border-[var(--teal)] text-[var(--navy)]' : 'border-transparent text-[var(--muted)]'
            }`}
          >
            {w(`wk.rep.tab.${id}`)}
          </button>
        ))}
      </div>

      {tab === 'reports' ? (
        <>
          <div className="flex flex-wrap items-center gap-2 mt-3 mb-2">
            <Select
              className="!h-8 !text-[11.5px] !w-auto"
              value={report}
              onChange={(e) => setReport(e.target.value)}
              options={REPORTS.map((r) => ({ value: r.id, label: w(r.titleKey) }))}
            />
            <Select
              className="!h-8 !text-[11.5px] !w-auto"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              options={[
                { value: 'all', label: w('wk.rep.allPeriods') },
                ...(months || []).slice().reverse().map((m) => ({ value: m, label: fmt.monthLabel(m) })),
              ]}
            />
            <Select
              className="!h-8 !text-[11.5px] !w-auto"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              options={[
                { value: 'all', label: fmt.num(scopedBranches.length) + ' · ' + w('wk.rep.scope') },
                ...scopedBranches.map((b) => ({ value: b.id, label: pick(b, 'name') })),
              ]}
            />
          </div>

          <p className="text-[10.5px] text-[var(--muted)] mb-2">
            {w('wk.rep.period')}: {period === 'all' ? w('wk.rep.allPeriods') : fmt.monthLabel(period)} ·{' '}
            {w('wk.rep.currency')}: {finance.settings?.referenceCurrency || 'EGP'} ·{' '}
            {w('wk.rep.scope')}:{' '}
            {branchId === 'all' ? fmt.num(scopedBranches.length) : branchName(branchId)} ·{' '}
            {w('wk.rep.generated', { when: fmt.dateLabel(new Date().toISOString()) })} ·{' '}
            {w(`wk.rep.status.${activeReport.status}`)} · {w('wk.rep.rows', { n: table.rows.length })}
          </p>

          <Panel title={w(activeReport.titleKey)} hint={w(activeReport.hintKey)} bodyClass="!p-0">
            {table.rows.length === 0 ? (
              <Empty title={w('wk.rep.noRows')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px]">
                  <thead>
                    <tr className="bg-[var(--surface-2)] text-[var(--muted)]">
                      {colDefs.map((c) => (
                        <th
                          key={c.id}
                          scope="col"
                          className={`px-3 py-2 font-semibold whitespace-nowrap ${c.kind ? 'text-end' : 'text-start'}`}
                        >
                          {w(c.labelKey)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, i) => (
                      <tr key={i} className="border-t border-[var(--line)]">
                        {colDefs.map((c) => {
                          const v = row[c.id]
                          return (
                            <td
                              key={c.id}
                              className={`px-3 py-1.5 whitespace-nowrap ${
                                c.kind ? 'text-end num' : 'text-start text-[var(--ink-soft)]'
                              } ${c.kind === 'money' && Number(v) < 0 ? 'text-[#b91c1c]' : ''}`}
                            >
                              {c.kind === 'money'
                                ? fmt.money(Number(v || 0))
                                : c.kind === 'pct'
                                  ? fmt.pct(Number(v || 0), 1)
                                  : c.kind === 'num'
                                    ? fmt.num(Number(v || 0))
                                    : String(v ?? '—')}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <div className="mt-3 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">
              {w('wk.rep.defTitle')}
            </div>
            <p className="text-[11px] text-[var(--muted)] leading-snug mt-1">{w('wk.rep.def')}</p>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 mt-3 mb-2">
            <div className="relative">
              <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              <input
                value={registryQuery}
                onChange={(e) => setRegistryQuery(e.target.value)}
                className="input ps-8 !h-8 !text-[11.5px] w-[260px] max-w-full"
                placeholder={w('wk.reg.route')}
                aria-label={w('wk.reg.route')}
              />
            </div>
            <span className="text-[10.5px] text-[var(--muted)]">{w('wk.reg.note')}</span>
          </div>
          <Panel bodyClass="!p-0" title={w('wk.reg.title')} hint={w('wk.reg.hint')}>
            <div className="overflow-x-auto">
              <table className="w-full text-[11.5px]">
                <thead>
                  <tr className="bg-[var(--surface-2)] text-[var(--muted)]">
                    {['wk.reg.route', 'wk.reg.purpose', 'wk.reg.permission', 'wk.reg.source', 'wk.reg.state'].map((k) => (
                      <th key={k} scope="col" className="px-3 py-2 font-semibold text-start whitespace-nowrap">
                        {w(k)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {registry.map((item) => {
                    const meta = ROUTE_META[item.path] || { perm: '—', src: '—' }
                    return (
                      <tr key={item.id} className="border-t border-[var(--line)]">
                        <td className="px-3 py-1.5 whitespace-nowrap num text-[var(--muted)]">{item.path}</td>
                        <td className="px-3 py-1.5 text-[var(--ink-soft)]">{navT(`nav.${item.id}`)}</td>
                        <td className="px-3 py-1.5 num text-[var(--muted)] whitespace-nowrap">{meta.perm}</td>
                        <td className="px-3 py-1.5 num text-[var(--muted)] whitespace-nowrap">{meta.src}</td>
                        <td className="px-3 py-1.5">
                          <Badge tone={item.live ? 'pos' : 'neutral'}>
                            {item.live ? w('wk.reg.live') : w('wk.reg.planned')}
                          </Badge>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  )
}
