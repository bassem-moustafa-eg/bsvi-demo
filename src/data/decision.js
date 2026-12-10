/**
 * Advanced intelligence layer — pure logic, no UI, no data access.
 *
 * Four capabilities live here and are shared by the screens, so one definition
 * serves every surface:
 *   1. Decision register (evidence → options → decision → action → measurement).
 *   2. Opportunity detection derived from reported figures, each with its own
 *      documented formula and assumptions — an ESTIMATE, never a realised gain.
 *   3. Comparability-aware benchmarking (peers, not a flat ranking).
 *   4. Deterministic scenario projection over the same analytics engine.
 *
 * Nothing in this file writes. Nothing in this file guesses a number: every
 * output is arithmetic over rows that were actually reported.
 */

import { TOLERANCE } from './analytics'

export const todayIso = () => new Date().toISOString().slice(0, 10)

export const DECISION_COLLECTION = 'decision_briefs'
export const OPPORTUNITY_COLLECTION = 'opportunity_actions'
export const SCENARIO_COLLECTION = 'scenario_models'

export const OPEN_DECISION_STATUSES = ['draft', 'evidence', 'proposed', 'approved', 'implementing']

export const DECISION_STATUSES = [
  { id: 'draft', tone: 'neutral' },
  { id: 'evidence', tone: 'info' },
  { id: 'proposed', tone: 'teal' },
  { id: 'approved', tone: 'pos' },
  { id: 'implementing', tone: 'info' },
  { id: 'measured', tone: 'pos' },
  { id: 'closed', tone: 'neutral' },
  { id: 'rejected', tone: 'neg' },
  { id: 'cancelled', tone: 'neutral' },
]

export const decisionStatusMeta = (id) =>
  DECISION_STATUSES.find((s) => s.id === id) || DECISION_STATUSES[0]

export const DECISION_PRIORITIES = ['high', 'medium', 'low']

const APPROVE_PERMS = ['decisions.approve']
const EDIT_PERMS = ['decisions.edit', 'decisions.assign']

/**
 * The decision lifecycle. Approval is the wall: the person who proposed a
 * decision cannot be the person who approves it, and a decision cannot be
 * marked measured without recording what actually happened.
 */
export const DECISION_TRANSITIONS = [
  { id: 'gather', from: ['draft'], to: 'evidence', need: 'evidence', perms: EDIT_PERMS, creatorOk: true },
  { id: 'propose', from: ['draft', 'evidence'], to: 'proposed', need: 'proposal', perms: EDIT_PERMS, creatorOk: true },
  { id: 'approve', from: ['proposed'], to: 'approved', notCreator: true, perms: APPROVE_PERMS, note: 'optional' },
  { id: 'reject', from: ['proposed'], to: 'rejected', notCreator: true, perms: APPROVE_PERMS, note: 'required' },
  { id: 'implement', from: ['approved'], to: 'implementing', perms: EDIT_PERMS, ownerOk: true, note: 'optional' },
  { id: 'measure', from: ['implementing'], to: 'measured', need: 'measurement', perms: EDIT_PERMS, ownerOk: true, note: 'optional' },
  { id: 'close', from: ['measured'], to: 'closed', perms: APPROVE_PERMS, note: 'optional' },
  { id: 'cancel', from: ['draft', 'evidence', 'proposed'], to: 'cancelled', perms: EDIT_PERMS, note: 'required' },
]

export const decisionTransition = (id) => DECISION_TRANSITIONS.find((tr) => tr.id === id) || null

/** Which fields the evidence gate requires before a decision may leave draft. */
export function decisionGaps(decision) {
  if (!decision) return ['problem']
  const gaps = []
  if (!String(decision.problemEn || decision.problemAr || '').trim()) gaps.push('problem')
  if (!(decision.facts || []).some((f) => String(f.textEn || f.textAr || f.text || '').trim())) gaps.push('facts')
  if (!String(decision.objectiveEn || decision.objectiveAr || '').trim()) gaps.push('objective')
  if (!String(decision.ownerId || '').trim()) gaps.push('owner')
  if (!String(decision.measureEn || decision.measureAr || '').trim()) gaps.push('measure')
  if (!(decision.options || []).some((o) => String(o.titleEn || o.titleAr || '').trim())) gaps.push('options')
  if (!String(decision.chosenOptionId || '').trim()) gaps.push('chosen')
  if (!String(decision.reviewDate || '').trim()) gaps.push('reviewDate')
  return gaps
}

export function decisionActions(decision, me, can) {
  if (!decision || !me) return []
  const isCreator = decision.createdBy === me.id
  const isOwner = decision.ownerId === me.id
  return DECISION_TRANSITIONS.filter((tr) => {
    if (!tr.from.includes(decision.status)) return false
    if (tr.notCreator && isCreator) return false
    const ownAuthority = (tr.creatorOk && isCreator) || (tr.ownerOk && isOwner)
    if (tr.perms && !ownAuthority && !tr.perms.some((p) => can(p))) return false
    if (tr.need === 'evidence' && decisionGaps(decision).length) return false
    if (tr.need === 'proposal') {
      const gaps = decisionGaps(decision).filter((g) => g !== 'facts')
      if (gaps.length) return false
    }
    if (tr.need === 'measurement') {
      if (!String(decision.actualOutcomeEn || decision.actualOutcomeAr || '').trim()) return false
      if (!Number.isFinite(+decision.actualValue)) return false
    }
    return true
  })
}

export function decisionSummary(list) {
  const rows = list || []
  return {
    total: rows.length,
    open: rows.filter((d) => OPEN_DECISION_STATUSES.includes(d.status)).length,
    awaiting: rows.filter((d) => d.status === 'proposed').length,
    implementing: rows.filter((d) => d.status === 'implementing').length,
    measured: rows.filter((d) => d.status === 'measured' || d.status === 'closed').length,
  }
}

/** Difference between the measured result and the target the decision promised. */
export function decisionOutcome(decision) {
  const target = Number(decision.targetValue)
  const actual = Number(decision.actualValue)
  if (!Number.isFinite(target) || !Number.isFinite(actual)) return null
  const abs = actual - target
  const pct = target !== 0 ? (abs / Math.abs(target)) * 100 : null
  return { target, actual, abs, pct, met: abs >= 0 }
}

// ── Root cause: variance decomposition ──────────────────────
/**
 * Δ profit is decomposed exactly into its three arithmetic parts, so the
 * explanation reconciles to the reported movement with no residual. This is a
 * FACT decomposition — it says what moved, never why.
 */
export function decompose(current, previous) {
  const c = current || {}
  const p = previous || {}
  const revenueEffect = (+c.revenue || 0) - (+p.revenue || 0)
  const directEffect = -((+c.directCost || 0) - (+p.directCost || 0))
  const opexEffect = -((+c.opex || 0) - (+p.opex || 0))
  const total = revenueEffect + directEffect + opexEffect
  const reported = (+c.profit || 0) - (+p.profit || 0)
  return {
    revenueEffect,
    directEffect,
    opexEffect,
    total,
    reported,
    reconciles: Math.abs(total - reported) < 0.5,
  }
}

/**
 * Signals that accompany a movement. Each one is computed, each one is a
 * POSSIBLE driver candidate — a correlation to investigate, never a cause.
 */
export function driverSignals(current, previous) {
  const c = current || {}
  const p = previous || {}
  if (!p.rows) return []
  const out = []
  const push = (id, value, unit) => out.push({ id, value, unit })
  if (c.rows && p.rows) {
    if (Math.abs(c.opexRatio - p.opexRatio) >= 0.5) push('opexRatio', c.opexRatio - p.opexRatio, 'pp')
    if (Math.abs(c.directRatio - p.directRatio) >= 0.5) push('directRatio', c.directRatio - p.directRatio, 'pp')
    if (p.collectionRate > 0 && c.collectionRate - p.collectionRate <= -0.5) push('collection', c.collectionRate - p.collectionRate, 'pp')
    if (c.par30 - p.par30 >= 0.5) push('par', c.par30 - p.par30, 'pp')
    if (p.portfolio > 0) {
      const growth = ((c.portfolio - p.portfolio) / p.portfolio) * 100
      if (Math.abs(growth) >= 3) push('portfolio', growth, 'pct')
    }
    if (p.clients > 0) {
      const growth = ((c.clients - p.clients) / p.clients) * 100
      if (Math.abs(growth) >= 3) push('clients', growth, 'pct')
    }
    if (p.revenue > 0) {
      const growth = ((c.revenue - p.revenue) / p.revenue) * 100
      if (Math.abs(growth) >= 3) push('revenue', growth, 'pct')
    }
  }
  return out
}

// ── Opportunity detection ───────────────────────────────────
const finite = (v) => Number.isFinite(+v)

/**
 * Opportunities derived from the reported period. Each carries its formula and
 * assumptions so nobody can mistake the arithmetic for a promise.
 *
 * Impact formulas:
 *   margin      gap-to-group-margin × own revenue
 *   opex        excess operating-cost ratio × own revenue
 *   loss        distance to break-even (the loss itself)
 *   recovery    revenue lost against the previous period × own margin
 *   par         no monetary estimate — recovery of a ratio, asserted not sized
 */
export function deriveOpportunities(rows, group, opts = {}) {
  const month = opts.month || ''
  const tol = { ...TOLERANCE, ...(opts.tolerances || {}) }
  const prevRows = opts.prevRows || []
  const out = []
  if (!group || !group.rows) return out

  for (const b of rows || []) {
    if (!b.hasData) continue
    const base = { branchId: b.id, nameEn: b.nameEn, nameAr: b.nameAr, month }

    const gap = group.margin - b.margin
    if (gap >= 3) {
      out.push({
        ...base,
        id: `opp:margin:${b.id}:${month}`,
        kind: 'margin',
        priority: gap >= 10 ? 'high' : 'medium',
        impact: (gap / 100) * b.revenue,
        impactUnit: 'money',
        formula: 'margin',
        assumptions: ['marginTowardGroup'],
        evidence: [
          { key: 'branchMargin', value: b.margin, unit: 'pct' },
          { key: 'groupMargin', value: group.margin, unit: 'pct' },
          { key: 'revenue', value: b.revenue, unit: 'money' },
        ],
      })
    }

    const opexGap = b.opexRatio - group.opexRatio
    if (opexGap >= 3) {
      out.push({
        ...base,
        id: `opp:opex:${b.id}:${month}`,
        kind: 'opex',
        priority: opexGap >= 8 ? 'high' : 'medium',
        impact: (opexGap / 100) * b.revenue,
        impactUnit: 'money',
        formula: 'opex',
        assumptions: ['opexTowardGroup'],
        evidence: [
          { key: 'branchOpexRatio', value: b.opexRatio, unit: 'pct' },
          { key: 'groupOpexRatio', value: group.opexRatio, unit: 'pct' },
          { key: 'revenue', value: b.revenue, unit: 'money' },
        ],
      })
    }

    if (b.profit < 0) {
      out.push({
        ...base,
        id: `opp:loss:${b.id}:${month}`,
        kind: 'loss',
        priority: 'high',
        impact: Math.abs(b.profit),
        impactUnit: 'money',
        formula: 'loss',
        assumptions: ['breakEvenOnly'],
        evidence: [
          { key: 'profit', value: b.profit, unit: 'money' },
          { key: 'margin', value: b.margin, unit: 'pct' },
          { key: 'revenue', value: b.revenue, unit: 'money' },
        ],
      })
    }

    const before = prevRows.find((r) => r.id === b.id)
    if (before && before.hasData && before.revenue > 0) {
      const lost = before.revenue - b.revenue
      const growth = (lost / before.revenue) * 100
      if (growth >= 8 && b.margin > 0) {
        out.push({
          ...base,
          id: `opp:recovery:${b.id}:${month}`,
          kind: 'recovery',
          priority: growth >= 15 ? 'high' : 'medium',
          impact: lost * (b.margin / 100),
          impactUnit: 'money',
          formula: 'recovery',
          assumptions: ['previousMix', 'currentMargin'],
          evidence: [
            { key: 'previousRevenue', value: before.revenue, unit: 'money' },
            { key: 'currentRevenue', value: b.revenue, unit: 'money' },
            { key: 'margin', value: b.margin, unit: 'pct' },
          ],
        })
      }
    }

    if (b.par30 > tol.par) {
      out.push({
        ...base,
        id: `opp:par:${b.id}:${month}`,
        kind: 'par',
        priority: b.par30 > tol.par * 1.5 ? 'high' : 'medium',
        impact: null,
        impactUnit: 'ratio',
        formula: 'par',
        assumptions: ['ratioTargetOnly'],
        evidence: [
          { key: 'par', value: b.par30, unit: 'pct' },
          { key: 'threshold', value: tol.par, unit: 'pct' },
          { key: 'portfolio', value: b.portfolio, unit: 'money' },
        ],
      })
    }
  }

  const order = { high: 0, medium: 1, low: 2 }
  return out.sort((a, b2) => {
    const p = order[a.priority] - order[b2.priority]
    if (p !== 0) return p
    return (b2.impact || 0) - (a.impact || 0)
  })
}

export function opportunityTotal(list) {
  return (list || []).reduce((sum, o) => sum + (finite(o.impact) ? +o.impact : 0), 0)
}

export const OPPORTUNITY_STATUSES = [
  { id: 'open', tone: 'info' },
  { id: 'reviewing', tone: 'teal' },
  { id: 'accepted', tone: 'pos' },
  { id: 'actioned', tone: 'info' },
  { id: 'measured', tone: 'pos' },
  { id: 'declined', tone: 'neutral' },
]

export const opportunityStatusMeta = (id) =>
  OPPORTUNITY_STATUSES.find((s) => s.id === id) || OPPORTUNITY_STATUSES[0]

// ── Benchmarking with comparability ─────────────────────────
const median = (values) => {
  const list = values.filter((v) => finite(v)).map(Number).sort((a, b) => a - b)
  if (!list.length) return null
  const mid = Math.floor(list.length / 2)
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2
}

/** Per-staff portfolio — the size measure two locations are compared on. */
export const portfolioPerStaff = (b) =>
  b && b.staff > 0 ? (+b.portfolio || 0) / b.staff : 0

/**
 * Two locations are only comparable when they carry a similar book per person
 * and a similar age. Everything else is a ranking of incomparable things.
 */
export function comparability(a, b) {
  if (!a || !b) return { ok: false, reason: 'missing' }
  const pa = portfolioPerStaff(a)
  const pb = portfolioPerStaff(b)
  if (!pa || !pb) return { ok: false, reason: 'staff' }
  const ratio = Math.max(pa, pb) / Math.min(pa, pb)
  if (ratio > 1.6) return { ok: false, reason: 'size' }
  if (Math.abs((+a.since || 0) - (+b.since || 0)) > 6) return { ok: false, reason: 'age' }
  return { ok: true, reason: '' }
}

const BENCH_METRICS = ['margin', 'collectionRate', 'par30', 'costPerClient', 'profitPerClient']

export function benchmarkRows(rows) {
  const list = (rows || []).filter((r) => r.hasData)
  return list.map((row) => {
    const peers = list.filter((other) => other.id !== row.id && comparability(row, other).ok)
    const peerMedians = {}
    for (const key of BENCH_METRICS) {
      peerMedians[key] = median(peers.map((p) => p[key]))
    }
    const gaps = {}
    for (const key of BENCH_METRICS) {
      const m = peerMedians[key]
      gaps[key] = m == null ? null : row[key] - m
    }
    return {
      ...row,
      peers: peers.map((p) => p.id),
      peerCount: peers.length,
      peerMedians,
      gaps,
      insufficient: peers.length < 2,
      bestPractice:
        peers.length >= 3 && peerMedians.margin != null && row.margin >= peerMedians.margin + 3,
      lowPar: peers.length >= 3 && peerMedians.par30 != null && row.par30 <= peerMedians.par30 - 1,
    }
  })
}

// ── Scenario projection ─────────────────────────────────────
export const SCENARIO_LIMITS = { revenuePct: 40, costPct: 40, volumePct: 40, staffPct: 40 }

/** Share of operating cost assumed to move with headcount. Documented, editable in copy. */
export const STAFF_OPEX_SHARE = 0.6

const clampNum = (v, limit) => {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.max(-limit, Math.min(limit, n))
}

export function normaliseInputs(raw) {
  const src = raw || {}
  return {
    revenuePct: clampNum(src.revenuePct, SCENARIO_LIMITS.revenuePct),
    costPct: clampNum(src.costPct, SCENARIO_LIMITS.costPct),
    volumePct: clampNum(src.volumePct, SCENARIO_LIMITS.volumePct),
    staffPct: clampNum(src.staffPct, SCENARIO_LIMITS.staffPct),
  }
}

export const SCENARIO_ASSUMPTIONS = ['volumeScalesDirect', 'staffShareOpex', 'noElasticity', 'noAllocations']

/**
 * Project a period from a baseline using the same fields the analytics engine
 * reports. Deterministic arithmetic only: the output is arithmetic, not a
 * forecast model, and it never touches a stored record.
 */
export function projectScenario(baseline, inputs) {
  const i = normaliseInputs(inputs)
  if (!baseline || !finite(baseline.revenue)) return null
  const volume = 1 + i.volumePct / 100
  const revenue = (+baseline.revenue || 0) * (1 + i.revenuePct / 100) * volume
  const directCost = (+baseline.directCost || 0) * (1 + i.costPct / 100) * volume
  const staffFactor = 1 + i.staffPct / 100
  const opex = (+baseline.opex || 0) * (1 + i.costPct / 100) * (1 + (staffFactor - 1) * STAFF_OPEX_SHARE)
  const cost = directCost + opex
  const profit = revenue - cost
  const cmRatio = revenue > 0 ? (revenue - directCost) / revenue : 0
  const breakEvenRevenue = cmRatio > 0 ? opex / cmRatio : null
  return {
    inputs: i,
    revenue,
    directCost,
    opex,
    cost,
    profit,
    margin: revenue > 0 ? (profit / revenue) * 100 : 0,
    cmRatio: cmRatio * 100,
    breakEvenRevenue,
    deltaProfit: profit - (+baseline.profit || 0),
    baselineProfit: +baseline.profit || 0,
  }
}

/** ±5pp revenue sensitivity, keeping the other inputs as entered. */
export function scenarioSensitivity(baseline, inputs) {
  const base = normaliseInputs(inputs)
  return [-5, -2, 0, 2, 5].map((step) => {
    const projection = projectScenario(baseline, { ...base, revenuePct: base.revenuePct + step })
    return {
      step,
      revenuePct: base.revenuePct + step,
      profit: projection ? projection.profit : 0,
      margin: projection ? projection.margin : 0,
    }
  })
}
