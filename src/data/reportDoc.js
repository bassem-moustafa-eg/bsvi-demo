/**
 * Report documents.
 *
 * One place turns a screen's numbers into a document: the same figures the
 * screen shows, the same period, the same source and data state, so the PDF and
 * the screen cannot drift apart. Each builder below is the only definition of
 * its report; the screen passes what it already computed.
 */
import { renderReportPdf, savePdf } from '../lib/pdf'

const L = (en, ar) => ({ en, ar })

const STAGES = [
  ['grossRevenue', L('Gross revenue', 'إجمالي الإيراد')],
  ['netRevenue', L('Net revenue', 'صافي الإيراد')],
  ['cogs', L('Cost of sales', 'تكلفة المبيعات')],
  ['grossProfit', L('Gross profit', 'إجمالي الربح')],
  ['variableExpenses', L('Variable expenses', 'مصروفات متغيرة')],
  ['contributionProfit', L('Contribution', 'هامش المساهمة')],
  ['fixedDirect', L('Fixed direct cost', 'تكاليف ثابتة مباشرة')],
  ['controllableProfit', L('Controllable profit', 'ربح قابل للتحكم')],
  ['allocatedCentral', L('Share of central cost', 'نصيب التكاليف المركزية')],
  ['operatingProfit', L('Operating profit', 'الربح التشغيلي')],
  ['financeCosts', L('Finance cost', 'تكاليف مالية')],
  ['profitBeforeTax', L('Profit before tax', 'الربح قبل الضريبة')],
  ['taxProvision', L('Tax provision', 'مخصص الضريبة')],
  ['netProfit', L('Net profit', 'صافي الربح')],
]

const base = (ctx, lang) => ({
  company: ctx.company || L('Al Waha Trading', 'الواحة للتجارة'),
  period: ctx.period,
  periodLabel: ctx.periodLabel || ctx.period,
  currency: ctx.currency || 'EGP',
  generatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
  state: ctx.state || 'complete',
  lang,
})

const stateOf = (ctx) => ctx.state || 'complete'

/** Branch profitability: the statement as the screen shows it. */
export function branchReport(ctx) {
  const pnl = ctx.pnl || {}
  const rows = STAGES.map(([key, label]) => ({ label: label.en, labelAr: label.ar, value: pnl[key] }))
  return {
    ...base(ctx),
    title: L('Branch profitability', 'ربحية الفرع'),
    scope: L(ctx.branchNameEn || '', ctx.branchNameAr || ''),
    source: L('PVM branch statement, read from reported monthly figures and the cost ledger', 'قائمة الفرع من الأرقام الشهرية المسجلة وسجل التكلفة'),
    state: stateOf(ctx),
    sections: [
      {
        kind: 'kpi',
        title: L('The period in four figures', 'الفترة في أربعة أرقام'),
        items: [
          { label: L('Net revenue', 'صافي الإيراد'), value: money(pnl.netRevenue, ctx.currency) },
          { label: L('Gross profit', 'إجمالي الربح'), value: money(pnl.grossProfit, ctx.currency) },
          { label: L('Net profit', 'صافي الربح'), value: money(pnl.netProfit, ctx.currency), tone: Number(pnl.netProfit) < 0 ? 'neg' : 'pos' },
          { label: L('Net margin', 'هامش صافي الربح'), value: pct(pnl.netMarginPct), tone: Number(pnl.netMarginPct) < 0 ? 'neg' : undefined },
        ],
      },
      {
        kind: 'table',
        title: L('Statement, stage by stage', 'القائمة مرحلة بمرحلة'),
        columns: [
          { key: 'label', label: L('Stage', 'المرحلة'), width: 2.4 },
          { key: 'labelAr', label: L('Stage in Arabic', 'المرحلة بالعربية'), width: 2.4 },
          { key: 'value', label: L('Amount', 'المبلغ'), width: 1.4, type: 'money', align: 'right' },
        ],
        rows,
        note: L('Every line is computed by the PVM engine from the same sources the screen reads.', 'كل سطر محسوب بمحرك PVM من نفس المصادر التي تقرأها الشاشة.'),
      },
    ],
  }
}

/** Company profitability and the reconciliation with the branches. */
export function companyReport(ctx) {
  const view = ctx.view || {}
  const branches = ctx.branches || []
  return {
    ...base(ctx),
    title: L('Company profitability', 'ربحية الشركة'),
    scope: L('Entire company', 'الشركة بالكامل'),
    source: L('PVM company statement: branch statements added together, then reconciled', 'قائمة الشركة: قوائم الفروع مجموعة ثم مطابقة'),
    state: stateOf(ctx),
    sections: [
      {
        kind: 'kpi',
        title: L('Company result', 'نتيجة الشركة'),
        items: [
          { label: L('Net revenue', 'صافي الإيراد'), value: money(view.netRevenue, ctx.currency) },
          { label: L('Gross profit', 'إجمالي الربح'), value: money(view.grossProfit, ctx.currency) },
          { label: L('Operating profit', 'الربح التشغيلي'), value: money(view.operatingProfit, ctx.currency) },
          { label: L('Attributed net profit', 'صافي الربح المنسوب'), value: money(view.netProfit, ctx.currency), tone: Number(view.netProfit) < 0 ? 'neg' : 'pos' },
        ],
      },
      {
        kind: 'table',
        title: L('Reconciliation', 'المطابقة'),
        columns: [
          { key: 'label', label: L('Line', 'البند'), width: 3 },
          { key: 'value', label: L('Amount', 'المبلغ'), width: 1.4, type: 'money', align: 'right' },
        ],
        rows: [
          { label: ctx.lang === 'ar' ? 'نتائج الفروع مجمعة' : 'Branch results, added together', value: view.branchNetProfit },
          { label: ctx.lang === 'ar' ? 'إيرادات مركزية' : 'Central income', value: view.centralIncome },
          { label: ctx.lang === 'ar' ? 'تكلفة مركزية لم توزع' : 'Central cost not shared out', value: -(Number(view.unallocatedCentral) || 0) },
          { label: ctx.lang === 'ar' ? 'تسويات واستبعادات' : 'Adjustments and eliminations', value: view.adjustments },
          { label: ctx.lang === 'ar' ? 'صافي الربح المنسوب' : 'Attributed net profit', value: view.netProfit },
        ],
        note: L(
          `Difference to the statements: ${view.difference == null ? 'not comparable' : Math.abs(view.difference) < 0.01 ? 'no difference' : money(view.difference, ctx.currency)}`,
          `الفرق عن القوائم: ${view.difference == null ? 'غير قابل للمقارنة' : Math.abs(view.difference) < 0.01 ? 'لا يوجد فرق' : money(view.difference, ctx.currency)}`,
        ),
      },
      {
        kind: 'table',
        title: L('Every branch, this period', 'كل فرع في هذه الفترة'),
        columns: [
          { key: 'name', label: L('Branch', 'الفرع'), width: 2.2 },
          { key: 'netRevenue', label: L('Net revenue', 'صافي الإيراد'), width: 1.3, type: 'money', align: 'right' },
          { key: 'grossProfit', label: L('Gross profit', 'إجمالي الربح'), width: 1.3, type: 'money', align: 'right' },
          { key: 'allocatedCentral', label: L('Central share', 'نصيب مركزي'), width: 1.2, type: 'money', align: 'right' },
          { key: 'netProfit', label: L('Net profit', 'صافي الربح'), width: 1.3, type: 'money', align: 'right' },
          { key: 'netMarginPct', label: L('Margin', 'الهامش'), width: 0.9, type: 'pct', align: 'right' },
        ],
        rows: branches.map((b) => ({ name: ctx.lang === 'ar' ? b.branchNameAr || b.nameAr : b.branchNameEn || b.nameEn, ...b })),
      },
    ],
  }
}

/** Expense register, with the breakdown by classification. */
export function expenseReport(ctx) {
  const rows = ctx.rows || []
  const totals = ctx.totals || {}
  return {
    ...base(ctx),
    title: L('Expense register', 'سجل المصروفات'),
    scope: ctx.scopeLabel || L('Entire company', 'الشركة بالكامل'),
    source: L('PVM cost ledger', 'سجل التكلفة في PVM'),
    state: stateOf(ctx),
    sections: [
      {
        kind: 'kpi',
        title: L('Totals for the period', 'إجماليات الفترة'),
        items: [
          { label: L('Fixed', 'ثابتة'), value: money(totals.fixed, ctx.currency) },
          { label: L('Variable', 'متغيرة'), value: money(totals.variable, ctx.currency) },
          { label: L('Finance', 'مالية'), value: money(totals.finance, ctx.currency) },
          { label: L('Total', 'الإجمالي'), value: money(totals.total, ctx.currency) },
        ],
      },
      {
        kind: 'table',
        title: L('Every cost line', 'كل بنود التكلفة'),
        columns: [
          { key: 'ref', label: L('Reference', 'المرجع'), width: 1.2 },
          { key: 'date', label: L('Date', 'التاريخ'), width: 1 },
          { key: 'branch', label: L('Branch', 'الفرع'), width: 1.8 },
          { key: 'category', label: L('Classification', 'التصنيف'), width: 1.8 },
          { key: 'status', label: L('Status', 'الحالة'), width: 0.9 },
          { key: 'amount', label: L('Amount', 'المبلغ'), width: 1.2, type: 'money', align: 'right' },
        ],
        rows,
      },
    ],
  }
}

/** Allocation runs, with pool, driver, allocated and the residue. */
export function allocationReport(ctx) {
  const runs = ctx.runs || []
  return {
    ...base(ctx),
    title: L('Cost allocation runs', 'عمليات توزيع التكاليف'),
    scope: L('Entire company', 'الشركة بالكامل'),
    source: L('PVM allocation runs, kept with the rule, the driver and the arithmetic', 'عمليات التوزيع محفوظة مع القاعدة والمحرك والحساب'),
    state: stateOf(ctx),
    sections: [
      {
        kind: 'table',
        title: L('Runs applied in the period', 'العمليات المطبقة في الفترة'),
        columns: [
          { key: 'rule', label: L('Rule', 'القاعدة'), width: 2.2 },
          { key: 'driver', label: L('Driver', 'المحرك'), width: 1.2 },
          { key: 'pool', label: L('Pool', 'الوعاء'), width: 1.3, type: 'money', align: 'right' },
          { key: 'allocated', label: L('Allocated', 'الموزع'), width: 1.3, type: 'money', align: 'right' },
          { key: 'unallocated', label: L('Not allocated', 'غير موزع'), width: 1.2, type: 'money', align: 'right' },
          { key: 'status', label: L('Status', 'الحالة'), width: 0.9 },
        ],
        rows: runs,
        note: L('A pool with anything left unallocated is shown here and in the data state of every report that uses it.', 'أي وعاء متبقٍ غير موزع يظهر هنا وفي حالة بيانات كل تقرير يستخدمه.'),
      },
    ],
  }
}

/** Budget versus actual for the lines that carry a budget. */
export function budgetReport(ctx) {
  const rows = ctx.rows || []
  return {
    ...base(ctx),
    title: L('Budget and actual', 'الموازنة والفعلي'),
    scope: ctx.scopeLabel || L('Entire company', 'الشركة بالكامل'),
    source: L('PVM budgets and cost ledger', 'الموازنات وسجل التكلفة في PVM'),
    state: stateOf(ctx),
    sections: [
      {
        kind: 'kpi',
        title: L('Budget against actual', 'الموازنة مقابل الفعلي'),
        items: [
          { label: L('Budget', 'الموازنة'), value: money(ctx.planned, ctx.currency) },
          { label: L('Actual', 'الفعلي'), value: money(ctx.actual, ctx.currency) },
          { label: L('Difference', 'الفرق'), value: money(ctx.difference, ctx.currency), tone: Number(ctx.difference) > 0 ? 'neg' : 'pos' },
          { label: L('Lines', 'البنود'), value: String(rows.length) },
        ],
      },
      {
        kind: 'table',
        title: L('Line by line', 'بندًا بندًا'),
        columns: [
          { key: 'branch', label: L('Branch', 'الفرع'), width: 1.8 },
          { key: 'category', label: L('Classification', 'التصنيف'), width: 1.8 },
          { key: 'budget', label: L('Budget', 'الموازنة'), width: 1.3, type: 'money', align: 'right' },
          { key: 'actual', label: L('Actual', 'الفعلي'), width: 1.3, type: 'money', align: 'right' },
          { key: 'variance', label: L('Variance', 'الانحراف'), width: 1.2, type: 'money', align: 'right' },
          { key: 'usedPct', label: L('Used', 'المستخدم'), width: 0.9, type: 'pct', align: 'right' },
        ],
        rows,
      },
    ],
  }
}

/** Period closing: the checklist, the blockers and the snapshot taken. */
export function closingReport(ctx) {
  const steps = ctx.steps || []
  const blockers = ctx.blockers || []
  return {
    ...base(ctx),
    title: L('Period closing', 'إقفال الفترة'),
    scope: L('Entire company', 'الشركة بالكامل'),
    source: L('PVM period register, cost ledger and allocation runs', 'سجل الفترات وسجل التكلفة وعمليات التوزيع'),
    state: stateOf(ctx),
    sections: [
      {
        kind: 'kpi',
        title: L('Where the close stands', 'أين يقف الإقفال'),
        items: [
          { label: L('Status', 'الحالة'), value: ctx.statusLabel || '—' },
          { label: L('Steps done', 'خطوات تمت'), value: `${ctx.doneCount || 0} / ${ctx.totalSteps || 0}` },
          { label: L('Blockers', 'معوقات'), value: String(blockers.length), tone: blockers.length ? 'neg' : 'pos' },
          { label: L('Cost entries', 'قيود التكلفة'), value: String(ctx.entryCount || 0) },
        ],
      },
      {
        kind: 'table',
        title: L('Checklist', 'قائمة التحقق'),
        columns: [
          { key: 'step', label: L('Step', 'الخطوة'), width: 3 },
          { key: 'done', label: L('Done', 'تم'), width: 1, align: 'right' },
        ],
        rows: steps,
      },
      blockers.length
        ? {
            kind: 'table',
            title: L('What still blocks the close', 'ما يمنع الإقفال'),
            columns: [
              { key: 'label', label: L('Blocker', 'المعوق'), width: 3 },
              { key: 'count', label: L('Count or amount', 'العدد أو المبلغ'), width: 1.4, align: 'right' },
            ],
            rows: blockers,
          }
        : null,
    ].filter(Boolean),
  }
}

/** Why profit moved: the bridge between two periods. */
export function driversReport(ctx) {
  const effects = ctx.effects || []
  return {
    ...base(ctx),
    title: L('Why profit moved', 'لماذا تغير الربح'),
    scope: L('Entire company', 'الشركة بالكامل'),
    source: L('PVM company statements for the two periods', 'قائمتا الشركة للفترتين'),
    state: stateOf(ctx),
    sections: [
      {
        kind: 'kpi',
        title: L('The change', 'التغير'),
        items: [
          { label: L('Previous profit', 'ربح الفترة السابقة'), value: money(ctx.previousProfit, ctx.currency) },
          { label: L('This profit', 'ربح هذه الفترة'), value: money(ctx.currentProfit, ctx.currency) },
          { label: L('Change', 'التغير'), value: money(ctx.change, ctx.currency), tone: Number(ctx.change) < 0 ? 'neg' : 'pos' },
          { label: L('Bridge closes', 'الجسر متوازن'), value: ctx.closes ? L('yes', 'نعم') && (ctx.lang === 'ar' ? 'نعم' : 'Yes') : ctx.lang === 'ar' ? 'لا' : 'No' },
        ],
      },
      {
        kind: 'table',
        title: L('Effects, in money', 'الآثار بالمبلغ'),
        columns: [
          { key: 'label', label: L('Effect', 'الأثر'), width: 3 },
          { key: 'amount', label: L('Amount', 'المبلغ'), width: 1.4, type: 'money', align: 'right' },
        ],
        rows: effects,
        note: L('Each effect is a difference between two figures the engine computed; none of them is an estimate.', 'كل أثر فرق بين رقمين حسبهما المحرك، ولا شيء منها تقدير.'),
      },
    ],
  }
}

const money = (n, currency = 'EGP') => {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '—'
  const v = Number(n)
  const abs = Math.abs(v)
  if (abs >= 1_000_000) return `${(v / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 2 })}m ${currency}`
  return `${v.toLocaleString('en-US', { maximumFractionDigits: abs < 1000 ? 2 : 0 })} ${currency}`
}
const pct = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : `${Number(n).toFixed(1)}%`)

export const REPORT_BUILDERS = {
  branch: branchReport,
  company: companyReport,
  expenses: expenseReport,
  allocation: allocationReport,
  budget: budgetReport,
  closing: closingReport,
  drivers: driversReport,
}

/** Build, render and save. Every screen calls this and nothing else. */
export async function exportReport(kind, ctx, lang = 'ar') {
  const build = REPORT_BUILDERS[kind]
  if (!build) throw new Error(`unknown report ${kind}`)
  const doc = build({ ...ctx, lang })
  const bytes = await renderReportPdf(doc, lang)
  const stamp = (doc.period || new Date().toISOString().slice(0, 7)).replace(/[^\w-]/g, '')
  savePdf(bytes, `pvm-${kind}-${stamp}-${lang}.pdf`)
  return { bytes: bytes.length, filename: `pvm-${kind}-${stamp}-${lang}.pdf` }
}
