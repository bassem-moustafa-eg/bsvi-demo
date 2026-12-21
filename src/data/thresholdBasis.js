/**
 * The benchmark behind a sector's warning line.
 *
 * A threshold is a judgement, and a reader is entitled to see who made it. Each
 * rule on a sector row carries the sentence it follows and the address of the
 * published source; this module turns that into a short name in the reader's
 * language so a screen can print one compact line under the limit instead of a
 * wall of text.
 */

export const SOURCE_NAMES = {
  'https://www.cgap.org/sites/default/files/CGAP-Technical-Guide-Due-Diligence-Guidelines-for-the-Review-of-Microcredit-Loan-Portfolios-Dec-2009.pdf': {
    en: 'CGAP due diligence guidelines 2009',
    ar: 'CGAP — إرشادات العناية الواجبة 2009',
  },
  'https://www.cgap.org/blog/is-95-good-collection-rate': {
    en: 'CGAP on collection rates',
    ar: 'CGAP — معدل التحصيل',
  },
  'https://www.mfw4a.org/sites/default/files/resources/The_Microfinance_Business_model_Enduring_Subsidy_and_Modest_Profit.pdf': {
    en: 'World Bank WPS7786 on the microfinance business model',
    ar: 'البنك الدولي WPS7786 — نموذج عمل التمويل الأصغر',
  },
  'https://whipplewood.com/insights/financial-benchmarks-for-restaurants/': {
    en: 'WhippleWood benchmarks, on National Restaurant Association 2026 data',
    ar: 'WhippleWood — معايير المطاعم وفق بيانات الجمعية الوطنية 2026',
  },
  'https://www.bakertilly.com/insights/prime-cost-target-tips': {
    en: 'Baker Tilly prime cost targets',
    ar: 'Baker Tilly — التكلفة الأساسية',
  },
  'https://restaurant.org/education-and-resources/resource-library/control-your-food-waste-to-reduce-rising-costs/': {
    en: 'National Restaurant Association on waste',
    ar: 'الجمعية الوطنية للمطاعم — هدر الطعام',
  },
  'https://www.cbre.com/insights/reports/2024-global-hotels': {
    en: 'CBRE global hotels outlook 2024',
    ar: 'CBRE — توقعات الفنادق 2024',
  },
  'https://www.cloudbeds.com/hotel-business/profit-margin/': {
    en: 'STR/CoStar hotel P&L 2024',
    ar: 'STR/CoStar — نتائج الفنادق 2024',
  },
  'https://nrf.com/media-center/press-releases/shrink-accounted-over-112-billion-industry-losses-2022-according-nrf': {
    en: 'NRF retail security survey 2023',
    ar: 'الاتحاد الوطني للتجزئة — مسح الأمن 2023',
  },
  'https://www.fieldpie.com/blog/merchandising-kpis/': {
    en: 'Inventory-turn benchmarks',
    ar: 'مقاييس دوران المخزون',
  },
  'https://ecr-community.org/wp-content/uploads/2016/10/ecr-europe-osa-optimal-shelf-availability.pdf': {
    en: 'ECR Europe shelf availability',
    ar: 'ECR أوروبا — توافر الرفوف',
  },
  'https://manufacturing-today.com/news/operations/': {
    en: 'Manufacturing Today on operational excellence',
    ar: 'Manufacturing Today — التميز التشغيلي',
  },
  'https://kpmg.com/us/en/articles/2026/perfect-order-performance.html': {
    en: 'KPMG on perfect order performance',
    ar: 'KPMG — الطلب الكامل في الموعد',
  },
  'https://www.apqc.org/resources/benchmarking/open-standards-benchmarking/measures/perfect-order-performance': {
    en: 'APQC perfect order performance',
    ar: 'APQC — أداء الطلب الكامل',
  },
  'https://www.greenbaywi.gov/DocumentCenter/View/3192/Standards-Policy---Performance-Standards-PDF': {
    en: 'Green Bay Metro service standards, set under FTA Circular 4702.1b',
    ar: 'معايير خدمة Green Bay Metro وفق تعميم FTA 4702.1b',
  },
  'https://autorite-transports.fr/wp-content/uploads/2024/06/pr-report-on-coach-services-in-2023-06-2024-1.pdf': {
    en: 'French transport regulator 2023',
    ar: 'هيئة النقل الفرنسية 2023',
  },
  'https://www.healthandfitnessbusiness.org/2026-global-report/operator-snapshot': {
    en: 'HFA global report 2026',
    ar: 'HFA — التقرير العالمي 2026',
  },
  'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/margin.html': {
    en: 'Damodaran margins by sector 2026',
    ar: 'Damodaran — هوامش القطاعات 2026',
  },
}

/** The rule behind one metric, with a short source name in the reader's language. */
export function basisFor(thresholds, metricId, lang) {
  const rule = thresholds?.metrics?.[metricId]
  if (!rule || !rule.basis) return null
  const named = rule.src ? SOURCE_NAMES[rule.src] : null
  return {
    basis: rule.basis,
    src: rule.src || '',
    name: named ? (lang === 'ar' ? named.ar : named.en) : '',
  }
}
