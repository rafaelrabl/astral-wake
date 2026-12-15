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
const url=live?'https://astral-wake.vercel.app/':pathToFileURL('docs/index.html').href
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
  const ready=async()=>{
    await page.goto(url)
    await page.waitForSelector('#load',{state:'hidden'})
  }
  await ready()
  await snap('city')
  await page.keyboard.press('t')
  await snap('board')
  await page.click('.board [data-op=visit-1]')
  await snap('dialog')
  await op('resume')
  await page.waitForSelector('#map')
  await snap('realm1')
  await page.keyboard.press('t')
  await snap('map')
  await op('back')
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).save.id,slot),1)
  await ready()
  await page.click('#line')
  await op('continue')
  await page.waitForSelector('#map')
  assert.equal(await page.textContent('header h1'),chapters[1].name)
  if(!process.argv.includes('--quick')){
    // Exercise every set of assets from an unlocked save, in a temporary
    // browser profile. Travel and combat below still use the real controls.
    for(let id=2;id<=5;id++){
      const save=new Campaign(id).save()
      const hero=id%2===0?'lyra':'orrin'
      await page.evaluate(([key,profile])=>localStorage.setItem(key,JSON.stringify(profile)),[slot,{save,hero,cleared:5,tickets:[1,3]}])
      await ready()
      await page.keyboard.press('t')
      await op('continue')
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
    await page.waitForFunction(()=>document.querySelector('#goal').textContent.includes('Wave 1'),null,{timeout:85000})
    await page.keyboard.up('w')
    await snap('fight')
    await page.keyboard.down('j')
    await page.waitForSelector('[data-action=burst].ready',{timeout:65000})
    await page.keyboard.press('v')
    await snap('burst')
    await page.keyboard.up('j')
    assert.deepEqual(issues,[])
    console.log('Boarding, save and resume, scenery, traversal and campaign combat passed.')
  }
}finally{await browser.close()}
