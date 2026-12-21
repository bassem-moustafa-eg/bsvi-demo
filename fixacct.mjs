import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const OWNER = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const p = await b.newPage(); await p.setViewport({width:1400,height:1100})
await p.goto('http://127.0.0.1:4231/', {waitUntil:'load'})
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
await p.evaluate(()=>{const b=[...document.querySelectorAll('main button')].find(x=>/Invite user/i.test(x.innerText)); b&&b.click()})
await new Promise(r=>setTimeout(r,1200))
const filled = await p.evaluate(()=>{
  const fire=(el,v)=>{const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value')?.set; s?s.call(el,v):(el.value=v); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}))}
  const inputs=[...document.querySelectorAll('input')]
  const email=inputs.find(i=>i.type==='email'); if(email) fire(email,'bassemmoustafa44+pvmtest@gmail.com')
  const texts=inputs.filter(i=>i.type==='text' && !/Search|Filter/.test(i.placeholder||''))
  if(texts[0]) fire(texts[0],'PVM test admin')
  const btn=[...document.querySelectorAll('button')].find(x=>/Tenant Administrator/i.test(x.innerText)); if(btn) btn.click()
  return {email: email? email.value:'', texts: texts.length}
})
await new Promise(r=>setTimeout(r,600))
const saved = await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='Save'); if(b){b.click(); return true} return false})
await new Promise(r=>setTimeout(r,3000))
const after = await p.evaluate(()=>{
  const rows=[...document.querySelectorAll('main tbody tr')].map(t=>t.innerText.replace(/\s+/g,' ').slice(0,80)).filter(t=>/pvmtest/i.test(t))
  return { savedClicked: true, rows, msg: document.querySelector('main').innerText.replace(/\s+/g,' ').slice(0,160) }
})
console.log('FILLED:', JSON.stringify(filled), 'SAVED:', saved)
console.log('AFTER:', JSON.stringify(after))
await b.close()
