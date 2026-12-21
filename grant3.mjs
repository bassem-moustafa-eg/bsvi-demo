import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const OWNER = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const ANON = process.env.ANON
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const p = await b.newPage(); await p.setViewport({width:1400,height:1000})
await p.goto('http://127.0.0.1:4233/', {waitUntil:'load'})
await p.evaluate(()=>{localStorage.setItem('pvm.lang','en');localStorage.setItem('pvm.sector','lending')})
await p.reload({waitUntil:'load'})
await p.waitForSelector('input[type=email]',{timeout:20000})
await p.type('input[type=email]','bassemmoustafa44@gmail.com',{delay:3})
await p.type('input[type=password]',OWNER,{delay:3})
await p.click('button[type=submit]')
await p.waitForFunction(()=>!document.querySelector('input[type=email]'),{timeout:45000})
await p.waitForSelector('[data-testid=sector-switch]',{timeout:45000})
const out = await p.evaluate(async (anon)=>{
  const raw=Object.entries(localStorage).find(([k])=>k.includes('auth-token')); const st=JSON.parse(raw[1]); const tok=st.access_token||st?.currentSession?.access_token
  const base='https://ckdiiqlbdqdvpzvexzah.supabase.co/rest/v1'
  const H={Authorization:'Bearer '+tok, apikey:anon, 'Content-Type':'application/json', Prefer:'return=representation'}
  const rows=await (await fetch(base+'/records?select=id,doc_id,data&collection=eq.governance_users&limit=200',{headers:H})).json()
  const row=(Array.isArray(rows)?rows:[]).find(r=>JSON.stringify(r.data||{}).toLowerCase().includes('pvmtest'))
  if(!row) return {error:'no user row'}
  const payload=row.data?.data ? row.data.data : row.data
  const next={...payload, roleIds:['tenant-admin','finance-officer'], status:'active'}
  const body={ data:{ ...(row.data||{}), data: next, updatedAt:new Date().toISOString() }, updated_at:new Date().toISOString() }
  const res=await fetch(base+'/records?id=eq.'+encodeURIComponent(row.id),{method:'PATCH',headers:H,body:JSON.stringify(body)})
  const txt=await res.text()
  return { patched:res.status, before:payload.roleIds, after:next.roleIds, body:txt.slice(0,80) }
}, ANON)
console.log(JSON.stringify(out,null,1))
await b.close()
