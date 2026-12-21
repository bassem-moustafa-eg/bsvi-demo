/**
 * Cost intelligence engine — pure logic, no UI, no data access.
 *
 * The whole profitability model of PVM lives here: the expense classification
 * tree, the allocation arithmetic, the staged branch P&L, the company
 * reconciliation, break-even, and the profit bridge. Screens render what this
 * module computes and never invent a rule, a total or a percentage.
 *
 * Three rules hold everywhere in this file:
 *
 * 1. Money is held in integer minor units (piastres) whenever a total or a
 *    comparison matters, so a distribution adds up to its pool exactly. A
 *    figure is only turned back into a decimal at the edge of the screen.
 * 2. A missing input is null, never zero. A percentage whose denominator is
 *    null or zero is null and the screen shows "not available" — it never
 *    divides by zero and never prints a reassuring 0%.
 * 3. Every computed line carries where it came from and whether it is
 *    complete, so a screen can name the missing field instead of hiding it.
 */

// ── Dimensions ──────────────────────────────────────────────

/** How the cost behaves when activity moves. */
export const BEHAVIORS = [
  { id: 'fixed', nameEn: 'Fixed', nameAr: 'ثابت' },
  { id: 'variable', nameEn: 'Variable', nameAr: 'متغير' },
  { id: 'semi', nameEn: 'Semi-variable', nameAr: 'شبه متغير' },
]

/** Where the cost is consumed — this is what decides who carries it. */
export const PLACES = [
  { id: 'branch', nameEn: 'Branch direct', nameAr: 'مباشر على الفرع' },
  { id: 'central', nameEn: 'Central / head office', nameAr: 'مركزي / المقر الرئيسي' },
  { id: 'shared', nameEn: 'Shared', nameAr: 'مشترك' },
  { id: 'corporate', nameEn: 'Corporate level', nameAr: 'على مستوى الشركة' },
  { id: 'unallocated', nameEn: 'Unallocated', nameAr: 'غير موزع' },
]

/** How a central pool reaches the branches. */
export const DRIVERS = [
  { id: 'direct', nameEn: 'Direct to the branch that incurred it', nameAr: 'مباشر على الفرع الذي تحمّله' },
  { id: 'equal', nameEn: 'Equal share', nameAr: 'بالتساوي' },
  { id: 'revenue', nameEn: 'Net revenue', nameAr: 'صافي الإيراد' },
  { id: 'headcount', nameEn: 'Headcount', nameAr: 'عدد العاملين' },
  { id: 'area', nameEn: 'Floor area (m²)', nameAr: 'المساحة (م²)' },
  { id: 'transactions', nameEn: 'Transaction count', nameAr: 'عدد المعاملات' },
  { id: 'usage', nameEn: 'Measured usage', nameAr: 'الاستهلاك الفعلي' },
  { id: 'time', nameEn: 'Time (operating days)', nameAr: 'الزمن (أيام التشغيل)' },
  { id: 'manual', nameEn: 'Manual approved shares', nameAr: 'نسب يدوية معتمدة' },
]

export const driverById = (id) => DRIVERS.find((d) => d.id === id) || null
export const behaviorById = (id) => BEHAVIORS.find((b) => b.id === id) || null
export const placeById = (id) => PLACES.find((p) => p.id === id) || null

/** Which drivers the register can fill from data the app already holds. */
export const DRIVER_SOURCES = {
  revenue: 'branch_metrics.revenue',
  headcount: 'branches.staff',
  area: 'cost_centers.areaSqm',
  transactions: 'operational_entries',
  usage: 'allocation_drivers (manual measurement)',
  time: 'branch open days in the period',
  equal: 'every eligible branch counts as 1',
  manual: 'allocation_drivers (approved shares)',
  direct: 'the expense itself',
}

// ── Expense classification tree ─────────────────────────────
//
// The spec's five natures, each line carrying its behaviour and its place, so a
// new line can be added by a finance manager without a code change. `driver` is
// the suggested allocation basis when the line is central.

const C = (id, code, group, nameEn, nameAr, behavior, place, driver = '') => ({
  id, code, group, nameEn, nameAr, behavior, place, driver,
  taxRecoverable: false,
})

export const EXPENSE_GROUPS = [
  { id: 'fixed', nameEn: 'Fixed expenses', nameAr: 'المصروفات الثابتة' },
  { id: 'variable', nameEn: 'Variable expenses', nameAr: 'المصروفات المتغيرة' },
  { id: 'finance', nameEn: 'Finance and banking', nameAr: 'المصروفات المالية والبنكية' },
  { id: 'tax', nameEn: 'Taxes and fees', nameAr: 'الضرائب والرسوم' },
  { id: 'other', nameEn: 'Other operating expenses', nameAr: 'مصروفات تشغيلية أخرى' },
]

export const EXPENSE_CATEGORIES = [
  // Fixed
  C('rent-branch', 'F-01', 'fixed', 'Branch rent', 'إيجار الفروع', 'fixed', 'branch'),
  C('rent-ho', 'F-02', 'fixed', 'Head office rent', 'إيجار المقر الرئيسي', 'fixed', 'central', 'area'),
  C('salaries-fixed', 'F-03', 'fixed', 'Fixed salaries', 'الرواتب الثابتة', 'fixed', 'branch'),
  C('salaries-central', 'F-04', 'fixed', 'Central management salaries', 'رواتب الإدارة المركزية', 'fixed', 'central', 'headcount'),
  C('social-insurance', 'F-05', 'fixed', 'Employer social insurance', 'التأمينات الاجتماعية على العاملين', 'fixed', 'branch'),
  C('subscriptions', 'F-06', 'fixed', 'Periodic subscriptions', 'الاشتراكات الدورية', 'fixed', 'central', 'headcount'),
  C('security', 'F-07', 'fixed', 'Security and guarding', 'الحراسة والأمن', 'fixed', 'branch'),
  C('utilities-fixed', 'F-08', 'fixed', 'Fixed utilities and standing charges', 'المرافق والاشتراكات الثابتة', 'fixed', 'branch'),
  C('licences', 'F-09', 'fixed', 'Periodic licences', 'التراخيص الدورية', 'fixed', 'branch'),
  C('asset-insurance', 'F-10', 'fixed', 'Asset insurance', 'التأمين على الأصول', 'fixed', 'central', 'area'),
  C('maintenance-periodic', 'F-11', 'fixed', 'Periodic maintenance contracts', 'الصيانة الدورية', 'fixed', 'branch'),
  C('systems', 'F-12', 'fixed', 'Systems and software', 'الأنظمة والبرامج', 'fixed', 'central', 'headcount'),
  C('depreciation', 'F-13', 'fixed', 'Depreciation', 'الاستهلاك والإهلاك المحاسبي', 'fixed', 'branch'),

  // Variable
  C('commissions', 'V-01', 'variable', 'Commissions', 'العمولات', 'variable', 'branch'),
  C('incentives', 'V-02', 'variable', 'Sales and production incentives', 'الحوافز المرتبطة بالمبيعات أو الإنتاج', 'variable', 'branch'),
  C('freight-out', 'V-03', 'variable', 'Outbound freight and distribution', 'الشحن والتوزيع الصادر', 'variable', 'branch'),
  C('packaging', 'V-04', 'variable', 'Packaging', 'التغليف والتعبئة', 'variable', 'branch'),
  C('operating-supplies', 'V-05', 'variable', 'Operating supplies', 'مستلزمات التشغيل', 'variable', 'branch'),
  C('office-supplies', 'V-06', 'variable', 'Office supplies consumed', 'الأدوات المكتبية حسب الاستهلاك', 'variable', 'branch'),
  C('travel-activity', 'V-07', 'variable', 'Activity travel', 'مصروفات الانتقال المرتبطة بالنشاط', 'variable', 'branch'),
  C('transaction-fees', 'V-08', 'variable', 'Transaction fees', 'رسوم المعاملات', 'variable', 'branch'),
  C('volume-services', 'V-09', 'variable', 'Volume-linked services', 'تكاليف خدمات مرتبطة بحجم النشاط', 'variable', 'branch'),
  C('marketing-campaign', 'V-10', 'variable', 'Campaign or branch marketing', 'مصروفات التسويق المرتبطة بحملة أو فرع', 'variable', 'branch'),
  C('freight-in', 'V-11', 'variable', 'Inbound freight (capitalised to inventory)', 'الشحن الوارد (يدخل في تكلفة المخزون)', 'variable', 'branch'),
  C('inter-branch', 'V-12', 'variable', 'Inter-branch transfer cost', 'تكلفة النقل بين الفروع', 'variable', 'central', 'transactions'),

  // Finance and banking
  C('loan-interest', 'FIN-01', 'finance', 'Loan and facility interest', 'فوائد القروض والتسهيلات', 'fixed', 'central', 'revenue'),
  C('funding-interest', 'FIN-02', 'finance', 'Funding cost', 'فوائد التمويل', 'variable', 'central', 'revenue'),
  C('bank-commissions', 'FIN-03', 'finance', 'Bank commissions', 'عمولات البنوك', 'variable', 'branch'),
  C('bank-charges', 'FIN-04', 'finance', 'Bank charges', 'المصروفات البنكية', 'variable', 'branch'),
  C('transfer-fees', 'FIN-05', 'finance', 'Transfer fees', 'رسوم التحويل', 'variable', 'branch'),
  C('other-funding', 'FIN-06', 'finance', 'Other funding costs', 'تكاليف التمويل الأخرى', 'variable', 'central', 'revenue'),
  C('fx-difference', 'FIN-07', 'finance', 'Foreign exchange difference', 'فروق العملة', 'variable', 'corporate'),

  // Taxes and fees
  C('corporate-income', 'TAX-01', 'tax', 'Corporate income tax', 'ضريبة دخل الشركات', 'fixed', 'corporate'),
  C('gov-fees', 'TAX-02', 'tax', 'Government fees and charges', 'الضرائب والرسوم الحكومية الأخرى', 'variable', 'branch'),
  C('vat-nonrecoverable', 'TAX-03', 'tax', 'Non-recoverable VAT', 'ضريبة القيمة المضافة غير القابلة للاسترداد', 'variable', 'branch'),
  C('tax-assessment', 'TAX-04', 'tax', 'Assessment and settlement differences', 'فروق الفحص والتسويات الضريبية', 'fixed', 'corporate'),
  C('deferred-tax', 'TAX-05', 'tax', 'Deferred tax', 'الضرائب المؤجلة', 'fixed', 'corporate'),

  // Other
  C('legal', 'O-01', 'other', 'Legal and consultancy', 'المحاماة والاستشارات', 'fixed', 'central', 'revenue'),
  C('audit', 'O-02', 'other', 'Accounting and audit', 'المحاسبة والمراجعة', 'fixed', 'central', 'revenue'),
  C('telecoms', 'O-03', 'other', 'Telecoms and internet', 'الاتصالات والإنترنت', 'fixed', 'branch'),
  C('utilities', 'O-04', 'other', 'Electricity, water and gas', 'الكهرباء والمياه والغاز', 'variable', 'branch'),
  C('equipment-maintenance', 'O-05', 'other', 'Equipment maintenance', 'صيانة الأجهزة والمعدات', 'variable', 'branch'),
  C('travel-accommodation', 'O-06', 'other', 'Travel and accommodation', 'مصاريف السفر والإقامة', 'variable', 'branch'),
  C('advertising', 'O-07', 'other', 'Advertising', 'الدعاية والإعلان', 'variable', 'central', 'revenue'),
  C('hospitality', 'O-08', 'other', 'Hospitality', 'مصاريف الضيافة', 'variable', 'branch'),
  C('cleaning', 'O-09', 'other', 'Cleaning', 'مصروفات النظافة', 'variable', 'branch'),
  C('insurance-other', 'O-10', 'other', 'Other insurance', 'مصاريف التأمين', 'fixed', 'central', 'area'),
  C('exceptional-loss', 'O-11', 'other', 'Exceptional losses', 'الخسائر الاستثنائية', 'variable', 'corporate'),
  C('fines', 'O-12', 'other', 'Fines and penalties', 'الغرامات والجزاءات', 'variable', 'branch'),
  C('misc-review', 'O-13', 'other', 'Miscellaneous under review', 'مصروفات متنوعة تحت المراجعة', 'variable', 'unallocated'),
]

export const categoryById = (id) => EXPENSE_CATEGORIES.find((c) => c.id === id) || null
export const categoriesInGroup = (group) => EXPENSE_CATEGORIES.filter((c) => c.group === group)
export const groupById = (id) => EXPENSE_GROUPS.find((g) => g.id === id) || null

/** Categories that stay on the company and are never pushed to a branch. */
export const isCompanyLevel = (category) =>
  !category || category.place === 'corporate' || category.place === 'unallocated'

// ── Money helpers ───────────────────────────────────────────

/** Decimal amount → integer piastres. The only place money is rounded. */
export const toMinor = (amount) => {
  const n = Number(amount)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * 100)
}

/** Integer piastres → decimal amount with two places. */
export const toMajor = (minor) => Math.round(Number(minor) || 0) / 100

/** A plain 2-decimal number, for storing an amount the user typed. */
export const round2 = (amount) => toMajor(toMinor(amount))

/** Percent of a ratio, or null when the denominator cannot carry it. */
export const pctOf = (part, whole) => {
  const w = Number(whole)
  if (!Number.isFinite(w) || w === 0) return null
  return (Number(part) / w) * 100
}

/** Sum a list of amounts without drifting a piastre. */
export const sumMoney = (list) => toMajor(list.reduce((acc, v) => acc + toMinor(v), 0))

// ── Allocation ──────────────────────────────────────────────

/**
 * Split a pool across eligible branches by a driver, exactly.
 *
 * Largest-remainder on piastres: every share is a whole number of piastres and
 * the shares add up to the pool to the piastre. That is the property the spec
 * asks for ("total allocated must equal the pool exactly, with no rounding
 * difference and no double load"), and it is what the test asserts.
 *
 * A branch with no driver value is not eligible: it is left out and its share
 * goes to the branches that do carry a driver, rather than being spread as if
 * it had zero activity. When every eligible driver is zero the pool is
 * returned as unallocated — the engine never invents an equal split.
 */
export function allocatePool(pool, driverValues, options = {}) {
  const { eligible = null, manualShares = null } = options
  const poolMinor = toMinor(pool)
  const entries = Object.entries(driverValues || {})
    .filter(([id]) => !eligible || eligible.includes(id))
    .map(([id, v]) => [id, Number(v)])

  if (manualShares && Object.keys(manualShares).length) {
    const shares = Object.entries(manualShares)
      .filter(([id]) => !eligible || eligible.includes(id))
      .map(([id, v]) => [id, Number(v)])
    const total = shares.reduce((a, [, v]) => a + (Number.isFinite(v) ? v : 0), 0)
    if (total > 0) return distribute(poolMinor, shares.map(([id, v]) => [id, v / total]))
  }

  const usable = entries.filter(([, v]) => Number.isFinite(v) && v > 0)
  if (!usable.length) {
    return {
      ok: false,
      reason: 'noDriver',
      results: {},
      allocated: 0,
      unallocated: toMajor(poolMinor),
      totalDriver: 0,
    }
  }
  const total = usable.reduce((a, [, v]) => a + v, 0)
  return { ok: true, ...distribute(poolMinor, usable.map(([id, v]) => [id, v / total])), totalDriver: total }
}

/** Turn shares into whole piastres that add up to the pool. */
function distribute(poolMinor, shares) {
  const rows = shares.map(([id, share]) => {
    const exact = poolMinor * share
    const floor = Math.floor(exact)
    return { id, floor, remainder: exact - floor, share }
  })
  let left = poolMinor - rows.reduce((a, r) => a + r.floor, 0)
  // Deterministic: largest remainder first, then by id, so the same inputs
  // always produce the same piastre distribution.
  const order = [...rows].sort((a, b) => (b.remainder - a.remainder) || String(a.id).localeCompare(String(b.id)))
  for (const r of order) {
    if (left <= 0) break
    r.floor += 1
    left -= 1
  }
  const results = {}
  for (const r of rows) results[r.id] = toMajor(r.floor)
  const allocated = toMajor(rows.reduce((a, r) => a + r.floor, 0))
  return { results, allocated, unallocated: toMajor(poolMinor - toMinor(allocated)), totalDriver: 1 }
}

/**
 * Read a driver value for a branch out of the facts the app already holds.
 * Returning null (not 0) is deliberate: a branch with no headcount recorded is
 * unknown, not empty.
 */
export function driverValue(branch, driverId, context = {}) {
  const { revenue = null, headcount = null, area = null, transactions = null, usage = null, days = null } = context
  const num = (v) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  switch (driverId) {
    case 'equal':
      return 1
    case 'revenue':
      return num(revenue)
    case 'headcount':
      return num(headcount) || num(branch && branch.staff) || null
    case 'area':
      return num(area) || num(branch && branch.areaSqm) || null
    case 'transactions':
      return num(transactions)
    case 'usage':
      return num(usage)
    case 'time':
      return num(days)
    default:
      return null
  }
}

// ── Branch P&L ──────────────────────────────────────────────

/** A line is present only when its input exists; otherwise it is missing. */
const line = (key, amount, source, extra = {}) => ({
  key,
  amount: amount == null ? null : round2(amount),
  source,
  missing: amount == null,
  ...extra,
})

/**
 * The staged branch P&L, exactly as the spec lays it out.
 *
 * `inputs` is assembled by the provider from four places and nothing else:
 *   revenue/cogs      branch_metrics (the reported monthly figure every other
 *                     screen already uses — one definition, not a second one)
 *   returns/discounts optional adjustment records for the period
 *   expenses          the cost ledger (expense_transactions), posted only
 *   allocations       frozen allocation runs for the period
 *   finance/tax       finance-cost and tax lines of the ledger
 *
 * Anything absent is null and named in `missing`, so the screen can say what
 * the figure needs instead of printing a confident zero.
 */
export function branchPnl(inputs) {
  const {
    period = '',
    branchId = '',
    revenue = null,
    returns = null,
    discounts = null,
    adjustments = null,
    cogs = null,
    variableExpenses = null,
    fixedDirect = null,
    semiDirect = null,
    allocatedCentral = null,
    allocationComplete = true,
    nonOperatingIncome = null,
    financeCosts = null,
    otherRecognized = null,
    taxProvision = null,
  } = inputs || {}

  const known = (v) => v != null && Number.isFinite(Number(v))
  const missing = []
  const need = (key, v) => {
    if (!known(v)) missing.push(key)
    return known(v) ? Number(v) : null
  }

  const gross = need('revenue', revenue)
  const ret = known(returns) ? Number(returns) : 0
  const dis = known(discounts) ? Number(discounts) : 0
  const adj = known(adjustments) ? Number(adjustments) : 0
  const netRevenue = known(gross) ? round2(gross - ret - dis + adj) : null

  const costOfSales = need('cogs', cogs)
  const grossProfit = known(netRevenue) && known(costOfSales) ? round2(netRevenue - costOfSales) : null

  const variable = need('variableExpenses', variableExpenses)
  const contribution = known(grossProfit) && known(variable) ? round2(grossProfit - variable) : null

  const fixed = known(fixedDirect) ? Number(fixedDirect) : 0
  const semi = known(semiDirect) ? Number(semiDirect) : 0
  const directFixed = round2(fixed + semi)
  const controllable = known(contribution) ? round2(contribution - directFixed) : null

  const central = need('allocatedCentral', allocatedCentral)
  const operating = known(controllable) && known(central) ? round2(controllable - central) : null

  const otherIncome = known(nonOperatingIncome) ? Number(nonOperatingIncome) : 0
  const finance = known(financeCosts) ? Number(financeCosts) : 0
  const other = known(otherRecognized) ? Number(otherRecognized) : 0
  const pbt = known(operating) ? round2(operating + otherIncome - finance - other) : null

  const tax = known(taxProvision) ? Number(taxProvision) : 0
  const netProfit = known(pbt) ? round2(pbt - tax) : null

  const lines = [
    line('grossRevenue', gross, 'branch_metrics.revenue'),
    line('returns', returns, 'revenue_adjustments', { optional: true }),
    line('discounts', discounts, 'revenue_adjustments', { optional: true }),
    line('adjustments', adjustments, 'revenue_adjustments', { optional: true }),
    line('netRevenue', netRevenue, 'computed'),
    line('cogs', costOfSales, 'branch_metrics.directCost'),
    line('grossProfit', grossProfit, 'computed'),
    line('variableExpenses', variable, 'expense_transactions · variable'),
    line('contributionProfit', contribution, 'computed'),
    line('fixedDirect', directFixed, 'expense_transactions · fixed'),
    line('controllableProfit', controllable, 'computed'),
    line('allocatedCentral', central, 'allocation_runs'),
    line('operatingProfit', operating, 'computed'),
    line('nonOperatingIncome', otherIncome, 'ledger · other income', { optional: true }),
    line('financeCosts', finance, 'expense_transactions · finance'),
    line('otherRecognized', other, 'expense_transactions · other', { optional: true }),
    line('profitBeforeTax', pbt, 'computed'),
    line('taxProvision', taxProvision, 'tax_positions · attributed'),
    line('netProfit', netProfit, 'computed'),
  ]

  return {
    period,
    branchId,
    grossRevenue: gross,
    returns: ret,
    discounts: dis,
    adjustments: adj,
    netRevenue,
    cogs: costOfSales,
    grossProfit,
    grossMarginPct: pctOf(grossProfit, netRevenue),
    variableExpenses: variable,
    contributionProfit: contribution,
    contributionMarginPct: pctOf(contribution, netRevenue),
    fixedDirect: directFixed,
    controllableProfit: controllable,
    allocatedCentral: central,
    allocationComplete: Boolean(allocationComplete),
    operatingProfit: operating,
    nonOperatingIncome: otherIncome,
    financeCosts: finance,
    otherRecognized: other,
    profitBeforeTax: pbt,
    taxProvision: tax,
    taxProvided: known(taxProvision),
    netProfit,
    netMarginPct: pctOf(netProfit, netRevenue),
    missing,
    lines,
  }
}

// ── Company view and reconciliation ─────────────────────────

/**
 * Company profitability from the branch results plus what stays at the centre.
 *
 * The reconciliation is the point of this function: it does not average or
 * absorb a difference, it shows it. `reconciled` is true only when the branch
 * results plus central items equal the company result the ledger reports.
 */
export function companyView({ branches = [], centralIncome = 0, unallocatedCentral = 0, adjustments = 0, taxProvision = 0, companyReportedNet = null, allocationComplete = true } = {}) {
  const sum = (key) => {
    const values = branches.map((b) => b[key]).filter((v) => v != null && Number.isFinite(Number(v)))
    return values.length ? round2(values.reduce((a, v) => a + Number(v), 0)) : null
  }
  const branchNet = sum('netProfit')
  const computedNet = branchNet == null
    ? null
    : round2(branchNet + Number(centralIncome || 0) - Number(unallocatedCentral || 0) + Number(adjustments || 0) - Number(taxProvision || 0))

  const reported = companyReportedNet == null || !Number.isFinite(Number(companyReportedNet)) ? null : round2(companyReportedNet)
  const difference = reported != null && computedNet != null ? round2(reported - computedNet) : null

  return {
    branches,
    branchCount: branches.length,
    grossRevenue: sum('grossRevenue'),
    netRevenue: sum('netRevenue'),
    cogs: sum('cogs'),
    grossProfit: sum('grossProfit'),
    variableExpenses: sum('variableExpenses'),
    contributionProfit: sum('contributionProfit'),
    fixedDirect: sum('fixedDirect'),
    controllableProfit: sum('controllableProfit'),
    allocatedCentral: sum('allocatedCentral'),
    operatingProfit: sum('operatingProfit'),
    financeCosts: sum('financeCosts'),
    profitBeforeTax: sum('profitBeforeTax'),
    branchNetProfit: branchNet,
    centralIncome: round2(centralIncome || 0),
    unallocatedCentral: round2(unallocatedCentral || 0),
    adjustments: round2(adjustments || 0),
    taxProvision: round2(taxProvision || 0),
    netProfit: computedNet,
    reportedNet: reported,
    difference,
    reconciled: difference != null ? Math.abs(difference) < 0.01 : null,
    allocationComplete: Boolean(allocationComplete),
    netMarginPct: pctOf(computedNet, sum('netRevenue')),
    profitable: branches.filter((b) => Number(b.netProfit) > 0).length,
    lossMaking: branches.filter((b) => b.netProfit != null && Number(b.netProfit) < 0).length,
  }
}

/**
 * A branch's share of company profit and of company revenue, kept apart
 * because they answer different questions. A share is null when the company
 * result cannot carry a percentage (zero or negative profit), which is the
 * case the spec forbids from being shown as a misleading ratio.
 */
export function contributionShares(branches, companyNet, companyRevenue) {
  const netOk = companyNet != null && Number(companyNet) > 0
  const revOk = companyRevenue != null && Number(companyRevenue) > 0
  const ranked = [...branches]
    .filter((b) => b.netProfit != null)
    .sort((a, b) => Number(b.netProfit) - Number(a.netProfit))
    .map((b, i) => ({ id: b.branchId, rank: i + 1 }))
  const rankOf = new Map(ranked.map((r) => [r.id, r.rank]))
  return branches.map((b) => ({
    branchId: b.branchId,
    profitSharePct: netOk && b.netProfit != null ? (Number(b.netProfit) / Number(companyNet)) * 100 : null,
    revenueSharePct: revOk && b.netRevenue != null ? (Number(b.netRevenue) / Number(companyRevenue)) * 100 : null,
    rank: rankOf.get(b.branchId) || null,
  }))
}

// ── Break-even ──────────────────────────────────────────────

/**
 * Break-even revenue = fixed costs / contribution margin ratio.
 *
 * Refused when the contribution ratio is zero or negative: a branch whose
 * variable costs eat its whole margin has no break-even revenue, and printing
 * a number there would be a lie.
 */
export function breakEven({ fixedCosts = null, contributionProfit = null, netRevenue = null, actualRevenue = null } = {}) {
  const fixed = Number(fixedCosts)
  const cm = Number(contributionProfit)
  const rev = Number(netRevenue)
  if (!Number.isFinite(fixed) || !Number.isFinite(cm) || !Number.isFinite(rev) || rev <= 0) {
    return { ok: false, reason: 'incomplete' }
  }
  const ratio = cm / rev
  if (ratio <= 0) return { ok: false, reason: 'noMargin', ratio }
  const required = fixed / ratio
  const actual = Number.isFinite(Number(actualRevenue)) ? Number(actualRevenue) : rev
  return {
    ok: true,
    ratio,
    requiredRevenue: round2(required),
    actualRevenue: round2(actual),
    gap: round2(actual - required),
    reachedPct: required > 0 ? (actual / required) * 100 : null,
    surplusPct: actual > 0 ? ((actual - required) / actual) * 100 : null,
  }
}

// ── Profit bridge and drivers ───────────────────────────────

/**
 * Why profit moved, as an exact decomposition.
 *
 * profit = revenue × contribution ratio − fixed costs
 *   Δprofit = (R1−R0)·cr0   volume/price effect
 *           + R1·(cr1−cr0)  margin effect
 *           − (F1−F0)       fixed-cost effect
 *
 * The three effects add up to the change in profit to the piastre, which is
 * what makes the chart auditable: every bar is a real difference of two real
 * figures, and the sum closes.
 */
export function profitBridge(previous, current) {
  const p = previous || {}
  const c = current || {}
  const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v))
  const R0 = num(p.netRevenue)
  const R1 = num(c.netRevenue)
  const C0 = num(p.contributionProfit)
  const C1 = num(c.contributionProfit)
  const F0 = num(p.fixedTotal)
  const F1 = num(c.fixedTotal)
  if ([R0, R1, C0, C1, F0, F1].some((v) => v == null)) return { ok: false, reason: 'incomplete' }
  const cr0 = R0 > 0 ? C0 / R0 : 0
  const cr1 = R1 > 0 ? C1 / R1 : 0
  const volume = (R1 - R0) * cr0
  const margin = R1 * (cr1 - cr0)
  const fixed = -(F1 - F0)
  const total = round2(volume + margin + fixed)
  const change = round2((R1 * cr1 - F1) - (R0 * cr0 - F0))
  return {
    ok: true,
    from: round2(R0 * cr0 - F0),
    to: round2(R1 * cr1 - F1),
    change,
    effects: [
      { id: 'volume', amount: round2(volume) },
      { id: 'margin', amount: round2(margin) },
      { id: 'fixed', amount: round2(fixed) },
    ],
    total,
    closes: Math.abs(total - change) < 0.01,
    ratio0: cr0,
    ratio1: cr1,
  }
}

/**
 * Rank what moved the result, from figures the engine already computed. Each
 * finding names the metric, both values, the period and the amount at stake —
 * the evidence the AI analyst is allowed to quote, and nothing else.
 */
export function profitabilityDrivers(current, previous) {
  const findings = []
  const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v))
  const push = (id, amount, a, b, severity) => {
    if (amount == null || !Number.isFinite(amount)) return
    findings.push({ id, amount: round2(amount), current: a, previous: b, severity })
  }
  const c = current || {}
  const p = previous || {}
  const revDelta = num(c.netRevenue) != null && num(p.netRevenue) != null ? num(c.netRevenue) - num(p.netRevenue) : null
  const marginDelta = num(c.grossMarginPct) != null && num(p.grossMarginPct) != null ? num(c.grossMarginPct) - num(p.grossMarginPct) : null
  const cogsDelta = num(c.cogs) != null && num(p.cogs) != null ? num(c.cogs) - num(p.cogs) : null
  const fixedDelta = num(c.fixedDirect) != null && num(p.fixedDirect) != null ? num(c.fixedDirect) - num(p.fixedDirect) : null
  const centralDelta = num(c.allocatedCentral) != null && num(p.allocatedCentral) != null ? num(c.allocatedCentral) - num(p.allocatedCentral) : null
  const variableDelta = num(c.variableExpenses) != null && num(p.variableExpenses) != null ? num(c.variableExpenses) - num(p.variableExpenses) : null
  const financeDelta = num(c.financeCosts) != null && num(p.financeCosts) != null ? num(c.financeCosts) - num(p.financeCosts) : null

  if (revDelta != null && Math.abs(revDelta) > 0.5) {
    push('revenue', revDelta, num(c.netRevenue), num(p.netRevenue), revDelta < 0 ? 'high' : 'info')
  }
  if (marginDelta != null && Math.abs(marginDelta) > 0.05) {
    push('grossMargin', marginDelta, num(c.grossMarginPct), num(p.grossMarginPct), marginDelta < 0 ? 'high' : 'info')
  }
  if (cogsDelta != null && Math.abs(cogsDelta) > 0.5) {
    push('cogs', -cogsDelta, num(c.cogs), num(p.cogs), cogsDelta > 0 ? 'high' : 'info')
  }
  if (variableDelta != null && Math.abs(variableDelta) > 0.5) {
    push('variable', -variableDelta, num(c.variableExpenses), num(p.variableExpenses), variableDelta > 0 ? 'med' : 'info')
  }
  if (fixedDelta != null && Math.abs(fixedDelta) > 0.5) {
    push('fixed', -fixedDelta, num(c.fixedDirect), num(p.fixedDirect), fixedDelta > 0 ? 'med' : 'info')
  }
  if (centralDelta != null && Math.abs(centralDelta) > 0.5) {
    push('central', -centralDelta, num(c.allocatedCentral), num(p.allocatedCentral), centralDelta > 0 ? 'med' : 'info')
  }
  if (financeDelta != null && Math.abs(financeDelta) > 0.5) {
    push('finance', -financeDelta, num(c.financeCosts), num(p.financeCosts), financeDelta > 0 ? 'med' : 'info')
  }
  return findings.sort((a, b) => (Math.abs(b.amount) - Math.abs(a.amount)) || a.id.localeCompare(b.id))
}

// ── Expense entry validation ────────────────────────────────

/**
 * What an expense entry must carry before it can be saved as a draft, and what
 * it must carry before it can be submitted. A draft may be incomplete; a
 * submission may not. The message names the field, never a generic failure.
 */
export function validateExpense(entry = {}, { forSubmit = false } = {}) {
  const errors = []
  const need = (field, ok, code) => {
    if (!ok) errors.push({ field, code })
  }
  need('date', Boolean(entry.date), 'required')
  need('period', Boolean(entry.period), 'required')
  need('categoryId', Boolean(entry.categoryId), 'required')
  need('amountBeforeTax', Number.isFinite(Number(entry.amountBeforeTax)), 'required')
  if (forSubmit) {
    if (entry.scope === 'central') need('costCenter', Boolean(entry.costCenterId), 'required')
    else need('branch', Boolean(entry.branchId), 'required')
    need('document', Boolean(String(entry.invoiceNo || '').trim()), 'document')
    need('description', Boolean(String(entry.description || '').trim()), 'description')
    const cat = categoryById(entry.categoryId)
    if (cat && cat.place === 'central' && entry.allocatable == null) {
      errors.push({ field: 'allocatable', code: 'required' })
    }
  }
  if (entry.amountBeforeTax != null && Number(entry.amountBeforeTax) < 0) {
    errors.push({ field: 'amountBeforeTax', code: 'negative' })
  }
  if (entry.taxAmount != null && Number(entry.taxAmount) < 0) {
    errors.push({ field: 'taxAmount', code: 'negative' })
  }
  return errors
}

/** Gross = before tax + tax, computed once so no screen re-derives it. */
export function expenseGross(entry = {}) {
  const before = Number(entry.amountBeforeTax) || 0
  const tax = Number(entry.taxAmount) || 0
  return round2(before + tax)
}

/** The period a date belongs to ('2026-03-14' → '2026-03'). */
export const periodOf = (date) => (date ? String(date).slice(0, 7) : '')

/** Period arithmetic on 'YYYY-MM' keys. */
export function shiftPeriod(period, months) {
  if (!period) return ''
  const [y, m] = String(period).split('-').map(Number)
  if (!y || !m) return ''
  const total = y * 12 + (m - 1) + months
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return `${ny}-${String(nm).padStart(2, '0')}`
}

export const samePeriod = (a, b) => Boolean(a) && a === b

/**
 * Classify one expense transaction into the P&L layer it belongs to. One
 * function, so the register, the analysis and the P&L can never disagree about
 * where a cost lands.
 */
export function expenseLayer(entry) {
  const cat = categoryById(entry && entry.categoryId)
  const behavior = (entry && entry.behavior) || (cat && cat.behavior) || 'variable'
  const place = (entry && entry.place) || (cat && cat.place) || 'branch'
  const kind = (entry && entry.kind) || 'expense'
  if (kind === 'finance' || (cat && cat.group === 'finance')) return 'finance'
  if (kind === 'tax' || (cat && cat.group === 'tax')) return 'tax'
  if (place === 'central' || place === 'shared') return 'central'
  if (place === 'corporate' || place === 'unallocated') return 'corporate'
  if (behavior === 'fixed') return 'fixed'
  if (behavior === 'semi') return 'semi'
  return 'variable'
}

/** Totals by layer for one branch and period, with the count behind each. */
export function expenseTotals(entries) {
  const out = { variable: 0, semi: 0, fixed: 0, central: 0, corporate: 0, finance: 0, tax: 0, total: 0, count: 0 }
  for (const e of entries || []) {
    if (e.status && !['posted', 'approved'].includes(e.status)) continue
    const layer = expenseLayer(e)
    const amount = Number(e.grossAmount != null ? e.grossAmount : expenseGross(e)) || 0
    out[layer] = round2(out[layer] + amount)
    out.total = round2(out.total + amount)
    out.count += 1
  }
  return out
}

/** CSV import: one expense line per row, with the errors the row carries. */
export function parseExpenseCsv(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return { rows: [], errors: [{ line: 0, code: 'empty' }] }
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase())
  const idx = (name) => header.indexOf(name)
  const required = ['date', 'category', 'amount', 'branch']
  const missingCols = required.filter((c) => idx(c) < 0)
  if (missingCols.length) return { rows: [], errors: [{ line: 1, code: 'columns', fields: missingCols }] }
  const rows = []
  const errors = []
  lines.slice(1).forEach((raw, i) => {
    const cells = raw.split(',').map((c) => c.trim())
    const get = (name) => (idx(name) >= 0 ? cells[idx(name)] : '')
    const amount = Number(get('amount'))
    if (!Number.isFinite(amount)) {
      errors.push({ line: i + 2, code: 'amount' })
      return
    }
    rows.push({
      date: get('date'),
      period: periodOf(get('date')),
      categoryId: get('category'),
      amountBeforeTax: round2(amount),
      branchRef: get('branch'),
      invoiceNo: get('document'),
      description: get('description'),
      vendor: get('vendor'),
    })
  })
  return { rows, errors }
}

// ── Period closing ──────────────────────────────────────────

export const CLOSE_STEPS = [
  'revenue',
  'expenses',
  'mapping',
  'accruals',
  'allocation',
  'unallocated',
  'balances',
  'tax',
  'reconciliation',
  'approval',
  'close',
  'snapshot',
]

/**
 * The state of a period's close: which steps are done, what still blocks it,
 * and whether the numbers agree. Nothing here decides for the person; it
 * reports what is outstanding and refuses to call a period closed while a
 * blocking check fails.
 */
export function closingState({ period, entries = [], runs = [], reconciliation = null, checklist = {} } = {}) {
  const draft = entries.filter((e) => e.status && !['posted', 'reversed', 'cancelled'].includes(e.status))
  const unmapped = entries.filter((e) => !e.branchId && !e.costCenterId)
  const pendingAllocation = entries.filter((e) => expenseLayer(e) === 'central' && e.allocatable && !(e.poolId && runs.some((r) => r.poolId === e.poolId && r.period === period)))
  const reconGap = reconciliation && reconciliation.difference != null ? Math.abs(reconciliation.difference) : null
  const blockers = []
  if (draft.length) blockers.push({ id: 'unposted', count: draft.length })
  if (unmapped.length) blockers.push({ id: 'unmapped', count: unmapped.length })
  if (pendingAllocation.length) blockers.push({ id: 'allocation', count: pendingAllocation.length })
  if (reconGap != null && reconGap >= 0.01) blockers.push({ id: 'reconciliation', amount: reconGap })
  const done = CLOSE_STEPS.filter((s) => checklist[s])
  return {
    period,
    steps: CLOSE_STEPS.map((s) => ({ id: s, done: Boolean(checklist[s]) })),
    doneCount: done.length,
    totalSteps: CLOSE_STEPS.length,
    blockers,
    canClose: blockers.length === 0 && done.length === CLOSE_STEPS.length,
    counts: { entries: entries.length, draft: draft.length, unmapped: unmapped.length, pendingAllocation: pendingAllocation.length },
  }
}
