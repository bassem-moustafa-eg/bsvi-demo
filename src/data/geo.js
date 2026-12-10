/**
 * Geographical hierarchy and accountability catalogue.
 *
 * Two independent things live here:
 *  - Geography: platform → tenant → country → governorate → city → district.
 *    Geographic records describe WHERE a place is; they never own branches.
 *    A branch points at geography, so geography can be corrected without
 *    rewriting branch history.
 *  - Responsibilities: what a person is ACCOUNTABLE for. A responsibility is
 *    not a role and not a permission — it names an outcome, its owner, its
 *    evidence and its escalation path.
 */

// ── Geography ───────────────────────────────────────────────

/** The 27 Egyptian governorates (ISO 3166-2:EG codes, bilingual names). */
export const EGYPT_GOVERNORATES = [
  { code: 'EG-C',   nameEn: 'Cairo',          nameAr: 'القاهرة',        cities: ['Cairo', 'Nasr City', 'Helwan', 'Maadi', 'New Cairo'] },
  { code: 'EG-GZ',  nameEn: 'Giza',           nameAr: 'الجيزة',         cities: ['Giza', '6th of October', 'Sheikh Zayed', 'Hawamdeya'] },
  { code: 'EG-ALX', nameEn: 'Alexandria',     nameAr: 'الإسكندرية',     cities: ['Alexandria', 'Borg El Arab', 'Amreya'] },
  { code: 'EG-DK',  nameEn: 'Dakahlia',       nameAr: 'الدقهلية',       cities: ['Mansoura', 'Talkha', 'Mit Ghamr', 'Belqas'] },
  { code: 'EG-BA',  nameEn: 'Red Sea',        nameAr: 'البحر الأحمر',   cities: ['Hurghada', 'Safaga', 'Marsa Alam', 'El Quseir'] },
  { code: 'EG-BH',  nameEn: 'Beheira',        nameAr: 'البحيرة',        cities: ['Damanhour', 'Kafr El Dawwar', 'Rashid', 'Itay El Barud'] },
  { code: 'EG-FYM', nameEn: 'Fayoum',         nameAr: 'الفيوم',         cities: ['Fayoum', 'Sinnuris', 'Ibshway'] },
  { code: 'EG-GH',  nameEn: 'Gharbia',        nameAr: 'الغربية',        cities: ['Tanta', 'El Mahalla El Kubra', 'Kafr El Zayat', 'Samannoud'] },
  { code: 'EG-IS',  nameEn: 'Ismailia',       nameAr: 'الإسماعيلية',    cities: ['Ismailia', 'Fayed', 'Qantara'] },
  { code: 'EG-MNF', nameEn: 'Menoufia',       nameAr: 'المنوفية',       cities: ['Shibin El Kom', 'Menouf', 'Ashmoun', 'Quesna'] },
  { code: 'EG-MN',  nameEn: 'Minya',          nameAr: 'المنيا',         cities: ['Minya', 'Mallawi', 'Beni Mazar', 'Samalut'] },
  { code: 'EG-KB',  nameEn: 'Qalyubia',       nameAr: 'القليوبية',      cities: ['Banha', 'Shubra El Kheima', 'Qalyub', 'Khanka'] },
  { code: 'EG-WAD', nameEn: 'New Valley',     nameAr: 'الوادي الجديد',  cities: ['Kharga', 'Dakhla', 'Farafra'] },
  { code: 'EG-SUZ', nameEn: 'Suez',           nameAr: 'السويس',         cities: ['Suez', 'Ain Sokhna', 'Arbaeen'] },
  { code: 'EG-ASN', nameEn: 'Aswan',          nameAr: 'أسوان',          cities: ['Aswan', 'Kom Ombo', 'Edfu', 'Abu Simbel'] },
  { code: 'EG-AST', nameEn: 'Assiut',         nameAr: 'أسيوط',          cities: ['Assiut', 'Abnoub', 'Manfalut', 'Dairut'] },
  { code: 'EG-BNS', nameEn: 'Beni Suef',      nameAr: 'بني سويف',       cities: ['Beni Suef', 'Nasser', 'Ihnasya'] },
  { code: 'EG-PTS', nameEn: 'Port Said',      nameAr: 'بورسعيد',        cities: ['Port Said', 'Port Fouad'] },
  { code: 'EG-DT',  nameEn: 'Damietta',       nameAr: 'دمياط',          cities: ['Damietta', 'New Damietta', 'Faraskur'] },
  { code: 'EG-SHR', nameEn: 'Sharqia',        nameAr: 'الشرقية',        cities: ['Zagazig', 'Bilbeis', '10th of Ramadan', 'Abu Hammad'] },
  { code: 'EG-JS',  nameEn: 'South Sinai',    nameAr: 'جنوب سيناء',     cities: ['Sharm El Sheikh', 'Dahab', 'Nuweiba', 'Saint Catherine'] },
  { code: 'EG-KFS', nameEn: 'Kafr El Sheikh', nameAr: 'كفر الشيخ',      cities: ['Kafr El Sheikh', 'Desouk', 'Baltim', 'Fuwwah'] },
  { code: 'EG-MT',  nameEn: 'Matrouh',        nameAr: 'مطروح',          cities: ['Marsa Matrouh', 'El Alamein', 'Siwa', 'Dabaa'] },
  { code: 'EG-LX',  nameEn: 'Luxor',          nameAr: 'الأقصر',         cities: ['Luxor', 'Esna', 'Armant', 'Tiba'] },
  { code: 'EG-KN',  nameEn: 'Qena',           nameAr: 'قنا',            cities: ['Qena', 'Nag Hammadi', 'Qift', 'Deshna'] },
  { code: 'EG-SIN', nameEn: 'North Sinai',    nameAr: 'شمال سيناء',     cities: ['Arish', 'Bir al-Abd', 'Sheikh Zuweid'] },
  { code: 'EG-SHG', nameEn: 'Sohag',          nameAr: 'سوهاج',          cities: ['Sohag', 'Girga', 'Akhmim', 'Tahta'] },
]

export const COUNTRIES = [
  { code: 'EG', nameEn: 'Egypt', nameAr: 'مصر', currency: 'EGP', timezone: 'Africa/Cairo', dial: '+20' },
  { code: 'SA', nameEn: 'Saudi Arabia', nameAr: 'المملكة العربية السعودية', currency: 'SAR', timezone: 'Asia/Riyadh', dial: '+966' },
  { code: 'AE', nameEn: 'United Arab Emirates', nameAr: 'الإمارات العربية المتحدة', currency: 'AED', timezone: 'Asia/Dubai', dial: '+971' },
  { code: 'JO', nameEn: 'Jordan', nameAr: 'الأردن', currency: 'JOD', timezone: 'Asia/Amman', dial: '+962' },
  { code: 'MA', nameEn: 'Morocco', nameAr: 'المغرب', currency: 'MAD', timezone: 'Africa/Casablanca', dial: '+212' },
]

/** Which geographic level labels a tenant uses — configurable per country. */
export const GEO_LEVELS = {
  EG: { gov: { en: 'Governorate', ar: 'المحافظة' }, city: { en: 'City / Markaz', ar: 'المدينة / المركز' }, district: { en: 'District / Area', ar: 'الحي / المنطقة' } },
  SA: { gov: { en: 'Region', ar: 'المنطقة' }, city: { en: 'Governorate', ar: 'المحافظة' }, district: { en: 'District', ar: 'الحي' } },
  AE: { gov: { en: 'Emirate', ar: 'الإمارة' }, city: { en: 'City', ar: 'المدينة' }, district: { en: 'Community', ar: 'المجتمع' } },
  DEFAULT: { gov: { en: 'State / Province', ar: 'الولاية / المقاطعة' }, city: { en: 'City', ar: 'المدينة' }, district: { en: 'District', ar: 'الحي' } },
}

export const geoLabels = (countryCode) => GEO_LEVELS[countryCode] || GEO_LEVELS.DEFAULT

export const geoId = (countryCode, govCode, cityName) =>
  cityName ? `geo::${countryCode}::${govCode}::${cityName}` : `geo::${countryCode}::${govCode}`

export function buildGeoNodes(rows, countryCode = 'EG') {
  const list = (rows || []).filter((r) => !countryCode || r.countryCode === countryCode)
  const govs = new Map()
  list.forEach((r) => {
    if (r.level !== 'governorate') return
    govs.set(r.code, { ...r, cities: [] })
  })
  list.forEach((r) => {
    if (r.level !== 'city') return
    const g = govs.get(r.parentCode)
    if (g) g.cities.push(r)
  })
  govs.forEach((g) => g.cities.sort((a, b) => String(a.nameEn).localeCompare(String(b.nameEn))))
  return [...govs.values()].sort((a, b) => String(a.nameEn).localeCompare(String(b.nameEn)))
}

/** Branches are attributed to geography by governorate/city name, never copied. */
export function branchGeoCount(branches, govName) {
  return (branches || []).filter((b) => b.govEn === govName).length
}

// ── Accountability (RACI, configurable) ─────────────────────

export const RACI_ROLES = [
  { id: 'R', labelEn: 'Responsible', labelAr: 'منفّذ' },
  { id: 'A', labelEn: 'Accountable', labelAr: 'مسؤول' },
  { id: 'C', labelEn: 'Consulted', labelAr: 'مستشار' },
  { id: 'I', labelEn: 'Informed', labelAr: 'مُبلَّغ' },
]

export const RESPONSIBILITY_GROUPS = [
  { id: 'finance', labelEn: 'Finance & control', labelAr: 'المالية والرقابة' },
  { id: 'operations', labelEn: 'Operations', labelAr: 'العمليات' },
  { id: 'governance', labelEn: 'Governance & access', labelAr: 'الحوكمة والوصول' },
  { id: 'data', labelEn: 'Data & reporting', labelAr: 'البيانات والتقارير' },
  { id: 'risk', labelEn: 'Risk & compliance', labelAr: 'المخاطر والالتزام' },
  { id: 'people', labelEn: 'People & performance', labelAr: 'الأفراد والأداء' },
]

export const RESPONSIBILITY_STATUSES = ['active', 'draft', 'suspended', 'archived']

/**
 * Seed catalogue. Owner and deputy start UNASSIGNED on purpose — the admin
 * assigns real people in the UI, and the admin dashboard reports the gap.
 */
export const SEED_RESPONSIBILITIES = [
  {
    id: 'rsp-fin-monthly-close', code: 'RSP-FIN-01', group: 'finance', raci: 'A',
    nameEn: 'Monthly financial close', nameAr: 'الإقفال المالي الشهري',
    descEn: 'Owns that every location reports its month within the cut-off, that exceptions are listed and that the period is locked before reporting runs.',
    descAr: 'مسؤول عن إبلاغ كل موقع بشهره داخل الموعد، وإدراج الاستثناءات، وإغلاق الفترة قبل إصدار التقارير.',
    deptEn: 'Finance', deptAr: 'المالية', roleId: 'finance-controller',
    scopeType: 'tenant', scopeId: '', priority: 'high', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Close completed by working day 5 · exception count', kpiAr: 'إتمام الإقفال قبل يوم العمل الخامس · عدد الاستثناءات',
    evidenceEn: 'Locked period record, exception list, review sign-off', evidenceAr: 'سجل الفترة المقفلة، قائمة الاستثناءات، توقيع المراجعة',
    escalationEn: 'Unclosed location at cut-off → CFO within 24 hours', escalationAr: 'موقع غير مقفل عند الموعد ← المدير المالي خلال ٢٤ ساعة',
  },
  {
    id: 'rsp-fin-budget', code: 'RSP-FIN-02', group: 'finance', raci: 'A',
    nameEn: 'Budget ownership & revisions', nameAr: 'ملكية الموازنة والمراجعات',
    descEn: 'Owns the approved budget, its revisions and transfers, and that no revision posts without the configured approval.',
    descAr: 'مسؤول عن الموازنة المعتمدة ومراجعاتها والمناقلات، وألا تُرحَّل مراجعة دون الاعتماد المضبوط.',
    deptEn: 'Finance', deptAr: 'المالية', roleId: 'cfo',
    scopeType: 'tenant', scopeId: '', priority: 'high', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Budget variance within tolerance · revision count', kpiAr: 'انحراف الموازنة داخل الحد · عدد المراجعات',
    evidenceEn: 'Revision record with approver, transfer log', evidenceAr: 'سجل مراجعة بمعتمِد، وسجل المناقلات',
    escalationEn: 'Overspend above tolerance → CFO and CEO', escalationAr: 'تجاوز الإنفاق خارج الحد ← المدير المالي والرئيس التنفيذي',
  },
  {
    id: 'rsp-fin-approval', code: 'RSP-FIN-03', group: 'finance', raci: 'A',
    nameEn: 'Financial approval authority', nameAr: 'صلاحية الاعتماد المالي',
    descEn: 'Owns that approvals inside delegated limits stay separate from entry, and that records are never approved by their own maker.',
    descAr: 'مسؤول عن بقاء الاعتماد داخل حدود التفويض منفصلًا عن الإدخال، وألا يعتمد أحد سجلًا أنشأه.',
    deptEn: 'Finance', deptAr: 'المالية', roleId: 'finance-controller',
    scopeType: 'tenant', scopeId: '', priority: 'high', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Approval aging · self-approval attempts (must be 0)', kpiAr: 'عمر الاعتماد · محاولات الاعتماد الذاتي (يجب أن تكون صفرًا)',
    evidenceEn: 'Approval history with actor, limit and timestamp', evidenceAr: 'تاريخ الاعتماد بالمنفّذ والحد والتوقيت',
    escalationEn: 'Approval beyond delegation → escalation per policy', escalationAr: 'اعتماد يتجاوز التفويض ← تصعيد وفق السياسة',
  },
  {
    id: 'rsp-ops-location', code: 'RSP-OPS-01', group: 'operations', raci: 'R',
    nameEn: 'Location operating performance', nameAr: 'الأداء التشغيلي للموقع',
    descEn: 'Owns the operating result of assigned locations: service delivery, capacity, quality and the corrective actions arising from it.',
    descAr: 'مسؤول عن النتيجة التشغيلية للمواقع المسندة: تقديم الخدمة والطاقة والجودة والإجراءات التصحيحية الناتجة.',
    deptEn: 'Operations', deptAr: 'العمليات', roleId: 'regional-manager',
    scopeType: 'tenant', scopeId: '', priority: 'high', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Location contribution · quality incidents · action closure rate', kpiAr: 'مساهمة الموقع · حوادث الجودة · معدل إغلاق الإجراءات',
    evidenceEn: 'Monthly operational submission, action-plan status', evidenceAr: 'التقديم التشغيلي الشهري، وحالة خطة العمل',
    escalationEn: 'Two consecutive misses → COO', escalationAr: 'تجاوزان متتاليان ← مدير العمليات',
  },
  {
    id: 'rsp-ops-quality', code: 'RSP-OPS-02', group: 'operations', raci: 'R',
    nameEn: 'Quality review cycle', nameAr: 'دورة مراجعة الجودة',
    descEn: 'Owns that scheduled quality reviews happen, findings are recorded and closures are evidenced rather than asserted.',
    descAr: 'مسؤول عن إجراء مراجعات الجودة المجدولة وتسجيل النتائج وإثبات الإغلاق بدلًا من الادعاء.',
    deptEn: 'Operations', deptAr: 'العمليات', roleId: 'area-manager',
    scopeType: 'department', scopeId: '', priority: 'medium', status: 'active',
    effectiveFrom: '2025-03-01', effectiveTo: '',
    kpiEn: 'Reviews completed on schedule · open findings', kpiAr: 'المراجعات المكتملة في موعدها · النتائج المفتوحة',
    evidenceEn: 'Inspection record with evidence attachment', evidenceAr: 'سجل تفتيش مع مرفق إثبات',
    escalationEn: 'Open finding past due → COO', escalationAr: 'نتيجة مفتوحة متأخرة ← مدير العمليات',
  },
  {
    id: 'rsp-gov-access', code: 'RSP-GOV-01', group: 'governance', raci: 'A',
    nameEn: 'Access review & privileged access', nameAr: 'مراجعة الوصول والصلاحيات المميّزة',
    descEn: 'Owns the periodic review of who holds which role and scope, and that privileged grants are approved by someone other than the requester.',
    descAr: 'مسؤول عن المراجعة الدورية لمن يحمل أي دور ونطاق، وأن تُعتمد الصلاحيات المميّزة من غير طالبها.',
    deptEn: 'Governance', deptAr: 'الحوكمة', roleId: 'tenant-security-admin',
    scopeType: 'tenant', scopeId: '', priority: 'high', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Reviews completed per period · unreviewed privileged accounts', kpiAr: 'المراجعات المكتملة لكل فترة · الحسابات المميّزة غير المراجَعة',
    evidenceEn: 'Access-review record with decision and notes', evidenceAr: 'سجل مراجعة وصول بالقرار والملاحظات',
    escalationEn: 'Unreviewed privileged account → tenant owner', escalationAr: 'حساب مميّز غير مراجَع ← مالك المؤسسة',
  },
  {
    id: 'rsp-gov-sod', code: 'RSP-GOV-02', group: 'governance', raci: 'A',
    nameEn: 'Segregation of duties', nameAr: 'فصل المهام',
    descEn: 'Owns that conflicting permission combinations are detected, that every exception carries a reason and expiry, and that exceptions are re-examined.',
    descAr: 'مسؤول عن كشف تركيبات الصلاحيات المتعارضة، وأن يحمل كل استثناء سببًا وانتهاءً، وأن تُعاد مراجعة الاستثناءات.',
    deptEn: 'Governance', deptAr: 'الحوكمة', roleId: 'internal-auditor',
    scopeType: 'tenant', scopeId: '', priority: 'medium', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Open duty conflicts · exceptions past expiry', kpiAr: 'تعارضات المهام المفتوحة · استثناءات بعد الانتهاء',
    evidenceEn: 'Conflict record and exception approval', evidenceAr: 'سجل التعارض واعتماد الاستثناء',
    escalationEn: 'Unresolved high-severity conflict → tenant owner', escalationAr: 'تعارض عالي الخطورة دون حل ← مالك المؤسسة',
  },
  {
    id: 'rsp-data-quality', code: 'RSP-DAT-01', group: 'data', raci: 'R',
    nameEn: 'Reporting data quality', nameAr: 'جودة بيانات التقارير',
    descEn: 'Owns completeness, timeliness and traceability of reported data, and that a missing figure is published as missing rather than as zero performance.',
    descAr: 'مسؤول عن اكتمال بيانات التقارير وتوقيتها وقابليتها للتتبع، وأن يُنشر الرقم الناقص كناقص لا كأداء صفري.',
    deptEn: 'Data', deptAr: 'البيانات', roleId: 'data-manager',
    scopeType: 'tenant', scopeId: '', priority: 'high', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Completeness % · stale locations · unresolved issues', kpiAr: 'نسبة الاكتمال · المواقع المتأخرة · المشكلات غير المحلولة',
    evidenceEn: 'Data-quality register with detection date and resolution', evidenceAr: 'سجل جودة البيانات بتاريخ الكشف والحل',
    escalationEn: 'Location silent beyond cut-off → regional manager', escalationAr: 'موقع صامت بعد الموعد ← المدير الإقليمي',
  },
  {
    id: 'rsp-data-metric', code: 'RSP-DAT-02', group: 'data', raci: 'A',
    nameEn: 'Metric definitions & versions', nameAr: 'تعريفات المؤشرات وإصداراتها',
    descEn: 'Owns that every reported metric has one approved definition, one formula version and a named owner, and that changes are versioned.',
    descAr: 'مسؤول عن أن لكل مؤشر مُبلَّغ تعريفًا معتمدًا وإصدار معادلة ومالكًا، وأن التغييرات تُصدَّر بإصدارات.',
    deptEn: 'Data', deptAr: 'البيانات', roleId: 'bi-analyst',
    scopeType: 'tenant', scopeId: '', priority: 'medium', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Metrics with owner and version · undefined metrics in use', kpiAr: 'مؤشرات بمالك وإصدار · مؤشرات مستخدمة دون تعريف',
    evidenceEn: 'Metric dictionary entry with formula and version', evidenceAr: 'مدخل قاموس المؤشرات بالمعادلة والإصدار',
    escalationEn: 'Metric change without version → CFO', escalationAr: 'تغيير مؤشر دون إصدار ← المدير المالي',
  },
  {
    id: 'rsp-risk-compliance', code: 'RSP-RSK-01', group: 'risk', raci: 'A',
    nameEn: 'Compliance requirements register', nameAr: 'سجل متطلبات الالتزام',
    descEn: 'Owns the register of applicable requirements, their evidence and review dates. Owning the register is not a claim that the organization complies.',
    descAr: 'مسؤول عن سجل المتطلبات المنطبقة وأدلتها ومواعيد مراجعتها. ملكية السجل ليست ادعاءً بالامتثال.',
    deptEn: 'Risk & compliance', deptAr: 'المخاطر والالتزام', roleId: 'tenant-admin',
    scopeType: 'tenant', scopeId: '', priority: 'high', status: 'active',
    effectiveFrom: '2025-02-01', effectiveTo: '',
    kpiEn: 'Requirements with evidence · overdue reviews', kpiAr: 'متطلبات بأدلة · مراجعات متأخرة',
    evidenceEn: 'Compliance registry entry with evidence and review date', evidenceAr: 'مدخل سجل الالتزام بالدليل وتاريخ المراجعة',
    escalationEn: 'Overdue requirement → tenant owner', escalationAr: 'متطلب متأخر ← مالك المؤسسة',
  },
  {
    id: 'rsp-people-performance', code: 'RSP-PPL-01', group: 'people', raci: 'R',
    nameEn: 'Action-plan follow-through', nameAr: 'متابعة خطط العمل',
    descEn: 'Owns that actions arising from reviews are assigned, tracked and closed with evidence — never left open silently.',
    descAr: 'مسؤول عن إسناد الإجراءات الناتجة عن المراجعات ومتابعتها وإغلاقها بدليل، ودون تركها مفتوحة بصمت.',
    deptEn: 'People & performance', deptAr: 'الأفراد والأداء', roleId: 'branch-manager',
    scopeType: 'tenant', scopeId: '', priority: 'medium', status: 'active',
    effectiveFrom: '2025-01-01', effectiveTo: '',
    kpiEn: 'Closure rate · overdue actions', kpiAr: 'معدل الإغلاق · الإجراءات المتأخرة',
    evidenceEn: 'Action record with closure note', evidenceAr: 'سجل إجراء بملاحظة الإغلاق',
    escalationEn: 'Overdue action → area manager', escalationAr: 'إجراء متأخر ← مدير المنطقة',
  },
  {
    id: 'rsp-fin-capex', code: 'RSP-FIN-04', group: 'finance', raci: 'C',
    nameEn: 'Capital expenditure business case', nameAr: 'دراسة الجدوى للإنفاق الرأسمالي',
    descEn: 'Consulted on capital requests: payback, alternatives considered and the measure that will judge the outcome.',
    descAr: 'يُستشار في طلبات الإنفاق الرأسمالي: فترة الاسترداد والبدائل ودرجة الحكم على النتيجة.',
    deptEn: 'Finance', deptAr: 'المالية', roleId: 'bi-analyst',
    scopeType: 'tenant', scopeId: '', priority: 'low', status: 'draft',
    effectiveFrom: '2025-06-01', effectiveTo: '',
    kpiEn: 'Business cases reviewed · post-investment reviews', kpiAr: 'دراسات الجدوى المراجَعة · مراجعات ما بعد الاستثمار',
    evidenceEn: 'Business case with assumptions listed', evidenceAr: 'دراسة جدوى بالافتراضات المدرجة',
    escalationEn: 'Request above threshold without evidence → CFO', escalationAr: 'طلب يتجاوز الحد دون دليل ← المدير المالي',
  },
]

/** Derived lifecycle state of a responsibility assignment. */
export function responsibilityState(rsp) {
  if (!rsp) return 'archived'
  if (rsp.status === 'archived') return 'archived'
  if (rsp.status === 'suspended') return 'suspended'
  if (rsp.status === 'draft') return 'draft'
  if (rsp.effectiveTo && new Date(rsp.effectiveTo).getTime() < Date.now()) return 'expired'
  if (!rsp.ownerId) return 'unassigned'
  return 'active'
}

export const RESPONSIBILITY_STATE_TONE = {
  active: 'pos',
  unassigned: 'warn',
  draft: 'neutral',
  suspended: 'warn',
  archived: 'neutral',
  expired: 'neg',
}

/** A responsibility delegated to somebody else is still owned by the owner. */
export function isDelegated(rsp) {
  return Boolean(rsp && rsp.delegateId && rsp.delegateTo && new Date(rsp.delegateTo).getTime() > Date.now())
}
