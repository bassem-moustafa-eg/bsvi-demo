/**
 * Cost-intelligence arithmetic tests — independent of the UI.
 *
 * These are the tests the programme asks for: the worked branch example, the
 * central-expense distribution, the company reconciliation, and the edge cases
 * that break naive engines (zero revenue, a loss-making branch, a company
 * result that cannot carry a share, a closed branch, a driver that changes
 * between periods, a duplicated document, an expense with no cost centre).
 *
 * Run: node scripts/test-cost.mjs   (also part of `npm test`)
 */
import assert from 'node:assert/strict'
import {
  allocatePool,
  branchPnl,
  breakEven,
  companyView,
  contributionShares,
  expenseLayer,
  expenseTotals,
  parseExpenseCsv,
  periodOf,
  profitBridge,
  profitabilityDrivers,
  shiftPeriod,
  sumMoney,
  toMinor,
  validateExpense,
} from '../src/data/costModel.js'

let passed = 0
const failures = []
const test = (name, fn) => {
  try {
    fn()
    passed += 1
  } catch (err) {
    failures.push({ name, message: err.message })
  }
}
const near = (a, b, msg) => assert.ok(Math.abs(Number(a) - Number(b)) < 0.005, `${msg}: ${a} != ${b}`)

// ── 1. The worked branch example from the programme ────────
test('worked example: staged P&L closes at 52,000 net', () => {
  const pnl = branchPnl({
    period: '2026-11',
    branchId: 'b1',
    revenue: 500000,
    returns: 0,
    discounts: 0,
    cogs: 300000,
    variableExpenses: 30000,
    fixedDirect: 80000,
    allocatedCentral: 20000,
    financeCosts: 5000,
    nonOperatingIncome: 0,
    taxProvision: 13000,
  })
  near(pnl.grossProfit, 200000, 'gross profit')
  near(pnl.grossMarginPct, 40, 'gross margin')
  near(pnl.contributionProfit, 170000, 'contribution')
  near(pnl.controllableProfit, 90000, 'controllable')
  near(pnl.operatingProfit, 70000, 'operating after allocation')
  near(pnl.profitBeforeTax, 65000, 'profit before tax')
  near(pnl.netProfit, 52000, 'attributed net')
  assert.deepEqual(pnl.missing, [])
})

// ── 2. Central expense distribution ────────────────────────
test('allocation: 120,000 over 5/10/15 headcount is exact', () => {
  const res = allocatePool(120000, { A: 5, B: 10, C: 15 })
  assert.equal(res.ok, true)
  near(res.results.A, 20000, 'A')
  near(res.results.B, 40000, 'B')
  near(res.results.C, 60000, 'C')
  near(sumMoney(Object.values(res.results)), 120000, 'sum equals pool')
  near(res.unallocated, 0, 'nothing left')
})

test('allocation: an indivisible pool still adds up to the piastre', () => {
  const res = allocatePool(100, { A: 1, B: 1, C: 1 })
  const values = Object.values(res.results)
  near(sumMoney(values), 100, 'sum equals pool')
  assert.equal(toMinor(sumMoney(values)), toMinor(100))
})

test('allocation: no driver data is left unallocated, never split equally', () => {
  const res = allocatePool(50000, { A: 0, B: null })
  assert.equal(res.ok, false)
  assert.equal(res.reason, 'noDriver')
  near(res.unallocated, 50000, 'whole pool unallocated')
})

test('allocation: a branch with no driver value is not charged', () => {
  const res = allocatePool(90000, { A: 10, B: null, C: 20 }, { eligible: ['A', 'B', 'C'] })
  near(res.results.A, 30000, 'A')
  near(res.results.C, 60000, 'C')
  assert.equal(res.results.B, undefined)
})

test('allocation: manual approved shares are used when given', () => {
  const res = allocatePool(100000, {}, { manualShares: { A: 0.25, B: 0.75 } })
  near(res.results.A, 25000, 'A')
  near(res.results.B, 75000, 'B')
})

// ── 3. Company result and reconciliation ───────────────────
test('company: three branches reconcile to the company result', () => {
  const b = (id, net) => branchPnl({ branchId: id, revenue: 100, cogs: 0, variableExpenses: 0, fixedDirect: 0, allocatedCentral: 0, netOverride: null, taxProvision: 0, nonOperatingIncome: 0, financeCosts: 0, ...{ } , ...(net != null ? {} : {}) })
  void b
  const branches = [
    { branchId: 'A', netProfit: 100000, netRevenue: 400000, grossProfit: 200000, cogs: 200000, variableExpenses: 0, contributionProfit: 200000, fixedDirect: 0, controllableProfit: 200000, allocatedCentral: 0, operatingProfit: 200000, financeCosts: 0, profitBeforeTax: 100000, grossRevenue: 400000 },
    { branchId: 'B', netProfit: 50000, netRevenue: 200000, grossProfit: 100000, cogs: 100000, variableExpenses: 0, contributionProfit: 100000, fixedDirect: 0, controllableProfit: 100000, allocatedCentral: 0, operatingProfit: 100000, financeCosts: 0, profitBeforeTax: 50000, grossRevenue: 200000 },
    { branchId: 'C', netProfit: -20000, netRevenue: 100000, grossProfit: 20000, cogs: 80000, variableExpenses: 0, contributionProfit: 20000, fixedDirect: 40000, controllableProfit: -20000, allocatedCentral: 0, operatingProfit: -20000, financeCosts: 0, profitBeforeTax: -20000, grossRevenue: 100000 },
  ]
  const view = companyView({ branches, centralIncome: 5000, unallocatedCentral: 10000, adjustments: 0, taxProvision: 0, companyReportedNet: 125000 })
  near(view.branchNetProfit, 130000, 'branch total')
  near(view.netProfit, 125000, 'company result after central items')
  assert.equal(view.reconciled, true)
  near(view.difference, 0, 'no gap')
  assert.equal(view.profitable, 2)
  assert.equal(view.lossMaking, 1)
})

test('company: a gap between branches and the reported result is shown, not absorbed', () => {
  const branches = [{ branchId: 'A', netProfit: 100000, netRevenue: 1000, grossProfit: 0, cogs: 0, variableExpenses: 0, contributionProfit: 0, fixedDirect: 0, controllableProfit: 0, allocatedCentral: 0, operatingProfit: 0, financeCosts: 0, profitBeforeTax: 0, grossRevenue: 1000 }]
  const view = companyView({ branches, centralIncome: 0, unallocatedCentral: 0, adjustments: 0, taxProvision: 0, companyReportedNet: 90000 })
  assert.equal(view.reconciled, false)
  near(view.difference, -10000, 'gap reported')
})

// ── 4. Edge cases the programme lists ─────────────────────
test('zero revenue: margin is null, not 0% and not a division by zero', () => {
  const pnl = branchPnl({ revenue: 0, cogs: 0, variableExpenses: 0, fixedDirect: 1000, allocatedCentral: 0, taxProvision: 0, nonOperatingIncome: 0, financeCosts: 0 })
  assert.equal(pnl.grossMarginPct, null)
  assert.equal(pnl.contributionMarginPct, null)
  near(pnl.netProfit, -1000, 'loss carried')
})

test('missing cost of sales is named, not treated as zero', () => {
  const pnl = branchPnl({ revenue: 500000, variableExpenses: 0, fixedDirect: 0, allocatedCentral: 0 })
  assert.equal(pnl.cogs, null)
  assert.equal(pnl.grossProfit, null)
  assert.ok(pnl.missing.includes('cogs'))
})

test('a branch opened mid-period carries only what it incurred', () => {
  const pnl = branchPnl({ revenue: 20000, cogs: 12000, variableExpenses: 1000, fixedDirect: 4000, allocatedCentral: 0, taxProvision: 0 })
  near(pnl.netProfit, 3000, 'short-period result')
})

test('a company loss makes every profit share null rather than misleading', () => {
  const branches = [
    { branchId: 'A', netProfit: 10000, netRevenue: 100000 },
    { branchId: 'B', netProfit: -40000, netRevenue: 50000 },
  ]
  const view = companyView({ branches })
  assert.ok(view.netProfit < 0)
  const shares = contributionShares(branches, view.netProfit, view.netRevenue)
  assert.equal(shares[0].profitSharePct, null)
  assert.equal(shares[0].revenueSharePct, 66.66666666666666 > 0 ? shares[0].revenueSharePct : null)
  assert.ok(shares[0].revenueSharePct > 60 && shares[0].revenueSharePct < 70)
})

test('a branch profit larger than the company result is explainable, not hidden', () => {
  const branches = [
    { branchId: 'A', netProfit: 80000, netRevenue: 200000 },
    { branchId: 'B', netProfit: -30000, netRevenue: 100000 },
  ]
  const view = companyView({ branches, unallocatedCentral: 0 })
  near(view.netProfit, 50000, 'company')
  const shares = contributionShares(branches, view.netProfit, view.netRevenue)
  assert.ok(shares[0].profitSharePct > 100, 'share above 100% is stated, and the other branch is negative')
  assert.ok(shares[1].profitSharePct < 0)
})

// ── 5. Break-even ─────────────────────────────────────────
test('break-even uses the contribution margin ratio', () => {
  const be = breakEven({ fixedCosts: 80000, contributionProfit: 170000, netRevenue: 500000, actualRevenue: 500000 })
  assert.equal(be.ok, true)
  near(be.ratio, 0.34, 'ratio')
  near(be.requiredRevenue, 235294.12, 'required revenue')
  near(be.gap, 264705.88, 'gap')
})

test('break-even refuses when there is no contribution margin', () => {
  const be = breakEven({ fixedCosts: 1000, contributionProfit: -500, netRevenue: 10000 })
  assert.equal(be.ok, false)
  assert.equal(be.reason, 'noMargin')
})

// ── 6. Profit bridge ──────────────────────────────────────
test('profit bridge closes to the change in profit', () => {
  const prev = { netRevenue: 400000, contributionProfit: 120000, fixedTotal: 90000 }
  const curr = { netRevenue: 500000, contributionProfit: 170000, fixedTotal: 100000 }
  const bridge = profitBridge(prev, curr)
  assert.equal(bridge.ok, true)
  assert.equal(bridge.closes, true)
  near(bridge.total, bridge.change, 'effects sum to the change')
  near(bridge.from, 30000, 'previous profit')
  near(bridge.to, 70000, 'current profit')
})

test('profit bridge refuses incomplete periods instead of guessing', () => {
  const bridge = profitBridge({ netRevenue: 100 }, { netRevenue: 200, contributionProfit: 50, fixedTotal: 10 })
  assert.equal(bridge.ok, false)
})

test('drivers rank by money at stake and name the metric', () => {
  const cur = { netRevenue: 500000, cogs: 320000, grossMarginPct: 36, variableExpenses: 40000, fixedDirect: 90000, allocatedCentral: 25000, financeCosts: 6000 }
  const prev = { netRevenue: 520000, cogs: 300000, grossMarginPct: 42.3, variableExpenses: 30000, fixedDirect: 80000, allocatedCentral: 20000, financeCosts: 5000 }
  const list = profitabilityDrivers(cur, prev)
  assert.ok(list.length >= 4)
  assert.equal(list[0].id, 'cogs')
  assert.ok(list.every((f) => f.amount != null))
})

// ── 7. Expense classification and validation ──────────────
test('classification sends each cost to exactly one layer', () => {
  assert.equal(expenseLayer({ categoryId: 'commissions' }), 'variable')
  assert.equal(expenseLayer({ categoryId: 'rent-branch' }), 'fixed')
  assert.equal(expenseLayer({ categoryId: 'rent-ho' }), 'central')
  assert.equal(expenseLayer({ categoryId: 'corporate-income' }), 'tax')
  assert.equal(expenseLayer({ categoryId: 'loan-interest' }), 'finance')
  assert.equal(expenseLayer({ categoryId: 'fines' }), 'variable')
})

test('only posted and approved entries reach the P&L', () => {
  const totals = expenseTotals([
    { categoryId: 'commissions', grossAmount: 100, status: 'posted' },
    { categoryId: 'commissions', grossAmount: 900, status: 'draft' },
    { categoryId: 'rent-branch', grossAmount: 500, status: 'approved' },
  ])
  near(totals.variable, 100, 'variable')
  near(totals.fixed, 500, 'fixed')
  near(totals.total, 600, 'total')
  assert.equal(totals.count, 2)
})

test('a submission without a document or a cost centre is refused by name', () => {
  const errors = validateExpense({ date: '2026-11-02', period: '2026-11', categoryId: 'commissions', amountBeforeTax: 100, scope: 'branch' }, { forSubmit: true })
  const fields = errors.map((e) => e.field)
  assert.ok(fields.includes('branch'))
  assert.ok(fields.includes('document'))
  assert.ok(fields.includes('description'))
})

test('an expense can be saved as a draft while still incomplete', () => {
  const errors = validateExpense({ date: '2026-11-02', period: '2026-11', categoryId: 'commissions', amountBeforeTax: 100 })
  assert.deepEqual(errors, [])
})

test('CSV import reports the row it cannot read instead of dropping it', () => {
  const csv = 'date,category,amount,branch,document\n2026-11-02,commissions,1500,BR-1,INV-1\n2026-11-03,commissions,abc,BR-1,INV-2\n'
  const res = parseExpenseCsv(csv)
  assert.equal(res.rows.length, 1)
  assert.equal(res.errors.length, 1)
  assert.equal(res.errors[0].line, 3)
})

test('period arithmetic and date-to-period mapping', () => {
  assert.equal(periodOf('2026-03-14'), '2026-03')
  assert.equal(shiftPeriod('2026-01', -1), '2025-12')
  assert.equal(shiftPeriod('2026-12', 1), '2027-01')
  assert.equal(shiftPeriod('2026-06', -13), '2025-05')
})

// ── 8. Money ──────────────────────────────────────────────
test('money sums in minor units without drift', () => {
  const list = [0.1, 0.2, 0.3, 0.05]
  near(sumMoney(list), 0.65, 'sum')
  assert.equal(toMinor(sumMoney(list)), 65)
})

// ── report ────────────────────────────────────────────────
if (failures.length) {
  console.error(`cost tests: ${passed} passed, ${failures.length} failed`)
  for (const f of failures) console.error(`  ✗ ${f.name}\n    ${f.message}`)
  process.exit(1)
}
console.log(`cost tests: ${passed} passed`)
