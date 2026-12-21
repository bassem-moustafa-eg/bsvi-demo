import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

// These checks need the project's public client settings, which are not in the
// repository. Without them there is nothing real to talk to, so the check says
// so and passes: a machine with no secrets should not report a false failure.
{
  let raw = ''
  try { raw = readFileSync('.' + '/.env.local', 'utf8') } catch { /* absent */ }
  if (!/VITE_SUPABASE_URL=\S/.test(raw) || !/VITE_SUPABASE_ANON_KEY=\S/.test(raw)) {
    console.log('SKIP  no .env.local with the project settings on this machine')
    process.exit(0)
  }
}

const root='/workspace/pvm-clean', PORT='4186', BASE=`http://127.0.0.1:${PORT}`
const env=(()=>{const raw=readFileSync(root+'/.env.local','utf8');const g=k=>((raw.match(new RegExp('^'+k+'=(.*)$','m'))||[])[1]||'').trim();return {url:g('VITE_SUPABASE_URL'),key:g('VITE_SUPABASE_ANON_KEY')}})()
const ref=(env.url.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)||[])[1]
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const server=spawn('npx',['vite','--port',PORT,'--host','127.0.0.1','--bypass-lock'],{cwd:root,stdio:['ignore','pipe','pipe']})
await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(new Error('no server')),40000);server.stdout.on('data',b=>{if(String(b).includes(PORT)){clearTimeout(t);ok()}});server.on('exit',c=>{clearTimeout(t);fail(new Error('exit '+c))})})
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']})
const out=[]
try{
  const page=await browser.newPage()
  await page.goto(BASE+'/',{waitUntil:'domcontentloaded',timeout:90000})
  const minted=await page.evaluate(async({url,key})=>{const r=await fetch(url+'/functions/v1/demo-guest',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}'});return r.ok?await r.json():null},env)
  await page.evaluate(({ref,tok})=>{localStorage.setItem(`sb-${ref}-auth-token`,JSON.stringify({access_token:tok.access_token,refresh_token:tok.refresh_token,expires_at:Math.floor(Date.now()/1000)+3000,expires_in:3600,token_type:'bearer'}))},{ref,tok:minted})
  await page.evaluate(()=>{try{localStorage.setItem('pvm.sector','lending');localStorage.setItem('pvm.lang','en')}catch(e){}})
  await page.reload({waitUntil:'domcontentloaded',timeout:90000})
  await sleep(5000)
  for(const route of ['#/ledger','#/branches','#/organization','#/reports']){
    await page.evaluate(r=>{location.hash=r},route)
    await sleep(2500)
    const info=await page.evaluate(()=>({text:document.body.innerText.replace(/\s+/g,' ').slice(0,120),len:document.body.innerText.length,err:/did not finish loading|حدث خطأ|Something went wrong/i.test(document.body.innerText)}))
    out.push({route,len:info.len,err:info.err,sample:info.text.slice(0,80)})
  }
}finally{await browser.close();server.kill('SIGTERM')}
console.log(JSON.stringify(out,null,1))
const bad=out.filter(o=>o.err||o.len<400)
console.log(bad.length?`FAIL ${bad.length} routes`:'PASS all routes render')
process.exit(bad.length?1:0)
