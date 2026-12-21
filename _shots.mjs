import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome'
const PORT = 4407
const child = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], { stdio: ['ignore', 'pipe', 'pipe'] })
await new Promise((r) => setTimeout(r, 13000))
const browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'], headless: 'new' })
const routes = process.argv.slice(2)

for (const lang of ['en', 'ar']) {
  for (const [w, h, tag] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
    const page = await browser.newPage()
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)))
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)) })
    await page.evaluateOnNewDocument((l) => {
      try { localStorage.setItem('pvm.sector', 'lending'); localStorage.setItem('pvm.lang', l) } catch { /* ignore */ }
    }, lang)
    await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: tag === 'phone' })
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' })
    await new Promise((r) => setTimeout(r, 4500))
    const clicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /guest|ضيف/i.test(x.textContent || ''))
      if (b) { b.click(); return true }
      return false
    })
    await new Promise((r) => setTimeout(r, 8000))
    for (const route of routes) {
      await page.goto(`http://127.0.0.1:${PORT}/#/${route}`, { waitUntil: 'domcontentloaded' })
      await new Promise((r) => setTimeout(r, 5500))
      const name = `/downloads/pvm-${route.replace(/\//g, '-')}-${lang}-${tag}.png`
      await page.screenshot({ path: name })
      const text = await page.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(280, 780))
      console.log(`${route} ${lang} ${tag} guest=${clicked} errs=${errs.length} :: ${text}`)
      errs.length = 0
    }
    await page.close()
  }
}
await browser.close()
child.kill()
process.exit(0)
