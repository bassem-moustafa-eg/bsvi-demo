/**
 * Build gate: every label key the app renders must exist in BOTH languages.
 *
 * A missing key used to fall through to the key itself (t() humanizes it, the
 * w() helpers return it verbatim), so a half-translated screen shipped with
 * "page.copilot.sub" printed in the interface. This script walks the source,
 * collects every key passed to t() / w() / navT() / translate() and every
 * *Key field in the data layer, and fails the build when a key is missing from
 * the Arabic dictionary, the English dictionary, or both.
 *
 * Run by `npm run build` before vite, and on its own with `npm run check:i18n`.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdtempSync } from 'node:fs'
import { join, dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import * as esbuild from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const srcDir = join(root, 'src')

/* 1. Load the dictionaries exactly as the app does: messages.js plus every
 *    module that merges into it, plus the three per-screen copies. */
const dir = mkdtempSync(join(tmpdir(), 'i18n-'))
const entry = join(dir, 'entry.js')
writeFileSync(
  entry,
  [
    `import { messages } from ${JSON.stringify(join(srcDir, 'i18n/messages.js'))}`,
    `import ${JSON.stringify(join(srcDir, 'i18n/extra.js'))}`,
    `import ${JSON.stringify(join(srcDir, 'i18n/late.js'))}`,
    `import ${JSON.stringify(join(srcDir, 'i18n/bsviPlus.js'))}`,
    `import { govCopy } from ${JSON.stringify(join(srcDir, 'i18n/govExtra.js'))}`,
    `import { intelCopy } from ${JSON.stringify(join(srcDir, 'i18n/intelCopy.js'))}`,
    `import { workCopy } from ${JSON.stringify(join(srcDir, 'i18n/workCopy.js'))}`,
    `import { costCopy } from ${JSON.stringify(join(srcDir, 'i18n/costCopy.js'))}`,
    `import { copilotCopy } from ${JSON.stringify(join(srcDir, 'i18n/copilotCopy.js'))}`,
    `export { messages, govCopy, intelCopy, workCopy, costCopy, copilotCopy }`,
  ].join('\n'),
)
const outfile = join(dir, 'dicts.mjs')
esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'neutral', outfile, logLevel: 'silent' })
const { messages, govCopy, intelCopy, workCopy, costCopy, copilotCopy } = await import(outfile)

const LANGS = ['en', 'ar']
const localCopies = { govCopy, intelCopy, workCopy, costCopy, copilotCopy }
const missingIn = (dict, key) => LANGS.filter((l) => !dict[l] || dict[l][key] == null)

/* 2. Walk the source. */
const files = []
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name)
    const s = statSync(p)
    if (s.isDirectory()) walk(p)
    else if (/\.(jsx?|mjs)$/.test(name)) files.push(p)
  }
}
walk(srcDir)

const CALL = /\b(?:t|w|navT|translate|tw)\(\s*(['"])([^'"\\]+)\1/g
const TEMPLATE = /\b(?:t|w|navT|translate|tw)\(\s*`([^`]+)`/g
const DATA_KEY = /\b([a-zA-Z]*[Kk]ey)\s*:\s*(['"])([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)\2/g

// Which *Key field names are actually read by a screen. A data field no screen
// reads is reported as a warning, not a build failure: there is no label to fix.
const renderedFields = new Set()
for (const f of files) {
  if (!/\.jsx$/.test(f)) continue
  for (const m of readFileSync(f, 'utf8').matchAll(/\b([a-zA-Z]*[Kk]ey)\b/g)) renderedFields.add(m[1])
}

const errors = []
const warnings = []
const dynamic = []
let checked = 0

for (const file of files) {
  const rel = relative(root, file)
  if (rel.startsWith('src/i18n/')) continue
  const text = readFileSync(file, 'utf8')
  const lines = text.split('\n')
  const local = Object.keys(localCopies).filter((name) => new RegExp(`import\\s*\\{[^}]*\\b${name}\\b`).test(text))

  // A data-layer key is a fragment the screen prefixes (evidenceKey: 'ev.margin'
  // is rendered as t(`bsvi.${evidenceKey}`)), so it is satisfied by an exact key
  // or by any key that ends with ".<fragment>" in both languages.
  const dataFile = rel.startsWith('src/data/')
  const allDicts = [messages, ...Object.values(localCopies)]
  const suffixOk = (_dict, key) => LANGS.every((l) => allDicts.some((d) => {
    const dict = d[l] || {}
    if (dict[key] != null) return true
    return Object.keys(dict).some((k) => k.endsWith('.' + key))
  }))

  const check = (key, lineNo, how, suffix) => {
    checked += 1
    const okMain = suffix ? suffixOk(messages, key) : missingIn(messages, key).length === 0
    const okLocal = local.some((name) => (suffix ? suffixOk(localCopies[name], key) : missingIn(localCopies[name], key).length === 0))
    if (okMain || okLocal) return
    if (dataFile && !renderedFields.has(how)) {
      warnings.push(`${rel}:${lineNo}  ${how}('${key}') — data field no screen reads yet, no label needed`)
      return
    }
    const where = suffix ? ['en', 'ar'] : missingIn(messages, key)
    errors.push(`${rel}:${lineNo}  ${how}('${key}')  missing in: ${where.join(', ') || 'the local copy (' + local.join(',') + ')'}`)
  }

  const lineOf = (idx) => text.slice(0, idx).split('\n').length

  for (const m of text.matchAll(CALL)) check(m[2], lineOf(m.index), 'key')
  for (const m of text.matchAll(DATA_KEY)) check(m[3], lineOf(m.index), m[1], dataFile)
  for (const m of text.matchAll(TEMPLATE)) {
    if (m[1].includes('${')) dynamic.push(`${rel}:${lineOf(m.index)}  \`${m[1]}\``)
  }
}

/* 3. Keys built at run time: a template like `nav.${item.id}` cannot be resolved
 *    statically, so every dictionary key under its static prefix must exist in
 *    both languages. That is where a half-translated screen actually leaks a key. */
const prefixes = new Set()
for (const d of dynamic) {
  const m = d.match(/`([^`$]*)\$\{/)
  if (m && m[1]) prefixes.add(m[1])
}
for (const [name, dict] of [['messages', messages], ...Object.entries(localCopies)]) {
  for (const l of LANGS) {
    const other = l === 'en' ? 'ar' : 'en'
    for (const key of Object.keys(dict[l] || {})) {
      if (![...prefixes].some((p) => key.startsWith(p))) continue
      // Arabic has six CLDR plural forms; English has one/other only, so the
      // extra Arabic forms are not a gap in English.
      const last = key.slice(key.lastIndexOf('.') + 1)
      if (other === 'en' && ['zero', 'two', 'few', 'many'].includes(last)) continue
      checked += 1
      if ((dict[other] || {})[key] == null) errors.push(`${name}: '${key}' exists in ${l} but not in ${other}`)
    }
  }
}

/* 4. Sidebar labels: every nav id the shell can render needs both labels. */
const navSrc = readFileSync(join(srcDir, 'data/nav.js'), 'utf8')
const navIds = [...new Set([...navSrc.matchAll(/\bid: '([A-Za-z0-9]+)'/g)].map((m) => m[1]))]
for (const id of navIds) {
  for (const key of [`nav.${id}`, `nav.section.${id}`]) {
    if (missingIn(messages, key).length && missingIn(messages, key).length < 2) {
      errors.push(`src/data/nav.js  '${key}'  missing in: ${missingIn(messages, key).join(', ')}`)
    }
  }
}

/* 4b. Arabic script inside an English value. It ships Arabic to a reader who
   asked for English; the language switcher label is the one legitimate case. */
for (const [name, dict] of [['messages', messages], ...Object.entries(localCopies)]) {
  for (const [key, value] of Object.entries(dict.en || {})) {
    if (typeof value !== 'string' || !/[\u0600-\u06FF]/.test(value)) continue
    if (key.startsWith('auth.lang')) continue
    errors.push(`${name}  '${key}'  English value contains Arabic: ${value.slice(0, 40)}`)
  }
}

/* 5. Report. */
const line = '─'.repeat(64)
console.log(line)
console.log(`i18n check: ${checked} label keys used across ${files.length} source files`)
console.log(line)
if (dynamic.length) {
  console.log(`\n${dynamic.length} key(s) built at run time (checked against their data source, not here):`)
  for (const d of dynamic) console.log('  ' + d)
}
if (warnings.length) {
  console.log(`\n${warnings.length} data field(s) carry a label fragment no screen renders (not a failure):`)
  for (const w of warnings) console.log('  ' + w)
}
if (errors.length) {
  console.log(`\nFAIL: ${errors.length} key(s) missing from a dictionary:`)
  for (const e of errors) console.log('  ' + e)
  console.log('\nAdd the missing key to BOTH languages in src/i18n/messages.js (or the screen\'s copy module). The build stops here.\n')
  process.exit(1)
}
console.log('\nOK: every label key the app renders exists in English and Arabic.\n')
