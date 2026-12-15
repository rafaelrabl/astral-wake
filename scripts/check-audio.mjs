import {chromium} from 'playwright-core'
import {build} from 'vite'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
// Exercise the actual public mixer and sequencer in Chrome, scheduling cues
// against the audio clock without recording the system or using a microphone.
const [{output}]=await build({configFile:false,logLevel:'error',define:{__HAS_SAMPLES__:'false'},
  build:{write:false,target:'esnext',lib:{name:'sound',entry:'src/audio.js',formats:['iife']}}})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addScriptTag({content:output[0].code})
  const result=await page.evaluate(async()=>{
    const hz=44100
    const render=new OfflineAudioContext(2,hz*25,hz)
    const ticks=[]
    window.setInterval=f=>ticks.push(f)
    window.AudioContext=function(){return render}
    const audio=window.sound.createAudio()
    const events={
      0:()=>audio.unlock(),32:'step',37:'step',42:'step',47:'approach',56:'portal',
      63:()=>audio.setRealm(1),92:'jump',105:'land',
      128:()=>{audio.setBattle(true);audio.play('spawn')},
      151:'swing1',154:'hit',157:'swing2',160:'hit',163:'swing3',166:'hit',169:'swing4',173:'heavy',
      181:'dodge',189:'cast',197:'kill',215:'perfect',226:'burst',240:'shield',
      252:()=>audio.setBattle(true,true),287:'danger',306:'quake',341:'victory',
      342:()=>audio.setBattle(false),379:()=>audio.setMuted(true),395:()=>audio.setMuted(false)
    }
    const step=i=>render.suspend(.06*i).then(()=>{
      const f=events[i]
      if(typeof f==='function')f()
      else if(f)audio.play(f)
      render.resume()
      ticks.forEach(cb=>cb())
    })
    for(let i=0;i<416;i++)step(i)
    const pcm=await render.startRendering()
    const bytes=new Int16Array(pcm.length*2)
    const windows=[[0,1.8],[5,7],[9,12],[12,14],[16,20],[23.25,23.65],[24,25]]
    const stats=windows.map(([a,b])=>{
      let power=0,peak=0,n=0
      for(let c=0;c<2;c++){
        const samples=pcm.getChannelData(c)
        for(let i=Math.floor(a*hz);i<b*hz;i++){
          power+=samples[i]**2;peak=Math.max(peak,Math.abs(samples[i]));n++
        }
      }
      return {a,peak,dB:Math.round(10*Math.log10(Math.max(1e-12,power/n)))}
    })
    for(let c=0;c<2;c++){
      const channel=pcm.getChannelData(c)
      for(let i=0;i<channel.length;i++)bytes[2*i+c]=Math.max(-32767,Math.min(32767,channel[i]*32767))
    }
    const view=new Uint8Array(bytes.buffer)
    let binary=''
    for(let i=0;i<view.length;i+=32000)binary+=String.fromCharCode(...view.subarray(i,i+32000))
    return {stats,data:btoa(binary)}
  })
  const file=join(tmpdir(),'aw-mix.pcm')
  await writeFile(file,Buffer.from(result.data,'base64'))
  console.log(file,result.stats)
  assert.deepEqual(errors,[])
  assert(result.stats.every((st,i)=>st.peak<1&&(i===5?st.dB<-70:st.dB>-55)))
}finally{await browser.close()}
