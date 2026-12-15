import test from 'node:test'
import assert from 'node:assert/strict'
import {statSync,readFileSync} from 'node:fs'
import {createSoundscape} from '../src/soundscape.js'
import {FOLEY_URL,FOLEY} from '../src/foley.js'
import {musicFor,tracks,createScore} from '../src/score.js'

function graph(){
  const sources=[]
  const param=()=>({
    setValueAtTime(v){this.value=v},
    setTargetAtTime(v){this.value=v},
    cancelScheduledValues(){},
    linearRampToValueAtTime(v){this.value=v}
  })
  const node=()=>({connect(to){return to}})
  const ctx={
    currentTime:0,
    createGain:()=>({...node(),gain:param()}),
    createStereoPanner:()=>({...node(),pan:param()}),
    createBufferSource:()=>({...node(),playbackRate:param(),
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
