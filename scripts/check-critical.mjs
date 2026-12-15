import {chromium} from 'playwright-core'
import {createServer,preview} from 'vite'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

const dev=process.argv.includes('--dev'),live=process.argv.includes('--live')
assert(!(dev&&live),'Choose either --dev or --live')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
let server
try{
  if(dev){
    server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
    await server.listen()
  }else if(!live)server=await preview({preview:{host:'127.0.0.1',port:0}})
  const url=live?'https://astral-wake.vercel.app/':server.resolvedUrls.local[0]
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const issues=[]
  page.on('pageerror',err=>issues.push(err.message))
  const read=()=>page.evaluate(()=>({
    hp:Number(document.querySelector('#health').textContent),
    label:document.querySelector('#vitals .numbers b').textContent,
    warning:document.querySelector('#vitals').getAttribute('data-critical'),
    defeated:!!document.querySelector('#overlay:not([hidden]) #menu[data-screen="defeat"]')
  }))
  const healthy={hp:100,label:'HP',warning:null,defeated:false}
  await page.clock.install({time:new Date(2026,0,1)})
  await page.clock.pauseAt(new Date(2026,0,1,0,0,1))
  await page.goto(url)
  for(let i=0;i<100&&await page.isVisible('#load');i++)await page.clock.runFor(96)
  assert.equal(await page.isVisible('#load'),false)
  assert.deepEqual(await read(),healthy)
  await page.keyboard.down('w')
  await page.clock.runFor(1056)
  await page.keyboard.up('w')
  assert.match(await page.textContent('#goal'),/patrol/)

  // Sample every simulated frame, even when a hit skips a warning tier.
  const seen=new Set()
  let state,shot
  for(let i=0;i<700;i++){
    await page.clock.fastForward(64)
    state=await read()
    const {hp,warning}=state
    assert.equal(warning,hp<=0||hp>25?null:hp<=12.5?'2':'1','Warning at '+hp+' HP')
    assert.equal(state.label,warning?'LOW HP':'HP')
    if(warning&&!seen.has(warning)){
      seen.add(warning)
      shot=i+8 // Let the hit flash fade before capturing the portrait.
    }
    if(i===shot){
      const path=join(tmpdir(),'aw-critical-'+warning+'.png')
      await page.screenshot({path})
      console.log(hp+' HP',path)
    }
    if(state.defeated)break
  }
  assert.deepEqual(state,{hp:0,label:'HP',warning:null,defeated:true})
  assert.deepEqual([...seen],['1','2'])
  await page.clock.resume()
  await page.locator('#menu [data-op="restart"]').click()
  await page.waitForSelector('#overlay',{state:'hidden'})
  await page.waitForFunction(()=>document.querySelector('#health').textContent==='100')
  assert.deepEqual(await read(),healthy)
  assert.deepEqual(issues,[])
  console.log('Both critical health warnings, defeat and district retry passed')
}finally{
  await browser.close()
  await server?.close()
}
