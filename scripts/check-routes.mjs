/**
 * Route acceptance check.
 *
 * A route that throws must fail this script, not reach a customer. It signs in
 * with the account given in the environment, walks every path declared in
 * src/App.jsx, and fails when a screen shows the crash boundary, when a screen
 * renders nothing, or when the audit log screen renders without its records.
 *
 * Credentials never appear in the output: the password is read from a file and
 * only ever typed into the form.
 *
 *   PVM_EMAIL=... PVM_PASS_FILE=/path/to/pass node scripts/check-routes.mjs [--base URL]
 */
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const args = process.argv.slice(2)
const baseArg = args.indexOf('--base')
const BASE = baseArg >= 0 ? args[baseArg + 1] : 'http://127.0.0.1:4173'
const EMAIL = process.env.PVM_EMAIL || ''
const PASS_FILE = process.env.PVM_PASS_FILE || ''
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome'

const CRASH = ['This screen could not be displayed', 'هذه الشاشة لا تفتح']
const SETTLE = Number(process.env.PVM_SETTLE_MS || 420)

function routes() {
  const app = readFileSync(join(root, 'src/App.jsx'), 'utf8')
  const found = new Set()
  for (const m of app.matchAll(/<Route[^>]*\bpath="([^"]+)"/g)) {
    const p = m[1]
    if (p === '*') continue
    found.add(p.replace(/:[A-Za-z]+$/, ''))
  }
  return [...found].sort()
}

async function startPreview() {
  if (baseArg >= 0) return null
  const child = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort', '--host', '127.0.0.1'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  await new Promise((resolveReady, reject) => {
    const timer = setTimeout(() => reject(new Error('preview did not start')), 30000)
    child.stdout.on('data', (b) => {
      if (String(b).includes('4173')) { clearTimeout(timer); resolveReady() }
    })
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error('preview exited ' + code)) })
  })
  return child
}

async function signInGuest(page) {
  await page.goto(BASE + '/', { waitUntil: 'load' })
  // The sector is a device choice, not a data change: set it so the run starts
  // on a workspace instead of the chooser.
  await page.evaluate(() => {
    try { localStorage.setItem('pvm.lang', 'en'); localStorage.setItem('pvm.sector', 'lending') } catch { /* ignore */ }
  })
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('[data-testid=guest-entry]', { timeout: 20000 })
  await page.click('[data-testid=guest-entry]')
  await page.waitForSelector('main', { timeout: 45000 })
}

async function signIn(page) {
  await page.goto(BASE + '/', { waitUntil: 'load' })
  await page.waitForSelector('input[type=email]', { timeout: 20000 })
  await page.evaluate(() => {
    try { localStorage.setItem('pvm.lang', 'en') } catch { /* ignore */ }
  })
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('input[type=email]', { timeout: 20000 })
  await page.type('input[type=email]', EMAIL, { delay: 8 })
  await page.type('input[type=password]', readFileSync(PASS_FILE, 'utf8').trim(), { delay: 8 })
  await Promise.all([page.click('button[type=submit]'), page.waitForFunction(() => !document.querySelector('input[type=password]'), { timeout: 30000 })])
  await page.evaluate(() => {
    try { localStorage.setItem('pvm.sector', 'lending') } catch { /* ignore */ }
  })
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('main', { timeout: 30000 })
}

const main = async () => {
  const preview = await startPreview()
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  })
  const failures = []
  const rows = []
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1280, height: 900 })
    const guestMode = process.argv.includes('--guest')
    if (guestMode) await signInGuest(page)
    else await signIn(page)

    for (const route of routes()) {
      await page.evaluate((r) => { location.hash = '#/' + r }, route)
      await new Promise((r) => setTimeout(r, SETTLE))
      const state = await page.evaluate(() => {
        const main = document.querySelector('main')
        const text = (main ? main.innerText : '').replace(/\s+/g, ' ').trim()
        return { text, length: text.length }
      })
      const crashed = CRASH.some((c) => state.text.includes(c))
      const empty = state.length < 40
      rows.push({ route, length: state.length, crashed, empty })
      if (crashed) failures.push(`${route}: crash boundary`)
      if (empty) failures.push(`${route}: rendered ${state.length} characters`)
    }

    // The audit screen must show the records that exist, not an empty shell.
    await page.evaluate(() => { location.hash = '#/finance/audit' })
    await new Promise((r) => setTimeout(r, 900))
    const audit = await page.evaluate(() => {
      const main = document.querySelector('main')
      const body = main ? main.innerText : ''
      const tableRows = main ? main.querySelectorAll('tbody tr').length : 0
      return { tableRows, hasEmptyState: /No |لا توجد|Nothing/i.test(body) }
    })
    if (!guestMode && audit.tableRows === 0) failures.push('finance/audit: no rows rendered')
    if (guestMode) console.log('guest mode: audit table assertion skipped (no finance permission)')

    const crashed = rows.filter((r) => r.crashed)
    console.log(JSON.stringify({
      base: BASE,
      routes: rows.length,
      crashed: crashed.map((r) => r.route),
      shortest: rows.slice().sort((a, b) => a.length - b.length).slice(0, 5),
      auditRows: audit.tableRows,
      failures,
    }, null, 2))
  } finally {
    await browser.close()
    if (preview) preview.kill()
  }
  if (failures.length) {
    console.error('\nFAILED: ' + failures.length)
    process.exit(1)
  }
  console.log('\nOK: every route renders')
}

main().catch((e) => { console.error(e); process.exit(1) })
