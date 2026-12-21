// Creates a new company (tenant) from a sector template: its own workspace,
// its own admin login, its own branches, metrics and settings. Called from the
// app by the platform owner only; the caller's identity is checked here, not in
// the browser, and every row it writes carries the new tenant_id so Postgres
// row-level security keeps the two companies apart.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const URL_ = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const svc = createClient(URL_, SERVICE)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'company'

const wrap = (id: string, inner: Record<string, unknown>) => ({ id, data: inner })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'METHOD' }, 405)

  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  if (!jwt) return reply({ error: 'NO_SESSION' }, 401)
  const { data: who, error: whoErr } = await svc.auth.getUser(jwt)
  if (whoErr || !who?.user) return reply({ error: 'NO_SESSION' }, 401)

  // Only the platform owner may create companies.
  const { data: caller } = await svc
    .from('members')
    .select('id, is_owner, status, tenant_id')
    .eq('id', who.user.id)
    .maybeSingle()
  if (!caller?.is_owner || caller.status !== 'active') return reply({ error: 'NOT_OWNER' }, 403)

  let body: any = {}
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'BAD_REQUEST' }, 400)
  }

  const name = String(body?.company?.nameEn || '').trim()
  const nameAr = String(body?.company?.nameAr || '').trim()
  const currency = String(body?.company?.currency || 'EGP').trim().toUpperCase().slice(0, 6)
  const sectorId = String(body?.company?.sectorId || '').trim()
  const adminEmail = String(body?.admin?.email || '').trim().toLowerCase()
  const adminPassword = String(body?.admin?.password || '')
  const adminName = String(body?.admin?.nameEn || '').trim() || 'Administrator'
  const adminNameAr = String(body?.admin?.nameAr || '').trim() || adminName
  const branches: any[] = Array.isArray(body?.branches) ? body.branches : []
  const seed = body?.seed !== false

  if (!name) return reply({ error: 'NAME_REQUIRED' }, 400)
  if (!adminEmail || adminPassword.length < 10) return reply({ error: 'ADMIN_LOGIN_REQUIRED' }, 400)
  if (!branches.length) return reply({ error: 'BRANCH_REQUIRED' }, 400)

  const { data: sector } = await svc.from('sectors').select('*').eq('id', sectorId).maybeSingle()
  if (!sector) return reply({ error: 'SECTOR_REQUIRED' }, 400)

  // Unique tenant slug.
  let tenantId = slugify(name)
  const { data: clash } = await svc.from('tenants').select('id').eq('id', tenantId).maybeSingle()
  if (clash) tenantId = `${tenantId}-${Math.random().toString(36).slice(2, 6)}`

  const { error: tenantErr } = await svc.from('tenants').insert({
    id: tenantId, name, name_ar: nameAr || name, currency, sector_id: sectorId,
  })
  if (tenantErr) return reply({ error: 'TENANT_FAILED', detail: tenantErr.message }, 500)

  // The company's first control user: a real auth login, admin role, this tenant only.
  const { data: made, error: userErr } = await svc.auth.admin.createUser({
    email: adminEmail,
    password: adminPassword,
    email_confirm: true,
    user_metadata: { full_name: adminName, tenant_id: tenantId },
  })
  if (userErr || !made?.user) {
    await svc.from('tenants').delete().eq('id', tenantId)
    return reply({ error: 'ADMIN_FAILED', detail: userErr?.message }, 500)
  }
  const uid = made.user.id

  const { error: memberErr } = await svc.from('members').insert({
    id: uid, email: adminEmail, full_name: adminName, role: 'member', tenant_id: tenantId,
    scope_type: 'tenant', scope_id: null, is_owner: false, can_write: true, status: 'active',
  })
  if (memberErr) return reply({ error: 'MEMBER_FAILED', detail: memberErr.message }, 500)

  const now = new Date().toISOString()
  const rows: any[] = []
  const push = (collection: string, docId: string, inner: Record<string, unknown>, branchId: string | null = null, regionId: string | null = null) =>
    rows.push({
      id: `${collection}:${tenantId}:${docId}`,
      collection, doc_id: docId, tenant_id: tenantId, branch_id: branchId, region_id: regionId,
      data: wrap(docId, { ...inner, _createdBy: uid }),
      updated_at: now, updated_by: uid,
    })

  const term = sector.terminology || {}

  // Settings and identity, so the app boots into a complete workspace.
  push('company_identity', 'main', {
    id: 'main', productName: 'PVM', companyNameEn: name, companyNameAr: nameAr || name,
    productFullEn: 'Profit Visibility & Decision Intelligence', productFullAr: 'رؤية الأرباح وذكاء القرار',
    taglineEn: 'Building Intelligent Systems for Better Business Decisions.',
    taglineAr: 'نبني أنظمة ذكية لقرارات أعمال أفضل.',
    signatureEn: 'PVM by BSVI Technology', signatureAr: 'PVM من BSVI Technology',
    brandPrimary: '#10243A', brandAccent: '#14B8A6', defaultLanguage: 'en',
    website: '', supportEmail: '', corporateEmail: '', reportFooterEn: '', reportFooterAr: '',
  })
  push('governance_settings', 'main', {
    id: 'main', industry: sectorId, subIndustry: sector.name_en, baseCurrency: currency,
    reportingCurrency: currency, businessModel: `${sector.name_en} — multi-branch`,
    fiscalYearStart: String(body?.company?.fiscalYearStart || '07-01'),
    modules: ['performance', 'financial', 'decisions', 'operations', 'reports'],
    hierarchy: [
      { type: 'tenant', labelAr: 'المؤسسة', labelEn: 'Tenant' },
      { type: 'country', labelAr: 'الدولة', labelEn: 'Country' },
      { type: 'region', labelAr: 'المحافظة', labelEn: 'Governorate' },
      { type: 'location', labelAr: term.branchAr || 'فرع', labelEn: term.branch || 'Branch' },
      { type: 'department', labelAr: 'الإدارة', labelEn: 'Department' },
    ],
  })
  push('finance_settings', 'main', {
    id: 'main', closedThrough: '', importMaxRows: 200, defaultTaxRate: 14,
    evidenceThreshold: 5000, referenceCurrency: currency,
    noteEn: 'Created with the company. No period is closed yet.',
    noteAr: 'أُنشئت مع الشركة. لا توجد فترة مغلقة بعد.',
  })
  push('tenant_access_policy', 'main', {
    id: 'main', seatLimit: 25, allowExternal: true, guestExport: false, guestAllowance: 5,
    guestMaxDays: 30, defaultExpiryDays: 14, defaultRoleId: 'analyst',
    inviteRoles: ['tenant-admin', 'ceo', 'cfo', 'coo', 'branch-manager', 'analyst', 'finance-officer'],
    requireApprovalForPrivileged: true, mfaReadiness: 'enabled', ssoReadiness: 'enabled',
    selfRegistration: false, domainAllowlist: [],
  })

  // The standard role set, so the company's admin has the same machinery.
  const ROLES: any = {
    'tenant-admin': ['Tenant Administrator', 'مسؤول المؤسسة', 'tenant', ['organization.view', 'organization.create', 'organization.edit', 'organization.assign', 'users.view', 'users.create', 'users.invite', 'users.edit', 'users.suspend', 'users.roles', 'users.scope', 'roles.view', 'roles.create', 'roles.edit', 'roles.assign', 'configuration.view', 'configuration.edit', 'governance.view', 'governance.review', 'governance.audit', 'performance.view', 'performance.detail', 'financial.view', 'reports.view']],
    'ceo': ['Chief Executive', 'الرئيس التنفيذي', 'tenant', ['performance.view', 'performance.detail', 'performance.orgwide', 'performance.export', 'financial.view', 'financial.export', 'decisions.view', 'decisions.create', 'decisions.edit', 'decisions.approve', 'decisions.assign', 'decisions.review', 'organization.view', 'users.view', 'roles.view', 'reports.view', 'reports.generate', 'reports.export', 'governance.view']],
    'cfo': ['Chief Financial Officer', 'المدير المالي', 'tenant', ['financial.view', 'financial.review', 'financial.approve', 'financial.export', 'performance.view', 'performance.detail', 'performance.orgwide', 'decisions.view', 'decisions.create', 'organization.view', 'reports.view', 'reports.generate', 'reports.export', 'governance.view']],
    'coo': ['Chief Operating Officer', 'مدير العمليات', 'tenant', ['performance.view', 'performance.detail', 'performance.orgwide', 'operations.view', 'operations.enter', 'operations.submit', 'operations.approve', 'decisions.view', 'decisions.create', 'organization.view', 'users.view', 'reports.view', 'reports.generate', 'governance.view']],
    'branch-manager': ['Branch Manager', 'مدير فرع', 'assigned', ['performance.view', 'performance.detail', 'operations.view', 'operations.enter', 'operations.submit', 'decisions.view', 'decisions.create', 'organization.view', 'reports.view']],
    'analyst': ['Performance Analyst', 'محلل أداء', 'assigned', ['performance.view', 'performance.detail', 'performance.export', 'financial.view', 'organization.view', 'reports.view', 'reports.generate', 'reports.export']],
    'finance-officer': ['Finance Officer', 'موظف مالي', 'assigned', ['financial.view', 'financial.enter', 'financial.submit', 'performance.view', 'reports.view']],
    'internal-auditor': ['Internal Auditor', 'مراجع داخلي', 'assigned', ['performance.view', 'performance.detail', 'performance.orgwide', 'financial.view', 'financial.export', 'decisions.view', 'decisions.review', 'organization.view', 'reports.view', 'reports.generate', 'reports.export', 'governance.view', 'governance.audit']],
    'investor-viewer': ['Investor (read only)', 'مستثمر (قراءة فقط)', 'tenant', ['performance.view', 'performance.detail', 'performance.orgwide', 'financial.view', 'operations.view', 'decisions.view', 'organization.view', 'reports.view', 'reports.generate']],
  }
  for (const [rid, spec] of Object.entries(ROLES)) {
    const [en, ar, scopeType, perms] = spec as [string, string, string, string[]]
    push('governance_roles', rid, {
      id: rid, type: 'system', status: 'active', inherits: '', nameEn: en, nameAr: ar,
      descEn: `${en} — scoped to this company.`, descAr: `${ar} — داخل هذه الشركة.`,
      scopeType, permissions: perms,
    })
  }

  // The admin's directory entry, which is what the app reads for role and scope.
  push('governance_users', `u-${tenantId}-admin`, {
    id: `u-${tenantId}-admin`, email: adminEmail, nameEn: adminName, nameAr: adminNameAr,
    jobTitleEn: 'Company administrator', jobTitleAr: 'مسؤول الشركة', status: 'active',
    roleIds: ['tenant-admin'], scopeType: 'tenant', scopeId: '', lang: 'en',
    managerId: '', unitId: '', invitedAt: '', tempUntil: '', tempReason: '', lastActive: now,
  })

  // Branches, one row each, with the sector's own word for a branch.
  const branchIds: { id: string; region: string }[] = []
  branches.forEach((b, i) => {
    const bid = `${tenantId}-${slugify(b.nameEn || `branch-${i + 1}`)}`
    const rid = slugify(b.govEn || 'main')
    branchIds.push({ id: bid, region: rid })
    push('branches', bid, {
      id: bid, code: String(b.code || `BR-${String(i + 1).padStart(2, '0')}`),
      nameEn: b.nameEn || `Branch ${i + 1}`, nameAr: b.nameAr || b.nameEn || `فرع ${i + 1}`,
      govEn: b.govEn || 'Main', govAr: b.govAr || b.govEn || 'رئيسي',
      areaEn: b.areaEn || '', areaAr: b.areaAr || '', staff: Number(b.staff || 8), since: 2026,
      managerEn: '', managerAr: '',
    }, bid, rid)
  })

  // The sector's metric registry becomes this company's dictionary.
  for (const met of sector.metrics || []) {
    push('metric_definitions', met.id, {
      id: met.id, nameEn: met.nameEn, nameAr: met.nameAr, unit: met.unit, formula: met.formula,
      direction: met.direction, target: met.target, dimension: met.dimension,
      category: sectorId, frequency: 'monthly', version: 'v1', quality: '',
      source: 'sector template', aggregation: 'sum', classification: 'internal',
      definitionEn: `${met.nameEn} as defined by the ${sector.name_en} sector template.`,
      definitionAr: `${met.nameAr} حسب قالب قطاع ${sector.name_ar}.`,
      numeratorEn: '', denominatorEn: '', numeratorAr: '', denominatorAr: '',
      thresholdGood: met.target ?? 0, thresholdWarn: 0, effectiveFrom: now.slice(0, 10),
      dimensions: ['period', 'governorate', 'location'],
    })
  }

  // A starter set of monthly figures so the new company's screens are not
  // empty, built from the sector's own profile: its revenue base, its cost
  // structure and the base value of every metric it defines. A percentage is
  // held near its sector level (a branch does not become 20% food cost by being
  // larger); a money or count figure moves with the branch's size and the
  // month, so the months read like a business rather than a flat line.
  if (seed) {
    const profile: any = (sector as any).seed || {}
    const months = ['2026-09', '2026-10', '2026-11']
    const baseRevenue = Number(profile.revenue || 900000)
    const directPct = Number(profile.directCostPct ?? 0.62)
    const opexPct = Number(profile.opexPct ?? 0.21)
    const seedMetrics: Record<string, number> = profile.metrics || {}
    branchIds.forEach((b, bi) => {
      const branchFactor = 0.85 + (bi % 5) * 0.07
      months.forEach((mo, mi) => {
        const monthFactor = 1 + mi * 0.02
        const revenue = Math.round(baseRevenue * branchFactor * monthFactor)
        const sizeRatio = revenue / baseRevenue
        const extra: Record<string, number> = {}
        for (const met of sector.metrics || []) {
          const base = seedMetrics[met.id]
          if (base == null || !Number.isFinite(Number(base))) continue
          const unit = String(met.unit || '')
          const value = Number(base)
          if (unit.includes('%')) {
            // Shares stay at the sector's own level, moving a little by branch and month.
            extra[met.id] = Math.round(value * (1 + ((bi % 3) - 1) * 0.02 + mi * 0.005) * 10) / 10
          } else if (unit === 'EGP') {
            extra[met.id] = Math.round(value * sizeRatio)
          } else {
            extra[met.id] = Math.round(value * branchFactor * monthFactor)
          }
        }
        push('branch_metrics', `${b.id}:${mo}`, {
          id: `${b.id}:${mo}`, branchId: b.id, month: mo,
          revenue,
          directCost: Math.round(revenue * directPct),
          opex: Math.round(revenue * opexPct),
          clients: Math.round(Number(seedMetrics.active_borrowers || seedMetrics.active_members || 400) * branchFactor * monthFactor),
          portfolio: extra.portfolio || 0,
          disbursed: extra.disbursement || 0,
          par30: extra.par30 || 0,
          collectionRate: extra.collection_rate || 0,
          sectorMetric: (sector.metrics?.[0]?.id) || '',
          ...extra,
        }, b.id, b.region)
      })
    })
  }

  const { error: rowsErr } = await svc.from('records').insert(rows)
  if (rowsErr) return reply({ error: 'SEED_FAILED', detail: rowsErr.message, tenant_id: tenantId }, 500)

  return reply({
    ok: true,
    tenant_id: tenantId,
    company: name,
    sector: sectorId,
    admin_email: adminEmail,
    branches: branchIds.length,
    metrics: (sector.metrics || []).length,
    rows: rows.length,
  })
})
