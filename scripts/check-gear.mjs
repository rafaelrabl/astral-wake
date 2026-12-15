import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {Campaign} from '../src/campaign.js'
import {slot} from '../src/progress.js'

// Default to the standalone game. --dev starts a loopback Vite server and
// --live uses an isolated Chrome profile against the public deployment.
const dev=process.argv.includes('--dev'),live=process.argv.includes('--live')
assert(!(dev&&live),'Choose either --dev or --live')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
let server
try{
  if(dev){
    const {createServer}=await import('vite')
    server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
    await server.listen()
  }
  const url=dev?server.resolvedUrls.local[0]:live?'https://astral-wake.vercel.app/':pathToFileURL('docs/index.html').href
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1152,height:720},hasTouch:touch,isMobile:touch})
    const issues=[]
    page.setDefaultTimeout(30000)
    page.on('pageerror',e=>issues.push(e.message))
    page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,320))})
    page.on('response',r=>{if(r.status()>=400)issues.push(r.url())})
    if(!live&&!dev)await page.route(/^https?:/,r=>{issues.push('External dependency '+r.request().url());return r.abort()})
    // Start from a legitimate journey save without a collection. Neither
    // the chest contents nor the player's position are injected.
    await page.addInitScript(([key,save])=>{
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({save}))
    },[slot,new Campaign(1).save()])
    const arcade=async()=>{
      await page.waitForSelector('#load',{state:'hidden'})
      assert.equal(await page.textContent('header h1'),'Starfall Arcade')
      assert.equal(await page.locator('#portals .destination').count(),0)
    }
    const walk=async(keys,arrival)=>{
      for(const key of keys)await page.keyboard.down(key)
      try{await arrival()}finally{for(const key of keys)await page.keyboard.up(key)}
    }
    const choose=selector=>touch?page.tap(selector):page.click(selector)
    const snap=async label=>{
      const path=join(tmpdir(),'aw-'+label+(touch?'-touch':'')+'.png')
      await page.screenshot({path})
      console.log(path)
    }
    const open=async()=>{
      if(touch){
        await choose('#pause')
        await choose('[data-op="gear"]')
      }else await page.keyboard.press('i')
      await page.waitForSelector('#menu[data-screen="gear"]')
      assert.equal(await page.textContent('#menu-title'),'Equipment')
    }
    const skill='[data-op="item-echoing"]'
    const equipped=async active=>{
      assert.equal(await page.getAttribute(skill,'aria-pressed'),String(active))
      assert.equal(await page.locator('.points .used').count(),Number(active))
      const bag=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).bag,slot)
      assert.deepEqual(bag.opened,['echoing'])
      assert.deepEqual(bag.skills,active?['echoing']:[])
    }
    await page.goto(url)
    await arcade()
    await walk('s',()=>page.locator('#crossing').filter({hasText:'Starfall Station'}).waitFor({state:'visible'}))
    await page.waitForSelector('#crossing',{state:'hidden'})
    assert.equal(await page.textContent('header h1'),'Starfall Station')
    await page.waitForSelector('.destination[data-to="1"]')
    await walk('wd',()=>page.waitForFunction(()=>document.querySelector('header h1').textContent==='The Drowned Line'))
    await page.waitForSelector('#crossing',{state:'hidden'})
    await walk('w',()=>page.waitForSelector('#interact:visible'))
    assert.equal(await page.textContent('#interact span'),'Open chest')
    assert.equal(await page.textContent('#interact kbd'),touch?'Tap':'E')
    if(touch)await choose('#interact')
    else await page.keyboard.press('e')
    await page.waitForSelector('#loot:visible')
    assert.equal(await page.textContent('#loot b'),'Backbeat')
    await page.waitForSelector('#interact',{state:'hidden'})
    await page.waitForTimeout(650)
    await snap('loot')
    await open()
    await equipped(true)
    await snap('equipment')
    await choose(skill)
    await equipped(false)
    await page.reload()
    await arcade()
    await open()
    await equipped(false)
    await choose(skill)
    await equipped(true)
    await page.reload()
    await arcade()
    await open()
    await equipped(true)
    // FontFaceSet.check alone also returns true for unknown families.
    const loaded=await page.evaluate(async()=>{
      await document.fonts.ready
      return [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family.replace(/["']/g,''))
    })
    for(const family of ['Eiko','Montreal','Formula'])assert(loaded.includes(family),'Expected '+family+', got '+loaded.join(', '))
    assert.deepEqual(issues,[])
    await page.close()
    console.log((touch?'Touch':'Keyboard')+' chest, equipment, AP, save/reload and fonts passed.')
  }
}finally{
  await browser.close()
  await server?.close()
}
