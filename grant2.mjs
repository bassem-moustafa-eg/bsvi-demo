import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const OWNER = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const p = await b.newPage(); await p.setViewport({width:1400,height:1100})
await p.goto('http://127.0.0.1:4232/', {waitUntil:'load'})
await p.evaluate(()=>{localStorage.setItem('pvm.lang','en');localStorage.setItem('pvm.sector','lending')})
await p.reload({waitUntil:'load'})
await p.waitForSelector('input[type=email]',{timeout:20000})
await p.type('input[type=email]','bassemmoustafa44@gmail.com',{delay:3})
await p.type('input[type=password]',OWNER,{delay:3})
await p.click('button[type=submit]')
await p.waitForFunction(()=>!document.querySelector('input[type=email]'),{timeout:45000})
await p.waitForSelector('[data-testid=sector-switch]',{timeout:45000})
await p.evaluate(()=>{location.hash='#/admin/users'})
await new Promise(r=>setTimeout(r,2500))
const clicked = await p.evaluate(()=>{
  const tr=[...document.querySelectorAll('main tbody tr')].find(t=>/pvmtest/i.test(t.innerText))
  if(!tr) return false
  tr.click(); return true
})
await new Promise(r=>setTimeout(r,1500))
const tabs = await p.evaluate(()=>[...document.querySelectorAll('main button')].map(b=>b.innerText.trim()).filter(Boolean).slice(0,14))
console.log('ROW:', clicked, 'TABS:', JSON.stringify(tabs))
// open the roles tab
await p.evaluate(()=>{const b=[...document.querySelectorAll('main button')].find(x=>/Roles/i.test(x.innerText)); b&&b.click()})
await new Promise(r=>setTimeout(r,1200))
const roleBtns = await p.evaluate(()=>[...document.querySelectorAll('main button')].map(b=>b.innerText.trim()).filter(Boolean).slice(0,30))
console.log('ROLE BUTTONS:', JSON.stringify(roleBtns))
const toggled = await p.evaluate(()=>{
  const want=['Tenant Administrator','Finance Officer','Financial Data Entry Officer','Financial Controller','Chief Financial Officer']
  const btns=[...document.querySelectorAll('main button')]
  const hit=[]
  for(const w of ['Tenant Administrator','Finance Officer']){
    const b=btns.find(x=>x.innerText.trim()===w); if(b){b.click(); hit.push(w)}
  }
  return hit
})
await new Promise(r=>setTimeout(r,1200))
console.log('TOGGLED:', JSON.stringify(toggled))
const after = await p.evaluate(()=>{
  const m=document.querySelector('main').innerText.replace(/\s+/g,' ')
  const i=m.indexOf('ROLE')
  return m.slice(0,260)
})
console.log('AFTER:', after)
await b.close()
