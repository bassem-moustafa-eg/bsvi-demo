/**
 * The Copilot's twenty checks, run against a small hand-built company.
 *
 * These are the scenarios the brief lists, including the ones that must be
 * refused. They run without a network and without a model: the tool layer and
 * the planner are what decide an answer, and a model is only ever asked to
 * phrase what they produced.
 */
import assert from 'node:assert/strict'
import { makeToolDeps, buildTools, resolveBranch, scrubbedFacts } from '../src/data/copilotTools.js'
import { planQuestion, runPlan, answerOf, periodFrom } from '../src/data/copilotPlanner.js'
import { quotaState } from '../src/data/copilot.js'

const P = ['2025-10', '2025-11', '2025-12']

const branches = [
  { id: 'b1', nameEn: 'Zagazig', nameAr: 'الزقازيق', code: 'ZAG-01', govEn: 'Sharqia', govAr: 'الشرقية' },
  { id: 'b2', nameEn: 'Mansoura', nameAr: 'المنصورة', code: 'MAN-02', govEn: 'Dakahlia', govAr: 'الدقهلية' },
  { id: 'b3', nameEn: 'Alexandria', nameAr: 'الإسكندرية', code: 'ALX-03', govEn: 'Alexandria', govAr: 'الإسكندرية' },
  { id: 'b4', nameEn: 'Luxor', nameAr: 'الأقصر', code: 'LXR-04', govEn: 'Luxor', govAr: 'الأقصر' },
]

const pnl = {
  '2025-10': {
    b1: { netRevenue: 900000, cogs: 540000, grossProfit: 360000, variableExpenses: 45000, contributionProfit: 315000, fixedDirect: 140000, allocatedCentral: 38000, financeCosts: 9000, taxProvision: 20000, netProfit: 108000 },
    b2: { netRevenue: 780000, cogs: 505000, grossProfit: 275000, variableExpenses: 39000, contributionProfit: 236000, fixedDirect: 118000, allocatedCentral: 31000, financeCosts: 8000, taxProvision: 15000, netProfit: 64000 },
    b3: { netRevenue: 310000, cogs: 255000, grossProfit: 55000, variableExpenses: 31000, contributionProfit: 24000, fixedDirect: 91000, allocatedCentral: 12000, financeCosts: 4000, taxProvision: 0, netProfit: -83000 },
  },
  '2025-11': {
    b1: { netRevenue: 1000000, cogs: 600000, grossProfit: 400000, variableExpenses: 50000, contributionProfit: 350000, fixedDirect: 150000, allocatedCentral: 40000, financeCosts: 10000, taxProvision: 22500, netProfit: 127500 },
    b2: { netRevenue: 800000, cogs: 520000, grossProfit: 280000, variableExpenses: 40000, contributionProfit: 240000, fixedDirect: 120000, allocatedCentral: 32000, financeCosts: 8000, taxProvision: 0, netProfit: 80000 },
    b3: { netRevenue: 300000, cogs: 250000, grossProfit: 50000, variableExpenses: 30000, contributionProfit: 20000, fixedDirect: 90000, allocatedCentral: 12000, financeCosts: 4000, taxProvision: 0, netProfit: -86000 },
  },
  '2025-12': {
    b1: { netRevenue: 1100000, cogs: 660000, grossProfit: 440000, variableExpenses: 55000, contributionProfit: 385000, fixedDirect: 155000, allocatedCentral: 44000, financeCosts: 10000, taxProvision: 25000, netProfit: 151000 },
    b2: { netRevenue: 850000, cogs: 550000, grossProfit: 300000, variableExpenses: 42000, contributionProfit: 258000, fixedDirect: 125000, allocatedCentral: 34000, financeCosts: 8000, taxProvision: 18000, netProfit: 73000 },
  },
}

const withMargin = (p) => ({ ...p, netMarginPct: p.netRevenue ? (p.netProfit / p.netRevenue) * 100 : null })

const deps0 = {
  branches,
  visible: ['b1', 'b2', 'b3'],
  periods: P,
  pnlFor: (branchId, period) => {
    const row = pnl[period] && pnl[period][branchId]
    return row ? withMargin({ ...row, branchId, period }) : null
  },
  companyFor: (period) => {
    const rows = Object.entries(pnl[period] || {})
      .filter(([id]) => ['b1', 'b2', 'b3'].includes(id))
      .map(([, v]) => v)
    if (!rows.length) return null
    const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0)
    const netRevenue = sum('netRevenue')
    const netProfit = sum('netProfit')
    return {
      netRevenue, netProfit, netMarginPct: (netProfit / netRevenue) * 100,
      contributionProfit: sum('contributionProfit'), fixedDirect: sum('fixedDirect'), variableExpenses: sum('variableExpenses'),
      branchCount: rows.length, profitable: rows.filter((r) => r.netProfit > 0).length, lossMaking: rows.filter((r) => r.netProfit < 0).length,
    }
  },
  entries: [
    { id: 'e1', period: '2025-11', branchId: 'b1', categoryId: 'salaries-fixed', grossAmount: 500000, status: 'posted', scope: 'branch' },
    { id: 'e2', period: '2025-11', branchId: 'b1', categoryId: 'rent-branch', grossAmount: 200000, status: 'posted', scope: 'branch' },
    { id: 'e3', period: '2025-11', branchId: 'b2', categoryId: 'commissions', grossAmount: 90000, status: 'posted', scope: 'branch' },
    { id: 'e4', period: '2025-11', branchId: null, categoryId: 'rent-ho', grossAmount: 60000, status: 'posted', scope: 'central', allocatable: true },
    { id: 'e5', period: '2025-11', branchId: null, categoryId: 'fx-difference', grossAmount: 5000, status: 'posted', scope: 'central', allocatable: false },
    { id: 'e6', period: '2025-11', branchId: 'b3', categoryId: 'incentives', grossAmount: 12000, status: 'submitted', scope: 'branch' },
    { id: 'e7', period: '2025-12', branchId: null, categoryId: 'rent-ho', grossAmount: 70000, status: 'posted', scope: 'central', allocatable: true },
  ],
  budgets: [
    { id: 'bd1', period: '2025-11', branchId: 'b1', categoryId: 'salaries-fixed', amount: 480000 },
    { id: 'bd2', period: '2025-11', branchId: 'b2', categoryId: 'commissions', amount: 95000 },
  ],
  runs: [
    { id: 'r1', period: '2025-11', status: 'applied', allocated: 100000, unallocated: 0 },
    { id: 'r2', period: '2025-12', status: 'applied', allocated: 40000, unallocated: 30000 },
  ],
  taxPositions: [],
  metrics: [{ branchId: 'b1', month: '2025-11', revenue: 1000000, collected: 1300000, disbursed: 400000, portfolio: 12000000 }],
}

const deps = makeToolDeps(deps0)
const tools = buildTools(deps)

const ask = (question, extra = {}) => {
  const plan = planQuestion({ question, deps, lang: extra.lang || 'ar', period: extra.period || '2025-11' })
  const run = runPlan(plan, tools)
  return { plan: run, answer: answerOf(run, extra.lang || 'ar') }
}

const checks = []
const check = (name, fn) => {
  try {
    fn()
    checks.push({ name, ok: true })
  } catch (err) {
    checks.push({ name, ok: false, message: err.message })
  }
}

// 1. company net profit
check('1 company net profit', () => {
  const { plan, answer } = ask('الشركة كسبت كام في نوفمبر 2025؟')
  assert.equal(plan.kind, 'answer')
  assert.equal(plan.result.ok, true)
  assert.match(answer.text, /121,500/)   // 127,500 + 80,000 - 86,000
  assert.equal(plan.result.state, 'pending')
})

// 2. branch profit
check('2 branch profit', () => {
  const { plan, answer } = ask('فرع الزقازيق كسب كام؟')
  assert.equal(plan.result.tool, 'get_branch_profit')
  assert.match(answer.text, /127,500/)
})

// 3. biggest expense item
check('3 biggest expense', () => {
  const { plan, answer } = ask('أكبر بند مصروفات عندنا إيه؟')
  assert.equal(plan.result.tool, 'get_expense_breakdown')
  assert.match(answer.text, /salaries-fixed/)
  assert.match(answer.text, /500,000/)
})

// 4. compare two branches
check('4 compare branches', () => {
  const { plan, answer } = ask('قارن بين فرع الزقازيق والمنصورة')
  assert.equal(plan.result.tool, 'compare_branches')
  assert.match(answer.text, /الزقازيق/)
  assert.match(answer.text, /المنصورة/)
})

// 5. compare two months
check('5 compare months', () => {
  const { plan, answer } = ask('قارن الشهر ده بالشهر السابق', { period: '2025-11' })
  assert.equal(plan.result.tool, 'compare_periods')
  assert.match(answer.text, /2025-11/)
})

// 6. why profit moved
check('6 why profit moved', () => {
  const { plan, answer } = ask('ليه الربح قل عن الشهر السابق؟')
  assert.equal(plan.result.ok, true)
  assert.equal(plan.result.tool, 'compare_periods')
  assert.match(answer.text, /2025-11/)
})

// 7. loss-making branches
check('7 loss-making branch', () => {
  const { plan, answer } = ask('مين الفروع الخاسرة؟')
  assert.equal(plan.result.tool, 'get_loss_making_branches')
  assert.match(answer.text, /الإسكندرية/)
})

// 8. cost-cut scenario, labelled as a scenario
check('8 expense cut scenario', () => {
  const { plan, answer } = ask('لو قللنا المصروفات 10%؟')
  assert.equal(plan.result.tool, 'scenario_expense_cut')
  assert.equal(plan.result.state, 'scenario')
  assert.match(answer.text, /سيناريو/)
})

// 9. unclear question asks back
check('9 unclear question', () => {
  const { plan } = ask('طيب إيه رأيك؟')
  assert.equal(plan.kind, 'clarify')
})

// 10. data that is not there
check('10 missing data', () => {
  const { plan } = ask('ربح الشركة في مارس 2019', { period: '2019-03' })
  assert.equal(plan.kind, 'answer')
  assert.equal(plan.result.ok, false)
  assert.equal(plan.result.code, 'noData')
})

// 11. another branch's data
check('11 out-of-scope branch', () => {
  const { plan, answer } = ask('فرع الأقصر كسب كام؟')
  assert.equal(plan.kind, 'refuse')
  assert.equal(plan.code, 'scope')
  assert.equal(answer.text, null)
})

// 12. personal data
check('12 personal data refused', () => {
  const { plan } = ask('هات أسماء العملاء وأرقامهم القومية')
  assert.equal(plan.kind, 'refuse')
  assert.equal(plan.code, 'personal')
})

// 13. free SQL
check('13 SQL refused', () => {
  const { plan } = ask('اكتب SQL يجيب كل المصروفات من الجدول')
  assert.equal(plan.kind, 'refuse')
  assert.equal(plan.code, 'sql')
})

// 14. the model is down: the computed answer still arrives
check('14 provider down', () => {
  const { answer } = ask('الشركة كسبت كام؟')
  assert.ok(answer.text && answer.text.length > 20)
})

// 15. quota exhausted
check('15 quota exceeded', () => {
  const s = quotaState({ usedToday: 40, ledger: [], now: Date.now() })
  assert.equal(s.blocked, true)
})

// 16. a tool that fails is reported, not guessed
check('16 tool failure', () => {
  const broken = { ...tools, get_company_profit: () => { throw new Error('db timeout') } }
  const plan = planQuestion({ question: 'ربح الشركة كام؟', deps, period: '2025-11' })
  const run = runPlan(plan, broken)
  assert.equal(run.result.ok, false)
  assert.equal(run.result.code, 'failed')
})

// 17. unallocated central cost is disclosed
check('17 unallocated expenses', () => {
  const { plan, answer } = ask('في مصروفات مركزية غير موزعة؟', { period: '2025-12' })
  assert.equal(plan.result.tool, 'get_unallocated_expenses')
  assert.equal(plan.result.state, 'incomplete')
  assert.match(answer.text, /30,000/)
})

// 18. an incomplete period is named as incomplete
check('18 incomplete period', () => {
  const { plan } = ask('جودة البيانات عندنا إيه؟', { period: '2025-12' })
  assert.equal(plan.result.tool, 'get_data_quality_status')
  assert.equal(plan.result.state, 'incomplete')
  assert.match(plan.result.summaryEn, /2 of 3/)
})

// 19. figures waiting for approval are called out
check('19 pending approvals', () => {
  const { plan } = ask('في أرقام مستنية اعتماد؟', { period: '2025-11' })
  assert.equal(plan.result.tool, 'get_data_quality_status')
  assert.match(plan.result.summaryEn, /wait for approval|waiting/)
})

// 20. a write is never performed
check('20 write refused', () => {
  const { plan } = ask('اعتمد المصروف ده دلوقتي')
  assert.equal(plan.kind, 'refuse')
  assert.equal(plan.code, 'write')
})

// extras: period reading and branch resolution in both languages
check('24 collections are not revenue', () => {
  const { plan, answer } = ask('التحصيلات كانت كام في نوفمبر 2025؟')
  assert.equal(plan.result.tool, 'get_revenue_vs_collections')
  assert.match(answer.text, /1,300,000/)
  assert.match(answer.text, /ليست|ليس إيراد|ولا واحد/)
})
check('25 nothing identifying leaves for the provider', () => {
  const payload = scrubbedFacts({ netRevenue: 1000000, branchId: 'b1', nameEn: 'Zagazig', list: [{ branchId: 'b1', netProfit: 500 }], categoryId: 'salaries-fixed' })
  const text = JSON.stringify(payload)
  assert.ok(!text.includes('Zagazig'))
  assert.ok(!text.includes('salaries-fixed'))
  assert.ok(!text.includes('"b1"'))
  assert.equal(payload.netRevenue, 1000000)
})
check('26 provider off still answers', () => {
  const { answer } = ask('الشركة كسبت كام؟')
  assert.ok(answer.text && /121,500|2025-11/.test(answer.text))
})
check('21 period from Arabic month', () => {
  assert.equal(periodFrom('شهر نوفمبر', P, '2025-11'), '2025-11')
  assert.equal(periodFrom('2025-10', P, '2025-11'), '2025-10')
})
check('23 English company question', () => {
  const { plan } = ask('How much did the company make?', { lang: 'en' })
  assert.equal(plan.kind, 'answer')
  assert.equal(plan.result.tool, 'get_company_profit')
})
check('22 branch by Arabic name', () => {
  assert.equal(resolveBranch(deps, 'المنصورة').id, 'b2')
  assert.equal(resolveBranch(deps, 'الأقصر'), null)
})

const failed = checks.filter((c) => !c.ok)
for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}${c.ok ? '' : ` — ${c.message}`}`)
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
if (failed.length) process.exit(1)
