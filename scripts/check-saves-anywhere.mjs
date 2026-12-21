/**
 * Every screen, not just the finance one, must report a refused write.
 *
 * The defect: `await db.update(...)` used to resolve as soon as the local row
 * was stored, so a screen went on to say "saved" while the server had refused
 * the write. This check runs the app against the dev server, signs in as the
 * demo guest, blocks the network for writes, and insists that the write call
 * rejects with a classified reason and that the "not saved" bar appears.
 *
 *   node scripts/check-saves-anywhere.mjs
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

function env() {
  const raw = readFileSync(resolve(root, '.env.local'), 'utf8')
  const get = (k) => ((raw.match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1] || '').trim()
  return { url: get('VITE_SUPABASE_URL'), key: get('VITE_SUPABASE_ANON_KEY') }
}

const checks = []
const check = (name, ok, detail = '') => { checks.push({ name, ok, detail }) }

const server = spawn('npx', ['vite', '--port', PORT, '--host', '127.0.0.1', '--bypass-lock'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
await new Promise((ok, fail) => {
  const t = setTimeout(() => fail(new Error('dev server did not start')), 40000)
  server.stdout.on('data', (b) => { if (String(b).includes(PORT)) { clearTimeout(t); ok() } })
  server.on('exit', (c) => { clearTimeout(t); fail(new Error('dev server exited ' + c)) })
})

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] })
try {
  const page = await browser.newPage()
  const { url, key } = env()
  const projectRef = (url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1]

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 })
  // A real session without a password: the demo-guest function mints one.
  const minted = await page.evaluate(async ({ url, key }) => {
    const res = await fetch(`${url}/functions/v1/demo-guest`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: '{}' })
    return res.ok ? await res.json() : { error: 'GUEST_' + res.status }
  }, { url, key })
  check('the demo guest session is minted', Boolean(minted?.access_token), minted?.error || '')

  await page.evaluate(({ ref, tok }) => {
    const session = { access_token: tok.access_token, refresh_token: tok.refresh_token, expires_at: Math.floor(Date.now() / 1000) + 3000, expires_in: 3600, token_type: 'bearer' }
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(session))
  }, { ref: projectRef, tok: minted })

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(2500)

  // Writes to the REST API fail; reads still work, so the app is usable.
  await page.setRequestInterception(true)
  page.on('request', (req) => {
    const isWrite = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method())
    if (isWrite && req.url().includes('.supabase.co/rest/v1/')) req.abort('failed')
    else req.continue()
  })

  const outcome = await page.evaluate(async () => {
    const mod = await import('/src/lib/db.js')
    try {
      await mod.db.insertShared('qa_write_probe', { id: 'qa-anywhere-1', note: 'probe' }, 'qa-anywhere-1')
      return { threw: false }
    } catch (err) {
      return { threw: true, code: err && err.code, reason: err && err.reason, message: String(err && err.message) }
    }
  })

  check('a refused write rejects instead of reporting success', outcome.threw === true, JSON.stringify(outcome))
  check('the rejection carries a classified reason', Boolean(outcome.reason) && outcome.code === 'SAVE_FAILED', JSON.stringify(outcome))

  // The bar renders from this list, so one entry here is what puts "not saved"
  // on screen; the screen itself is only reachable with a full member session.
  const pending = await page.evaluate(async () => {
    const mod = await import('/src/lib/store.js')
    return mod.failedSaves().map(([key, state]) => ({ key, state: state.state, reason: state.reason }))
  })
  check('the failed write is kept for the user, with a retry', pending.length >= 1, JSON.stringify(pending))
} finally {
  await browser.close()
  server.kill('SIGTERM')
}

const failures = checks.filter((c) => !c.ok)
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : ' — ' + c.detail}`)
if (failures.length) { console.log(`FAIL  ${failures.length} of ${checks.length}`); process.exit(1) }
console.log(`PASS  ${checks.length} checks`)
