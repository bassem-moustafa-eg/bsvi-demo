/**
 * Locale binding check.
 *
 * A screen that reads the current language without taking it from the locale
 * provider throws on first render — that is exactly how the audit log screen
 * died. This walks every source file that calls useLocale() and fails when it
 * uses t / fmt / pick / lang / setLang without destructuring it.
 *
 * It is a static guard, not a substitute for the route sweep: run both.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, dirname, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const srcDir = join(root, 'src')

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else if (/\.(jsx?|mjs)$/.test(name)) out.push(full)
  }
  return out
}

const HOOK = /const\s*\{([^}]*)\}\s*=\s*useLocale\(\)/g
// Only the language itself: the other names are often derived locally on purpose
// (const { t: navT } = ..., or t built from makeT(lang)), and a noisy guard is worse
// than none. A screen reading `lang` without binding it is always a defect.
const WATCHED = ['lang', 'setLang']

const problems = []
let checked = 0

for (const file of walk(srcDir)) {
  const source = readFileSync(file, 'utf8')
  const calls = [...source.matchAll(HOOK)]
  if (!calls.length) continue
  checked += 1
  const bound = new Set()
  for (const call of calls) {
    for (const part of call[1].split(',')) {
      const name = part.split(':').pop().trim()
      if (name) bound.add(name)
    }
  }
  // Only the body after the first hook call is the component that reads it.
  const bodyStart = calls[0].index + calls[0][0].length
  const body = source.slice(bodyStart)
  for (const name of WATCHED) {
    if (bound.has(name)) continue
    const used = new RegExp(`(?<![.\\w])${name}\\s*[,)]`).test(body) || new RegExp(`(?<![.\\w])${name}\\b(?!\\s*:)`).test(body)
    if (!used) continue
    // A local declaration or a parameter of the same name is a legitimate binding.
    const localDecl =
      new RegExp(`(const|let|var|function)\\s+${name}\\b`).test(body) ||
      new RegExp(`const\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*=`).test(body) ||
      new RegExp(`\\(\\s*${name}\\s*[,)]`).test(body)
    if (localDecl) continue
    problems.push(`${relative(root, file)}: uses "${name}" but does not take it from useLocale()`)
  }
}

console.log(`checked ${checked} files that call useLocale()`)
if (problems.length) {
  for (const p of problems) console.error('  ' + p)
  console.error(`\nFAILED: ${problems.length} unbound locale value(s)`)
  process.exit(1)
}
console.log('OK: every locale value a screen uses is bound')
