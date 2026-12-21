import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const PASS = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const p = await b.newPage(); await p.setViewport({width:1400,height:950})
await p.goto('http://127.0.0.1:4207/', {waitUntil:'load'})
await p.evaluate(()=>{localStorage.setItem('pvm.lang','en');localStorage.setItem('pvm.sector','lending')})
await p.reload({waitUntil:'load'})
await p.waitForSelector('input[type=email]',{timeout:20000})
await p.type('input[type=email]','bassemmoustafa44@gmail.com',{delay:4})
await p.type('input[type=password]',PASS,{delay:4})
await p.click('button[type=submit]')
await p.waitForFunction(()=>!document.querySelector('input[type=email]'),{timeout:45000})
await p.waitForSelector('[data-testid=sector-switch]',{timeout:45000})
for (const r of ['admin/organization','decision-intelligence','action-plans']) {
  await p.evaluate((x)=>{location.hash='#/'+x}, r); await new Promise(s=>setTimeout(s,1500))
  const info = await p.evaluate(()=>({
    text: document.querySelector('main')?.innerText.replace(/\s+/g,' ').slice(0,160),
    inputs: [...document.querySelectorAll('main input:not([type=checkbox]):not([type=radio])')].filter(i=>!i.disabled).length,
    buttons: [...document.querySelectorAll('main button')].map(b=>b.innerText.trim()).filter(Boolean).slice(0,8)
  }))
  console.log(r, JSON.stringify(info))
}
await b.close()
