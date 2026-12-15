import test from 'node:test'
import assert from 'node:assert/strict'
import {statSync,readFileSync} from 'node:fs'
import {createSoundscape} from '../src/soundscape.js'
import {FOLEY_URL,FOLEY} from '../src/foley.js'
import {musicFor,tracks,createScore} from '../src/score.js'

function graph(){
  const sources=[]
  const param=()=>({
    value:0,
    setValueAtTime(v){this.value=v},
    setTargetAtTime(v){this.value=v},
    cancelScheduledValues(){},
    exponentialRampToValueAtTime(v){this.value=v},
    linearRampToValueAtTime(v){this.value=v}
  })
  const node=()=>({connect(to){this.next=to;return to}})
  const ctx={
    currentTime:0,sampleRate:48000,
    createBuffer(numberOfChannels,length,sampleRate){
      const channels=Array.from({length:numberOfChannels},()=>new Float32Array(length))
      return {numberOfChannels,length,sampleRate,getChannelData:i=>channels[i]}
    },
    createGain:()=>({...node(),gain:param()}),
    createBiquadFilter:()=>({...node(),Q:param(),frequency:param(),gain:param()}),
    createStereoPanner:()=>({...node(),pan:param()}),
    createBufferSource:()=>({...node(),context:ctx,playbackRate:param(),
      start(at,offset,duration){Object.assign(this,{at,offset,duration});sources.push(this)},
      stop(at){this.stopAt=at}})
  }
  return {ctx,destination:node(),sources}
}

test('every release cue plays a bounded slice of the recorded sound bank',()=>{
  const {ctx,destination,sources}=graph()
  const bank={}
  assert.match(FOLEY_URL,/^\/mix\/foley-[\w-]+\.mp3$/)
  assert(statSync('public'+FOLEY_URL).size>50000)
  const fx=createSoundscape(ctx,destination,bank)
  fx.setRealm(0)
  assert.equal(sources[0].loop,true)
  assert.equal(sources[0].loopStart,FOLEY.rain[0])
  assert.equal(sources[0].loopEnd,FOLEY.rain[0]+FOLEY.rain[1])
  for(const name of [
    'arrival','swing1','swing2','swing3','swing4','hit','heavy','hurt','shield','jump','dodge',
    'perfect','step','land','equip','click','select','kill','spawn','danger','quake',
    'cast','burst','pickup','upgrade','victory','defeat','portal','approach',
    'drop','thunder','surf','petal','tick','gust','ember'
  ]){
    const count=sources.length
    fx.play(name,1)
    assert.equal(sources.length,count+1,name)
    const source=sources.at(-1),[offset,duration,gain]=FOLEY[name]
    assert.equal(source.buffer,bank)
    assert.equal(source.offset,offset)
    assert.equal(source.duration,duration)
    assert(offset>=0&&duration>0&&gain>0)
  }
  const offsets=new Set()
  for(let i=0;i<4;i++){fx.play('step',2+i);offsets.add(sources.at(-1).offset)}
  assert.equal(offsets.size,4)
})
test('low health loops two recorded transients on the audio clock and restarts only after recovery',()=>{
  const {ctx,destination,sources}=graph()
  const hz=32000,bank=ctx.createBuffer(2,5*hz,hz)
  // Distinct samples at the two cue offsets catch the wrong recording,
  // a conversion at the output rate, or an accidental mono mix.
  bank.getChannelData(0)[Math.round((FOLEY.hit2[0]+.02)*hz)]=1
  bank.getChannelData(1)[Math.round((FOLEY.hit3[0]+.02)*hz)]=1
  const fx=createSoundscape(ctx,destination,bank)
  fx.critical(0)
  assert.equal(sources.length,1) // Rain only.
  ctx.currentTime=2
  for(let i=0;i<60;i++)fx.critical(1)
  assert.equal(sources.length,2)
  const voice=sources[1],loop=voice.buffer
  assert(voice.loop)
  assert.equal(voice.at,2)
  assert.equal(loop.sampleRate,hz)
  assert.equal(loop.length,.94*hz)
  assert(loop.getChannelData(0)[.02*hz]>.5)
  assert(loop.getChannelData(1)[.246*hz]>.25)
  assert.equal(loop.getChannelData(0)[.246*hz],0)
  ctx.currentTime=2.15
  fx.critical(2)
  assert(voice.playbackRate.value>1.3)
  fx.critical(1)
  assert.equal(voice.playbackRate.value,1)
  assert.equal(sources.length,2)
  fx.critical(0)
  assert(voice.stopAt>=ctx.currentTime&&voice.stopAt-ctx.currentTime<.04)
  assert.equal(voice.next.next.gain.value,0)
  ctx.currentTime=12
  fx.critical(2)
  assert.equal(sources.length,3)
  assert.equal(sources[2].buffer,loop)
  assert.equal(sources[2].at,12)
  assert(sources[2].playbackRate.value>1.3)
})
test('the opening cue runs through street fights and each world has field, battle and guardian music',()=>{
  assert.equal(musicFor(0),musicFor(0,true))
  for(let id=1;id<=5;id++)
    assert.equal(new Set([musicFor(id),musicFor(id,true),musicFor(id,true,true),musicFor(id,false,false,true)]).size,4)
  const notices=readFileSync('public/THIRD_PARTY_NOTICES.txt','utf8')
  for(const track of tracks){
    assert(statSync('public/mix/'+track+'.mp3').size>1000000)
    assert(notices.includes('/library/'+track+'/'))
  }
})
test('delayed downloads cannot replace a newer track, combat resumes past its intro',async()=>{
  const {ctx,destination,sources}=graph()
  let finish
  const score=createScore(ctx,destination,song=>song==='late'?new Promise(r=>finish=r):{duration:20})
  await score.change('field')
  assert.equal(sources.length,1)
  const loading=score.change('late')
  ctx.currentTime=4
  await score.change('battle')
  finish({duration:20})
  await loading
  assert.equal(score.title,'battle')
  assert.equal(sources.length,2)
  assert(sources[0].stopAt>4)
  ctx.currentTime=10
  await score.change('field')
  assert(sources[2].offset>4&&sources[2].offset<6)
  assert(sources[2].loop)
  score.dispose()
})
test('street battles swell without restarting Terminus and the score settles after combat',async()=>{
  const {ctx,destination,sources}=graph()
  const score=createScore(ctx,destination,()=>({duration:100}))
  await score.change('terminus','field',0)
  const bass=sources[0].next.next.gain
  const volume=sources[0].next.next.next.gain
  const opening=volume.value
  await score.change('terminus','fight',0)
  assert(volume.value>opening)
  assert(bass.value>0)
  await score.change('terminus','field',0)
  assert.equal(volume.value,opening)
  assert.equal(bass.value,0)
  assert.equal(sources.length,1)
  score.dispose()
})
test('every guardian has a distinct eclipse cue and both phases share the same recording',async()=>{
  const cues=new Set()
  for(let realm=0;realm<=5;realm++){
    const {ctx,destination,sources}=graph()
    let loads=0
    const score=createScore(ctx,destination,()=>{loads++;return {duration:100}})
    const song=musicFor(realm,true,true)
    await score.change(song,'boss',realm)
    ctx.currentTime=12
    await score.change(song,'eclipse',realm)
    await score.change(song,'eclipse',realm)
    assert.equal(loads,1)
    assert.equal(sources.length,2)
    const [opening,finale]=sources
    assert.equal(opening.buffer,finale.buffer)
    assert(finale.offset>opening.offset&&finale.offset<100)
    assert(finale.next.next.gain.value>opening.next.next.gain.value)
    assert(opening.stopAt>ctx.currentTime&&opening.stopAt<ctx.currentTime+.3)
    cues.add(song+finale.offset)
    score.dispose()
  }
  assert.equal(cues.size,6)
})
