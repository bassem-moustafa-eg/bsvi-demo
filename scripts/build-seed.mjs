/**
 * Build the encrypted data bundles and the account directory.
 *
 * Run from the app directory:  node scripts/build-seed.mjs
 *
 * Reads the Whacka export (../data, ../people) and writes:
 *   public/secure/common.json        reference + directory data  (one bundle key)
 *   public/secure/scope-<id>.json    branch data for one scope   (one key per scope)
 *   public/secure/accounts.json      salts + wrapped keys, no passwords
 *   credentials.local.md             the generated passwords (never published)
 */

import { webcrypto as crypto, createHash } from 'node:crypto'
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const SRC = path.resolve(ROOT, '..', 'data')
const PEOPLE = path.resolve(ROOT, '..', 'people')
const OUT = path.resolve(ROOT, 'public', 'secure')

const COMMON_COLLECTIONS = [
  'branches',
  'metric_definitions',
  'governance_roles',
  'org_units',
  'company_identity',
  'governance_settings',
  'tenant_access_policy',
  'approval_policies',
  'finance_settings',
  'platform_staff',
  'support_grants',
  'governance_users',
  'membership_invitations',
  'access_reviews',
  'compliance_requirements',
]

const SCOPED_COLLECTIONS = [
  'branch_metrics',
  'financial_entries',
  'operational_entries',
  'budget_lines',
  'budget_revisions',
  'action_plans',
  'tasks',
  'decision_briefs',
  'audit_events',
  'copilot_conversations',
  'copilot_ledger',
  'ai_usage',
]

const b64 = (buf) => Buffer.from(new Uint8Array(buf)).toString('base64')

async function readCollection(name) {
  const file = path.join(SRC, `${name}.json`)
  if (!existsSync(file)) return []
  const raw = JSON.parse(await readFile(file, 'utf8'))
  return raw.map((record) => {
    const data = record && record.data ? record.data : {}
    const row = { ...data }
    row.id = record.id || data.id
    if (record.createdAt) row._createdAt = record.createdAt
    if (record.updatedAt) row._updatedAt = record.updatedAt
    return row
  })
}

async function seal(payload, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)))
  return { iv: b64(iv), ct: b64(ct) }
}

async function newKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
}

async function wrap(key, kek) {
  const raw = await crypto.subtle.exportKey('raw', key)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, raw)
  return { iv: b64(iv), ct: b64(ct) }
}

async function kekFor(password, saltB64) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: Buffer.from(saltB64, 'base64'), iterations: 210000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

const WORDS = [
  'nile', 'delta', 'dokan', 'qasr', 'sahara', 'lotus', 'papyrus', 'falcon',
  'cedar', 'amber', 'harbor', 'garden', 'summit', 'olive', 'marble', 'comet',
]

function passwordFor(seed) {
  const h = createHash('sha256').update(seed).digest()
  const a = WORDS[h[0] % WORDS.length]
  const b = WORDS[h[1] % WORDS.length]
  const digits = String(1000 + ((h[2] << 8 | h[3]) % 9000))
  return `${a}-${b}-${digits}`
}

async function main() {
  await mkdir(OUT, { recursive: true })

  const common = {}
  for (const name of COMMON_COLLECTIONS) common[name] = await readCollection(name)

  const branches = common.branches || []
  const byGov = new Map()
  for (const b of branches) {
    const gov = String(b.govEn || '').trim()
    if (!byGov.has(gov)) byGov.set(gov, [])
    byGov.get(gov).push(b.id)
  }

  // Scopes: whole tenant, each governorate, and the two named branch scopes.
  const scopes = new Map()
  scopes.set('tenant', { branchIds: branches.map((b) => b.id), labelEn: 'Whole organisation', labelAr: 'المؤسسة بالكامل' })
  for (const [gov, ids] of byGov) {
    const slug = gov.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const branch = branches.find((b) => b.govEn === gov)
    scopes.set(`region-${slug}`, {
      branchIds: ids,
      labelEn: `${gov} region`,
      labelAr: `إقليم ${branch ? branch.govAr : gov}`,
    })
  }
  for (const b of branches) {
    scopes.set(`loc-${b.id}`, { branchIds: [b.id], labelEn: `${b.nameEn} branch`, labelAr: `فرع ${b.nameAr}` })
  }

  const scopedSource = {}
  for (const name of SCOPED_COLLECTIONS) scopedSource[name] = await readCollection(name)

  // ── common bundle ──
  const commonKey = await newKey()
  const commonPayload = { collections: common }
  await writeFile(path.join(OUT, 'common.json'), JSON.stringify(await seal(commonPayload, commonKey)))

  // Only scopes an account is issued are worth publishing.
  const usedScopeIds = new Set(['tenant'])
  for (const u of common.governance_users || []) {
    if (u.status !== 'active') continue
    const type = u.scopeType || 'tenant'
    if (type === 'region') {
      const slug = String(u.scopeId || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      if (scopes.has(`region-${slug}`)) usedScopeIds.add(`region-${slug}`)
    } else if (type === 'location' && scopes.has(`loc-${u.scopeId}`)) {
      usedScopeIds.add(`loc-${u.scopeId}`)
    }
  }

  // ── one bundle per scope ──
  const scopeKeys = new Map()
  for (const [id, def] of scopes) {
    if (!usedScopeIds.has(id)) continue
    const allowed = new Set(def.branchIds)
    const collections = {}
    for (const [name, rows] of Object.entries(scopedSource)) {
      collections[name] = rows.filter((r) => !r.branchId || allowed.has(r.branchId))
    }
    const key = await newKey()
    scopeKeys.set(id, key)
    await writeFile(path.join(OUT, `scope-${id}.json`), JSON.stringify(await seal({ collections }, key)))
  }

  // ── accounts ──
  const roles = common.governance_roles || []
  const roleById = new Map(roles.map((r) => [r.id, r]))
  const users = common.governance_users || []

  const scopeIdFor = (user) => {
    const type = user.scopeType || 'tenant'
    if (type === 'region') {
      const slug = String(user.scopeId || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      return scopes.has(`region-${slug}`) ? `region-${slug}` : 'tenant'
    }
    if (type === 'location') {
      return scopes.has(`loc-${user.scopeId}`) ? `loc-${user.scopeId}` : 'tenant'
    }
    return 'tenant'
  }

  const permissionsOf = (user) => {
    const set = new Set()
    for (const roleId of user.roleIds || []) {
      const role = roleById.get(roleId)
      if (role && Array.isArray(role.permissions)) role.permissions.forEach((p) => set.add(p))
    }
    return [...set]
  }

  const accounts = []
  const credentials = []

  const push = async (base) => {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)))
    const password = passwordFor(`${base.email}|${base.nameEn}|pvm`)
    const kek = await kekFor(password, salt)
    const wrapped = {
      common: await wrap(commonKey, kek),
      [`scope-${base.scopeId}`]: await wrap(scopeKeys.get(base.scopeId), kek),
    }
    accounts.push({ ...base, salt, wrapped })
    credentials.push({ ...base, password })
  }

  for (const user of users) {
    if (user.status !== 'active') continue
    const scopeId = scopeIdFor(user)
    const def = scopes.get(scopeId)
    await push({
      email: user.email,
      nameEn: user.nameEn,
      nameAr: user.nameAr,
      jobTitleEn: user.jobTitleEn || '',
      jobTitleAr: user.jobTitleAr || '',
      roleIds: user.roleIds || [],
      permissions: permissionsOf(user),
      scopeId,
      scopeLabelEn: def.labelEn,
      scopeLabelAr: def.labelAr,
      branchIds: scopeId === 'tenant' ? null : def.branchIds,
      status: 'active',
      isOwner: false,
    })
  }

  // The product owner account: whole tenant, every permission the tenant admin has.
  const adminRole = roleById.get('tenant-admin')
  await push({
    email: 'bassem.moustafa@pvm.demo',
    nameEn: 'Bassem Moustafa',
    nameAr: 'باسم مصطفى',
    jobTitleEn: 'Product owner',
    jobTitleAr: 'مالك المنتج',
    roleIds: ['tenant-admin', 'ceo'],
    permissions: [...new Set([...(adminRole?.permissions || []), ...(roleById.get('ceo')?.permissions || [])])],
    scopeId: 'tenant',
    scopeLabelEn: 'Whole organisation',
    scopeLabelAr: 'المؤسسة بالكامل',
    branchIds: null,
    status: 'active',
    isOwner: true,
  })

  await writeFile(path.join(OUT, 'accounts.json'), JSON.stringify(accounts, null, 1))

  // Credential sheet for the person handing over the link — never published.
  const lines = [
    '# PVM — sign-in credentials',
    '',
    'These passwords exist only in this file. The published site stores no password:',
    'each account holds its data keys sealed with a key derived from the password.',
    '',
    '| Account | Name | Role | Scope | Password |',
    '| --- | --- | --- | --- | --- |',
  ]
  for (const c of credentials) {
    lines.push(`| ${c.email} | ${c.nameEn} | ${c.roleIds.join(', ')} | ${c.scopeLabelEn} | \`${c.password}\` |`)
  }
  await writeFile(path.resolve(ROOT, '..', 'credentials.local.md'), lines.join('\n'))

  const size = async (f) => (await readdir(OUT)).length
  console.log(`bundles: 1 common + ${scopes.size} scopes; accounts: ${accounts.length}; files in public/secure: ${await size()}`)
  console.log('credentials written to credentials.local.md')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
