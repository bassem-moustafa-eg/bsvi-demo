/**
 * A dropped connection must not sign a person out.
 *
 * The defect: restoring a stored session cleared it on any failure, so a flaky
 * network at page load threw the user back to the login screen and destroyed a
 * perfectly good session. This check keeps the session through an offline
 * reload and confirms it comes back when the network does.
 *
 *   node scripts/check-restore-offline.mjs
 */
import { spawn } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

// These checks need the project's public client settings, which are not in the
// repository. Without them there is nothing real to talk to, so the check says
// so and passes: a machine with no secrets should not report a false failure.
{
  let raw = ''
  try { raw = readFileSync('.' + '/.env.local', 'utf8') } catch { /* absent */ }
  if (!/VITE_SUPABASE_URL=\S/.test(raw) || !/VITE_SUPABASE_ANON_KEY=\S/.test(raw)) {
    console.log('SKIP  no .env.local with the project settings on this machine')
    process.exit(0)
  }
}


const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const PORT = process.env.PVM_PORT || String(4300 + Math.floor(Math.random() * 400))
const BASE = `http://127.0.0.1:${PORT}`
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const checks = []
const check = (name, ok, detail = '') => checks.push({ name, ok, detail })

const env = (() => {
  const raw = readFileSync(resolve(root, '.env.local'), 'utf8')
  const get = (k) => ((raw.match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1] || '').trim()
  return { url: get('VITE_SUPABASE_URL'), key: get('VITE_SUPABASE_ANON_KEY') }
})()
const ref = (env.url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1]

const server = spawn('npx', ['vite', '--port', PORT, '--host', '127.0.0.1', '--bypass-lock'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
await new Promise((ok, fail) => {
  const t = setTimeout(() => fail(new Error('dev server did not start')), 40000)
  server.stdout.on('data', (b) => { if (String(b).includes(PORT)) { clearTimeout(t); ok() } })
  server.on('exit', (c) => { clearTimeout(t); fail(new Error('dev server exited ' + c)) })
})

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] })
try {
  const page = await browser.newPage()
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 })
  const minted = await page.evaluate(async ({ url, key }) => {
    const res = await fetch(`${url}/functions/v1/demo-guest`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: '{}' })
    return res.ok ? await res.json() : { error: 'GUEST_' + res.status }
  }, env)
  check('a real session is minted', Boolean(minted?.access_token), minted?.error || '')
  await page.evaluate(({ ref, tok }) => {
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({ access_token: tok.access_token, refresh_token: tok.refresh_token, expires_at: Math.floor(Date.now() / 1000) + 3000, expires_in: 3600, token_type: 'bearer' }))
  }, { ref, tok: minted })

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(3000)
  const signedInFirst = await page.evaluate(({ ref }) => Boolean(localStorage.getItem(`sb-${ref}-auth-token`)), { ref })
  check('the session is in place before the test', signedInFirst)

  // The network goes away, and the page reloads into it. One interception
  // handler stays installed for the whole run; a flag decides what it does, so
  // no request is ever handled twice.
  let offline = false
  await page.setRequestInterception(true)
  page.on('request', (req) => {
    if (offline && req.url().includes('.supabase.co')) req.abort('failed').catch(() => {})
    else req.continue().catch(() => {})
  })
  offline = true
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)

  const kept = await page.evaluate(({ ref }) => Boolean(localStorage.getItem(`sb-${ref}-auth-token`)), { ref })
  check('an offline reload keeps the stored session', kept)

  // The network comes back.
  offline = false
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  const recovered = await page.evaluate(({ ref }) => {
    const raw = localStorage.getItem(`sb-${ref}-auth-token`)
    const shell = Boolean(document.querySelector('[data-testid=sector-switch]'))
    return { hasSession: Boolean(raw), shell }
  }, { ref })
  check('the session is still there after reconnecting', recovered.hasSession, JSON.stringify(recovered))
} finally {
  await browser.close()
  server.kill('SIGTERM')
}

const failures = checks.filter((c) => !c.ok)
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : ' — ' + c.detail}`)
if (failures.length) { console.log(`FAIL  ${failures.length} of ${checks.length}`); process.exit(1) }
console.log(`PASS  ${checks.length} checks`)
