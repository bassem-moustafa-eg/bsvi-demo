/**
 * PVM governance core — pure logic, no UI, no direct data access.
 * Permission model, organizational hierarchy engine, scope resolution,
 * role templates and segregation-of-duties definitions.
 */

// ── Permission architecture ─────────────────────────────────

export const MODULES = [
  { id: 'performance', actions: ['view', 'detail', 'orgwide', 'export', 'configure'] },
  { id: 'financial', actions: ['view', 'enter', 'submit', 'review', 'return', 'approve', 'reject', 'export'] },
  { id: 'decisions', actions: ['view', 'create', 'edit', 'approve', 'assign', 'review'] },
  { id: 'operations', actions: ['view', 'enter', 'submit', 'return', 'approve', 'export'] },
  { id: 'reports', actions: ['view', 'generate', 'export', 'configure'] },
  { id: 'organization', actions: ['view', 'create', 'edit', 'assign', 'deactivate', 'import', 'export'] },
  { id: 'users', actions: ['view', 'create', 'invite', 'edit', 'suspend', 'roles', 'scope'] },
  { id: 'roles', actions: ['view', 'create', 'edit', 'assign', 'deactivate'] },
  { id: 'governance', actions: ['view', 'review', 'audit', 'configure'] },
  { id: 'responsibilities', actions: ['view', 'create', 'edit', 'assign', 'delegate', 'archive'] },
  { id: 'geography', actions: ['view', 'create', 'edit', 'deactivate'] },
  { id: 'platform', actions: ['view', 'tenants', 'admins', 'config', 'security', 'audit'] },
  { id: 'configuration', actions: ['view', 'edit'] },
]

export const ALL_PERMISSIONS = MODULES.flatMap((m) => m.actions.map((a) => `${m.id}.${a}`))

export const moduleById = (id) => MODULES.find((m) => m.id === id) || null

/** Permissions that deserve an explicit warning when granted. */
export const SENSITIVE_PERMISSIONS = {
  'financial.approve': 'sens.financial',
  'financial.reject': 'sens.financial',
  'users.create': 'sens.users',
  'users.roles': 'sens.roles',
  'users.suspend': 'sens.suspend',
  'roles.assign': 'sens.roles',
  'organization.export': 'sens.export',
  'organization.deactivate': 'sens.deactivate',
  'reports.export': 'sens.export',
  'governance.audit': 'sens.audit',
  'governance.configure': 'sens.config',
  'configuration.edit': 'sens.config',
  'performance.orgwide': 'sens.orgwide',
  'responsibilities.assign': 'sens.roles',
  'platform.admins': 'sens.roles',
  'platform.security': 'sens.config',
  'geography.deactivate': 'sens.deactivate',
}

/** Permission keys that make a role "broad" (used for governance warnings). */
export const BROAD_PERMISSIONS = [
  'organization.export',
  'organization.deactivate',
  'users.create',
  'users.roles',
  'roles.assign',
  'financial.approve',
  'governance.configure',
  'configuration.edit',
  'responsibilities.archive',
  'geography.deactivate',
  'platform.admins',
]

export const permKey = (moduleId, action) => `${moduleId}.${action}`

// ── Role templates (system presets, seeded once and editable afterwards) ──

export const ROLE_TEMPLATES = [
  {
    id: 'tenant-owner',
    nameEn: 'Tenant Owner',
    nameAr: 'مالك المؤسسة',
    descEn: 'Owns the organization, its configuration, administrators, membership oversight and access policy. Ownership does not by itself authorize financial approval.',
    descAr: 'يملك المؤسسة وضبطها ومسؤوليها والإشراف على العضوية وسياسة الوصول. الملكية لا تمنح بذاتها صلاحية اعتماد مالي.',
    scopeType: 'tenant',
    permissions: [
      'organization.view', 'organization.create', 'organization.edit', 'organization.assign', 'organization.deactivate', 'users.view', 'users.invite', 'users.edit', 'users.roles', 'users.scope', 'roles.view', 'roles.assign', 'configuration.view', 'configuration.edit', 'governance.view', 'governance.review', 'performance.view', 'performance.detail', 'performance.orgwide', 'financial.view', 'reports.view', 'reports.generate',
    ],
  },
  {
    id: 'tenant-security-admin',
    nameEn: 'Tenant Security Administrator',
    nameAr: 'مسؤول أمن المؤسسة',
    descEn: 'User administration, invitations, role and scope assignment, access reviews and membership suspension. Administering users grants no financial data access.',
    descAr: 'إدارة المستخدمين والدعوات وتعيين الأدوار والنطاقات ومراجعات الوصول وإيقاف العضوية، دون وصول مالي لمجرد إدارة المستخدمين.',
    scopeType: 'tenant',
    permissions: [
      'users.view', 'users.create', 'users.invite', 'users.edit', 'users.suspend', 'users.roles', 'users.scope', 'roles.view', 'roles.create', 'roles.edit', 'roles.assign', 'roles.deactivate', 'organization.view', 'governance.view', 'governance.review', 'governance.audit', 'configuration.view', 'reports.view',
    ],
  },
  {
    id: 'area-manager',
    nameEn: 'Area Manager',
    nameAr: 'مدير منطقة فرعية',
    descEn: 'Assigned area only: location performance, operational submissions and action tracking.',
    descAr: 'المنطقة الفرعية المسندة فقط: أداء المواقع والتقديم التشغيلي ومتابعة الإجراءات.',
    scopeType: 'assigned',
    permissions: ['performance.view', 'performance.detail', 'operations.view', 'operations.enter', 'operations.submit', 'decisions.view', 'decisions.create', 'organization.view', 'reports.view'],
  },
  {
    id: 'finance-data-entry',
    nameEn: 'Financial Data Entry Officer',
    nameAr: 'موظف إدخال مالي',
    descEn: 'Creates and submits drafts in the assigned scope, uploads supporting documents and responds to returned records. Cannot approve, and cannot modify approved records.',
    descAr: 'ينشئ ويقدّم المسودات في النطاق المسند ويرفع المستندات المؤيدة ويعالج السجلات المعادة. لا يعتمد ولا يعدّل السجلات المعتمدة.',
    scopeType: 'assigned',
    permissions: ['financial.view', 'financial.enter', 'financial.submit', 'reports.view', 'performance.view'],
  },
  {
    id: 'finance-reviewer',
    nameEn: 'Financial Reviewer',
    nameAr: 'مراجع مالي',
    descEn: 'Validates submitted entries — amounts, references, categories, supporting documents and budget lines — and returns or recommends them. No approval authority.',
    descAr: 'يتحقق من القيود المقدَّمة — المبالغ والمراجع والفئات والمستندات وبنود الموازنة — ويعيدها أو يوصي بها، دون صلاحية اعتماد.',
    scopeType: 'assigned',
    permissions: ['financial.view', 'financial.review', 'financial.return', 'reports.view', 'performance.view'],
  },
  {
    id: 'finance-controller',
    nameEn: 'Financial Approver / Controller',
    nameAr: 'معتمد مالي / مراقب',
    descEn: 'Approves or rejects reviewed records within delegated limits and records the approval history. Cannot approve records they submitted themselves.',
    descAr: 'يعتمد أو يرفض السجلات المراجَعة داخل حدود التفويض ويسجّل تاريخ الاعتماد، ولا يعتمد سجلات قدّمها بنفسه.',
    scopeType: 'assigned',
    permissions: ['financial.view', 'financial.review', 'financial.approve', 'financial.reject', 'financial.export', 'reports.view', 'reports.generate', 'performance.view'],
  },
  {
    id: 'operations-data-entry',
    nameEn: 'Operations Data Entry Officer',
    nameAr: 'موظف إدخال تشغيلي',
    descEn: 'Assigned operational forms only: drafts, submissions and corrections to returned records. No administrative access.',
    descAr: 'نماذج تشغيلية مسندة فقط: مسودات وتقديمات وتصحيحات للسجلات المعادة، دون وصول إداري.',
    scopeType: 'assigned',
    permissions: ['operations.view', 'operations.enter', 'operations.submit', 'performance.view'],
  },
  {
    id: 'bi-analyst',
    nameEn: 'Business Intelligence Analyst',
    nameAr: 'محلل ذكاء أعمال',
    descEn: 'Analyses approved datasets in the assigned scope and prepares reports. Export is a separate grant, never implied.',
    descAr: 'يحلل مجموعات البيانات المعتمدة في النطاق المسند ويعد التقارير. التصدير صلاحية منفصلة ولا يُفترض تلقائيًا.',
    scopeType: 'assigned',
    permissions: ['performance.view', 'performance.detail', 'financial.view', 'organization.view', 'reports.view', 'reports.generate'],
  },
  {
    id: 'external-guest',
    nameEn: 'External Guest / Consultant',
    nameAr: 'ضيف خارجي / مستشار',
    descEn: 'Explicitly shared resources only — read-only, time-limited, no export, no unrestricted search and no files beyond what was shared.',
    descAr: 'الموارد المشتركة صراحةً فقط — للقراءة وبمدة محدودة ودون تصدير أو بحث غير مقيّد أو ملفات تتجاوز ما شُورك.',
    scopeType: 'assigned',
    permissions: ['performance.view'],
  },
  {
    id: 'tenant-admin',
    nameEn: 'Tenant Administrator',
    nameAr: 'مسؤول المؤسسة',
    descEn: 'Configures the tenant, its hierarchy, users and roles. No financial approval by default.',
    descAr: 'يضبط المؤسسة وهيكلها والمستخدمين والأدوار. لا يملك اعتمادًا ماليًا افتراضيًا.',
    scopeType: 'tenant',
    permissions: [
      'organization.view', 'organization.create', 'organization.edit', 'organization.assign', 'organization.deactivate', 'organization.import',
      'users.view', 'users.create', 'users.invite', 'users.edit', 'users.suspend', 'users.roles', 'users.scope',
      'roles.view', 'roles.create', 'roles.edit', 'roles.assign', 'roles.deactivate',
      'configuration.view', 'configuration.edit',
      'governance.view', 'governance.review', 'governance.audit',
      'performance.view', 'performance.detail',
      'financial.view',
      'reports.view',
    ],
  },
  {
    id: 'ceo',
    nameEn: 'Chief Executive',
    nameAr: 'الرئيس التنفيذي',
    descEn: 'Organization-wide strategic visibility, decision intelligence and action tracking.',
    descAr: 'رؤية استراتيجية على مستوى المؤسسة وذكاء القرار ومتابعة الإجراءات.',
    scopeType: 'tenant',
    permissions: [
      'performance.view', 'performance.detail', 'performance.orgwide', 'performance.export',
      'financial.view', 'financial.export',
      'decisions.view', 'decisions.create', 'decisions.edit', 'decisions.approve', 'decisions.assign', 'decisions.review',
      'organization.view', 'users.view', 'roles.view',
      'reports.view', 'reports.generate', 'reports.export',
      'governance.view',
    ],
  },
  {
    id: 'cfo',
    nameEn: 'Chief Financial Officer',
    nameAr: 'المدير المالي',
    descEn: 'Financial visibility, cost intelligence, profitability and financial approval within delegated limits. Data entry and submission are deliberately excluded, so approval never lands on a record the CFO created.',
    descAr: 'رؤية مالية وذكاء التكاليف والربحية والاعتماد المالي ضمن حدود التفويض. إدخال البيانات وتقديمها مستبعدان عمدًا، فلا يقع الاعتماد على سجل أنشأه المدير المالي.',
    scopeType: 'tenant',
    permissions: [
      'financial.view', 'financial.review', 'financial.approve', 'financial.export',
      'performance.view', 'performance.detail', 'performance.orgwide', 'performance.export',
      'decisions.view', 'decisions.create', 'decisions.edit', 'decisions.assign', 'decisions.review',
      'organization.view', 'users.view',
      'reports.view', 'reports.generate', 'reports.export', 'reports.configure',
      'governance.view',
    ],
  },
  {
    id: 'coo',
    nameEn: 'Chief Operating Officer',
    nameAr: 'مدير العمليات',
    descEn: 'Operational performance, location intelligence, action plans and operational approvals.',
    descAr: 'الأداء التشغيلي وذكاء المواقع وخطط العمل والاعتمادات التشغيلية.',
    scopeType: 'tenant',
    permissions: [
      'performance.view', 'performance.detail', 'performance.orgwide', 'performance.export',
      'operations.view', 'operations.enter', 'operations.submit', 'operations.approve',
      'decisions.view', 'decisions.create', 'decisions.edit', 'decisions.assign',
      'organization.view', 'users.view',
      'reports.view', 'reports.generate',
      'governance.view',
    ],
  },
  {
    id: 'regional-manager',
    nameEn: 'Regional Manager',
    nameAr: 'مدير منطقة',
    descEn: 'Assigned region only: comparative performance, operational reviews and action plans.',
    descAr: 'المنطقة المسندة فقط: أداء مقارن ومراجعات تشغيلية وخطط عمل.',
    scopeType: 'assigned',
    permissions: [
      'performance.view', 'performance.detail', 'performance.export',
      'operations.view', 'operations.submit',
      'decisions.view', 'decisions.create', 'decisions.assign',
      'organization.view',
      'reports.view', 'reports.generate',
    ],
  },
  {
    id: 'branch-manager',
    nameEn: 'Branch Manager',
    nameAr: 'مدير فرع',
    descEn: 'One location: its performance, operational entry and submitted actions.',
    descAr: 'فرع واحد: أداؤه وإدخاله التشغيلي والإجراءات المقدَّمة.',
    scopeType: 'assigned',
    permissions: [
      'performance.view', 'performance.detail',
      'operations.view', 'operations.enter', 'operations.submit',
      'decisions.view', 'decisions.create',
      'organization.view', 'reports.view',
    ],
  },
  {
    id: 'analyst',
    nameEn: 'Performance Analyst',
    nameAr: 'محلل أداء',
    descEn: 'Analytical access to authorized data, report generation and controlled export.',
    descAr: 'وصول تحليلي إلى البيانات المصرّح بها وإنشاء التقارير وتصدير محدود.',
    scopeType: 'assigned',
    permissions: [
      'performance.view', 'performance.detail', 'performance.export',
      'financial.view',
      'organization.view',
      'reports.view', 'reports.generate', 'reports.export',
    ],
  },
  {
    id: 'internal-auditor',
    nameEn: 'Internal Auditor',
    nameAr: 'مراجع داخلي',
    descEn: 'Review access to authorized scope, audit evidence and historical records. Cannot modify audited records.',
    descAr: 'وصول للمراجعة داخل النطاق المصرّح به وأدلة المراجعة والسجلات التاريخية، دون تعديل السجلات المراجَعة.',
    scopeType: 'assigned',
    permissions: [
      'performance.view', 'performance.detail', 'performance.orgwide',
      'financial.view', 'financial.export',
      'decisions.view', 'decisions.review',
      'organization.view',
      'reports.view', 'reports.generate', 'reports.export',
      'governance.view', 'governance.audit',
    ],
  },
  {
    id: 'finance-officer',
    nameEn: 'Finance Officer',
    nameAr: 'موظف مالي',
    descEn: 'Financial data entry and submission within the assigned scope. No approval rights.',
    descAr: 'إدخال وتقديم البيانات المالية داخل النطاق المسند، دون صلاحية اعتماد.',
    scopeType: 'assigned',
    permissions: ['financial.view', 'financial.enter', 'financial.submit', 'performance.view', 'reports.view'],
  },
  {
    id: 'data-manager',
    nameEn: 'Data Manager',
    nameAr: 'مسؤول البيانات',
    descEn: 'Data validation, import workflows and organizational structure maintenance.',
    descAr: 'التحقق من البيانات ومسارات الاستيراد وصيانة الهيكل التنظيمي.',
    scopeType: 'tenant',
    permissions: [
      'organization.view', 'organization.edit', 'organization.import', 'organization.export',
      'users.view', 'configuration.view', 'governance.view', 'reports.view',
    ],
  },
  {
    id: 'it-admin',
    nameEn: 'IT Administrator',
    nameAr: 'مسؤول تقنية المعلومات',
    descEn: 'Technical user administration and platform configuration. No business data access.',
    descAr: 'إدارة المستخدمين تقنيًا وضبط المنصة، دون وصول لبيانات الأعمال.',
    scopeType: 'tenant',
    permissions: [
      'users.view', 'users.create', 'users.invite', 'users.edit', 'users.suspend', 'users.scope',
      'roles.view',
      'configuration.view', 'configuration.edit',
      'governance.view', 'governance.audit',
    ],
  },
]

/**
 * Platform (BSVI Technology) super-admin role — tenant-wide AND platform-wide.
 *
 * The role defines WHAT it can do. WHO holds it is decided at runtime by the
 * platform's own verified app-ownership check, never by a row in the database:
 * a stored flag would be forgeable, an ownership check is not.
 */
export const SUPER_ADMIN_ROLE_ID = 'platform-super-admin'

export const SUPER_ADMIN_USERNAME = 'admin'

export const SUPER_ADMIN_TEMPLATE = {
  id: SUPER_ADMIN_ROLE_ID,
  nameEn: 'Platform Super Administrator',
  nameAr: 'مسؤول المنصة الأعلى',
  descEn:
    'Global authority across every tenant, legal entity, country, governorate, branch, department and module: accounts, roles, permissions, scopes, organization structure, geography, workflow and approval configuration, master data, audit and security review. Held only by the verified platform owner — it is never granted from a role assignment screen.',
  descAr:
    'صلاحية عالمية على كل المؤسسات والكيانات القانونية والدول والمحافظات والفروع والإدارات والوحدات: الحسابات والأدوار والصلاحيات والنطاقات والهيكل التنظيمي والجغرافيا وضبط المسارات والاعتماد والبيانات الرئيسية والتدقيق والمراجعة الأمنية. تُمنح لمالك المنصة المُتحقق منه فقط، ولا تُسند من شاشة تعيين الأدوار.',
  scopeType: 'global',
  system: true,
  protected: true,
  permissions: ALL_PERMISSIONS.filter((p) => !p.startsWith('platform.')),
}

export const roleTemplate = (id) =>
  id === SUPER_ADMIN_ROLE_ID
    ? SUPER_ADMIN_TEMPLATE
    : ROLE_TEMPLATES.find((r) => r.id === id) || null

export function effectivePermissions(roleIds, roles) {
  const set = new Set()
  const list = Array.isArray(roleIds) ? roleIds : []
  list.forEach((roleId) => {
    const role = (roles || []).find((r) => r.id === roleId)
    if (!role || role.status === 'inactive') return
    ;(role.permissions || []).forEach((p) => set.add(p))
  })
  // The owner holds every permission in the tenant by definition, including any
  // that only a newer role carries. Without this an owner could not invite a
  // role whose permissions were added after the owner role was written.
  if (list.includes('owner') || list.includes('tenant-admin')) {
    ;(roles || []).forEach((role) => {
      if (role.status === 'inactive') return
      ;(role.permissions || []).forEach((p) => set.add(p))
    })
  }
  return set
}

export function permissionSource(perm, roleIds, roles) {
  const list = Array.isArray(roleIds) ? roleIds : []
  const found = (roles || []).filter(
    (r) => list.includes(r.id) && r.status !== 'inactive' && (r.permissions || []).includes(perm),
  )
  return found
}

export function broadPermissionsOf(permissions) {
  return (permissions || []).filter((p) => BROAD_PERMISSIONS.includes(p))
}

// ── Segregation of duties ──────────────────────────────────

export const SOD_RULES = [
  {
    id: 'sod-financial',
    a: 'financial.enter',
    b: 'financial.approve',
    severity: 'high',
    nameEn: 'Entering and approving the same financial record',
    nameAr: 'إدخال واعتماد نفس السجل المالي',
  },
  {
    id: 'sod-decisions',
    a: 'decisions.create',
    b: 'decisions.approve',
    severity: 'medium',
    nameEn: 'Creating and independently approving the same decision',
    nameAr: 'إنشاء واعتماد نفس القرار بشكل مستقل',
  },
  {
    id: 'sod-access',
    a: 'users.roles',
    b: 'governance.review',
    severity: 'high',
    nameEn: 'Assigning privileges and approving privileged access',
    nameAr: 'منح الصلاحيات واعتماد الوصول المميّز',
  },
  {
    id: 'sod-audit',
    a: 'governance.audit',
    b: 'financial.approve',
    severity: 'medium',
    nameEn: 'Auditing records and holding financial approval authority',
    nameAr: 'مراجعة السجلات وامتلاك صلاحية الاعتماد المالي',
  },
  {
    id: 'sod-operations',
    a: 'operations.enter',
    b: 'operations.approve',
    severity: 'low',
    nameEn: 'Entering and approving the same operational record',
    nameAr: 'إدخال واعتماد نفس السجل التشغيلي',
  },
]

export function detectSodConflicts(user, roles) {
  const perms = effectivePermissions(user.roleIds, roles)
  return SOD_RULES.filter((rule) => perms.has(rule.a) && perms.has(rule.b)).map((rule) => ({
    ...rule,
    userId: user.id,
    viaRoles: (user.roleIds || []).filter((id) => {
      const role = (roles || []).find((r) => r.id === id)
      return role && (role.permissions || []).some((p) => p === rule.a || p === rule.b)
    }),
  }))
}

// ── Organization hierarchy engine ──────────────────────────

export const DEFAULT_HIERARCHY = [
  { type: 'tenant', labelEn: 'Tenant', labelAr: 'المؤسسة' },
  { type: 'legal-entity', labelEn: 'Legal entity', labelAr: 'الكيان القانوني' },
  { type: 'country', labelEn: 'Country', labelAr: 'الدولة' },
  { type: 'region', labelEn: 'Governorate', labelAr: 'المحافظة' },
  { type: 'area', labelEn: 'Area', labelAr: 'المنطقة' },
  { type: 'location', labelEn: 'Branch', labelAr: 'الفرع' },
  { type: 'department', labelEn: 'Department', labelAr: 'الإدارة' },
  { type: 'team', labelEn: 'Team', labelAr: 'فريق' },
  { type: 'cost-center', labelEn: 'Cost centre', labelAr: 'مركز تكلفة' },
]

export const INDUSTRIES = [
  { id: 'microfinance', labelEn: 'Microfinance', labelAr: 'التمويل الأصغر' },
  { id: 'financial-services', labelEn: 'Financial services', labelAr: 'الخدمات المالية' },
  { id: 'banking', labelEn: 'Banking', labelAr: 'الخدمات المصرفية' },
  { id: 'retail', labelEn: 'Retail', labelAr: 'التجزئة' },
  { id: 'supermarkets', labelEn: 'Supermarkets', labelAr: 'الأسواق المركزية' },
  { id: 'fashion-retail', labelEn: 'Fashion retail', labelAr: 'تجارة الأزياء' },
  { id: 'restaurants', labelEn: 'Restaurants', labelAr: 'المطاعم' },
  { id: 'cafes', labelEn: 'Cafés & food service', labelAr: 'المقاهي وخدمات الطعام' },
  { id: 'hotels', labelEn: 'Hotels', labelAr: 'الفنادق' },
  { id: 'resorts', labelEn: 'Resorts', labelAr: 'المنتجعات' },
  { id: 'tourism', labelEn: 'Tourism & travel', labelAr: 'السياحة والسفر' },
  { id: 'healthcare', labelEn: 'Healthcare', labelAr: 'الرعاية الصحية' },
  { id: 'manufacturing', labelEn: 'Manufacturing', labelAr: 'التصنيع' },
  { id: 'logistics', labelEn: 'Logistics', labelAr: 'الخدمات اللوجستية' },
  { id: 'education', labelEn: 'Education', labelAr: 'التعليم' },
  { id: 'professional-services', labelEn: 'Professional services', labelAr: 'الخدمات المهنية' },
]

export const SCOPE_TYPES = [
  { id: 'global', labelKey: 'scope.global' },
  { id: 'tenant', labelKey: 'scope.tenant' },
  { id: 'country', labelKey: 'scope.country' },
  { id: 'city', labelKey: 'scope.city' },
  { id: 'cost-center', labelKey: 'scope.costCenter' },
  { id: 'region', labelKey: 'scope.region' },
  { id: 'area', labelKey: 'scope.area' },
  { id: 'location', labelKey: 'scope.location' },
  { id: 'department', labelKey: 'scope.department' },
]

export const regionId = (govEn) => `region::${govEn}`
export const areaId = (govEn, areaEn) => `area::${govEn}::${areaEn}`
export const branchNodeId = (id) => `branch::${id}`

/**
 * Build the organizational tree from configured structural units plus the
 * operational locations that already exist in the dataset. Locations are
 * derived (never duplicated) so organisation structure and reported data
 * cannot drift apart.
 */
export function buildOrgTree(units, branches, settings) {
  const hierarchy = (settings && settings.hierarchy) || DEFAULT_HIERARCHY
  const labelOf = (type) => hierarchy.find((h) => h.type === type) || { type, labelEn: type, labelAr: type }

  const nodes = new Map()
  const add = (node) => {
    nodes.set(node.id, { children: [], ...node })
    return nodes.get(node.id)
  }

  ;(units || []).forEach((u) => {
    if (!u || !u.id) return
    add({
      id: u.id,
      source: 'unit',
      type: u.type || 'department',
      nameEn: u.nameEn || u.nameAr || u.code || u.id,
      nameAr: u.nameAr || u.nameEn || u.code || u.id,
      code: u.code || '',
      parentId: u.parentId || null,
      status: u.status || 'active',
      country: u.country || '',
      currency: u.currency || '',
      timezone: u.timezone || '',
      effectiveFrom: u.effectiveFrom || '',
      effectiveTo: u.effectiveTo || '',
      managerEn: u.managerEn || '',
      managerAr: u.managerAr || '',
      notesEn: u.notesEn || '',
      notesAr: u.notesAr || '',
    })
  })

  // structural root when nothing is configured yet
  if (nodes.size === 0) {
    add({ id: 'org::root', source: 'unit', type: 'tenant', nameEn: 'Organization', nameAr: 'المؤسسة', code: 'ORG', parentId: null, status: 'active' })
  }

  const rootUnit =
    [...nodes.values()].find((n) => n.type === 'tenant') ||
    [...nodes.values()].find((n) => !n.parentId) ||
    [...nodes.values()][0]
  const countryUnit = [...nodes.values()].find((n) => n.type === 'country') || null
  const regionParent = countryUnit || rootUnit

  ;(branches || []).forEach((b) => {
    const govEn = b.govEn || 'Unassigned'
    const govAr = b.govAr || govEn
    const areaEn = b.areaEn || 'Unassigned'
    const areaAr = b.areaAr || areaEn

    if (!nodes.has(regionId(govEn))) {
      add({
        id: regionId(govEn), source: 'derived', type: 'region',
        nameEn: govEn, nameAr: govAr, code: govEn.slice(0, 3).toUpperCase(),
        parentId: regionParent ? regionParent.id : null, status: 'active',
      })
    }
    const aId = areaId(govEn, areaEn)
    if (!nodes.has(aId)) {
      add({
        id: aId, source: 'derived', type: 'area',
        nameEn: areaEn, nameAr: areaAr, code: b.code || '',
        parentId: regionId(govEn), status: 'active',
      })
    }
    add({
      id: branchNodeId(b.id), source: 'branch', type: 'location',
      nameEn: b.nameEn, nameAr: b.nameAr, code: b.code || '',
      parentId: aId, status: 'active',
      managerEn: b.managerEn || '', managerAr: b.managerAr || '',
      refId: b.id, region: govEn, area: areaEn,
    })
  })

  const roots = []
  nodes.forEach((node) => {
    if (node.parentId && nodes.has(node.parentId)) nodes.get(node.parentId).children.push(node)
    else roots.push(node)
  })
  const sortRec = (list) => {
    list.sort((x, y) => {
      const ax = x.source === 'branch' ? 1 : 0
      const ay = y.source === 'branch' ? 1 : 0
      if (ax !== ay) return ax - ay
      return String(x.nameEn).localeCompare(String(y.nameEn))
    })
    list.forEach((n) => sortRec(n.children))
  }
  sortRec(roots)

  const flat = []
  const walk = (list, depth, path) => {
    list.forEach((node) => {
      const trail = [...path, node]
      flat.push({ ...node, depth, path: trail })
      walk(node.children, depth + 1, trail)
    })
  }
  walk(roots, 0, [])

  return { roots, nodes, flat, labelOf, hierarchy }
}

/**
 * A person's scope, expressed as the set of branches they may read.
 * `global` and `tenant` both reach every branch of THIS tenant — a global
 * identity still never crosses into another tenant, because tenancy is
 * resolved from the server session, not from this number.
 */
export function scopeReach(user) {
  if (!user) return 'none'
  if (user.scopeType === 'global' || user.scopeType === 'tenant' || !user.scopeType) return 'tenant'
  return user.scopeType
}

/** All node ids below (and including) the given node. */
export function subtreeIds(tree, nodeId) {
  const out = []
  const node = tree.nodes.get(nodeId)
  if (!node) return out
  const walk = (n) => {
    out.push(n.id)
    n.children.forEach(walk)
  }
  walk(node)
  return out
}

/**
 * Which branches a user may see. Structural scopes roll DOWN; nothing rolls up.
 * `department` scope grants no location data by itself (it is a functional unit).
 */
export function scopedBranchIds(user, branches) {
  if (!user) return []
  if (!user.scopeType || user.scopeType === 'tenant') return branches.map((b) => b.id)
  if (user.scopeType === 'global') return branches.map((b) => b.id)
  if (user.scopeType === 'region') return branches.filter((b) => b.govEn === user.scopeId).map((b) => b.id)
  if (user.scopeType === 'area') {
    const [gov, area] = String(user.scopeId || '').split('::')
    return branches.filter((b) => b.govEn === gov && b.areaEn === area).map((b) => b.id)
  }
  if (user.scopeType === 'location') return branches.filter((b) => b.id === user.scopeId).map((b) => b.id)
  return []
}

export function scopeLabel(user, branches, units, t) {
  if (!user || !user.scopeType || user.scopeType === 'tenant') return t('scope.tenant')
  if (user.scopeType === 'global') return t('scope.global')
  if (user.scopeType === 'region') return user.scopeId || '—'
  if (user.scopeType === 'area') return String(user.scopeId || '').split('::').join(' · ')
  if (user.scopeType === 'location') {
    const b = (branches || []).find((x) => x.id === user.scopeId)
    return b ? b.nameEn : user.scopeId
  }
  if (user.scopeType === 'department') {
    const u = (units || []).find((x) => x.id === user.scopeId)
    return u ? u.nameEn : user.scopeId
  }
  return user.scopeId || '—'
}

export function orgStatusTone(status) {
  if (status === 'active') return 'pos'
  if (status === 'invited') return 'info'
  if (status === 'suspended') return 'warn'
  if (status === 'deactivated' || status === 'inactive') return 'neutral'
  return 'neutral'
}
