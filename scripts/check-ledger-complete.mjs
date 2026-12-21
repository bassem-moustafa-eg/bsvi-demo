/**
 * The ledger must be complete behind the screens.
 *
 * The defect: the finance provider loaded only the newest 400 entries, and the
 * counts, totals and reports were computed from that slice. A tenant whose
 * ledger had grown past 400 saw numbers that silently left records out.
 *
 *   node scripts/check-ledger-complete.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const provider = readFileSync(resolve(root, 'src/data/FinanceProvider.jsx'), 'utf8')
const ledger = readFileSync(resolve(root, 'src/pages/Ledger.jsx'), 'utf8')

const checks = []
const check = (name, ok, detail = '') => checks.push({ name, ok, detail })

const line = (name) => (provider.match(new RegExp('const ' + name + ' = useLiveShared\\([^)]*\\)')) || [''])[0]
for (const [name, label] of [
  ['entriesQ', 'financial entries'],
  ['opsQ', 'operational entries'],
]) {
  const l = line(name)
  check(`the ${label} load without a row cap`, /limit:\s*0/.test(l), l)
}

const governance = readFileSync(resolve(root, 'src/data/GovernanceProvider.jsx'), 'utf8')
const auditLine = (governance.match(/const auditQ = useLiveShared\([^)]*\)/) || [''])[0]
check('the audit trail loads without a row cap', /limit:\s*0/.test(auditLine), auditLine)

const auditPage = readFileSync(resolve(root, 'src/pages/FinanceAudit.jsx'), 'utf8')
const auditBound = auditPage.match(/const AUDIT_ROWS = (\d+)/)
check('the audit table is bounded', Boolean(auditBound), 'no AUDIT_ROWS found')
check('the audit page says when it shows only a part', /fc\.audShowing/.test(auditPage), 'no disclosure line')
if (auditBound) {
  check('the audit disclosure uses the table bound', auditPage.includes('shown: AUDIT_ROWS'), 'disclosure bound differs')
}

// Whatever the table renders, it must say when it is showing a part.
const sliceMatch = ledger.match(/rows\.slice\(0,\s*(\d+)\)/)
check('the ledger table is bounded', Boolean(sliceMatch), 'no rows.slice found')
check('the ledger says when it shows only a part', /lg\.showingFirst/.test(ledger), 'no disclosure line')
if (sliceMatch) {
  check('the disclosure names the same bound the table uses',
    ledger.includes(`shown: ${sliceMatch[1]}`), `table bound ${sliceMatch[1]}`)
}

const failures = checks.filter((c) => !c.ok)
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : ' — ' + c.detail}`)
if (failures.length) { console.log(`FAIL  ${failures.length} of ${checks.length}`); process.exit(1) }
console.log(`PASS  ${checks.length} checks`)
