import {assetUrl} from './assets.js'
import {FOLEY_URL} from './foley.js'
import {createSoundscape} from './soundscape.js'
import {createScore,musicFor} from './score.js'

const cooldowns={hit:.062,heavy:.083,kill:.12,spawn:.28,select:.066,pickup:.086,
  hurt:.125,step:.122,approach:3,land:.18,danger:.6,shield:.17,quake:.27}
const accents={portal:.32,burst:.42,heavy:.13,hurt:.16,victory:.34,defeat:.36}

async function decode(decoder,name){
  const url=assetUrl(name)
  for(let attempt=0;;attempt++){
    try{
      const response=await fetch(url)
      if(!response.ok)throw Error('Missing audio '+name)
      return await decoder.decodeAudioData(await response.arrayBuffer())
    }catch(error){
      if(attempt)throw error
      await new Promise(resolve=>setTimeout(resolve,500))
    }
  }
}

export function createAudio(){
  let ctx,master,music,impact,effects,score,ambience,timer,loadingBank
  let muted=false,realm=0,battle=false,boss=false,victory=false,eclipsed=false,disposed=false
  let warning=0
  const last=new Map(),buffers=new Map()
  const mix={music:.86,effects:.88}
  try{
    for(const id in mix){
      const value=localStorage.getItem('aw-'+id)
      if(value!==null&&Number(value)>=0&&Number(value)<=1)mix[id]=Number(value)
    }
  }catch{}
  // Decode the entrance and bank alongside the scene, without requiring
  // autoplay permission. Bound memory to two tracks plus the sound bank.
  const Decoder=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext
  const decoder=Decoder&&new Decoder(2,1,32000)
  function load(song){
    const key='mix/'+song+'.mp3'
    const request=buffers.get(song)||decode(decoder||ctx,key)
    buffers.delete(song)
    buffers.set(song,request)
    if(buffers.size>2)buffers.delete(buffers.keys().next().value)
    request.catch(()=>{if(buffers.get(song)===request)buffers.delete(song)})
    return request
  }
  function bank(){
    if(!loadingBank){
      loadingBank=decode(decoder||ctx,FOLEY_URL.slice(1))
      loadingBank.catch(()=>{loadingBank=null})
    }
    return loadingBank
  }
  const ready=decoder?Promise.allSettled([bank(),load('terminus')]):Promise.resolve()
  function critical(value){
    const next=muted||disposed||!mix.effects?0:value===2?2:value===1?1:0
    if(next===warning)return
    warning=next
    ambience?.critical(next)
  }
  function level(id,v){
    if(!(id in mix)||!Number.isFinite(v))return
    mix[id]=Math.max(0,Math.min(1,v))
    if(!mix.effects)critical(0)
    try{localStorage.setItem('aw-'+id,String(mix[id]))}catch{}
    if(ctx)(id==='music'?music:effects).gain.setTargetAtTime(mix[id],ctx.currentTime,.028)
  }
  function bus(target,volume){
    const node=ctx.createGain()
    node.gain.value=volume
    node.connect(target)
    return node
  }
  function soundtrack(){
    const stage=victory?'victory':eclipsed?'eclipse':boss?'boss':battle?'fight':'field'
    return score?.change(musicFor(realm,battle,boss,victory),stage,realm)
  }
  function installBank(data){
    if(disposed||ambience)return
    ambience=createSoundscape(ctx,effects,data)
    ambience.setRealm(realm)
    ambience.critical(warning)
  }
  function sequence(){
    if(ctx.state!=='running')return
    if(!muted)ambience?.tick(ctx.currentTime)
  }
  function unlock(){
    if(!ctx){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Audio)return
      ctx=new Audio()
      const limit=ctx.createDynamicsCompressor()
      limit.threshold.value=-6
      limit.knee.value=9
      limit.ratio.value=8
      limit.attack.value=.002
      limit.release.value=.14
      // The compressor keeps the mix musical. Catch brief coincident
      // transients from large groups only above 80% of full scale.
      const ceiling=ctx.createWaveShaper()
      ceiling.curve=Float32Array.from({length:2049},(_,i)=>{
        const x=i/1024-1
        if(Math.abs(x)<=.8)return x
        return Math.sign(x)*(.8+.17*Math.tanh((Math.abs(x)-.8)/.17))
      })
      limit.connect(ceiling).connect(ctx.destination)
      master=bus(limit,muted?0:.93)
      music=bus(master,mix.music)
      impact=bus(music,1)
      effects=bus(master,mix.effects)
      score=createScore(ctx,impact,load)
      timer=setInterval(sequence,250)
    }
    if(!ambience)bank().then(installBank,()=>{})
    if(['suspended','interrupted'].includes(ctx.state))ctx.resume().catch(()=>{})
    return soundtrack()
  }
  function play(name,pan=0,interval=0){
    if(!ctx||muted)return
    const now=ctx.currentTime
    if(now-(last.get(name)??-9)<(cooldowns[name]??.041))return
    last.set(name,now)
    // Keep repeated hits from holding the score down throughout a phase.
    const duck=(accents[name]??0)*(boss?.55:1)
    if(duck){
      const gain=impact.gain
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(1-duck,now,.018)
      gain.setTargetAtTime(1,now+duck*.59,.19)
    }
    ambience?.play(name,now,pan,interval)
  }
  return {
    unlock,play,level,mix,ready,critical,
    prepareBattle(guardian=false){
      if(ctx&&!muted)load(musicFor(realm,true,guardian))
    },
    get song(){return score?.title||musicFor(realm,battle,boss,victory)},
    setRealm(id){
      critical(0)
      realm=id
      battle=boss=victory=eclipsed=false
      ambience?.setRealm(realm)
      return soundtrack()
    },
    setBattle(active,guardian=false,won=false){
      if(won)critical(0)
      if(!guardian||!boss)eclipsed=false
      battle=active;boss=guardian;victory=won
      return soundtrack()
    },
    eclipse(){
      if(!boss||eclipsed)return
      eclipsed=true
      return soundtrack()
    },
    setMuted(value){
      muted=!!value
      if(muted)critical(0)
      if(ctx)master.gain.setTargetAtTime(muted?0:.93,ctx.currentTime,.017)
    },
    dispose(){disposed=true;critical(0);clearInterval(timer);score?.dispose();buffers.clear();ctx?.close()}
  }
}
