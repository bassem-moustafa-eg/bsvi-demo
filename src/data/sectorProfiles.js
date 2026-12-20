/**
 * Sector profiles.
 *
 * The app is the same engine in every sector, but it is not the same product.
 * A profile decides what the person sees first, which screens their sector
 * actually works in, the words their sector uses and the figures it is judged
 * on. Choosing a sector is the entry step: it happens before any screen, and it
 * can be changed later without touching the company's data.
 *
 * Profiles are presentation only. They never change what the database returns
 * and never change a figure: the same month shows the same numbers in every
 * profile, and the app says so when a profile is not the company's own sector.
 */

export const SECTORS = [
  {
    id: 'lending',
    reportSetKey: 'microfinance',

    words: { branch: 'branch', branches: 'branches', branchAr: 'فرع', branchesAr: 'فروع' },

    ar: 'تمويل وإقراض',
    en: 'Finance and lending',
    taglineAr: 'المحفظة، التعثر، والتحصيل قبل أي رقم آخر.',
    taglineEn: 'Portfolio, delinquency and collection before anything else.',
    kpis: [
      { ar: 'المحفظة القائمة', en: 'Portfolio outstanding' },
      { ar: 'نسبة التعثر 30+', en: 'PAR 30+' },
      { ar: 'نسبة التحصيل', en: 'Collection rate' },
      { ar: 'الهامش بعد التمويل', en: 'Margin after funding cost' },
    ],
    gainsAr: [
      'تشوف المحفظة والتعثر لكل فرع قبل ما الشهر يقفل، مش بعد ما التقارير تطلع.',
      'كل تحذير تعثر بيظهر بفلوسه: كام شهر وكام جنيه لو ما اتحركش.',
      'التحصيل بيقارن بين الموظفين والمواقع على نفس المعادلة، مش على إحساس.',
      'القيود بتمر على مراجعة وموافقة، والفرع ما يقدرش يعدّل رقم بعد الاعتماد.',
    ],
    gainsEn: [
      'Portfolio and delinquency per branch before the month closes, not after the reports land.',
      'Every delinquency warning carries its cost: how many months and how much money if nobody moves.',
      'Collection compares staff and sites on one formula, not on impressions.',
      'Entries pass review and approval, and a branch cannot edit a figure after it is approved.',
    ],
    navOrder: ['overview', 'intelligence', 'operations', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/executive', '/profit', '/finance/rollup'],
    hidden: [],
  },
  {
    id: 'restaurants',
    reportSetKey: 'restaurant-chain',

    words: { branch: 'outlet', branches: 'outlets', branchAr: 'فرع', branchesAr: 'فروع' },

    ar: 'مطاعم',
    en: 'Restaurants',
    taglineAr: 'الهامش لكل فرع، وتكلفة الطبق، وإنتاجية الوردية.',
    taglineEn: 'Margin per outlet, plate cost, and shift productivity.',
    kpis: [
      { ar: 'إيراد الفرع', en: 'Outlet revenue' },
      { ar: 'تكلفة المبيعات %', en: 'Cost of sales %' },
      { ar: 'هامش المساهمة', en: 'Contribution margin' },
      { ar: 'متوسط الفاتورة', en: 'Average ticket' },
    ],
    gainsAr: [
      'تشوف أي فرع بيربح وأي فرع بيخسر قبل نهاية الشهر، بنفس معادلة الهامش.',
      'تكلفة المبيعات بتتقارن بالإيراد شهريًا، فأي ارتفاع بيبان في شهره.',
      'التنبؤ بيقولك الفترة الجاية على أساس أرقامك المخزّنة، وبيقول امتى ما ينفعش يتوقع.',
      'خطط العمل بتتسجّل بمسؤول وتاريخ، وبتتابع لحد ما تتنفّذ.',
    ],
    gainsEn: [
      'Which outlet earns and which loses before the month ends, on one margin formula.',
      'Cost of sales is compared with revenue monthly, so a rise shows in its own month.',
      'The forecast projects the coming period from your stored months, and says when a projection is not trustworthy.',
      'Action plans carry an owner and a date, and are followed to done.',
    ],
    navOrder: ['overview', 'intelligence', 'operations', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/profit', '/executive', '/finance/rollup'],
    hidden: [],
  },
  {
    id: 'hotels',
    reportSetKey: 'hotels',

    words: { branch: 'property', branches: 'properties', branchAr: 'فندق', branchesAr: 'فنادق' },

    ar: 'فنادق',
    en: 'Hotels',
    taglineAr: 'الإشغال، السعر المتوسط، والإيراد لكل غرفة متاحة.',
    taglineEn: 'Occupancy, average rate, and revenue per available room.',
    kpis: [
      { ar: 'نسبة الإشغال', en: 'Occupancy' },
      { ar: 'السعر المتوسط', en: 'Average rate' },
      { ar: 'الإيراد لكل غرفة متاحة', en: 'RevPAR' },
      { ar: 'هامش التشغيل', en: 'Operating margin' },
    ],
    gainsAr: [
      'كل فرع بيتقاس بالإشغال والسعر مع بعض، مش بالإيراد لوحده.',
      'الموسمية بتظهر من الشهور المخزّنة، والتنبؤ بيفصل بين موسم واتجاه.',
      'المصروف التشغيلي بيتقارن بالإيراد، فالفترة الضعيفة بتبان قبل ما تتحول لخسارة.',
      'التقارير بتطلع بالعربي والإنجليزي جاهزة للطباعة أو التحويل لـ PDF.',
    ],
    gainsEn: [
      'Each property is judged on occupancy and rate together, not on revenue alone.',
      'Seasonality comes out of the stored months, and the forecast separates season from trend.',
      'Operating cost is compared with revenue, so a weak period shows before it turns into a loss.',
      'Reports print in Arabic and English, ready for PDF.',
    ],
    navOrder: ['overview', 'intelligence', 'operations', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/performance', '/profit', '/executive'],
    hidden: [],
  },
  {
    id: 'retail',
    reportSetKey: 'retail-chain',

    words: { branch: 'store', branches: 'stores', branchAr: 'متجر', branchesAr: 'متاجر' },

    ar: 'سلاسل محلات تجزئة',
    en: 'Retail chains',
    taglineAr: 'مبيعات الفرع، المخزون، والهامش لكل متر ولموظف.',
    taglineEn: 'Store sales, stock, and margin per metre and per person.',
    kpis: [
      { ar: 'مبيعات الفرع', en: 'Store sales' },
      { ar: 'الهامش الإجمالي', en: 'Gross margin' },
      { ar: 'دوران المخزون', en: 'Stock turnover' },
      { ar: 'مبيعات الموظف', en: 'Sales per employee' },
    ],
    gainsAr: [
      'بتقارن الفروع على نفس المعادلة، فتعرف الفرع الضعيف قبل ما يستهلك مخزون الشهر.',
      'الهامش بيتحسب من القيود المعتمدة فقط، والمعلّق بيتعرض جنبه مش مدموج فيه.',
      'أي فرع من غير قيد معتمد بيظهر بالنص ده، فمفيش رقم بيتقدّم كأنه معتمد.',
      'التحذير المبكر بيشتغل على حدود قطاعك، مش على حد واحد لكل الشركات.',
    ],
    gainsEn: [
      'Stores are compared on one formula, so a weak store shows before it consumes the month stock.',
      'Margin counts approved entries only; anything pending is shown beside it, never blended in.',
      'A store with no approved entry says so, so nothing is presented as approved when it is not.',
      'Early warning runs on your sector thresholds, not one threshold for every company.',
    ],
    navOrder: ['overview', 'intelligence', 'operations', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/branch-health', '/profit', '/executive'],
    hidden: [],
  },
  {
    id: 'wholesale',
    reportSetKey: 'wholesale',

    words: { branch: 'warehouse', branches: 'warehouses', branchAr: 'مخزن', branchesAr: 'مخازن' },

    ar: 'مخازن جملة',
    en: 'Wholesale and warehousing',
    taglineAr: 'حركة المخزون، التحصيل من العملاء، وتكلفة التخزين.',
    taglineEn: 'Stock movement, customer collection, and holding cost.',
    kpis: [
      { ar: 'إيراد الجملة', en: 'Wholesale revenue' },
      { ar: 'أرصدة العملاء', en: 'Customer balances' },
      { ar: 'أيام التحصيل', en: 'Collection days' },
      { ar: 'تكلفة التخزين', en: 'Holding cost' },
    ],
    gainsAr: [
      'أرصدة العملاء والتحصيل في شاشة واحدة، بأعمار الدين مش بإجمالي واحد.',
      'المخزون البطيء بيظهر من حركته، مش من إحساس أمين المخزن.',
      'التكلفة التشغيلية بتتقارن بالإيراد شهريًا وبالفرع.',
      'سجل القرارات بيوريك القرار اللي اتاخد ونتيجته بعد كام شهر.',
    ],
    gainsEn: [
      'Customer balances and collection on one screen, aged rather than totalled into one number.',
      'Slow stock shows from its movement, not from a storekeeper impression.',
      'Operating cost is compared with revenue monthly and per branch.',
      'The decision log shows what was decided and what happened in the months after.',
    ],
    navOrder: ['overview', 'operations', 'intelligence', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/finance/rollup', '/executive', '/finance/records'],
    hidden: [],
  },
  {
    id: 'pharmacies',
    reportSetKey: 'pharmacies',

    words: { branch: 'pharmacy', branches: 'pharmacies', branchAr: 'صيدلية', branchesAr: 'صيدليات' },

    ar: 'صيدليات',
    en: 'Pharmacies',
    taglineAr: 'هامش الصنف، المبيعات اليومية، وقرب نفاد المخزون.',
    taglineEn: 'Item margin, daily sales, and stock running out.',
    kpis: [
      { ar: 'مبيعات الفرع', en: 'Branch sales' },
      { ar: 'هامش الصنف', en: 'Item margin' },
      { ar: 'أيام تغطية المخزون', en: 'Days of stock cover' },
      { ar: 'الوصفة مقابل البيع الحر', en: 'Prescription vs counter' },
    ],
    gainsAr: [
      'الهامش بيتحسب لكل مجموعة أصناف، فتعرق أي مجموعة بتحمل الفرع.',
      'المخزون اللي قرب يخلص بيظهر من معدل الحركة، مش من جرد يدوي.',
      'كل صيدلية بتتقارن بالتانية على نفس المعادلة ونفس الفترة.',
      'التقارير جاهزة للطباعة بالعربي، وبترفق مصدر كل رقم.',
    ],
    gainsEn: [
      'Margin is computed per item group, so you can see which group carries the branch.',
      'Stock running out shows from its movement rate, not from a manual count.',
      'Each pharmacy is compared with the others on one formula and one period.',
      'Reports print in Arabic and carry the source of every figure.',
    ],
    navOrder: ['overview', 'intelligence', 'operations', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/profit', '/branch-health', '/executive'],
    hidden: [],
  },
  {
    id: 'multiBranch',
    reportSetKey: 'multiBranch',

    words: { branch: 'branch', branches: 'branches', branchAr: 'فرع', branchesAr: 'فروع' },

    ar: 'شركات ذات أفرع محدودة',
    en: 'Companies with a small number of branches',
    taglineAr: 'صورة واحدة لكل الفروع، من غير تعقيد مؤسسة كبيرة.',
    taglineEn: 'One clear picture across a few branches, without enterprise weight.',
    kpis: [
      { ar: 'إيراد الشركة', en: 'Company revenue' },
      { ar: 'هامش كل فرع', en: 'Margin per branch' },
      { ar: 'المصروف التشغيلي', en: 'Operating cost' },
      { ar: 'الفرع الأضعف', en: 'Weakest branch' },
    ],
    gainsAr: [
      'شاشة واحدة تجمع كل الفروع، وكل فرع بيتفتح على تفاصيله.',
      'الفرق بين الفروع بيظهر بنفس المعادلة، مش بأرقام كل فرع بطريقته.',
      'القيود تمر على مراجعة وموافقة من غير ما تحتاج فريق كبير.',
      'تقارير جاهزة للإدارة أو للمستثمر، بالعربي والإنجليزي.',
    ],
    gainsEn: [
      'One screen holds every branch, and each opens into its own detail.',
      'The gap between branches shows on one formula, not each branch on its own method.',
      'Entries pass review and approval without needing a large team.',
      'Reports ready for management or an investor, in Arabic and English.',
    ],
    navOrder: ['overview', 'intelligence', 'reports', 'operations', 'management', 'access', 'administration'],
    firstScreens: ['/executive', '/branch-health', '/finance/rollup'],
    hidden: [],
  },
  {
    id: 'singleBranch',
    reportSetKey: 'singleBranch',

    words: { branch: 'site', branches: 'sites', branchAr: 'موقع', branchesAr: 'مواقع' },

    ar: 'شركات الفرع الواحد',
    en: 'Single-branch companies',
    taglineAr: 'الشركة كلها في شاشة: الإيراد، التكلفة، والهامش.',
    taglineEn: 'The whole company on one screen: revenue, cost, margin.',
    kpis: [
      { ar: 'الإيراد', en: 'Revenue' },
      { ar: 'التكلفة المباشرة', en: 'Direct cost' },
      { ar: 'الهامش', en: 'Margin' },
      { ar: 'المصروف الشهري', en: 'Monthly expense' },
    ],
    gainsAr: [
      'من غير شاشات فروع ومقارنات مالهاش معنى: أرقام شركتك في مكان واحد.',
      'الهامش والتنبؤ على مستوى الشركة، والمقارنة مع الشهور اللي فاتت.',
      'القيود والموافقات من غير طبقات إدارية زيادة.',
      'تحذير مبكر على حدود شركتك، مش على متوسط سوق.',
    ],
    gainsEn: [
      'No branch comparisons that mean nothing: your company numbers in one place.',
      'Margin and forecast at company level, compared with the months before.',
      'Entries and approvals without extra management layers.',
      'Early warning on your own thresholds, not on a market average.',
    ],
    navOrder: ['overview', 'intelligence', 'operations', 'reports', 'management', 'access', 'administration'],
    firstScreens: ['/', '/profit', '/finance/rollup'],
    hidden: ['/benchmarking', '/branch-health', '/admin/geography'],
  },
  {
    id: 'transport',
    reportSetKey: 'shipping-logistics',

    words: { branch: 'hub', branches: 'hubs', branchAr: 'مركز', branchesAr: 'مراكز' },
    ar: 'النقل والشحن',
    en: 'Transport and shipping',
    taglineAr: 'التكلفة لكل كيلومتر، والكيلومترات المحمّلة قبل الفاضية.',
    taglineEn: 'Cost per kilometre, and loaded kilometres before empty ones.',
    kpis: [
      { ar: 'التكلفة لكل كيلومتر', en: 'Cost per kilometre' },
      { ar: 'التكلفة لكل طن-كيلومتر', en: 'Cost per tonne-kilometre' },
      { ar: 'استغلال الأسطول', en: 'Fleet utilisation' },
      { ar: 'التسليم في الميعاد', en: 'On-time in-full' },
    ],
    gainsAr: [
      'كل رحلة بتتحسب على الكيلومتر وعلى الطن-كيلومتر، فتعرف أي خط بيكسب وأي خط بيخسر.',
      'الكيلومترات الفاضية بتظهر كتكلفة على الرحلات اللي بعدها، مش كملاحظة.',
      'الوقود والصيانة والإطارات بتتقارن لكل معدة، فالمعدة اللي بتاكل تكلفة بتظهر لوحدها.',
      'التسليم في الميعاد وكامل هو الرقم اللي بيتناقش مع العميل، وبيتقاس بنفس تعريف سلسلة الإمداد.',
    ],
    gainsEn: [
      'Every trip is costed per kilometre and per tonne-kilometre, so a lane that loses money shows.',
      'Empty kilometres appear as a cost on the trips that follow, not as a remark.',
      'Fuel, maintenance and tyres are compared per vehicle, so the vehicle eating cost stands out.',
      'On-time-in-full is the number the customer argues about, measured on the supply-chain definition.',
    ],
    navOrder: ['overview', 'operations', 'intelligence', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/performance', '/executive', '/finance/rollup'],
    hidden: [],
  },
  {
    id: 'industrial',
    reportSetKey: 'manufacturing',

    words: { branch: 'plant', branches: 'plants', branchAr: 'مصنع', branchesAr: 'مصانع' },

    ar: 'قطاعات مختلفة وصناعية',
    en: 'Other and industrial sectors',
    taglineAr: 'الإنتاج، التكلفة الصناعية، والطاقة المستخدمة.',
    taglineEn: 'Output, industrial cost, and capacity used.',
    kpis: [
      { ar: 'حجم الإنتاج', en: 'Output volume' },
      { ar: 'تكلفة الوحدة', en: 'Unit cost' },
      { ar: 'الطاقة المستخدمة', en: 'Capacity used' },
      { ar: 'الهالك', en: 'Scrap' },
    ],
    gainsAr: [
      'كل مصنع أو موقع بيتقاس على تكلفة الوحدة والطاقة المستخدمة.',
      'الهالك والتوقف بيظهروا كتكلفة، مش كملاحظة تشغيلية.',
      'المؤشرات بتتعرّف من قالب القطاع، فتقدر تضيف اللي يخص صناعتك.',
      'سجل تدقيق كامل لكل تغيير في رقم أو قرار أو صلاحية.',
    ],
    gainsEn: [
      'Each plant or site is judged on unit cost and capacity used.',
      'Scrap and downtime show as cost, not as an operations remark.',
      'Indicators come from the sector template, so you can add what your industry needs.',
      'A full audit trail for every change to a figure, a decision or an access right.',
    ],
    navOrder: ['overview', 'operations', 'intelligence', 'management', 'reports', 'access', 'administration'],
    firstScreens: ['/performance', '/executive', '/finance/records'],
    hidden: [],
  },
]

export const sectorById = (id) => SECTORS.find((s) => s.id === id) || null
