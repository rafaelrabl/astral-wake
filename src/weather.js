// Original sound design for the sample-free build. Pre-bake the dense
// texture of distant rain once, then add close droplets and thunder live.
export function createSoundscape(ctx, output, tone) {
  const rate=24000
  function noise(seconds,channels) {
    const buffer=ctx.createBuffer(channels,Math.round(seconds*rate),rate)
    for (let c=0;c<channels;c++) {
      const data=buffer.getChannelData(c)
      for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    }
    return buffer
  }

  const wash=noise(7,2)
  for (let c=0;c<2;c++) {
    const data=wash.getChannelData(c)
    let spray=0, mist=0
    for (let i=0;i<data.length;i++) {
      spray+=(data[i]-spray)*.43
      mist+=(spray-mist)*.049
      data[i]=.046*(spray-mist)
    }
    // A very short resonant ping and splash per drop, with the wet surface
    // changing pitch as each ripple expands. Wrap the tails across the seam.
    for(let n=0;n<640;n++) {
      const start=Math.floor(Math.random()*data.length)
      const pitch=(800+Math.random()*3800)*Math.PI*2/rate
      const length=130+Math.floor(Math.random()*590)
      let gain=.009+Math.random()**3*.087
      const decay=Math.exp(-6/length)
      for(let j=0;j<length;j++) {
        const ripple=Math.sin(j*pitch*(1+.19*j/length))
        data[(start+j)%data.length]+=gain*(ripple*.6+Math.random()-.5)
        gain*=decay
      }
    }
  }
  const rain=ctx.createBufferSource(), level=ctx.createGain()
  rain.buffer=wash
  rain.loop=true
  rain.connect(level).connect(output)
  level.gain.setValueAtTime(0,ctx.currentTime)
  level.gain.linearRampToValueAtTime(1,ctx.currentTime+1.4)
  rain.start(ctx.currentTime)

  // Reuse a single mono noise bed. Offsets, bandwidth, attack, pan and
  // pitch contours vary per strike so rapid attacks don't phase together.
  const air=noise(3,1)
  function burst(at,length,attack,from,to,volume,pan=0,q=.8,type='bandpass') {
    const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), env=ctx.createGain()
    source.buffer=air
    source.loop=true
    filter.type=type
    filter.Q.value=q
    filter.frequency.setValueAtTime(from,at)
    filter.frequency.exponentialRampToValueAtTime(to,at+length*.73)
    env.gain.setValueAtTime(0,at)
    env.gain.linearRampToValueAtTime(volume,at+attack)
    env.gain.exponentialRampToValueAtTime(volume*.14,at+attack+(length-attack)*.53)
    env.gain.exponentialRampToValueAtTime(.0001,at+length)
    source.connect(filter).connect(env)
    if (pan && ctx.createStereoPanner) {
      const stereo=ctx.createStereoPanner()
      stereo.pan.value=pan
      env.connect(stereo).connect(output)
    } else env.connect(output)
    source.start(at,Math.random()*air.duration)
    source.stop(at+length+.01)
  }

  let thunder=ctx.currentTime+3, drop=ctx.currentTime+.5
  function weather(now) {
    if (now>=drop) {
      const side=Math.random()*1.7-.85
      const f=540+Math.random()*1060
      burst(now,.093,.003,f*2.7,f,.055,side)
      tone(now,f,.129,.012,'sine',.003,0,side,output,f*1.41)
      drop=now+.25+Math.random()*1.1
    }
    if (now<thunder) return
    const side=Math.random()-.5
    burst(now,3.8,.22,285,58,1.52,side,0,'lowpass')
    burst(now+.43,5.7,.84,134,41,1.84,-side,0,'lowpass')
    burst(now+1.67,3.9,.31,96,59,.96,side*.4,0,'lowpass')
    thunder=now+16+Math.random()*19
  }

  function play(name,at,pitch) {
    if (name.startsWith('swing')) {
      const cut=Number(name.at(-1)), side=cut%2 ? -.38 : .38
      const finish=cut===4
      burst(at,finish?.47:.29,.051,(3250+cut*230)*pitch,230,finish?.85:.64,side)
      burst(at+.019,finish?.49:.25,.064,251,1440*pitch,finish?.91:.64,-side,.54)
      if (finish) burst(at+.065,.67,.011,425,65,.93,0,0,'lowpass')
    } else if (name==='jump' || name==='dodge') {
      const dash=name==='dodge'
      burst(at,dash?.39:.29,.044,dash?1390:470,dash?168:2060,dash?.58:.31,-.18,.54)
    } else if (name==='hit' || name==='hurt') {
      const hit=name==='hit'
      burst(at,.127,.002,hit?5430:2100,485,.65)
      burst(at,.407,.009,835,87,1.14,0,0,'lowpass')
      if (hit) {
        tone(at,2531*pitch,.327,.072,'sine',.002,0,.26,output)
        tone(at,3817*pitch,.201,.045,'sine',.002,0,-.19,output)
      }
    } else if (name==='kill' || name==='cast' || name==='spawn') {
      const cast=name==='cast', spawn=name==='spawn'
      const rise=spawn?.39:cast?.21:.029
      burst(at,1.13,rise,spawn?220:3500,spawn?1930:230,.52,-.32)
      burst(at+.058,1.27,rise,172,1402,.52,.32)
      burst(at+rise,1.32,.022,590,53,1.18,0,0,'lowpass')
      if (!spawn) tone(at+rise,138,.624,.153,'sine',.011,0,0,output,38)
    } else if (name==='defeat') {
      burst(at,2.4,.091,610,47,1.33,0,0,'lowpass')
    } else if (name==='upgrade' || name==='victory' || name==='pickup') {
      burst(at,name==='pickup'?.34:1.75,.104,1630,7140,.117,.17,1.6)
    }
  }
  return { weather, play }
}
