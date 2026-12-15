import '@fontsource/cinzel/latin-600.css'
import '@fontsource/outfit/latin-400.css'
import '@fontsource/outfit/latin-600.css'
import './style.css'
import './install.js'
import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import {createHero} from './hero.js'
import {createFoe} from './foes.js'
import {createCity} from './city.js'
import {createEclipse} from './eclipse.js'
import {obstruction,patrols} from './district.js'
import {createArrival} from './arrival.js'
import {makeWorld,shards,ground,approachAngle} from './world.js'
import {createFx,shadow,telegraph,emitSprite} from './fx.js'
import {createAudio} from './audio.js'
import {Run} from './run.js'
import {Campaign,loadout} from './campaign.js'
import {cast,radio,ending,homecoming} from './line.js'
import {makeDoors} from './doors.js'
import {atStation,completeJourney,remember} from './gates.js'
import {createTrials} from './trials.js'
import {journal,write} from './progress.js'
import {createRealm} from './realms.js'
import {makeSignals} from './signals.js'
import {portrait} from './portraits.js'
import {inputManager} from './input.js'
import {toast,callout,showWave,showMenu,closeMenu,drawHUD,hurtFlash,damageTag,makeTag} from './ui.js'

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
const audio=createAudio()
const world=await makeWorld(scene)
const buildings=new T.Group()
scene.add(buildings)
const city=createCity(buildings)
const eclipse=createEclipse(scene)
let inversion=0
const signals=makeSignals(scene)
const realms=new T.Group()
scene.add(realms)
const models=new Map(),hero={}
const originalPortrait=$('.portrait img').src
let landscape,land,checkpoint,previousMenu,storageWarning=false
function bearer(id){
  if(hero.root?.name===id)return
  let model=models.get(id)
  if(!model){
    model=createHero(id)
    model.face=id==='riven'?originalPortrait:portrait(renderer,model)
    model.root.name=id
    models.set(id,model)
  }
  if(hero.root)scene.remove(hero.root)
  Object.assign(hero,model)
  scene.add(hero.root)
  $('.portrait img').src=model.face
  $('.portrait img').alt=cast.find(c=>c.id===id).name
}
const shade=shadow(scene,1)
const fx=createFx(scene,hero)
const doors=makeDoors(scene,audio)
const trials=createTrials(scene)
const introduced=new Set()
let transit,stepDistance=0,exitDelay=0,arrival,arrivalTime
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
let chaseDistance=1,steer=0,clearance=0
let yaw=0,pitch=.13,orbit=0,zoom=0,camY=0,camX=0,camZ=13,battle=0
const hitLight=new T.PointLight(0xa6f4ff,0,6)
scene.add(hitLight)
const foeModels=new Map(),balls=new Map(),pool=[]
function newRun(atSquare=false,save=null,prologue=false){
  run=new Run(city.colliders,event)
  run.prologue=prologue
  if(atSquare){
    run.restoreSquare(save)
    Object.assign(run.p,{x:0,z:13,y:0})
    run.lastGround={x:0,z:13,y:0}
  }
  resetWorld()
}
function persist(){
  if(!write()&&!storageWarning){
    storageWarning=true
    toast('Storage unavailable · Progress lasts until you leave')
  }
}
function autosave(){
  checkpoint=run.save()
  remember(journal,checkpoint)
  persist()
}
function depart(id,save={},retry=false){
  run=new Campaign(id,event,save)
  if(retry){run.p.hp=run.p.max;run.charge=100;run.secondChance=true}
  resetWorld()
  autosave()
  audio.prepareBattle(run.cleared.size===5)
  if(!retry&&(!save.id||save.arriving))callout(run.map.voice,run.map.line)
  else toast(retry?'Signal restored · Burst ready':'Journey resumed')
}
function cross(gate){
  transit={gate,age:0}
  input.reset()
  audio.play('portal')
  const cover=$('#crossing')
  cover.hidden=false
  cover.style.setProperty('--color','#'+gate.hue.toString(16).padStart(6,'0'))
  cover.textContent=gate.title
}
function travel(dt){
  const {gate,age}=transit
  const cover=$('#crossing')
  transit.age+=dt
  cover.style.opacity=min(1,transit.age/.32,(1.05-transit.age)/.4)
  if(age<.34&&transit.age>=.34){
    const id=gate.id
    if(id===0)newRun()
    else if(id===-1){
      run.saveSquare()
      newRun(true,run.squareSave)
    }else{
      const carry=run.phase==='free'&&(!run.realm||id===run.realm+1)
      depart(id,journal.routes?.[id]??(carry?loadout(run):{}))
    }
    fx.burst(run.p.x,1,run.p.z,gate.hue,52,5,.85,1)
  }
  if(transit.age>1.05){
    cover.hidden=true
    transit=null
  }
}
function afterGuardian(){
  const {realm,map,p}=run
  completeJourney(journal,run)
  persist()
  run.phase='free'
  run.encounter=run.trial=null
  run.foes.length=0
  run.p.attack=run.p.cast=run.p.dodge=0
  p.hp=p.max;p.mp=60
  doors.refresh(run,journal)
  const unlocked=realm&&cast.find(c=>c.unlock===realm)
  const final=realm===5
  const text=final?ending(journal.tickets):realm?map.end:'The last train has pulled into the square. A gate opens beyond the rift.'
  const title=final?(text===homecoming?'Homecoming':'First light'):realm?'Line restored':'Rift sealed'
  callout(title,text)
  if(unlocked||final)toast(final?Math.floor(run.clock/60)+' min · '+run.kills+' defeated':unlocked.name+' joined the party')
  exitDelay=1.2
  steer=0
  yaw=Math.atan2(p.x-run.exit.x,p.z-run.exit.z)
  pitch=.12
}
function resetWorld(){
  arrival?.dispose()
  arrival=null
  doors.refresh(run,journal)
  arrivalTime=!run.realm&&!run.gates.length&&run.p.z>95?0:null
  exitDelay=.55
  stepDistance=0
  $('#toast').textContent=''
  $('#banner').textContent=''
  $('#radio').textContent=''
  run.hero=journal.hero
  bearer(run.hero)
  if(land!==run.realm){
    landscape?.dispose()
    realms.clear()
    land=run.realm
    landscape=land?createRealm(realms,run.map,world.onyx):null
    scene.fog=landscape?.fog||world.fog
  }
  audio.setRealm(land)
  yaw=camX=camY=battle=zoom=freeze=slow=shake=orbit=followTime=0
  camX=run.p.x;camZ=run.p.z
  if(run.realm){
    const t=run.waypoint
    yaw=run.p.yaw=Math.atan2(camX-t.x,camZ-t.z)
  }
  pitch=.13;inversion=0;chaseDistance=1;steer=0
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
  const from=menu
  menu='';closeMenu();audio.play('click')
  if(action==='journey'){previousMenu=from;openMenu('journey');return}
  if(action==='back'&&previousMenu){openMenu(previousMenu);return}
  if(action.startsWith('hero-')){
    const id=action.slice(5)
    if(!run.inStreet&&run.phase!=='battle'&&cast.some(c=>c.id===id&&c.unlock<=journal.cleared)){
      journal.hero=run.hero=id;bearer(id);persist()
    }
    openMenu('journey');return
  }
  if(action==='retry')depart(checkpoint.id,checkpoint,true)
  if(action.startsWith('equip-'))run.equip(action.slice(6))
  if(action==='explore')newRun(false,null,true)
  if(action==='restart'){
    const arena=run.wave>0||(!run.p.dead&&run.p.z<19.5)
    if(arena&&!run.squareSave)run.saveSquare()
    newRun(arena,run.squareSave,run.prologue)
    if(arena&&action==='restart'){run.p.z=camZ=-1.42;run.startWave()}
  }
  if(/^[012]$/.test(action))run.choose(Number(action))
  input.resume()
}
function openMenu(type){
  menu=type
  input.reset()
  input.releaseMouse()
  showMenu(type,run,onMenu,audio,input)
}
function journey(){
  if(menu==='journey')onMenu('back')
  else if(!menu&&run.phase!=='dying'){previousMenu='';openMenu('journey')}
}
function pause(){
  if(transit)return
  if(menu==='journey')onMenu('back')
  else if(menu==='pause')onMenu('resume')
  else if(!menu&&run.phase!=='dying')openMenu('pause')
}
function cycleBlade(){
  if(transit)return
  if(menu)return
  if(!run.switchBlade())toast('Clear the Arcade patrol or find the rooftop cache')
}
function command(key){
  if(transit)return false
  if(key==='KeyT'){journey();return true}
  if(key==='KeyR'&&!menu){cycleBlade();return true}
  if(key==='KeyM'){setSound(!muted);return true}
  if(key==='KeyF'){full();return true}
  if(key==='Escape'||key==='KeyP'){pause();return true}
  if(menu==='choice'&&/^Digit[123]$/.test(key)){
    onMenu(String(+key[5]-1));return true
  }
  if(menu&&key==='Enter'&&document.activeElement?.tagName!=='BUTTON'){
    $('#menu button:enabled')?.click();return true
  }
  return false
}
const input=inputManager(canvas,{
  blocked:()=>!!menu||!!transit,command,unlock:()=>audio.unlock(),
  orbit(dx,dy,mouse=false){
    if(menu||run.ride)return
    // Q is an explicit lock. Small hand movements mustn't knock it off.
    if(mouse&&run.lock)return
    yaw+=dx;pitch=max(-.085,min(.77,pitch+dy));orbit=2.2;steer=0
    if(run.lock&&Math.abs(dx)>.01)run.lock=null
  }
})
$('#blade').onclick=cycleBlade
$('#line').onclick=()=>{if(!transit)journey()}
$('#map').onclick=()=>{if(!transit)journey()}
$('#pause').onclick=pause
$('#sound').onclick=()=>setSound(!muted)
$('#full').onclick=full
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&(run.phase==='battle'||run.inStreet)&&!menu)pause()
  audio.setMuted(document.hidden||muted)
})
canvas.addEventListener('wheel',e=>{
  if(!menu)zoom=min(2.4,max(-1.5,zoom+e.deltaY*.004))
},{passive:true})
function panAt(e){
  const dx=e.x-run.p.x,dz=e.z-run.p.z
  return .72*(dx*cos(yaw)-dz*sin(yaw))/max(3,hypot(dx,dz))
}
function event(name,data){
  const p=run.p
  switch(name){
    case 'launch':
      steer=0;orbit=0;yaw=data.heading
      audio.play('portal')
      toast('Skyrail · Steer left and right')
      break
    case 'touchdown':
      audio.play('land');shake=.12
      if(data)toast('Skyrail · '+data+'/4 rings · +'+(data*15)+'% burst')
      break
    case 'trial':toast(data);audio.play(data.startsWith('Guardian')?'upgrade':'danger');break
    case 'resonance':
      audio.play('perfect',panAt(data))
      fx.ring(data.x,data.y+.06,data.z,0xffdb87,3.8,.44)
      fx.burst(data.x,data.y+1,data.z,0xffde81,35,3,.6,1)
      break
    case 'chime':
      audio.play('pickup',panAt(data),data.interval);fx.burst(data.x,data.y,data.z,0xa0fffd,24,3,.32,1)
      if(run.chimes.size===1)toast('Bell note · +4 HP and +10% burst')
      break
    case 'charging':toast('Land hits to charge '+cast.find(c=>c.id===run.hero).power);break
    case 'revive':audio.play('upgrade');toast('Second Wind · 40 HP');break
    case 'burst':{
      const info=cast.find(c=>c.id===run.hero)
      const tint=parseInt(info.color.slice(1),16)
      toast(info.power)
      audio.play('burst')
      shake=.12;slow=.29
      for(let i=0;i<3;i++)fx.ring(p.x,p.y+i*.21,p.z,i===1?0xffedb5:tint,data*(.88+.06*i),.43+i*.13)
      fx.burst(p.x,p.y+1,p.z,tint,100,14,1.14,1)
      break
    }
    case 'save':autosave();break
    case 'danger':toast(data);audio.play('danger');break
    case 'sealed':toast('Light all five stations to wake the guardian');break
    case 'spring':
      audio.play('upgrade');fx.beam(p.x,p.y,p.z,0x66ffeb)
      toast('Wellspring · +5 max HP and full burst');break
    case 'ticket':
      if(!journal.tickets.includes(run.realm))journal.tickets.push(run.realm)
      persist()
      audio.play('upgrade');callout('Ticket '+journal.tickets.length+' / 5',run.map.memory)
      toast(journal.tickets.length===5?'The last stop has changed':'+10 max HP · Burst restored')
      break
    case 'station':
      doors.refresh(run,journal)
      if(run.cleared.size===5)audio.prepareBattle(true)
      audio.play('pickup')
      if([1,4].includes(run.cleared.size))callout(run.map.voice,radio[run.realm][run.cleared.size===1?0:1])
      if(run.cleared.size===1)toast((input.pad?'LB':'Q')+' faces the next stop · Follow the gold marker')
      if(data.index===1){
        const {start}=run.map.rail
        toast('Jump on the mint arrows to ride the skyrail')
        fx.beam(start.x,0,start.z,0x68ffcf)
      }
      if([2,3,5].includes(run.cleared.size))toast(run.cleared.size===5?'Five stations lit · Terminus open':data.name+' · Checkpoint saved')
      break
    case 'patrol':
      audio.setBattle(true);audio.play('spawn');steer=0
      if(data===patrols[0])toast('Hold '+(input.pad?'X':input.touch?'Attack':input.mouseLook?'left click':'J')+' to chain strikes')
      else if(data===patrols[1]&&run.charge===100)toast((input.pad?'RT':input.touch?'Tap Burst':'V')+'  ·  Unleash '+cast.find(c=>c.id===run.hero).power)
      else toast(data.name+'   ·   Ambush')
      break
    case 'safe':
      audio.setBattle(false);followTime=0
      if(data&&!input.mouseLook){orbit=0;steer=.95}
      break
    case 'equip':{
      const color=parseInt(data.color.slice(1),16)
      audio.play('equip')
      fx.ring(p.x,p.y,p.z,color,2.4,.48)
      fx.burst(p.x,p.y+1,p.z,color,36,3,.44,-5)
      toast(data.name+' equipped   ·   '+(input.touch?'Tap blade':'R')+' to switch')
      break
    }
    case 'finisher':{
      const color=p.blade==='ember'?0xff8627:0xd291ff
      fx.ring(p.x,p.y,p.z,color,data,.38)
      fx.ring(p.x,p.y+.13,p.z,0xffe6a3,data*.92,.29)
      fx.burst(p.x,p.y+.5,p.z,color,44,7,.4,3)
      break
    }
    case 'spawn':
      if(!introduced.has(data.kind)){
        introduced.add(data.kind)
        if(data.kind==='manta')callout('Tideweaver','Cast Starfall to interrupt its net, or run through the gap toward it.')
        if(data.kind==='hare')callout('Tickjack','It leaps twice. Strike after the second landing.')
      }
      fx.ring(data.x,data.y,data.z,0xcb53ff,1.7,.62)
      fx.burst(data.x,data.y+.1,data.z,0x9647ff,21,2.4,.42,-9)
      break
    case 'wave':
      $('#radio').textContent=''
      showWave(data,run)
      if(!run.realm&&data===2)audio.prepareBattle(true)
      audio.setBattle(true,run.realm?run.encounter.index===6:data===3);audio.play('spawn')
      if(!run.realm&&data===1){fx.burst(0,1.4,-5,0xa456ff,70,6,.43,-5);fx.ring(0,0,-5,0x9752ff,7,.6)}
      orbit=0;followTime=0
      if(!input.mouseLook){
        pitch=.145
        if(run.encounter)yaw=Math.atan2(p.x-run.encounter.x,p.z-run.encounter.z)
        else if(data>1)yaw=Math.atan2(p.x,p.z)
      }
      break
    case 'swing':
      audio.play('swing'+data);followTime=.52
      break
    case 'impact': {
      const {amount,e,heavy,magic}=data
      const color=magic?0x5cdfff:p.blade==='ember'?0xff9132:p.blade==='veil'?0xbe88ff:heavy?0xffbc53:0xffe399
      const h=e.y+(e.boss?1.56:1.04)
      damageTag(camera,e,amount,heavy)
      fx.burst(e.x,h,e.z,color,heavy?29:16,heavy?8:5,.45)
      fx.flash(e.x,h,e.z,0xffffff,heavy?2.45:1.6,.19)
      if(heavy)fx.ring(e.x,e.y,e.z,color,2.45,.29)
      hitLight.position.set(e.x,h,e.z)
      hitLight.color.setHex(color)
      flash=19
      freeze=max(freeze,heavy?.066:.032)
      shake=max(shake,heavy?.105:.042)
      audio.play(e.kind==='guard'&&(e.armored||e.broken>1)?'shield':heavy?'heavy':'hit',panAt(e))
      break
    }
    case 'eclipse':
      fx.beam(data.x,0,data.z,0xf3eeff)
      audio.play('spawn');shake=.13
      toast('Eclipse break   ·   Jump over the shockwave')
      break
    case 'warning': toast('Jump over the shockwave');break
    case 'quake':
      audio.play('quake');shake=.18
      fx.burst(data.x,.27,data.z,0xff2077,75,7,.54)
      break
    case 'kill':
      fx.burst(data.x,data.y+1.3,data.z,0xc799ff,37,4.2,.42,-4)
      if(data.boss){slow=.94;fx.beam(data.x,0,data.z,0xaf8bff)}
      audio.play('kill',panAt(data));break
    case 'cast': audio.play('cast');followTime=.62;break
    case 'beam':
      fx.beam(data.x,max(0,ground(data.x,data.z)),data.z,0x48deff)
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
      slow=.52;toast('Perfect dodge   +15 MP');audio.play('perfect');break
    case 'jump':
      audio.play('jump');fx.ring(p.x,p.y,p.z,0x68dcff,1.1,.31)
      fx.burst(p.x,p.y,p.z,0x91e8ff,11,2,.24);break
    case 'land':stepDistance=0;audio.play('land');fx.burst(p.x,p.y,p.z,0x9fdcff,14,1.7,.18);break
    case 'strike':audio.play(data.boss?'swing4':'swing2',panAt(data));break
    case 'slam':
      if(data.blast)fx.beam(data.tx,0,data.tz,0xd63194)
      else fx.ring(data.tx,0,data.tz,0xfe265a,data.rad,.25)
      break
    case 'pop':fx.burst(data.x,data.y,data.z,0xe54493);break
    case 'low': toast('Need '+run.cost+' MP');break
    case 'lock':
      if(!data&&run.live.length===0){
        if(run.phase==='explore'||run.exit){
          const goal=run.exit||(atStation(run)?run.gates[0]:run.waypoint)
          yaw=Math.atan2(p.x-goal.x,p.z-goal.z)
          pitch=run.onStairs?.3:.12;orbit=1.2
        }else toast('No target in range')
      }
      break
    case 'pickup':
      fx.burst(p.x,p.y+1,p.z,0x2beaff,45,3,.43,-5)
      audio.play('pickup')
      toast('Star shard   '+run.taken.size+' / '+shards.length+'    ·    +5 max HP')
      break
    case 'return':toast('Returned to safety');break
    case 'choice':case 'victory':case 'defeat':
      audio.setBattle(false,false,name==='victory');audio.play(name==='choice'?'upgrade':name)
      if(name==='victory'){afterGuardian();break}
      openMenu(name)
      break
    case 'gift': audio.play('upgrade');toast(data.name+'   ·   Power gained');break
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
  shade.position.set(p.x,(run.realm?run.floor:ground(p.x,p.z))+.045,p.z)
  shade.material.opacity=max(.12,.95-(p.y-shade.position.y)*.25)
  shade.visible=shade.position.y>-1
  if(p.dodge&&dt>0)fx.burst(p.x,p.y+1,p.z,0x50cfff,4,1.75,.34,-1)
  for(const [e,m] of foeModels)if(!run.foes.includes(e))removeFoe(e,m)
  for(const e of run.foes){
    let m=foeModels.get(e)
    if(!m){
      const skin=e.boss?run.realm:0
      const index=pool.findIndex(o=>o.kind===e.kind&&o.skin===skin)
      if(index!==-1)m=pool.splice(index,1)[0]
      else {
        m=createFoe(e.kind,skin);m.kind=e.kind;m.skin=skin
        m.ring=telegraph(scene);m.shadow=shadow(scene,e.r*1.35)
        scene.add(m.root)
      }
      m.root.visible=m.shadow.visible=true
      m.tag=makeTag()
      foeModels.set(e,m)
    }
    e.time=run.time+e.id*.15
    m.root.position.set(e.x,e.y,e.z);m.root.rotation.y=e.yaw
    m.shadow.position.set(e.x,e.y+.025,e.z)
    const warned=e.mode==='windup'||(e.mode==='strike'&&!e.contact)
    m.ring.update(e.tx,e.tz,e.rad,warned?(e.mode==='strike'?1:e.progress):0)
    if(warned)m.ring.root.position.y=e.y+.04
    m.update(dt,e);m.tag.update(camera,e,run.lock===e)
    if(warned&&e.ranged&&!e.boss&&dt>0)fx.flash(e.x,e.y+1.28,e.z,0xff2a78,.6+e.progress*.7,.055)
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
  const street=!run.realm&&p.z>19.5
  battle+=((run.phase==='battle'?1:run.inStreet?.64:0)-battle)*damp(3.2)
  orbit-=dt;followTime-=dt
  const autoCamera=!input.mouseLook&&orbit<=0
  const target=run.lock || (autoCamera&&followTime>0?(run.focus?.hp?run.focus:run.nearest(Infinity,yaw)):null)
  if(target){
    const a=Math.atan2(p.x-target.x,p.z-target.z)
    yaw=approachAngle(yaw,a,damp(run.lock?8:4.8))
  }
  if(input.mouseLook)steer=0
  if(steer>0){
    steer-=dt
    const t=run.realm&&run.waypoint
    yaw=approachAngle(yaw,t?Math.atan2(p.x-t.x,p.z-t.z):0,damp(5))
  }
  if(orbit<=0&&(!input.mouseLook||run.lock)){
    const high=run.realm?p.y>1:street&&p.y>1.3&&ground(p.x,p.z)>0
    const base=high?.34:street?.12:.16
    pitch+=(base-pitch)*damp(2)
  }
  if(run.ride){
    yaw=approachAngle(yaw,p.yaw,damp(7))
    pitch+=(.13-Math.atan2(p.vy,34)*.83-pitch)*damp(8)
    fx.burst(p.x,p.y+.13,p.z,0x76fff2,2,2,.22,1)
  }
  camX+=(p.x-camX)*damp(16);camZ+=(p.z-camZ)*damp(16)
  camY+=(max(-.4,p.y)-camY)*damp(run.ride?16:6.7)
  const focus=1.82+.26*battle
  const plaza=street?max(0,min(1,(p.z-93)/10)):0
  const approach=arrivalTime===null?0:max(0,1-arrivalTime/1.35)**2
  const dist=(5.84+plaza*(1.95-1.42*approach)+battle*1.66+zoom+max(0,min(2.35,(1-camera.aspect)*4)))
  const tilt=pitch+.175*battle-plaza*.033
  const radius=dist*cos(tilt)
  const right=(1-battle)*(1-plaza*.9)*min(.88,camera.aspect*.53)
  // Place the hero slightly left of the vanishing point until combat pulls back the camera.
  camera.position.set(camX+sin(yaw)*radius+cos(yaw)*right,camY+focus+dist*sin(tilt)+.28,camZ+cos(yaw)*radius-sin(yaw)*right)
  const anchor={x:camX,y:camY+1.25,z:camZ}
  const wall=run.realm?1:obstruction(anchor,camera.position,.21)
  // Pull the camera inside a narrow alley, then ease it back out on exit.
  // Very close intervening walls are cut away by the facade shader.
  const allowed=max(.47,wall)
  chaseDistance=min(allowed,chaseDistance+(allowed-chaseDistance)*damp(6.5))
  camera.position.lerp(anchor,1-chaseDistance)
  clearance=wall<.47?camera.position.distanceTo(anchor)-.12:0
  camera.rotation.set(-tilt,yaw,0,'YXZ')
  camera.position.x+=(Math.random()-.5)*shake
  camera.position.y+=(Math.random()-.5)*shake
  shake*=Math.exp(-dt*14)
  const rush=arrivalTime===null?0:sin(Math.PI*min(1,arrivalTime/1.55))
  camera.fov=54+5*rush+plaza*min(49,max(0,(1.06-camera.aspect)*67))+(run.ride?12:0)+2*battle+(1-chaseDistance)*24+(p.dodge?sin(p.dodge*Math.PI)*4:0)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
// A returning player can replay the opening without erasing any checkpoints.
newRun(false,null,new URLSearchParams(location.search).has('prologue'))
// Give the opening recordings a head start without blocking a slow connection.
await Promise.race([audio.ready,new Promise(resolve=>setTimeout(resolve,3000))])
let last=performance.now(),frames=0,total=0
function animate(now){
  const delta=(now-last)/1000
  const dt=min(.075,max(0,delta))
  last=now
  const control=input.read(dt,yaw)
  if(menu){requestAnimationFrame(animate);return}
  if(arrivalTime===0&&!arrival&&control.mag>.1){
    arrival=createArrival(scene)
    audio.play('arrival')
  }
  if(arrival){
    if(arrivalTime<.82&&arrivalTime+dt>=.82)shake=.105
    arrivalTime+=dt
    if(arrivalTime>5.5){
      arrival.dispose()
      arrival=arrivalTime=null
    }
  }
  if(transit)travel(dt)
  freeze-=dt;slow-=dt;exitDelay-=dt
  const step=freeze>0?0:slow>0?dt*.34:dt
  if(step>0&&!transit){
    const n=Math.ceil(step*75)
    for(let i=0;i<n&&!menu;i++){
      run.step(step/n,control,yaw)
      control.press.clear()
    }
  }
  if(!menu&&!transit&&exitDelay<=0){
    const gate=doors.entered(run)
    if(gate)cross(gate)
  }
  const p=run.p
  if(!transit&&!menu&&!p.airborne&&p.speed>.38&&!p.attack&&!p.dodge&&!p.dead){
    stepDistance+=p.speed*step
    if(stepDistance>.26){audio.play('step');stepDistance-=.26}
  }
  frameCamera(dt)
  arrival?.update(dt,camera)
  actors(step)
  world(run.time,camera,run.phase,run.taken,run.eclipse,run.unlocked.has('veil'),run.realm)
  signals(run,camera)
  doors.update(run,camera)
  trials(run,run.time)
  inversion=min(1,max(0,inversion+(run.eclipse?1:-1)*step*1.12))
  buildings.visible=!run.realm&&inversion<1
  if(landscape)landscape.update(run.time,camera,run)
  else city.update(step,run.time,camera,inversion,clearance)
  eclipse(camera,run.time,run.realm?inversion*.67:inversion,run.encounter)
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
