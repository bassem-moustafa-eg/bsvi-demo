/**
 * Sidebar labels for the profitability and cost section.
 * The shell resolves a section label as t(`nav.section.<id>`) and an item as
 * t(`nav.<id>`), so these keys join the main dictionary like the rest.
 */
import { messages } from './messages'

export const costNav = {
  en: {
    'nav.section.cost': 'Profitability & cost',
    'nav.costCenters': 'Cost centres',
    'nav.costExpenses': 'Expense register',
    'nav.costBranch': 'Branch profitability',
    'nav.costCompany': 'Company profitability',
    'nav.costAllocation': 'Cost allocation',
    'nav.costAnalysis': 'Expense & profit analysis',
    'nav.costCentral': 'Central & recurring',
    'nav.costFinanceTax': 'Finance & tax',
    'nav.costBudget': 'Budget and forecast',
    'nav.costClosing': 'Period closing',
    'nav.costDrivers': 'Why profit moved',
    'nav.costReports': 'Financial reports',
    'nav.costGeo': 'Geographic register',
  },
  ar: {
    'nav.section.cost': 'الربحية والتكلفة',
    'nav.costCenters': 'مراكز التكلفة',
    'nav.costExpenses': 'سجل المصروفات',
    'nav.costBranch': 'ربحية الفرع',
    'nav.costCompany': 'ربحية الشركة',
    'nav.costAllocation': 'توزيع التكاليف',
    'nav.costAnalysis': 'تحليل المصروفات والربح',
    'nav.costCentral': 'المصروفات المركزية والمتكررة',
    'nav.costFinanceTax': 'التمويل والضرائب',
    'nav.costBudget': 'الموازنة والتوقعات',
    'nav.costClosing': 'إقفال الفترة',
    'nav.costDrivers': 'لماذا تغير الربح',
    'nav.costReports': 'التقارير المالية',
    'nav.costGeo': 'الدليل الجغرافي',
  },
}

Object.assign(messages.en, costNav.en)
Object.assign(messages.ar, costNav.ar)

export default costNav
