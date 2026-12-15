// The last train. A five-note call in the piano keeps turning up in the
// answering phrases, finally played in the low brass under the guardian.
const chords={
  d:[38,45,50,53,57,64], b:[34,41,50,53,57,62], f:[29,41,48,53,57,64],
  c:[36,43,48,52,55,62], g:[31,43,50,53,58,62], a:[33,40,49,55,57,64],
  e:[40,43,48,52,55,60], m:[33,40,48,52,57,60], h:[33,41,48,53,57,60],
  l:[29,41,50,53,57,62], s:[33,40,50,52,57,62], x:[39,46,51,55,58,62],
  j:[38,46,50,53,58,65], v:[36,43,50,53,55,62],
}
// Each phrase is a chord followed by pairs of duration (eighths) and MIDI
// pitch. A rest leaves room for the previous line to ring out in the hall.
const phrases=[
  [ // Lanterns
    ['d',3,81,1,77,2,76,1,77,1,74],['b',5,72,1,0,1,69,1,70],
    ['h',3,72,1,69,2,65,2,72],['c',4,74,1,72,1,0,1,76,1,79],
    ['g',3,82,1,81,2,79,2,74],['l',3,77,1,76,2,74,1,69,1,72],
    ['b',2,74,2,77,3,81,1,77],['a',4,76,1,0,1,69,1,73,1,76],
  ],
  [ // A name in the tide
    ['j',1,0,1,65,1,69,1,72,3,74,1,76],['d',4,77,2,76,2,69],
    ['g',3,70,1,69,2,67,2,74],['m',5,72,1,0,1,64,1,65],
    ['b',3,69,1,65,3,62,1,69],['c',2,67,1,64,1,65,2,67,2,72],
    ['s',2,74,1,76,1,74,3,69,1,65],['a',4,64,2,61,2,0],
  ],
  [ // Paper birds
    ['f',2,77,1,79,1,81,3,84,1,79],['e',3,79,1,76,2,74,2,72],
    ['d',3,77,1,76,1,74,1,77,2,81],['m',4,76,2,0,1,72,1,69],
    ['b',3,70,1,72,2,74,2,77],['h',2,76,1,72,1,69,2,72,2,77],
    ['g',1,79,1,77,2,74,2,70,2,74],['c',4,72,2,67,2,0],
  ],
  [ // The watch
    ['g',3,74,1,70,2,69,2,67],['c',1,0,1,67,1,72,1,74,2,76,2,79],
    ['f',3,77,1,72,1,69,1,72,2,76],['b',3,74,1,72,2,70,2,65],
    ['x',3,67,1,70,3,74,1,77],['j',1,77,1,74,2,70,1,69,1,70,2,74],
    ['s',2,76,2,74,1,69,1,74,2,76],['a',4,73,2,69,2,0],
  ],
  [ // Across the sun
    ['d',2,74,1,69,1,74,1,76,2,77,1,81],['x',3,79,1,74,3,70,1,74],
    ['d',2,77,1,76,1,74,2,69,2,65],['a',3,64,1,69,1,73,1,76,2,81],
    ['b',3,82,1,81,2,77,2,74],['g',3,79,1,77,2,74,2,70],
    ['x',1,67,1,70,2,75,1,79,1,82,2,86],['a',3,85,1,81,2,76,2,73],
  ],
  [ // Snowblind
    ['l',2,76,1,77,1,81,4,74],['g',1,0,1,69,2,70,2,65,2,62],
    ['v',3,67,1,65,2,62,2,60],['f',4,64,2,65,2,0],
    ['j',1,65,2,70,1,69,1,65,1,69,2,74],['x',4,75,2,74,2,70],
    ['g',2,69,1,70,1,74,3,77,1,74],['a',4,73,4,0],
  ],
]
const worlds=[
  // transposition, tempo, order, quiet accompaniment
  [0,87,'012031','01324543'],
  [-2,77,'130120','01-234-2'],
  [3,96,'220132','02453425'],
  [-3,105,'302310','02134253'],
  [1,74,'513520','0-31-5-3'],
  [-5,93,'430410','01354532'],
]
const rate=22050
const speed=n=>2**(n/12)

// Bake a little instrument bank once on the first gesture. Each voice is
// then a single pitched buffer with an articulation envelope, including the
// full divisi strings. No requests and no running oscillator per harmonic.
function orchestra(ctx){
  let seed=227
  const noise=()=>((seed=Math.imul(seed,16807)>>>0)/2147483648-1)
  function instrument(root,seconds,draw){
    const buffer=ctx.createBuffer(1,Math.ceil(rate*seconds),rate)
    const data=buffer.getChannelData(0)
    const w=2*Math.PI*440*speed(root-69)/rate
    draw(data,w)
    let peak=.001
    for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]))
    for(let i=0;i<data.length;i++)data[i]*=Math.min(1,(data.length-i)/1200)/peak
    return {root,buffer}
  }
  function piano(root){
    // Split unisons, inharmonic upper partials, short hammer noise and a
    // longer decay in the bass. The treble darkens as the note rings.
    return instrument(root,root<50?4:3,(data,w)=>{
      for(let h=1;h<=15;h++){
        const f=w*h*Math.sqrt(1+.00017*h*h)
        if(f>2.65)break
        const loss=Math.exp(-(.64+root*.007+h*h*.204)/rate)
        let a=[0,1,.42,.25,.123,.054,.029,.064][h]||.017
        if(root>60&&h>1)a*=.53
        const delta=.00141*f
        const phase=2.7*noise()
        for(let i=0;i<data.length&&a>.0002;i++,a*=loss)
          data[i]+=a*(Math.sin(f*i+phase)+.61*Math.sin((f+delta)*i+phase))
      }
      let tap=0
      for(let i=0;i<2000;i++){
        tap+=.22*(noise()-tap)
        data[i]=data[i]*Math.min(1,i/130)+.31*tap*(1-i/2000)**7
      }
    })
  }
  function section(root,parts,count){
    const table=new Float32Array(4096)
    for(let h=1;h<=parts.length;h++)for(let i=0;i<4096;i++)
      table[i]+=parts[h-1]*Math.sin(i*h*Math.PI/2048)
    return instrument(root,6,(data,w)=>{
      for(let voice=0;voice<count;voice++){
        const f=w*2048/Math.PI*speed(.125*(voice*2/(count-1)-1))
        let phase=noise()*4096
        const bow=4.8+noise()*.8,breath=2.2+noise()
        for(let start=0;start<data.length;start+=64){
          const t=start/rate
          const v=f*(1+.0029*Math.sin(t*6.28*bow+voice))
          const strength=.81+.19*Math.sin(t*6.28*breath+voice)
          for(let i=start;i<Math.min(data.length,start+64);i++){
            phase+=v
            data[i]+=table[Math.floor(phase)&4095]*strength
          }
        }
      }
    })
  }
  const bow=[1,.51,.28,.21,.17,.16,.12,.15,.046,.032,.055,.034,.045,.02,.02]
  const keys=[40,58,75].map(piano)
  const cellos=section(42,bow,7),violins=section(68,bow,9)
  const brass=section(48,[.69,1,.65,.41,.13,.06,.035,.01],4)
  const choir=section(60,[.78,.6,1,.25,.09,.07,.026,.057,.024],8)
  const drums=[0,1,2].map(kind=>instrument(60,[1.6,.59,2.4][kind],data=>{
    let mid=0,low=0
    for(let i=0;i<data.length;i++){
      const t=i/rate,x=noise()
      mid+=.27*(x-mid)
      low+=.07*(mid-low)
      if(kind===0){
        const p=6.28*(52*t+2.7*(1-Math.exp(-41*t)))
        data[i]=(Math.sin(p)+.47*Math.sin(1.59*p)+.24*Math.sin(2.23*p))*Math.exp(-4.9*t)+
          1.4*(mid-low)*Math.exp(-29*t)+.47*Math.sin(3.47*p)*Math.exp(-18*t)
      }else if(kind===1){
        data[i]=(mid+.32*x)*Math.exp(-13*t)+.38*Math.sin(1150*t)*Math.exp(-28*t)
      }else data[i]=(x-mid)*Math.exp(-2.2*t)
    }
  }))
  const hall=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*3.1),ctx.sampleRate)
  for(let side=0;side<2;side++){
    const data=hall.getChannelData(side)
    let soft=0
    for(let i=Math.ceil(ctx.sampleRate*.03);i<data.length;i++){
      soft+=.38*(noise()-soft)
      data[i]=soft*(1-i/data.length)**2.55
    }
    // Reflections from the walls before the diffuse tail.
    for(let i=0;i<6;i++)data[Math.floor((.017+.003*side+i*.009)*ctx.sampleRate)]=7-i
  }
  return {keys,cellos,violins,brass,choir,drums,hall}
}

export function createScore(ctx,destination){
  const {keys,cellos,violins,brass,choir,drums,hall}=orchestra(ctx)
  const dry=ctx.createGain(),room=ctx.createConvolver(),wet=ctx.createGain()
  const master=ctx.createGain()
  room.buffer=hall
  master.gain.value=.8
  wet.gain.value=.56
  dry.connect(master)
  dry.connect(room).connect(wet).connect(master)
  master.connect(destination)

  let realm=0,bar=0,step=0,next=0,battle=false,boss=false,playing=false,disposed=false
  let pulse=.16,mode=0,pass=0
  let bus=ctx.createGain()
  bus.connect(dry)
  function note(part,at,key,level,duration,pan=0,attack=.006,tail=.21){
    const voice=ctx.createBufferSource(),amp=ctx.createGain()
    voice.buffer=part.buffer
    const rate=speed(key-part.root)
    voice.playbackRate.value=rate
    if(part===violins||part===cellos){
      voice.playbackRate.setValueAtTime(rate*.988,at)
      voice.playbackRate.linearRampToValueAtTime(rate,at+Math.min(.11,attack))
    }
    const time=at+Math.max(attack+.001,duration)
    const g=amp.gain
    g.setValueAtTime(0,at)
    g.linearRampToValueAtTime(level,at+attack)
    g.linearRampToValueAtTime(level*(attack>.02?.77:.92),time)
    g.exponentialRampToValueAtTime(.0001,time+tail)
    voice.connect(amp)
    if(pan&&ctx.createStereoPanner){
      const stereo=ctx.createStereoPanner()
      stereo.pan.value=pan
      amp.connect(stereo).connect(bus)
    }else amp.connect(bus)
    voice.start(at)
    voice.stop(time+tail+.004)
  }
  function piano(at,key,level,duration,pan){
    note(keys[key<49?0:key<67?1:2],at,key,level,duration,pan,.001,.49)
  }
  function strings(at,key,level,duration,pan,attack=.16,tail=.6){
    note(key<56?cellos:violins,at,key,level,duration,pan,attack,tail)
  }
  function drum(at,id,level,key=60){
    note(drums[id],at,key,level,[1,.38,1.9][id],id===2?-.37:id===1?.24:0,.001)
  }
  function play(at){
    const [transpose,bpm,order,pattern]=worlds[realm]
    const requested=battle?(boss?2:1):0
    if(!step){
      if(mode!==requested){
        mode=requested
        if(mode===2)bar=0
        if(mode&&bar%4)drum(at,2,.079)
      }
      pulse=15/([bpm,137+(bpm-90)*.41,156][mode])
    }
    const fast=mode>0,heavy=mode===2
    const cycle=heavy?'4340':order
    const section=+cycle[Math.floor(bar/8)%cycle.length]
    const [chord,...melody]=phrases[section][bar%8]
    const notes=chords[chord].map(n=>n+transpose)
    const bass=notes[0],beat=step/2,span=pulse*16
    const high=section===2||realm===2
    if(!step){
      // Pianist anticipates the upper strings slightly.
      piano(at,bass,.25,span*.7,-.21)
      strings(at,bass,.19,span*.92,-.06,.08)
      for(const i of [2,3,4]){
        const n=notes[i]
        strings(at+.017*i,n,fast?.096:.122,span*.84,i===3?.58:-.58,.27)
      }
      if([1,4,5].includes(realm)||heavy||pass%2)
        note(choir,at,notes[4],heavy?.17:.094,span*.84,.51,.42,.98)
      if(fast){
        note(brass,at,bass+12,heavy?.21:.128,span*.42,-.33,.038,.27)
        if(!(bar%4))drum(at,2,.077,bar%8?60:55)
      }
    }
    if(!fast){
      if(Number.isInteger(beat)&&pattern[beat]!=='-'){
        const index=+pattern[beat]
        const key=notes[index]+(realm===2&&index>=4?12:0)
        piano(at+.029+Math.sin(beat)*.01,key,beat%2?.089:.122,pulse*5.6,-.38)
        if(realm===3)strings(at,notes[1],.094,.056,.44,.01,.084)
      }
      if([1,2,4].includes(realm)&&step===11)
        piano(at,notes[5]+12,.069,span*.49,.6)
    }else{
      // Sixteenth-note bowing and displaced drum accents are independent
      // of the tune. This keeps short notes audible through combat effects.
      const accent=step%4===0
      if(accent||step%2===0||[3,7,13].includes(step)){
        const key=notes[[1,2,4,2,3,1,2,4][Math.floor(step/2)]]
        strings(at,key,accent?.22:.132,pulse*.57,.32,.014,.096)
        if(step%2===0)strings(at,bass+(accent?0:12),.184,pulse*.66,-.28,.014,.096)
      }
      if([0,3,8,10].includes(step)||heavy&&[6,14].includes(step))
        drum(at,0,accent?.37:.265,step===0?57:step===8?60:66)
      if(step%8===4||bar%4===3&&step>12)drum(at,1,accent?.193:.103,step===4?58:62)
      if(step%2===0)note(drums[2],at,72,accent?.036:.021,.013,-.6,.001,.073)
      if(heavy&&step===8)note(brass,at,notes[2],.22,pulse*5,-.4,.046)
    }
    let position=0
    for(let i=0;i<melody.length;i+=2){
      const count=melody[i]*2,n=melody[i+1]+transpose
      if(position===step&&melody[i+1]){
        const len=count*pulse
        const gesture=1+.09*Math.sin(bar+step)
        piano(at,n,gesture*(fast?.138:.248),len+.24,.14)
        const lead=fast||realm===3||realm===5||section===3
        strings(at+.022,n-(lead?0:12),gesture*(lead?.218:.126),len*.97,.26,Math.min(.143,len*.32),.42)
        if(fast&&count>=4)strings(at+.019,n-12,.163,len*.91,-.6,.083,.32)
        if(high&&!fast&&count>3)piano(at+.047,n+12,.072,len*.95,.48)
        if(heavy)note(brass,at,n-24,.164,len*.88,-.36,.046)
      }
      position+=count
    }
    if(++step===16){
      step=0
      if(++bar===cycle.length*8){bar=0;pass++}
    }
    next+=pulse
  }
  return {
    setRealm(id){
      if(id===realm)return
      realm=id
      step=bar=pass=mode=0
      if(playing){
        // Release the outgoing notes, retaining their room reflections.
        bus.gain.setTargetAtTime(0,ctx.currentTime,.11)
        bus=ctx.createGain()
        bus.connect(dry)
        next=ctx.currentTime+.17
      }
    },
    setBattle(active,isBoss=false){
      battle=active;boss=isBoss
    },
    update(now){
      if(disposed)return
      if(!playing||next<now-.03)next=now+.018
      playing=true
      while(next<now+.24)play(next)
    },
    dispose(){
      disposed=true
      master.disconnect()
      room.disconnect()
      dry.disconnect()
    },
  }
}
