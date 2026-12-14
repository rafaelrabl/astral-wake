import {Vector3} from 'three'
import {upgrades} from './run.js'
import {seal} from './world.js'
const $=s=>document.querySelector(s)
const proj=new Vector3()
const overlay=$('#overlay'),menu=$('#menu'),goal=$('#goal')
const controls=[...document.querySelectorAll('#skills button')]
const waypoint=$('#waypoint'),tags=$('#tags'),health=$('#health'),capacity=$('#capacity'),arc=$('#life-arc'),mp=$('#energy'),bar=$('.bar i')
const boss=$('#boss'),bossBar=$('.bossbar i'),chain=$('#chain'),tip=$('#tip'),touchHelp=$('#touch-help')
const set=(el,text)=>{if(el.textContent!==String(text))el.textContent=text}
const timers={}
function notify(id,text,duration){
  const el=$(id)
  clearTimeout(timers[id])
  el.textContent=text
  el.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.8},{opacity:0}],{duration})
  timers[id]=setTimeout(()=>{el.textContent=''},duration-10)
}
export function showWave(wave){notify('#banner',wave===3?'Final wave':'Wave 0'+wave,1550)}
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
  const v=project(camera,e.x,e.boss?2.45:1.55,e.z)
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
      const v=project(camera,e.x,e.boss?3.9:e.imp?1.64:2.16,e.z)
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
export function drawHUD(run,camera,input){
  const p=run.p,explore=run.phase==='explore'
  const alive=run.live
  set(goal,explore?'Approach the rift':run.phase==='free'?'Eclipse restored  ·  Find the star shards':'Wave '+run.wave+' / 3   ·   '+alive.length+' remaining')
  if(run.phase==='free'&&run.taken.size===5)set(goal,'All star shards recovered')
  set($('#shard-count'),run.taken.size)
  set(health,p.hp);set(capacity,'/ '+p.max)
  arc.setAttribute('stroke-dasharray',83*p.hp/p.max+' 100')
  set(mp,Math.floor(p.mp));bar.style.transform='scaleX('+p.mp/60+')'
  const warden=alive.find(e=>e.boss)
  boss.hidden=!warden
  if(warden)bossBar.style.transform='scaleX('+warden.hp/warden.max+')'
  chain.hidden=run.chain<2
  if(!chain.hidden)set(chain.firstChild,run.chain)
  for(const b of controls){
    const a=b.dataset.action
    b.classList.toggle('active',!!({attack:p.attack,cast:p.cast,dash:p.dodge,jump:p.airborne})[a])
    b.classList.toggle('cool',a==='cast'&&(p.mp<run.cost||p.castCd>0)||a==='dash'&&p.dashCd>0)
  }
  tip.hidden=input.touch
  touchHelp.hidden=!input.touch
  const alpha=input.touched&&run.time>4||!explore?'0':'1'
  tip.style.opacity=touchHelp.style.opacity=alpha
  waypoint.hidden=!explore
  if(explore){
    const v=project(camera,seal.x,3.8,seal.z)
    const off=v.z>1||Math.abs(v.x)>.93
    const x=off? (v.x*(v.z>1?-1:1)>0?.96:.04):(1+v.x)*.5
    waypoint.style.left=x*100+'%'
    waypoint.style.top=(off?50:Math.min(85,Math.max(14,(1-v.y)*50)))+'%'
    set(waypoint.lastElementChild,Math.round(Math.hypot(p.x-seal.x,p.z-seal.z))+' m')
  }
}
export function closeMenu(){overlay.hidden=true;menu.innerHTML=''}
export function showMenu(type,run,click,sound){
  const actions=(a,b)=>'<div class="actions"><button class="primary" data-op="'+a[0]+'">'+a[1]+'</button><button data-op="'+b[0]+'">'+b[1]+'</button></div>'
  const restart=['restart','New run']
  const pills=run.gifts.size?'<p class="details">'+upgrades.filter(u=>run.gifts.has(u.id)).map(u=>u.name).join(' · ')+'</p>':''
  const title=(k,t)=>'<div class="eyebrow">'+k+'</div><h2>'+t+'</h2>'
  if(type==='pause'){
    const rows=[['WASD','Move'],['Drag','Rotate camera'],['J','Attack · hold to chain'],['K','Starfall · '+run.cost+' MP'],['Shift','Dodge'],['Space','Double jump'],['Q','Lock on / off'],['M','Sound on / off']]
    menu.innerHTML=title('Astral Wake','Paused')+
    '<p>Enter the rift and survive three waves.</p><div class="guide">'+rows.map(([k,a])=>'<span><kbd>'+k+'</kbd>'+a+'</span>').join('')+
    '</div><p>Strike to refill MP. Dodge just before a hit to slow time.</p><p class="details">Each blue shard grants 5 max HP for this run.</p>'+pills+actions(['resume','Resume'],restart)
  }else if(type==='choice'){
    menu.innerHTML=title('Wave 0'+run.wave+' complete','Choose a power')+'<p>Recover 35 HP and all MP before the next wave.</p><div class="choices">'+run.options.map((o,i)=>{
      const icon=$('[data-action='+o.icon+'] svg').outerHTML
      return '<button data-op="'+i+'">'+icon+'<h3>'+o.name+'</h3><p>'+o.desc+'</p><kbd>'+(i+1)+'</kbd></button>'
    }).join('')+'</div>'
  }else{
    const win=type==='victory'
    menu.innerHTML=title('Eclipse Square',win?'Rift sealed':'Fallen')+
      '<p>'+run.kills+' defeated &nbsp; · &nbsp; '+run.best+' best chain &nbsp; · &nbsp; '+run.taken.size+'/5 shards</p>'+
      '<p class="details">Combat time &nbsp; '+Math.floor(run.elapsed/60)+':'+String(Math.floor(run.elapsed%60)).padStart(2,'0')+'</p>'+pills+
      actions(win?['free','Explore the city']:['restart','Try again'],win?restart:['explore','Return to plaza'])
  }
  overlay.hidden=false
  for(const b of menu.querySelectorAll('button')){
    b.onclick=()=>click(b.dataset.op)
    b.onpointerenter=()=>sound.play('select')
  }
}
