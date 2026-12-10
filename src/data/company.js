/**
 * BSVI Technology — corporate identity and platform-level governance.
 *
 * Two separate administration axes live in PVM:
 *   • tenant administration  (governance_roles / governance_users) — runs the customer organization
 *   • platform administration (platform_staff / platform roles below) — runs the PVM product itself
 *
 * They never imply one another: a tenant administrator gains nothing at platform
 * level, and a platform role carries no access to a customer's business records.
 *
 * Nothing here invents company facts (registration, phone, address, trademark).
 * Fields the owner has not supplied stay empty and are shown as not provided.
 */

export const COMPANY_DEFAULTS = {
  id: 'main',
  companyNameEn: 'BSVI Technology',
  companyNameAr: 'BSVI Technology',
  taglineEn: 'Building Intelligent Systems for Better Business Decisions.',
  taglineAr: 'نبني أنظمة ذكية لقرارات أعمال أفضل.',
  productName: 'PVM',
  productFullEn: 'Profit Visibility & Decision Intelligence',
  productFullAr: 'رؤية الأرباح وذكاء القرار',
  signatureEn: 'PVM by BSVI Technology',
  signatureAr: 'PVM من BSVI Technology',
  supportEmail: '',
  website: '',
  corporateEmail: '',
  reportFooterEn: '',
  reportFooterAr: '',
  defaultLanguage: 'en',
  brandPrimary: '#10243A',
  brandAccent: '#14B8A6',
}

export const COMPANY_FIELDS = [
  'companyNameEn', 'companyNameAr', 'taglineEn', 'taglineAr',
  'productName', 'productFullEn', 'productFullAr',
  'signatureEn', 'signatureAr',
  'supportEmail', 'website', 'corporateEmail',
  'reportFooterEn', 'reportFooterAr',
  'defaultLanguage', 'brandPrimary', 'brandAccent',
]

export function readCompany(row) {
  const r = row || {}
  const out = { ...COMPANY_DEFAULTS }
  COMPANY_FIELDS.forEach((key) => {
    if (r[key] !== undefined && r[key] !== null && r[key] !== '') out[key] = r[key]
  })
  return out
}

// ── Platform-level roles (BSVI Technology staff) ──────────────

export const PLATFORM_MODULES = [
  { id: 'tenants', actions: ['view', 'provision', 'suspend'] },
  { id: 'admins', actions: ['view', 'assign', 'revoke'] },
  { id: 'config', actions: ['view', 'edit'] },
  { id: 'features', actions: ['view', 'edit'] },
  { id: 'templates', actions: ['view', 'edit'] },
  { id: 'security', actions: ['view', 'edit', 'incidents'] },
  { id: 'support', actions: ['grant', 'access', 'revoke'] },
  { id: 'health', actions: ['view'] },
  { id: 'platformaudit', actions: ['view', 'export'] },
]

export const ALL_PLATFORM_PERMISSIONS = PLATFORM_MODULES.flatMap((m) =>
  m.actions.map((a) => `platform.${m.id}.${a}`),
)

export const PLATFORM_ROLES = [
  {
    id: 'bsvi-platform-owner',
    nameEn: 'BSVI Platform Owner',
    nameAr: 'مالك المنصة — BSVI',
    descEn: 'Platform configuration, tenant provisioning, platform administrator assignment, product configuration and platform audit. Highly restricted and fully audited.',
    descAr: 'ضبط المنصة وتجهيز المؤسسات وتعيين مسؤولي المنصة وضبط المنتج ومراجعة أحداث المنصة. صلاحية مقيّدة للغاية ومسجّلة بالكامل.',
    badge: 'owner',
    permissions: [
      'platform.tenants.view', 'platform.tenants.provision', 'platform.tenants.suspend',
      'platform.admins.view', 'platform.admins.assign', 'platform.admins.revoke',
      'platform.config.view', 'platform.config.edit',
      'platform.features.view', 'platform.features.edit',
      'platform.templates.view', 'platform.templates.edit',
      'platform.health.view',
      'platform.platformaudit.view', 'platform.platformaudit.export',
      'platform.support.grant', 'platform.support.revoke',
    ],
  },
  {
    id: 'bsvi-security-admin',
    nameEn: 'BSVI Security Administrator',
    nameAr: 'مسؤول أمن المنصة — BSVI',
    descEn: 'Platform security configuration, security policies, incidents, privileged access reviews and security audit. No customer financial records.',
    descAr: 'ضبط أمن المنصة والسياسات والحوادث ومراجعة الوصول المميز وتدقيق الأمن. لا يصل إلى سجلات العملاء المالية.',
    badge: 'security',
    permissions: [
      'platform.security.view', 'platform.security.edit', 'platform.security.incidents',
      'platform.admins.view',
      'platform.support.revoke',
      'platform.platformaudit.view',
      'platform.tenants.view',
      'platform.health.view',
    ],
  },
  {
    id: 'bsvi-technical-support',
    nameEn: 'BSVI Technical Support',
    nameAr: 'الدعم الفني — BSVI',
    descEn: 'Approved support operations only. Customer business data is denied by default; access requires a customer-authorized, time-limited grant with a recorded reason.',
    descAr: 'عمليات دعم معتمدة فقط. تُرفض بيانات أعمال العملاء افتراضيًا، ولا يُمنح الوصول إلا بتفويض من العميل ولمدة محدودة وبسبب مسجّل.',
    badge: 'support',
    permissions: ['platform.tenants.view', 'platform.health.view', 'platform.support.access'],
  },
  {
    id: 'bsvi-product-admin',
    nameEn: 'BSVI Product Administrator',
    nameAr: 'مسؤول المنتج — BSVI',
    descEn: 'Product configuration, feature availability, industry templates and approved platform-level content. No unrestricted security or customer-data access.',
    descAr: 'ضبط المنتج وتوفر الميزات وقوالب القطاعات والمحتوى المعتمد على مستوى المنصة، دون وصول أمني أو وصول غير مقيّد لبيانات العملاء.',
    badge: 'product',
    permissions: [
      'platform.config.view', 'platform.config.edit',
      'platform.features.view', 'platform.features.edit',
      'platform.templates.view', 'platform.templates.edit',
      'platform.tenants.view',
    ],
  },
]

export const platformRoleById = (id) => PLATFORM_ROLES.find((r) => r.id === id) || null

export function platformPermissions(roleIds) {
  const set = new Set()
  ;(roleIds || []).forEach((id) => {
    const role = platformRoleById(id)
    if (role) role.permissions.forEach((p) => set.add(p))
  })
  return set
}

/** Which resources a support grant may cover — never "everything". */
export const SUPPORT_RESOURCES = [
  'diagnostics',
  'tenant-configuration',
  'user-list',
  'audit-trail',
  'metric-definitions',
  'financial-records',
  'personal-data',
]

/** Sensitive support resources need explicit customer authorization. */
export const SENSITIVE_SUPPORT_RESOURCES = ['financial-records', 'personal-data']

/** A grant is only usable while active, and never past its expiry. */
export function grantState(grant, now = Date.now()) {
  if (!grant) return 'revoked'
  if (grant.status === 'revoked') return 'revoked'
  if (grant.expiresAt && new Date(grant.expiresAt).getTime() < now) return 'expired'
  return grant.status || 'pending'
}

export function grantTone(state) {
  if (state === 'active') return 'warn'
  if (state === 'pending') return 'info'
  if (state === 'expired') return 'neutral'
  return 'neutral'
}

export const hoursFromNow = (hours) => {
  const d = new Date()
  d.setUTCHours(d.getUTCHours() + Number(hours || 0))
  return d.toISOString()
}

// ── Role migration inventory ─────────────────────────────────

/**
 * Mapping from the seeded job descriptions to the role template that best
 * expresses the same responsibilities. Used by the role-review screen to
 * recommend — never to silently apply — a template. A recommendation must be
 * confirmed by an authorized administrator, and anything ambiguous is left as
 * "pending role review" with no elevated access.
 */
export const TEMPLATE_BY_ROLE = {
  'tenant-admin': 'tenant-admin',
  ceo: 'ceo',
  cfo: 'cfo',
  coo: 'coo',
  'regional-manager': 'regional-manager',
  'branch-manager': 'branch-manager',
  analyst: 'analyst',
  'internal-auditor': 'internal-auditor',
  'finance-officer': 'finance-officer',
  'data-manager': 'data-manager',
  'it-admin': 'it-admin',
  'credit-reviewer': 'finance-reviewer',
}

export function reviewState(user) {
  if (!user) return 'unknown'
  if (user.roleReview === 'confirmed') return 'confirmed'
  if (user.roleReview === 'pending') return 'pending'
  if (!(user.roleIds || []).length) return 'pending'
  return 'unreviewed'
}

/**
 * Findings for one account: missing role, missing scope, permissions that
 * cannot be explained by a known template, and broad grants worth a second look.
 */
export function inventoryFindings(user, roles) {
  const out = []
  const roleIds = user.roleIds || []
  if (!roleIds.length) out.push('no-role')
  if (!user.scopeType) out.push('no-scope')
  if ((user.scopeType || 'tenant') === 'tenant' && roleIds.some((r) => ['branch-manager', 'regional-manager', 'analyst'].includes(r))) {
    out.push('wide-scope')
  }
  const unknown = roleIds.filter((id) => !(roles || []).some((r) => r.id === id))
  if (unknown.length) out.push('unknown-role')
  const inactiveRole = roleIds.filter((id) => (roles || []).some((r) => r.id === id && r.status === 'inactive'))
  if (inactiveRole.length) out.push('inactive-role')
  if (reviewState(user) === 'pending') out.push('review-pending')
  return out
}
