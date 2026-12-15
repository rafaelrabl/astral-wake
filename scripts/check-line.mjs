import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {Campaign} from '../src/campaign.js'
import {slot} from '../src/progress.js'
import {chapters} from '../src/line.js'

const live=process.argv.includes('--live')
const gallery=process.argv.includes('--gallery')
const url=live?'https://astral-wake.vercel.app/':pathToFileURL(process.argv.includes('--local-sound')?'Astral Wake.html':'docs/index.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage({viewport:gallery?{width:1440,height:810}:{width:1152,height:720}})
  const issues=[]
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{console.error(e.stack);issues.push(e.message)})
  page.on('console',e=>{if(e.type()==='error'){console.error(e.text().slice(0,600));issues.push(e.text())}})
  page.on('response',m=>{if(m.status()>=400)issues.push(m.url())})
  if(!live)await page.route(/^https?:/,route=>{issues.push('External dependency '+route.request().url());route.abort()})
  const snap=async label=>{
    await page.waitForTimeout(gallery?1950:420)
    const path=join(tmpdir(),'aw-'+label+'.png')
    await page.screenshot({path})
    console.log(path)
    if(gallery&&label==='realm2')await page.screenshot({path:join(tmpdir(),'aw-og.jpg'),quality:90})
  }
  const op=name=>page.locator('[data-op="'+name+'"]').click()
  const ready=async(continueTo=0)=>{
    await page.goto(url)
    await page.waitForSelector('#load',{state:'hidden'})
    assert.equal(await page.textContent('header h1'),'Starfall Arcade')
    assert.equal(await page.locator('#portals .destination').count(),0)
    if(continueTo){
      await walk('s','Starfall Station')
      await page.waitForSelector('.destination[data-to="'+continueTo+'"]')
    }
  }
  // The gates are in the world. Never call teleport handlers or edit
  // player coordinates to get past the entrance or return to the city.
  async function walk(keys,heading){
    await page.waitForSelector('#crossing',{state:'hidden'})
    for(const k of keys)await page.keyboard.down(k)
    try{
      await page.locator('#crossing').filter({hasText:heading}).waitFor({state:'visible',timeout:35000})
    }finally{
      for(const k of keys)await page.keyboard.up(k)
    }
    await page.waitForSelector('#crossing',{state:'hidden'})
    assert.equal(await page.textContent('header h1'),heading)
    assert.equal(await page.isVisible('#overlay'),false)
  }
  const enter=id=>walk('wd',chapters[id].name)
  await ready()
  await snap('city')
  assert.equal(await page.textContent('#goal'),'Reach Eclipse Square')
  if(process.argv.includes('--express')){
    await page.setViewportSize({width:390,height:844})
    await snap('phone')
    await page.setViewportSize({width:1152,height:720})
    const save=new Campaign(1,undefined,{checkpoint:1,cleared:[1]}).save()
    await page.evaluate(([key,profile])=>localStorage.setItem(key,JSON.stringify(profile)),[slot,{save,cleared:5}])
    await ready(1)
    await snap('unlocked')
    await enter(1)
    await snap('platform')
    await page.keyboard.down('w')
    await page.keyboard.down('d')
    await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Jump to ride'))
    await page.keyboard.press('Space')
    await page.keyboard.up('w')
    await page.keyboard.up('d')
    await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Steer'))
    await page.waitForTimeout(1400)
    await snap('soar')
    await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Wave 1'),null,{timeout:35000})
    assert.equal(await page.textContent('header h1'),'West Platform')
    assert.deepEqual(issues,[])
    console.log('Skyrail movement, shortcut landing and ambush passed.')
  }else{
    await page.evaluate(([key,save])=>localStorage.setItem(key,JSON.stringify({save})),[slot,new Campaign(1).save()])
    await ready(1)
    await page.keyboard.press('Escape')
    await page.locator('[data-mix=music]').fill('63')
    await page.locator('[data-mix=effects]').fill('78')
    await op('resume')
    await page.keyboard.press('t')
    assert.equal(await page.locator('#menu [data-op^=visit],#menu [data-op=continue]').count(),0)
    await op('back')
    await enter(1)
    await page.waitForSelector('#map')
    await snap('realm1')
    await page.keyboard.press('t')
    await snap('map')
    await op('back')
    assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).save.id,slot),1)
    await walk('a','Starfall Station')
    await snap('return')
    await ready(1)
    await page.keyboard.press('Escape')
    assert.equal(await page.inputValue('[data-mix=music]'),'63')
    assert.equal(await page.inputValue('[data-mix=effects]'),'78')
    await op('resume')
    await enter(1)
    await page.waitForSelector('#map')
    if(!process.argv.includes('--quick')){
      // Exercise every set of assets from an unlocked save, in a temporary
      // browser profile. Travel and combat below still use the real controls.
      for(let id=2;id<=5;id++){
        const save=new Campaign(id).save()
        const hero=id%2===0?'lyra':'orrin'
        await page.evaluate(([key,profile])=>localStorage.setItem(key,JSON.stringify(profile)),[slot,{save,hero,cleared:5,tickets:[1,3]}])
        await ready(id)
        await enter(id)
        await page.waitForSelector('#map')
        assert.equal(await page.textContent('header h1'),chapters[id].name)
        await snap('realm'+id)
      }
      await page.keyboard.press('t')
      await op('hero-lyra')
      await op('back')
      assert.equal(await page.getAttribute('.portrait img','alt'),'Lyra')
      await page.setViewportSize({width:390,height:844})
      await snap('portrait')
      await page.setViewportSize({width:960,height:600})
    }
    assert.deepEqual(issues,[])
    if(!gallery){
      await page.keyboard.down('w')
      await page.waitForTimeout(5000)
      await snap('tunnel')
      await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Wave 1'),null,{timeout:85000})
      await page.keyboard.up('w')
      await snap('fight')
      await page.keyboard.down('j')
      await page.waitForSelector('[data-action=burst].ready',{timeout:65000})
      await page.keyboard.press('v')
      await snap('burst')
      await page.keyboard.up('j')
      assert.deepEqual(issues,[])
      console.log('Portal round trip, save and resume, scenery, traversal and campaign combat passed.')
    }
  }
}finally{await browser.close()}
