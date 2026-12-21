import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { db } from '../lib/db'
import { supabase } from '../lib/backend'
import { hydrate, saveOutcome, classifySaveError } from '../lib/store'
import { useLiveShared } from '../lib/useLive'
import { useGovernance } from './GovernanceProvider'
import { useData } from './DataProvider'
import {
  EXPENSE_CATEGORIES,
  allocatePool,
  branchPnl,
  categoryById,
  companyView,
  contributionShares,
  driverValue,
  expenseGross,
  expenseLayer,
  expenseTotals,
  periodOf,
  round2,
  shiftPeriod,
  sumMoney,
} from './costModel'

/**
 * The cost-intelligence data layer.
 *
 * Every write goes through one path: build the document, ask the store, and
 * report the server's answer. A save that the server refused is never shown as
 * a save — the form keeps its values and the caller gets the reason. Approval
 * transitions are not written here at all: they run in the database through
 * expense_transition(), which owns the state machine, the maker-checker wall
 * and the audit row, exactly as the main ledger does.
 */

const CostContext = createContext(null)

export const COST_COLLECTIONS = {
  entries: 'expense_transactions',
  centers: 'cost_centers',
  categories: 'expense_categories',
  rules: 'allocation_rules',
  runs: 'allocation_runs',
  recurring: 'recurring_expenses',
  budgets: 'cost_budgets',
  tax: 'tax_positions',
  periods: 'profit_periods',
}

const WRITE = { visibleTo: 'public', writableBy: 'anyone' }

/** The screen's word for an action → the database function's action name. */
const DB_ACTION = { accept: 'review' }

/** What the database refuses, and the reason the screen shows for it. */
const REFUSAL = {
  NO_SESSION: 'identity',
  NOT_MEMBER: 'identity',
  WRONG_TENANT: 'scope',
  READ_ONLY_MEMBER: 'perm',
  ENTRY_NOT_FOUND: 'missing',
  SELF_REVIEW_FORBIDDEN: 'own',
  SELF_APPROVAL_FORBIDDEN: 'own',
  REVIEWER_CANNOT_APPROVE: 'own',
  SELF_POST_FORBIDDEN: 'own',
  SELF_REVERSAL_FORBIDDEN: 'own',
  ONLY_AUTHOR_CAN_SUBMIT: 'makerOnly',
  ONLY_AUTHOR_CAN_CANCEL: 'makerOnly',
  REASON_REQUIRED: 'note',
  WRONG_STATE: 'state',
  UNKNOWN_ACTION: 'unknown',
}

export function CostProvider({ children }) {
  const { me, can, logEvent, visibleBranchIds } = useGovernance()
  const { branches, metrics, month } = useData()

  const entriesQ = useLiveShared(COST_COLLECTIONS.entries, { order: '-date', limit: 0 })
  const centersQ = useLiveShared(COST_COLLECTIONS.centers, { order: 'code' })
  const categoriesQ = useLiveShared(COST_COLLECTIONS.categories, { order: 'code' })
  const rulesQ = useLiveShared(COST_COLLECTIONS.rules, { order: '-effectiveFrom' })
  const runsQ = useLiveShared(COST_COLLECTIONS.runs, { order: '-createdAt', limit: 400 })
  const recurringQ = useLiveShared(COST_COLLECTIONS.recurring, { order: 'nextDue' })
  const budgetsQ = useLiveShared(COST_COLLECTIONS.budgets, { order: 'period', limit: 800 })
  const taxQ = useLiveShared(COST_COLLECTIONS.tax, { order: '-period' })
  const periodsQ = useLiveShared(COST_COLLECTIONS.periods, { order: '-period' })

  const [busy, setBusy] = useState(false)

  const entries = entriesQ.data || []
  const centers = centersQ.data || []
  const categories = (categoriesQ.data || []).length ? categoriesQ.data : EXPENSE_CATEGORIES
  const rules = rulesQ.data || []
  const runs = runsQ.data || []
  const recurring = recurringQ.data || []
  const budgets = budgetsQ.data || []
  const taxPositions = taxQ.data || []
  const periods = periodsQ.data || []

  const loading = entriesQ.loading || centersQ.loading || runsQ.loading
  const error = entriesQ.error || centersQ.error || runsQ.error

  const inScope = useCallback(
    (branchId) => !branchId || !visibleBranchIds || visibleBranchIds.includes(branchId),
    [visibleBranchIds],
  )

  const visibleEntries = useMemo(
    () => entries.filter((e) => inScope(e.branchId)),
    [entries, inScope],
  )

  const audit = useCallback(
    (action, resourceType, resourceId, detail) => logEvent({ action, resourceType, resourceId, detail }),
    [logEvent],
  )

  /** One write path, one honest answer. */
  const persist = useCallback(
    async (collection, doc, id, action, detail) => {
      setBusy(true)
      try {
        const outcome = await saveOutcome(db.upsertShared(collection, doc, id, WRITE))
        if (!outcome || outcome.ok === false) {
          return { ok: false, error: { code: 'notSaved', vars: { reason: (outcome && outcome.reason) || 'unknown' } } }
        }
        if (action) await audit(action, collection, id, detail)
        return { ok: true, id }
      } catch (err) {
        return { ok: false, error: { code: 'notSaved', vars: { reason: classifySaveError(err) } } }
      } finally {
        setBusy(false)
      }
    },
    [audit],
  )

  // ── expenses ────────────────────────────────────────────────

  const nextRef = useCallback(
    (scope) => {
      const prefix = scope === 'central' ? 'CEX' : 'BEX'
      const n = entries.filter((e) => String(e.ref || '').startsWith(prefix)).length + 1
      return `${prefix}-${String(n).padStart(5, '0')}`
    },
    [entries],
  )

  /**
   * Save an expense as a draft. A draft may be incomplete on purpose — the
   * submission is what must be complete, and validateExpense is called there.
   */
  const saveExpense = useCallback(
    async (draft) => {
      if (!can('financial.enter')) return { ok: false, error: { code: 'perm', vars: { perm: 'financial.enter' } } }
      if (!me) return { ok: false, error: { code: 'identity' } }
      if (draft.scope !== 'central' && !inScope(draft.branchId)) return { ok: false, error: { code: 'scope' } }
      const cat = categoryById(draft.categoryId)
      const period = draft.period || periodOf(draft.date)
      const now = new Date().toISOString()
      const existing = draft.id ? entries.find((e) => e.id === draft.id) : null
      if (draft.id && !existing) return { ok: false, error: { code: 'missing' } }
      if (existing && !['draft', 'returned'].includes(existing.status)) {
        return { ok: false, error: { code: 'locked' } }
      }
      const gross = expenseGross(draft)
      const doc = {
        ...draft,
        period,
        kind: draft.kind || (cat && cat.group === 'finance' ? 'finance' : cat && cat.group === 'tax' ? 'tax' : 'expense'),
        group: (cat && cat.group) || draft.group || '',
        behavior: draft.behavior || (cat && cat.behavior) || '',
        place: draft.place || (cat && cat.place) || (draft.scope === 'central' ? 'central' : 'branch'),
        grossAmount: gross,
        status: existing ? existing.status : 'draft',
        updatedAt: now,
        version: existing ? (existing.version || 1) + 1 : 1,
      }
      const id = draft.id || `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
      const row = existing
        ? doc
        : {
            ...doc,
            id,
            ref: draft.ref || nextRef(draft.scope),
            createdBy: me.id,
            createdByNameEn: me.nameEn || '',
            createdByNameAr: me.nameAr || '',
            createdAt: now,
            history: [{ action: 'draft', by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now }],
            demo: true,
          }
      return persist(COST_COLLECTIONS.entries, row, id, existing ? 'cost.expense_updated' : 'cost.expense_created', `${row.ref || id} ${period}`)
    },
    [can, me, inScope, entries, nextRef, persist],
  )

  /**
   * A decision runs in the database. The client asks; the server decides; the
   * rows are read back so the screen shows what was actually written.
   */
  const decideExpense = useCallback(
    async (entry, action, reason) => {
      if (!entry || !me) return { ok: false, error: { code: 'identity' } }
      const perm = action === 'submit' || action === 'cancel' ? 'financial.submit' : 'financial.approve'
      if (!can(perm)) return { ok: false, error: { code: 'perm', vars: { perm } } }
      setBusy(true)
      try {
        const { data, error: rpcErr } = await supabase.rpc('expense_transition', {
          p_id: entry.__rid || `${COST_COLLECTIONS.entries}:${entry.id}`,
          p_action: DB_ACTION[action] || action,
          p_reason: String(reason || '') || null,
        })
        if (rpcErr) {
          const message = String(rpcErr.message || '')
          const named = Object.keys(REFUSAL).find((k) => message.startsWith(k))
          return { ok: false, error: { code: named ? REFUSAL[named] : 'write', message } }
        }
        try {
          hydrate(await (await import('../lib/backend')).backendRecords())
        } catch {
          /* the next refetch brings the server's copy */
        }
        await audit(`cost.${action}`, 'expense_transaction', entry.id, `${entry.ref}: ${data && data.fromStatus} -> ${data && data.status}`)
        entriesQ.refetch?.()
        return { ok: true, status: (data && data.status) || null }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, can, audit, entriesQ],
  )

  // ── reads the screens need ─────────────────────────────────

  const entriesFor = useCallback(
    ({ period = null, branchId = null, scope = null } = {}) =>
      visibleEntries.filter((e) => {
        if (period && e.period !== period) return false
        if (branchId && e.branchId !== branchId) return false
        if (scope && (e.scope || 'branch') !== scope) return false
        return true
      }),
    [visibleEntries],
  )

  /** The monthly revenue and cost of sales every screen already shows. */
  const reported = useCallback(
    (branchId, period) => {
      const row = (metrics || []).find((m) => m.branchId === branchId && m.month === period)
      if (!row) return { revenue: null, cogs: null, present: false }
      const num = (v) => (v == null || v === '' ? null : Number(v))
      return { revenue: num(row.revenue), cogs: num(row.directCost), present: true }
    },
    [metrics],
  )

  const allocationsFor = useCallback(
    (branchId, period) => {
      const applied = runs.filter((r) => r.period === period && r.status !== 'reversed')
      const total = applied.reduce((acc, r) => acc + (Number((r.results || {})[branchId]) || 0), 0)
      return { total: round2(total), runs: applied, complete: applied.every((r) => !r.unallocated || Number(r.unallocated) === 0) }
    },
    [runs],
  )

  const taxFor = useCallback(
    (period, branchId) => {
      const rows = taxPositions.filter((t) => t.period === period && (t.branchId || null) === (branchId || null))
      const provision = rows.filter((t) => t.kind === 'attributed-provision' || t.kind === 'corporate-income')
      return provision.length ? round2(provision.reduce((a, t) => a + (Number(t.amount) || 0), 0)) : null
    },
    [taxPositions],
  )

  /** The staged P&L for one branch and period, assembled from named sources. */
  const pnlFor = useCallback(
    (branchId, period) => {
      const rep = reported(branchId, period)
      const rows = entriesFor({ period, branchId })
      const totals = expenseTotals(rows)
      const allocation = allocationsFor(branchId, period)
      return branchPnl({
        period,
        branchId,
        revenue: rep.revenue,
        cogs: rep.cogs,
        variableExpenses: rows.length ? totals.variable : 0,
        fixedDirect: rows.length ? round2(totals.fixed + totals.semi) : 0,
        allocatedCentral: allocation.total,
        allocationComplete: allocation.complete,
        financeCosts: totals.finance,
        nonOperatingIncome: 0,
        taxProvision: taxFor(period, branchId) == null ? null : taxFor(period, branchId),
      })
    },
    [reported, entriesFor, allocationsFor, taxFor],
  )

  const companyFor = useCallback(
    (period) => {
      const scopeBranches = (branches || []).filter((b) => inScope(b.id))
      const list = scopeBranches.map((b) => {
        const pnl = pnlFor(b.id, period)
        return { ...pnl, branchNameEn: b.nameEn, branchNameAr: b.nameAr, code: b.code, govEn: b.govEn, govAr: b.govAr }
      })
      const periodEntries = entriesFor({ period })
      const centralOnly = expenseTotals(periodEntries.filter((e) => expenseLayer(e) === 'corporate' || (e.scope === 'central' && !e.allocatable)))
      const view = companyView({
        branches: list,
        centralIncome: 0,
        unallocatedCentral: centralOnly.total,
        adjustments: 0,
        taxProvision: 0,
        companyReportedNet: null,
      })
      return { ...view, shares: contributionShares(list, view.netProfit, view.netRevenue) }
    },
    [branches, inScope, pnlFor, entriesFor],
  )

  // ── allocation ─────────────────────────────────────────────

  /**
   * Run one rule for one period.
   *
   * The pool is the posted central spend the rule covers; the drivers come from
   * data the app already holds, and a branch whose driver is unknown is left
   * out rather than charged as if it had none. The run is stored with the
   * inputs it used, so a later change to a rule never rewrites history.
   */
  const runAllocation = useCallback(
    async ({ period, rule, reason = '' }) => {
      if (!can('financial.approve')) return { ok: false, error: { code: 'perm', vars: { perm: 'financial.approve' } } }
      if (!rule || !period) return { ok: false, error: { code: 'missing' } }
      const poolEntries = entriesFor({ period }).filter(
        (e) =>
          (e.status === 'posted' || e.status === 'approved') &&
          e.allocatable &&
          (rule.categoryIds || []).includes(e.categoryId),
      )
      const pool = round2(poolEntries.reduce((a, e) => a + (Number(e.grossAmount) || 0), 0))
      if (pool <= 0) return { ok: false, error: { code: 'emptyPool' } }

      const eligible = (branches || []).filter((b) => inScope(b.id) && (b.status || 'active') === 'active')
      const drivers = {}
      const unknown = []
      for (const b of eligible) {
        const rev = reported(b.id, period)
        const value = driverValue(b, rule.driver, {
          revenue: rev.revenue,
          headcount: b.staff,
          area: b.areaSqm,
          transactions: null,
          usage: null,
          days: null,
        })
        if (value == null) unknown.push(b.id)
        else drivers[b.id] = value
      }
      const result = allocatePool(pool, drivers, {
        eligible: eligible.map((b) => b.id),
        manualShares: rule.driver === 'manual' ? rule.manualShares : null,
      })
      const now = new Date().toISOString()
      const id = `run-${period}-${rule.id}-${Date.now().toString(36)}`
      const doc = {
        id,
        period,
        ruleId: rule.id,
        ruleNameEn: rule.nameEn || '',
        ruleNameAr: rule.nameAr || '',
        ruleVersion: rule.version || 1,
        driver: rule.driver,
        poolAmount: pool,
        poolEntries: poolEntries.map((e) => e.id),
        drivers,
        results: result.results || {},
        allocated: result.allocated || 0,
        unallocated: result.unallocated || 0,
        unknownBranches: unknown,
        reason,
        status: result.ok ? 'applied' : 'unallocated',
        createdBy: me && me.id,
        createdAt: now,
      }
      const saved = await persist(COST_COLLECTIONS.runs, doc, id, 'cost.allocation_run', `${period} ${rule.id} pool ${pool}`)
      if (!saved.ok) return saved
      return { ok: true, id, pool, allocated: doc.allocated, unallocated: doc.unallocated, unknown }
    },
    [can, entriesFor, branches, inScope, reported, me, persist],
  )

  const saveRule = useCallback(
    async (rule) => {
      if (!can('financial.approve')) return { ok: false, error: { code: 'perm', vars: { perm: 'financial.approve' } } }
      const now = new Date().toISOString()
      const id = rule.id || `rule-${Date.now().toString(36)}`
      const existing = rules.find((r) => r.id === id)
      const doc = {
        ...rule,
        id,
        version: existing ? (existing.version || 1) + 1 : 1,
        updatedAt: now,
        createdBy: me && me.id,
        createdAt: (existing && existing.createdAt) || now,
      }
      return persist(COST_COLLECTIONS.rules, doc, id, 'cost.allocation_rule', `${id} v${doc.version}`)
    },
    [can, rules, me, persist],
  )

  // ── budgets, tax, closing ─────────────────────────────────

  const saveBudget = useCallback(
    async (line) => {
      if (!can('financial.enter')) return { ok: false, error: { code: 'perm', vars: { perm: 'financial.enter' } } }
      const id = line.id || `bud-${line.period}-${line.branchId || 'co'}-${line.categoryId || 'all'}`
      const doc = { ...line, id, amount: round2(line.amount), updatedAt: new Date().toISOString(), createdBy: me && me.id }
      return persist(COST_COLLECTIONS.budgets, doc, id, 'cost.budget_saved', `${id}`)
    },
    [can, me, persist],
  )

  const saveTaxPosition = useCallback(
    async (row) => {
      if (!can('financial.enter')) return { ok: false, error: { code: 'perm', vars: { perm: 'financial.enter' } } }
      const id = row.id || `tax-${row.period}-${row.kind}-${Date.now().toString(36)}`
      const doc = { ...row, id, amount: round2(row.amount), updatedAt: new Date().toISOString(), createdBy: me && me.id }
      return persist(COST_COLLECTIONS.tax, doc, id, 'cost.tax_position', `${id}`)
    },
    [can, me, persist],
  )

  const savePeriod = useCallback(
    async (row) => {
      if (!can('financial.approve')) return { ok: false, error: { code: 'perm', vars: { perm: 'financial.approve' } } }
      const id = row.period
      const existing = periods.find((p) => p.period === id)
      const doc = {
        ...row,
        id,
        period: id,
        updatedAt: new Date().toISOString(),
        createdBy: (existing && existing.createdBy) || (me && me.id),
        createdAt: (existing && existing.createdAt) || new Date().toISOString(),
      }
      return persist(COST_COLLECTIONS.periods, doc, id, 'cost.period_state', `${id} ${doc.status}`)
    },
    [can, periods, me, persist],
  )

  const saveRecurring = useCallback(
    async (row) => {
      if (!can('financial.enter')) return { ok: false, error: { code: 'perm', vars: { perm: 'financial.enter' } } }
      const id = row.id || `rec-${Date.now().toString(36)}`
      const doc = { ...row, id, amount: round2(row.amount), updatedAt: new Date().toISOString(), createdBy: me && me.id }
      return persist(COST_COLLECTIONS.recurring, doc, id, 'cost.recurring_saved', id)
    },
    [can, me, persist],
  )

  const saveCenter = useCallback(
    async (row) => {
      if (!can('organization.edit')) return { ok: false, error: { code: 'perm', vars: { perm: 'organization.edit' } } }
      const id = row.id || `cc-${Date.now().toString(36)}`
      const doc = { ...row, id, updatedAt: new Date().toISOString(), createdBy: me && me.id }
      return persist(COST_COLLECTIONS.centers, doc, id, 'cost.center_saved', id)
    },
    [can, me, persist],
  )

  const periodsAvailable = useMemo(() => {
    const set = new Set((metrics || []).map((m) => m.month))
    entries.forEach((e) => e.period && set.add(e.period))
    const list = [...set].filter(Boolean).sort()
    return list.length ? list : [month].filter(Boolean)
  }, [metrics, entries, month])

  const value = useMemo(
    () => ({
      loading,
      error,
      entries: visibleEntries,
      allEntries: entries,
      centers,
      categories,
      rules,
      runs,
      recurring,
      budgets,
      taxPositions,
      periods,
      periodsAvailable,
      busy,
      inScope,
      entriesFor,
      reported,
      allocationsFor,
      pnlFor,
      companyFor,
      saveExpense,
      decideExpense,
      runAllocation,
      saveRule,
      saveBudget,
      saveTaxPosition,
      savePeriod,
      saveRecurring,
      saveCenter,
      refetch: () => {
        entriesQ.refetch?.()
        runsQ.refetch?.()
        rulesQ.refetch?.()
        centersQ.refetch?.()
      },
    }),
    [loading, error, visibleEntries, entries, centers, categories, rules, runs, recurring, budgets, taxPositions, periods, periodsAvailable, busy, inScope, entriesFor, reported, allocationsFor, pnlFor, companyFor, saveExpense, decideExpense, runAllocation, saveRule, saveBudget, saveTaxPosition, savePeriod, saveRecurring, saveCenter, entriesQ, runsQ, rulesQ, centersQ],
  )

  return <CostContext.Provider value={value}>{children}</CostContext.Provider>
}

export function useCost() {
  const ctx = useContext(CostContext)
  if (!ctx) throw new Error('useCost must be used inside CostProvider')
  return ctx
}

export { shiftPeriod, sumMoney, expenseLayer }
