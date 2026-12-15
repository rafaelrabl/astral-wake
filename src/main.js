import {createTreasure} from './treasure.js'
import {collect,treasureFor,nearChest,toggle} from './relics.js'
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
import {Run,criticalLevel} from './run.js'
import {Campaign,loadout} from './campaign.js'
import {cast,radio,ending,homecoming,tileAt} from './line.js'
import {makeDoors} from './doors.js'
import {atEntrance,atStation,stationEntrance,stationOpen,completeJourney,remember} from './gates.js'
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
const treasure=createTreasure(scene)
const bag=journal.bag
const loot=$('#loot')
let lootTimeout
function syncGear(){
  run.gear=new Set(bag.skills)
  if(bag.charm)run.gear.add(bag.charm)
}
function openChest(c){
  if(!collect(bag,c.id))return
  syncGear()
  treasure.open(c.id)
  persist()
  audio.play('upgrade',panAt(c))
  fx.ring(c.x,c.y+.14,c.z,c.hue,3,.52)
  fx.burst(c.x,c.y+.94,c.z,c.hue,28,2.7,.76,1)
  loot.querySelector('small').textContent=c.type+'  /  '+(run.gear.has(c.id)?'Equipped':c.type==='Prism'?'Absorbed':'Collected')+'  ·  '+(input.pad||input.touch?'Pause':'I')+' for gear'
  loot.querySelector('b').textContent=c.name
  loot.querySelector('span').textContent=c.desc
  loot.hidden=false
  loot.getAnimations().forEach(a=>a.cancel())
  loot.animate([{opacity:0,translate:'-24px 0'},{opacity:1,translate:'0 0',offset:.09},{opacity:1,offset:.87},{opacity:0}],{duration:3800})
  clearTimeout(lootTimeout)
  lootTimeout=setTimeout(()=>loot.hidden=true,3790)
}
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
function newRun({atSquare=false,station=false,save=null}={}){
  run=new Run(city.colliders,event)
  run.station=station
  if(save)run.restoreSquare(save)
  if(atSquare){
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
    if(id===0){
      if(!run.realm&&run.phase==='explore'){
        // Keep the current patrol rewards even if the player doubles back.
        run.saveSquare()
        const {hp,mp}=run.p,charge=run.charge
        newRun({station:true,save:run.squareSave})
        Object.assign(run.p,{hp,mp})
        run.charge=charge
      }else newRun({station:true})
    }else if(id===-1){
      run.saveSquare()
      newRun({atSquare:true,save:run.squareSave})
    }else{
      const carry=run.phase==='free'&&(!run.realm||id===run.realm+1)
      depart(id,journal.routes?.[id]??(carry?loadout(run):{}))
    }
    fx.burst(run.p.x,run.p.y+1,run.p.z,gate.hue,52,5,.85,1)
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
  loot.hidden=true
  run.chests=treasureFor(run.map)
  treasure.refresh(run.chests,new Set(bag.opened))
  syncGear()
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
  yaw=battle=zoom=freeze=slow=shake=orbit=followTime=0
  camX=run.p.x;camY=run.p.y;camZ=run.p.z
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
  if(action==='gear'){previousMenu=from;openMenu('gear');return}
  if(action.startsWith('item-')){
    if(toggle(bag,action.slice(5))){syncGear();persist()}
    openMenu('gear')
    $('#menu [data-op="'+action+'"]')?.focus()
    return
  }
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
  if(action==='explore')newRun()
  if(action==='restart'){
    const arena=run.wave>0||(!run.p.dead&&run.p.z<19.5)
    if(arena&&!run.squareSave)run.saveSquare()
    newRun({atSquare:arena,save:arena?run.squareSave:null})
    if(arena&&action==='restart'){run.p.z=camZ=-1.42;run.startWave()}
  }
  if(/^[012]$/.test(action))run.choose(Number(action))
  input.resume()
}
function openMenu(type){
  menu=type
  audio.critical(0)
  input.reset()
  input.releaseMouse()
  showMenu(type,run,onMenu,audio,input)
}
function journey(){
  if(menu==='journey'||menu==='gear')onMenu('back')
  else if(!menu&&run.phase!=='dying'){previousMenu='';openMenu('journey')}
}
function pause(){
  if(transit)return
  if(menu==='journey'||menu==='gear')onMenu('back')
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
  if(key==='KeyI'){
    if(menu==='gear')onMenu('back')
    else if(!menu&&run.phase!=='dying'){previousMenu='';openMenu('gear')}
    else if(menu==='pause')onMenu('gear')
    return true
  }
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
      camX=p.x;camY=p.y;camZ=p.z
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
        fx.beam(start.x,start.y,start.z,0x68ffcf)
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
      audio.eclipse()
      fx.beam(data.x,data.y,data.z,0xf3eeff)
      audio.play('spawn');shake=.13
      toast('Eclipse break   ·   Jump over the shockwave')
      break
    case 'warning': toast('Jump over the shockwave');break
    case 'riposte':
      audio.play('danger',panAt(data))
      fx.flash(data.x,data.y+2,data.z,0xff2649,3.8,.29)
      break
    case 'quake':
      audio.play('quake');shake=.18
      fx.burst(data.x,data.y+.27,data.z,0xff2077,75,7,.54)
      break
    case 'release':{
      const beacon=data.kind==='beacon',color=beacon?0x62ffdf:0xffc24c
      audio.play(beacon?'upgrade':'perfect',panAt(data))
      fx.ring(data.x,data.y,data.z,color,18,.64)
      fx.ring(data.x,data.y+.22,data.z,0xfff6de,9,.42)
      fx.burst(data.x,data.y+.35,data.z,color,64,7,.65,-5)
      hitLight.position.set(data.x,data.y+1,data.z)
      hitLight.color.setHex(color);flash=38
      break
    }
    case 'kill':
      fx.burst(data.x,data.y+1.3,data.z,0xc799ff,37,4.2,.42,-4)
      if(data.boss){slow=.94;fx.beam(data.x,data.y,data.z,0xaf8bff)}
      if(!data.released)audio.play('kill',panAt(data))
      break
    case 'cast': audio.play('cast');followTime=.62;break
    case 'beam':{
      const y=data.y??max(0,ground(data.x,data.z))
      fx.beam(data.x,y,data.z,0x48deff)
      hitLight.position.set(data.x,y+1,data.z);hitLight.color.setHex(0x73caff);flash=41
      break
    }
    case 'hurt':
      shake=.17;freeze=.058;hurtFlash();audio.play('hurt')
      fx.burst(p.x,p.y+1,p.z,0xff4444,14,4.6)
      break
    case 'dodge':
      fx.ring(p.x,p.y,p.z,0x78edff,run.gifts.has('blink')?3.8:1.4)
      audio.play('dodge');break
    case 'reprise':
      for(let i=0;i<18;i++){
        const f=i/17
        fx.flash(p.x+(data.x-p.x)*f,p.y+1+(data.y-p.y)*f+.64*sin(f*Math.PI),p.z+(data.z-p.z)*f,0xffefb5,1.08,.24)
      }
      shake=.12;audio.play('burst');toast('Reprise')
      break
    case 'perfect':
      slow=.52;toast('Perfect dodge   +15 MP');audio.play('perfect');break
    case 'jump':
      audio.play('jump');fx.ring(p.x,p.y,p.z,0x68dcff,1.1,.31)
      fx.burst(p.x,p.y,p.z,0x91e8ff,11,2,.24);break
    case 'land':stepDistance=0;audio.play('land');fx.burst(p.x,p.y,p.z,0x9fdcff,14,1.7,.18);break
    case 'strike':audio.play(data.boss?'swing4':'swing2',panAt(data));break
    case 'slam':
      if(data.riposte){
        shake=.16
        audio.play('quake',panAt(data))
        fx.burst(data.tx,data.y+.35,data.tz,0xff6645,56,8,.35)
      }
      if(data.blast)fx.beam(data.tx,data.y,data.tz,0xd63194)
      else fx.ring(data.tx,data.y,data.tz,0xfe265a,data.rad,.25)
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
    case 'return':
      if(run.realm){camX=p.x;camY=p.y;camZ=p.z}
      toast('Returned to safety');break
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
    waveFX.position.set(pulse.x,pulse.y+.02,pulse.z)
    waveFX.scale.set(pulse.r,1,pulse.r)
  }
  const p=run.p
  hero.root.position.set(p.x,p.y,p.z)
  hero.root.rotation.y=p.yaw
  p.time=run.time
  hero.update(dt,p)
  shade.position.set(p.x,(run.realm?run.floor:ground(p.x,p.z))+.045,p.z)
  // Align the contact shadow with the bridge, including downhill travel.
  const tile=run.realm&&tileAt(run.map,p.x,p.z)
  const slope=Math.atan(tile?.grade||0)
  shade.rotation.set(-Math.PI/2-(tile?.axis==='z'?slope:0),0,tile?.axis==='x'?slope:0,'ZXY')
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
    m.ring.update(e.tx,e.y,e.tz,e.rad,warned?(e.mode==='strike'?1:e.progress):0)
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
    const high=street&&p.y>1.3&&ground(p.x,p.z)>0
    let base=high?.34:street?.12:.16
    if(run.realm&&!run.ride){
      // Anticipate a ramp instead of pitching down just because the station
      // is high. A gap or a jump still needs a clear view of the landing.
      const floor=run.floor
      const ahead=run.floorAt(p.x-8*sin(yaw),p.z-8*cos(yaw))
      if(p.airborne||run.onStairs)base=.31
      else if(floor>=0&&ahead>=0)base=.16-max(-.25,min(.21,Math.atan2(ahead-floor,8)*.68))
    }
    pitch+=(base-pitch)*damp(2)
  }
  if(run.ride){
    yaw=approachAngle(yaw,p.yaw,damp(7))
    pitch+=(.13-Math.atan2(p.vy,34)*.83-pitch)*damp(8)
    fx.burst(p.x,p.y+.13,p.z,0x76fff2,2,2,.22,1)
  }
  camX+=(p.x-camX)*damp(16);camZ+=(p.z-camZ)*damp(16)
  const ledge=run.realm&&!run.ride&&run.floor<0?run.lastGround.y:0
  camY+=(max(ledge-.4,p.y)-camY)*damp(run.ride?16:6.7)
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
  // Looking down a steep bridge can put the camera behind its uphill lip.
  // Lift only as far as necessary and keep the hero framed at that angle.
  let viewTilt=tilt
  if(run.realm&&!run.ride){
    const deck=run.floorAt(camera.position.x,camera.position.z)
    if(deck+.48>camera.position.y){
      const lift=deck+.48-camera.position.y
      camera.position.y+=lift
      viewTilt=Math.atan2(dist*sin(tilt)+lift,radius)
    }
  }
  camera.rotation.set(-viewTilt,yaw,0,'YXZ')
  camera.position.x+=(Math.random()-.5)*shake
  camera.position.y+=(Math.random()-.5)*shake
  shake*=Math.exp(-dt*14)
  const rush=arrivalTime===null?0:sin(Math.PI*min(1,arrivalTime/1.55))
  camera.fov=54+5*rush+plaza*min(49,max(0,(1.06-camera.aspect)*67))+(run.ride?12:0)+2*battle+(1-chaseDistance)*24+(p.dodge?sin(p.dodge*Math.PI)*4:0)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
// The public site, installed app and portable copy all start on the street.
newRun()
let atClock=false
// Give the opening recordings a head start without blocking a slow connection.
await Promise.race([audio.ready,new Promise(resolve=>setTimeout(resolve,3000))])
let last=performance.now(),frames=0,total=0
function animate(now){
  const delta=(now-last)/1000
  const dt=min(.075,max(0,delta))
  last=now
  const control=input.read(dt,yaw)
  if(menu){requestAnimationFrame(animate);return}
  if(arrivalTime===0&&!arrival&&control.mag>.1&&cos(control.direction)>.1){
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
    if(control.press.has('interact')){
      const chest=nearChest(run,bag)
      if(chest){openChest(chest);control.press.delete('interact')}
      else if(!run.counter&&!input.pad&&!input.touch)control.press.add('cast')
    }
    const n=Math.ceil(step*75)
    for(let i=0;i<n&&!menu;i++){
      run.step(step/n,control,yaw)
      control.press.clear()
    }
  }
  if(!menu&&!transit&&exitDelay<=0){
    const gate=doors.entered(run)
    const inside=atEntrance(run)
    if(gate)cross(gate)
    else if(inside&&!atClock){
      if(stationOpen(journal))cross(stationEntrance)
      else toast('Station closed · Defeat Vesper in Eclipse Square')
    }
    atClock=inside
  }
  const p=run.p
  audio.critical(menu||transit||muted||document.hidden||run.phase==='free'?0:criticalLevel(p))
  if(!transit&&!menu&&!p.airborne&&p.speed>.38&&!p.attack&&!p.dodge&&!p.dead){
    stepDistance+=p.speed*step
    if(stepDistance>.26){audio.play('step');stepDistance-=.26}
  }
  frameCamera(dt)
  arrival?.update(dt,camera)
  actors(step)
  treasure.update(step,run.time)
  world(run.time,camera,run.phase,run.taken,run.eclipse,run.unlocked.has('veil'),run.realm)
  signals(run,camera)
  doors.update(run,camera)
  trials(run,run.time)
  inversion=min(1,max(0,inversion+(run.eclipse?1:-1)*step*1.12))
  buildings.visible=!run.realm&&inversion<1
  if(landscape)landscape.update(run.time,camera,run)
  else city.update(step,run.time,camera,inversion,clearance)
  eclipse(camera,run.time,run.realm?inversion*.67:inversion,run.encounter)
  fx.update(step,run.time,camera,run.p,run.realm)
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
