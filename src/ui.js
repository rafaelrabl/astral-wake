import {relics,spent,capacity as apCapacity,nearChest} from './relics.js'
import {Vector3} from 'three'
import {blades,upgrades,talents,criticalLevel} from './run.js'
import {cast as heroes,roman} from './line.js'
import {hazards} from './campaign.js'
import {atStation,stationOpen} from './gates.js'
import {journal} from './progress.js'
import {railMenu,chart} from './timetable.js'
import {shards} from './world.js'
const $=s=>document.querySelector(s)
const proj=new Vector3()
const overlay=$('#overlay'),menu=$('#menu'),goal=$('#goal')
const controls=[...document.querySelectorAll('#skills button')]
const waypoint=$('#waypoint'),tags=$('#tags'),health=$('#health'),capacity=$('#capacity'),arc=$('#life-arc'),mp=$('#energy'),bar=$('.bar i')
const boss=$('#boss'),bossBar=$('.bossbar i'),chain=$('#chain'),tip=$('#tip'),touchHelp=$('#touch-help')
const lookHelp=$('#look-help')
const vitals=$('#vitals'),hpLabel=$('.numbers b')
const bladeButton=$('#blade'),area=$('header h1'),shardCount=$('#shard-count'),cast=$('[data-action=cast]')
const line=$('#line'),map=$('#map'),plan=map.querySelector('canvas'),burst=$('[data-action=burst]')
const keyboards={attack:'J',cast:'K',jump:'Space',dash:'Shift',burst:'V'}
const controller={attack:'X',cast:'Y',jump:'A',dash:'B',burst:'RT'}
const unlockedBy={ember:'Clear the first patrol',veil:'Find the rooftop cache'}
const artwork={
  tide:`<path fill="currentColor" d="M40 1 47 15 43 23 43 51H36V17Z M44 10 57 13 54 18 61 19 52 24 43 21Z"/>
        <path fill="#fff" d="M40 3 40 47 36 42 36 17Z M45 13 54 14 46 17Z"/>
        <path fill="currentColor" d="M40 45Q28 52 24 37Q16 57 37 59L40 55 43 59Q64 57 56 37Q52 52 40 45Z"/>
        <path d="M30 50 Q20 68 39 70Q60 69 50 50" fill="none" stroke="#e9faff" stroke-width="2.8"/>
        <path d="M40 45 45 51 40 57 35 51Z" fill="#115679" stroke="#fff" stroke-width="1.5"/>`,
  ember:`<path fill="currentColor" d="M43 0 48 13 46 29 57 18 53 33 43 48 36 48 28 34 31 16 34 27Z"/>
         <path fill="#fffde1" d="M43 3 41 22 38 39 36 31Z M46 32 53 27 44 43Z"/>
         <path fill="currentColor" d="M40 43 51 49 63 35 60 49 45 59 40 55 35 59 20 49 17 35 29 49Z"/>
         <path d="M33 53 27 63 40 73 53 63 47 53" fill="none" stroke="#ffe8be" stroke-width="2.8"/>
         <path fill="#ffefc4" d="M40 39 46 51 40 56 34 51Z"/>`,
  veil:`<path fill="currentColor" d="M38 5 37 18 31 27 37 35 39 48 30 39 23 26Z M42 5 43 18 49 27 43 35 41 48 50 39 57 26Z"/>
        <path fill="#fff" d="M40 0 44 26 40 43 36 26Z"/>
        <path d="M27 27 37 14 M53 27 43 14" stroke="#fff" stroke-width="2.2"/>
        <path fill="currentColor" d="M39 47 18 36 24 47 17 46 30 56 40 52 50 56 63 46 56 47 62 36Z"/>
        <path d="M31 53 35 65 40 71 45 65 49 53" fill="none" stroke="#f8eeff" stroke-width="3"/>
        <path d="M40 40 47 51 40 56 33 51Z" fill="#411454" stroke="#fff" stroke-width="2"/>`,
}
function bladeIcon(id){
  return `<svg viewBox="0 0 80 80" aria-hidden="true">
    <path d="M4 23 21 5 M60 74 77 57 M9 33 30 9 M51 72 72 48" stroke="currentColor" opacity=".34" fill="none"/>
    <g transform="rotate(42 40 40)">
      <path d="M40 46V72" stroke="#d2def2" stroke-width="4"/>
      <path d="M40 65 45 72 40 79 35 72Z" fill="currentColor"/>
      ${artwork[id]}
    </g>
    <path d="M18 10 20 18 27 20 20 22 18 30 16 22 9 20 16 18Z" fill="#fff"/>
  </svg>`
}
$('#shards .max').textContent='/ '+shards.length
const set=(el,text)=>{if(el.textContent!==String(text))el.textContent=text}
const timers={}
function notify(id,text,duration){
  const el=$(id)
  clearTimeout(timers[id])
  el.textContent=text
  el.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.8},{opacity:0}],{duration})
  timers[id]=setTimeout(()=>{el.textContent=''},duration-10)
}
export function showWave(wave,run){
  const text=run.realm?(wave===1?(hazards[run.hazard]||run.title):'Wave 0'+wave):wave===3?'Final wave':'Wave 0'+wave
  notify('#banner',text,1550)
}
export function callout(who,text){notify('#radio',who+'  /  '+text,6600)}
export function toast(t){notify('#toast',t,1750)}
export function hurtFlash(){
  const el=$('#flash')
  el.style.background='radial-gradient(transparent 27%,#f321484f 85%)'
  el.animate([{opacity:1},{opacity:0}],{duration:420,fill:'forwards'})
}
function project(camera,x,y,z){
  return proj.set(x,y,z).project(camera)
}
function offset(el,x,y){
  el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)'
}
export function damageTag(camera,e,amount,heavy){
  const v=project(camera,e.x,e.y+(e.boss?2.45:1.55),e.z)
  if(v.z>1)return
  const el=document.createElement('span')
  el.className='damage'+(heavy?' large':'')
  el.textContent=amount
  offset(el,(1+v.x)*innerWidth/2+Math.random()*40-25,(1-v.y)*innerHeight/2-24)
  tags.append(el)
  setTimeout(()=>el.remove(),680)
}
export function makeTag(){
  const el=document.createElement('div')
  const edge=document.createElement('div')
  el.className='tag';edge.className='edge'
  el.innerHTML='<i></i>'
  tags.append(el,edge)
  return {
    update(camera,e,lock){
      const v=project(camera,e.x,e.y+(e.tagHeight??(e.boss?3.9:e.imp?1.64:2.16)),e.z)
      const off=v.z>1||Math.abs(v.x)>.95||Math.abs(v.y)>.94
      edge.hidden=!off||!e.hp
      el.hidden=off||!e.hp||e.boss&&!lock
      if(off){
        const angle=Math.atan2(-v.y,v.x)+(v.z>1?Math.PI:0)
        const r=Math.min((innerWidth*.5-32)/Math.abs(Math.cos(angle)),(innerHeight*.5-42)/Math.abs(Math.sin(angle)))
        const x=innerWidth*.5+Math.cos(angle)*r,y=innerHeight*.5+Math.sin(angle)*r
        edge.style.transform='translate('+x+'px,'+y+'px) rotate('+(angle+Math.PI/2)+'rad)'
      }else{
        el.classList.toggle('lock',lock)
        offset(el,(1+v.x)*innerWidth/2-27,(1-v.y)*innerHeight/2-10)
        el.firstChild.style.transform='scaleX('+e.hp/e.max+')'
      }
    },
    remove(){el.remove();edge.remove()}
  }
}
function trackGoal(run,camera){
  const {p}=run
  // Enemy bars and the attack warnings already mark an active patrol.
  const target=run.trial?.goal||run.exit||(run.phase==='explore'&&!run.inStreet&&run.waypoint)
  waypoint.hidden=!!run.ride||!target||!!(run.exit&&Math.hypot(run.p.x-target.x,run.p.z-target.z)<30&&project(camera,target.x,target.y,target.z).z<1&&Math.abs(proj.x)<.95)
  if(waypoint.hidden)return
  const d=Math.hypot(p.x-target.x,p.z-target.z)
  const v=project(camera,target.x,target.y,target.z)
  const behind=v.z>1
  const x=(1+v.x)*innerWidth/2
  const y=(1-v.y)*innerHeight/2
  const side=behind||x<40||x>innerWidth-40
  const left=behind?v.x>0:x<40
  waypoint.classList.toggle('left',side&&left)
  waypoint.classList.toggle('right',side&&!left)
  waypoint.classList.toggle('cache',!!run.onCacheRoute)
  const top=innerHeight<480?105:innerWidth<620?123:152
  const bottom=innerHeight-(innerHeight<480?105:innerWidth<620?176:199)
  waypoint.style.left=(side?(left?39:innerWidth-39):x)+'px'
  waypoint.style.top=(side?innerHeight*.49:Math.max(top,Math.min(bottom,y)))+'px'
  set(waypoint.lastElementChild,atStation(run)?'Prologue':Math.round(d)+' m')
}
function updateBlade(p,unlocked){
  if(bladeButton.dataset.id===p.blade&&bladeButton.dataset.count===String(unlocked.size))return
  const blade=blades.find(b=>b.id===p.blade)||blades[0]
  bladeButton.dataset.id=blade.id
  bladeButton.dataset.count=unlocked.size
  bladeButton.style.setProperty('--tint',blade.color)
  bladeButton.querySelector('.blade-icon').innerHTML=bladeIcon(blade.id)
  set(bladeButton.querySelector('.blade-name'),blade.name)
  bladeButton.title=blade.name+' · '+blade.desc+' · Switch blade (R)'
  bladeButton.setAttribute('aria-label',blade.name+' equipped. Switch blade')
}
export function drawHUD(run,camera,input){
  const p=run.p,explore=run.phase==='explore'
  const action=$('#interact')
  const reaction=run.counter>0&&run.nearest(16)
  action.hidden=!reaction&&!nearChest(run,journal.bag)
  if(!action.hidden){
    set(action.querySelector('span'),reaction?'Reprise':'Open chest')
    set(action.querySelector('kbd'),input.pad?'LT':input.touch?'Tap':'E')
    action.classList.toggle('counter',!!reaction)
  }
  const alive=run.live
  set(area,atStation(run)?'Starfall Station':run.area)
  const trial=$('#trial')
  trial.hidden=!run.trial?.hint
  if(!trial.hidden)set(trial,run.trial.hint)
  if(atStation(run))set(goal,journal.cleared?'Explore the station gates':'Walk into a portal or follow the tracks')
  else if(run.exit)set(goal,'Enter the gate to '+run.exit.title)
  else if(explore||run.realm)set(goal,run.objective)
  else if(run.wave)set(goal,'Wave '+run.wave+' / 3   ·   '+alive.length+' remaining')
  $('#shards').classList.toggle('tickets',!!run.realm)
  set(shardCount,run.realm?journal.tickets.length:run.taken.size)
  set($('#shards .max'),'/ '+(run.realm?5:shards.length))
  $('#shards').title=run.realm?'Lost tickets · Find all five':'Star shards · Each grants +5 max HP'
  const opening=!run.realm&&!run.gates.length&&!run.unlocked.has('ember')&&!run.wave
  line.hidden=opening||run.inStreet||(!explore&&run.phase!=='free')
  set(line.querySelector('span'),run.realm?'Map  ·  '+roman[run.realm]:'Party')
  set(line.querySelector('kbd'),input.pad?'Select':'T')
  map.hidden=!run.realm||!(explore||run.exit)
  if(!map.hidden)chart(plan,run,camera.rotation.y)
  const info=heroes.find(c=>c.id===run.hero)
  const charge=Math.floor(run.charge)
  if(burst.dataset.charge!==String(charge)||burst.dataset.hero!==run.hero){
    burst.dataset.charge=charge;burst.dataset.hero=run.hero
    set(burst.querySelector('span'),charge===100?info.power:'Burst '+charge+'%')
    burst.style.setProperty('--charge',charge+'%')
    burst.title=info.power+' · '+info.trait
    burst.classList.toggle('ready',charge===100)
  }
  updateBlade(p,run.unlocked)
  const castTitle='Starfall (K or right click) • '+run.cost+' MP'
  if(cast.title!==castTitle)cast.title=castTitle
  set(health,p.hp);set(capacity,'/ '+p.max)
  const critical=criticalLevel(p)
  if(critical!==Number(vitals.dataset.critical||0)){
    if(critical)vitals.dataset.critical=critical
    else delete vitals.dataset.critical
    set(hpLabel,critical?'LOW HP':'HP')
  }
  arc.setAttribute('stroke-dasharray',83*p.hp/p.max+' 100')
  set(mp,Math.floor(p.mp));bar.style.transform='scaleX('+p.mp/60+')'
  const warden=alive.find(e=>e.boss)
  boss.hidden=!warden
  if(warden){
    const cue=warden.riposte?(warden.contact?'Exposed  ·  Strike now':'Counter  ·  Dodge or jump'):''
    set(boss.firstElementChild,cue||run.map?.boss||'Vesper, the Hollow Crown')
    boss.classList.toggle('countering',!!cue&&!warden.contact)
    boss.classList.toggle('exposed',!!cue&&warden.contact)
    bossBar.style.transform='scaleX('+warden.hp/warden.max+')'
  }
  chain.hidden=run.chain<2
  if(!chain.hidden)set(chain.firstChild,run.chain)
  for(const b of controls){
    const a=b.dataset.action
    set(b.querySelector('kbd'),(input.pad?controller:keyboards)[a])
    b.classList.toggle('active',!!({attack:p.attack,cast:p.cast,dash:p.dodge,jump:p.airborne})[a])
    b.classList.toggle('cool',a==='cast'&&(p.mp<run.cost||p.castCd>0)||a==='dash'&&p.dashCd>0)
  }
  set(bladeButton.querySelector('kbd'),input.pad?'RB':'R')
  set($('#move-key'),input.pad?'LS':'WASD')
  $('#hud').classList.toggle('opening',opening)
  const returning=opening&&p.z>=99&&stationOpen(journal)
  $('#station-hint').hidden=$('#station-touch').hidden=!returning
  if(returning)set($('#station-key'),input.pad?'LS ↓':'S')
  tip.hidden=(input.touch&&!input.pad)||!!run.realm
  set(lookHelp,input.pad?'Right stick to look':input.mouseLook?'Move to look · C for cursor':'Click once to look')
  touchHelp.hidden=!input.touch||input.pad||!!run.realm
  const alpha=input.touched&&run.time>6||!explore||run.inStreet?'0':'1'
  tip.style.opacity=touchHelp.style.opacity=alpha
  trackGoal(run,camera)
}
function arsenal(run) {
  const lock='<svg aria-hidden="true" viewBox="0 0 16 19"><path d="M4 8V5a4 4 0 1 1 8 0v3M2 8h12v9H2Z M8 11v3" stroke="currentColor" fill="none" stroke-width="1.7"/></svg>'
  return blades.map(b=>{
    const locked=!run.unlocked.has(b.id),equipped=b.id===run.p.blade
    const action=locked?'disabled':'data-op="equip-'+b.id+'"'
    const state=locked?lock+'Locked':equipped?'Equipped':'Equip'
    return `<button class="weapon" ${action} aria-pressed="${equipped}" style="--tint:${b.color}" title="${b.desc}">
      <span class="blade-icon">${bladeIcon(b.id)}</span>
      <span class="weapon-title">${b.name}</span><span class="weapon-state">${state}</span>
      <span class="weapon-desc">${locked?unlockedBy[b.id]:b.desc}</span>
    </button>`
  }).join('')
}

function pauseScreen(run,input,sound){
  const touch=matchMedia('(pointer:coarse)').matches
  const triple=run.gifts.has('wings')
  const rows=input.pad?[['LS','Move'],['RS','Look'],['X','Hold to chain'],['Y','Starfall'],['A','Jump'],['B','Dodge'],['LB','Lock on'],['RB','Switch blade'],['RT','Burst'],['Select','Route map'],['D-pad','Navigate'],['Start','Pause']]:touch
    ?[['Left','Drag to move'],['Right','Drag to look'],['Attack','Hold to chain'],['Jump',triple?'Tap three times':'Tap twice'],['Starfall',run.cost+' MP'],['Blade','Tap to switch'],['Burst','Use at 100%'],['Ticket','Route map']]
    :[['WASD','Move'],['Mouse','Look around'],['Click','Enable look'],['C','Toggle cursor'],['J / LMB','Hold to chain'],['K / RMB','Starfall · '+run.cost+' MP'],['Shift','Dodge'],['Space',triple?'Triple jump':'Double jump'],['Q','Lock on / off'],['R','Switch blade'],['V','Burst'],['T','Route map']]
  rows.push([input.pad?'LT':touch?'Tap':'E','Open / Reprise'])
  if(!input.pad&&!touch)rows.push(['I','Equipment'])
  const powers=[...upgrades,...talents].filter(u=>run.gifts.has(u.id))
  const perks=powers.length
    ?powers.map(u=>`<span title="${u.desc}">${u.name}</span>`).join('')
    :'<p>Clear patrols and waves to gain powers.</p>'
  const district=run.p.z>19.5&&!run.wave
  const route=run.realm||district?'':'<button data-op="restart">Restart square</button>'
  const levels=['Music','Effects'].map(title=>{
    const key=title.toLowerCase(),v=Math.round(sound.mix[key]*100)
    return '<label>'+title+'<input type="range" min="0" max="100" data-mix="'+key+'" value="'+v+'"><output>'+v+'%</output></label>'
  }).join('')
  const advice=run.inStreet||run.phase==='battle'?'Perfect dodge, then '+(input.pad?'press LT':touch?'tap Reprise':'press E')+' to counter with Reprise.':run.realm?(run.hazardTip||'Land hits to charge your burst. Use it to clear incoming shots.'):!run.station&&stationOpen(journal)?'To resume your journey, enter the clock tower behind the starting point.':district?'Double jump onto gold-edged canopies to reach the rooftops.':'Strike to restore MP. Dodge just before a hit to slow time.'
  const song=sound.song.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
  return `<div class="pause-head">
    ${$('.crest').outerHTML}
    <div><div class="eyebrow">${atStation(run)?'Starfall Station':run.area}</div><h2 id="menu-title">Paused</h2></div>
    <div class="stats">
      <span><b>${run.realm?journal.tickets.length+' / 5':run.taken.size+' / '+shards.length}</b> ${run.realm?'Tickets':'Star shards'}</span>
      <span><b>${run.kills}</b> Defeated</span>
      <span><b>${run.best}</b> Best chain</span>
    </div>
    <button class="primary" data-op="resume">Resume${input.pad?'<kbd>Start</kbd>':touch?'':'<kbd>Esc</kbd>'}</button>
  </div>
  <div class="pause-main">
    <section class="arsenal">
      <h3>Arsenal <small>${run.unlocked.size} / ${blades.length}</small></h3>
      ${arsenal(run)}
    </section>
    <section class="field-guide">
      <h3>Controls</h3>
      <div class="guide">${rows.map(([k,a])=>`<span><kbd>${k}</kbd>${a}</span>`).join('')}</div>
      <h3>Powers</h3><div class="perks">${perks}</div>
    </section>
  </div>
  <div class="mix">${levels}</div>
  <div class="now-playing">♫ &nbsp;${song} &nbsp;·&nbsp; <a href="https://www.scottbuckley.com.au/library/" target="_blank" rel="noopener">Scott Buckley</a> &nbsp;·&nbsp; <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> &nbsp;·&nbsp; Game edit</div>
  <div class="pause-foot"><p>${advice}</p><button data-op="gear">Equipment</button><button data-op="journey">${run.realm?'Map & party':'Party'}</button>${route}${run.realm?'':'<button data-op="explore">New run</button>'}</div>`
}
export function closeMenu(){overlay.hidden=true;menu.innerHTML=''}
export function showMenu(type,run,click,sound,input){
  menu.dataset.screen=type
  const actions=(a,b)=>'<div class="actions"><button class="primary" data-op="'+a[0]+'">'+a[1]+'</button><button data-op="'+b[0]+'">'+b[1]+'</button></div>'
  const newRun=['explore','New run']
  const pills=run.gifts.size?'<p class="details">'+[...upgrades,...talents].filter(u=>run.gifts.has(u.id)).map(u=>u.name).join(' · ')+'</p>':''
  const title=(k,t)=>'<div class="eyebrow">'+k+'</div><h2 id="menu-title">'+t+'</h2>'
  const rail=railMenu(type,run)
  menu.classList.toggle('rail',!!rail)
  if(rail){
    menu.innerHTML=rail
    if($('#atlas'))chart($('#atlas'),run,run.p.yaw)
  }else if(type==='gear'){
    menu.innerHTML=equipment(run)
  }else if(type==='pause'){
    menu.innerHTML=pauseScreen(run,input,sound)
    for(const slider of menu.querySelectorAll('[data-mix]')){
      slider.oninput=()=>{
        sound.level(slider.dataset.mix,+slider.value/100)
        slider.nextElementSibling.textContent=slider.value+'%'
      }
      slider.onchange=()=>sound.play('click')
    }
  }else if(type==='choice'){
    const milestone=run.realm?run.map.courts[run.checkpoint].name+'  ·  Signal lit':run.streetChoice?(run.p.y>6?'Sentries defeated':'Street cleared'):'Wave 0'+run.wave+' complete'
    menu.innerHTML=title(milestone,'Choose a power')+'<p>Recover 35 HP and all MP.</p><div class="choices">'+run.options.map((o,i)=>{
      const icon=$('[data-action='+o.icon+'] svg').outerHTML
      return '<button data-op="'+i+'">'+icon+'<h3>'+o.name+'</h3><p>'+o.desc+'</p><kbd>'+(i+1)+'</kbd></button>'
    }).join('')+'</div>'
  }else{
    const retry=['restart',run.wave?'Retry square':'Retry district']
    menu.innerHTML=title(run.area,'Fallen')+
      '<p>'+run.kills+' defeated &nbsp; · &nbsp; '+run.best+' best chain &nbsp; · &nbsp; '+run.taken.size+'/'+shards.length+' shards</p>'+
      '<p class="details">Combat time &nbsp; '+Math.floor(run.elapsed/60)+':'+String(Math.floor(run.elapsed%60)).padStart(2,'0')+'</p>'+pills+actions(retry,newRun)
  }
  overlay.hidden=false
  overlay.scrollTop=0
  menu.tabIndex=-1
  menu.focus({preventScroll:true})
  for(const b of menu.querySelectorAll('button[data-op]')){
    b.onclick=()=>click(b.dataset.op)
    b.onpointerenter=()=>sound.play('select')
  }
}

function equipment(run){
  const bag=journal.bag
  const here=run.chests.filter(c=>bag.opened.includes(c.id)).length
  const ap=apCapacity(bag),used=spent(bag)
  const section=type=>relics.filter(r=>r.type===type&&bag.opened.includes(r.id)).map(r=>{
    const active=run.gear.has(r.id)
    const blocked=!active&&r.cost>ap-used
    return `<button data-op="item-${r.id}" class="relic" aria-pressed="${active}" ${blocked?'disabled':''}>
      <i aria-hidden="true"></i><b>${r.name}</b>
      <small>${active?(r.cost?'On · ':'Equipped'):blocked?'Need  ':''}${r.cost?r.cost+' AP':active?'':'Equip'}</small>
      <span>${r.desc}</span></button>`
  }).join('')||'<p class="empty">Open chests to discover '+type.toLowerCase()+'s.</p>'
  const hint=run.realm
    ?(run.realm>2?'Check the springs, ':'Check the platform, ')+'the floating stairs and the ledge off the high bridge.'
    :'Look for gold on the main street and the west rooftops.'
  const pips=Array.from({length:ap},(_,i)=>'<i class="'+(i<used?'used':'')+'"></i>').join('')
  return `<div class="gear-head"><div class="eyebrow">${run.map?.name||'Eclipse City'} &nbsp; / &nbsp; ${here} of ${run.chests.length} chests</div>
    <button data-op="back" class="primary">Back</button>
    <h2 id="menu-title">Equipment</h2></div>
    <div class="loadout"><section><h3>Charms <small>Choose one</small></h3>${section('Charm')}</section>
    <section><h3>Skills <small class="points">${pips} ${used} / ${ap} AP</small></h3>${section('Skill')}</section></div>
    <div class="gear-end"><span>${bag.opened.length} / ${relics.length} chests</span> ${here<run.chests.length?hint:'All chests found here.'} Toggle skills to free up AP.</div>`
}
