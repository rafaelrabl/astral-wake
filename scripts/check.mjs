import {preview} from 'vite'
import { chromium } from 'playwright-core'
import { tmpdir } from 'node:os'
import { join,resolve } from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {Campaign} from '../src/campaign.js'
import {slot} from '../src/progress.js'
const publicBuild=process.argv.includes('--public-offline')
const portable=publicBuild || process.argv.includes('--offline')
const live=process.argv.includes('--live')
const firstRun=process.argv.includes('--first-run')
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
  if(process.argv.includes('--camera')){
    await page.waitForSelector('#load',{state:'hidden'})
    const captured=()=>page.waitForFunction(()=>document.pointerLockElement===document.querySelector('#game')&&document.querySelector('#overlay').hidden)
    const marker=()=>page.locator('#waypoint').evaluate(el=>el.offsetLeft)
    const paused=async()=>{
      await page.waitForSelector('#menu[data-screen="pause"] [data-op="resume"]')
      await page.waitForFunction(()=>document.pointerLockElement===null)
    }
    const attacking='[data-action="attack"].active'
    await page.mouse.click(720,450)
    await captured()
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)))
    assert.equal(await page.isVisible(attacking),false,'Capturing the mouse should not swing the blade')
    // The marker should move left when looking right without a button held.
    const start=await marker()
    await page.mouse.move(900,450,{steps:6})
    await page.waitForFunction(x=>document.querySelector('#waypoint').offsetLeft<x-50,start)
    const turned=await marker()
    await page.mouse.down()
    await page.waitForSelector(attacking)
    await page.mouse.move(720,450,{steps:6})
    await page.waitForFunction(x=>document.querySelector('#waypoint').offsetLeft>x+50,turned)
    await page.mouse.up()
    await page.waitForSelector(attacking,{state:'hidden'})
    await page.mouse.click(720,450,{button:'right'})
    await page.waitForFunction(()=>+document.querySelector('#energy').textContent<60)
    await page.keyboard.press('c')
    await page.waitForFunction(()=>!document.pointerLockElement&&document.querySelector('#look-help').textContent.includes('Click'))
    assert.equal(await page.isVisible('#overlay'),false)
    await page.keyboard.press('c')
    await captured()
    await page.keyboard.press('p')
    await paused()
    await page.click('[data-op="resume"]')
    await captured()
    // Browsers can consume Escape before the game sees a keydown.
    await page.evaluate(()=>document.exitPointerLock())
    await paused()
    await page.click('[data-op="resume"]')
    await captured()
    await page.keyboard.press('Escape')
    await paused()
    // A denied pointer lock should still allow movement within the viewport.
    await page.locator('#game').evaluate(el=>{
      el.requestPointerLock=()=>Promise.reject(new DOMException('Denied','NotAllowedError'))
    })
    await page.click('[data-op="resume"]')
    const before=await marker()
    await page.mouse.move(1240,450,{steps:5})
    await page.waitForFunction(x=>document.querySelector('#waypoint').offsetLeft<x-50,before)
    assert.equal(await page.evaluate(()=>document.pointerLockElement),null)
    assert.deepEqual(issues,[])
    console.log('Mouse look, melee, cast, free cursor, pause, resume, lock loss and fallback passed')
  }else if(rooftops){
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
    assert.equal(await page.locator('#portals .destination').count(),0)
    assert.equal(await page.textContent('header h1'),'Starfall Arcade')
    assert.equal(await page.textContent('#goal'),'Reach Eclipse Square')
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
    assert(await page.isVisible('[data-action=burst].ready'))
    assert.equal(await page.locator('#portals .destination').count(),0)
    await page.keyboard.up('j')
    await shot('astral-solstice')
    await page.keyboard.press('r')
    await page.waitForSelector('#blade[data-id="tide"]')
    await page.keyboard.press('Escape')
    await page.click('[data-op=equip-ember]')
    await page.waitForSelector('#blade[data-id="ember"]')
    await page.keyboard.press('Escape')
    await page.click('[data-op=resume]')
    // Walk the whole city on a fresh save or take the unlocked shortcut.
    if(!firstRun)await page.evaluate(([key,save])=>localStorage.setItem(key,JSON.stringify({save})),[slot,new Campaign(1).save()])
    await page.reload()
    await page.waitForSelector('#load',{state:'hidden'})
    assert.equal(await page.textContent('header h1'),'Starfall Arcade')
    assert.equal(await page.locator('#portals .destination').count(),0)
    if(!firstRun){
      await page.keyboard.down('s')
      try{
        await page.locator('#crossing').filter({hasText:'Starfall Station'}).waitFor({state:'visible'})
      }finally{
        await page.keyboard.up('s')
      }
      await page.waitForSelector('#crossing',{state:'hidden'})
      assert.equal(await page.textContent('header h1'),'Starfall Station')
      await page.waitForSelector('.destination[data-to="-1"]')
    }
    await page.keyboard.down('w')
    if(!firstRun)await page.keyboard.down('a')
    await page.waitForFunction(()=>document.querySelector('header h1').textContent==='Eclipse Square',null,{timeout:85000})
    await page.keyboard.up('w')
    if(!firstRun)await page.keyboard.up('a')
    if(firstRun)assert.equal(await page.locator('#portals .destination').count(),0)
    await page.waitForSelector('#crossing',{state:'hidden'})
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
      for(let i=0;i<320;i++){
        if(await page.isVisible('#overlay')||await page.isVisible('.destination[data-to="1"]'))break
        // Respond to the same combat prompts a player sees.
        if(await page.isVisible('#interact.counter'))await page.keyboard.press('e')
        if(await page.isVisible('[data-action=burst].ready'))await page.keyboard.press('v')
        if(await page.isVisible('#boss.countering'))await page.keyboard.press('Space')
        else if(i%6===0)await page.keyboard.press('Space')
        if(i%5===0)await page.keyboard.press('k')
        if(n===3 && !inverted && await page.locator('#boss i').evaluate(el=>parseFloat(el.style.transform.split('(')[1])<.47)){
          await shot('astral-inverted')
          inverted=true
        }
        await page.waitForTimeout(245)
      }
      await page.keyboard.up('j')
      await shot('astral-end'+n)
      if(n===2)assert(await page.isVisible('#menu button'))
      else{
        assert.equal(await page.isVisible('#overlay'),false)
        assert(await page.isVisible('.destination[data-to="1"]'))
        if(firstRun){
          const save=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).save,slot)
          assert.equal(save.id,1)
          assert.equal(save.arriving,true)
          console.log('Vesper opened the first gate and saved the prologue reward')
        }
      }
    }
    await page.keyboard.press('Escape')
    await page.locator('[data-op=restart]').click()
    await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Wave 1'))
    assert.deepEqual(issues,[])
  }
}finally{await browser.close();await server?.close()}
