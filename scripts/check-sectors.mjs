/**
 * Sector pack acceptance check.
 *
 * Every sector is a product, not a label. This walks the ten packs and holds
 * each one to the same bar: a word for each figure, a formula and a published
 * source behind it, entry types an operator can actually fill, reports whose
 * columns the pack defines, and Arabic written in Arabic on every line.
 *
 * Run: node scripts/check-sectors.mjs
 */
import { SECTOR_SPECS, SOURCES } from '../src/data/sectorSpecs.js'
import { SECTOR_REPORTS } from '../src/data/sectorReports.js'
import fs from 'node:fs'
import { SECTORS } from '../src/data/sectorProfiles.js'

const AR = /[\u0600-\u06FF]/
const BASE_FIELDS = new Set([
  'revenue', 'directCost', 'opex', 'profit', 'margin', 'break_even', 'cash_balance',
  'cash_runway_months', 'headcount', 'revenue_per_employee', 'like_for_like_pct',
  'cm_ratio_pct', 'wc_days',
])

// The labels the report sets print, read from the module itself.
const srcText = fs.readFileSync(new URL('../src/data/sectorReports.js', import.meta.url), 'utf8')
const labelBlock = srcText.slice(srcText.indexOf('const FIELD_LABELS = {'), srcText.indexOf('const FIELD_ALIASES'))
const labelled = new Set([...labelBlock.matchAll(/^\s{2}([A-Za-z_0-9]+):/gm)].map((m) => m[1]))
const SHARED = new Set(['revenue', 'profit', 'margin'])

let fails = 0
let warns = 0
const fail = (m) => { fails++; console.log('FAIL ' + m) }
const warn = (m) => { warns++; console.log('WARN ' + m) }

const profileIds = new Set(SECTORS.map((s) => s.id))
for (const p of SECTORS) if (!SECTOR_SPECS[p.id]) fail(`profile ${p.id} has no spec`)
for (const id of Object.keys(SECTOR_SPECS)) if (!profileIds.has(id)) fail(`spec ${id} has no profile`)

for (const [id, spec] of Object.entries(SECTOR_SPECS)) {
  const tag = id.padEnd(14)
  if (!SECTOR_REPORTS[spec.reportSetKey || id] && !SECTOR_REPORTS[id]) {
    const key = SECTORS.find((s) => s.id === id)?.reportSetKey
    if (!SECTOR_REPORTS[key]) fail(`${tag} no report set`)
  }
  for (const f of ['unitAr', 'unitEn', 'whatCountsAsRecordAr', 'whatCountsAsRecordEn']) {
    if (!spec[f]) fail(`${tag} missing ${f}`)
  }
  for (const f of ['unitAr', 'whatCountsAsRecordAr']) {
    if (spec[f] && !AR.test(spec[f])) fail(`${tag} ${f} holds no Arabic`)
  }
  for (const f of ['unitEn', 'whatCountsAsRecordEn']) {
    if (spec[f] && AR.test(spec[f])) warn(`${tag} ${f} carries Arabic script`)
  }

  for (const kind of ['metrics', 'costs', 'terms']) {
    const list = spec[kind] || []
    if (!list.length) { fail(`${tag} has no ${kind}`); continue }
    const ids = new Set()
    for (const m of list) {
      const where = `${tag} ${kind}/${m.id || m.en || '?'}`
      if (kind !== 'terms') {
        if (!m.id) fail(`${where} has no id`)
        if (ids.has(m.id)) fail(`${where} duplicate id`)
        ids.add(m.id)
      }
      for (const f of ['ar', 'en']) if (!m[f]) fail(`${where} missing ${f}`)
      if (m.ar && !AR.test(m.ar)) fail(`${where} ar holds no Arabic`)
      if (m.en && AR.test(m.en)) warn(`${where} en carries Arabic script`)
      if (kind !== 'terms') {
        for (const f of ['formulaAr', 'formulaEn']) if (!m[f]) fail(`${where} missing ${f}`)
        if (m.source && !SOURCES[m.source]) fail(`${where} cites unknown source ${m.source}`)
        if (!m.source) warn(`${where} cites no source`)
      }
    }
  }

  for (const r of SECTOR_REPORTS[SECTORS.find((s) => s.id === id)?.reportSetKey || id] || []) {
    for (const f of r.fields) {
      // A field with no label would reach the screen as its own id.
      if (!labelled.has(f) && !SHARED.has(f)) fail(`${tag} report ${r.id} prints ${f} with no label`)
    }
    if (!r.ar || !AR.test(r.ar)) fail(`${tag} report ${r.id} has no Arabic title`)
    if (!r.fields.some((f) => !SHARED.has(f) && !BASE_FIELDS.has(f))) {
      warn(`${tag} report ${r.id} carries no figure of its own beyond revenue, profit and margin`)
    }
  }

  for (const e of spec.entries || []) {
    const where = `${tag} entry/${e.id || '?'}`
    for (const f of ['ar', 'en', 'fieldsAr', 'fieldsEn']) if (!e[f]) fail(`${where} missing ${f}`)
    if (e.ar && !AR.test(e.ar)) fail(`${where} ar holds no Arabic`)
  }
  if ((spec.entries || []).length < 2) warn(`${tag} has ${(spec.entries || []).length} entry type(s)`)

  const words = SECTORS.find((s) => s.id === id)?.words
  if (!words || !words.branchAr || !AR.test(words.branchAr)) fail(`${tag} has no Arabic word for its unit`)

  const kpis = SECTORS.find((s) => s.id === id)?.kpis || []
  for (const k of kpis) if (!k.ar || !AR.test(k.ar)) fail(`${tag} kpi "${k.en}" has no Arabic label`)
  if (kpis.length < 3) warn(`${tag} has ${kpis.length} headline figures`)

  console.log(`ok   ${tag} ${(spec.metrics || []).length} figures, ${(spec.costs || []).length} cost lines, ${(spec.terms || []).length} terms, ${(spec.entries || []).length} entry types, ${(SECTOR_REPORTS[SECTORS.find((s) => s.id === id)?.reportSetKey || id] || []).length} reports`)
}

console.log(`\n${Object.keys(SECTOR_SPECS).length} sector packs checked · ${fails} failures · ${warns} warnings`)
process.exit(fails ? 1 : 0)
