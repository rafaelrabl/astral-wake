import {preview} from 'vite'
import { chromium } from 'playwright-core'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const publicBuild=process.argv.includes('--public-offline')
const portable=publicBuild || process.argv.includes('--offline')
const live=process.argv.includes('--live')
const server=portable||live?null:await preview({preview:{host:'127.0.0.1',port:0}})
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
const issues=[]
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  const shot=async label=>{const path=join(tmpdir(),label+'.png');await page.screenshot({path});console.log(path)}
  page.on('console',m=>{ if(m.type()!=='debug') console.log(m.text().slice(0,650));if(m.type()==='error')issues.push(m.text())})
  page.on('pageerror',m=>{console.log(m.stack);issues.push(m.message)})
  page.on('response',m=>{if(m.status()>=400)issues.push(m.url())})
  if(portable)await page.route(/^https?:/,route=>{issues.push('External dependency '+route.request().url());route.abort()})
  await page.goto(live?'https://astral-wake.vercel.app/':portable?pathToFileURL(resolve(publicBuild?'docs/index.html':'Astral Wake.html')).href:server.resolvedUrls.local[0])
  await page.waitForSelector('#load',{state:'hidden',timeout:30000})
  await page.waitForTimeout(500)
  await shot('astral')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#menu button')
  await shot('astral-pause')
  await page.keyboard.press('Escape')
  if(portable){
    await page.setViewportSize({width:390,height:844})
    await page.waitForTimeout(500)
    await shot('astral-portrait')
    await page.setViewportSize({width:844,height:390})
    await page.waitForTimeout(500)
    await shot('astral-landscape')
  }
  await page.setViewportSize({width:960,height:600})
  await page.keyboard.down('w')
  await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Wave 1'),null,{timeout:85000})
  await page.keyboard.up('w')
  await page.waitForFunction(()=>document.querySelectorAll('.tag:not([hidden])').length>0)
  await page.waitForTimeout(1400)
  await shot('astral-wave')
  await page.keyboard.down('j')
  await page.waitForFunction(()=>!document.querySelector('#chain').hidden,null,{timeout:65000})
  await shot('astral-cut')
  await page.keyboard.press('k')
  await page.waitForFunction(()=>+document.querySelector('#energy').textContent<60)
  await shot('astral-cast')
  await page.waitForSelector('.choices button',{timeout:95000})
  await page.keyboard.up('j')
  await shot('astral-power')
  for (const n of [2,3]){
    const pick=page.locator('.choices button')
    const names=await pick.locator('h3').allTextContents()
    const prefer=['Black Star','Iron Halo','Blood Pact','Razor Moon','Overflow','Afterimage']
    const index=names.indexOf(prefer.find(o=>names.includes(o)))
    await pick.nth(index).click()
    await page.waitForFunction(n=>document.querySelector('#goal').textContent.includes('Wave '+n),n)
    await page.waitForTimeout(1000)
    await shot('astral-wave'+n)
    await page.keyboard.down('j')
    await page.keyboard.press('q')
    let inverted=false
    for(let i=0;i<80;i++){
      if(await page.isVisible('#overlay'))break
      await page.keyboard.press('k')
      if(i%4===0)await page.keyboard.press('Space')
      if(n===3 && !inverted && await page.locator('#boss i').evaluate(el=>parseFloat(el.style.transform.split('(')[1])<.47)){
        await shot('astral-inverted')
        inverted=true
      }
      await page.waitForTimeout(1100)
    }
    await page.keyboard.up('j')
    await shot('astral-end'+n)
    console.log(await page.locator('#menu').innerText())
    assert(await page.isVisible('#menu button'))
    if(n===3)assert(await page.isVisible('[data-op=free]'))
  }
  await page.locator('[data-op=free]').click()
  await page.keyboard.press('Escape')
  await page.locator('[data-op=restart]').click()
  await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Wave 1'))
  assert.deepEqual(issues,[])
}finally{await browser.close();await server?.close()}
