import test from 'node:test'
import assert from 'node:assert/strict'
import {createSoundscape} from '../src/soundscape.js'

// Exercise the actual synthesizer in Node. Only the playback graph is stubbed.
function capture(){
  const sources=[]
  const param=()=>({
    setValueAtTime(v){this.value=v},
    setTargetAtTime(v){this.value=v},
    linearRampToValueAtTime(v){this.value=v}
  })
  const node=()=>({connect(to){return to}})
  const ctx={
    currentTime:0,sampleRate:48000,
    createBuffer(channels,n,sampleRate){
      const samples=Array.from({length:channels},()=>new Float32Array(n))
      return {duration:n/sampleRate,getChannelData:i=>samples[i]}
    },
    createGain:()=>({...node(),gain:param()}),
    createConvolver:node,
    createBiquadFilter:()=>({...node(),Q:param(),frequency:param()}),
    createStereoPanner:()=>({...node(),pan:param()}),
    createBufferSource:()=>({...node(),playbackRate:param(),start(at){this.at=at;sources.push(this)}})
  }
  return {fx:createSoundscape(ctx,node()),sources}
}

test('every public cue produces audible PCM with finite, bounded samples and a clean release',()=>{
  const {fx,sources}=capture()
  for(const name of [
    'swing1','swing2','swing3','swing4','hit','heavy','hurt','shield','jump','dodge',
    'perfect','step','land','equip','click','select','kill','spawn','danger','quake',
    'cast','burst','pickup','upgrade','victory','defeat','portal','approach',
    'drop','thunder','surf','petal','tick','gust','ember'
  ]){
    const count=sources.length
    fx.play(name,1,.97)
    assert.equal(sources.length,count+1,name)
    const source=sources.at(-1),pcm=source.buffer.getChannelData(0)
    assert.equal(source.at,1)
    let peak=0
    for(const x of pcm)peak=Math.max(peak,Math.abs(x))
    assert(peak>.02&&peak<.72,name)
    assert(Math.abs(pcm.at(-1))<.001,name)
  }
})

test('portal timbre is reused, retuned to each world and placed above a continuous stereo bed',()=>{
  const {fx,sources}=capture()
  const wash=sources[0]
  assert(wash.loop)
  assert.notDeepEqual(wash.buffer.getChannelData(0).subarray(0,100),wash.buffer.getChannelData(1).subarray(0,100))
  for(const [id,shift] of [0,-2,3,-3,1,-5].entries()){
    fx.setRealm(id)
    fx.play('portal',1+id)
    const clip=sources.at(-1)
    assert.equal(clip.buffer,sources[1].buffer)
    assert(Math.abs(clip.playbackRate.value/2**(shift/12)-1)<.004)
  }
})
