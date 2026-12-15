// Excerpts by Scott Buckley, CC BY 4.0. Sources and edit points are in the
// third-party notices shipped with both editions. Each loop has a baked seam.
const field=['terminus','i-walk-with-ghosts','hiraeth','pathfinder','penumbra','i-walk-with-ghosts']
const fight=['terminus','into-the-wilds','pathfinder','terminus','into-the-wilds','terminus']
const guardian=['goliath','goliath','terminus','into-the-wilds','pathfinder','goliath']
export const tracks=[...new Set([...field,...fight,...guardian,'born-of-the-sky'])]
export function musicFor(realm,battle,boss,victory){
  if(victory)return 'born-of-the-sky'
  return (boss?guardian:battle?fight:field)[realm]
}

// Resume each performance where the last encounter left it. One live source
// plus its fading predecessor, even when a short fight ends during a download.
export function createScore(ctx,destination,load){
  const offsets=new Map()
  let current,wanted,disposed=false,request=0
  async function change(song){
    if(disposed||wanted===song)return
    wanted=song
    const version=++request
    if(current?.song===song)return
    let buffer
    try{buffer=await load(song)}catch{
      if(request===version)wanted=null
      return
    }
    if(disposed||version!==request)return
    const now=ctx.currentTime
    const fade=current?(song==='goliath'?.66:1.28):.15
    if(current){
      const {gain,source,start,offset,song:title}=current
      offsets.set(title,(offset+now-start+fade)%source.buffer.duration)
      const level=gain.gain
      const value=level.value
      level.cancelScheduledValues(now)
      level.setValueAtTime(value,now)
      level.linearRampToValueAtTime(0,now+fade)
      source.stop(now+fade)
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    const offset=offsets.get(song)??0
    source.buffer=buffer
    source.loop=true
    gain.gain.setValueAtTime(0,now)
    gain.gain.linearRampToValueAtTime(1,now+fade)
    source.connect(gain).connect(destination)
    source.start(now,offset)
    current={source,gain,start:now,offset,song}
  }
  return {
    change,
    get title(){return current?.song||wanted},
    dispose(){disposed=true;current?.source.stop()}
  }
}
