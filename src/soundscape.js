import {FOLEY} from './foley.js'

const clamp=x=>Math.min(1,Math.max(-1,x))
const chimes=new Set(['portal','approach','victory','defeat','upgrade','pickup','cast','perfect','burst','petal'])
const variants={hit:3,step:4,heavy:2,cast:2,land:2,kill:2}
// Leave space for the brass downbeat under the comet and the quieter
// exploration parts under the water and weather loops.
const trim={arrival:.64,surf:.46,thunder:.78,spawn:.8,kill:.86,victory:.82,portal:.86}

// Make a short, gapless loop from two different recorded impact transients.
// The audio clock keeps both the pulse and the gap between beats steady
// through hit-stop and slow frames. No oscillators or frame timers.
function heartbeat(bank,ctx){
  const rate=bank.sampleRate
  const loop=ctx.createBuffer(bank.numberOfChannels,Math.round(rate*.94),rate)
  for(let c=0;c<bank.numberOfChannels;c++){
    const raw=bank.getChannelData(c),out=loop.getChannelData(c)
    function beat(cue,at,duration,level){
      const start=Math.round(cue[0]*rate),offset=Math.round(at*rate)
      const n=Math.round(duration*rate)
      for(let i=0;i<n;i++){
        const attack=Math.min(1,i/(.012*rate))
        const decay=Math.min(1,(n-i-1)/(.126*rate))
        out[offset+i]=raw[start+i]*level*attack*decay*decay
      }
    }
    beat(FOLEY.hit2,0,.187,.55)
    beat(FOLEY.hit3,.226,.159,.3)
  }
  return loop
}

// The foley bank is one gapless MP3. All offsets are seconds in the decoded
// recording. BufferSource.start() takes its duration before rate conversion.
export function createSoundscape(ctx,destination,bank){
  const [offset,length,volume]=FOLEY.rain
  const rain=ctx.createBufferSource(),weather=ctx.createGain()
  rain.buffer=bank
  rain.loop=true
  rain.loopStart=offset;rain.loopEnd=offset+length
  weather.gain.value=0
  rain.connect(weather).connect(destination)
  rain.start(ctx.currentTime,offset)
  let realm=0,accent,storm,foot=1
  let pulse,voice,warning=0
  const count={}
  function critical(level){
    if(level===warning)return
    warning=level
    const now=ctx.currentTime
    if(!level){
      if(voice){
        voice.gain.setTargetAtTime(0,now,.005)
        voice.source.stop(now+.03)
        voice=null
      }
      return
    }
    const speed=level===2?1.46:1,volume=level===2?1.12:1
    if(!voice){
      pulse??=heartbeat(bank,ctx)
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
      source.buffer=pulse
      source.loop=true
      filter.type='lowpass'
      filter.frequency.value=265
      filter.Q.value=-2
      source.connect(filter).connect(gain).connect(destination)
      voice={source,gain:gain.gain}
      source.playbackRate.value=speed
      gain.gain.value=volume
      source.start(now)
      return
    }
    // Keep the current beat intact when the player crosses a threshold.
    voice.source.playbackRate.setTargetAtTime(speed,now,.06)
    voice.gain.setTargetAtTime(volume,now,.04)
  }
  function setRealm(id){
    realm=id
    const now=ctx.currentTime
    accent=now+1.5;storm=now+7
    weather.gain.setTargetAtTime(volume*([1,.38,0,0,.14,0][id]),now,.42)
  }
  function play(name,now,pan=0,interval=0){
    const take=variants[name]?(count[name]=((count[name]||0)%variants[name])+1):1
    const cue=FOLEY[take===1?name:name+take]||FOLEY[name]
    if(!cue)return
    const [start,duration,volume]=cue
    const clip=ctx.createBufferSource(),stereo=ctx.createStereoPanner(),gain=ctx.createGain()
    clip.buffer=bank
    gain.gain.value=volume*(trim[name]??1)
    const shoe=name==='step'||name==='land'
    const shift=chimes.has(name)?[0,-2,3,-3,1,-5][realm]+interval:0
    clip.playbackRate.value=name==='arrival'?1:2**(shift/12)*(1+(Math.random()-.5)*(shoe?.19:.075))
    if(name.startsWith('swing')||name==='dodge'||name==='portal'){
      const side=Number(name.at(-1))%2?-1:1
      stereo.pan.setValueAtTime(clamp(pan+side*.52),now)
      stereo.pan.linearRampToValueAtTime(clamp(pan-side*.43),now+.146)
      stereo.pan.linearRampToValueAtTime(clamp(pan),now+.34)
    }else{
      if(name==='step'){foot=-foot;pan+=foot*.14}
      stereo.pan.value=clamp(pan)
    }
    clip.connect(stereo).connect(gain).connect(destination)
    clip.start(now,start,duration)
  }
  function tick(now){
    if(now>=accent){
      play(['drop','surf','petal','tick','gust','ember'][realm],now,Math.random()*1.8-.9)
      accent=now+[1,3.8,4,1,3.2,1.3][realm]+Math.random()*[1.4,3,7,0,3.2,2][realm]
    }
    if(!realm&&now>=storm){
      play('thunder',now,Math.random()-.5)
      storm=now+18+Math.random()*27
    }
  }
  return {play,tick,setRealm,critical}
}
