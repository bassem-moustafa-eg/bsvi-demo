/**
 * Sector report sets. Each sector brings its own reports, and each report names
 * the stored figures it reads. Nothing here invents a figure: a column is shown
 * only when at least one branch in scope actually stored that field, so a
 * sector's report never appears with an empty column behind it.
 *
 * Money and count figures are summed across the months in the period; a
 * percentage is the month-weighted average, which is what a share means.
 */

export const SECTOR_REPORTS = {
  microfinance: [
    { id: 'secBranches', en: 'Branch performance', ar: 'أداء الفروع', fields: ['portfolio', 'active_borrowers', 'disbursement', 'collection_rate', 'net_margin'], sort: 'portfolio' },
    { id: 'secPar', en: 'Portfolio at risk', ar: 'المحفظة المعرضة للخطر', fields: ['portfolio', 'par30', 'collection_rate', 'active_borrowers'], sort: 'par30', desc: true },
    { id: 'secCollection', en: 'Collection efficiency', ar: 'كفاءة التحصيل', fields: ['collection_rate', 'par30', 'disbursement', 'portfolio'], sort: 'collection_rate' },
    { id: 'secOfficers', en: 'Officer productivity', ar: 'إنتاجية مسؤولي القروض', fields: ['branch_productivity', 'active_borrowers', 'disbursement', 'cost_per_loan'], sort: 'branch_productivity', desc: true },
  ],
  'restaurant-chain': [
    { id: 'secOutlets', en: 'Outlet performance', ar: 'أداء الفروع', fields: ['revenue', 'profit', 'margin', 'covers', 'avg_ticket', 'food_cost_pct', 'labour_pct'], sort: 'revenue', desc: true },
    { id: 'secLabour', en: 'Labour efficiency', ar: 'كفاءة العمالة', fields: ['revenue', 'covers', 'labour_pct', 'prime_cost_pct', 'table_turns'], sort: 'labour_pct', desc: true },
    { id: 'secChannels', en: 'Delivery versus dine-in', ar: 'التوصيل مقابل الصالة', fields: ['revenue', 'delivery_mix', 'covers', 'avg_ticket', 'repeat_guests', 'waste_pct'], sort: 'delivery_mix', desc: true },
  ],
  'retail-chain': [
    { id: 'secStores', en: 'Store performance', ar: 'أداء المتاجر', fields: ['revenue', 'profit', 'margin', 'basket_size', 'conversion', 'gross_margin'], sort: 'revenue', desc: true },
    { id: 'secBasket', en: 'Basket and conversion', ar: 'الفاتورة والتحويل', fields: ['basket_size', 'conversion', 'loyalty_share', 'revenue'], sort: 'basket_size', desc: true },
    { id: 'secStock', en: 'Stock turn and shrinkage', ar: 'دوران المخزون والفاقد', fields: ['stock_turn', 'shrinkage_pct', 'out_of_stock', 'gross_margin'], sort: 'shrinkage_pct', desc: true },
    { id: 'secSqm', en: 'Sales per square metre', ar: 'المبيعات للمتر المربع', fields: ['sales_per_sqm', 'revenue', 'basket_size'], sort: 'sales_per_sqm', desc: true },
  ],
  hotels: [
    { id: 'secRooms', en: 'Rooms and occupancy', ar: 'الغرف والإشغال', fields: ['occupancy', 'adr', 'revpar', 'revenue', 'net_margin'], sort: 'occupancy', desc: true },
    { id: 'secRate', en: 'Rate and RevPAR', ar: 'السعر والإيراد للغرفة', fields: ['adr', 'revpar', 'occupancy', 'revenue'], sort: 'revpar', desc: true },
    { id: 'secFb', en: 'Food and beverage attach', ar: 'إيراد المطاعم والإعاشة', fields: ['fb_attach', 'revenue', 'gop_margin', 'repeat_guests'], sort: 'fb_attach', desc: true },
    { id: 'secCpor', en: 'Cost per occupied room', ar: 'تكلفة الغرفة المشغولة', fields: ['cpor', 'labour_pct', 'occupancy', 'gop_margin'], sort: 'cpor', desc: true },
  ],
  'shipping-logistics': [
    { id: 'secConsign', en: 'Consignment performance', ar: 'أداء الشحنات', fields: ['shipments', 'ontime_pct', 'failed_pct', 'revenue', 'net_margin'], sort: 'shipments', desc: true },
    { id: 'secDelivery', en: 'On-time and failed delivery', ar: 'التسليم في الموعد والفشل', fields: ['ontime_pct', 'failed_pct', 'cod_days', 'shipments'], sort: 'ontime_pct' },
    { id: 'secCostShip', en: 'Cost per shipment', ar: 'تكلفة الشحنة', fields: ['cost_per_shipment', 'route_cost', 'fuel_pct', 'revenue'], sort: 'cost_per_shipment', desc: true },
    { id: 'secCouriers', en: 'Courier productivity', ar: 'إنتاجية المندوبين', fields: ['shipments_per_courier', 'shipments', 'ontime_pct'], sort: 'shipments_per_courier', desc: true },
  ],
  manufacturing: [
    { id: 'secProduction', en: 'Production and capacity', ar: 'الإنتاج والطاقة', fields: ['units_produced', 'capacity_utilisation', 'order_book', 'revenue', 'net_margin'], sort: 'units_produced', desc: true },
    { id: 'secQuality', en: 'Quality and scrap', ar: 'الجودة والهالك', fields: ['scrap_pct', 'fpy_pct', 'defect_ppm', 'returns_pct'], sort: 'scrap_pct', desc: true },
    { id: 'secMaintenance', en: 'Maintenance and downtime', ar: 'الصيانة والتوقف', fields: ['downtime_pct', 'mttr_hours', 'work_orders_closed', 'changeover_min'], sort: 'downtime_pct', desc: true },
    { id: 'secMaterial', en: 'Material and conversion cost', ar: 'تكلفة المواد والتحويل', fields: ['material_cost_pct', 'energy_per_unit', 'gross_margin', 'revenue'], sort: 'material_cost_pct', desc: true },
  ],
  'passenger-transport': [
    { id: 'secRoutes', en: 'Route economics', ar: 'اقتصاديات الخطوط', fields: ['revenue', 'profit', 'margin', 'trips', 'cost_per_km', 'fare_yield'], sort: 'revenue', desc: true },
    { id: 'secLoad', en: 'Load factor and demand', ar: 'الإشغال والطلب', fields: ['load_factor', 'seats_sold', 'trips', 'repeat_passengers'], sort: 'load_factor', desc: true },
    { id: 'secPunctual', en: 'Punctuality and cancellations', ar: 'الانتظام والإلغاء', fields: ['ontime_pct', 'cancellations_pct', 'incidents_per_100k', 'trips'], sort: 'ontime_pct' },
    { id: 'secFleet', en: 'Fleet, fuel and cost per km', ar: 'الأسطول والوقود والتكلفة للكيلومتر', fields: ['vehicle_utilisation', 'fuel_pct', 'cost_per_km', 'trips_per_driver'], sort: 'cost_per_km', desc: true },
  ],
  wholesale: [
    { id: 'secWhStock', en: 'Stock and days of cover', ar: 'المخزون وأيام التغطية', fields: ['revenue', 'profit', 'margin', 'stock_turn', 'dio_days'], sort: 'dio_days', desc: true },
    { id: 'secWhCash', en: 'Cash conversion cycle', ar: 'دورة التحويل النقدي', fields: ['revenue', 'dso_days', 'dpo_days', 'ccc_days', 'wc_days'], sort: 'ccc_days', desc: true },
    { id: 'secWhService', en: 'Service level', ar: 'مستوى الخدمة', fields: ['revenue', 'otif_pct', 'fill_rate_pct', 'returns_pct'], sort: 'otif_pct' },
  ],
  pharmacies: [
    { id: 'secPhSales', en: 'Pharmacy sales and margin', ar: 'مبيعات الصيدلية والهامش', fields: ['revenue', 'profit', 'margin', 'rx_share_pct', 'rx_count'], sort: 'revenue', desc: true },
    { id: 'secPhStock', en: 'Stock, cover and expiry', ar: 'المخزون والتغطية والصلاحية', fields: ['stock_turn', 'days_cover', 'expiry_pct', 'revenue'], sort: 'days_cover', desc: true },
    { id: 'secPhScript', en: 'Prescription economics', ar: 'اقتصاديات الروشتة', fields: ['rx_share_pct', 'rx_count', 'gp_per_rx', 'revenue'], sort: 'gp_per_rx', desc: true },
  ],
  multiBranch: [
    { id: 'secMbContribution', en: 'Branch contribution', ar: 'مساهمة الفروع', fields: ['revenue', 'directCost', 'opex', 'profit', 'margin'], sort: 'profit', desc: true },
    { id: 'secMbGrowth', en: 'Like-for-like and productivity', ar: 'النمو والإنتاجية', fields: ['revenue', 'like_for_like_pct', 'headcount', 'revenue_per_employee'], sort: 'like_for_like_pct', desc: true },
    { id: 'secMbBreakEven', en: 'Break-even by branch', ar: 'التعادل لكل فرع', fields: ['revenue', 'break_even', 'cm_ratio_pct', 'margin'], sort: 'break_even' },
  ],
  singleBranch: [
    { id: 'secSbPl', en: 'Monthly result', ar: 'النتيجة الشهرية', fields: ['revenue', 'directCost', 'opex', 'profit', 'margin'], sort: 'revenue', desc: true },
    { id: 'secSbCash', en: 'Cash and runway', ar: 'الكاش ومدة التغطية', fields: ['revenue', 'cash_balance', 'cash_runway_months', 'wc_days'], sort: 'cash_runway_months' },
    { id: 'secSbBreakEven', en: 'Break-even', ar: 'التعادل', fields: ['revenue', 'break_even', 'cm_ratio_pct', 'headcount'], sort: 'break_even' },
  ],
}

export const sectorReportMenu = (sectorId, lang) =>
  (SECTOR_REPORTS[sectorId] || []).map((r) => ({
    id: r.id,
    title: r.en,
    titleAr: r.ar,
    hint: lang === 'ar' ? `محسوب من الأرقام المخزنة لكل ${'فرع'} ولكل شهر.` : 'Computed from the stored monthly figures, per branch.',
  }))


/**
 * Labels for the figures these sector sets print. A field with no label here
 * and no metric in the company's registry would otherwise reach the screen as
 * its own id, which is a defect, so every field a set names is listed.
 */
const FIELD_LABELS = {
  stock_turn: { en: 'Stock turn', ar: 'دوران المخزون', kind: 'dec' },
  dio_days: { en: 'Days inventory', ar: 'أيام المخزون', kind: 'dec' },
  dso_days: { en: 'Days collection', ar: 'أيام التحصيل', kind: 'dec' },
  dpo_days: { en: 'Days payable', ar: 'أيام السداد', kind: 'dec' },
  ccc_days: { en: 'Cash cycle days', ar: 'أيام الدورة النقدية', kind: 'dec' },
  wc_days: { en: 'Working capital days', ar: 'أيام رأس المال العامل', kind: 'dec' },
  otif_pct: { en: 'On time in full', ar: 'التسليم في الميعاد وكامل', kind: 'pct' },
  fill_rate_pct: { en: 'Fill rate', ar: 'نسبة التلبية', kind: 'pct' },
  returns_pct: { en: 'Returns', ar: 'المرتجعات', kind: 'pct' },
  rx_share_pct: { en: 'Prescription share', ar: 'نسبة الروشتات', kind: 'pct' },
  rx_count: { en: 'Prescriptions', ar: 'عدد الروشتات', kind: 'num' },
  gp_per_rx: { en: 'Profit per prescription', ar: 'الربح لكل روشتة', kind: 'money' },
  days_cover: { en: 'Days of cover', ar: 'أيام التغطية', kind: 'dec' },
  expiry_pct: { en: 'Expiry loss', ar: 'فاقد الصلاحية', kind: 'pct' },
  gross_margin_pct: { en: 'Gross margin', ar: 'الهامش الإجمالي', kind: 'pct' },
  headcount: { en: 'Headcount', ar: 'عدد الموظفين', kind: 'num' },
  revenue_per_employee: { en: 'Revenue per employee', ar: 'الإيراد لكل موظف', kind: 'money' },
  cash_balance: { en: 'Cash balance', ar: 'رصيد الكاش', kind: 'money' },
  cash_runway_months: { en: 'Cash runway (months)', ar: 'مدة تغطية الكاش (شهر)', kind: 'dec' },
  cm_ratio_pct: { en: 'Contribution margin', ar: 'هامش المساهمة', kind: 'pct' },
  break_even: { en: 'Break-even revenue', ar: 'إيراد التعادل', kind: 'money' },
  like_for_like_pct: { en: 'Like-for-like growth', ar: 'النمو المماثل', kind: 'pct' },
}

/** Fields that describe a state in the period, not a total to be added up. */
const AVERAGED = new Set(Object.keys(FIELD_LABELS).filter((k) => k !== 'rx_count'))

const isPct = (unit) => String(unit || '').includes('%')

const kindFor = (metric, id) => {
  if (FIELD_LABELS[id]?.kind) return FIELD_LABELS[id].kind
  if (id === 'revenue' || id === 'profit' || id === 'margin') return id === 'margin' ? 'pct' : 'money'
  const unit = metric?.unit
  if (isPct(unit)) return 'pct'
  if (unit === 'EGP') return 'money'
  if (unit === 'x' || unit === 'hours' || unit === 'days' || unit === 'min') return 'dec'
  return 'num'
}

/**
 * Build one sector report. `rows` are the stored branch_metrics rows already
 * filtered to the period, the branch filter and the reader's scope.
 */
export function buildSectorReport({ sectorId, sector, reportId, rows, branches, pick }) {
  const def = (SECTOR_REPORTS[sectorId] || []).find((r) => r.id === reportId)
  if (!def) return { cols: [], rows: [] }
  const metrics = Array.isArray(sector?.metrics) ? sector.metrics : []
  const byId = new Map(metrics.map((m) => [m.id, m]))

  const groups = new Map()
  for (const row of rows || []) {
    if (!groups.has(row.branchId)) {
      groups.set(row.branchId, { branchId: row.branchId, revenue: 0, directCost: 0, opex: 0, n: 0, sums: {}, counts: {} })
    }
    const g = groups.get(row.branchId)
    g.revenue += Number(row.revenue) || 0
    g.directCost += Number(row.directCost) || 0
    g.opex += Number(row.opex) || 0
    g.n += 1
    for (const [key, value] of Object.entries(row)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue
      if (['revenue', 'directCost', 'opex'].includes(key)) continue
      g.sums[key] = (g.sums[key] || 0) + value
      g.counts[key] = (g.counts[key] || 0) + 1
    }
  }

  const branchName = (id) => {
    const b = (branches || []).find((x) => x.id === id)
    return b ? pick(b, 'name') || b.nameEn : id
  }

  const out = []
  for (const g of groups.values()) {
    const profit = g.revenue - g.directCost - g.opex
    const row = {
      branch: branchName(g.branchId),
      revenue: Math.round(g.revenue),
      profit: Math.round(profit),
      margin: g.revenue ? Math.round((profit / g.revenue) * 1000) / 10 : null,
      n: g.n,
    }
    for (const [key, sum] of Object.entries(g.sums)) {
      const metric = byId.get(key)
      // A rate (cost per km, fare per passenger-km, a percentage) is averaged
      // across the months present; adding twelve monthly rates together would
      // print a figure that means nothing. The metric definition says which.
      const perUnit = isPct(metric?.unit) || metric?.agg === 'avg' || AVERAGED.has(key)
      row[key] = perUnit ? Math.round((sum / (g.counts[key] || 1)) * 10) / 10 : Math.round(sum)
    }
    out.push(row)
  }

  // A column appears only where the field is stored somewhere in scope. A blank
  // cell counts as "not stored": null, undefined, empty text and NaN all mean
  // the branch has no record for that field, and none of them may be printed as
  // a figure or silently dropped from the note under the table.
  const isStored = (v) =>
    v !== null &&
    v !== undefined &&
    v !== '' &&
    !(typeof v === 'number' && !Number.isFinite(v)) &&
    !(typeof v === 'string' && ['NaN', 'null', 'undefined', '-'].includes(v.trim()))
  const present = def.fields.filter((f) => out.some((r) => isStored(r[f])))
  // One naming rule for both the column head and the "nothing stored yet" note,
  // so a field id can never reach the screen where a label belongs.
  const labelFor = (f) => {
    const metric = byId.get(f)
    const label =
      f === 'revenue' ? 'Revenue' : f === 'profit' ? 'Profit' : f === 'margin' ? 'Margin' : FIELD_LABELS[f]?.en || metric?.nameEn || f
    const labelAr =
      f === 'revenue' ? 'الإيراد' : f === 'profit' ? 'الربح' : f === 'margin' ? 'الهامش' : FIELD_LABELS[f]?.ar || metric?.nameAr || label
    return { label, labelAr }
  }
  const cols = [
    { id: 'branch', label: 'Branch', labelAr: 'الفرع' },
    ...present.map((f) => {
      const kind = kindFor(byId.get(f), f)
      // A metric the registry marks as a rate is averaged, so its value has a
      // decimal: print it rather than rounding the rate to a whole pound.
      const rateKind = byId.get(f)?.agg === 'avg' && kind === 'money' ? 'money1' : kind
      return { id: f, ...labelFor(f), kind: rateKind }
    }),
    { id: 'n', label: 'Months reported', labelAr: 'أشهر مُبلَّغ عنها', kind: 'num' },
  ]

  const sortKey = present.includes(def.sort) ? def.sort : 'revenue'
  out.sort((a, b) => (def.desc ? (b[sortKey] || 0) - (a[sortKey] || 0) : (a[sortKey] || 0) - (b[sortKey] || 0)))
  // The note names every column where some branch has no stored figure, so a
  // dash in the table always has its reason printed under it.
  const note = def.fields.filter((f) => out.some((r) => !isStored(r[f]))).map(labelFor)
  return { cols, rows: out, note }
}

export const sectorReportIds = new Set(
  Object.values(SECTOR_REPORTS).flatMap((list) => list.map((r) => r.id)),
)
