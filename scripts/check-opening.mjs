import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {FOLEY_URL,FOLEY} from '../src/foley.js'
import {slot} from '../src/progress.js'
import {Campaign} from '../src/campaign.js'

const live=process.argv.includes('--live')
const server=live?null:await preview({preview:{host:'127.0.0.1',port:0}})
const url=live?'https://astral-wake.vercel.app/':server.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
  const page=await browser.newPage({viewport:{width:1440,height:810}})
  const issues=[],files=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('response',r=>{
    if(r.status()>=400)issues.push(r.url())
    if(r.url().includes('/mix/'))files.push(new URL(r.url()).pathname)
  })
  // Observe real playback. Keep every game input, scene and sound unmodified.
  await page.addInitScript(()=>{
    window.clips=[]
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      window.clips.push({offset:args[1],duration:this.buffer.duration,loop:this.loop})
      return start.apply(this,args)
    }
  })
  await page.clock.install({time:new Date(2026,0,1)})
  await page.clock.pauseAt(new Date(2026,0,1,0,0,1))
  const ready=async(path='')=>{
    await page.goto(url+path)
    for(let i=0;i<100&&await page.isVisible('#load');i++)await page.clock.runFor(96)
    assert.equal(await page.isVisible('#load'),false)
  }
  const shot=async label=>{
    const path=join(tmpdir(),'aw-'+label+'.png')
    await page.screenshot({path})
    console.log(path)
  }
  const noGates=async()=>{
    assert.equal(await page.locator('#portals .destination').count(),0)
    assert.equal(await page.isVisible('#overlay'),false)
  }
  await ready()
  await noGates()
  assert.equal(await page.textContent('#goal'),'Reach Eclipse Square')
  await shot('first-light')
  await page.keyboard.down('w')
  await page.clock.runFor(528)
  await shot('comet')
  await page.clock.runFor(528)
  await page.keyboard.up('w')
  await noGates()
  assert.match(await page.textContent('#goal'),/patrol/)
  await page.keyboard.down('j')
  for(let i=0;i<30&&await page.getAttribute('#blade','data-id')!=='ember';i++)await page.clock.runFor(320)
  await page.keyboard.up('j')
  assert.equal(await page.getAttribute('#blade','data-id'),'ember')
  assert(await page.isVisible('[data-action=burst].ready'))
  await noGates()
  assert(files.includes(FOLEY_URL))
  assert(files.includes('/mix/terminus.mp3'))
  assert(!files.some(s=>s.includes('/audio/')))
  const clips=await page.evaluate(()=>window.clips)
  assert(clips.some(c=>c.loop&&Math.abs(c.duration-101.053)<.1),'Opening music missing')
  for(const name of ['rain','arrival','step','swing1','hit','kill','equip']){
    assert(clips.some(c=>c.offset===FOLEY[name][0]),name+' recording missing')
  }
  console.log('Checked opening track, comet, footsteps, rain and combat playback',files,clips.length)
  await page.keyboard.press('Escape')
  await page.clock.runFor(400)
  assert.match(await page.textContent('.now-playing'),/Terminus.*Scott Buckley/)
  await shot('now-playing')
  const save=new Campaign(1,undefined,{cleared:[1],checkpoint:1}).save()
  await page.evaluate(([key,save])=>localStorage.setItem(key,JSON.stringify({save})),[slot,save])
  await page.setViewportSize({width:390,height:844})
  await ready('?prologue')
  await noGates()
  await page.keyboard.down('w')
  await page.clock.runFor(528)
  await shot('comet-mobile')
  await page.keyboard.up('w')
  await ready()
  assert.equal(await page.locator('[data-to="1"]').count(),1)
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).save.checkpoint,slot),1)
  assert.deepEqual(issues,[])
  console.log('Opening, first reward, sound credits, replay and returning player checks passed')
}finally{
  await browser.close()
  await server?.close()
}
