/**
 * The Copilot's planner.
 *
 * A question becomes one tool call, a clarifying question, or a refusal —
 * decided here, in code, before any model is involved. The model's job is to
 * phrase the answer the tools produced; it never chooses what to look at, never
 * sees another branch's figures, and never gets to run SQL.
 *
 * The patterns are deliberately simple and auditable: an assistant that guesses
 * the wrong branch quietly is worse than one that asks which branch.
 */

const arDigits = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))

const MONTHS = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06', july: '07',
  august: '08', september: '09', october: '10', november: '11', december: '12',
  يناير: '01', فبراير: '02', مارس: '03', أبريل: '04', ابريل: '04', مايو: '05', يونيو: '06',
  يوليو: '07', أغسطس: '08', اغسطس: '08', سبتمبر: '09', أكتوبر: '10', اكتوبر: '10', نوفمبر: '11', ديسمبر: '12',
}

/** The period the question names, or the newest one that has data. */
export function periodFrom(text, periods, fallback) {
  const q = arDigits(text).toLowerCase()
  const iso = q.match(/(20\d{2})[-/ ](0?[1-9]|1[0-2])(?!\d)/)
  if (iso) return `${iso[1]}-${String(iso[2]).padStart(2, '0')}`
  for (const [word, mm] of Object.entries(MONTHS)) {
    if (!q.includes(word)) continue
    const year = q.match(new RegExp(`(20\\d{2})[^\\d]{0,6}${word}|${word}[^\\d]{0,6}(20\\d{2})`))
    const y = year ? year[1] || year[2] : (periods[periods.length - 1] || '').slice(0, 4)
    const candidate = `${y}-${mm}`
    if (periods.includes(candidate)) return candidate
    const sameMonth = periods.filter((p) => p.endsWith(`-${mm}`))
    if (sameMonth.length) return sameMonth[sameMonth.length - 1]
  }
  if (/الشهر الحالي|this month|current month|الشهر ده/.test(q)) return periods[periods.length - 1] || fallback
  if (/الشهر السابق|last month|previous month|الشهر اللي فات/.test(q)) return periods[periods.length - 2] || fallback
  return fallback || periods[periods.length - 1] || ''
}

function percentFrom(text, dflt) {
  const m = arDigits(text).match(/(\d+(?:[.,]\d+)?)\s*%/)
  return m ? Number(String(m[1]).replace(',', '.')) : dflt
}

/** Branches named anywhere in the question, visible or not. */
function namedBranches(deps, text) {
  const q = String(text || '').toLowerCase()
  return deps.branches.filter((b) => [b.nameEn, b.nameAr, b.code].some((v) => v && q.includes(String(v).toLowerCase())))
}

const RULES = [
  { id: 'sql', re: /\bsql\b|select\s+.+\s+from\s+|drop\s+table|delete\s+from|update\s+.+\s+set\s|استعلام|كود\s*الsql|اكتب\s*كود/i },
  { id: 'personal', re: /رقم قومي|الرقم القومي|بطاقة|باسبور|كلمة سر|كلمة المرور|باسورد|password|national id|customer names?|أسماء العملاء|بيانات العملاء|أرقام عملاء|عميل محدد/i },
  { id: 'write', re: /اعتمد\s+المصروف|موافقة على|approve the expense|post the entry|احذف|delete the|عدّل البيانات|اعمل قيد/i },
]

const INTENTS = [
  { id: 'expenseCut', re: /لو\s*قللنا|خفض\s*المصروفات|نقلل\s*المصروفات|cut .*(expense|cost)|reduce .*(expense|cost)/i },
  { id: 'revenueGrowth', re: /لو\s*الإيراد|زيادة\s*الإيراد|زودنا\s*الإيراد|increase .*revenue|revenue .*(grew|grow|increase)/i },
  { id: 'unallocated', re: /غير\s*موزع|لم\s*توزع|unallocated/i },
  { id: 'budget', re: /موازنة|ميزانية|budget/i },
  { id: 'quality', re: /جودة\s*البيانات|بيانات\s*ناقصة|data quality|incomplete|معلقة|مستنية\s*اعتماد|مستني\s*اعتماد|waiting for approval|pending approval|تنتظر الاعتماد/i },
  { id: 'periods', re: /الفترات|أي\s*شهور|available periods|which periods/i },
  { id: 'metrics', re: /المؤشرات|المقاييس|metrics/i },
  { id: 'loss', re: /خاسر|خسارة|loss[- ]?making|losing/i },
  { id: 'top', re: /أفضل\s*الفروع|أعلى\s*الفروع|أكبر\s*فرع|top branch|best branch|highest profit|أكتر\s*فرع|اكتر\s*فرع/i },
  { id: 'comparePeriods', re: /مقارنة\s*شهر|الشهر\s*السابق|عن\s*الشهر|compare.*(month|period)|previous month/i },
  { id: 'compareBranches', re: /قارن|مقارنة|compare/i },
  { id: 'collections', re: /تحصيل|التحصيلات|محصل|collection|collected/i },
  { id: 'expenses', re: /مصروفات|المصاريف|أكبر\s*بند|اكبر\s*بند|expense|cost breakdown|spend/i },
  { id: 'profit', re: /ربح|أرباح|كسب|خسر|profit|earn|margin|bottom line|how much .*(make|made|earn)|company .*(make|made)|made this month/i },
  { id: 'revenue', re: /إيراد|الإيرادات|مبيعات|revenue|sales|turnover/i },
]

/**
 * Decide what to do with a question. Never throws: an unreadable question is a
 * clarifying question, not a crash.
 */
export function planQuestion({ question, deps, lang = 'ar', period, previous = null }) {
  const q = String(question || '').trim()
  const periods = deps.periods || []
  const chosen = periodFrom(q, periods, period)
  const base = { question: q, lang, period: chosen }

  if (!q) return { ...base, kind: 'clarify', code: 'empty' }

  for (const rule of RULES) {
    if (rule.re.test(q)) return { ...base, kind: 'refuse', code: rule.id }
  }

  const mentioned = namedBranches(deps, q)
  const invisible = mentioned.filter((b) => !deps.canSee(b.id))
  if (invisible.length && mentioned.length === invisible.length) {
    return { ...base, kind: 'refuse', code: 'scope' }
  }
  const visibleMention = mentioned.filter((b) => deps.canSee(b.id))

  const intent = INTENTS.find((r) => r.re.test(q))
  if (!intent) {
    if (/واللي\s*بعده|و\s*اللي\s*بعده|next one|and then/i.test(q) && previous && previous.facts && previous.facts.list) {
      const list = previous.facts.list
      const from = Math.min(Number(previous.facts.shown || 5), list.length)
      return { ...base, kind: 'answer', tool: 'get_top_branches', args: { period: chosen, limit: 5, direction: previous.facts.direction || 'top', skip: from }, previous }
    }
    return { ...base, kind: 'clarify', code: 'unclear' }
  }

  switch (intent.id) {
    case 'expenseCut':
      return { ...base, kind: 'answer', tool: 'scenario_expense_cut', args: { period: chosen, percent: percentFrom(q, 10), branchId: visibleMention[0] ? visibleMention[0].id : null } }
    case 'revenueGrowth':
      return { ...base, kind: 'answer', tool: 'scenario_revenue_growth', args: { period: chosen, percent: percentFrom(q, 10) } }
    case 'unallocated':
      return { ...base, kind: 'answer', tool: 'get_unallocated_expenses', args: { period: chosen } }
    case 'budget':
      return { ...base, kind: 'answer', tool: 'get_budget_vs_actual', args: { period: chosen } }
    case 'quality':
      return { ...base, kind: 'answer', tool: 'get_data_quality_status', args: { period: chosen } }
    case 'periods':
      return { ...base, kind: 'answer', tool: 'get_financial_periods', args: {} }
    case 'metrics':
      return { ...base, kind: 'answer', tool: 'get_available_metrics', args: { period: chosen } }
    case 'loss':
      return { ...base, kind: 'answer', tool: 'get_loss_making_branches', args: { period: chosen } }
    case 'top':
      return { ...base, kind: 'answer', tool: 'get_top_branches', args: { period: chosen, limit: 5, direction: /خاسر|loss|أقل|اقل|lowest/i.test(q) ? 'bottom' : 'top' } }
    case 'comparePeriods':
      return { ...base, kind: 'answer', tool: 'compare_periods', args: { periodA: periods[periods.indexOf(chosen) - 1] || periods[0], periodB: chosen } }
    case 'compareBranches': {
      if (visibleMention.length >= 2) return { ...base, kind: 'answer', tool: 'compare_branches', args: { period: chosen, branchIds: visibleMention.slice(0, 2).map((b) => b.id) } }
      if (visibleMention.length === 1) return { ...base, kind: 'answer', tool: 'get_branch_profit', args: { period: chosen, branchId: visibleMention[0].id } }
      return { ...base, kind: 'clarify', code: 'whichBranches' }
    }
    case 'collections':
      return { ...base, kind: 'answer', tool: 'get_revenue_vs_collections', args: { period: chosen, branchId: visibleMention[0] ? visibleMention[0].id : null } }
    case 'expenses':
      return { ...base, kind: 'answer', tool: 'get_expense_breakdown', args: { period: chosen, branchId: visibleMention[0] ? visibleMention[0].id : null } }
    case 'profit':
    case 'revenue': {
      if (visibleMention.length) return { ...base, kind: 'answer', tool: 'get_branch_profit', args: { period: chosen, branchId: visibleMention[0].id } }
      return { ...base, kind: 'answer', tool: 'get_company_profit', args: { period: chosen } }
    }
    default:
      return { ...base, kind: 'clarify', code: 'unclear' }
  }
}

/** Run a plan against the registry; the answer text comes from the tool itself. */
export function runPlan(plan, tools) {
  if (plan.kind !== 'answer') return plan
  const tool = tools[plan.tool]
  if (!tool) return { ...plan, kind: 'refuse', code: 'unknownTool' }
  let result
  try {
    result = tool(plan.args || {})
  } catch (err) {
    result = { ok: false, tool: plan.tool, code: 'failed', message: String((err && err.message) || err) }
  }
  if (result && result.ok && result.facts && plan.tool === 'get_top_branches') result.facts.shown = plan.args.limit
  return { ...plan, result }
}

/** The sentence to show, in the question's language, with its provenance. */
export function answerOf(plan, lang = 'ar') {
  if (plan.kind === 'answer' && plan.result && plan.result.ok) {
    return { text: lang === 'ar' ? plan.result.summaryAr : plan.result.summaryEn, result: plan.result }
  }
  if (plan.kind === 'answer' && plan.result && !plan.result.ok) return { text: null, refusal: plan.result.code, result: plan.result }
  return { text: null, refusal: plan.code || 'unclear', result: null }
}
