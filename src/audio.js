import {assetUrl,hasSamples} from './assets.js'
import {createSoundscape} from './soundscape.js'
import {createScore} from './score.js'

const cooldowns={hit:.062,heavy:.083,kill:.12,spawn:.28,select:.066,pickup:.086,
  hurt:.125,step:.122,approach:3,land:.18,danger:.6,shield:.17,quake:.27}
const accents={portal:.45,burst:.55,heavy:.19,hurt:.2,victory:.5,defeat:.47}
// Only the owner's optional edition layers in the mixed studio recordings.
const levels={swing1:.45,swing2:.4,swing3:.47,swing4:.52,hit:.52,kill:.43,cast:.5,
  dodge:.37,jump:.22,hurt:.43,pickup:.22,upgrade:.28,spawn:.4,victory:.47,defeat:.49,
  step:.23,land:.39,approach:.34,portal:.62,burst:.55,perfect:.38,shield:.41}

export function createAudio(){
  let ctx,master,music,impact,effects,score,ambience,rain,timer
  let muted=false,realm=0,battle=false,boss=false
  const samples=new Map(),last=new Map()
  const mix={music:.86,effects:.88}
  try{
    for(const id in mix){
      const value=localStorage.getItem('aw-'+id)
      if(value!==null&&Number(value)>=0&&Number(value)<=1)mix[id]=Number(value)
    }
  }catch{}
  function level(id,v){
    if(!(id in mix)||!Number.isFinite(v))return
    mix[id]=Math.max(0,Math.min(1,v))
    try{localStorage.setItem('aw-'+id,String(mix[id]))}catch{}
    if(ctx)(id==='music'?music:effects).gain.setTargetAtTime(mix[id],ctx.currentTime,.028)
  }
  function bus(target,volume){
    const node=ctx.createGain()
    node.gain.value=volume
    node.connect(target)
    return node
  }
  function weather(){
    if(rain)rain.gain.setTargetAtTime(!realm?.31:realm===1?.11:0,ctx.currentTime,.34)
  }
  async function load(name){
    try{
      const url=assetUrl('audio/'+name+'.mp3')
      if(!url)return
      const response=await fetch(url)
      if(!response.ok)return
      const buffer=await ctx.decodeAudioData(await response.arrayBuffer())
      if(name==='rain'){
        const source=ctx.createBufferSource()
        source.buffer=buffer
        source.loop=true
        rain=bus(effects,0)
        source.connect(rain)
        weather()
        source.start()
      }else samples.set(name,buffer)
    }catch{ /* The procedural mix is always present. */ }
  }
  function sequence(){
    if(ctx.state!=='running')return
    const now=ctx.currentTime
    score.update(now)
    if(!muted)ambience.weather(now)
  }
  function unlock(){
    if(!ctx){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Audio)return
      ctx=new Audio()
      const limit=ctx.createDynamicsCompressor()
      limit.threshold.value=-8
      limit.knee.value=9
      limit.ratio.value=8
      limit.attack.value=.002
      limit.release.value=.14
      limit.connect(ctx.destination)
      master=bus(limit,muted?0:.93)
      music=bus(master,mix.music)
      impact=bus(music,1)
      effects=bus(master,mix.effects)
      score=createScore(ctx,impact)
      ambience=createSoundscape(ctx,effects)
      score.setRealm(realm)
      ambience.setRealm(realm)
      score.setBattle(battle,boss)
      if(hasSamples)for(const name of ['rain',...Object.keys(levels)])load(name)
      timer=setInterval(sequence,60)
      sequence()
    }
    if(['suspended','interrupted'].includes(ctx.state))ctx.resume().catch(()=>{})
  }
  function play(name,pan=0,interval=0){
    if(!ctx||muted)return
    const now=ctx.currentTime
    if(now-(last.get(name)??-9)<(cooldowns[name]??.041))return
    last.set(name,now)
    const pitch=.966+Math.random()*.068
    const duck=accents[name]
    if(duck){
      const gain=impact.gain
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(1-duck,now,.018)
      gain.setTargetAtTime(1,now+duck*.59,.19)
    }
    ambience.play(name,now,pitch,pan,interval)
    if(hasSamples){
      const key=name==='heavy'?'hit':name
      if(samples.has(key)){
        const clip=ctx.createBufferSource(),stereo=ctx.createStereoPanner()
        clip.buffer=samples.get(key)
        clip.playbackRate.value=pitch*(name==='heavy'?.8:1)
        stereo.pan.value=pan
        clip.connect(stereo).connect(bus(effects,levels[key]))
        clip.start(now)
      }
    }
  }
  return {
    unlock,play,level,mix,
    setRealm(id){
      realm=id
      score?.setRealm(id)
      ambience?.setRealm(id)
      weather()
    },
    setBattle(active,guardian=false){
      battle=active;boss=guardian
      score?.setBattle(active,guardian)
    },
    setMuted(value){
      muted=!!value
      if(ctx)master.gain.setTargetAtTime(muted?0:.93,ctx.currentTime,.017)
    },
    dispose(){clearInterval(timer);score?.dispose();ctx?.close()}
  }
}
