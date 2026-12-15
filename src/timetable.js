import {cast,roman,ending} from './line.js'
import {stationOpen} from './gates.js'
import {journal} from './progress.js'

const {min,max,PI}=Math
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const key=(op,name,primary=false)=>'<button data-op="'+op+'" '+(primary?'class="primary"':'')+'>'+name+'</button>'
const disc=(c,x,z,r,fill)=>{
  c.beginPath();c.arc(x,z,r,0,PI*2);c.fillStyle=fill;c.fill()
}
export function chart(canvas,run,angle){
  const c=canvas.getContext('2d')
  const {tiles,roads,courts,items}=run.map
  const size=canvas.width
  const xs=tiles.map(t=>t.x),zs=tiles.map(t=>t.z)
  const left=min(...xs),right=max(...xs),top=min(...zs),bottom=max(...zs)
  const scale=(size*.79)/max(right-left,bottom-top)
  const X=t=>size/2+scale*(t.x-(left+right)/2)
  const Z=t=>size/2+scale*(t.z-(top+bottom)/2)
  const r=size/36
  c.clearRect(0,0,size,size)
  c.lineCap='round'
  for(const t of roads){
    c.lineWidth=r*(t.to.index==null?.32:.56)
    c.strokeStyle=t.to.index==null?'#65c7ce':'#6d8caf'
    c.beginPath();c.moveTo(X(t.from),Z(t.from));c.lineTo(X(t.to),Z(t.to));c.stroke()
  }
  for(const [i,t] of items.entries()){
    if(!run.taken.has(i)&&t.kind!=='ticket')disc(c,X(t),Z(t),r*.75,'#68ffef')
  }
  for(const t of courts){
    const x=X(t),z=Z(t)
    const done=run.cleared.has(t.index)
    const color=t.index===6?'#fa8da9':done?'#71b8ed':'#ffce70'
    if(!t.index||t.index>6){disc(c,x,z,r*.48,'#a5c7e4');continue}
    disc(c,x,z,r*1.35,'#0c182b')
    disc(c,x,z,r*1.05,color)
    if(done)disc(c,x,z,r*.76,'#0c182b')
    if(t.index===6)disc(c,x,z,r*.5,'#651653')
  }
  const rail=run.map.rail
  if(run.cleared.has(1)&&!run.cleared.has(rail.end.index)){
    c.setLineDash([r*.7,r*.65])
    c.strokeStyle='#71ffdb';c.lineWidth=r*.38
    c.beginPath()
    for(const q of rail.clearance)c.lineTo(X(q),Z(q))
    c.stroke()
    c.setLineDash([])
  }
  for(const g of run.gates){
    disc(c,X(g),Z(g),r*.69,'#08172a')
    disc(c,X(g),Z(g),r*.48,g.id?'#92edff':'#ffe6b7')
    disc(c,X(g),Z(g),r*.29,'#142d40')
  }
  c.save()
  c.translate(X(run.p),Z(run.p));c.rotate(-angle)
  c.beginPath();c.moveTo(0,-r*1.95);c.lineTo(r*1.2,r*1.34);c.lineTo(0,r*.86);c.lineTo(-r*1.2,r*1.34);c.closePath()
  c.strokeStyle='#162544';c.lineWidth=r*.45;c.stroke()
  c.fillStyle='#fff';c.fill()
  c.restore()
}
const label=(n,text)=>'<div class="eyebrow">'+n+'</div><h2 id="menu-title">'+text+'</h2>'
const ticketMark='<svg class="ticket-stamp" viewBox="0 0 96 52"><path d="M1 1h94v17a8 8 0 0 0 0 16v17H1V34a8 8 0 0 0 0-16Z M68 2v48 M14 26l20-4 5-15 4 15 18 4-18 4-4 15-5-15Z"/><circle cx="39" cy="26" r="13"/><path stroke-width="2.8" d="M76 11v30m5-30v30m7-30v30"/></svg>'
export function railMenu(type,run){
  const {realm:n,map}=run
  const download=globalThis.__GAME_FILES__?'':'<a href="/Astral-Wake.html" download="Astral-Wake.html">Download offline</a>'
  const stamp='<div class="stub">'+ticketMark+'<span>'+journal.tickets.length+' / 5 tickets</span></div>'
  if(type==='journey'){
    const active=run.inStreet||run.phase==='battle'
    const hero=cast.find(c=>c.id===run.hero)
    const message=n?(journal.tickets.includes(n)?map.memory:map.clue):
      run.exit?'Walk through the gate in Eclipse Square to board the train.':
      !run.gates.length&&stationOpen(journal)?'To continue your journey, walk through the clock tower doors behind the starting point. Take the right portal inside the station.':
      !run.gates.length?'Follow the tracks to Eclipse Square. Defeat Vesper to board the last train.':
      'At Starfall Station, take the right portal to continue your journey or the left one for a quick battle. Head straight ahead to replay the prologue.'
    const done=run.phase==='free'
    const summary=n?(done?(n===5?ending(journal.tickets):map.end):map.line):'A train lost eleven years ago has pulled into Starfall Arcade. Riven’s sister is still at the wheel.'
    return '<div class="rail-top">'+label(n?'Chapter '+roman[n]+'  /  The Last Train':'Starfall Station',n?map.name:'The Last Train')+stamp+'</div>'+
    '<div class="rail-grid"><section>'+
    (n?'<canvas id="atlas" width="520" height="520" aria-label="Map of '+map.name+'"></canvas><div class="legend"><span>Station</span><span>Spring</span><span>Guardian</span><span>Gate</span></div>':
    '<p class="lead">'+summary+'</p>')+
    '<p class="travel-hint">'+message+'</p></section><section><h3>Party</h3><div class="passengers">'+
    cast.map(c=>{
      const locked=journal.cleared<c.unlock
      return '<button style="--ink:'+c.color+'" '+(locked||active?'disabled':'data-op="hero-'+c.id+'"')+' aria-pressed="'+(run.hero===c.id)+'"><b>'+c.name+'</b><small>'+(locked?'Clear '+roman[c.unlock]:c.title)+'</small></button>'
    }).join('')+'</div><p class="ability"><b style="color:'+hero.color+'">'+hero.power+'</b> · '+hero.trait+(active?' Switch between fights.':'')+'</p>'+
    (n?'<h3>'+(done?'Line restored':map.voice)+'</h3><p class="travel-hint">'+summary+'</p><p class="travel-hint">Gold gates at cleared stations lead home. You keep your checkpoint in each world.</p>':
    (run.gates.length?'<h3>Station gates</h3><p class="travel-hint">Defeat guardians to open more portals around the plaza. Step into a gate to revisit that world. Your progress saves at each station.</p>':'<h3>Across the rooftops</h3><p class="travel-hint">Double jump onto the gold awnings. Follow the violet light to find a hidden blade.</p>')+'<div class="board">'+download+'</div>')+
    '</section></div><div class="rail-foot"><span>'+(n?'Travel time  '+clock(run.clock)+'  ·  '+min(5,run.cleared.size)+'/5 stations lit  ·  '+run.kills+' defeated':journal.cleared+' / 5 worlds cleared')+'</span>'+key('back','Back',true)+'</div>'
  }
  if(type==='defeat'&&n)return label(map.name,'Missed connection')+
    '<p>'+(run.encounter?.index===6?map.hint:'Dodge through a warning circle just before it fills. Break shields with Starfall or a combo finisher.')+'</p>'+
    '<p class="details">Retry with full health, a full burst and 20% damage resistance until you clear a station.</p><div class="actions">'+key('retry','Retry from checkpoint',true)+'</div>'
  return ''
}
