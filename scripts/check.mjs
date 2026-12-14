import {preview} from 'vite'
import { chromium } from 'playwright-core'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const publicBuild=process.argv.includes('--public-offline')
const portable=publicBuild || process.argv.includes('--offline')
const live=process.argv.includes('--live')
const rooftops=process.argv.includes('--roofs')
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
  // A fixed browser clock makes the four running jumps independent of GPU
  // speed. Only keyboard input drives the hero in this route test.
  if(rooftops){
    await page.clock.install({time:new Date(2026,0,1)})
    await page.clock.pauseAt(new Date(2026,0,1,0,0,1))
    await page.setViewportSize({width:960,height:600})
  }
  await page.goto(live?'https://astral-wake.vercel.app/':portable?pathToFileURL(resolve(publicBuild?'docs/index.html':'Astral Wake.html')).href:server.resolvedUrls.local[0])
  if(rooftops){
    for(let i=0;i<80&&await page.isVisible('#load');i++)await page.clock.runFor(96)
    assert.equal(await page.isVisible('#load'),false)
    const walk=async(key,meters,jump=false)=>{
      await page.keyboard.down(key)
      let ms=Math.round(1000*meters/7.8)
      if(jump){
        await page.keyboard.press('Space')
        await page.clock.runFor(384)
        await page.keyboard.press('Space')
        ms-=384
      }
      await page.clock.runFor(ms)
      await page.keyboard.up(key)
      await page.clock.runFor(jump?560:288)
    }
    await walk('w',10)
    await walk('a',8,true)
    await walk('w',6,true)
    await shot('astral-canopy')
    for(const [walkM,jumpM] of [[3,10],[3,11],[3,11]]){
      await walk('w',walkM)
      await walk('w',jumpM,true)
    }
    await shot('astral-roof')
    assert.equal(await page.locator('#blade').getAttribute('data-id'),'veil')
    await page.keyboard.down('j')
    for(let i=0;i<30&&!await page.isVisible('#overlay');i++)await page.clock.runFor(480)
    await page.keyboard.up('j')
    await page.clock.runFor(384)
    await shot('astral-roof-clear')
    assert.equal(await page.locator('#menu').getAttribute('data-screen'),'choice')
    assert.deepEqual(issues,[])
    console.log('Roof route, Nightfall and sentries passed')
  }else{
    await page.waitForSelector('#load',{state:'hidden',timeout:30000})
    await page.waitForTimeout(500)
    await shot('astral')
    await page.keyboard.press('Escape')
    await page.waitForSelector('#menu button')
    await page.waitForTimeout(380)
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
    assert.equal(await page.locator('#blade').getAttribute('data-id'),'tide')
    await page.keyboard.down('w')
    await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('patrol'),null,{timeout:45000})
    await page.keyboard.up('w')
    await shot('astral-patrol')
    await page.keyboard.down('j')
    await page.waitForSelector('#blade[data-id="ember"]',{timeout:60000})
    await page.keyboard.up('j')
    await shot('astral-solstice')
    await page.keyboard.press('r')
    await page.waitForSelector('#blade[data-id="tide"]')
    await page.keyboard.press('Escape')
    await page.click('[data-op=equip-ember]')
    await page.waitForSelector('#blade[data-id="ember"]')
    await page.keyboard.press('Escape')
    await page.click('[data-op=square]')
    await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('rift'))
    await shot('astral-square')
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
  }
}finally{await browser.close();await server?.close()}
