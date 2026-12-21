import puppeteer from 'puppeteer-core'
const BASE = 'https://bassem-moustafa-eg.github.io/bsvi-demo/'
const routes = ['', '#/executive', '#/profit', '#/finance/records', '#/finance/approvals', '#/admin/governance', '#/reports', '#/copilot']
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 390, height: 844 })
const errors = []
page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 160)) })
await page.goto(BASE, { waitUntil: 'load' })
await page.evaluate(() => { try { localStorage.setItem('pvm.lang', 'en'); localStorage.setItem('pvm.sector', 'lending') } catch {} })
await page.reload({ waitUntil: 'load' })
await new Promise((r) => setTimeout(r, 3000))
// guest entry
const clicked = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /guest/i.test(x.textContent || ''))
  if (b) { b.click(); return true }
  return false
})
await new Promise((r) => setTimeout(r, 9000))
const results = []
for (const r of routes) {
  await page.goto(BASE + r, { waitUntil: 'load' })
  await new Promise((res) => setTimeout(res, 2600))
  const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim())
  const crash = /could not be displayed|لا تفتح/.test(text)
  results.push({ route: r || '/', chars: text.length, crash, head: text.slice(0, 70) })
}
const bundle = await page.evaluate(() => [...document.querySelectorAll('script[src]')].map((s) => s.src).find((s) => /assets\/index-/.test(s)) || '')
console.log(JSON.stringify({ guestClicked: clicked, bundle: bundle.split('/').pop(), errors: errors.slice(0, 6), results }, null, 1))
await browser.close()
