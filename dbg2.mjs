import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const PASS = readFileSync('/home/sandbox/.vault/pvm-owner-bassemmoustafa44-gmail-com-7d28b9/password','utf8').trim()
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']})
const p = await b.newPage()
await p.setViewport({width:1400,height:950})
await p.goto('http://127.0.0.1:4204/', {waitUntil:'load'})
await p.evaluate(()=>{localStorage.setItem('pvm.lang','en');localStorage.setItem('pvm.sector','lending')})
await p.reload({waitUntil:'load'})
await p.waitForSelector('input[type=email]',{timeout:20000})
await p.type('input[type=email]','bassemmoustafa44@gmail.com',{delay:4})
await p.type('input[type=password]',PASS,{delay:4})
await p.click('button[type=submit]')
await p.waitForSelector('main',{timeout:40000})
await p.evaluate(()=>{location.hash='#/finance/new'})
await new Promise(r=>setTimeout(r,2500))
const info = await p.evaluate(()=>{
  const main=document.querySelector('main')
  return {
    hash: location.hash,
    text: main? main.innerText.replace(/\s+/g,' ').slice(0,500):'NO MAIN',
    buttons: [...document.querySelectorAll('main button')].map(b=>b.innerText.trim()).filter(Boolean).slice(0,25),
    inputs: [...document.querySelectorAll('main input')].map(i=>i.type+':'+(i.disabled?'d':'e')).slice(0,20),
    selects: [...document.querySelectorAll('main select')].length,
  }
})
console.log(JSON.stringify(info,null,1))
await b.close()
