import React from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import LocaleProvider from './i18n/LocaleProvider'
import { ThemeProvider } from './theme/ThemeProvider'
import './i18n/extra'
import './i18n/late'
import './i18n/bsviPlus'
import './i18n/costNav'
import { useAuth } from './auth/AuthProvider'
import { DataProvider } from './data/DataProvider'
import { GovernanceProvider } from './data/GovernanceProvider'
import { MembershipProvider } from './data/MembershipProvider'
import { FinanceProvider } from './data/FinanceProvider'
import { CostProvider } from './data/CostProvider'
import { WorkProvider } from './data/WorkProvider'
import { IntelProvider } from './data/IntelProvider'
import { SectorProvider } from './data/SectorProvider'
import AppShell from './components/AppShell'
import Login from './pages/Login'
import ChooseSector from './pages/ChooseSector'
import SectorPlaybook from './pages/SectorPlaybook'
import Glossary from './pages/Glossary'
import { useSectorPref } from './lib/sectorPref'

import MyWorld from './pages/MyWorld'
import Sectors from './pages/Sectors'
import NewCompany from './pages/NewCompany'
import Ledger from './pages/Ledger'
import Executive from './pages/Executive'
import Performance from './pages/Performance'
import Bsvi from './pages/Bsvi'
import BsviDiagnose from './pages/BsviDiagnose'
import BsviCycle from './pages/BsviCycle'
import InvestorLinks from './pages/InvestorLinks'
import Copilot from './pages/Copilot'
import Profit from './pages/Profit'
import Cost from './pages/Cost'
import BranchHealth from './pages/BranchHealth'
import EarlyWarning from './pages/EarlyWarning'
import ActionPlans from './pages/ActionPlans'
import Members from './pages/Members'
import Invitations from './pages/Invitations'
import AccessSettings from './pages/AccessSettings'
import Organization from './pages/Organization'
import Branches from './pages/Branches'
import UsersPage from './pages/UsersPage'
import Roles from './pages/Roles'
import PermissionMatrix from './pages/PermissionMatrix'
import Governance from './pages/Governance'
import Metrics from './pages/Metrics'
import Compliance from './pages/Compliance'
import AiGateway from './pages/AiGateway'
import Tenant from './pages/Tenant'
import Settings from './pages/Settings'
import BrandSystem from './pages/BrandSystem'
import About from './pages/About'
import Platform from './pages/Platform'
import AccessExceptions from './pages/AccessExceptions'
import RoleReview from './pages/RoleReview'
import AdminHome from './pages/AdminHome'
import SuperAdmin from './pages/SuperAdmin'
import Responsibilities from './pages/Responsibilities'
import Geography from './pages/Geography'
import ModulePage from './pages/ModulePage'
import FinanceEntry from './pages/FinanceEntry'
import OperationalEntry from './pages/OperationalEntry'
import FinanceWorkflow from './pages/FinanceWorkflow'
import FinanceRegister from './pages/FinanceRegister'
import FinanceDocuments from './pages/FinanceDocuments'
import FinanceImport from './pages/FinanceImport'
import FinanceQuality from './pages/FinanceQuality'
import FinanceBudgets from './pages/FinanceBudgets'
import FinanceReports from './pages/FinanceReports'
import FinanceAudit from './pages/FinanceAudit'
import Tasks from './pages/Tasks'
import Notifications from './pages/Notifications'
import Reports from './pages/Reports'
import BranchWorkspace from './pages/BranchWorkspace'
import DecisionIntelligence from './pages/DecisionIntelligence'
import DecisionHistory from './pages/DecisionHistory'
import Opportunities from './pages/Opportunities'
import Forecast from './pages/Forecast'
import Rollup from './pages/Rollup'
import DecisionSim from './pages/DecisionSim'
import Digest from './pages/Digest'
import Register from './pages/Register'
import Benchmarking from './pages/Benchmarking'
import ScenarioSimulator from './pages/ScenarioSimulator'
import CostCenters from './pages/cost/CostCenters'
import CostExpenses from './pages/cost/Expenses'
import CostBranchProfit from './pages/cost/BranchProfit'
import CostCompanyProfit from './pages/cost/CompanyProfit'
import CostAllocation from './pages/cost/Allocation'
import CostAnalysis from './pages/cost/CostAnalysis'
import CostCentral from './pages/cost/CentralExpenses'
import CostFinanceTax from './pages/cost/FinanceTax'
import CostBudget from './pages/cost/Budget'
import CostClosing from './pages/cost/Closing'
import CostDrivers from './pages/cost/Drivers'
import CostReports from './pages/cost/CostReports'
import GeoRegister from './pages/cost/GeoRegister'
import AssistantSettings from './pages/AssistantSettings'

import SetPassword from './pages/SetPassword'

function Splash() {
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-[var(--bg)]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-teal-500" />
        <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--muted)]">PVM</div>
      </div>
    </div>
  )
}

function Workspace() {
  return (
    <DataProvider>
     <SectorProvider>
      <GovernanceProvider>
        <MembershipProvider>
          <FinanceProvider>
            <CostProvider>
            <WorkProvider>
              <IntelProvider>
                <Routes>
                  <Route element={<AppShell />}>
                    <Route index element={<MyWorld />} />
                    <Route path="executive" element={<Executive />} />
                    <Route path="performance" element={<Performance />} />
                    <Route path="bsvi" element={<Bsvi />} />
                    <Route path="bsvi/diagnose" element={<BsviDiagnose />} />
                    <Route path="bsvi/cycle" element={<BsviCycle />} />
                    <Route path="investor-links" element={<InvestorLinks />} />
                    <Route path="copilot" element={<Copilot />} />
                    <Route path="profit" element={<Profit />} />
                    <Route path="cost" element={<Cost />} />
                    <Route path="early-warning" element={<EarlyWarning />} />
                    <Route path="branch-health" element={<BranchHealth />} />
                    <Route path="action-plans" element={<ActionPlans />} />
                    <Route path="decision-intelligence" element={<DecisionIntelligence />} />
                    <Route path="decision-history" element={<DecisionHistory />} />
                    <Route path="opportunities" element={<Opportunities />} />
                    <Route path="forecast" element={<Forecast />} />
                    <Route path="finance/rollup" element={<Rollup />} />
                    <Route path="decision-simulator" element={<DecisionSim />} />
                    <Route path="weekly-digest" element={<Digest />} />
                    <Route path="operations/procurement" element={<Register id="procurement" />} />
                    <Route path="operations/collections" element={<Register id="collections" />} />
                    <Route path="operations/legal" element={<Register id="legal" />} />
                    <Route path="operations/quality" element={<Register id="quality" />} />
                    <Route path="admin/data-quality" element={<Register id="dataQuality" />} />
                    <Route path="admin/system-health" element={<Register id="systemHealth" />} />
                    <Route path="benchmarking" element={<Benchmarking />} />
                    <Route path="scenario-simulator" element={<ScenarioSimulator />} />
                    <Route path="tasks" element={<Tasks />} />
                    <Route path="notifications" element={<Notifications />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="branches/:branchId" element={<BranchWorkspace />} />
                    <Route path="admin" element={<AdminHome />} />
                    <Route path="admin/super-admin" element={<SuperAdmin />} />
                    <Route path="admin/responsibilities" element={<Responsibilities />} />
                    <Route path="admin/geography" element={<Geography />} />
                    <Route path="admin/members" element={<Members />} />
                    <Route path="admin/invitations" element={<Invitations />} />
                    <Route path="admin/guests" element={<AccessSettings initialTab="guests" />} />
                    <Route path="admin/access" element={<AccessSettings />} />
                    <Route path="admin/organization" element={<Organization />} />
                    <Route path="admin/branches" element={<Branches />} />
                    <Route path="admin/users" element={<UsersPage />} />
                    <Route path="admin/roles" element={<Roles />} />
                    <Route path="admin/permissions" element={<PermissionMatrix />} />
                    <Route path="admin/governance" element={<Governance />} />
                    <Route path="admin/metrics" element={<Metrics />} />
                    <Route path="finance/ledger" element={<Ledger />} />
                    <Route path="admin/sectors" element={<Sectors />} />
                    <Route path="admin/new-company" element={<NewCompany />} />
                    <Route path="admin/compliance" element={<Compliance />} />
                    <Route path="admin/ai" element={<AiGateway />} />
                    <Route path="sector" element={<ChooseSector inline />} />
                    <Route path="sector/playbook" element={<SectorPlaybook />} />
                    <Route path="glossary" element={<Glossary />} />
                    <Route path="admin/tenant" element={<Tenant />} />
                    <Route path="admin/settings" element={<Settings />} />
                    <Route path="admin/brand" element={<BrandSystem />} />
                    <Route path="admin/exceptions" element={<AccessExceptions />} />
                    <Route path="admin/role-review" element={<RoleReview />} />
                    <Route path="finance/new" element={<FinanceEntry />} />
                    <Route path="finance/new/operational" element={<OperationalEntry />} />
                    <Route path="finance/entry/:id" element={<FinanceEntry />} />
                    <Route path="finance/submissions" element={<FinanceWorkflow key="mine" initialTab="mine" />} />
                    <Route path="finance/review" element={<FinanceWorkflow key="review" initialTab="review" />} />
                    <Route path="finance/approvals" element={<FinanceWorkflow key="approval" initialTab="approval" />} />
                    <Route path="finance/returned" element={<FinanceWorkflow key="returned" initialTab="returned" />} />
                    <Route path="finance/records" element={<FinanceRegister key="fin" initialTab="financial" />} />
                    <Route path="finance/operational" element={<FinanceRegister key="ops" initialTab="operational" />} />
                    <Route path="finance/documents" element={<FinanceDocuments />} />
                    <Route path="finance/import" element={<FinanceImport />} />
                    <Route path="finance/data-quality" element={<FinanceQuality />} />
                    <Route path="finance/budgets" element={<FinanceBudgets />} />
                    <Route path="finance/reports" element={<FinanceReports />} />
                    <Route path="finance/audit" element={<FinanceAudit />} />
                    <Route path="cost/centers" element={<CostCenters />} />
                    <Route path="cost/expenses" element={<CostExpenses />} />
                    <Route path="cost/branch" element={<CostBranchProfit />} />
                    <Route path="cost/company" element={<CostCompanyProfit />} />
                    <Route path="cost/allocation" element={<CostAllocation />} />
                    <Route path="cost/analysis" element={<CostAnalysis />} />
                    <Route path="cost/central" element={<CostCentral />} />
                    <Route path="cost/finance-tax" element={<CostFinanceTax />} />
                    <Route path="cost/budget" element={<CostBudget />} />
                    <Route path="cost/closing" element={<CostClosing />} />
                    <Route path="cost/drivers" element={<CostDrivers />} />
                    <Route path="cost/reports" element={<CostReports />} />
                    <Route path="cost/geo" element={<GeoRegister />} />
                    <Route path="admin/assistant" element={<AssistantSettings />} />
                    <Route path="about" element={<About />} />
                    <Route path="platform" element={<Platform />} />
                    <Route path="*" element={<ModulePage />} />
                  </Route>
                </Routes>
              </IntelProvider>
            </WorkProvider>
            </CostProvider>
          </FinanceProvider>
        </MembershipProvider>
      </GovernanceProvider>
     </SectorProvider>
    </DataProvider>
  )
}

export default function App() {
  const { user, booting, inviteMode } = useAuth()
  // The sector is the entry step: it decides the menu order and the entry view,
  // so nothing renders before it is chosen.
  const sectorId = useSectorPref()
  return (
    <ThemeProvider>
      <LocaleProvider>
        <HashRouter>
          {booting ? <Splash /> : inviteMode ? <SetPassword /> : !user ? <Login /> : !sectorId ? <ChooseSector /> : <Workspace />}
        </HashRouter>
      </LocaleProvider>
    </ThemeProvider>
  )
}
