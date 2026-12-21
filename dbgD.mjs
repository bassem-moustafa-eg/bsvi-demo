import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const PASS = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const p = await b.newPage(); await p.setViewport({width:1400,height:1000})
let posts = []
p.on('request', r => { if (r.url().includes('supabase.co') && !['GET','OPTIONS'].includes(r.method())) posts.push(r.method()+' '+r.url().replace(/^https:\/\/[^/]+\//,'').slice(0,50)) })
await p.goto('http://127.0.0.1:4224/', {waitUntil:'load'})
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
const MARK='QA-RETRY-4'
await p.evaluate((m)=>{const fire=(el,v)=>{const s=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value')?.set; s?s.call(el,v):(el.value=v); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}))}; const mm=document.querySelector('main'); const d=mm.querySelector('input[type=date]'); if(d&&!d.value) fire(d,new Date().toISOString().slice(0,10)); const tx=[...mm.querySelectorAll('input[type=text],input:not([type])')].filter(i=>!i.disabled); if(tx[0]) fire(tx[0],m); for(const s of mm.querySelectorAll('select')){ if(s.disabled||s.value) continue; const o=[...s.options].find(o=>o.value); if(o){const st=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(s),'value')?.set; st?st.call(s,o.value):(s.value=o.value); s.dispatchEvent(new Event('change',{bubbles:true}))}} const n=[...mm.querySelectorAll('input[type=number]')].filter(i=>!i.disabled); if(n[0]) fire(n[0],'500'); if(n[1]) fire(n[1],'0'); if(n[2]) fire(n[2],'500')},MARK)
const block = r => r.url().includes('supabase.co') ? r.abort('failed') : r.continue()
await p.setRequestInterception(true); p.on('request', block)
await p.evaluate(()=>{const btn=[...document.querySelectorAll('main button')].find(b=>/Save draft/i.test(b.innerText)); btn&&btn.click()})
await new Promise(r=>setTimeout(r,5000))
console.log('POSTS after fail:', posts.length)
posts=[]
await p.setRequestInterception(false); p.removeListener('request', block); await new Promise(r=>setTimeout(r,600))
await p.evaluate(()=>{const btn=[...document.querySelectorAll('main button')].find(b=>/Save draft/i.test(b.innerText)); btn&&btn.click()})
await new Promise(r=>setTimeout(r,9000))
console.log('POSTS after retry:', JSON.stringify(posts))
console.log('MSG:', await p.evaluate(()=>document.querySelector('main').innerText.split('\n').map(x=>x.trim()).filter(l=>/Not saved|Draft saved|Record updated/i.test(l)).slice(0,2)))
console.log('SERVER ROWS:', await p.evaluate(async (m)=>{
  const raw=Object.entries(localStorage).find(([k])=>k.includes('auth-token')); if(!raw) return 'no token'
  const st=JSON.parse(raw[1]); const tok=st.access_token||st?.currentSession?.access_token
  const url='https://ckdiiqlbdqdvpzvexzah.supabase.co'
  const r=await fetch(url+'/rest/v1/records?select=id,collection,doc_id&collection=eq.financial_entries&order=id.desc&limit=200',{headers:{Authorization:'Bearer '+tok}})
  const rows=await r.json()
  if(!Array.isArray(rows)) return 'status '+r.status
  return rows.filter(x=>String(x.id).length>0).length + ' entries; marker rows: ' + rows.filter(x=>String(x.doc_id).includes('fe-')).length
}, MARK))
await b.close()
