/**
 * The product must not describe security it does not have.
 *
 *   node scripts/check-claims.mjs
 *
 * PVM's sign-in screen used to promise per-branch encryption with a key sealed
 * by the user's password, and a governance screen said the same. The deployed
 * app reads from Postgres under row-level security: there is no per-branch
 * encryption and no key derived from the password. This check keeps the claim
 * from coming back, and keeps hard-coded tenant figures off a sign-in screen
 * that any company sees.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const files = readdirSync(resolve(root, 'src/i18n')).filter((f) => f.endsWith('.js'))

const FORBIDDEN = [
  [/sealed with your password/i, 'claims a key sealed by the password'],
  [/encrypted at rest/i, 'claims encryption at rest that is not implemented'],
  [/no server,? so there is no server-side row policy/i, 'claims there is no server-side policy'],
  [/مختوم[ًا]? بكلمة مرورك/, 'يدّعي مفتاحًا مختومًا بكلمة المرور'],
  [/مشفّرة عند التخزين/, 'يدّعي تشفيرًا عند التخزين غير منفَّذ'],
  [/بلا خادم، فلا توجد سياسة صفوف/, 'يدّعي عدم وجود سياسة صفوف على الخادم'],
  [/\b18 branches\b/, 'hard-codes a tenant branch count on a shared screen'],
  [/١٨ فرعًا/, 'يثبّت عدد فروع مؤسسة واحدة على شاشة مشتركة'],
]

let checks = 0
const failures = []
for (const file of files) {
  const text = readFileSync(resolve(root, 'src/i18n', file), 'utf8')
  for (const [pattern, why] of FORBIDDEN) {
    checks += 1
    const m = text.match(pattern)
    if (m) failures.push(`${file}: "${m[0]}" — ${why}`)
  }
}

if (failures.length) {
  console.log(`FAIL  ${failures.length} of ${checks}`)
  for (const f of failures) console.log(' - ' + f)
  process.exit(1)
}
console.log(`PASS  ${checks} checks`)
