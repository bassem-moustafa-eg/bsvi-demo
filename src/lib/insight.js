/**
 * Local analyst.
 *
 * The product's Copilot used to call a hosted model. This build answers from
 * the governed dataset with a deterministic engine instead: every figure is
 * computed from the same analytics layer the screens use, nothing leaves the
 * browser, and an answer is reproducible. It is honest about what it cannot do.
 */

import { summarise, rowsFor, branchRollup, prevMonth, delta, deriveAlerts } from '../data/analytics'

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const has = (q, words) => words.some((w) => q.includes(norm(w)))

const dirOf = (d) => (d.flat ? 'flat' : d.up ? 'up' : 'down')

const INTENTS = [
  { id: 'margin', words: ['margin', 'هامش', 'هوامش', 'ربحيه', 'profitability'] },
  { id: 'profit', words: ['profit', 'ربح', 'الارباح', 'net'] },
  { id: 'cost', words: ['cost', 'تكلفه', 'تكاليف', 'expense', 'مصروف', 'opex'] },
  { id: 'risk', words: ['par', 'risk', 'مخاطر', 'متعثر', 'تعثر', 'portfolio at risk', 'جوده المحفظه'] },
  { id: 'collection', words: ['collection', 'تحصيل', 'collection rate'] },
  { id: 'branch', words: ['branch', 'فرع', 'فروع', 'location'] },
  { id: 'plans', words: ['action plan', 'plan', 'خطه', 'خطط', 'اجراء'] },
  { id: 'priority', words: ['first', 'priority', 'ابدأ', 'اولا', 'اهم', 'fix'] },
  { id: 'trend', words: ['trend', 'اتجاه', 'شهر', 'تطور', 'move'] },
]

export function classify(question) {
  const q = norm(question)
  const found = INTENTS.filter((i) => has(q, i.words)).map((i) => i.id)
  if (found.includes('priority')) return 'priority'
  return found[0] || 'overview'
}

function pickBranch(question, branchRows) {
  const q = norm(question)
  return (
    branchRows.find((b) => {
      const en = norm(b.nameEn || '')
      const ar = norm(b.nameAr || '')
      return (en && q.includes(en)) || (ar && q.includes(ar)) || (b.code && q.includes(norm(b.code)))
    }) || null
  )
}

/**
 * @returns {{intent:string, text:string, facts:{k:string,v:string}[], to?:string}}
 */
export function answer({ question, lang, metrics, branches, month, plans, fmt, t }) {
  const isAr = lang === 'ar'
  const rows = rowsFor(metrics, month)
  const total = summarise(rows)
  const rollup = branchRollup(branches, metrics, month).filter((b) => b.revenue > 0 || b.portfolio > 0)
  const prev = prevMonth(month)
  const prevTotal = summarise(rowsFor(metrics, prev))
  const intent = classify(question)
  const named = pickBranch(question, rollup)
  const L = (en, ar) => (isAr ? ar : en)

  const money = (n) => fmt.money(Math.round(n))
  const pct = (n) => fmt.pct(n, 1)

  if (named && ['margin', 'profit', 'cost', 'risk', 'collection', 'branch', 'trend', 'overview'].includes(intent)) {
    const m = named
    const share = total.revenue > 0 ? (m.revenue / total.revenue) * 100 : 0
    return {
      intent: 'branch',
      text: L(
        `${m.nameEn} delivered ${money(m.profit)} of contribution on ${money(m.revenue)} of revenue in ${month}, a ${pct(m.margin)} margin against ${pct(total.margin)} for the group. Portfolio at risk (30+) is ${pct(m.par30)} and collections are ${pct(m.collectionRate)}.`,
        `حقق ${m.nameAr} مساهمة ${money(m.profit)} على إيراد ${money(m.revenue)} في ${month}، بهامش ${pct(m.margin)} مقابل ${pct(total.margin)} للمجموعة. مخاطر المحفظة (٣٠+ يومًا) ${pct(m.par30)} والتحصيل ${pct(m.collectionRate)}.`,
      ),
      facts: [
        { k: L('Revenue share', 'حصة الإيراد'), v: pct(share) },
        { k: L('Direct cost ratio', 'نسبة التكلفة المباشرة'), v: pct(m.directRatio) },
        { k: L('Opex ratio', 'نسبة المصروف التشغيلي'), v: pct(m.opexRatio) },
        { k: L('Cost per client', 'التكلفة لكل عميل'), v: money(m.costPerClient) },
      ],
      to: `/branches/${m.id}`,
    }
  }

  if (intent === 'margin') {
    const sorted = [...rollup].sort((a, b) => a.margin - b.margin)
    const weak = sorted[0]
    const strong = sorted[sorted.length - 1]
    return {
      intent,
      text: L(
        `Group margin is ${pct(total.margin)} in ${month}. ${weak.nameEn} is weakest at ${pct(weak.margin)}, ${strong.nameEn} strongest at ${pct(strong.margin)}. A location under the group margin is a cost or pricing question before it is a volume question.`,
        `هامش المجموعة ${pct(total.margin)} في ${month}. أضعف فرع هو ${weak.nameAr} بهامش ${pct(weak.margin)}، وأقواه ${strong.nameAr} بهامش ${pct(strong.margin)}. الفرع الأدنى من هامش المجموعة مسألة تكلفة أو تسعير قبل أن يكون مسألة حجم.`,
      ),
      facts: [
        { k: L('Weakest', 'الأضعف'), v: `${isAr ? weak.nameAr : weak.nameEn} · ${pct(weak.margin)}` },
        { k: L('Strongest', 'الأقوى'), v: `${isAr ? strong.nameAr : strong.nameEn} · ${pct(strong.margin)}` },
        { k: L('Spread', 'الفارق'), v: fmt.pts(strong.margin - weak.margin) + ' pts' },
      ],
      to: '/profit',
    }
  }

  if (intent === 'profit') {
    const d = delta(total.profit, prevTotal.profit)
    return {
      intent,
      text: L(
        `Contribution is ${money(total.profit)} on ${money(total.revenue)} of revenue in ${month}, a ${pct(total.margin)} margin. That is ${dirOf(d) === 'up' ? 'up' : dirOf(d) === 'down' ? 'down' : 'flat'} ${pct(Math.abs(d.pct || 0))} on ${prev}.`,
        `المساهمة ${money(total.profit)} على إيراد ${money(total.revenue)} في ${month}، بهامش ${pct(total.margin)}. أي ${dirOf(d) === 'up' ? 'ارتفاع' : dirOf(d) === 'down' ? 'انخفاض' : 'ثبات'} ${pct(Math.abs(d.pct || 0))} مقارنة بـ ${prev}.`,
      ),
      facts: [
        { k: L('Revenue', 'الإيراد'), v: money(total.revenue) },
        { k: L('Direct cost', 'التكلفة المباشرة'), v: money(total.directCost) },
        { k: L('Operating cost', 'المصروف التشغيلي'), v: money(total.opex) },
        { k: L('Portfolio', 'المحفظة'), v: money(total.portfolio) },
      ],
      to: '/executive',
    }
  }

  if (intent === 'cost') {
    const worst = [...rollup]
      .map((b) => ({ ...b, gap: b.opexRatio - (total.opexRatio || 0) }))
      .sort((a, b) => b.gap - a.gap)[0]
    return {
      intent,
      text: L(
        `Cost is ${money(total.cost)} against ${money(total.revenue)} of revenue: direct ${pct(total.directRatio)} and operating ${pct(total.opexRatio)} of revenue. ${worst.nameEn} runs its operating cost ${fmt.pts(worst.gap)} points above the group ratio, the clearest place to look first.`,
        `التكلفة ${money(total.cost)} مقابل إيراد ${money(total.revenue)}: مباشرة ${pct(total.directRatio)} وتشغيلية ${pct(total.opexRatio)} من الإيراد. ${worst.nameAr} يتجاوز نسبة المجموعة في المصروف التشغيلي بـ ${fmt.pts(worst.gap)} نقطة، وهو أوضح موضع للبدء.`,
      ),
      facts: [
        { k: L('Cost per client', 'التكلفة لكل عميل'), v: money(total.costPerClient) },
        { k: L('Profit per client', 'الربح لكل عميل'), v: money(total.profitPerClient) },
        { k: L('Highest opex ratio', 'أعلى نسبة مصروف'), v: `${isAr ? worst.nameAr : worst.nameEn} · ${pct(worst.opexRatio)}` },
      ],
      to: '/cost',
    }
  }

  if (intent === 'risk') {
    const worst = [...rollup].sort((a, b) => b.par30 - a.par30)[0]
    const alerts = deriveAlerts(rollup, metrics, month)
    return {
      intent,
      text: L(
        `Portfolio at risk (30+) is ${pct(total.par30)} for the group and ${pct(worst.par30)} in ${worst.nameEn}, the highest in scope. ${alerts.length} signal(s) are open for this month, and the tolerance in the metric registry is ${pct(8)}.`,
        `مخاطر المحفظة (٣٠+ يومًا) ${pct(total.par30)} للمجموعة و${pct(worst.par30)} في ${worst.nameAr}، وهو الأعلى داخل النطاق. هناك ${alerts.length} إشارة مفتوحة هذا الشهر، والحد المسموح في سجل المؤشرات ${pct(8)}.`,
      ),
      facts: [
        { k: L('Group PAR 30', 'مخاطر المجموعة'), v: pct(total.par30) },
        { k: L('Highest branch', 'أعلى فرع'), v: `${isAr ? worst.nameAr : worst.nameEn} · ${pct(worst.par30)}` },
        { k: L('Open signals', 'إشارات مفتوحة'), v: String(alerts.length) },
      ],
      to: '/early-warning',
    }
  }

  if (intent === 'collection') {
    const worst = [...rollup].sort((a, b) => a.collectionRate - b.collectionRate)[0]
    return {
      intent,
      text: L(
        `Collections are ${pct(total.collectionRate)} for the group against a ${pct(90)} floor. ${worst.nameEn} is lowest at ${pct(worst.collectionRate)}.`,
        `التحصيل ${pct(total.collectionRate)} للمجموعة مقابل حد أدنى ${pct(90)}. أدنى فرع هو ${worst.nameAr} بنسبة ${pct(worst.collectionRate)}.`,
      ),
      facts: [
        { k: L('Group', 'المجموعة'), v: pct(total.collectionRate) },
        { k: L('Lowest', 'الأدنى'), v: `${isAr ? worst.nameAr : worst.nameEn} · ${pct(worst.collectionRate)}` },
      ],
      to: '/early-warning',
    }
  }

  if (intent === 'plans') {
    const open = (plans || []).filter((p) => p.status !== 'done' && p.status !== 'closed')
    const value = open.reduce((n, p) => n + (Number(p.impact) || 0), 0)
    return {
      intent,
      text: L(
        `${open.length} action plan(s) are open with ${money(value)} of stated impact. Progress is tracked against each plan's owner and due date on the Action Plans screen.`,
        `${open.length} خطة عمل مفتوحة بإجمالي أثر معلن ${money(value)}. تُتابع نسبة الإنجاز مقابل المسؤول وتاريخ الاستحقاق في شاشة خطط العمل.`,
      ),
      facts: open.slice(0, 3).map((p) => ({
        k: isAr ? p.titleAr : p.titleEn,
        v: `${Number(p.progress) || 0}%`,
      })),
      to: '/action-plans',
    }
  }

  if (intent === 'priority') {
    const alerts = deriveAlerts(rollup, metrics, month)
    const top = alerts[0]
    return {
      intent,
      text: top
        ? L(
            `Start with the strongest signal: ${top.branchNameEn || top.branchId} is flagged on ${top.kind || 'performance'} for ${month}. Fixing a branch below the group margin usually returns more than chasing the best performer, and the plan needs an owner and a due date before it changes anything.`,
            `ابدأ بأقوى إشارة: ${top.branchNameAr || top.branchId} مُعلَّم على ${top.kind || 'الأداء'} لشهر ${month}. معالجة فرع تحت هامش المجموعة تعود عادةً بأكثر من ملاحقة الأفضل، والخطة تحتاج مسؤولًا وتاريخ استحقاق قبل أن تغيّر شيئًا.`,
          )
        : L(
            `No signal is open for ${month}: every branch in scope is inside the tolerances for margin, portfolio at risk and collections.`,
            `لا توجد إشارة مفتوحة لشهر ${month}: كل فرع داخل النطاق ضمن الحدود المسموحة للهامش والمخاطر والتحصيل.`,
          ),
      facts: alerts.slice(0, 3).map((a) => ({
        k: isAr ? a.branchNameAr || a.branchId : a.branchNameEn || a.branchId,
        v: String(a.kind || a.severity || ''),
      })),
      to: '/early-warning',
    }
  }

  if (intent === 'trend') {
    const d = delta(total.revenue, prevTotal.revenue)
    return {
      intent,
      text: L(
        `Revenue moved ${dirOf(d) === 'up' ? 'up' : dirOf(d) === 'down' ? 'down' : 'flat'} ${pct(Math.abs(d.pct || 0))} from ${prev} to ${month}, while contribution moved ${(() => {
          const p = delta(total.profit, prevTotal.profit)
          return `${dirOf(p) === 'up' ? 'up' : dirOf(p) === 'down' ? 'down' : 'flat'} ${pct(Math.abs(p.pct || 0))}`
        })()}.`,
        `تحرك الإيراد ${dirOf(d) === 'up' ? 'بالارتفاع' : dirOf(d) === 'down' ? 'بالانخفاض' : 'بالثبات'} ${pct(Math.abs(d.pct || 0))} من ${prev} إلى ${month}، بينما تحركت المساهمة ${(() => {
          const p = delta(total.profit, prevTotal.profit)
          return `${dirOf(p) === 'up' ? 'بالارتفاع' : dirOf(p) === 'down' ? 'بالانخفاض' : 'بالثبات'} ${pct(Math.abs(p.pct || 0))}`
        })()}.`,
      ),
      facts: [
        { k: L('Revenue', 'الإيراد'), v: money(total.revenue) },
        { k: L('Contribution', 'المساهمة'), v: money(total.profit) },
        { k: L('Margin', 'الهامش'), v: pct(total.margin) },
      ],
      to: '/performance',
    }
  }

  return {
    intent: 'overview',
    text: L(
      `For ${month}, ${rollup.length} branches in your scope reported ${money(total.revenue)} of revenue, ${money(total.profit)} of contribution (${pct(total.margin)} margin), portfolio at risk of ${pct(total.par30)} and collections of ${pct(total.collectionRate)}.`,
      `لشهر ${month}، أبلغ ${rollup.length} فرعًا داخل نطاقك عن إيراد ${money(total.revenue)} ومساهمة ${money(total.profit)} (هامش ${pct(total.margin)}) ومخاطر محفظة ${pct(total.par30)} وتحصيل ${pct(total.collectionRate)}.`,
    ),
    facts: [
      { k: L('Branches', 'الفروع'), v: String(rollup.length) },
      { k: L('Clients', 'العملاء'), v: fmt.num(total.clients) },
      { k: L('Portfolio', 'المحفظة'), v: money(total.portfolio) },
      { k: L('Cost per client', 'التكلفة لكل عميل'), v: money(total.costPerClient) },
    ],
    to: '/executive',
  }
}

export const suggestions = ['copilot.suggest1', 'copilot.suggest2', 'copilot.suggest3', 'copilot.suggest4']

export default { answer, classify, suggestions }
