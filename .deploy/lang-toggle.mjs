import puppeteer from 'puppeteer-core'
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const p = await b.newPage()
await p.setViewport({ width: 390, height: 844 })
await p.goto('https://bassem-moustafa-eg.github.io/bsvi-demo/', { waitUntil: 'load' })
await p.evaluate(() => { try { localStorage.clear() } catch {} })
await p.reload({ waitUntil: 'load' })
await new Promise((r) => setTimeout(r, 3000))
const before = await p.evaluate(() => ({ dir: document.documentElement.dir, stored: localStorage.getItem('pvm.lang') }))
const clicked = await p.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /العربية|English/.test(x.textContent || ''))
  if (b) { b.click(); return b.textContent.trim() }
  return null
})
await new Promise((r) => setTimeout(r, 1500))
const after = await p.evaluate(() => ({ dir: document.documentElement.dir, stored: localStorage.getItem('pvm.lang'), head: document.body.innerText.slice(0, 120) }))
console.log(JSON.stringify({ before, clicked, after }, null, 1))
await p.screenshot({ path: '/downloads/pvm-login-after-toggle-390.png' })
await b.close()
