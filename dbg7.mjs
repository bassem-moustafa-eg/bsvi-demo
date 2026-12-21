import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const PASS = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const p = await b.newPage(); await p.setViewport({width:1400,height:1000})
await p.goto('http://127.0.0.1:4216/', {waitUntil:'load'})
await p.evaluate(()=>{localStorage.setItem('pvm.lang','en');localStorage.setItem('pvm.sector','lending')})
await p.reload({waitUntil:'load'})
await p.waitForSelector('input[type=email]',{timeout:20000})
await p.type('input[type=email]','bassemmoustafa44@gmail.com',{delay:3})
await p.type('input[type=password]',PASS,{delay:3})
await p.click('button[type=submit]')
await p.waitForFunction(()=>!document.querySelector('input[type=email]'),{timeout:45000})
await p.waitForSelector('[data-testid=sector-switch]',{timeout:45000})
await p.evaluate(()=>{location.hash='#/finance/new'})
await new Promise(r=>setTimeout(r,2000))
await p.evaluate(()=>{
  const fire=(el,v)=>{const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value')?.set; s?s.call(el,v):(el.value=v); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}))}
  const m=document.querySelector('main')
  const d=m.querySelector('input[type=date]'); if(d&&!d.value) fire(d,new Date().toISOString().slice(0,10))
  const tx=[...m.querySelectorAll('input[type=text],input:not([type])')].filter(i=>!i.disabled); if(tx[0]) fire(tx[0],'QA probe')
  for(const s of m.querySelectorAll('select')){ if(s.disabled||s.value) continue; const o=[...s.options].find(o=>o.value); if(o){const st=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(s),'value')?.set; st?st.call(s,o.value):(s.value=o.value); s.dispatchEvent(new Event('change',{bubbles:true}))}}
  const n=[...m.querySelectorAll('input[type=number]')].filter(i=>!i.disabled); if(n[0]) fire(n[0],'500'); if(n[1]) fire(n[1],'0'); if(n[2]) fire(n[2],'500')
})
await p.setRequestInterception(true)
p.on('request', r => r.url().includes('supabase.co') ? r.abort('failed') : r.continue())
await p.evaluate(()=>{const btn=[...document.querySelectorAll('main button')].find(b=>/Save draft/i.test(b.innerText)); if(btn) btn.click(); else console.log('no button')})
await new Promise(r=>setTimeout(r,7000))
console.log(JSON.stringify(await p.evaluate(()=>({
  msg: [...document.querySelectorAll('main .text-\\[var\\(--neg\\)\\], main [role=alert], main p')].map(e=>e.innerText.trim()).filter(t=>t && t.length<160).slice(0,6),
  bar: Boolean(document.querySelector('[data-testid=save-status]')),
  barText: document.querySelector('[data-testid=save-status]')?.innerText.replace(/\s+/g,' ').slice(0,160) || ''
})),null,1))
await b.close()
