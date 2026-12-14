import '@fontsource/cinzel/latin-600.css'
import '@fontsource/outfit/latin-400.css'
import '@fontsource/outfit/latin-600.css'
import './style.css'
import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import {createHero} from './hero.js'
import {createFoe} from './foes.js'
import {createCity} from './city.js'
import {createEclipse} from './eclipse.js'
import {makeWorld,ground,approachAngle} from './world.js'
import {createFx,shadow,telegraph,emitSprite} from './fx.js'
import {createAudio} from './audio.js'
import {Run} from './run.js'
import {inputManager} from './input.js'
import {toast,showWave,showMenu,closeMenu,drawHUD,hurtFlash,damageTag,makeTag} from './ui.js'

const $=s=>document.querySelector(s)
const canvas=$('#game')
const scene=new T.Scene()
const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
const camera=new T.PerspectiveCamera(54,1,.065,235)
const buffer=new T.WebGLRenderTarget(innerWidth,innerHeight,{type:T.HalfFloatType,samples:2})
const composer=new EffectComposer(renderer,buffer)
const bloom=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.32,.42,.71)
composer.addPass(new RenderPass(scene,camera))
composer.addPass(bloom)
composer.addPass(new OutputPass())
let quality=1
function resize(){
  camera.aspect=innerWidth/innerHeight
  const ratio=Math.min(devicePixelRatio,1.65,Math.sqrt(2760000/(innerWidth*innerHeight)))*quality
  renderer.setPixelRatio(ratio)
  renderer.setSize(innerWidth,innerHeight,false)
  composer.setSize(Math.round(innerWidth*ratio),Math.round(innerHeight*ratio))
}
window.addEventListener('resize',resize)
resize()
const world=await makeWorld(scene)
const buildings=new T.Group()
scene.add(buildings)
const city=createCity(buildings)
const eclipse=createEclipse(scene)
let inversion=0
const hero=createHero()
scene.add(hero.root)
const shade=shadow(scene,1)
const fx=createFx(scene,hero)
const audio=createAudio()
let muted=false
try{muted=localStorage.getItem('aw-muted')==='1'}catch{}
function setSound(m){
  muted=m;audio.setMuted(m)
  try{localStorage.setItem('aw-muted',m?'1':'0')}catch{}
  $('#sound').classList.toggle('muted',m)
  $('#sound').setAttribute('aria-label',m?'Enable audio':'Mute audio')
}
setSound(muted)
const {min,max,sin,cos,hypot}=Math
let run,menu='',freeze=0,slow=0,shake=0,followTime=0,flash=0
let yaw=0,pitch=.13,orbit=0,zoom=0,camY=0,camX=0,camZ=13,battle=0
const hitLight=new T.PointLight(0xa6f4ff,0,6)
scene.add(hitLight)
const foeModels=new Map(),balls=new Map(),pool=[]
function newRun(){
  run=new Run(city.colliders,event)
  audio.setBattle(false)
  yaw=camX=camY=battle=zoom=freeze=slow=shake=orbit=followTime=0
  camZ=13;pitch=.13;inversion=0
  for(const [e,m] of foeModels)removeFoe(e,m)
}
function removeFoe(e,m){
  m.tag.remove()
  for(const o of [m.root,m.ring.root,m.shadow])o.visible=false
  foeModels.delete(e)
  pool.push(m)
}
function full(){
  const p=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.()
  if(p)p.catch(()=>toast('Fullscreen is unavailable in this browser'))
  else toast('Fullscreen is unavailable in this browser')
}
function onMenu(action){
  input.reset()
  menu='';closeMenu();audio.play('click')
  if(action==='free'){run.p.attack=run.p.cast=run.p.dodge=0;run.phase='free';run.p.hp=run.p.max;run.p.mp=60}
  if(action==='restart'||action==='explore'){
    newRun()
    if(action==='restart'){run.p.z=camZ=-1.42;run.startWave()}
  }
  if(/^[012]$/.test(action))run.choose(Number(action))
}
function openMenu(type){
  input.reset()
  menu=type
  showMenu(type,run,onMenu,audio)
}
function pause(){
  if(menu==='pause')onMenu('resume')
  else if(!menu&&run.phase!=='dying')openMenu('pause')
}
function command(key){
  if(key==='KeyM'){setSound(!muted);return true}
  if(key==='KeyF'){full();return true}
  if(key==='Escape'||key==='KeyP'){pause();return true}
  if(menu==='choice'&&/^Digit[123]$/.test(key)){
    onMenu(String(+key[5]-1));return true
  }
  if(menu&&key==='Enter'&&document.activeElement?.tagName!=='BUTTON'){
    $('#menu button')?.click();return true
  }
  return false
}
const input=inputManager(canvas,{
  blocked:()=>!!menu,command,unlock:()=>audio.unlock(),
  orbit(dx,dy){
    if(menu)return
    yaw+=dx;pitch=max(-.085,min(.77,pitch+dy));orbit=2.2
    if(run.lock&&Math.abs(dx)>.01)run.lock=null
  }
})
$('#pause').onclick=pause
$('#sound').onclick=()=>setSound(!muted)
$('#full').onclick=full
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&run.phase==='battle'&&!menu)pause()
  audio.setMuted(document.hidden||muted)
})
canvas.addEventListener('wheel',e=>{
  if(!menu)zoom=min(2.4,max(-1.5,zoom+e.deltaY*.004))
},{passive:true})
function event(name,data){
  const p=run.p
  switch(name){
    case 'spawn':
      fx.ring(data.x,0,data.z,0xcb53ff,1.7,.62)
      fx.burst(data.x,.1,data.z,0x9647ff,21,2.4,.42,-9)
      break
    case 'wave':
      showWave(data)
      audio.setBattle(true);audio.play('spawn')
      if(data===1){fx.burst(0,1.4,-5,0xa456ff,70,6,.43,-5);fx.ring(0,0,-5,0x9752ff,7,.6)}
      orbit=0;pitch=.145;followTime=0
      if(data>1)yaw=Math.atan2(p.x,p.z)
      break
    case 'swing':
      audio.play('swing'+data);followTime=.52
      break
    case 'impact': {
      const {amount,e,heavy,magic}=data
      const color=magic?0x5cdfff:heavy?0xffbc53:0xffe399
      const h=e.boss?1.56:1.04
      damageTag(camera,e,amount,heavy)
      fx.burst(e.x,h,e.z,color,heavy?29:16,heavy?8:5,.45)
      fx.flash(e.x,h,e.z,0xffffff,heavy?2.45:1.6,.19)
      if(heavy)fx.ring(e.x,0,e.z,color,2.45,.29)
      hitLight.position.set(e.x,h,e.z)
      hitLight.color.setHex(color)
      flash=19
      freeze=max(freeze,heavy?.066:.032)
      shake=max(shake,heavy?.105:.042)
      audio.play('hit')
      break
    }
    case 'eclipse':
      fx.beam(data.x,0,data.z,0xf3eeff)
      audio.play('spawn');shake=.13
      toast('Eclipse break   ·   Jump over the shockwave')
      break
    case 'warning': toast('Jump over the shockwave');break
    case 'quake':
      audio.play('cast');shake=.18
      fx.burst(data.x,.27,data.z,0xff2077,75,7,.54)
      break
    case 'kill':
      fx.burst(data.x,1.3,data.z,0xc799ff,37,4.2,.42,-4)
      if(data.boss){slow=.94;fx.beam(data.x,0,data.z,0xaf8bff)}
      audio.play('kill');break
    case 'cast': audio.play('cast');followTime=.62;break
    case 'beam':
      fx.beam(data.x,0,data.z,0x48deff)
      hitLight.position.set(data.x,1,data.z);hitLight.color.setHex(0x73caff);flash=41
      break
    case 'hurt':
      shake=.17;freeze=.058;hurtFlash();audio.play('hurt')
      fx.burst(p.x,p.y+1,p.z,0xff4444,14,4.6)
      break
    case 'dodge':
      fx.ring(p.x,p.y,p.z,0x78edff,run.gifts.has('blink')?3.8:1.4)
      audio.play('dodge');break
    case 'perfect':
      slow=.52;toast('Perfect dodge   +15 MP');audio.play('pickup');break
    case 'jump':
      audio.play('jump');fx.ring(p.x,p.y,p.z,0x68dcff,1.1,.31)
      fx.burst(p.x,p.y,p.z,0x91e8ff,11,2,.24);break
    case 'land':fx.burst(p.x,p.y,p.z,0x9fdcff,14,1.7,.18);break
    case 'strike':audio.play(data.boss?'swing4':'swing2');break
    case 'slam':
      if(data.blast)fx.beam(data.tx,0,data.tz,0xd63194)
      else fx.ring(data.tx,0,data.tz,0xfe265a,data.rad,.25)
      break
    case 'pop':fx.burst(data.x,1,data.z,0xe54493);break
    case 'low': toast('Need '+run.cost+' MP');break
    case 'lock':
      if(!data&&run.live.length===0)toast('No target in range')
      break
    case 'pickup':
      fx.burst(p.x,p.y+1,p.z,0x2beaff,45,3,.43,-5)
      audio.play('pickup')
      toast('Star shard   '+run.taken.size+' / 5    ·    +5 max HP')
      break
    case 'return':toast('Returned to the plaza');break
    case 'choice':case 'victory':case 'defeat':
      audio.setBattle(false);audio.play(name==='choice'?'upgrade':name)
      openMenu(name)
      break
    case 'gift': audio.play('upgrade');break
  }
}
const waveFX=new T.Group()
scene.add(waveFX)
for(const [y,color] of [[.06,0xff266b],[.32,0xff75b9],[.5,0xff266b]]){
  const disc=new T.Mesh(new T.RingGeometry(.96,1,128),new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.88}))
  disc.position.y=y
  disc.rotation.x=-Math.PI*.5
  waveFX.add(disc)
}
function actors(dt){
  const pulse=run.pulses[0]
  waveFX.visible=!!pulse
  if(pulse){
    waveFX.position.set(pulse.x,.02,pulse.z)
    waveFX.scale.set(pulse.r,1,pulse.r)
  }
  const p=run.p
  hero.root.position.set(p.x,p.y,p.z)
  hero.root.rotation.y=p.yaw
  p.time=run.time
  hero.update(dt,p)
  shade.position.set(p.x,ground(p.x,p.z)+.03,p.z)
  shade.material.opacity=max(.12,.95-(p.y-shade.position.y)*.25)
  shade.visible=shade.position.y>-1
  if(p.dodge&&dt>0)fx.burst(p.x,p.y+1,p.z,0x50cfff,4,1.75,.34,-1)
  for(const [e,m] of foeModels)if(!run.foes.includes(e))removeFoe(e,m)
  for(const e of run.foes){
    let m=foeModels.get(e)
    if(!m){
      const index=pool.findIndex(o=>o.kind===e.kind)
      if(index!==-1)m=pool.splice(index,1)[0]
      else {
        m=createFoe(e.kind);m.kind=e.kind
        m.ring=telegraph(scene);m.shadow=shadow(scene,e.r*1.35)
        scene.add(m.root)
      }
      m.root.visible=m.shadow.visible=true
      m.tag=makeTag()
      foeModels.set(e,m)
    }
    e.time=run.time+e.id*.15
    m.root.position.set(e.x,0,e.z);m.root.rotation.y=e.yaw
    m.shadow.position.set(e.x,.025,e.z)
    const warned=e.mode==='windup'||(e.mode==='strike'&&!e.contact)
    m.ring.update(e.tx,e.tz,e.rad,warned?(e.mode==='strike'?1:e.progress):0)
    m.update(dt,e);m.tag.update(camera,e,run.lock===e)
    if(warned&&e.ranged&&!e.boss&&dt>0)fx.flash(e.x,1.28,e.z,0xff2a78,.6+e.progress*.7,.055)
  }
  for(const [o,m] of balls)if(!run.orbs.includes(o)){
    scene.remove(m);m.material.dispose();balls.delete(o)
  }
  for(const o of run.orbs){
    if(!balls.has(o))balls.set(o,emitSprite(scene,0xff245e,2.25,1.8))
    balls.get(o).position.set(o.x,o.y,o.z)
    fx.flash(o.x,o.y,o.z,0xff99ca,.62,.22)
  }
  flash*=Math.exp(-dt*12);hitLight.intensity=flash
}
function frameCamera(dt){
  const p=run.p
  const damp=k=>1-Math.exp(-dt*k)
  battle+=((run.phase==='battle'?1:0)-battle)*damp(3.2)
  orbit-=dt;followTime-=dt
  const target=run.lock || (followTime>0?(run.focus?.hp?run.focus:run.nearest(Infinity,yaw)):null)
  if(target&&(run.lock||orbit<=0)){
    const a=Math.atan2(p.x-target.x,p.z-target.z)
    yaw=approachAngle(yaw,a,damp(run.lock?8:4.8))
  }
  if(orbit<=0&&battle>.1)pitch+=(.16-pitch)*damp(2)
  camX+=(p.x-camX)*damp(16);camZ+=(p.z-camZ)*damp(16)
  camY+=(max(-.4,p.y)-camY)*damp(6.7)
  const focus=1.93+.26*battle
  const dist=(5.84+battle*1.66+zoom+max(0,min(2.35,(1-camera.aspect)*4)))
  const tilt=pitch+.175*battle
  const radius=dist*cos(tilt)
  const right=(1-battle)*min(.88,camera.aspect*.53)
  // Place the hero slightly left of the vanishing point until combat pulls back the camera.
  camera.position.set(camX+sin(yaw)*radius+cos(yaw)*right,camY+focus+dist*sin(tilt)+.28,camZ+cos(yaw)*radius-sin(yaw)*right)
  camera.rotation.set(-tilt,yaw,0,'YXZ')
  camera.position.x+=(Math.random()-.5)*shake
  camera.position.y+=(Math.random()-.5)*shake
  shake*=Math.exp(-dt*14)
  camera.fov=54+2*battle+(p.dodge?sin(p.dodge*Math.PI)*4:0)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
newRun()
let last=performance.now(),frames=0,total=0
function animate(now){
  const delta=(now-last)/1000
  const dt=min(.075,max(0,delta))
  last=now
  const control=input.read(dt,yaw)
  if(menu){requestAnimationFrame(animate);return}
  freeze-=dt;slow-=dt
  const step=freeze>0?0:slow>0?dt*.34:dt
  if(step>0){
    const n=Math.ceil(step*75)
    for(let i=0;i<n&&!menu;i++){
      run.step(step/n,control,yaw)
      control.press.clear()
    }
  }
  frameCamera(dt)
  actors(step)
  world(run.time,camera,run.phase,run.taken,run.eclipse)
  inversion=min(1,max(0,inversion+(run.eclipse?1:-1)*step*1.12))
  buildings.visible=inversion<1
  city.update(step,run.time,camera,inversion)
  eclipse(camera,run.time,inversion)
  fx.update(step,run.time,camera,run.p)
  drawHUD(run,camera,input)
  composer.render()
  if(frames===0){
    $('#load').style.opacity=0
    setTimeout(()=>$('#load').hidden=true,570)
  }
  if(delta<.25)total+=delta
  frames++
  if(frames===95&&total>3.1&&quality===1){
    quality=.8
    resize()
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
