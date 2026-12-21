import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const OWNER = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const PW = readFileSync('/home/sandbox/.vault/pvm-test-admin-bassemmoustafa44-pvmtest-gmail-com-52fb0d/password','utf8').trim()
const ANON = process.env.ANON
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const login = async (email, pw) => {
  const p = await b.newPage(); await p.setViewport({width:1300,height:900})
  await p.goto('http://127.0.0.1:4236/', {waitUntil:'load'})
  await p.evaluate(()=>{localStorage.setItem('pvm.lang','en');localStorage.setItem('pvm.sector','lending')})
  await p.reload({waitUntil:'load'})
  await p.waitForSelector('input[type=email]',{timeout:20000})
  await p.type('input[type=email]',email,{delay:2}); await p.type('input[type=password]',pw,{delay:2})
  await p.click('button[type=submit]')
  await p.waitForFunction(()=>!document.querySelector('input[type=email]'),{timeout:45000})
  await p.waitForSelector('[data-testid=sector-switch]',{timeout:45000})
  return p
}
const own = await login('bassemmoustafa44@gmail.com', OWNER)
const patch = await own.evaluate(async (anon)=>{
  const raw=Object.entries(localStorage).find(([k])=>k.includes('auth-token')); const st=JSON.parse(raw[1]); const tok=st.access_token||st?.currentSession?.access_token
  const base='https://ckdiiqlbdqdvpzvexzah.supabase.co/rest/v1'
  const H={Authorization:'Bearer '+tok, apikey:anon,'Content-Type':'application/json'}
  const rows=await (await fetch(base+'/records?select=id,data&collection=eq.governance_users&limit=200',{headers:H})).json()
  const row=(Array.isArray(rows)?rows:[]).find(r=>JSON.stringify(r.data||{}).toLowerCase().includes('pvmtest'))
  const payload=row.data?.data?row.data.data:row.data
  const next={...payload, roleIds:['tenant-admin','finance-officer','finance-controller']}
  const res=await fetch(base+'/records?id=eq.'+encodeURIComponent(row.id),{method:'PATCH',headers:H,body:JSON.stringify({data:{...row.data,data:next,updatedAt:new Date().toISOString()},updated_at:new Date().toISOString()})})
  return {status:res.status, roles:next.roleIds}
}, ANON)
console.log('ROLES NOW:', JSON.stringify(patch))
const t = await login('bassemmoustafa44+pvmtest@gmail.com', PW)
const rpc = await t.evaluate(async (anon)=>{
  const raw=Object.entries(localStorage).find(([k])=>k.includes('auth-token')); const st=JSON.parse(raw[1]); const tok=st.access_token||st?.currentSession?.access_token
  const base='https://ckdiiqlbdqdvpzvexzah.supabase.co/rest/v1'
  const H={Authorization:'Bearer '+tok, apikey:anon,'Content-Type':'application/json'}
  const mine=await (await fetch(base+'/records?select=id,doc_id,data&collection=eq.financial_entries&order=doc_id.desc&limit=50',{headers:H})).json()
  const row=(Array.isArray(mine)?mine:[]).find(x=>JSON.stringify(x.data||{}).includes('QA-SOD-1'))
  if(!row) return {error:'my entry not found'}
  const res=await fetch(base+'/rpc/finance_transition',{method:'POST',headers:H,body:JSON.stringify({p_id:row.id,p_action:'approve',p_reason:'Segregation of duties check'})})
  const body=await res.text()
  return { entry: row.doc_id, status: res.status, body: body.slice(0,220) }
}, ANON)
console.log('SELF-APPROVE RPC:', JSON.stringify(rpc,null,1))
await b.close()
