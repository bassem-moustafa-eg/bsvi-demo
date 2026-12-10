/**
 * BSVI moves — the action each weak indicator calls for.
 *
 * A move is a proposal derived from the evidence on the diagnosis screen: it
 * names the indicator that triggered it and, where the data supports one, a
 * transparent money estimate. It becomes work only when someone writes it into
 * the action-plan register, which is what the screen's button does.
 */

export const MOVE_CATALOGUE = {
  margin: {
    priority: 'high',
    days: 60,
    basis: { kind: 'revenue', rate: 0.02 },
    titleEn: 'Margin recovery sprint',
    titleAr: 'خطة استعادة الهامش',
    descEn:
      'Reprice the book and take direct cost per client down until net margin clears the 18% floor. Weekly margin read for two months, then a go/no-go on the pricing change.',
    descAr:
      'إعادة تسعير المحفظة وخفض التكلفة المباشرة لكل عميل حتى يتجاوز هامش صافي الربح حد 18%. قراءة أسبوعية للهامش لمدة شهرين، ثم قرار بالاستمرار أو التعديل.',
  },
  'revenue-growth': {
    priority: 'high',
    days: 45,
    basis: { kind: 'revenue', rate: 0.015 },
    titleEn: 'Revenue re-activation',
    titleAr: 'إعادة تنشيط الإيراد',
    descEn:
      'Work the lapsed and low-utilisation clients back into disbursement, with a named owner per branch and a weekly count of reactivated clients.',
    descAr:
      'إعادة العملاء المتوقفين وقليلي الاستخدام إلى الصرف، بمسؤول محدد لكل فرع وعدّ أسبوعي للعملاء الذين عادوا للنشاط.',
  },
  'cost-ratio': {
    priority: 'high',
    days: 60,
    basis: { kind: 'cost', rate: 0.01 },
    titleEn: 'Cost line review',
    titleAr: 'مراجعة بنود التكلفة',
    descEn:
      'Take the two largest cost lines to the branch P&L, agree a ceiling for each, and report actual against the ceiling every month.',
    descAr:
      'أخذ أكبر بندين في التكلفة إلى قائمة أرباح الفرع، والاتفاق على سقف لكل منهما، وعرض الفعلي مقابل السقف شهريًا.',
  },
  'profitable-locations': {
    priority: 'high',
    days: 90,
    basis: null,
    titleEn: 'Turnaround plan for loss-making locations',
    titleAr: 'خطة إنقاذ للمواقع الخاسرة',
    descEn:
      'One page per loss-making branch: what it would take to cover its cost, the two levers with the shortest payback, and a date to decide whether to hold, merge or close.',
    descAr:
      'صفحة واحدة لكل فرع خاسر: ما يلزم لتغطية تكلفته، والرافعتان الأسرع أثرًا، وتاريخ محدد للقرار: استمرار أو دمج أو إغلاق.',
  },
  collection: {
    priority: 'high',
    days: 30,
    basis: { kind: 'portfolio', rate: 0.01 },
    titleEn: 'Collections cadence',
    titleAr: 'إيقاع التحصيل',
    descEn:
      'Fix a daily call list from the ageing report, assign it by officer, and report collection rate against the 90% floor every week until it holds.',
    descAr:
      'تحديد قائمة اتصال يومية من تقرير الأعمار، وتوزيعها على مسؤولي الائتمان، وعرض نسبة التحصيل مقابل حد 90% أسبوعيًا حتى تستقر.',
  },
  par: {
    priority: 'high',
    days: 45,
    basis: { kind: 'par', rate: 0.25 },
    titleEn: 'Portfolio-at-risk containment',
    titleAr: 'احتواء مخاطر المحفظة',
    descEn:
      'Move every 30+ account into a named workout list with a next action and a date, and stop new disbursement to the segments driving the drift.',
    descAr:
      'نقل كل حساب متأخر 30 يومًا أو أكثر إلى قائمة معالجة باسم مسؤول وإجراء تالٍ وتاريخ، ووقف الصرف الجديد للشرائح التي تسبب التدهور.',
  },
  scale: {
    priority: 'medium',
    days: 90,
    basis: null,
    titleEn: 'Client growth and capacity',
    titleAr: 'نمو العملاء والطاقة',
    descEn:
      'Set a client-growth target per officer, check it against the branch capacity you can actually serve, and review the mix monthly.',
    descAr:
      'تحديد هدف لنمو العملاء لكل مسؤول، ومقارنته بالطاقة التي يستطيع الفرع خدمتها فعليًا، ومراجعة المزيج شهريًا.',
  },
  'initiative-progress': {
    priority: 'medium',
    days: 30,
    basis: null,
    titleEn: 'Unblock stalled initiatives',
    titleAr: 'إزالة عوائق المبادرات المتوقفة',
    descEn:
      'Every initiative below 40% progress gets one named blocker and one decision date in the next review; anything without an owner is closed, not carried.',
    descAr:
      'كل مبادرة تقدمها أقل من 40% تحصل على عائق محدد وتاريخ قرار في المراجعة القادمة، وأي مبادرة بلا مسؤول تُغلق ولا تُرحّل.',
  },
  'overdue-initiatives': {
    priority: 'high',
    days: 21,
    basis: null,
    titleEn: 'Clear the overdue initiative backlog',
    titleAr: 'تصفية المبادرات المتأخرة',
    descEn:
      'Re-date, re-scope or close every overdue action in one sitting. An overdue action that nobody has touched is a decision that was never really taken.',
    descAr:
      'إعادة تحديد موعد أو نطاق كل إجراء متأخر أو إغلاقه في جلسة واحدة. الإجراء المتأخر الذي لم يمسّه أحد هو قرار لم يُتخذ فعليًا.',
  },
  'expected-impact': {
    priority: 'medium',
    days: 30,
    basis: null,
    titleEn: 'Re-baseline expected impact',
    titleAr: 'إعادة تأسيس الأثر المتوقع',
    descEn:
      'Attach a measurable basis to each open action, or mark it as unquantified. An impact figure with no basis cannot be checked later.',
    descAr:
      'إرفاق أساس قابل للقياس لكل إجراء مفتوح، أو وسمه بأنه غير مقدّر. رقم أثر بلا أساس لا يمكن التحقق منه لاحقًا.',
  },
  'review-discipline': {
    priority: 'medium',
    days: 30,
    basis: null,
    titleEn: 'Monthly review discipline',
    titleAr: 'انتظام المراجعة الشهرية',
    descEn:
      'Book the review before the month closes, with the pack circulated two days ahead: numbers, decisions, owners, dates.',
    descAr:
      'تحديد موعد المراجعة قبل إغلاق الشهر، وإرسال الملف قبلها بيومين: الأرقام والقرارات والمسؤولون والتواريخ.',
  },
  'follow-through': {
    priority: 'medium',
    days: 45,
    basis: null,
    titleEn: 'Action follow-through routine',
    titleAr: 'روتين متابعة الإجراءات',
    descEn:
      'A ten-minute weekly pass over open actions: what moved, what did not, and what changes today. Progress updated in the register, not in memory.',
    descAr:
      'جلسة أسبوعية عشر دقائق على الإجراءات المفتوحة: ما تحرك، وما لم يتحرك، وما سيتغير اليوم. يُحدّث التقدم في السجل لا في الذاكرة.',
  },
  'governance-activity': {
    priority: 'low',
    days: 30,
    basis: null,
    titleEn: 'Approval cadence',
    titleAr: 'انتظام الاعتمادات',
    descEn:
      'Agree a service level for approvals, name a deputy for each approver, and show the pending count in the weekly review.',
    descAr:
      'الاتفاق على مدة قصوى للاعتماد، وتعيين بديل لكل معتمد، وعرض عدد الطلبات المعلقة في المراجعة الأسبوعية.',
  },
  completeness: {
    priority: 'high',
    days: 14,
    basis: null,
    titleEn: 'Close the monthly data gaps',
    titleAr: 'إغلاق فجوات البيانات الشهرية',
    descEn:
      'List the branches and fields that did not report, chase them with a deadline, and do not close the month on a partial pack.',
    descAr:
      'حصر الفروع والحقول التي لم تُرسل بياناتها، ومتابعتها بموعد نهائي، وعدم إغلاق الشهر على ملف ناقص.',
  },
  freshness: {
    priority: 'high',
    days: 14,
    basis: null,
    titleEn: 'Post the current month on time',
    titleAr: 'رفع بيانات الشهر في موعدها',
    descEn:
      'Agree the posting day, and treat a late month as a finding in the review rather than a quiet gap in the trend.',
    descAr:
      'الاتفاق على يوم ثابت لرفع البيانات، والتعامل مع تأخر الشهر كملاحظة في المراجعة لا كفجوة صامتة في الاتجاه.',
  },
  traceability: {
    priority: 'medium',
    days: 30,
    basis: null,
    titleEn: 'Evidence trail for reported figures',
    titleAr: 'أثر الأدلة للأرقام المعروضة',
    descEn:
      'Attach the source document to each reported figure that matters to a decision, so a number can be traced back without a meeting.',
    descAr:
      'إرفاق المستند المصدر لكل رقم معروض يؤثر على قرار، حتى يمكن تتبع الرقم دون اجتماع.',
  },
}

const FALLBACK = {
  priority: 'medium',
  days: 45,
  basis: null,
  titleEn: 'Lift this indicator',
  titleAr: 'تحسين هذا المؤشر',
  descEn: 'Agree one change that moves this indicator, name an owner and a date, and check it in the next review.',
  descAr: 'الاتفاق على تغيير واحد يحرك هذا المؤشر، وتحديد مسؤول وتاريخ، ومراجعته في الاجتماع القادم.',
}

export const moveFor = (indicatorId) => MOVE_CATALOGUE[indicatorId] || FALLBACK

/** Transparent money estimate; zero when the evidence supports none. */
export function estimateImpact(basis, totals) {
  if (!basis || !totals) return 0
  const { kind, rate } = basis
  const t = totals || {}
  if (kind === 'revenue') return Math.round((t.revenue || 0) * rate * 12)
  if (kind === 'cost') return Math.round((t.cost || 0) * rate * 12)
  if (kind === 'portfolio') return Math.round((t.portfolio || 0) * rate * 12)
  if (kind === 'par') return Math.round((t.portfolio || 0) * ((t.par30 || 0) / 100) * rate * 12)
  return 0
}

export const basisKey = (basis) => {
  if (!basis) return 'bsvi.dx.basisNone'
  return {
    revenue: 'bsvi.dx.basisRevenue',
    cost: 'bsvi.dx.basisCost',
    portfolio: 'bsvi.dx.basisPortfolio',
    par: 'bsvi.dx.basisPar',
  }[basis.kind] || 'bsvi.dx.basisNone'
}
