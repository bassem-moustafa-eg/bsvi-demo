/**
 * The screen and the database must agree on the approval workflow.
 *
 *   node scripts/check-transitions.mjs
 *
 * The defect this guards against is the one the audit found: the screen offered
 * eight decisions, the database function understood six, and every action the
 * screen wrote itself was refused by a trigger. A workflow that only exists in
 * the interface is not a workflow.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TRANSITIONS, OP_TRANSITIONS } from '../src/data/finance.js'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const failures = []
let checks = 0
const check = (name, cond, detail = '') => {
  checks += 1
  if (!cond) failures.push(`${name}${detail ? ` — ${detail}` : ''}`)
}

const migrations = readdirSync(resolve(root, 'supabase/migrations'))
  .filter((f) => f.endsWith('.sql'))
  .map((f) => readFileSync(resolve(root, 'supabase/migrations', f), 'utf8'))
  .join('\n')
check('the repository holds the database functions', migrations.includes('finance_transition_core'))

const provider = readFileSync(resolve(root, 'src/data/FinanceProvider.jsx'), 'utf8')
const mapMatch = provider.match(/const DB_ACTION = \{([^}]*)\}/)
check('the screen maps its own action names to the database ones', Boolean(mapMatch))
const DB_ACTION = {}
if (mapMatch) {
  for (const part of mapMatch[1].split(',')) {
    const m = part.match(/(\w+)\s*:\s*'(\w+)'/)
    if (m) DB_ACTION[m[1]] = m[2]
  }
}

// Every decision the screen offers must be an action the database knows.
for (const t of TRANSITIONS) {
  const dbAction = DB_ACTION[t.id] || t.id
  check(`the database knows the screen's "${t.id}" action`,
    new RegExp(`when\\s+'${dbAction}'\\s+then`).test(migrations), `looked for when '${dbAction}' then`)
}

// Every action the database knows should be reachable from the screen, or it is
// dead code that will drift.
// 'accept' is kept in the function as an alias of 'review': older builds sent
// it, and a decision already stored under that name must stay readable.
const DB_ALIASES = new Set(['accept'])
const dbActions = [...new Set([...migrations.matchAll(/when\s+'(\w+)'\s+then\s+'(\w+)'/g)].map((m) => m[1]))]
const screenActions = new Set(TRANSITIONS.map((t) => DB_ACTION[t.id] || t.id))
for (const a of dbActions) {
  if (DB_ALIASES.has(a)) continue
  check(`the screen can reach the database action "${a}"`, screenActions.has(a))
}

// Every refusal the function raises by name must have a message on screen, or a
// person meets a raw database error.
const refusals = [...new Set([...migrations.matchAll(/raise exception '([A-Z_]+)/g)].map((m) => m[1]))]
const refusalMap = provider.match(/const DECISION_REFUSAL = \{([\s\S]*?)\n\}/)
check('the screen maps the database refusals to messages', Boolean(refusalMap))
for (const r of refusals) {
  // Attestation failures and the audit-trail guards are not decisions the
  // screen offers: the first has its own two messages, the second can only fire
  // from a direct API call, never from a button.
  if (r.startsWith('ATTESTATION') || r.startsWith('AUDIT_')) continue
  check(`"${r}" has a message on screen`, Boolean(refusalMap && refusalMap[1].includes(r)))
}

// Operational records keep their own transitions and are not routed through the
// financial function: they are written directly, so they must not be guarded by
// the financial trigger either. Recorded here so the split is deliberate.
check('operational transitions are separate from financial ones',
  OP_TRANSITIONS.every((t) => !TRANSITIONS.some((f) => f.id === t.id && f.perm === t.perm)))

if (failures.length) {
  console.log(`FAIL  ${failures.length} of ${checks}`)
  for (const f of failures) console.log(' - ' + f)
  process.exit(1)
}
console.log(`PASS  ${checks} checks`)
