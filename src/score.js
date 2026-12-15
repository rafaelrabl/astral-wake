// Excerpts by Scott Buckley, CC BY 4.0. Sources and edit points are in the
// third-party notices shipped with both editions. Each loop has a baked seam.
const field=['terminus','i-walk-with-ghosts','hiraeth','pathfinder','penumbra','i-walk-with-ghosts']
const fight=['terminus','into-the-wilds','pathfinder','terminus','into-the-wilds','terminus']
// Seconds in the decoded loops. Each pair marks two orchestral downbeats.
// The lead-in plays under the spawn or transformation, so the accents arrive
// when the guardian becomes visible and when the eclipse fills the screen.
const guardian=[
  ['goliath',3.96,78.625],
  ['goliath',11.625,41.29],
  ['terminus',27.08,81.87],
  ['into-the-wilds',32.32,78.53],
  ['pathfinder',60.485,82.095],
  ['goliath',27.96,97.29]
]
const firstFight=[0,19.83,51.35,26.59,77.99,44.60]
// Rise and crossfade in seconds, low-pass cutoff in Hz, bass shelf in dB.
const dynamics={
  fight:{rise:.48,fade:.50,level:1.14,cutoff:3400,bass:1,pickup:.45},
  boss:{rise:.58,fade:.35,level:1.34,cutoff:920,bass:1.8,pickup:.32},
  eclipse:{rise:.85,fade:.16,level:1.52,cutoff:370,bass:2.45,pickup:.20}
}
export const tracks=[...new Set([...field,...fight,...guardian.map(g=>g[0]),'born-of-the-sky'])]
export function musicFor(realm,battle,boss,victory){
  if(victory)return 'born-of-the-sky'
  return boss?guardian[realm][0]:(battle?fight:field)[realm]
}

// Use the music clock for all ramps. Frames may stall during the boss's
// transformation, or freeze for hit effects while the score keeps playing.
function hold(param,now){
  const value=param.value
  param.cancelScheduledValues(now)
  param.setValueAtTime(value,now)
}
function swell(voice,stage,realm,now,first){
  const {gain,tone,bass}=voice
  const bright=Math.min(19500,voice.source.context.sampleRate*.48)
  for(const param of [gain,tone,bass])hold(param,now)
  if(dynamics[stage]){
    const cue=dynamics[stage]
    const {rise,level}=cue
    // Leave space under the warning, then open the full orchestra. Use a
    // shallower lift for street fights so the entrance theme keeps its beat.
    tone.exponentialRampToValueAtTime(cue.cutoff,now+.07)
    tone.exponentialRampToValueAtTime(bright,now+rise)
    bass.linearRampToValueAtTime(cue.bass,now+rise)
    const pickup=stage==='fight'&&!realm?.76:cue.pickup
    gain.linearRampToValueAtTime(pickup,now+rise*.33)
    gain.linearRampToValueAtTime(level*1.12,now+rise)
    gain.linearRampToValueAtTime(level,now+rise+1.6)
  }else{
    const rise=first?.15:1.28
    const level=stage==='victory'?1:realm?.69:.88
    tone.exponentialRampToValueAtTime(stage==='field'&&realm?10500:bright,now+rise)
    bass.linearRampToValueAtTime(0,now+rise)
    gain.linearRampToValueAtTime(level,now+rise)
  }
}

// Resume exploration and normal battles between encounters. Boss phases
// always start on the scored pickup, including a retry after a defeat.
export function createScore(ctx,destination,load){
  const offsets=new Map()
  let current,wanted,disposed=false
  async function change(song,stage='field',realm=0){
    if(disposed||wanted?.song===song&&wanted.stage===stage&&wanted.realm===realm)return
    const request=wanted={song,stage,realm}
    const boss=stage==='boss',phase=stage==='eclipse'
    const same=current?.song===song
    if(same&&!phase&&!boss){
      if(current.stage!==stage||current.realm!==realm)swell(current,stage,realm,ctx.currentTime,false)
      Object.assign(current,request)
      return
    }
    let buffer
    try{buffer=same?current.source.buffer:await load(song)}catch{
      if(wanted===request)wanted=null
      return
    }
    if(disposed||wanted!==request)return
    const now=ctx.currentTime
    const fade=dynamics[stage]?.fade??1.15
    if(current){
      const {gain,source,start,offset,key}=current
      offsets.set(key,(offset+now-start+fade)%source.buffer.duration)
      hold(gain,now)
      gain.linearRampToValueAtTime(0,now+fade)
      source.stop(now+fade)
    }
    const source=ctx.createBufferSource(),volume=ctx.createGain()
    const filter=ctx.createBiquadFilter(),low=ctx.createBiquadFilter()
    filter.type='lowpass'
    filter.frequency.value=Math.min(19500,ctx.sampleRate*.48)
    filter.Q.value=-3
    low.type='lowshelf'
    low.frequency.value=155
    const key=realm+'-'+stage+'-'+song
    const offset=phase||boss?guardian[realm][phase?2:1]-dynamics[stage].rise:
      offsets.get(key)??(stage==='fight'?firstFight[realm]:0)
    source.buffer=buffer
    source.loop=true
    volume.gain.value=0
    source.connect(filter).connect(low).connect(volume).connect(destination)
    const voice={...request,key,source,start:now,offset,gain:volume.gain,tone:filter.frequency,bass:low.gain}
    swell(voice,stage,realm,now,!current)
    source.start(now,offset)
    current=voice
  }
  return {
    change,
    get title(){return current?.song||wanted?.song},
    dispose(){disposed=true;current?.source.stop()}
  }
}
