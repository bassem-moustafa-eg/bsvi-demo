import React from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import LocaleProvider from './i18n/LocaleProvider'
import { ThemeProvider } from './theme/ThemeProvider'
import './i18n/extra'
import './i18n/late'
import './i18n/bsviPlus'
import { useAuth } from './auth/AuthProvider'
import { DataProvider } from './data/DataProvider'
import { GovernanceProvider } from './data/GovernanceProvider'
import { MembershipProvider } from './data/MembershipProvider'
import { FinanceProvider } from './data/FinanceProvider'
import { WorkProvider } from './data/WorkProvider'
import { IntelProvider } from './data/IntelProvider'
import AppShell from './components/AppShell'
import Login from './pages/Login'

import MyWorld from './pages/MyWorld'
import Executive from './pages/Executive'
import Performance from './pages/Performance'
import Bsvi from './pages/Bsvi'
import BsviDiagnose from './pages/BsviDiagnose'
import BsviCycle from './pages/BsviCycle'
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
import Opportunities from './pages/Opportunities'
import Benchmarking from './pages/Benchmarking'
import ScenarioSimulator from './pages/ScenarioSimulator'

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
      <GovernanceProvider>
        <MembershipProvider>
          <FinanceProvider>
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
                    <Route path="copilot" element={<Copilot />} />
                    <Route path="profit" element={<Profit />} />
                    <Route path="cost" element={<Cost />} />
                    <Route path="early-warning" element={<EarlyWarning />} />
                    <Route path="branch-health" element={<BranchHealth />} />
                    <Route path="action-plans" element={<ActionPlans />} />
                    <Route path="decision-intelligence" element={<DecisionIntelligence />} />
                    <Route path="decision-history" element={<DecisionIntelligence initialTab="history" />} />
                    <Route path="opportunities" element={<Opportunities />} />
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
                    <Route path="admin/compliance" element={<Compliance />} />
                    <Route path="admin/ai" element={<AiGateway />} />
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
                    <Route path="finance/records" element={<FinanceRegister key="fin" initialTab="financial" />} />
                    <Route path="finance/operational" element={<FinanceRegister key="ops" initialTab="operational" />} />
                    <Route path="finance/documents" element={<FinanceDocuments />} />
                    <Route path="finance/import" element={<FinanceImport />} />
                    <Route path="finance/data-quality" element={<FinanceQuality />} />
                    <Route path="finance/budgets" element={<FinanceBudgets />} />
                    <Route path="finance/reports" element={<FinanceReports />} />
                    <Route path="finance/audit" element={<FinanceAudit />} />
                    <Route path="about" element={<About />} />
                    <Route path="platform" element={<Platform />} />
                    <Route path="*" element={<ModulePage />} />
                  </Route>
                </Routes>
              </IntelProvider>
            </WorkProvider>
          </FinanceProvider>
        </MembershipProvider>
      </GovernanceProvider>
    </DataProvider>
  )
}

export default function App() {
  const { user, booting } = useAuth()
  return (
    <ThemeProvider>
      <LocaleProvider>
        <HashRouter>
          {booting ? <Splash /> : !user ? <Login /> : <Workspace />}
        </HashRouter>
      </LocaleProvider>
    </ThemeProvider>
  )
}
