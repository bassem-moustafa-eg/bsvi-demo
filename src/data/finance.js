/**
 * PVM financial & operational data centre — pure logic.
 *
 * Everything the module decides deterministically lives here: entry types,
 * the workflow state machine, approval-policy resolution, validation rules,
 * budget arithmetic, contribution analysis and CSV import parsing. Screens
 * render; they never invent a rule or a total.
 *
 * Money is stored as a rounded 2-decimal number. The store is JSON, not a SQL
 * NUMERIC column, so every arithmetic path runs through round2() and totals are
 * summed in minor units where a comparison matters.
 */

// ── Reference data ──────────────────────────────────────────

/** Demo reference rates. Not a live FX feed; the record keeps its own snapshot. */
export const FX_REFERENCE = {
  date: '2026-11-01',
  source: 'Tenant reference rates (configured, not a live feed)',
}

export const SUPPORTED_CURRENCIES = [
  { id: 'EGP', label: 'EGP', rate: 1 },
  { id: 'USD', label: 'USD', rate: 49.2 },
  { id: 'EUR', label: 'EUR', rate: 53.4 },
  { id: 'GBP', label: 'GBP', rate: 62.5 },
  { id: 'SAR', label: 'SAR', rate: 13.12 },
  { id: 'AED', label: 'AED', rate: 13.4 },
]

export const REFERENCE_CURRENCY = 'EGP'

export const PAYMENT_METHODS = [
  { id: 'bank-transfer', labelKey: 'fc.pm.transfer' },
  { id: 'cash', labelKey: 'fc.pm.cash' },
  { id: 'cheque', labelKey: 'fc.pm.cheque' },
  { id: 'card', labelKey: 'fc.pm.card' },
  { id: 'internal', labelKey: 'fc.pm.internal' },
]

export const ENTRY_TYPES = [
  { id: 'expense', labelKey: 'fc.type.expense', prefix: 'EXP', pnl: true },
  { id: 'revenue', labelKey: 'fc.type.revenue', prefix: 'REV', pnl: true },
  { id: 'cash', labelKey: 'fc.type.cash', prefix: 'CSH', pnl: false },
  { id: 'capex', labelKey: 'fc.type.capex', prefix: 'CPX', pnl: false },
]

/**
 * Categories are configuration, not a universal chart of accounts.
 * `direct` marks a cost that belongs to the location that incurred it, which is
 * what makes a contribution figure defensible. Head-office style costs are
 * deliberately not marked direct and are never allocated.
 */
export const CATEGORIES = [
  { id: 'rent', type: 'expense', labelKey: 'fc.cat.rent', direct: true },
  { id: 'utilities', type: 'expense', labelKey: 'fc.cat.utilities', direct: true },
  { id: 'maintenance', type: 'expense', labelKey: 'fc.cat.maintenance', direct: true },
  { id: 'transport', type: 'expense', labelKey: 'fc.cat.transport', direct: true },
  { id: 'supplies', type: 'expense', labelKey: 'fc.cat.supplies', direct: true },
  { id: 'security', type: 'expense', labelKey: 'fc.cat.security', direct: true },
  { id: 'repairs', type: 'expense', labelKey: 'fc.cat.repairs', direct: true },
  { id: 'bankFees', type: 'expense', labelKey: 'fc.cat.bankFees', direct: true },
  { id: 'professional', type: 'expense', labelKey: 'fc.cat.professional', direct: false },
  { id: 'marketing', type: 'expense', labelKey: 'fc.cat.marketing', direct: false },
  { id: 'technology', type: 'expense', labelKey: 'fc.cat.technology', direct: false },
  { id: 'insurance', type: 'expense', labelKey: 'fc.cat.insurance', direct: false },
  { id: 'travel', type: 'expense', labelKey: 'fc.cat.travel', direct: false },
  { id: 'otherExpense', type: 'expense', labelKey: 'fc.cat.otherExpense', direct: false },

  { id: 'serviceRevenue', type: 'revenue', labelKey: 'fc.cat.serviceRevenue', direct: true },
  { id: 'sales', type: 'revenue', labelKey: 'fc.cat.sales', direct: true },
  { id: 'commissions', type: 'revenue', labelKey: 'fc.cat.commissions', direct: true },
  { id: 'accommodation', type: 'revenue', labelKey: 'fc.cat.accommodation', direct: true },
  { id: 'foodBeverage', type: 'revenue', labelKey: 'fc.cat.foodBeverage', direct: true },
  { id: 'tourism', type: 'revenue', labelKey: 'fc.cat.tourism', direct: true },
  { id: 'delivery', type: 'revenue', labelKey: 'fc.cat.delivery', direct: true },
  { id: 'otherIncome', type: 'revenue', labelKey: 'fc.cat.otherIncome', direct: false },

  { id: 'cashReceipt', type: 'cash', labelKey: 'fc.cat.cashReceipt', direct: false },
  { id: 'customerPayment', type: 'cash', labelKey: 'fc.cat.customerPayment', direct: false },
  { id: 'supplierPayment', type: 'cash', labelKey: 'fc.cat.supplierPayment', direct: false },
  { id: 'refund', type: 'cash', labelKey: 'fc.cat.refund', direct: false },
  { id: 'pettyCash', type: 'cash', labelKey: 'fc.cat.pettyCash', direct: false },
  { id: 'cashAdjustment', type: 'cash', labelKey: 'fc.cat.cashAdjustment', direct: false },

  { id: 'equipment', type: 'capex', labelKey: 'fc.cat.equipment', direct: false },
  { id: 'furniture', type: 'capex', labelKey: 'fc.cat.furniture', direct: false },
  { id: 'itEquipment', type: 'capex', labelKey: 'fc.cat.itEquipment', direct: false },
  { id: 'propertyImprovement', type: 'capex', labelKey: 'fc.cat.propertyImprovement', direct: false },
  { id: 'otherCapex', type: 'capex', labelKey: 'fc.cat.otherCapex', direct: false },
]

export const categoriesFor = (type) => CATEGORIES.filter((c) => c.type === type)
export const categoryById = (id) => CATEGORIES.find((c) => c.id === id) || null
export const entryTypeById = (id) => ENTRY_TYPES.find((t) => t.id === id) || null

export const OP_CATEGORIES = [
  { id: 'dailyActivity', labelKey: 'fc.ocat.dailyActivity', unitKey: 'op.unit.transactions', needsEvidence: false },
  { id: 'salesService', labelKey: 'fc.ocat.salesService', unitKey: 'op.unit.transactions', needsEvidence: false },
  { id: 'occupancy', labelKey: 'fc.ocat.occupancy', unitKey: 'op.unit.percent', needsEvidence: false },
  { id: 'restaurantWaste', labelKey: 'fc.ocat.restaurantWaste', unitKey: 'op.unit.percent', needsEvidence: true },
  { id: 'inventory', labelKey: 'fc.ocat.inventory', unitKey: 'op.unit.units', needsEvidence: false },
  { id: 'collections', labelKey: 'fc.ocat.collections', unitKey: 'op.unit.egp', needsEvidence: false },
  { id: 'serviceQuality', labelKey: 'fc.ocat.serviceQuality', unitKey: 'op.unit.score', needsEvidence: false },
  { id: 'inspection', labelKey: 'fc.ocat.inspection', unitKey: 'op.unit.score', needsEvidence: true },
  { id: 'incident', labelKey: 'fc.ocat.incident', unitKey: 'op.unit.count', needsEvidence: true },
  { id: 'productivity', labelKey: 'fc.ocat.productivity', unitKey: 'op.unit.units', needsEvidence: false },
]

export const opCategoryById = (id) => OP_CATEGORIES.find((c) => c.id === id) || null

export const OP_UNITS = [
  'op.unit.count',
  'op.unit.transactions',
  'op.unit.percent',
  'op.unit.units',
  'op.unit.egp',
  'op.unit.hours',
  'op.unit.score',
]

// ── Workflow ───────────────────────────────────────────────

export const STATUSES = [
  { id: 'draft', labelKey: 'fc.status.draft', tone: 'neutral' },
  { id: 'submitted', labelKey: 'fc.status.submitted', tone: 'info' },
  { id: 'under_review', labelKey: 'fc.status.under_review', tone: 'info' },
  { id: 'pending_approval', labelKey: 'fc.status.pending_approval', tone: 'warn' },
  { id: 'approved', labelKey: 'fc.status.approved', tone: 'pos' },
  { id: 'posted', labelKey: 'fc.status.posted', tone: 'pos' },
  { id: 'returned', labelKey: 'fc.status.returned', tone: 'warn' },
  { id: 'rejected', labelKey: 'fc.status.rejected', tone: 'neg' },
  { id: 'cancelled', labelKey: 'fc.status.cancelled', tone: 'neutral' },
  { id: 'reversed', labelKey: 'fc.status.reversed', tone: 'neg' },
]

export const statusMeta = (id) => STATUSES.find((s) => s.id === id) || STATUSES[0]
export const isFinal = (status) => status === 'posted'
export const isEditable = (status) => status === 'draft' || status === 'returned'
export const countsAsPending = (status) =>
  status === 'submitted' || status === 'under_review' || status === 'pending_approval'
export const countsAsActual = (status) => status === 'approved' || status === 'posted'

/**
 * The state machine. `makerOnly` means the action belongs to the person who
 * created the record; `notMaker` means it is forbidden for them — that is the
 * maker–checker wall, enforced in one place.
 */
export const TRANSITIONS = [
  { id: 'submit', from: ['draft', 'returned'], to: 'submitted', perm: 'financial.submit', makerOnly: true, labelKey: 'fc.t.submit' },
  { id: 'cancel', from: ['draft', 'returned'], to: 'cancelled', perm: 'financial.submit', makerOnly: true, labelKey: 'fc.t.cancel' },
  { id: 'accept', from: ['submitted', 'under_review'], to: 'pending_approval', perm: 'financial.review', notMaker: true, labelKey: 'fc.t.accept' },
  { id: 'return', from: ['submitted', 'under_review', 'pending_approval'], to: 'returned', perm: 'financial.review', notMaker: true, note: 'required', labelKey: 'fc.t.return' },
  { id: 'reject', from: ['submitted', 'under_review', 'pending_approval'], to: 'rejected', perm: 'financial.reject', notMaker: true, note: 'required', labelKey: 'fc.t.reject' },
  { id: 'approve', from: ['pending_approval'], to: 'approved', perm: 'financial.approve', notMaker: true, limit: true, labelKey: 'fc.t.approve' },
  { id: 'post', from: ['approved'], to: 'posted', perm: 'financial.approve', notMaker: true, labelKey: 'fc.t.post' },
  { id: 'reverse', from: ['posted'], to: 'reversed', perm: 'financial.approve', notMaker: true, note: 'required', labelKey: 'fc.t.reverse' },
]

export const transitionById = (id) => TRANSITIONS.find((t) => t.id === id) || null

/** Operational records run the same shape with the operations permissions. */
export const OP_TRANSITIONS = [
  { id: 'submit', from: ['draft', 'returned'], to: 'submitted', perm: 'operations.submit', makerOnly: true, labelKey: 'fc.t.submit' },
  { id: 'cancel', from: ['draft', 'returned'], to: 'cancelled', perm: 'operations.submit', makerOnly: true, labelKey: 'fc.t.cancel' },
  { id: 'accept', from: ['submitted'], to: 'pending_approval', perm: 'operations.approve', notMaker: true, labelKey: 'fc.t.accept' },
  { id: 'return', from: ['submitted', 'pending_approval'], to: 'returned', perm: 'operations.return', notMaker: true, note: 'required', labelKey: 'fc.t.return' },
  { id: 'reject', from: ['submitted', 'pending_approval'], to: 'rejected', perm: 'operations.return', notMaker: true, note: 'required', labelKey: 'fc.t.reject' },
  { id: 'approve', from: ['pending_approval'], to: 'approved', perm: 'operations.approve', notMaker: true, labelKey: 'fc.t.approve' },
]

export function operationalActions(entry, me, can) {
  if (!entry || !me) return []
  return OP_TRANSITIONS.filter((t) => t.from.includes(entry.status)).map((t) => {
    let blocked = null
    if (!can(t.perm)) blocked = 'perm'
    else if (t.makerOnly && entry.createdBy !== me.id) blocked = 'maker'
    else if (t.notMaker && entry.createdBy === me.id) blocked = 'maker'
    return { ...t, blocked }
  })
}

/**
 * Which actions the acting person may take on a record right now.
 * Returns [{ ...transition, blocked?: 'perm'|'maker'|'state'|'limit'|'policy' }]
 */
export function availableActions(entry, me, ctx = {}) {
  if (!entry || !me) return []
  const can = ctx.can || (() => false)
  const policy = ctx.policy || resolvePolicy(entry.grossAmount, ctx.policies || [])
  return TRANSITIONS.filter((t) => t.from.includes(entry.status)).map((t) => {
    let blocked = null
    if (!can(t.perm)) blocked = 'perm'
    else if (t.makerOnly && entry.createdBy !== me.id) blocked = 'maker'
    else if (t.notMaker && entry.createdBy === me.id) blocked = 'maker'
    else if (t.id === 'submit' && !policy) blocked = 'policy'
    else if (t.limit && policy && entry.reportingAmount > (policy.approvalLimit || 0)) blocked = 'limit'
    return { ...t, blocked }
  })
}

// ── Approval policy ────────────────────────────────────────

export const DEFAULT_POLICIES = [
  {
    id: 'pol-standard',
    nameEn: 'Standard expense',
    nameAr: 'مصروف معياري',
    minAmount: 0,
    maxAmount: 25000,
    approvalsRequired: 1,
    approvalLimit: 25000,
    approverRoles: ['finance-controller', 'cfo'],
    active: true,
  },
  {
    id: 'pol-elevated',
    nameEn: 'Elevated value',
    nameAr: 'قيمة مرتفعة',
    minAmount: 25000,
    maxAmount: 150000,
    approvalsRequired: 2,
    approvalLimit: 150000,
    approverRoles: ['finance-controller', 'cfo'],
    active: true,
  },
  {
    id: 'pol-high',
    nameEn: 'High value',
    nameAr: 'قيمة عالية',
    minAmount: 150000,
    maxAmount: 2000000,
    approvalsRequired: 2,
    approvalLimit: 2000000,
    approverRoles: ['cfo', 'finance-controller'],
    active: true,
  },
]

export function resolvePolicy(amount, policies) {
  const value = Number(amount) || 0
  const list = (policies && policies.length ? policies : DEFAULT_POLICIES).filter((p) => p.active !== false)
  return (
    list
      .filter((p) => value >= Number(p.minAmount || 0) && value <= Number(p.maxAmount ?? Infinity))
      .sort((a, b) => Number(a.maxAmount) - Number(b.maxAmount))[0] || null
  )
}

/**
 * The approvals a record actually carries, read from its own workflow history.
 * The history is written by the database inside the transition that decided the
 * record, so it can only ever describe this record. A separate approvals list
 * can be inherited from a copied row and then show another record's decision,
 * its amount and its wording on this one.
 */
export function approvalRecords(entry) {
  const history = Array.isArray(entry?.history) ? entry.history : []
  return history
    .filter((h) => h && (h.action === 'approve' || h.action === 'reject'))
    .map((h) => ({
      at: h.at,
      by: h.by,
      byName: h.byNameEn || h.byNameAr || h.byName || h.by,
      byNameEn: h.byNameEn,
      byNameAr: h.byNameAr,
      note: h.note || h.reason || '',
      decision: h.action === 'approve' ? 'approved' : 'rejected',
    }))
}

export const approvalsRecorded = (entry) => approvalRecords(entry).length

export const approvalsNeeded = (policy) => (policy ? Number(policy.approvalsRequired) || 1 : 0)

// ── Money helpers ──────────────────────────────────────────

export const round2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100
export const toMinor = (v) => Math.round(Number(v || 0) * 100)

export function rateFor(currency) {
  const row = SUPPORTED_CURRENCIES.find((c) => c.id === currency)
  return row ? row.rate : 1
}

/** Amount expressed in the reporting currency, using the snapshot on the record. */
export function reportingAmount(entry) {
  if (!entry) return 0
  const currency = entry.currency || REFERENCE_CURRENCY
  if (currency === REFERENCE_CURRENCY) return round2(entry.grossAmount)
  const rate = Number(entry.fxRate) || rateFor(currency)
  return round2(Number(entry.grossAmount || 0) * rate)
}

export const grossFrom = (net, tax) => round2((Number(net) || 0) + (Number(tax) || 0))

export function referenceFor(type, existing) {
  const meta = entryTypeById(type) || ENTRY_TYPES[0]
  const year = new Date().getFullYear().toString().slice(-2)
  const taken = new Set((existing || []).map((e) => e.ref))
  let n = (existing || []).filter((e) => String(e.ref || '').startsWith(`${meta.prefix}-${year}`)).length + 1
  let ref = `${meta.prefix}-${year}-${String(n).padStart(4, '0')}`
  while (taken.has(ref)) {
    n += 1
    ref = `${meta.prefix}-${year}-${String(n).padStart(4, '0')}`
  }
  return ref
}

// ── Validation ─────────────────────────────────────────────

/**
 * Deterministic checks only. Errors block submission; flags are surfaced to the
 * reviewer. `missing data is not poor performance` — nothing here scores a
 * person or accuses anyone of fraud.
 */
export function validateEntry(entry, ctx = {}) {
  const errors = []
  const flags = []
  const branches = ctx.branches || []
  const visible = ctx.visibleBranchIds || null
  const settings = ctx.settings || {}
  const entries = (ctx.entries || []).filter((e) => e.id !== entry.id)

  const description = String(entry.description || '').trim()
  if (description.length < 3) errors.push({ code: 'description' })

  if (!entry.type) errors.push({ code: 'type' })
  if (!entry.category) errors.push({ code: 'category' })
  else {
    const cat = categoryById(entry.category)
    if (!cat) errors.push({ code: 'category' })
    else if (entry.type && cat.type !== entry.type) errors.push({ code: 'categoryType' })
  }

  const gross = Number(entry.grossAmount)
  if (!Number.isFinite(gross) || gross <= 0) errors.push({ code: 'amount' })

  const net = Number(entry.netAmount)
  const tax = Number(entry.taxAmount || 0)
  if (Number.isFinite(net) && Number.isFinite(gross) && Math.abs(grossFrom(net, tax) - gross) > 0.01) {
    errors.push({ code: 'gross' })
  }

  if (!entry.date || Number.isNaN(new Date(entry.date).getTime())) errors.push({ code: 'date' })
  else if (new Date(entry.date).getTime() > Date.now() + 86400000) errors.push({ code: 'futureDate' })

  const period = String(entry.period || '')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) errors.push({ code: 'period' })
  else if (settings.closedThrough && period <= settings.closedThrough) errors.push({ code: 'closed', vars: { period } })

  if (!entry.branchId) errors.push({ code: 'branch' })
  else {
    const branch = branches.find((b) => b.id === entry.branchId)
    if (!branch) errors.push({ code: 'branch' })
    else if (visible && visible.length && !visible.includes(entry.branchId)) errors.push({ code: 'scope' })
    else if (branch.status && branch.status !== 'active') flags.push({ code: 'inactiveLocation', severity: 'high' })
  }

  if (!entry.currency) errors.push({ code: 'currency' })
  else if (!SUPPORTED_CURRENCIES.some((c) => c.id === entry.currency)) errors.push({ code: 'currency' })
  else if (entry.currency !== REFERENCE_CURRENCY && !(Number(entry.fxRate) > 0)) {
    errors.push({ code: 'fx', vars: { cur: entry.currency, base: REFERENCE_CURRENCY } })
  }

  const policy = resolvePolicy(gross, ctx.policies)
  if (Number.isFinite(gross) && gross > 0 && !policy) errors.push({ code: 'policy' })

  // duplicate candidate: same external reference and supplier
  const extRef = String(entry.externalRef || '').trim().toLowerCase()
  if (extRef) {
    const dup = entries.find(
      (e) =>
        String(e.externalRef || '').trim().toLowerCase() === extRef &&
        String(e.supplierRef || '').trim().toLowerCase() === String(entry.supplierRef || '').trim().toLowerCase() &&
        e.status !== 'cancelled' &&
        e.status !== 'rejected',
    )
    if (dup) flags.push({ code: 'duplicate', severity: 'high', vars: { ref: dup.ref } })
  }

  // evidence threshold
  const evidenceNeeded = Number(settings.evidenceThreshold ?? 5000)
  const files = (entry.attachments || []).length
  if (gross >= evidenceNeeded && files === 0) flags.push({ code: 'evidence', severity: 'medium' })

  // unusual amount for the category (3× the median-ish average of same-category records)
  const peers = entries.filter((e) => e.category === entry.category && countsAsActual(e.status))
  if (peers.length >= 3 && Number.isFinite(gross)) {
    const avg = peers.reduce((s, e) => s + Number(e.reportingAmount || e.grossAmount || 0), 0) / peers.length
    if (avg > 0 && Number(entry.reportingAmount || gross) > avg * 3) {
      flags.push({ code: 'unusualAmount', severity: 'low', vars: { avg: Math.round(avg) } })
    }
  }

  // budget breach for expenses
  if (entry.type === 'expense' && Number.isFinite(gross)) {
    const remaining = budgetRemaining(entry, ctx.budgetLines || [], ctx.budgetRevisions || [], entries)
    if (remaining != null && Number(entry.reportingAmount || gross) > remaining) {
      flags.push({ code: 'budget', severity: 'medium', vars: { remaining: Math.round(remaining) } })
    }
  }

  const classification = errors.length ? 'incomplete' : flags.some((f) => f.code === 'duplicate') ? 'duplicate' : flags.length ? 'needsReview' : 'valid'
  return { errors, flags, classification, policy }
}

export function validateOperational(entry, ctx = {}) {
  const errors = []
  const flags = []
  if (!entry.category) errors.push({ code: 'category' })
  if (!String(entry.period || '').match(/^\d{4}-\d{2}$/)) errors.push({ code: 'period' })
  if (!entry.branchId) errors.push({ code: 'branch' })
  else if (ctx.visibleBranchIds && ctx.visibleBranchIds.length && !ctx.visibleBranchIds.includes(entry.branchId)) {
    errors.push({ code: 'scope' })
  }
  if (entry.value == null || entry.value === '' || !Number.isFinite(Number(entry.value))) errors.push({ code: 'value' })
  if (!entry.unit) errors.push({ code: 'unit' })
  const meta = opCategoryById(entry.category)
  if (meta && meta.needsEvidence && !(entry.attachments || []).length) {
    flags.push({ code: 'evidence', severity: 'medium' })
  }
  return { errors, flags }
}

// ── Budget arithmetic ──────────────────────────────────────

export const budgetKey = (period, branchId, category) => `${period}|${branchId}|${category}`

export function approvedRevisionTotal(lineId, revisions) {
  return round2(
    (revisions || [])
      .filter((r) => r.budgetLineId === lineId && r.status === 'approved')
      .reduce((s, r) => s + Number(r.amount || 0), 0),
  )
}

export function budgetFigure(line, revisions, entries) {
  const original = round2(line.amount)
  const approvedRevisions = approvedRevisionTotal(line.id, revisions)
  const pendingRevisions = round2(
    (revisions || [])
      .filter((r) => r.budgetLineId === line.id && r.status === 'pending')
      .reduce((s, r) => s + Number(r.amount || 0), 0),
  )
  const totalBudget = round2(original + approvedRevisions)
  // A reversal is its own document carrying a positive amount, linked to the
  // original through `reversalOf`. The original leaves the actuals by its status;
  // the reversal must leave them too, or reversing an expense would remove the
  // original and add an identical phantom one, leaving the budget untouched.
  const matching = (entries || []).filter(
    (e) =>
      e.period === line.period &&
      e.branchId === line.branchId &&
      e.category === line.category &&
      e.type === 'expense' &&
      !e.reversalOf &&
      e.status !== 'reversed' &&
      e.status !== 'cancelled' &&
      e.status !== 'rejected',
  )
  const pending = round2(matching.filter((e) => countsAsPending(e.status)).reduce((s, e) => s + Number(e.reportingAmount || e.grossAmount || 0), 0))
  const actual = round2(matching.filter((e) => countsAsActual(e.status)).reduce((s, e) => s + Number(e.reportingAmount || e.grossAmount || 0), 0))

  const netActual = actual
  const available = round2(totalBudget - netActual)
  const variance = round2(totalBudget - netActual)
  return {
    original,
    approvedRevisions,
    pendingRevisions,
    totalBudget,
    pending,
    actual: netActual,
    available,
    variance,
    utilization: totalBudget > 0 ? (netActual / totalBudget) * 100 : 0,
    over: available < 0,
  }
}

/** Remaining budget for the line an entry belongs to, or null when no line exists. */
export function budgetRemaining(entry, lines, revisions, entries) {
  const line = (lines || []).find(
    (l) => l.period === entry.period && l.branchId === entry.branchId && l.category === entry.category,
  )
  if (!line) return null
  const fig = budgetFigure(line, revisions, entries || [])
  return fig.available
}

// ── Analytics from workflow records ────────────────────────

export function aggregateBy(entries, keyFn) {
  const map = new Map()
  for (const e of entries) {
    const key = keyFn(e)
    if (!map.has(key)) map.set(key, { key, amount: 0, count: 0 })
    const row = map.get(key)
    row.amount = round2(row.amount + Number(e.reportingAmount || e.grossAmount || 0))
    row.count += 1
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)
}

/**
 * Gross contribution per location: attributable revenue − direct attributable
 * cost. Capex and cash movements are excluded; shared costs are never allocated.
 */
export function contributionRows(entries, branches) {
  const actual = entries.filter((e) => countsAsActual(e.status) && !e.reversalOf)
  const map = new Map()
  const ensure = (id) => {
    if (!map.has(id)) map.set(id, { branchId: id, revenue: 0, directCost: 0, otherCost: 0, capex: 0, count: 0 })
    return map.get(id)
  }
  for (const e of actual) {
    const row = ensure(e.branchId)
    const amount = Number(e.reportingAmount || e.grossAmount || 0)
    const cat = categoryById(e.category)
    row.count += 1
    if (e.type === 'revenue') row.revenue = round2(row.revenue + amount)
    else if (e.type === 'expense') {
      if (cat && cat.direct) row.directCost = round2(row.directCost + amount)
      else row.otherCost = round2(row.otherCost + amount)
    } else if (e.type === 'capex') row.capex = round2(row.capex + amount)
  }
  return [...map.values()]
    .map((r) => {
      const branch = (branches || []).find((b) => b.id === r.branchId)
      const contribution = round2(r.revenue - r.directCost)
      return {
        ...r,
        nameEn: branch?.nameEn || r.branchId,
        nameAr: branch?.nameAr || branch?.nameEn || r.branchId,
        govEn: branch?.govEn || '',
        govAr: branch?.govAr || '',
        contribution,
        margin: r.revenue > 0 ? (contribution / r.revenue) * 100 : null,
      }
    })
    .sort((a, b) => b.contribution - a.contribution)
}

export function agingRows(entries) {
  const now = Date.now()
  return entries
    .filter((e) => countsAsPending(e.status))
    .map((e) => ({
      ...e,
      days: Math.max(0, Math.round((now - new Date(e.submittedAt || e.createdAt || now).getTime()) / 86400000)),
    }))
    .sort((a, b) => b.days - a.days)
}

/**
 * Deterministic data-quality findings. Each issue carries severity, the record
 * it belongs to, an owner and what would resolve it.
 */
export function qualityIssues(entries, ctx = {}) {
  const out = []
  const branches = ctx.branches || []
  const settings = ctx.settings || {}
  const seenRefs = new Map()

  for (const e of entries) {
    if (e.status === 'cancelled') continue
    const push = (issue, severity, extra = {}) =>
      out.push({
        id: `${e.id}:${issue}`,
        issue,
        severity,
        entryId: e.id,
        ref: e.ref,
        branchId: e.branchId,
        ownerId: e.createdBy,
        ownerEn: e.createdByNameEn || '',
        ownerAr: e.createdByNameAr || '',
        detectedAt: e.createdAt,
        status: e.status,
        ...extra,
      })

    const v = validateEntry(e, { ...ctx, entries })
    v.errors.forEach((err) => {
      if (err.code === 'closed') push('closed', 'high')
      else push('missing', 'high', { code: err.code })
    })
    v.flags.forEach((f) => {
      if (f.code === 'duplicate') push('duplicate', 'high', { vars: f.vars })
      else if (f.code === 'evidence') push('evidence', 'medium')
      else if (f.code === 'budget') push('budget', 'medium', { vars: f.vars })
      else if (f.code === 'inactiveLocation') push('inactive', 'high')
      else if (f.code === 'unusualAmount') push('amount', 'low', { vars: f.vars })
    })

    if (settings.closedThrough && e.period <= settings.closedThrough && e.status !== 'posted') {
      push('stale', 'medium')
    }
    if (!categoryById(e.category)) push('unmapped', 'high')
    const key = String(e.externalRef || '').trim().toLowerCase()
    if (key) {
      if (seenRefs.has(key)) push('duplicate', 'high', { vars: { ref: seenRefs.get(key) } })
      else seenRefs.set(key, e.ref)
    }
    void branches
  }

  const order = { high: 0, medium: 1, low: 2 }
  return out.sort((a, b) => order[a.severity] - order[b.severity])
}

export function qualityScore(entries, ctx) {
  const relevant = (entries || []).filter((e) => e.status !== 'cancelled')
  if (!relevant.length) return { clean: 0, total: 0, pct: null }
  const dirty = new Set(qualityIssues(relevant, ctx).map((i) => i.entryId))
  const clean = relevant.length - dirty.size
  return { clean, total: relevant.length, pct: (clean / relevant.length) * 100 }
}

// ── CSV import ─────────────────────────────────────────────

export const IMPORT_FIELDS = [
  { id: 'date', labelKey: 'fc.f.date', required: true },
  { id: 'period', labelKey: 'fc.f.period', required: true },
  { id: 'type', labelKey: 'fc.f.type', required: true },
  { id: 'category', labelKey: 'fc.f.category', required: true },
  { id: 'branch', labelKey: 'fc.f.branch', required: true },
  { id: 'description', labelKey: 'fc.f.description', required: true },
  { id: 'net', labelKey: 'fc.f.net', required: true },
  { id: 'tax', labelKey: 'fc.f.tax', required: false },
  { id: 'gross', labelKey: 'fc.f.gross', required: false },
  { id: 'currency', labelKey: 'fc.f.currency', required: false },
  { id: 'externalRef', labelKey: 'fc.f.externalRef', required: false },
  { id: 'supplierRef', labelKey: 'fc.f.supplierRef', required: false },
]

const HEADER_ALIASES = {
  date: ['date', 'transaction date', 'txn date'],
  period: ['period', 'reporting period', 'month'],
  type: ['type', 'entry type'],
  category: ['category', 'expense category', 'revenue category'],
  branch: ['branch', 'branch code', 'location', 'location code', 'code'],
  description: ['description', 'narration', 'details'],
  net: ['net', 'net amount', 'amount'],
  tax: ['tax', 'tax amount', 'vat'],
  gross: ['gross', 'gross amount', 'total'],
  currency: ['currency', 'ccy'],
  externalRef: ['external ref', 'invoice', 'invoice number', 'external reference', 'reference'],
  supplierRef: ['supplier', 'supplier ref', 'vendor', 'supplier reference'],
}

/** Minimal RFC-4180-ish parser: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text) {
  const src = String(text || '').replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i += 1
        } else quoted = false
      } else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch !== '\r') field += ch
  }
  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''))
}

export function detectMapping(headers) {
  const map = {}
  const norm = (headers || []).map((h) => String(h || '').trim().toLowerCase())
  for (const field of IMPORT_FIELDS) {
    const aliases = HEADER_ALIASES[field.id] || [field.id.toLowerCase()]
    const idx = norm.findIndex((h) => aliases.includes(h))
    map[field.id] = idx >= 0 ? idx : null
  }
  return map
}

/**
 * Turn parsed rows + a mapping into candidate entries. Nothing is written here;
 * the screen previews the result and the provider writes only the valid ones.
 */
export function mapRows(rows, mapping, ctx = {}) {
  const branches = ctx.branches || []
  const body = rows.slice(1)
  const findBranch = (raw) => {
    const needle = String(raw || '').trim().toLowerCase()
    if (!needle) return null
    return (
      branches.find((b) => String(b.code || '').toLowerCase() === needle) ||
      branches.find((b) => String(b.nameEn || '').toLowerCase() === needle) ||
      branches.find((b) => String(b.nameAr || '').toLowerCase() === needle) ||
      null
    )
  }
  return body.map((cells, index) => {
    const get = (field) => {
      const idx = mapping[field]
      return idx == null || idx < 0 ? '' : String(cells[idx] ?? '').trim()
    }
    const branch = findBranch(get('branch'))
    const typeRaw = get('type').toLowerCase()
    const type =
      ENTRY_TYPES.find((t) => t.id === typeRaw)?.id ||
      (['expense', 'revenue', 'cash', 'capex'].includes(typeRaw) ? typeRaw : 'expense')
    const categoryRaw = get('category').toLowerCase()
    const cat =
      CATEGORIES.find((c) => c.id.toLowerCase() === categoryRaw) ||
      CATEGORIES.find((c) => c.labelKey.split('.').pop().toLowerCase() === categoryRaw) ||
      null
    const net = Number(String(get('net')).replace(/[^0-9.-]/g, ''))
    const tax = Number(String(get('tax')).replace(/[^0-9.-]/g, '')) || 0
    const grossRaw = Number(String(get('gross')).replace(/[^0-9.-]/g, ''))
    const draft = {
      rowNumber: index + 2,
      type,
      category: cat ? cat.id : '',
      branchId: branch ? branch.id : '',
      description: get('description'),
      date: get('date'),
      period: get('period'),
      netAmount: round2(net),
      taxAmount: round2(tax),
      grossAmount: round2(Number.isFinite(grossRaw) && grossRaw > 0 ? grossRaw : net + tax),
      currency: (get('currency') || REFERENCE_CURRENCY).toUpperCase(),
      externalRef: get('externalRef'),
      supplierRef: get('supplierRef'),
    }
    const errors = []
    if (!draft.branchId) errors.push({ code: 'branch' })
    if (!draft.category) errors.push({ code: 'category' })
    if (!Number.isFinite(net) || net <= 0) errors.push({ code: 'amount' })
    if (!/^\d{4}-\d{2}$/.test(draft.period)) errors.push({ code: 'period' })
    if (cat && cat.type !== type) draft.type = cat.type
    if (draft.currency !== REFERENCE_CURRENCY) draft.fxRate = rateFor(draft.currency)
    return { draft, errors, duplicateOf: ctx.duplicates?.[draft.externalRef] || null }
  })
}

export function csvFor(rows, columns) {
  const head = columns.map((c) => c.label).join(',')
  const body = rows
    .map((r) =>
      columns
        .map((c) => {
          const v = r[c.id] == null ? '' : String(r[c.id])
          return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
        })
        .join(','),
    )
    .join('\n')
  return `${head}\n${body}`
}
