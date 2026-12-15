import {assetUrl, hasSamples} from './assets.js'
import {createSoundscape} from './weather.js'
// The same six-beat melody runs through exploration and battle. Drums,
// bow strokes, bass and tempo ramp up over the course of the next measure.
const harmony = [
  // bass, chord tones, melody (sixteenth, pitch, held sixteenths)
  [38, [50,57,62,64,65], [[0,81,5],[6,77,2],[8,76,2],[10,74,2]]],
  [34, [53,58,62,69,72], [[0,77,7],[8,74,2],[10,72,2]]],
  [36, [53,57,60,64,69], [[0,76,6],[6,72,4],[10,69,2]]],
  [36, [52,55,60,62,67], [[0,74,8],[9,72,3]]],
  [31, [50,55,58,62,65], [[0,70,3],[3,74,3],[6,77,5]]],
  [29, [50,57,62,65,69], [[0,76,4],[4,74,2],[6,69,6]]],
  [34, [50,53,58,65,69], [[0,70,4],[4,72,2],[6,74,3],[9,77,3]]],
  [33, [52,55,61,64,69], [[0,76,6],[6,73,3],[9,69,3]]],
  [38, [50,57,62,64,65], [[0,74,4],[4,76,2],[6,77,4],[10,81,2]]],
  [34, [53,58,62,69,72], [[0,84,5],[5,81,1],[6,77,5]]],
  [36, [53,57,60,64,69], [[0,79,6],[6,76,3],[9,72,3]]],
  [33, [48,52,57,60,64], [[0,69,9]]],
  [31, [50,55,58,62,65], [[0,67,4],[4,69,2],[6,70,3],[9,74,3]]],
  [34, [53,58,62,65,69], [[0,77,4],[4,79,2],[6,81,5]]],
  [33, [52,57,62,64,69], [[0,76,4],[4,77,2],[6,74,4],[10,72,2]]],
  [33, [52,55,61,64,69], [[0,73,5],[6,69,4]]],
]

const levels = {
  swing1:.66, swing2:.48, swing3:.70, swing4:.63, hit:.67, kill:.58, cast:.72,
  dodge:.46, jump:.32, hurt:.66, pickup:.32, upgrade:.49, spawn:.46,
  victory:.57, defeat:.64,
}
const cooldowns = { hit:.052, kill:.102, spawn:.294, select:.048, pickup:.066, hurt:.118 }
const hz = note => 440 * 2 ** ((note-69)/12)

export function createAudio() {
  let ctx, output, score, strings, bell, harp, soundscape, timer, tick=0, next=0
  let muted=false, battle=false, tension=0,realm=0
  const samples = new Map(), last = new Map()
  const sounds = new Map()

  function wire(source, target, amplitude) {
    const gain=ctx.createGain()
    gain.gain.value=amplitude
    source.connect(gain).connect(target)
    return gain
  }

  function space() {
    // Long reflections between towers, deliberately wider on the score.
    const reverb = ctx.createConvolver()
    const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate*2.85), ctx.sampleRate)
    for (let i=0;i<2;i++) {
      const data = impulse.getChannelData(i)
      for (let j=Math.round(.034*ctx.sampleRate); j<data.length; j++) {
        data[j]=(Math.random()*2-1)*(1-j/data.length)**3
      }
    }
    reverb.buffer=impulse
    score.connect(reverb)
    wire(reverb,output,.57)
    const echo=ctx.createDelay()
    echo.delayTime.value=.369
    wire(score,echo,.149)
    wire(echo,echo,.23)
    echo.connect(output)
  }

  function timbre(parts) {
    return ctx.createPeriodicWave(new Float32Array(parts.length+1), new Float32Array([0,...parts]))
  }

  // A shaped voice for strings, celesta, resonances and percussive envelopes.
  function tone(at,freq,duration,volume,wave,attack=.005,hold=0,pan=0,target=score,endFreq=freq) {
    if (volume < .0003) return
    const osc=ctx.createOscillator(), env=ctx.createGain()
    if (typeof wave==='string') osc.type=wave
    else osc.setPeriodicWave(wave)
    osc.frequency.setValueAtTime(freq,at)
    if (freq!==endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq,at+duration*.79)
    const gain=env.gain
    gain.setValueAtTime(0,at)
    gain.linearRampToValueAtTime(volume,at+attack)
    if (hold>0) gain.linearRampToValueAtTime(volume*.69,at+attack+hold)
    gain.exponentialRampToValueAtTime(.0001,at+duration)
    osc.connect(env)
    if (pan!==0 && ctx.createStereoPanner) {
      const stereo=ctx.createStereoPanner()
      stereo.pan.value=pan
      env.connect(stereo).connect(target)
    } else env.connect(target)
    osc.start(at)
    osc.stop(at+duration+.01)
  }

  function chime(at,note,vol,pan=.19) {
    tone(at,hz(note),1.87,vol,bell,.006,.02,pan)
    tone(at,hz(note)*2.014,.73,vol*.201,'sine',.004,0,-pan)
  }

  function measure(at,n) {
    const step = n%12
    const [root,notes,tune] = harmony[(Math.floor(n/12)+realm*4)%harmony.length]
    const shift=[0,-2,3,5,1,-5][realm]
    const bass=root+shift,chord=notes.map(value=>value+shift)
    const b = tension
    const length=.209-b*.089+[0,.012,.002,-.009,.019,-.016][realm]
    const span=length*12
    if (!step) {
      tone(at,hz(bass),span+1.5,.106+b*.044,strings,.245,span*.684,-.12)
      tone(at,hz(bass-12),span+1.27,.079*(1-b),'sine',.42,span*.47,.11)
      chord.slice(0,4).forEach((note,i) => {
        const gain=(.039+b*.013)*(1-i*.11)
        tone(at,hz(note-.048),span+1.34,gain,strings,.433,span*.5,-.51)
        tone(at+.017,hz(note+.048),span+1.51,gain,'sine',.513,span*.5,.60)
      })
    }

    // Alternating broken chords in the left hand.
    if (!(step%2)) {
      const note=chord[[0,2,3,1,2,4][step/2]]
      tone(at,hz(note),1.46,.036,harp,.009,0,-.38)
      if (step===10) chime(at,note+12,.013,.53)
    }
    if(realm&&step%3===realm%3){
      const high=chord[(Math.floor(n/3)+realm)%chord.length]+12
      tone(at,hz(high),1.02,.024,realm%2?bell:harp,.011,.04,Math.sin(n)*.75)
    }
    for (const [when,key,count] of tune) {
      const note=key+shift
      if (when!==step) continue
      chime(at,note-12,.075-.038*b)
      chime(at,note,.016+.022*b)
      tone(at+.045,hz(note-12.014),count*length+1.039,.067,strings,
        .18,Math.max(0,count*length-.17),-.19)
      tone(at+.045,hz(note-.014),count*length+1.039,.012+.063*b,strings,
        .093,Math.max(0,count*length-.161),.239)
    }
    if (b>.013) {
      const strong = !(step%6)
      const bow = [0,2,0,1,2,1,0,3,2,1,2,1][step]
      tone(at,hz(chord[bow]),.221,(strong ? .10 : .045)*b,strings,.013,.028,.37)
      if (strong || step===5 || step===9) {
        const amp=(strong ? .229 : .103)*b
        tone(at,117,.39,amp,'sine',.004,0,0,score,46)
        tone(at,215,.118,amp*.68,harp,.004,0,.26,score,98)
        tone(at,hz(bass),.524,.145*b,strings,.025,.121,-.27)
      }
    }
    return length
  }

  function sequence() {
    if (ctx.state!=='running') return
    soundscape?.weather(ctx.currentTime)
    if (next<ctx.currentTime-.05) next=ctx.currentTime+.02
    while (next<ctx.currentTime+.215) {
      tension+=((battle?1:0)-tension)*.135
      next+=measure(next,tick++)
    }
  }

  async function load(name) {
    try {
      const response=await fetch(assetUrl('audio/'+name+'.mp3'))
      if (!response.ok) return
      const buffer=await ctx.decodeAudioData(await response.arrayBuffer())
      if (name==='rain') {
        const rain=ctx.createBufferSource()
        rain.buffer=buffer
        rain.loop=true
        rain.playbackRate.value=.94
        const weather=wire(rain,output,0)
        weather.gain.setTargetAtTime(.48,ctx.currentTime,.53)
        rain.start(ctx.currentTime)
      } else samples.set(name,buffer)
    } catch { /* Synthesized effects stay available when sample decoding fails. */ }
  }

  function unlock() {
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return
      ctx = new Audio()
      output = ctx.createGain()
      output.gain.value = muted ? 0 : .80
      const limiter=ctx.createDynamicsCompressor()
      limiter.threshold.value=-11
      limiter.knee.value=9
      limiter.ratio.value=5
      limiter.attack.value=.003
      limiter.release.value=.15
      output.connect(limiter).connect(ctx.destination)
      score=ctx.createGain()
      score.gain.value=.67
      score.connect(output)
      strings=timbre([1,.42,.29,.15,.082,.11,.07,.041,.045,.02,.031,.023])
      harp=timbre([1,.39,.17,.14,.07,.05,.024])
      bell=timbre([1,.13,.033,.078,.013])
      space()
      if (hasSamples) {
        for (const name of ['rain', ...Object.keys(levels)]) load(name)
      } else {
        soundscape=createSoundscape(ctx,output,tone)
      }
      next=ctx.currentTime+.052
      timer=setInterval(sequence,68)
    }
    if (ctx.state==='suspended' || ctx.state==='interrupted') ctx.resume().catch(()=>{})
  }

  function setMuted(value) {
    muted=!!value
    if (ctx) output.gain.setTargetAtTime(muted ? 0 : .8,ctx.currentTime,.017)
  }

  function play(name) {
    if (!ctx || muted) return
    const now=ctx.currentTime
    if (now-(last.get(name)??-1)<(cooldowns[name]??.029)) return
    last.set(name,now)
    const pitch = .954+Math.random()*.097
    soundscape?.play(name,now,pitch)
    const sample=samples.get(name)
    if (sample) {
      const clip=ctx.createBufferSource()
      clip.buffer=sample
      clip.playbackRate.value=pitch
      const prior=sounds.get(name)
      if (prior && name==='hit') prior.gain.setTargetAtTime(0,now,.057)
      const gain=wire(clip,output,levels[name])
      sounds.set(name,gain)
      clip.onended=()=>{
        if (sounds.get(name)===gain) sounds.delete(name)
      }
      clip.start(now)
    }
    // Bright attack transients and a separate, very short low-frequency
    // impact give hits weight without muddying rapid combos.
    if (name.startsWith('swing')) {
      const i=+name.slice(-1)
      tone(now+.018,(310+i*38)*pitch,.21,.091,'sine',.031,0,0,output,950+i*97)
      tone(now+.051,147,.14,.142,'sine',.011,0,0,output,54)
      if (i===4) chime(now+.081,81,.122)
    } else if (['hit','kill','cast','hurt'].includes(name)) {
      tone(now,name==='hurt'?133:194,.196,.35,'sine',.004,0,0,output,44)
      tone(now,1485*pitch,.103,.119,harp,.003,0,0,output,457)
      if (name==='cast') [74,81,86,89].forEach((n,i)=>chime(now+i*.048,n,.124))
    } else if (name==='jump' || name==='dodge') {
      tone(now,126,.164,.081,'sine',.032,0,0,output,name==='jump' ? 371 : 57)
    } else if (name==='select' || name==='click') {
      chime(now,name==='select'?81:86,.139)
      if (name==='click') chime(now+.064,93,.067)
    } else {
      const notes={
        pickup:[86,93], upgrade:[74,77,81,86,93], spawn:[43,38],
        victory:[62,69,74,78,81,86], defeat:[69,65,64,62,57,50],
      }[name]
      const spacing=name==='victory' || name==='defeat' ? .204 : .073
      notes?.forEach((n,i)=>chime(now+i*spacing,n,.142))
    }
  }

  return {
    unlock, play, setMuted,
    setRealm(value){realm=value},
    setBattle(value) { battle=!!value },
    dispose() { clearInterval(timer); ctx?.close() },
  }
}
