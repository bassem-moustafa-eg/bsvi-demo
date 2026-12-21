/**
 * Unit tests for the financial logic. No browser, no server, no packages.
 *
 *   node scripts/test-finance.mjs
 *
 * Every case below is a defect the audit found or a rule the product states in
 * its own words: money is rounded to minor units, a reversal never counts
 * twice, an approved amount is what the report adds up, a currency conversion
 * uses the rate recorded on the record, and a percentage is never invented.
 */
import {
  availableActions,
  budgetFigure,
  contributionRows,
  parseCsv,
  referenceFor,
  reportingAmount,
  resolvePolicy,
  round2,
  toMinor,
  validateEntry,
  DEFAULT_POLICIES,
} from '../src/data/finance.js'

let pass = 0
const failures = []
const eq = (name, actual, expected) => {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) pass += 1
  else failures.push(`${name}\n   expected ${e}\n   actual   ${a}`)
}
const ok = (name, cond, detail = '') => {
  if (cond) pass += 1
  else failures.push(`${name}${detail ? `\n   ${detail}` : ''}`)
}

// ── rounding and minor units ───────────────────────────────────────────────
eq('round2 adds 0.1 + 0.2 to 0.3', round2(0.1 + 0.2), 0.3)
eq('round2 keeps a half up', round2(2.675), 2.68)
eq('round2 handles negatives', round2(-1.005), -1)
eq('toMinor is integer cents', toMinor(19.99), 1999)
eq('toMinor of a missing value is 0', toMinor(undefined), 0)

// ── currency ───────────────────────────────────────────────────────────────
eq('reporting amount passes EGP through', reportingAmount({ currency: 'EGP', grossAmount: 1000 }), 1000)
eq('reporting amount uses the recorded rate', reportingAmount({ currency: 'USD', grossAmount: 100, fxRate: 49.2 }), 4920)
eq('reporting amount uses the reference rate when the record has none',
  reportingAmount({ currency: 'USD', grossAmount: 10 }), 492)
eq('reporting amount of nothing is 0', reportingAmount(null), 0)

// ── approval policy bands ──────────────────────────────────────────────────
eq('a small expense takes the standard band', resolvePolicy(100, DEFAULT_POLICIES)?.id, 'pol-standard')
eq('the top of a band belongs to that band', resolvePolicy(25000, DEFAULT_POLICIES)?.id, 'pol-standard')
eq('one pound above takes the next band', resolvePolicy(25001, DEFAULT_POLICIES)?.id, 'pol-elevated')
eq('the high band starts at its own floor', resolvePolicy(150001, DEFAULT_POLICIES)?.id, 'pol-high')
eq('above every band there is no policy', resolvePolicy(2500000, DEFAULT_POLICIES), null)

// ── budget arithmetic, including reversal ──────────────────────────────────
const line = { id: 'bl-1', period: '2025-12', branchId: 'b1', category: 'rent', amount: 1000 }
const approved = { id: 'e1', period: '2025-12', branchId: 'b1', category: 'rent', type: 'expense', status: 'approved', grossAmount: 400, reportingAmount: 400 }
const posted = { id: 'e2', period: '2025-12', branchId: 'b1', category: 'rent', type: 'expense', status: 'posted', grossAmount: 300, reportingAmount: 300 }
const pending = { id: 'e3', period: '2025-12', branchId: 'b1', category: 'rent', type: 'expense', status: 'pending_approval', grossAmount: 250, reportingAmount: 250 }
let fig = budgetFigure(line, [], [approved, posted, pending])
eq('actual counts approved and posted only', fig.actual, 700)
eq('pending is shown separately', fig.pending, 250)
eq('available is budget minus actual', fig.available, 300)
eq('variance equals available', fig.variance, 300)

// The original is reversed: it leaves the actuals by its own status, and the
// reversal document must not put the same amount back.
const reversedOriginal = { ...posted, status: 'reversed' }
const reversalRow = { ...posted, id: 'e2-R', status: 'posted', reversalOf: 'e2', grossAmount: 300, reportingAmount: 300 }
fig = budgetFigure(line, [], [approved, reversedOriginal, reversalRow])
eq('a reversed expense leaves the actuals', fig.actual, 400)
eq('the reversal document is not counted as a new expense', fig.actual, 400)
eq('budget freed by the reversal is available again', fig.available, 600)

// A reversal of a revenue entry must not appear as a cost anywhere either.
const revRow = contributionRows([{ ...approved, type: 'revenue', status: 'posted' }, { ...reversalRow, type: 'revenue' }], [{ id: 'b1', nameEn: 'One' }])
eq('contribution ignores the reversal document', revRow[0].revenue, 400)
eq('a branch with no revenue has no margin rather than 0%', contributionRows([{ ...approved, type: 'revenue', grossAmount: 0, reportingAmount: 0 }], [{ id: 'b1' }])[0].margin, null)

// ── validation ─────────────────────────────────────────────────────────────
const base = {
  id: 'n1', type: 'expense', category: 'rent', description: 'December rent', grossAmount: 1000,
  netAmount: 1000, taxAmount: 0, date: '2025-12-05', period: '2025-12', branchId: 'b1',
  currency: 'EGP', status: 'draft',
}
const ctx = { branches: [{ id: 'b1', status: 'active' }], settings: {}, policies: DEFAULT_POLICIES, entries: [] }
eq('a complete draft has no errors', validateEntry(base, ctx).errors, [])
ok('a description under three characters is refused',
  validateEntry({ ...base, description: 'ab' }, ctx).errors.some((e) => e.code === 'description'))
ok('a category of the wrong type is refused',
  validateEntry({ ...base, category: 'sales' }, ctx).errors.some((e) => e.code === 'categoryType'))
ok('net plus tax must equal gross',
  validateEntry({ ...base, netAmount: 900 }, ctx).errors.some((e) => e.code === 'gross'))
ok('a future date is refused',
  validateEntry({ ...base, date: '2099-01-01' }, ctx).errors.some((e) => e.code === 'futureDate'))
ok('a closed period is refused',
  validateEntry({ ...base, period: '2025-08' }, { ...ctx, settings: { closedThrough: '2025-09' } }).errors.some((e) => e.code === 'closed'))
ok('a foreign amount needs a rate',
  validateEntry({ ...base, currency: 'USD' }, ctx).errors.some((e) => e.code === 'fx'))
ok('a branch outside the scope is refused',
  validateEntry({ ...base, branchId: 'b9' }, { ...ctx, visibleBranchIds: ['b1'], branches: [{ id: 'b1' }, { id: 'b9' }] }).errors.some((e) => e.code === 'scope'))
ok('the same supplier reference twice is flagged',
  validateEntry({ ...base, externalRef: 'INV-9', supplierRef: 'S1' },
    { ...ctx, entries: [{ ...base, id: 'other', ref: 'EXP-1', externalRef: 'INV-9', supplierRef: 'S1', status: 'submitted' }] })
    .flags.some((f) => f.code === 'duplicate'))
ok('a cancelled record is not a duplicate',
  !validateEntry({ ...base, externalRef: 'INV-9', supplierRef: 'S1' },
    { ...ctx, entries: [{ ...base, id: 'other', ref: 'EXP-1', externalRef: 'INV-9', supplierRef: 'S1', status: 'cancelled' }] })
    .flags.some((f) => f.code === 'duplicate'))

// ── separation of duties, as the screen shows it ───────────────────────────
const me = { id: 'u-maker' }
const entry = { id: 'e9', status: 'pending_approval', createdBy: 'u-maker', grossAmount: 100, reportingAmount: 100 }
const acts = availableActions(entry, me, { can: () => true, policies: DEFAULT_POLICIES })
ok('the maker cannot approve their own record', acts.find((a) => a.id === 'approve')?.blocked === 'maker')
ok('the maker can still see the action, blocked rather than hidden', Boolean(acts.find((a) => a.id === 'approve')))

// ── CSV ────────────────────────────────────────────────────────────────────
eq('quoted commas survive', parseCsv('a,b\n"1,2",3')[1], ['1,2', '3'])
eq('escaped quotes survive', parseCsv('a\n"say ""hi"""')[1], ['say "hi"'])
eq('a BOM is stripped', parseCsv('\uFEFFa,b\n1,2')[0], ['a', 'b'])

// ── references ─────────────────────────────────────────────────────────────
const refs = referenceFor('expense', [{ ref: 'EXP-26-0001' }])
ok('a reference never repeats one already used', refs !== 'EXP-26-0001', refs)
ok('a reference carries the type prefix', refs.startsWith('EXP-'), refs)

const total = pass + failures.length
if (failures.length) {
  console.log(`FAIL  ${failures.length} of ${total}`)
  for (const f of failures) console.log(' - ' + f)
  process.exit(1)
}
console.log(`PASS  ${pass} checks`)
