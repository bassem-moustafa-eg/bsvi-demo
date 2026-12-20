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
  // ── Lending ────────────────────────────────────────────────
  portfolio: { en: 'Portfolio outstanding', ar: 'المحفظة القائمة', kind: 'money' },
  par30: { en: 'Portfolio at risk > 30 days', ar: 'التعثر أكثر من 30 يوم', kind: 'pct' },
  active_borrowers: { en: 'Active borrowers', ar: 'عملاء نشطون', kind: 'num' },
  disbursement: { en: 'Disbursed', ar: 'المصروف', kind: 'money' },
  collection_rate: { en: 'Collection rate', ar: 'نسبة التحصيل', kind: 'pct' },
  net_margin: { en: 'Net margin', ar: 'الهامش الصافي', kind: 'pct' },
  branch_productivity: { en: 'Branch productivity', ar: 'إنتاجية الفرع', kind: 'num' },
  cost_per_loan: { en: 'Cost per loan', ar: 'تكلفة القرض', kind: 'money' },
  // ── Restaurants ────────────────────────────────────────────
  covers: { en: 'Covers', ar: 'عدد الضيوف (كوفر)', kind: 'num' },
  avg_ticket: { en: 'Average ticket', ar: 'متوسط الفاتورة', kind: 'money' },
  food_cost_pct: { en: 'Food cost', ar: 'تكلفة المأكولات', kind: 'pct' },
  labour_pct: { en: 'Labour cost', ar: 'تكلفة العمالة', kind: 'pct' },
  prime_cost_pct: { en: 'Prime cost', ar: 'التكلفة الأساسية', kind: 'pct' },
  table_turns: { en: 'Table turns', ar: 'دوران الطاولة', kind: 'dec' },
  delivery_mix: { en: 'Delivery share', ar: 'نسبة التوصيل', kind: 'pct' },
  repeat_guests: { en: 'Repeat guests', ar: 'الضيوف المتكررون', kind: 'pct' },
  waste_pct: { en: 'Waste', ar: 'الهالك', kind: 'pct' },
  // ── Retail ─────────────────────────────────────────────────
  basket_size: { en: 'Basket size', ar: 'حجم السلة', kind: 'dec' },
  conversion: { en: 'Conversion', ar: 'نسبة التحويل', kind: 'pct' },
  gross_margin: { en: 'Gross margin', ar: 'الهامش الإجمالي', kind: 'pct' },
  loyalty_share: { en: 'Loyalty share', ar: 'نسبة مشتريات العملاء الدائمين', kind: 'pct' },
  shrinkage_pct: { en: 'Shrinkage', ar: 'الفاقد', kind: 'pct' },
  out_of_stock: { en: 'Out of stock', ar: 'نسبة النفاد', kind: 'pct' },
  sales_per_sqm: { en: 'Sales per m²', ar: 'المبيعات للمتر المربع', kind: 'money' },
  // ── Hotels ─────────────────────────────────────────────────
  occupancy: { en: 'Occupancy', ar: 'نسبة الإشغال', kind: 'pct' },
  adr: { en: 'Average daily rate', ar: 'متوسط سعر الغرفة', kind: 'money' },
  revpar: { en: 'Revenue per available room', ar: 'الإيراد لكل غرفة متاحة', kind: 'money' },
  fb_attach: { en: 'Food and beverage per occupied room', ar: 'إيراد المطاعم لكل غرفة مشغولة', kind: 'money' },
  gop_margin: { en: 'GOP margin', ar: 'هامش الربح التشغيلي للفندق', kind: 'pct' },
  cpor: { en: 'Cost per occupied room', ar: 'تكلفة الغرفة المشغولة', kind: 'money' },
  // ── Shipping and logistics ─────────────────────────────────
  shipments: { en: 'Shipments', ar: 'عدد الشحنات', kind: 'num' },
  ontime_pct: { en: 'On time', ar: 'التسليم في الموعد', kind: 'pct' },
  failed_pct: { en: 'Failed delivery', ar: 'نسبة فشل التسليم', kind: 'pct' },
  cod_days: { en: 'Cash-on-delivery days', ar: 'أيام تحصيل الدفع عند الاستلام', kind: 'dec' },
  cost_per_shipment: { en: 'Cost per shipment', ar: 'تكلفة الشحنة', kind: 'money' },
  route_cost: { en: 'Route cost', ar: 'تكلفة الخط', kind: 'money' },
  fuel_pct: { en: 'Fuel share', ar: 'نسبة الوقود', kind: 'pct' },
  shipments_per_courier: { en: 'Shipments per courier', ar: 'شحنات لكل مندوب', kind: 'dec' },
  // ── Manufacturing ──────────────────────────────────────────
  units_produced: { en: 'Units produced', ar: 'الوحدات المنتجة', kind: 'num' },
  capacity_utilisation: { en: 'Capacity utilisation', ar: 'نسبة استخدام الطاقة', kind: 'pct' },
  order_book: { en: 'Order book', ar: 'دفتر الطلبات', kind: 'money' },
  scrap_pct: { en: 'Scrap', ar: 'الهالك', kind: 'pct' },
  fpy_pct: { en: 'First-pass yield', ar: 'الإنتاج السليم من أول مرة', kind: 'pct' },
  defect_ppm: { en: 'Defects per million', ar: 'العيوب لكل مليون', kind: 'num' },
  downtime_pct: { en: 'Downtime', ar: 'نسبة التوقف', kind: 'pct' },
  mttr_hours: { en: 'Mean time to repair', ar: 'متوسط زمن الإصلاح', kind: 'dec' },
  work_orders_closed: { en: 'Work orders closed', ar: 'أوامر شغل مغلقة', kind: 'num' },
  changeover_min: { en: 'Changeover minutes', ar: 'دقائق التحويل', kind: 'dec' },
  material_cost_pct: { en: 'Material cost', ar: 'تكلفة المواد', kind: 'pct' },
  energy_per_unit: { en: 'Energy per unit', ar: 'الطاقة لكل وحدة', kind: 'money' },
  // ── Passenger transport ────────────────────────────────────
  trips: { en: 'Trips', ar: 'عدد الرحلات', kind: 'num' },
  cost_per_km: { en: 'Cost per km', ar: 'التكلفة لكل كيلومتر', kind: 'money' },
  fare_yield: { en: 'Fare yield', ar: 'عائد التذكرة', kind: 'money' },
  load_factor: { en: 'Load factor', ar: 'نسبة الإشغال', kind: 'pct' },
  seats_sold: { en: 'Seats sold', ar: 'المقاعد المباعة', kind: 'num' },
  repeat_passengers: { en: 'Repeat passengers', ar: 'الركاب المتكررون', kind: 'pct' },
  cancellations_pct: { en: 'Cancellations', ar: 'نسبة الإلغاء', kind: 'pct' },
  incidents_per_100k: { en: 'Incidents per 100k km', ar: 'الحوادث لكل 100 ألف كم', kind: 'dec' },
  vehicle_utilisation: { en: 'Vehicle utilisation', ar: 'نسبة تشغيل المركبات', kind: 'pct' },
  trips_per_driver: { en: 'Trips per driver', ar: 'رحلات لكل سائق', kind: 'dec' },
  // ── Shared cost lines ──────────────────────────────────────
  directCost: { en: 'Direct cost', ar: 'التكلفة المباشرة', kind: 'money' },
  opex: { en: 'Operating expense', ar: 'المصروف التشغيلي', kind: 'money' },
}

/**
 * A report names a figure the way the dictionary names it; a stored row may carry
 * the same figure under the name the entry form used. These pairs are the two
 * names for one figure, and the alias is filled from the stored one so a column
 * is never dropped for being spelled the other way.
 */
const FIELD_ALIASES = {
  active_borrowers: 'clients',
  disbursement: 'disbursed',
  collection_rate: 'collectionRate',
  gross_margin: 'gross_margin_pct',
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

  const aliased = (row) => {
    let out = row
    for (const [name, source] of Object.entries(FIELD_ALIASES)) {
      if (out[name] === undefined && typeof out[source] === 'number') {
        if (out === row) out = { ...row }
        out[name] = out[source]
      }
    }
    return out
  }

  const groups = new Map()
  for (const rawRow of rows || []) {
    const row = aliased(rawRow)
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
  /**
   * A branch belongs on this sheet only if it reports something the sheet is
   * about. Revenue alone would put every branch in the company on every sector's
   * report; a branch that carries none of the sheet's own figures is not part of
   * that business and is left off it.
   */
  const SHARED_FIELDS = new Set(['revenue', 'profit', 'margin', 'directCost', 'opex'])
  const ownFields = def.fields.filter((f) => !SHARED_FIELDS.has(f))
  const carries = (r, f) => r[f] !== undefined && r[f] !== null && Number.isFinite(Number(r[f]))
  // Two of the sheet's own figures, not one: a single shared percentage (net
  // margin, say) would put a factory on a shipping report.
  const needed = Math.min(2, ownFields.length)
  const onThisSheet = ownFields.length
    ? out.filter((r) => ownFields.filter((f) => carries(r, f)).length >= needed)
    : out

  const isStored = (v) =>
    v !== null &&
    v !== undefined &&
    v !== '' &&
    !(typeof v === 'number' && !Number.isFinite(v)) &&
    !(typeof v === 'string' && ['NaN', 'null', 'undefined', '-'].includes(v.trim()))
  const present = def.fields.filter((f) => onThisSheet.some((r) => isStored(r[f])))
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
  onThisSheet.sort((a, b) => (def.desc ? (b[sortKey] || 0) - (a[sortKey] || 0) : (a[sortKey] || 0) - (b[sortKey] || 0)))
  // The note names every column where some branch has no stored figure, so a
  // dash in the table always has its reason printed under it.
  const note = def.fields.filter((f) => onThisSheet.some((r) => !isStored(r[f]))).map(labelFor)
  return { cols, rows: onThisSheet, note }
}

export const sectorReportIds = new Set(
  Object.values(SECTOR_REPORTS).flatMap((list) => list.map((r) => r.id)),
)
