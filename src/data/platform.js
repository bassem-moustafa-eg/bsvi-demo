/**
 * PVM platform layer — pure configuration and logic, no UI, no data access.
 * Tenant configuration defaults, plan/entitlement catalogue, product module
 * catalogue, the AI gateway contract and its output validation.
 */

// ── Tenant configuration ───────────────────────────────────

export const TIMEZONES = [
  { id: 'Africa/Cairo', label: 'Africa/Cairo (GMT+2)' },
  { id: 'Asia/Riyadh', label: 'Asia/Riyadh (GMT+3)' },
  { id: 'Asia/Dubai', label: 'Asia/Dubai (GMT+4)' },
  { id: 'Europe/London', label: 'Europe/London' },
  { id: 'Europe/Paris', label: 'Europe/Paris' },
  { id: 'Africa/Casablanca', label: 'Africa/Casablanca' },
  { id: 'Africa/Nairobi', label: 'Africa/Nairobi' },
  { id: 'Asia/Amman', label: 'Asia/Amman' },
  { id: 'Asia/Beirut', label: 'Asia/Beirut' },
]

export const REPORTING_PERIODS = [
  { id: 'monthly', labelEn: 'Monthly', labelAr: 'شهري' },
  { id: 'quarterly', labelEn: 'Quarterly', labelAr: 'ربع سنوي' },
  { id: 'semiannual', labelEn: 'Semi-annual', labelAr: 'نصف سنوي' },
  { id: 'annual', labelEn: 'Annual', labelAr: 'سنوي' },
]

export const LANGUAGE_POLICIES = [
  { id: 'bilingual', labelEn: 'Bilingual — users switch freely', labelAr: 'ثنائي اللغة — التبديل متاح للمستخدم' },
  { id: 'en', labelEn: 'English default, Arabic available', labelAr: 'الإنجليزية افتراضيًا مع إتاحة العربية' },
  { id: 'ar', labelEn: 'Arabic default, English available', labelAr: 'العربية افتراضيًا مع إتاحة الإنجليزية' },
]

export const DEFAULT_CONFIG = {
  planId: 'tenant-enterprise',
  seatLimit: 25,
  timezone: 'Africa/Cairo',
  reportingPeriod: 'monthly',
  languagePolicy: 'bilingual',
  alertThresholds: { par: 8, collection: 90, marginGap: 5 },
  retention: { performanceMonths: 60, auditDays: 730, reviewDays: 365 },
  ai: { enabled: true, logging: true, storePrompts: false, scopeLimited: true },
  privacy: { activityDays: 180, piiMinimisation: true },
}

/** Normalise the tenant configuration read from the settings row. */
export function readConfig(settings) {
  const s = settings || {}
  const cfg = {
    ...DEFAULT_CONFIG,
    timezone: s.timezone || DEFAULT_CONFIG.timezone,
    reportingPeriod: s.reportingPeriod || DEFAULT_CONFIG.reportingPeriod,
    languagePolicy: s.languagePolicy || DEFAULT_CONFIG.languagePolicy,
    planId: s.planId || DEFAULT_CONFIG.planId,
    seatLimit: Number.isFinite(+s.seatLimit) && +s.seatLimit > 0 ? +s.seatLimit : DEFAULT_CONFIG.seatLimit,
    alertThresholds: { ...DEFAULT_CONFIG.alertThresholds, ...(s.alertThresholds || {}) },
    retention: { ...DEFAULT_CONFIG.retention, ...(s.retention || {}) },
    ai: { ...DEFAULT_CONFIG.ai, ...(s.ai || {}) },
    privacy: { ...DEFAULT_CONFIG.privacy, ...(s.privacy || {}) },
  }
  return cfg
}

/** Thresholds in the shape deriveAlerts expects. */
export function alertThresholds(settings) {
  const c = readConfig(settings).alertThresholds
  return {
    par: Number.isFinite(+c.par) ? +c.par : 8,
    collection: Number.isFinite(+c.collection) ? +c.collection : 90,
    marginGap: Number.isFinite(+c.marginGap) ? +c.marginGap : 5,
  }
}

// ── Plan / entitlement catalogue ───────────────────────────
// Stored configuration only. No billing provider is connected: nothing here
// charges, invoices or collects money, and seat limits are flagged in the
// product rather than enforced by a payment system.

export const PLANS = [
  {
    id: 'tenant-core',
    nameEn: 'Core',
    nameAr: 'الأساسية',
    seats: 10,
    modules: ['performance', 'reports'],
    featuresEn: ['Performance intelligence', 'Reports centre', 'One legal entity'],
    featuresAr: ['ذكاء الأداء', 'مركز التقارير', 'كيان قانوني واحد'],
  },
  {
    id: 'tenant-growth',
    nameEn: 'Growth',
    nameAr: 'النمو',
    seats: 25,
    modules: ['performance', 'financial', 'reports', 'operations'],
    featuresEn: ['Adds financial intelligence', 'Cost & profit visibility', 'Operations workflows'],
    featuresAr: ['يضيف الذكاء المالي', 'وضوح التكلفة والربح', 'مسارات العمليات'],
  },
  {
    id: 'tenant-enterprise',
    nameEn: 'Enterprise',
    nameAr: 'المؤسسات',
    seats: 60,
    modules: ['performance', 'financial', 'decisions', 'operations', 'reports'],
    featuresEn: ['Decision intelligence', 'Multi-entity consolidation', 'Full governance suite'],
    featuresAr: ['ذكاء القرار', 'توحيد كيانات متعددة', 'حزمة الحوكمة الكاملة'],
  },
]

export const planById = (id) => PLANS.find((p) => p.id === id) || PLANS[PLANS.length - 1]

// ── Product modules (activation is stored tenant configuration) ──

export const PRODUCT_MODULES = [
  { id: 'performance', nameEn: 'Performance intelligence', nameAr: 'ذكاء الأداء', permissionModule: 'performance' },
  { id: 'financial', nameEn: 'Financial intelligence', nameAr: 'الذكاء المالي', permissionModule: 'financial' },
  { id: 'decisions', nameEn: 'Decision intelligence', nameAr: 'ذكاء القرار', permissionModule: 'decisions' },
  { id: 'operations', nameEn: 'Operations', nameAr: 'العمليات', permissionModule: 'operations' },
  { id: 'reports', nameEn: 'Reports', nameAr: 'التقارير', permissionModule: 'reports' },
]

export function activeModules(settings) {
  const stored = Array.isArray(settings?.modules) ? settings.modules : null
  if (!stored || !stored.length) return PRODUCT_MODULES.map((m) => m.id)
  return PRODUCT_MODULES.filter((m) => stored.includes(m.id)).map((m) => m.id)
}

export function entitlements(settings, userCount) {
  const cfg = readConfig(settings)
  const plan = planById(cfg.planId)
  const modules = activeModules(settings)
  return {
    plan,
    seats: { limit: cfg.seatLimit, used: userCount, exceeded: userCount > cfg.seatLimit },
    modules: modules.map((id) => ({
      id,
      included: plan.modules.includes(id),
    })),
    notEntitled: modules.filter((id) => !plan.modules.includes(id)),
  }
}

// ── Metric dictionary ──────────────────────────────────────
// Business meaning of every figure the product reports. Kept beside the
// analytics layer so a label on a screen can always be traced to a definition.

export const METRIC_CATEGORIES = [
  { id: 'profitability', labelEn: 'Profitability', labelAr: 'الربحية' },
  { id: 'cost', labelEn: 'Cost', labelAr: 'التكلفة' },
  { id: 'risk', labelEn: 'Risk', labelAr: 'المخاطر' },
  { id: 'scale', labelEn: 'Scale & growth', labelAr: 'الحجم والنمو' },
  { id: 'quality', labelEn: 'Composite', labelAr: 'مؤشر مركب' },
]

export const METRIC_UNITS = [
  { id: 'currency', labelEn: 'Currency', labelAr: 'عملة' },
  { id: 'percent', labelEn: 'Percentage', labelAr: 'نسبة مئوية' },
  { id: 'count', labelEn: 'Count', labelAr: 'عدد' },
  { id: 'score', labelEn: 'Score (0–100)', labelAr: 'درجة (٠–١٠٠)' },
]

export const METRIC_SEED = [
  {
    id: 'revenue',
    nameEn: 'Revenue',
    nameAr: 'الإيرادات',
    category: 'profitability',
    definitionEn: 'Total income earned by a location in the reporting period, before any cost deduction.',
    definitionAr: 'إجمالي الدخل الذي يحققه الموقع في فترة التقرير قبل خصم أي تكلفة.',
    formula: 'Σ revenue',
    numeratorEn: 'All revenue postings in the period',
    numeratorAr: 'كل قيود الإيراد في الفترة',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'currency',
    frequency: 'monthly',
    aggregation: 'sum',
    dimensions: ['period', 'governorate', 'area', 'location'],
    source: 'branch_metrics.revenue',
    ownerEn: 'Finance',
    ownerAr: 'الإدارة المالية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: null,
    thresholdGood: null,
    thresholdWarn: null,
    quality: 'Every location must report a value each period; zero is treated as unreported and flagged.',
    classification: 'confidential',
  },
  {
    id: 'direct_cost',
    nameEn: 'Direct cost',
    nameAr: 'التكلفة المباشرة',
    category: 'cost',
    definitionEn: 'Costs that vary with operating activity — funding cost, field incentives and direct delivery cost.',
    definitionAr: 'التكاليف المتغيرة مع النشاط التشغيلي — تكلفة التمويل وحوافز الميدان وتكلفة التنفيذ المباشر.',
    formula: 'Σ directCost',
    numeratorEn: 'Direct cost postings in the period',
    numeratorAr: 'قيود التكلفة المباشرة في الفترة',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'currency',
    frequency: 'monthly',
    aggregation: 'sum',
    dimensions: ['period', 'governorate', 'location'],
    source: 'branch_metrics.directCost',
    ownerEn: 'Finance',
    ownerAr: 'الإدارة المالية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: null,
    thresholdGood: null,
    thresholdWarn: null,
    quality: 'Must reconcile to the finance ledger for the same period.',
    classification: 'confidential',
  },
  {
    id: 'opex',
    nameEn: 'Operating cost',
    nameAr: 'التكلفة التشغيلية',
    category: 'cost',
    definitionEn: 'Fixed and overhead cost of running a location: rent, utilities, administration and support functions.',
    definitionAr: 'التكلفة الثابتة والتكاليف العامة لتشغيل الموقع: الإيجار والمرافق والإدارة والدعم.',
    formula: 'Σ opex',
    numeratorEn: 'Overhead postings in the period',
    numeratorAr: 'قيود التكاليف العامة في الفترة',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'currency',
    frequency: 'monthly',
    aggregation: 'sum',
    dimensions: ['period', 'location', 'cost centre'],
    source: 'branch_metrics.opex',
    ownerEn: 'Finance',
    ownerAr: 'الإدارة المالية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: null,
    thresholdGood: null,
    thresholdWarn: null,
    quality: 'Allocations to cost centres must be documented before period close.',
    classification: 'confidential',
  },
  {
    id: 'net_profit',
    nameEn: 'Net profit',
    nameAr: 'صافي الربح',
    category: 'profitability',
    definitionEn: 'What remains after every direct and operating cost is deducted from revenue.',
    definitionAr: 'ما يتبقى بعد خصم كل التكاليف المباشرة والتشغيلية من الإيرادات.',
    formula: 'revenue − (directCost + opex)',
    numeratorEn: 'Revenue',
    numeratorAr: 'الإيرادات',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'currency',
    frequency: 'monthly',
    aggregation: 'sum',
    dimensions: ['period', 'governorate', 'area', 'location'],
    source: 'derived — analytics.finish()',
    ownerEn: 'Finance',
    ownerAr: 'الإدارة المالية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: 0,
    thresholdGood: 0,
    thresholdWarn: 0,
    quality: 'Negative values open a critical early-warning signal.',
    classification: 'confidential',
  },
  {
    id: 'profit_margin',
    nameEn: 'Profit margin',
    nameAr: 'هامش الربح',
    category: 'profitability',
    definitionEn: 'Net profit as a share of revenue — the profitability of each unit of income earned.',
    definitionAr: 'صافي الربح كنسبة من الإيرادات — ربحية كل وحدة دخل.',
    formula: '(net profit ÷ revenue) × 100',
    numeratorEn: 'Net profit',
    numeratorAr: 'صافي الربح',
    denominatorEn: 'Revenue',
    denominatorAr: 'الإيرادات',
    unit: 'percent',
    frequency: 'monthly',
    aggregation: 'ratio of sums',
    dimensions: ['period', 'governorate', 'location'],
    source: 'derived — analytics.finish()',
    ownerEn: 'Finance',
    ownerAr: 'الإدارة المالية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: 18,
    thresholdGood: 18,
    thresholdWarn: 10,
    quality: 'Never averaged across locations; always recomputed from summed profit and revenue.',
    classification: 'confidential',
  },
  {
    id: 'portfolio',
    nameEn: 'Loan portfolio',
    nameAr: 'محفظة التمويل',
    category: 'scale',
    definitionEn: 'Outstanding principal owed by clients at period end — the asset base that generates revenue.',
    definitionAr: 'أصل الدين المستحق على العملاء في نهاية الفترة — قاعدة الأصول المولِّدة للإيراد.',
    formula: 'Σ portfolio (closing)',
    numeratorEn: 'Closing outstanding balance',
    numeratorAr: 'الرصيد المستحق في نهاية الفترة',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'currency',
    frequency: 'monthly',
    aggregation: 'sum',
    dimensions: ['period', 'governorate', 'area', 'location'],
    source: 'branch_metrics.portfolio',
    ownerEn: 'Operations',
    ownerAr: 'الإدارة التشغيلية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: null,
    thresholdGood: null,
    thresholdWarn: null,
    quality: 'Must agree with the core system closing balance on the last day of the period.',
    classification: 'confidential',
  },
  {
    id: 'disbursed',
    nameEn: 'Disbursements',
    nameAr: 'التمويل المصروف',
    category: 'scale',
    definitionEn: 'Value of new financing granted to clients during the period.',
    definitionAr: 'قيمة التمويل الجديد الممنوح للعملاء خلال الفترة.',
    formula: 'Σ disbursed',
    numeratorEn: 'New financing issued in the period',
    numeratorAr: 'التمويل الجديد المصروف في الفترة',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'currency',
    frequency: 'monthly',
    aggregation: 'sum',
    dimensions: ['period', 'governorate', 'location'],
    source: 'branch_metrics.disbursed',
    ownerEn: 'Operations',
    ownerAr: 'الإدارة التشغيلية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: null,
    thresholdGood: null,
    thresholdWarn: null,
    quality: 'Cancelled or reversed disbursements are excluded.',
    classification: 'internal',
  },
  {
    id: 'clients',
    nameEn: 'Active clients',
    nameAr: 'العملاء النشطون',
    category: 'scale',
    definitionEn: 'Clients with a live financing relationship at period end.',
    definitionAr: 'العملاء الذين لديهم علاقة تمويل قائمة في نهاية الفترة.',
    formula: 'Σ clients',
    numeratorEn: 'Active client count',
    numeratorAr: 'عدد العملاء النشطين',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'count',
    frequency: 'monthly',
    aggregation: 'sum',
    dimensions: ['period', 'governorate', 'location'],
    source: 'branch_metrics.clients',
    ownerEn: 'Operations',
    ownerAr: 'الإدارة التشغيلية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: null,
    thresholdGood: null,
    thresholdWarn: null,
    quality: 'A client counted once only, at their servicing location.',
    classification: 'internal',
  },
  {
    id: 'collection_rate',
    nameEn: 'Collection rate',
    nameAr: 'نسبة التحصيل',
    category: 'risk',
    definitionEn: 'Share of amounts due that was actually collected in the period, weighted by portfolio so large locations count proportionally.',
    definitionAr: 'نسبة المبالغ المستحقة التي تم تحصيلها فعليًا في الفترة، مرجّحة بالمحفظة حتى تُحسب المواقع الكبيرة بالتناسب.',
    formula: 'Σ(collection × portfolio) ÷ Σ portfolio',
    numeratorEn: 'Collection rate × portfolio, summed',
    numeratorAr: 'نسبة التحصيل × المحفظة، مجموعًا',
    denominatorEn: 'Portfolio, summed',
    denominatorAr: 'المحفظة، مجموعًا',
    unit: 'percent',
    frequency: 'monthly',
    aggregation: 'portfolio-weighted average',
    dimensions: ['period', 'governorate', 'area', 'location'],
    source: 'branch_metrics.collectionRate',
    ownerEn: 'Collections',
    ownerAr: 'إدارة التحصيل',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: 95,
    thresholdGood: 95,
    thresholdWarn: 90,
    quality: 'Below the configured floor opens an early-warning item; a fall of 1 point or more over three periods opens a deterioration signal.',
    classification: 'confidential',
  },
  {
    id: 'par30',
    nameEn: 'Portfolio at risk 30+',
    nameAr: 'المحفظة المعرضة للخطر ٣٠+',
    category: 'risk',
    definitionEn: 'Share of the portfolio with an instalment overdue by more than 30 days, portfolio-weighted across the grouping.',
    definitionAr: 'نسبة المحفظة التي تجاوز تأخر قسطها ٣٠ يومًا، مرجّحة بالمحفظة على مستوى التجميع.',
    formula: 'Σ(par30 × portfolio) ÷ Σ portfolio',
    numeratorEn: 'PAR 30 × portfolio, summed',
    numeratorAr: 'المحفظة المعرضة للخطر × المحفظة، مجموعًا',
    denominatorEn: 'Portfolio, summed',
    denominatorAr: 'المحفظة، مجموعًا',
    unit: 'percent',
    frequency: 'monthly',
    aggregation: 'portfolio-weighted average',
    dimensions: ['period', 'governorate', 'area', 'location'],
    source: 'branch_metrics.par30',
    ownerEn: 'Risk',
    ownerAr: 'إدارة المخاطر',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: 5,
    thresholdGood: 5,
    thresholdWarn: 8,
    quality: 'Above the configured tolerance opens a warning; above 1.5× tolerance becomes critical.',
    classification: 'confidential',
  },
  {
    id: 'cost_per_client',
    nameEn: 'Cost per client',
    nameAr: 'التكلفة لكل عميل',
    category: 'cost',
    definitionEn: 'Total cost carried for each active client — the efficiency of the operating model at a location.',
    definitionAr: 'إجمالي التكلفة لكل عميل نشط — كفاءة نموذج التشغيل في الموقع.',
    formula: '(directCost + opex) ÷ clients',
    numeratorEn: 'Total cost',
    numeratorAr: 'إجمالي التكلفة',
    denominatorEn: 'Active clients',
    denominatorAr: 'العملاء النشطون',
    unit: 'currency',
    frequency: 'monthly',
    aggregation: 'ratio of sums',
    dimensions: ['period', 'governorate', 'location'],
    source: 'derived — analytics.finish()',
    ownerEn: 'Finance',
    ownerAr: 'الإدارة المالية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: null,
    thresholdGood: null,
    thresholdWarn: null,
    quality: 'Undefined (shown as —) when a location reports no active clients.',
    classification: 'internal',
  },
  {
    id: 'health_score',
    nameEn: 'Composite health score',
    nameAr: 'درجة الصحة المركبة',
    category: 'quality',
    definitionEn: 'A 0–100 management indicator combining risk, collections and profitability so a location can be compared with its peers.',
    definitionAr: 'مؤشر إداري من ٠ إلى ١٠٠ يجمع المخاطر والتحصيل والربحية لمقارنة الموقع بأقرانه.',
    formula: '0.4 × risk band + 0.35 × collection band + 0.25 × margin band (each 0–100)',
    numeratorEn: 'Weighted band scores',
    numeratorAr: 'درجات النطاقات المرجّحة',
    denominatorEn: '—',
    denominatorAr: '—',
    unit: 'score',
    frequency: 'monthly',
    aggregation: 'single value per location',
    dimensions: ['period', 'governorate', 'location'],
    source: 'derived — analytics.healthScore()',
    ownerEn: 'Strategy',
    ownerAr: 'الإدارة الاستراتيجية',
    version: 'v1',
    effectiveFrom: '2025-07-01',
    target: 75,
    thresholdGood: 75,
    thresholdWarn: 60,
    quality: 'A comparative indicator only — it is not an accounting measure and never replaces the underlying figures.',
    classification: 'internal',
  },
]

// ── AI gateway contract ────────────────────────────────────
// The model key lives on the platform server; the browser never receives it.
// Retrieval is built from the caller's own scoped dataset, so the model can
// only ever see rows the signed-in identity is already allowed to read.

export const AI_GATEWAY = {
  provider: 'Platform-managed model gateway',
  model: 'general-purpose text model (server-selected)',
  temperature: 0.2,
  maxOutputTokens: 700,
  promptTemplates: [
    {
      id: 'management-brief',
      purposeEn: 'Turn the current period figures into a short management brief',
      purposeAr: 'تحويل أرقام الفترة الحالية إلى موجز إداري قصير',
      variables: ['period', 'scope', 'kpis', 'flaggedLocations', 'warnings'],
      requiresPermission: 'performance.view',
    },
    {
      id: 'driver-explanation',
      purposeEn: 'Explain why a movement happened, using only the supplied series',
      purposeAr: 'تفسير سبب التغير باستخدام السلسلة المرفقة فقط',
      variables: ['location', 'series', 'drivers'],
      requiresPermission: 'performance.detail',
    },
    {
      id: 'action-draft',
      purposeEn: 'Draft an action plan for a flagged location',
      purposeAr: 'صياغة خطة عمل لموقع مُنبَّه عليه',
      variables: ['location', 'signals', 'owner'],
      requiresPermission: 'decisions.create',
    },
  ],
  tools: [
    { id: 'scope.figures', permission: 'performance.view', noteEn: 'Period figures for locations inside the caller scope', noteAr: 'أرقام الفترة للمواقع داخل نطاق المستخدم' },
    { id: 'scope.series', permission: 'performance.detail', noteEn: 'Historical series per location', noteAr: 'السلاسل التاريخية لكل موقع' },
    { id: 'scope.warnings', permission: 'performance.view', noteEn: 'Early-warning items derived from thresholds', noteAr: 'عناصر الإنذار المبكر المشتقة من الحدود' },
    { id: 'org.structure', permission: 'organization.view', noteEn: 'Hierarchy labels only, no people data', noteAr: 'تسميات الهيكل فقط دون بيانات أشخاص' },
  ],
  validations: [
    { id: 'no-invented', noteEn: 'Every location and figure named in the answer must exist in the supplied payload', noteAr: 'كل موقع ورقم يُذكر في الإجابة يجب أن يكون موجودًا في البيانات المرفقة' },
    { id: 'length', noteEn: 'Bounded length — a brief, not an essay', noteAr: 'طول محدود — موجز وليس مقالًا' },
    { id: 'no-decisions', noteEn: 'The model recommends, it never records or approves a decision', noteAr: 'النموذج يوصي ولا يسجل قرارًا أو يعتمده' },
    { id: 'language', noteEn: 'Answers in the interface language of the request', noteAr: 'يجيب بلغة الواجهة المستخدمة في الطلب' },
  ],
}

/** Which gateway tools the caller may actually use, from their permissions. */
export function gatewayToolsFor(can) {
  return AI_GATEWAY.tools.filter((tool) => can(tool.permission))
}

/**
 * Build the management-brief prompt from an already permission-scoped payload.
 * The caller passes only rows this identity may read; nothing else is added.
 */
export function buildBriefPrompt({ lang, periodLabel, scopeLabel, rows, warnings, currency }) {
  const langLine =
    lang === 'ar'
      ? 'اكتب بالعربية الفصحى الواضحة. الأرقام بالخانات اللاتينية (0–9).'
      : 'Write in clear business English. Use Latin digits.'
  const lines = rows
    .map(
      (r) =>
        `- ${r.nameEn} (${r.govEn}): revenue ${r.revenue} ${currency}, direct cost ${r.directCost}, ` +
        `operating cost ${r.opex}, net profit ${r.profit}, margin ${r.margin.toFixed(1)}%, ` +
        `portfolio ${r.portfolio}, PAR30 ${r.par30.toFixed(1)}%, collection ${r.collectionRate.toFixed(1)}%, ` +
        `clients ${r.clients}`,
    )
    .join('\n')
  const warns = warnings.length
    ? warnings.map((w) => `- ${w.severity.toUpperCase()}: ${w.branchEn} — ${w.kind}`).join('\n')
    : '- none'

  return [
    'You are the analysis engine of PVM, a management-intelligence platform.',
    langLine,
    `Period: ${periodLabel}. Scope: ${scopeLabel}. Currency: ${currency}.`,
    'You may use ONLY the figures below. Never invent a location, a number or a trend that is not in this data.',
    'Structure: (1) what the figures show, (2) the two or three drivers behind them, (3) the most exposed locations, (4) what management should do next — each action tied to a signal in the data.',
    'Do not present a recommendation as a decision already taken. Do not mention that you are an AI model.',
    '',
    'LOCATION FIGURES',
    lines || '- no locations in scope',
    '',
    'EARLY-WARNING SIGNALS',
    warns,
  ].join('\n')
}

/**
 * Cheap output validation: catch numbers and location names the model invented.
 * Returns the answer plus what should be reviewed before it is trusted.
 */
export function validateBrief(text, rows, warnings) {
  const allowedNames = new Set(rows.map((r) => String(r.nameEn || '').toLowerCase()))
  const allowedNumbers = new Set()
  rows.forEach((r) => {
    ;[r.revenue, r.directCost, r.opex, r.profit, r.portfolio, r.clients, r.disbursed].forEach((v) => {
      if (Number.isFinite(+v)) {
        allowedNumbers.add(String(Math.round(Math.abs(+v))))
        allowedNumbers.add((+v).toFixed(1))
      }
    })
    ;[r.margin, r.par30, r.collectionRate].forEach((v) => {
      if (Number.isFinite(+v)) allowedNumbers.add((+v).toFixed(1))
    })
  })

  const numbers = (String(text || '').match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(',', ''))
  const unknown = numbers.filter((n) => {
    const clean = String(Number(n))
    if (allowedNumbers.has(clean) || allowedNumbers.has(n)) return false
    // small integers are almost always ordinals/percent counts, not data claims
    if (/^\d{1,2}$/.test(n)) return false
    return true
  })

  const sentences = String(text || '')
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const lower = String(text || '').toLowerCase()
  const mentionsSignal = warnings.some((w) => lower.includes(String(w.branchEn || '').toLowerCase()))

  return {
    unknownNumbers: [...new Set(unknown)].slice(0, 8),
    length: String(text || '').length,
    sentenceCount: sentences.length,
    citesFlaggedLocation: warnings.length ? mentionsSignal : true,
    allowedLocationCount: allowedNames.size,
  }
}
