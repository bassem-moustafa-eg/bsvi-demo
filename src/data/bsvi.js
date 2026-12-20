/**
 * PVM BSVI layer — pure logic, no UI, no data access.
 *
 * BSVI = Strategic, Behavioral, Financial, Operational, Analytical intelligence,
 * connected to Managerial Decision Intelligence (MDI) and Sustainable
 * Organizational Value (SOV).
 *
 * Framework reference: "The BSVI Framework: An Integrative Conceptual Framework
 * for Decision Intelligence and Sustainable Organizational Value Creation",
 * DOI 10.5281/zenodo.21322775.
 *
 * Status of the measurement: BSVI is a CONCEPTUAL framework. The composite
 * indicator produced here is provisional, documented, versioned and
 * configurable — its weights are a management judgement, not an empirically
 * validated scale, and it carries no predictive validity claim.
 */

import { delta, healthScore, prevMonth, summarise } from './analytics'

export const BSVI_FRAMEWORK = {
  name: 'BSVI Framework',
  doi: '10.5281/zenodo.21322775',
  version: 'pvm-bsvi-v1',
  status: 'provisional',
  noteEn:
    'Five conceptual dimensions feed Managerial Decision Intelligence (MDI), which produces decisions and actions whose measured outcomes feed Sustainable Organizational Value (SOV) and the next cycle. The composite is provisional: the published framework proposes a measurement scale that still requires empirical validation.',
  noteAr:
    'خمسة أبعاد مفاهيمية تغذي ذكاء القرار الإداري (MDI) الذي ينتج قرارات وإجراءات تُقاس نتائجها لتغذي القيمة التنظيمية المستدامة (SOV) والدورة التالية. المؤشر المركب مؤقت: الإطار المنشور يقترح مقياسًا لا يزال بحاجة إلى تحقق تجريبي.',
}

export const BSVI_DIMENSIONS = [
  {
    id: 'strategic',
    letter: 'S',
    nameEn: 'Strategic intelligence',
    nameAr: 'الذكاء الاستراتيجي',
    defEn: 'Whether stated objectives are moving, whether initiatives are executing, and whether resources point the same way as the strategy.',
    defAr: 'هل تتحرك الأهداف المعلنة، وهل تُنفَّذ المبادرات، وهل تتجه الموارد في الاتجاه نفسه للاستراتيجية.',
    askEn: 'Are we delivering the plan we committed to?',
    askAr: 'هل ننجز الخطة التي التزمنا بها؟',
  },
  {
    id: 'behavioral',
    letter: 'B',
    nameEn: 'Behavioral intelligence',
    nameAr: 'الذكاء السلوكي',
    defEn: 'Aggregated, proportionate work indicators: follow-through on actions, review discipline, approval timeliness and handover hygiene. Aggregated only — never individual profiling.',
    defAr: 'مؤشرات عمل مجمّعة ومتناسبة: متابعة الإجراءات، والانضباط في المراجعة، وتوقيت الاعتماد، وجودة التسليم. مجمّعة فقط — دون تنميط فردي.',
    askEn: 'Does the organization actually execute what it decides?',
    askAr: 'هل تنفّذ المؤسسة فعليًا ما تقرره؟',
  },
  {
    id: 'financial',
    letter: 'F',
    nameEn: 'Financial intelligence',
    nameAr: 'الذكاء المالي',
    defEn: 'Revenue, cost, margin, unit economics and budget variance, using approved metric definitions only.',
    defAr: 'الإيراد والتكلفة والهامش واقتصاديات الوحدة وانحراف الموازنة، بالتعريفات المعتمدة للمؤشرات فقط.',
    askEn: 'Is the business creating value or consuming it?',
    askAr: 'هل يخلق النشاط قيمة أم يستهلكها؟',
  },
  {
    id: 'operational',
    letter: 'O',
    nameEn: 'Operational intelligence',
    nameAr: 'الذكاء التشغيلي',
    defEn: 'Productivity, capacity use, service quality, process completion and loss control at the location level.',
    defAr: 'الإنتاجية واستخدام الطاقة والجودة وإتمام العمليات وضبط الفاقد على مستوى الموقع.',
    askEn: 'Can the operation deliver reliably at the current load?',
    askAr: 'هل تستطيع العملية التنفيذ بموثوقية عند الحمل الحالي؟',
  },
  {
    id: 'analytical',
    letter: 'A',
    nameEn: 'Analytical intelligence',
    nameAr: 'الذكاء التحليلي',
    defEn: 'Completeness, accuracy, freshness, consistency, traceability and coverage of the evidence the other four dimensions rest on.',
    defAr: 'اكتمال الأدلة ودقتها وحداثتها واتساقها وإمكانية تتبعها وتغطيتها، وهي أساس الأبعاد الأربعة الأخرى.',
    askEn: 'Can we trust the numbers we are deciding with?',
    askAr: 'هل يمكننا الوثوق بالأرقام التي نقرر بها؟',
  },
]

export const dimensionById = (id) => BSVI_DIMENSIONS.find((d) => d.id === id) || null

export const DEFAULT_WEIGHTS = { strategic: 20, behavioral: 20, financial: 25, operational: 25, analytical: 10 }

const clamp = (v) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0))
const ratio = (value, target) => (target > 0 ? clamp((value / target) * 100) : null)

/**
 * Build the indicator set for a scope. Every indicator carries its own
 * evidence source and a status, so a dimension can be judged on what is
 * actually measured rather than on a single headline number.
 */
export function bsviIndicators({ month, branchRows, metrics, plans, reviews, audit, metricDefs, months, currencyLabel, sourceCounts }) {
  const out = []
  const add = (ind) => out.push(ind)

  const totals = summarise(branchRows || [])
  const prev = prevMonth(month)
  const prevRows = prev ? (metrics || []).filter((m) => m.month === prev && (branchRows || []).some((b) => b.id === m.branchId)) : []
  const prevTotals = prevRows.length ? summarise(prevRows) : null
  const revenueDelta = prevTotals ? delta(totals.revenue, prevTotals.revenue) : null

  // ── Financial ────────────────────────────────────────────
  add({
    id: 'margin',
    dimension: 'financial',
    nameEn: 'Net profit margin',
    nameAr: 'هامش صافي الربح',
    value: totals.margin,
    unit: 'percent',
    target: 18,
    score: ratio(totals.margin, 18),
    evidence: 'branch_metrics revenue, directCost, opex',
    evidenceKey: 'ev.margin',
    status: 'measured',
  })
  add({
    id: 'revenue-growth',
    dimension: 'financial',
    nameEn: 'Revenue movement vs previous period',
    nameAr: 'حركة الإيراد مقارنة بالفترة السابقة',
    value: revenueDelta ? revenueDelta.pct : null,
    unit: 'percentDelta',
    target: 0,
    score: revenueDelta ? clamp(50 + revenueDelta.pct * 2.5) : null,
    evidence: 'branch_metrics revenue, two consecutive periods',
    evidenceKey: 'ev.revenue',
    status: revenueDelta ? 'measured' : 'not-measured',
  })
  add({
    id: 'cost-ratio',
    dimension: 'financial',
    nameEn: 'Cost-to-revenue ratio',
    nameAr: 'نسبة التكلفة إلى الإيراد',
    value: totals.revenue > 0 ? (totals.cost / totals.revenue) * 100 : null,
    unit: 'percent',
    target: 82,
    lowerIsBetter: true,
    score: totals.revenue > 0 ? clamp(100 - ((totals.cost / totals.revenue) * 100 - 82) * 2.5) : null,
    evidence: 'branch_metrics directCost, opex, revenue',
    evidenceKey: 'ev.cost',
    status: totals.revenue > 0 ? 'measured' : 'not-measured',
  })
  add({
    id: 'profitable-locations',
    dimension: 'financial',
    nameEn: 'Locations covering their cost',
    nameAr: 'المواقع التي تغطي تكلفتها',
    value: (branchRows || []).length ? (branchRows.filter((b) => b.profit > 0).length / branchRows.length) * 100 : null,
    unit: 'percent',
    target: 100,
    score: (branchRows || []).length ? (branchRows.filter((b) => b.profit > 0).length / branchRows.length) * 100 : null,
    evidence: 'derived net profit per location this period',
    evidenceKey: 'ev.locations',
    status: (branchRows || []).length ? 'measured' : 'not-measured',
  })

  // ── Operational ──────────────────────────────────────────
  add({
    id: 'collection',
    dimension: 'operational',
    nameEn: 'Collection rate (portfolio-weighted)',
    nameAr: 'نسبة التحصيل (مرجّحة بالمحفظة)',
    value: totals.collectionRate,
    unit: 'percent',
    target: 95,
    score: ratio(totals.collectionRate, 95),
    evidence: 'branch_metrics collectionRate weighted by portfolio',
    evidenceKey: 'ev.collection',
    status: totals.portfolio > 0 ? 'measured' : 'not-measured',
  })
  add({
    id: 'par',
    dimension: 'operational',
    nameEn: 'Portfolio at risk 30+',
    nameAr: 'المحفظة المعرضة للخطر 30+',
    value: totals.par30,
    unit: 'percent',
    target: 8,
    lowerIsBetter: true,
    score: clamp(100 - (totals.par30 / 8) * 40),
    evidence: 'branch_metrics par30 weighted by portfolio',
    evidenceKey: 'ev.par',
    status: totals.portfolio > 0 ? 'measured' : 'not-measured',
  })
  add({
    id: 'scale',
    dimension: 'operational',
    nameEn: 'Active clients served',
    nameAr: 'العملاء النشطون المخدومون',
    value: totals.clients,
    unit: 'count',
    target: null,
    score: null,
    evidence: 'branch_metrics clients',
    evidenceKey: 'ev.clients',
    status: totals.clients > 0 ? 'measured' : 'not-measured',
    noTarget: true,
  })

  // ── Strategic ────────────────────────────────────────────
  const activePlans = (plans || []).filter((p) => p.status !== 'cancelled')
  const avgProgress = activePlans.length ? activePlans.reduce((s, p) => s + (Number(p.progress) || 0), 0) / activePlans.length : null
  const now = Date.now()
  const overdue = activePlans.filter((p) => p.dueDate && new Date(p.dueDate).getTime() < now && (Number(p.progress) || 0) < 100)
  add({
    id: 'initiative-progress',
    dimension: 'strategic',
    nameEn: 'Average initiative progress',
    nameAr: 'متوسط تقدم المبادرات',
    value: avgProgress,
    unit: 'percent',
    target: 70,
    score: avgProgress == null ? null : ratio(avgProgress, 70),
    evidence: 'action_plans progress across active plans',
    evidenceKey: 'ev.initiatives',
    status: avgProgress == null ? 'not-measured' : 'measured',
  })
  add({
    id: 'overdue-initiatives',
    dimension: 'strategic',
    nameEn: 'Overdue initiatives still open',
    nameAr: 'مبادرات متأخرة لا تزال مفتوحة',
    value: overdue.length,
    unit: 'count',
    target: 0,
    lowerIsBetter: true,
    score: activePlans.length ? clamp(100 - (overdue.length / activePlans.length) * 100) : null,
    evidence: 'action_plans dueDate vs progress',
    evidenceKey: 'ev.overdue',
    status: activePlans.length ? 'measured' : 'not-measured',
  })
  add({
    id: 'expected-impact',
    dimension: 'strategic',
    nameEn: 'Expected annual impact of active plans',
    nameAr: 'الأثر السنوي المتوقع للخطط النشطة',
    value: activePlans.reduce((s, p) => s + (Number(p.impact) || 0), 0),
    unit: 'currency',
    target: null,
    score: null,
    evidence: 'action_plans impact field, owner-declared estimates',
    evidenceKey: 'ev.impact',
    status: activePlans.length ? 'measured' : 'not-measured',
    noTarget: true,
    caveatKey: 'cav.declared',
  })

  // ── Behavioral (aggregated only) ─────────────────────────
  const reviewRows = reviews || []
  const decided = reviewRows.filter((r) => r.decision)
  add({
    id: 'review-discipline',
    dimension: 'behavioral',
    nameEn: 'Access reviews with a recorded decision',
    nameAr: 'مراجعات وصول بقرار مسجّل',
    value: reviewRows.length ? (decided.length / reviewRows.length) * 100 : null,
    unit: 'percent',
    target: 100,
    score: reviewRows.length ? (decided.length / reviewRows.length) * 100 : null,
    evidence: 'access_reviews decision field',
    evidenceKey: 'ev.reviews',
    status: reviewRows.length ? 'measured' : 'not-measured',
  })
  add({
    id: 'follow-through',
    dimension: 'behavioral',
    nameEn: 'Plans showing recorded movement',
    nameAr: 'خطط بها تقدم مسجّل',
    value: activePlans.length ? (activePlans.filter((p) => (Number(p.progress) || 0) > 0).length / activePlans.length) * 100 : null,
    unit: 'percent',
    target: 100,
    score: activePlans.length ? (activePlans.filter((p) => (Number(p.progress) || 0) > 0).length / activePlans.length) * 100 : null,
    evidence: 'action_plans progress > 0',
    evidenceKey: 'ev.followThrough',
    status: activePlans.length ? 'measured' : 'not-measured',
  })
  add({
    id: 'governance-activity',
    dimension: 'behavioral',
    nameEn: 'Administrative actions on record',
    nameAr: 'إجراءات إدارية مسجّلة',
    value: (audit || []).length,
    unit: 'count',
    target: null,
    score: null,
    evidence: 'audit_events, last 250 events',
    evidenceKey: 'ev.audit',
    status: (audit || []).length ? 'measured' : 'not-measured',
    noTarget: true,
    caveatKey: 'cav.activity',
  })

  // ── Analytical ───────────────────────────────────────────
  const expectedRows = (branchRows || []).length * (months || []).length
  const rowsInScope = (metrics || []).filter((m) => (branchRows || []).some((b) => b.id === m.branchId)).length
  const completeness = expectedRows ? (rowsInScope / expectedRows) * 100 : null
  add({
    id: 'completeness',
    dimension: 'analytical',
    nameEn: 'Period × location completeness',
    nameAr: 'اكتمال الفترة × الموقع',
    value: completeness,
    unit: 'percent',
    target: 100,
    score: completeness == null ? null : clamp(completeness),
    evidence: `${rowsInScope} reported rows against ${expectedRows} expected`,
    evidenceKey: 'ev.completeness',
    status: completeness == null ? 'not-measured' : 'measured',
  })
  const latest = (months || [])[(months || []).length - 1]
  add({
    id: 'freshness',
    dimension: 'analytical',
    nameEn: 'Latest reported period',
    nameAr: 'أحدث فترة مُبلَّغة',
    value: latest || null,
    unit: 'month',
    target: null,
    score: null,
    evidence: 'branch_metrics month field',
    evidenceKey: 'ev.freshness',
    status: latest ? 'measured' : 'not-measured',
    noTarget: true,
  })
  add({
    id: 'traceability',
    dimension: 'analytical',
    nameEn: 'Metrics with a documented definition',
    nameAr: 'مؤشرات بتعريف موثّق',
    value: (metricDefs || []).length,
    unit: 'count',
    target: null,
    score: (metricDefs || []).length >= 12 ? 100 : ((metricDefs || []).length / 12) * 100,
    evidence: 'metric_definitions: definition, formula, numerator, denominator, owner, version',
    evidenceKey: 'ev.traceability',
    status: (metricDefs || []).length ? 'measured' : 'not-measured',
    noTarget: true,
  })

  // Every figure says where it came from. The financial, operational and
  // completeness figures rest on the month's data rows, so they carry that
  // month's provenance: approved entries, imported history, or a mix. The
  // strategic and behavioural figures rest on the app's own records.
  const metricProvenance = provenanceOf(sourceCounts)
  return out.map((i) =>
    METRIC_BACKED.has(i.id) ? { ...i, provenance: metricProvenance } : { ...i, provenance: 'app' },
  )
}

const METRIC_BACKED = new Set([
  'margin',
  'revenue-growth',
  'cost-ratio',
  'profitable-locations',
  'collection',
  'par',
  'scale',
  'completeness',
])

function provenanceOf(counts) {
  const entries = Number(counts?.entries) || 0
  const imported = Number(counts?.imported) || 0
  if (!entries && !imported) return 'none'
  if (!imported) return 'entries'
  if (!entries) return 'imported'
  return 'mixed'
}

/** Per-dimension summary: provisional score over measured indicators only. */
export function dimensionSummary(indicators) {
  return BSVI_DIMENSIONS.map((dim) => {
    const rows = indicators.filter((i) => i.dimension === dim.id)
    const scored = rows.filter((i) => i.score != null)
    const score = scored.length ? Math.round(scored.reduce((s, i) => s + i.score, 0) / scored.length) : null
    const gaps = rows.filter((i) => i.score == null || i.score < 55)
    // How much of this dimension's score rests on approved entries rather
    // than on imported history. Read by the composite, printed beside it.
    const entriesBacked = scored.filter((i) => i.provenance === 'entries').length
    const appBacked = scored.filter((i) => i.provenance === 'app').length
    // A figure backed by approved entries counts in full; the app's own
    // records count in full; a figure that mixes entries with imported
    // history counts half; a figure built only on imported history counts
    // nothing, because it does not measure this month's approved activity.
    const coverWeight = (prov) => (prov === 'entries' || prov === 'app' ? 1 : prov === 'mixed' ? 0.5 : 0)
    const covered = scored.reduce((n, i) => n + coverWeight(i.provenance), 0)
    return {
      ...dim,
      indicators: rows,
      score,
      measured: scored.length,
      total: rows.length,
      coverage: rows.length ? Math.round((scored.length / rows.length) * 100) : 0,
      entriesBacked,
      appBacked,
      entriesShare: scored.length ? covered / scored.length : 0,
      gaps,
    }
  })
}

/**
 * Coverage needed before the composite may be read as a confident score.
 * Below it the figure is reported with a stated penalty and without a band,
 * because a score built mostly on imported history is not a measurement of
 * how the business is run now.
 */
export const MIN_CONFIDENT_COVERAGE = 60

/**
 * Provisional BSVI composite with the documented weights.
 *
 * Every applied dimension contributes its weight and its own coverage: the
 * share of its score that rests on approved entries. The composite reports
 * that weighted coverage beside the score. When coverage is below the
 * threshold the score is reduced by a stated penalty, so a figure built on
 * imported history can never read as a confident result.
 */
export function compositeIndex(summary, weights = DEFAULT_WEIGHTS) {
  const parts = summary.filter((d) => d.score != null)
  const totalWeight = parts.reduce((s, d) => s + (Number(weights[d.id]) || 0), 0)
  if (!parts.length || !totalWeight) {
    return {
      value: null,
      raw: null,
      parts: [],
      weightCovered: 0,
      coverage: 0,
      provisional: true,
      penalty: 0,
      minCoverage: MIN_CONFIDENT_COVERAGE,
    }
  }
  const raw = parts.reduce((s, d) => s + d.score * ((Number(weights[d.id]) || 0) / totalWeight), 0)
  const coveredWeight = parts.reduce(
    (s, d) => s + (Number(weights[d.id]) || 0) * (Number(d.entriesShare) || 0),
    0,
  )
  const coverage = Math.round((coveredWeight / totalWeight) * 100)
  const provisional = coverage < MIN_CONFIDENT_COVERAGE
  // The stated penalty: the share of the score that cannot stand on approved
  // entries is discounted by 40%. At full coverage the penalty is zero.
  const penalty = provisional ? Math.round(raw * 0.4 * (1 - coverage / 100)) : 0
  return {
    value: Math.round(raw) - penalty,
    raw: Math.round(raw),
    parts: parts.map((d) => ({ id: d.id, score: d.score, weight: Number(weights[d.id]) || 0 })),
    weightCovered: totalWeight,
    coverage,
    provisional,
    penalty,
    minCoverage: MIN_CONFIDENT_COVERAGE,
  }
}

export function bandOf(score) {
  if (score == null) return 'unmeasured'
  if (score >= 75) return 'strong'
  if (score >= 60) return 'stable'
  if (score >= 45) return 'watch'
  return 'at-risk'
}

// ── MDI decision brief ─────────────────────────────────────

/**
 * A deterministic, evidence-first decision brief. It separates what is known
 * from what is assumed and from what is unknown, and it never claims that a
 * correlation is a cause. AI may help draft wording elsewhere; the brief's
 * structure and facts live here.
 */
export function buildMdiBrief({ month, branchRows, metrics, warnings, plans, thresholds, currency }) {
  const totals = summarise(branchRows || [])
  const prev = prevMonth(month)
  const prevRows = (metrics || []).filter((m) => m.month === prev && (branchRows || []).some((b) => b.id === m.branchId))
  const prevTotals = prevRows.length ? summarise(prevRows) : null
  const revDelta = prevTotals ? delta(totals.revenue, prevTotals.revenue) : null
  const profitDelta = prevTotals ? delta(totals.profit, prevTotals.profit) : null
  const losers = (branchRows || []).filter((b) => b.profit < 0)
  const risky = (branchRows || []).filter((b) => b.par30 > (thresholds?.par ?? 8))
  const critical = (warnings || []).filter((w) => w.severity === 'critical')

  const facts = [
    {
      key: 'mdi.fact.profit',
      vars: {
        value: Math.round(totals.profit),
        currency,
        pct: profitDelta && profitDelta.pct != null ? Math.abs(profitDelta.pct).toFixed(1) : '—',
        dir: profitDelta && profitDelta.abs < 0 ? 'down' : 'up',
      },
    },
    { key: 'mdi.fact.margin', vars: { value: totals.margin.toFixed(1), target: '18' } },
    {
      key: 'mdi.fact.revenue',
      vars: {
        value: Math.round(totals.revenue),
        currency,
        pct: revDelta && revDelta.pct != null ? Math.abs(revDelta.pct).toFixed(1) : '—',
      },
    },
    { key: 'mdi.fact.losses', vars: { n: losers.length, total: (branchRows || []).length } },
    { key: 'mdi.fact.risk', vars: { n: risky.length, tolerance: String(thresholds?.par ?? 8) } },
    { key: 'mdi.fact.warnings', vars: { n: (warnings || []).length, critical: critical.length } },
  ]

  const assumptions = [
    'mdi.assume.closing',
    'mdi.assume.allocation',
    'mdi.assume.period',
  ]
  const unknowns = [
    'mdi.unknown.cause',
    'mdi.unknown.competitor',
    'mdi.unknown.staffing',
  ]

  const options = []
  if (losers.length) options.push({ key: 'mdi.option.cost', target: losers.map((b) => b.nameEn).join(', '), evidence: 'mdi.ev.losses' })
  if (risky.length) options.push({ key: 'mdi.option.risk', target: risky.map((b) => b.nameEn).join(', '), evidence: 'mdi.ev.par' })
  if (totals.margin < 18 && totals.revenue > 0) options.push({ key: 'mdi.option.price', target: '', evidence: 'mdi.ev.margin' })
  if (!options.length) options.push({ key: 'mdi.option.maintain', target: '', evidence: 'mdi.ev.margin' })

  return {
    month,
    generatedAt: new Date().toISOString(),
    facts,
    assumptions,
    unknowns,
    options,
    risks: critical.length
      ? critical.slice(0, 4).map((w) => ({ key: `alert.${w.kind}.title`, branchEn: w.branchEn, branchAr: w.branchAr, severity: w.severity }))
      : [],
    successMeasures: ['mdi.measure.margin', 'mdi.measure.par', 'mdi.measure.collection'],
    approval: 'mdi.approval',
    reversible: true,
    evidenceQuality: {
      completeness: (branchRows || []).length ? 100 : 0,
      freshness: month,
      sources: ['branch_metrics', 'action_plans', 'thresholds'],
    },
  }
}

// ── SOV view ───────────────────────────────────────────────

export const SOV_DIMENSIONS = [
  { id: 'financial-resilience', nameEn: 'Financial resilience', nameAr: 'المرونة المالية', from: ['financial'], indicatorIds: ['margin', 'cost-ratio', 'profitable-locations'] },
  { id: 'operational-resilience', nameEn: 'Operational resilience', nameAr: 'المرونة التشغيلية', from: ['operational'], indicatorIds: ['collection', 'par'] },
  { id: 'capability', nameEn: 'Capability & execution', nameAr: 'القدرة والتنفيذ', from: ['strategic', 'behavioral'], indicatorIds: ['initiative-progress', 'follow-through', 'review-discipline'] },
  { id: 'governance', nameEn: 'Governance quality', nameAr: 'جودة الحوكمة', from: ['behavioral', 'analytical'], indicatorIds: ['review-discipline', 'traceability'] },
  { id: 'evidence-quality', nameEn: 'Evidence quality', nameAr: 'جودة الأدلة', from: ['analytical'], indicatorIds: ['completeness', 'traceability'] },
  { id: 'customer-value', nameEn: 'Customer value & retention', nameAr: 'قيمة العميل والاستمرارية', from: [], indicatorIds: [], measured: false },
  { id: 'innovation', nameEn: 'Innovation & growth readiness', nameAr: 'الابتكار وجاهزية النمو', from: [], indicatorIds: [], measured: false },
  { id: 'resource-use', nameEn: 'Responsible resource use', nameAr: 'الاستخدام المسؤول للموارد', from: [], indicatorIds: [], measured: false },
]

export function sovView(indicators) {
  const byId = new Map(indicators.map((i) => [i.id, i]))
  return SOV_DIMENSIONS.map((dim) => {
    if (dim.measured === false) return { ...dim, score: null, evidence: [] }
    const evidence = dim.indicatorIds.map((id) => byId.get(id)).filter(Boolean)
    const scored = evidence.filter((e) => e.score != null)
    return {
      ...dim,
      evidence,
      score: scored.length ? Math.round(scored.reduce((s, e) => s + e.score, 0) / scored.length) : null,
    }
  })
}

/** A single line describing what is and is not covered — used in caveats. */
export function coverageLine(summary) {
  const measured = summary.filter((d) => d.score != null)
  return { measuredDimensions: measured.length, totalDimensions: summary.length }
}

export { healthScore }
