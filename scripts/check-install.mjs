import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium} from 'playwright-core'

// Run after "npm run build" or with --live. Use a fresh browser
// profile and a new tab for each launch so in-memory game state cannot mask a
// missing offline response.
const live=process.argv.includes('--live')
const server=live?null:await preview({preview:{host:'127.0.0.1',port:0}})
const url=live?'https://astral-wake.vercel.app/':server.resolvedUrls.local[0]
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
  const context=await browser.newContext({viewport:{width:960,height:600}})
  const issues=[]
  let downloads=0
  context.on('request',req=>{
    if(req.url()===url+'Astral-Wake.html')downloads++
  })
  async function launch(offline){
    await context.setOffline(offline)
    const page=await context.newPage()
    page.on('pageerror',e=>issues.push(e.message))
    if(offline)page.on('request',req=>{
      if(!req.isNavigationRequest()&&/^https?:/.test(req.url()))issues.push(req.url())
    })
    const res=await page.goto(url)
    assert.ok(res.ok())
    await page.waitForSelector('#load',{state:'hidden'})
    assert.equal(await page.evaluate(()=>!!globalThis.__GAME_FILES__),offline)
    if(offline){
      assert.equal(res.fromServiceWorker(),true)
      assert.equal(await page.locator('link[rel=manifest]').count(),0)
      const clips=await page.evaluate(async()=>{
        const files=Object.entries(globalThis.__GAME_FILES__).filter(([name])=>name.endsWith('.mp3'))
        const decoder=new OfflineAudioContext(1,1,8000)
        for(const [name,src] of files){
          if(!name.startsWith('mix/')||!src.startsWith('data:audio/mpeg;base64,'))throw Error('Unexpected audio source '+name)
          const sample=await decoder.decodeAudioData(await (await fetch(src)).arrayBuffer())
          if(!(sample.duration>0))throw Error('Empty recording '+name)
        }
        return files.map(([name])=>name)
      })
      assert(clips.some(n=>n.startsWith('mix/foley-')))
      assert(clips.some(n=>!n.startsWith('mix/foley-')))
      await page.keyboard.press('Escape')
      await page.waitForSelector('[data-op="resume"]')
    }
    return page
  }
  const page=await launch(false)
  await page.waitForSelector('link[rel=manifest]',{state:'attached'})
  await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:90000})
  const keys=await page.evaluate(async()=>{
    const cache=await caches.open('astral-wake-offline-v1')
    return (await cache.keys()).map(req=>new URL(req.url).pathname)
  })
  assert.deepEqual(keys,['/Astral-Wake.html'])
  const manifest=await page.evaluate(async()=>{
    const data=await (await fetch(document.querySelector('link[rel=manifest]').href)).json()
    for(const icon of data.icons){
      const img=new Image()
      img.src=icon.src
      await img.decode()
      if(icon.sizes!==img.width+'x'+img.height)throw Error('Incorrect icon size')
    }
    return data
  })
  assert.equal(manifest.display,'standalone')
  assert.equal(manifest.start_url,'/')
  assert.equal(downloads,1,'Expected one standalone download on first launch')
  await page.close()
  await (await launch(true)).close()
  const returned=await launch(false)
  await returned.evaluate(()=>navigator.serviceWorker.ready.then(worker=>worker.update()).then(()=>true))
  assert.equal(downloads,1,'Duplicate standalone download on a repeat visit')
  await returned.close()
  assert.deepEqual(issues,[])
  console.log('Manifest, icons, offline launch, embedded audio decoding, pause and network-first relaunch passed')
}finally{
  await browser?.close()
  await server?.close()
}
