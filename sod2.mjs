import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const PW = readFileSync('/home/sandbox/.vault/pvm-test-admin-bassemmoustafa44-pvmtest-gmail-com-52fb0d/password','utf8').trim()
const ANON = process.env.ANON
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const ctx = await b.createBrowserContext()
const p = await ctx.newPage()
await p.goto('http://127.0.0.1:4237/', {waitUntil:'load'})
await p.evaluate(()=>{localStorage.setItem('pvm.lang','en');localStorage.setItem('pvm.sector','lending')})
await p.reload({waitUntil:'load'})
await p.waitForSelector('input[type=email]',{timeout:20000})
await p.type('input[type=email]','bassemmoustafa44+pvmtest@gmail.com',{delay:2})
await p.type('input[type=password]',PW,{delay:2})
await p.click('button[type=submit]')
await p.waitForFunction(()=>!document.querySelector('input[type=email]'),{timeout:45000})
await p.waitForSelector('[data-testid=sector-switch]',{timeout:45000})
const out = await p.evaluate(async (anon)=>{
  const raw=Object.entries(localStorage).find(([k])=>k.includes('auth-token')); const st=JSON.parse(raw[1]); const tok=st.access_token||st?.currentSession?.access_token
  const base='https://ckdiiqlbdqdvpzvexzah.supabase.co/rest/v1'
  const H={Authorization:'Bearer '+tok, apikey:anon,'Content-Type':'application/json'}
  const mine=await (await fetch(base+'/records?select=id,doc_id,data&collection=eq.financial_entries&order=doc_id.desc&limit=80',{headers:H})).json()
  const row=(Array.isArray(mine)?mine:[]).find(x=>JSON.stringify(x.data||{}).includes('QA-SOD-1'))
  if(!row) return {error:'my entry not found', count: Array.isArray(mine)?mine.length:mine}
  const creator = (row.data?.data||row.data||{}).createdBy
  const res=await fetch(base+'/rpc/finance_transition',{method:'POST',headers:H,body:JSON.stringify({p_id:row.id,p_action:'approve',p_reason:'Segregation of duties check'})})
  const body=await res.text()
  const after=await (await fetch(base+'/records?select=data&id=eq.'+encodeURIComponent(row.id),{headers:H})).json()
  const st2=(after?.[0]?.data?.data||after?.[0]?.data||{}).status
  return { entry: row.doc_id, createdBy: creator, rpcStatus: res.status, rpcBody: body.slice(0,240), statusAfter: st2 }
}, ANON)
console.log(JSON.stringify(out,null,1))
await b.close()
