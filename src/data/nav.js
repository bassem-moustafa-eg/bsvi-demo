import {
  LayoutDashboard,
  LineChart,
  Activity,
  Wallet,
  Receipt,
  Brain,
  Siren,
  Lightbulb,
  Scale,
  HeartPulse,
  ClipboardList,
  History,
  SlidersHorizontal,
  Database,
  ClipboardCheck,
  ShieldCheck,
  Banknote,
  ShoppingCart,
  HandCoins,
  Gavel,
  BadgeCheck,
  FileText,
  Building2,
  Users,
  KeyRound,
  ShieldAlert,
  PieChart,
  Server,
  Settings,
  Palette,
  Layers,
  Ruler,
  Landmark,
  Sparkles,
  Compass,
  UserPlus,
  Mail,
  Lock,
  Network,
  Info,
  Store,
  PlusCircle,
  ClipboardPen,
  Inbox,
  Paperclip,
  Upload,
  MapPin,
  Crown,
  Stethoscope,
  RefreshCw,
} from 'lucide-react'

/**
 * Navigation architecture.
 * `live: true`  → the module is implemented in this release.
 * live: false   → the module is planned; its route renders an honest "planned" screen.
 */
export const NAV = [
  {
    id: 'overview',
    items: [
      { id: 'myWorld', path: '/', icon: LayoutDashboard, live: true },
      { id: 'executive', path: '/executive', icon: LineChart, live: true },
      { id: 'performance', path: '/performance', icon: Activity, live: true },
    ],
  },
  {
    id: 'intelligence',
    items: [
      { id: 'copilot', path: '/copilot', icon: Sparkles, live: true },
      { id: 'bsvi', path: '/bsvi', icon: Compass, live: true },
      { id: 'bsviDiagnose', path: '/bsvi/diagnose', icon: Stethoscope, live: true },
      { id: 'bsviCycle', path: '/bsvi/cycle', icon: RefreshCw, live: true },
      { id: 'profit', path: '/profit', icon: Wallet, live: true },
      { id: 'cost', path: '/cost', icon: Receipt, live: true },
      { id: 'decision', path: '/decision-intelligence', icon: Brain, live: true },
      { id: 'earlyWarning', path: '/early-warning', icon: Siren, live: true },
      { id: 'opportunities', path: '/opportunities', icon: Lightbulb, live: true },
      { id: 'benchmarking', path: '/benchmarking', icon: Scale, live: true },
      { id: 'branchHealth', path: '/branch-health', icon: HeartPulse, live: true },
    ],
  },
  {
    id: 'access',
    items: [
      { id: 'members', path: '/admin/members', icon: Users, live: true },
      { id: 'inviteMembers', path: '/admin/invitations', icon: UserPlus, live: true },
      { id: 'guests', path: '/admin/guests', icon: Mail, live: true },
      { id: 'accessSettings', path: '/admin/access', icon: Lock, live: true },
      { id: 'exceptions', path: '/admin/exceptions', icon: KeyRound, live: true },
      { id: 'roleReview', path: '/admin/role-review', icon: ClipboardCheck, live: true },
      { id: 'governance', path: '/admin/governance', icon: ShieldCheck, live: true },
    ],
  },
  {
    id: 'management',
    items: [
      { id: 'actionPlans', path: '/action-plans', icon: ClipboardList, live: true },
      { id: 'tasks', path: '/tasks', icon: ClipboardCheck, live: true },
      { id: 'notifications', path: '/notifications', icon: Inbox, live: true },
      { id: 'decisionHistory', path: '/decision-history', icon: History, live: true },
      { id: 'scenario', path: '/scenario-simulator', icon: SlidersHorizontal, live: true },
    ],
  },
  {
    id: 'operations',
    items: [
      { id: 'finNew', path: '/finance/new', icon: PlusCircle, live: true },
      { id: 'finNewOp', path: '/finance/new/operational', icon: ClipboardPen, live: true },
      { id: 'finMine', path: '/finance/submissions', icon: Inbox, live: true },
      { id: 'finReview', path: '/finance/review', icon: ClipboardCheck, live: true },
      { id: 'finApprovals', path: '/finance/approvals', icon: BadgeCheck, live: true },
      { id: 'finRecords', path: '/finance/records', icon: Banknote, live: true },
      { id: 'finOpRecords', path: '/finance/operational', icon: Database, live: true },
      { id: 'finDocs', path: '/finance/documents', icon: Paperclip, live: true },
      { id: 'finImport', path: '/finance/import', icon: Upload, live: true },
      { id: 'finQuality', path: '/finance/data-quality', icon: PieChart, live: true },
      { id: 'finBudgets', path: '/finance/budgets', icon: Wallet, live: true },
      { id: 'finReports', path: '/finance/reports', icon: FileText, live: true },
      { id: 'finAudit', path: '/finance/audit', icon: History, live: true },
      { id: 'procurement', path: '/operations/procurement', icon: ShoppingCart, live: false },
      { id: 'collections', path: '/operations/collections', icon: HandCoins, live: false },
      { id: 'legal', path: '/operations/legal', icon: Gavel, live: false },
      { id: 'quality', path: '/operations/quality', icon: BadgeCheck, live: false },
    ],
  },
  {
    id: 'reports',
    items: [{ id: 'reports', path: '/reports', icon: FileText, live: true }],
  },
  {
    id: 'administration',
    items: [
      { id: 'adminHome', path: '/admin', icon: LayoutDashboard, live: true },
      { id: 'superAdmin', path: '/admin/super-admin', icon: Crown, live: true },
      { id: 'organization', path: '/admin/organization', icon: Building2, live: true },
      { id: 'branches', path: '/admin/branches', icon: Store, live: true },
      { id: 'geography', path: '/admin/geography', icon: MapPin, live: true },
      { id: 'responsibilities', path: '/admin/responsibilities', icon: ClipboardCheck, live: true },
      { id: 'users', path: '/admin/users', icon: Network, live: true },
      { id: 'roles', path: '/admin/roles', icon: KeyRound, live: true },
      { id: 'permissions', path: '/admin/permissions', icon: ShieldAlert, live: true },
      { id: 'metrics', path: '/admin/metrics', icon: Ruler, live: true },
      { id: 'compliance', path: '/admin/compliance', icon: Landmark, live: true },
      { id: 'aiGateway', path: '/admin/ai', icon: Sparkles, live: true },
      { id: 'tenant', path: '/admin/tenant', icon: Layers, live: true },
      { id: 'settings', path: '/admin/settings', icon: Settings, live: true },
      { id: 'brand', path: '/admin/brand', icon: Palette, live: true },
      { id: 'about', path: '/about', icon: Info, live: true },
      { id: 'platform', path: '/platform', icon: Server, live: true },
      { id: 'dataQuality', path: '/admin/data-quality', icon: PieChart, live: false },
      { id: 'systemHealth', path: '/admin/system-health', icon: Server, live: false },
    ],
  },
]

export const FLAT_NAV = NAV.flatMap((section) =>
  section.items.map((item) => ({ ...item, section: section.id })),
)

export function findNavItem(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/'
  return FLAT_NAV.find((item) => item.path === path) || null
}

export const LIVE_MODULES = FLAT_NAV.filter((item) => item.live)
