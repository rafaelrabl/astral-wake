import {chromium} from 'playwright-core'
import {build} from 'vite'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {FOLEY_URL,FOLEY} from '../src/foley.js'
import {tracks} from '../src/score.js'
// Exercise the actual public mixer and recordings in Chrome, scheduling cues
// against the audio clock without recording the system or using a microphone.
const [{output}]=await build({configFile:false,logLevel:'error',
  build:{write:false,target:'esnext',lib:{name:'sound',entry:'src/audio.js',formats:['iife']}}})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const expected=new Set([FOLEY_URL,...tracks.map(t=>'/mix/'+t+'.mp3')]),loaded=new Set()
  await page.route('https://audio.test/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:'<title>Mix</title>'})
    if(!expected.has(path))return route.abort()
    loaded.add(path)
    return route.fulfill({path:'public'+path,contentType:'audio/mpeg'})
  })
  await page.goto('https://audio.test/')
  await page.evaluate(async({url,cues})=>{
    const decoder=new OfflineAudioContext(2,1,32000)
    const bank=await decoder.decodeAudioData(await (await fetch(url)).arrayBuffer())
    const pcm=bank.getChannelData(0)
    for(const [name,[start,duration,gain]] of Object.entries(cues)){
      if(start+duration>bank.duration+.001)throw Error('Missing audio for '+name)
      let peak=0
      for(let i=Math.ceil(start*32000);i<(start+duration)*32000;i++)peak=Math.max(peak,Math.abs(pcm[i]*gain))
      if(!(peak>.002&&peak<1))throw Error(name+' at peak '+peak)
    }
  },{url:FOLEY_URL,cues:FOLEY})
  await page.addScriptTag({content:output[0].code})
  const result=await page.evaluate(async()=>{
    const hz=44100
    const render=new OfflineAudioContext(2,hz*25,hz)
    const ticks=[]
    window.setInterval=f=>ticks.push(f)
    window.AudioContext=function(){return render}
    const audio=window.sound.createAudio()
    await audio.ready
    await audio.unlock()
    const events={
      0:'arrival',5:'step',9:'step',14:()=>{audio.play('spawn');return audio.setBattle(true)},16:'step',20:'step',25:'swing1',28:'hit',32:'swing2',34:'heavy',37:'kill',40:()=>audio.setBattle(false),47:'approach',56:'portal',
      63:()=>audio.setRealm(1),92:'jump',105:'land',
      128:()=>{audio.play('spawn');return audio.setBattle(true)},
      151:'swing1',154:'hit',157:'swing2',160:'hit',163:'swing3',166:'hit',169:'swing4',173:'heavy',
      181:'dodge',189:'cast',197:'kill',215:'perfect',226:'burst',240:'shield',
      252:()=>audio.setBattle(true,true),287:()=>{audio.play('spawn');return audio.eclipse()},306:'quake',341:'victory',
      342:()=>audio.setBattle(false,false,true),379:()=>audio.setMuted(true),395:()=>audio.setMuted(false)
    }
    const step=i=>render.suspend(.06*i).then(async()=>{
      const f=events[i]
      if(typeof f==='function')await f()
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
  assert.equal(loaded.size,6)
  // Measure each musical transition with the effects muted. Bring every
  // effect back at full volume for a deliberate pile-up during the finale.
  const stages=await page.evaluate(async()=>{
    const rate=32000,seconds=15
    const render=new OfflineAudioContext(2,rate*seconds*6,rate)
    window.AudioContext=function(){return render}
    const audio=window.sound.createAudio()
    await audio.ready
    audio.level('music',1)
    audio.level('effects',0)
    await audio.unlock()
    const at=(s,fn)=>render.suspend(s).then(async()=>{await fn();render.resume()})
    for(let i=0;i<6;i++){
      const start=i*seconds
      at(start,()=>{audio.level('effects',0);return audio.setRealm(i)})
      at(start+3,()=>audio.setBattle(true))
      at(start+6,()=>audio.setBattle(true,true))
      at(start+9,()=>audio.eclipse())
      at(start+12,()=>{
        audio.level('effects',1)
        for(const sound of ['burst','quake','heavy','hurt','kill','shield','swing4','cast'])audio.play(sound)
      })
    }
    const pcm=await render.startRendering()
    const meter=(a,b)=>{
      let sum=0,peak=0,n=0
      for(let i=0;i<2;i++){
        const samples=pcm.getChannelData(i)
        for(let j=Math.round(a*rate);j<Math.round(b*rate);j++){
          sum+=samples[j]**2;peak=Math.max(peak,Math.abs(samples[j]));n++
        }
      }
      return {db:Math.round(100*Math.log10(sum/n))/10,peak}
    }
    return Array.from({length:6},(_,realm)=>{
      const t=realm*seconds
      const db=a=>meter(t+a+1.35,t+a+2.95).db
      return {realm,field:db(0),battle:db(3),boss:db(6),eclipse:db(9),
        dip:meter(t+9.16,t+9.39).db,peak:meter(t,t+seconds).peak}
    })
  })
  console.table(stages)
  for(const s of stages){
    assert(s.battle>s.field,'Expected combat swell in '+s.realm)
    assert(s.boss>s.battle&&s.eclipse>s.boss,'Expected guardian escalation in '+s.realm)
    assert(s.eclipse>s.dip+4,'Expected a break before the eclipse accent in '+s.realm)
    assert(s.peak>0&&s.peak<.95,'Output should retain headroom in '+s.realm)
  }
  // Isolate the warning in a dry realm. No animation frames or intervals
  // run during this render, so a frame-driven heartbeat cannot pass.
  const pulse=await page.evaluate(async()=>{
    const rate=32000,render=new OfflineAudioContext(2,rate*6,rate)
    window.AudioContext=function(){return render}
    const audio=window.sound.createAudio()
    audio.level('music',0)
    audio.level('effects',1)
    audio.setRealm(2)
    audio.critical(1) // The warning may arrive before the bank finishes.
    await audio.ready
    await audio.unlock()
    const at=(t,f)=>render.suspend(t).then(()=>{f();render.resume()})
    at(1.88,()=>audio.critical(2))
    at(3.24,()=>audio.critical(0))
    at(3.7,()=>audio.critical(2))
    at(3.76,()=>audio.setMuted(true))
    at(3.94,()=>audio.critical(2))
    at(4.09,()=>audio.setMuted(false))
    at(4.51,()=>audio.critical(1))
    at(4.59,()=>audio.level('effects',0))
    at(4.75,()=>audio.critical(1))
    at(4.89,()=>audio.level('effects',1))
    at(5.41,()=>audio.critical(1))
    const pcm=(await render.startRendering()).getChannelData(0)
    const peak=(a,b)=>pcm.subarray(a*rate,b*rate).reduce((p,v)=>Math.max(p,Math.abs(v)),0)
    return {
      beat:[0,.23,.94,1.17,1.89,2.05,2.55,3.19,3.7,4.52,5.42].map(t=>peak(t,t+.09)),
      rest:[peak(.48,.92),peak(2.26,2.5),peak(3.31,3.69),peak(3.86,4.5),peak(4.71,5.4)]
    }
  })
  assert(pulse.beat.every(p=>p>.055&&p<.65),'Missing or excessive heartbeat '+pulse.beat)
  assert(pulse.rest.every(p=>p<.001),'Warning persisted between beats or after reset '+pulse.rest)
  console.log('Heartbeat pairs, acceleration, recovery, mute, effects volume and restart passed.')
  assert.equal(loaded.size,expected.size)
  assert.deepEqual(errors,[])
  assert(result.stats.every((st,i)=>st.peak<1&&(i===5?st.dB<-70:st.dB>-55)))
}finally{await browser.close()}
