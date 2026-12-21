/**
 * The Copilot's tool registry.
 *
 * Every number the assistant can say comes from here, and every tool reads the
 * same engine the screens read (branch statements from reported figures, the
 * cost ledger, the allocation runs, the budgets). Nothing in this file queries
 * the database directly, invents a figure, or lets a caller ask for a branch it
 * cannot see: a tool answers with a refusal code instead.
 *
 * A tool returns facts and a sentence in both languages, so the assistant can
 * phrase an answer and still answer correctly when the model is unavailable.
 */

const money = (n, digits = 0) =>
  Number.isFinite(Number(n))
    ? Number(n).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
    : '—'

const pct = (n, digits = 1) => (Number.isFinite(Number(n)) ? `${money(n, digits)}%` : '—')

const nameOf = (b, lang) => (lang === 'ar' ? b.branchNameAr || b.nameAr : b.branchNameEn || b.nameEn) || b.branchId

/** What the tool layer needs; the provider hands it over, nothing else is reachable. */
export function makeToolDeps({ branches, visible, pnlFor, companyFor, periods, entries, budgets, runs, taxPositions, metrics = [], currency = 'EGP' }) {
  const canSee = (branchId) => !visible || visible.includes(branchId)
  const branchRows = (period) =>
    (branches || [])
      .filter((b) => canSee(b.id))
      .map((b) => {
        const pnl = pnlFor(b.id, period) || {}
        return { ...pnl, branchId: b.id, nameEn: b.nameEn, nameAr: b.nameAr, code: b.code, govEn: b.govEn, govAr: b.govAr }
      })
  return { branches: branches || [], canSee, branchRows, pnlFor, companyFor, periods: periods || [], entries: entries || [], budgets: budgets || [], runs: runs || [], taxPositions: taxPositions || [], metrics: metrics || [], currency }
}

/** A branch named in a question, in either language, by code or by governorate. */
export function resolveBranch(deps, text) {
  const q = String(text || '').toLowerCase().trim()
  if (!q) return null
  const list = deps.branches.filter((b) => deps.canSee(b.id))
  const hit = list.find((b) => [b.nameEn, b.nameAr, b.code].some((v) => v && q.includes(String(v).toLowerCase())))
  if (hit) return hit
  const word = (v) => v && q.includes(String(v).toLowerCase())
  return list.find((b) => word(b.govEn) || word(b.govAr)) || null
}

const state = (deps, period) => {
  const rows = deps.branchRows(period)
  const withData = rows.filter((r) => r.netRevenue != null)
  const pending = (deps.entries || []).filter((e) => e.period === period && ['submitted', 'approved', 'draft', 'returned'].includes(e.status)).length
  const unallocated = (deps.runs || []).filter((r) => r.period === period && r.status !== 'reversed' && Number(r.unallocated) > 0.009).length
  if (!withData.length) return 'none'
  if (withData.length < rows.length || unallocated) return 'incomplete'
  if (pending) return 'pending'
  return 'complete'
}

const ok = (tool, period, source, facts, summaryEn, summaryAr, extra = {}) => ({
  ok: true, tool, period, source, state: extra.state || 'complete', facts, summaryEn, summaryAr, refs: extra.refs || [],
})
const refuse = (tool, code, extra = {}) => ({ ok: false, tool, code, ...extra })

export function buildTools(deps) {
  const cur = deps.currency

  const tools = {
    get_company_profit({ period }) {
      const view = deps.companyFor(period)
      if (!view || view.netRevenue == null) return refuse('get_company_profit', 'noData', { period })
      const s = state(deps, period)
      return ok('get_company_profit', period, 'PVM company statement',
        { netRevenue: view.netRevenue, netProfit: view.netProfit, netMarginPct: view.netMarginPct, branches: view.branchCount, profitable: view.profitable, lossMaking: view.lossMaking },
        `Company net profit for ${period} is ${money(view.netProfit)} ${cur} on revenue of ${money(view.netRevenue)} ${cur}, a net margin of ${pct(view.netMarginPct)}. ${view.profitable} branches are profitable and ${view.lossMaking} are not.`,
        `صافي ربح الشركة في ${period} هو ${money(view.netProfit)} ${cur} على إيراد ${money(view.netRevenue)} ${cur}، بهامش صافٍ ${pct(view.netMarginPct)}. ${view.profitable} فرعًا رابح و${view.lossMaking} خاسر.`,
        { state: s, refs: [{ labelEn: 'Company profitability', labelAr: 'ربحية الشركة', href: '/cost/company' }] })
    },

    get_branch_profit({ period, branchId }) {
      if (!branchId) return refuse('get_branch_profit', 'needBranch', { period })
      if (!deps.canSee(branchId)) return refuse('get_branch_profit', 'scope', { period })
      const pnl = deps.pnlFor(branchId, period)
      const b = deps.branches.find((x) => x.id === branchId)
      if (!pnl || pnl.netRevenue == null) return refuse('get_branch_profit', 'noData', { period, branchId })
      return ok('get_branch_profit', period, 'PVM branch statement',
        { ...pnl },
        `${b ? b.nameEn : branchId} made a net profit of ${money(pnl.netProfit)} ${cur} in ${period} on revenue of ${money(pnl.netRevenue)} ${cur}. Gross profit ${money(pnl.grossProfit)}, contribution ${money(pnl.contributionProfit)}, its share of central cost ${money(pnl.allocatedCentral)}.`,
        `${b ? b.nameAr : branchId} حقق صافي ربح ${money(pnl.netProfit)} ${cur} في ${period} على إيراد ${money(pnl.netRevenue)} ${cur}. إجمالي الربح ${money(pnl.grossProfit)}، والمساهمة ${money(pnl.contributionProfit)}، ونصيبه من التكاليف المركزية ${money(pnl.allocatedCentral)}.`,
        { state: state(deps, period), refs: [{ labelEn: 'Branch profitability', labelAr: 'ربحية الفرع', href: '/cost/branch' }] })
    },

    get_expense_breakdown({ period, branchId }) {
      if (branchId && !deps.canSee(branchId)) return refuse('get_expense_breakdown', 'scope', { period })
      const rows = (deps.entries || []).filter(
        (e) => e.period === period && ['posted', 'approved'].includes(e.status) && (!branchId || e.branchId === branchId),
      )
      if (!rows.length) return refuse('get_expense_breakdown', 'noData', { period })
      const by = new Map()
      for (const e of rows) by.set(e.categoryId, (by.get(e.categoryId) || 0) + Number(e.grossAmount || 0))
      const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
      const total = [...by.values()].reduce((a, v) => a + v, 0)
      return ok('get_expense_breakdown', period, 'PVM cost ledger',
        { total, top: top.map(([id, amount]) => ({ categoryId: id, amount })) },
        `Total recorded cost is ${money(total)} ${cur}. The largest items are ${top.map(([id, v]) => `${id} ${money(v)}`).join(', ')}.`,
        `إجمالي التكلفة المسجلة ${money(total)} ${cur}. أكبر البنود: ${top.map(([id, v]) => `${id} ${money(v)}`).join('، ')}.`,
        { state: state(deps, period), refs: [{ labelEn: 'Expense register', labelAr: 'سجل المصروفات', href: '/cost/expenses' }] })
    },

    get_top_branches({ period, limit = 5, direction = 'top' }) {
      const rows = deps.branchRows(period).filter((r) => r.netProfit != null)
      if (!rows.length) return refuse('get_top_branches', 'noData', { period })
      const sorted = [...rows].sort((a, b) => (direction === 'bottom' ? a.netProfit - b.netProfit : b.netProfit - a.netProfit))
      const pick = sorted.slice(0, limit)
      const listEn = pick.map((r, i) => `${i + 1}. ${nameOf(r, 'en')} ${money(r.netProfit)} ${cur}`).join('\n')
      const listAr = pick.map((r, i) => `${i + 1}. ${nameOf(r, 'ar')} ${money(r.netProfit)} ${cur}`).join('\n')
      return ok('get_top_branches', period, 'PVM branch statements',
        { list: pick.map((r) => ({ branchId: r.branchId, netProfit: r.netProfit })), direction },
        `${direction === 'bottom' ? 'Lowest' : 'Highest'} net profit in ${period}:\n${listEn}`,
        `${direction === 'bottom' ? 'أقل' : 'أعلى'} صافي ربح في ${period}:\n${listAr}`,
        { state: state(deps, period), refs: [{ labelEn: 'Company profitability', labelAr: 'ربحية الشركة', href: '/cost/company' }] })
    },

    get_loss_making_branches({ period }) {
      const rows = deps.branchRows(period).filter((r) => r.netProfit != null && Number(r.netProfit) < 0)
      if (!rows.length) {
        return ok('get_loss_making_branches', period, 'PVM branch statements', { list: [] },
          `No branch recorded a loss in ${period}.`, `لا يوجد فرع خاسر في ${period}.`,
          { state: state(deps, period) })
      }
      const listEn = rows.map((r) => `- ${nameOf(r, 'en')}: ${money(r.netProfit)} ${cur}`).join('\n')
      const listAr = rows.map((r) => `- ${nameOf(r, 'ar')}: ${money(r.netProfit)} ${cur}`).join('\n')
      return ok('get_loss_making_branches', period, 'PVM branch statements', { list: rows.map((r) => ({ branchId: r.branchId, netProfit: r.netProfit })) },
        `${rows.length} branch(es) recorded a loss in ${period}:\n${listEn}`, `${rows.length} فرعًا سجل خسارة في ${period}:\n${listAr}`,
        { state: state(deps, period), refs: [{ labelEn: 'Branch profitability', labelAr: 'ربحية الفرع', href: '/cost/branch' }] })
    },

    compare_branches({ period, branchIds = [] }) {
      const ids = branchIds.filter((id) => deps.canSee(id))
      if (ids.length < 2) return refuse('compare_branches', ids.length === 1 ? 'scope' : 'needTwoBranches', { period })
      const rows = ids.map((id) => deps.branchRows(period).find((r) => r.branchId === id)).filter(Boolean)
      if (rows.length < 2) return refuse('compare_branches', 'noData', { period })
      const line = (r, lang) => `${nameOf(r, lang)}: revenue ${money(r.netRevenue)} · net profit ${money(r.netProfit)} · margin ${pct(r.netMarginPct)}`
      return ok('compare_branches', period, 'PVM branch statements', { rows: rows.map((r) => ({ branchId: r.branchId, netRevenue: r.netRevenue, netProfit: r.netProfit })) },
        rows.map((r) => line(r, 'en')).join('\n'), rows.map((r) => line(r, 'ar')).join('\n'),
        { state: state(deps, period), refs: [{ labelEn: 'Branch profitability', labelAr: 'ربحية الفرع', href: '/cost/branch' }] })
    },

    compare_periods({ periodA, periodB }) {
      const a = deps.companyFor(periodA)
      const b = deps.companyFor(periodB)
      if (!a || !b || a.netRevenue == null || b.netRevenue == null) return refuse('compare_periods', 'noData', { period: periodA })
      const dProfit = Number(b.netProfit) - Number(a.netProfit)
      const dRevenue = Number(b.netRevenue) - Number(a.netRevenue)
      return ok('compare_periods', periodB, 'PVM company statements',
        { from: periodA, to: periodB, dProfit, dRevenue, profitA: a.netProfit, profitB: b.netProfit },
        `From ${periodA} to ${periodB}: net profit moved by ${money(dProfit)} ${cur} and revenue by ${money(dRevenue)} ${cur}.`,
        `من ${periodA} إلى ${periodB}: تغير صافي الربح بمقدار ${money(dProfit)} ${cur} والإيراد بمقدار ${money(dRevenue)} ${cur}.`,
        { state: state(deps, periodB), refs: [{ labelEn: 'Why profit moved', labelAr: 'لماذا تغير الربح', href: '/cost/drivers' }] })
    },

    get_budget_vs_actual({ period }) {
      const rows = (deps.budgets || []).filter((b) => b.period === period)
      if (!rows.length) return refuse('get_budget_vs_actual', 'noData', { period })
      const planned = rows.reduce((a, b) => a + Number(b.amount || 0), 0)
      const actual = (deps.entries || [])
        .filter((e) => e.period === period && ['posted', 'approved'].includes(e.status) && rows.some((b) => b.categoryId === e.categoryId && (b.branchId || null) === (e.branchId || null)))
        .reduce((a, e) => a + Number(e.grossAmount || 0), 0)
      const diff = actual - planned
      return ok('get_budget_vs_actual', period, 'PVM budgets and cost ledger', { planned, actual, diff },
        `Budget for the lines that carry one is ${money(planned)} ${cur}; the recorded actual is ${money(actual)} ${cur}, ${diff > 0 ? 'over' : 'under'} by ${money(Math.abs(diff))} ${cur}.`,
        `الموازنة للبنود التي لها موازنة ${money(planned)} ${cur}، والفعلي المسجل ${money(actual)} ${cur}، ${diff > 0 ? 'بزيادة' : 'بأقل'} ${money(Math.abs(diff))} ${cur}.`,
        { state: state(deps, period), refs: [{ labelEn: 'Budget and forecast', labelAr: 'الموازنة والتنبؤ', href: '/cost/budget' }] })
    },

    get_unallocated_expenses({ period }) {
      const central = (deps.entries || []).filter((e) => e.period === period && ['posted', 'approved'].includes(e.status) && e.scope === 'central' && e.allocatable)
      const runs = (deps.runs || []).filter((r) => r.period === period && r.status !== 'reversed')
      const unallocatedRuns = runs.filter((r) => Number(r.unallocated) > 0.009)
      const pool = central.reduce((a, e) => a + Number(e.grossAmount || 0), 0)
      const allocated = runs.reduce((a, r) => a + Number(r.allocated || 0), 0)
      const open = Math.max(0, pool - allocated)
      const facts = { pool, allocated, open, runs: runs.length, unallocatedRuns: unallocatedRuns.length }
      if (!pool) return refuse('get_unallocated_expenses', 'noData', { period })
      return ok('get_unallocated_expenses', period, 'PVM allocation runs', facts,
        open > 0.009
          ? `Central cost of ${money(pool)} ${cur} is in the pool and ${money(open)} ${cur} of it is not yet allocated to any branch. Figures that include central cost are therefore incomplete.`
          : `The central pool of ${money(pool)} ${cur} is fully allocated to the branches for ${period}.`,
        open > 0.009
          ? `التكلفة المركزية في الوعاء ${money(pool)} ${cur}، ومنها ${money(open)} ${cur} لم توزع بعد على الفروع. أي رقم يشمل التكاليف المركزية يكون ناقصًا.`
          : `الوعاء المركزي ${money(pool)} ${cur} موزع بالكامل على الفروع في ${period}.`,
        { state: open > 0.009 ? 'incomplete' : 'complete', refs: [{ labelEn: 'Cost allocation', labelAr: 'توزيع التكاليف', href: '/cost/allocation' }] })
    },

    get_financial_periods() {
      const list = deps.periods
      if (!list || !list.length) return refuse('get_financial_periods', 'noData', {})
      return ok('get_financial_periods', list[list.length - 1], 'PVM period register', { periods: list },
        `Periods with data: ${list.join(', ')}.`, `الفترات المتاحة: ${list.join('، ')}.`, { state: 'complete' })
    },

    get_data_quality_status({ period }) {
      const rows = deps.branchRows(period)
      const missing = rows.filter((r) => r.netRevenue == null)
      const pending = (deps.entries || []).filter((e) => e.period === period && ['submitted', 'approved'].includes(e.status))
      const s = state(deps, period)
      return ok('get_data_quality_status', period, 'PVM data quality', { branches: rows.length, missing: missing.length, pending: pending.length, state: s },
        `${rows.length - missing.length} of ${rows.length} branches in scope reported for ${period}; ${missing.length} have no reported figures and ${pending.length} cost entries wait for approval.`,
        `${rows.length - missing.length} من ${rows.length} فرعًا أبلغت عن ${period}؛ ${missing.length} بلا أرقام و${pending.length} قيد مصروفات تنتظر الاعتماد.`,
        { state: s, refs: [{ labelEn: 'Period closing', labelAr: 'إقفال الفترة', href: '/cost/closing' }] })
    },

    scenario_expense_cut({ period, percent = 10, branchId = null }) {
      if (branchId && !deps.canSee(branchId)) return refuse('scenario_expense_cut', 'scope', { period })
      const base = branchId ? deps.pnlFor(branchId, period) : deps.companyFor(period)
      if (!base || base.netRevenue == null) return refuse('scenario_expense_cut', 'noData', { period })
      const controllable = Number(base.fixedDirect || 0) + Number(base.variableExpenses || 0)
      const saving = (controllable * Number(percent)) / 100
      const newProfit = Number(base.netProfit) + saving
      return ok('scenario_expense_cut', period, 'Calculated scenario, not a recorded result',
        { percent, controllable, saving, newProfit, before: base.netProfit },
        `Scenario only: cutting the controllable cost of ${branchId ? 'this branch' : 'the company'} by ${percent}% is ${money(saving)} ${cur}, and would lift net profit from ${money(base.netProfit)} to ${money(newProfit)} ${cur}. Nothing has been changed.`,
        `سيناريو فقط: خفض التكلفة القابلة للتحكم بنسبة ${percent}% يعني ${money(saving)} ${cur}، ويرفع صافي الربح من ${money(base.netProfit)} إلى ${money(newProfit)} ${cur}. لم يتغير شيء فعليًا.`,
        { state: 'scenario', refs: [{ labelEn: 'Expense and profit analysis', labelAr: 'تحليل المصروفات والربح', href: '/cost/analysis' }] })
    },

    scenario_revenue_growth({ period, percent = 10 }) {
      const base = deps.companyFor(period)
      if (!base || base.netRevenue == null) return refuse('scenario_revenue_growth', 'noData', { period })
      const extraRevenue = (Number(base.netRevenue) * Number(percent)) / 100
      const ratio = Number(base.netRevenue) ? Number(base.contributionProfit) / Number(base.netRevenue) : 0
      const extraProfit = extraRevenue * ratio
      return ok('scenario_revenue_growth', period, 'Calculated scenario, not a recorded result',
        { percent, extraRevenue, extraProfit, ratio, newProfit: Number(base.netProfit) + extraProfit },
        `Scenario only: ${percent}% more revenue is ${money(extraRevenue)} ${cur}; at the recorded contribution ratio of ${pct(ratio * 100)} that adds ${money(extraProfit)} ${cur} to profit. Nothing has been changed.`,
        `سيناريو فقط: زيادة الإيراد ${percent}% تعني ${money(extraRevenue)} ${cur}، وبنسبة المساهمة المسجلة ${pct(ratio * 100)} تضيف ${money(extraProfit)} ${cur} إلى الربح. لم يتغير شيء فعليًا.`,
        { state: 'scenario', refs: [{ labelEn: 'Expense and profit analysis', labelAr: 'تحليل المصروفات والربح', href: '/cost/analysis' }] })
    },

    get_revenue_vs_collections({ period, branchId = null }) {
      if (branchId && !deps.canSee(branchId)) return refuse('get_revenue_vs_collections', 'scope', { period })
      const rows = (deps.metrics || []).filter((m) => m.month === period && (!branchId || m.branchId === branchId) && deps.canSee(m.branchId))
      if (!rows.length) return refuse('get_revenue_vs_collections', 'noData', { period })
      const num = (v) => (v == null || v === '' ? null : Number(v))
      const sum = (k) => rows.reduce((a, r) => a + (num(r[k]) || 0), 0)
      const revenue = sum('revenue')
      const collected = rows.some((r) => num(r.collected) != null) ? sum('collected') : null
      const disbursed = rows.some((r) => num(r.disbursed) != null) ? sum('disbursed') : null
      const portfolio = rows.some((r) => num(r.portfolio) != null) ? sum('portfolio') : null
      return ok('get_revenue_vs_collections', period, 'PVM reported monthly figures',
        { revenue, collected, disbursed, portfolio },
        `Recognised revenue for ${period} is ${money(revenue)} ${cur}. Cash collected was ${collected == null ? 'not recorded' : `${money(collected)} ${cur}`} and disbursed ${disbursed == null ? 'not recorded' : `${money(disbursed)} ${cur}`}; neither is revenue, and the loan principal lent out is not a sale.`,
        `الإيراد المعترف به في ${period} هو ${money(revenue)} ${cur}. التحصيلات النقدية ${collected == null ? 'غير مسجلة' : `${money(collected)} ${cur}`} والمنصرف ${disbursed == null ? 'غير مسجل' : `${money(disbursed)} ${cur}`}؛ ولا واحد منهما إيراد، وأصل القرض المصروف ليس بيعًا.`,
        { state: state(deps, period), refs: [{ labelEn: 'Branch profitability', labelAr: 'ربحية الفرع', href: '/cost/branch' }] })
    },

    get_available_metrics({ period }) {
      const rows = deps.branchRows(period).filter((r) => r.netRevenue != null)
      if (!rows.length) return refuse('get_available_metrics', 'noData', { period })
      const keys = ['netRevenue', 'cogs', 'grossProfit', 'variableExpenses', 'contributionProfit', 'fixedDirect', 'allocatedCentral', 'financeCosts', 'taxProvision', 'netProfit']
      return ok('get_available_metrics', period, 'PVM metric registry', { metrics: keys },
        `For ${period} I can read: ${keys.join(', ')}.`, `في ${period} أستطيع قراءة: ${keys.join('، ')}.`, { state: state(deps, period) })
    },
  }

  return tools
}

export const TOOL_NAMES = [
  'get_company_profit', 'get_branch_profit', 'get_expense_breakdown', 'get_top_branches', 'get_loss_making_branches',
  'compare_branches', 'compare_periods', 'get_budget_vs_actual', 'get_unallocated_expenses', 'get_financial_periods',
  'get_data_quality_status', 'scenario_expense_cut', 'scenario_revenue_growth', 'get_available_metrics', 'get_revenue_vs_collections',
]

/**
 * What a provider may receive: the computed answer and its numbers.
 *
 * Names, ids and anything else that identifies a row are dropped before the
 * call, so the provider phrases a result rather than reading a record.
 */
export function scrubbedFacts(facts) {
  const out = {}
  for (const [key, value] of Object.entries(facts || {})) {
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = value
    else if (Array.isArray(value)) {
      out[key] = value
        .map((item) => (typeof item === 'number' ? item : item && typeof item === 'object' ? scrubbedFacts(item) : null))
        .filter((v) => v && (typeof v === 'number' || Object.keys(v).length))
    } else if (value && typeof value === 'object') out[key] = scrubbedFacts(value)
  }
  return out
}
