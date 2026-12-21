/**
 * Save-integrity check.
 *
 * The defect this guards against: a write that the server refused was reported
 * as saved. This test takes the network away from the app, saves a financial
 * draft, and insists on the honest outcome — a "not saved" bar, no success
 * message, and the values still in the form. It then gives the network back,
 * presses retry, and confirms the record reaches the server.
 *
 *   PVM_EMAIL=... PVM_PASS_FILE=/path node scripts/check-saves.mjs [--base URL]
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const args = process.argv.slice(2)
const baseArg = args.indexOf('--base')
const PORT = process.env.PVM_PORT || '4179'
const BASE = baseArg >= 0 ? args[baseArg + 1] : `http://127.0.0.1:${PORT}`
const EMAIL = process.env.PVM_EMAIL || ''
const PASS_FILE = process.env.PVM_PASS_FILE || ''
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome'
const SUPABASE_HOST = 'ckdiiqlbdqdvpzvexzah.supabase.co'
function env() {
  try {
    const raw = readFileSync(resolve(root, '.env.local'), 'utf8')
    const get = (k) => (raw.match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1] || ''
    return { url: get('VITE_SUPABASE_URL').trim(), key: get('VITE_SUPABASE_ANON_KEY').trim() }
  } catch { return { url: '', key: '' } }
}

const MARKER = `QA-SAVE-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function startPreview() {
  if (baseArg >= 0) return null
  const child = spawn('npx', ['vite', 'preview', '--port', PORT, '--strictPort', '--host', '127.0.0.1'], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error('preview did not start')), 30000)
    child.stdout.on('data', (b) => { if (String(b).includes(PORT)) { clearTimeout(t); ok() } })
    child.on('exit', (c) => { clearTimeout(t); fail(new Error('preview exited ' + c)) })
  })
  return child
}

async function signIn(page) {
  await page.goto(BASE + '/', { waitUntil: 'load' })
  await page.evaluate(() => {
    try { localStorage.setItem('pvm.lang', 'en'); localStorage.setItem('pvm.sector', 'lending') } catch { /* ignore */ }
  })
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('input[type=email]', { timeout: 20000 })
  await page.type('input[type=email]', EMAIL, { delay: 6 })
  await page.type('input[type=password]', readFileSync(PASS_FILE, 'utf8').trim(), { delay: 6 })
  await page.click('button[type=submit]')
  // The login screen also renders a <main>, so wait for the shell's own marker.
  await page.waitForFunction(() => !document.querySelector('input[type=email]'), { timeout: 45000 })
  await page.waitForSelector('[data-testid=sector-switch]', { timeout: 45000 })
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('[data-testid=sector-switch]', { timeout: 45000 })
}

async function fillDraft(page, marker) {
  await page.evaluate(() => { location.hash = '#/finance/new' })
  await sleep(1200)
  await page.evaluate((marker) => {
    const fire = (el, value) => {
      const proto = Object.getPrototypeOf(el)
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      setter ? setter.call(el, value) : (el.value = value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    const main = document.querySelector('main')
    const date = main.querySelector('input[type=date]')
    if (date && !date.value) fire(date, new Date().toISOString().slice(0, 10))
    const textInputs = [...main.querySelectorAll('input[type=text], input:not([type])')].filter((i) => !i.disabled)
    if (textInputs[0]) fire(textInputs[0], marker)
    for (const sel of main.querySelectorAll('select')) {
      if (sel.disabled || sel.value) continue
      const opt = [...sel.options].find((o) => o.value)
      if (opt) {
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(sel), 'value')?.set
        setter ? setter.call(sel, opt.value) : (sel.value = opt.value)
        sel.dispatchEvent(new Event('change', { bubbles: true }))
      }
    }
    const numbers = [...main.querySelectorAll('input[type=number]')].filter((i) => !i.disabled)
    if (numbers[0]) fire(numbers[0], '1250')
    const amounts = [...main.querySelectorAll('input[type=number]')].filter((i) => !i.disabled)
    if (amounts[1]) fire(amounts[1], '0')
    if (amounts[2]) fire(amounts[2], '1250')
  }, marker)
  await sleep(400)
  const clicked = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('main button')].find((b) => /Save draft|حفظ كمسودة/i.test(b.innerText || ''))
    if (!btn) return false
    btn.click()
    return true
  })
  return clicked
}

const main = async () => {
  const preview = await startPreview()
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  })
  const failures = []
  const evidence = {}
  try {
    const page = await browser.newPage()
    await page.setViewport({ width: 1400, height: 950 })
    await signIn(page)

    // 1. Take the server away and try to save.
    await page.setRequestInterception(true)
    const block = (req) => {
      if (req.url().includes(SUPABASE_HOST)) return req.abort('failed')
      return req.continue()
    }
    page.on('request', block)

    const clicked = await fillDraft(page, MARKER)
    if (!clicked) failures.push('save-draft button not found')

    // The finance form reports the failure in place; other screens use the bar.
    await page.waitForFunction(
      () => Boolean(document.querySelector('[data-testid=save-status]')) || /Not saved on the server|لم يُحفظ على السيرفر/i.test(document.body.innerText),
      { timeout: 30000 },
    ).catch(() => {})
    const offline = await page.evaluate(() => {
      const bar = document.querySelector('[data-testid=save-status]')
      const main = document.querySelector('main')
      const text = main ? main.innerText : ''
      const desc = [...main.querySelectorAll('input[type=text], input:not([type])')][0]
      return {
        barVisible: Boolean(bar),
        inlineNotSaved: /Not saved on the server|لم يُحفظ على السيرفر/i.test(text),
        barText: bar ? bar.innerText.replace(/\s+/g, ' ').slice(0, 220) : '',
        successShown: /Draft saved|Record updated|تم حفظ|حُفظ/i.test(text),
        formKept: desc ? desc.value : '',
      }
    })
    evidence.offline = offline
    if (!offline.barVisible && !offline.inlineNotSaved) failures.push('a failed write was not reported as unsaved')
    if (offline.successShown) failures.push('a success message appeared although the write failed')
    if (offline.formKept !== MARKER) failures.push('the form lost the user input after the failure')

    // 2. Give the server back and save the same draft again: the form keeps one
    //    id, so this must update the same document, never create a second one.
    page.off('request', block)
    await page.setRequestInterception(false)
    const retried = await page.evaluate(() => {
      const bar = document.querySelector('[data-testid=save-retry]')
      if (bar) { bar.click(); return 'bar' }
      const btn = [...document.querySelectorAll('main button')].find((b) => /Save draft|حفظ كمسودة/i.test(b.innerText || ''))
      if (btn) { btn.click(); return 'form' }
      return ''
    })
    if (!retried) failures.push('no way to retry the failed save')
    await page.waitForFunction(
      () => !document.querySelector('[data-testid=save-status]') && !/Not saved on the server|لم يُحفظ على السيرفر/i.test(document.body.innerText),
      { timeout: 40000 },
    ).catch(() => {})
    const afterRetry = await page.evaluate(() => ({
      barStillVisible: Boolean(document.querySelector('[data-testid=save-status]')),
      stillNotSaved: /Not saved on the server|لم يُحفظ على السيرفر/i.test(document.body.innerText),
    }))
    evidence.afterRetry = { ...afterRetry, via: retried }
    if (afterRetry.barStillVisible || afterRetry.stillNotSaved) failures.push('the retry did not clear the unsaved state')

    // 3. The record has to be on the server, not just on this screen. Ask the
    //    server itself with the signed-in session rather than a list that may
    //    only show approved rows.
    await sleep(1500)
    const creds = env()
    const onServer = await page.evaluate(async (marker, creds) => {
      const raw = Object.entries(localStorage).find(([k]) => k.includes('auth-token'))
      if (!raw) return { hits: -1, found: false, note: 'no session' }
      const st = JSON.parse(raw[1])
      const token = st.access_token || st?.currentSession?.access_token
      const res = await fetch(
        creds.url + '/rest/v1/records?select=doc_id,data&collection=eq.financial_entries&order=doc_id.desc&limit=500',
        { headers: { Authorization: 'Bearer ' + token, apikey: creds.key } },
      )
      const rows = await res.json()
      if (!Array.isArray(rows)) return { hits: -1, found: false, note: 'status ' + res.status }
      const hits = rows.filter((r) => JSON.stringify(r.data || {}).includes(marker)).length
      return { hits, found: hits > 0 }
    }, MARKER, creds)
    evidence.onServer = onServer
    if (!onServer.found) failures.push('the retried record is not in the financial register')
    if (onServer.hits > 1) failures.push(`the retry created ${onServer.hits} records instead of one`)

    console.log(JSON.stringify({ base: BASE, marker: MARKER, evidence, failures }, null, 2))
  } finally {
    await browser.close()
    if (preview) preview.kill()
  }
  if (failures.length) {
    console.error('\nFAILED: ' + failures.length)
    process.exit(1)
  }
  console.log('\nOK: a failed save is reported honestly and a retry reaches the server')
}

main().catch((e) => { console.error(e); process.exit(1) })
