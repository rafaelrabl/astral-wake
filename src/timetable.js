import {cast,chapters,roman,ending,homecoming} from './line.js'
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
  const last=n===5,complete=ending(journal.tickets)===homecoming
  const stamp='<div class="stub">'+ticketMark+'<span>'+journal.tickets.length+' / 5 tickets</span></div>'
  if(type==='confirm')return label('Change trains','Start a new journey?')+
    '<p>Leaving for '+chapters[run.destination].name+' replaces the saved checkpoint. You keep your tickets and characters.</p><div class="actions">'+key('cancel','Go back')+key('overwrite','Start fresh',true)+'</div>'
  if(type==='journey'){
    const active=run.inStreet||run.phase==='battle'
    const hero=cast.find(c=>c.id===run.hero)
    const intro=n?map.name:'The Last Train'
    const message=n?(journal.tickets.includes(n)?map.memory:map.clue):'The train that disappeared eleven years ago has pulled into Eclipse Square. Your sister is still at the wheel.'
    const start=journal.save?key('continue','Continue · '+chapters[journal.save.id].name,true):key('visit-1','Board the train',true)
    return '<div class="rail-top">'+label(n?'Chapter '+roman[n]+'  /  The Last Train':'Astral Wake  /  Story',intro)+stamp+'</div>'+
    '<div class="rail-grid"><section>'+
    (n?'<canvas id="atlas" width="520" height="520" aria-label="Map of '+map.name+'"></canvas><div class="legend"><span>Station</span><span>Spring</span><span>Guardian</span></div>':
    '<p class="lead">'+message+'</p><p class="travel-hint">Five chapters · About 30 min · Saves after each station</p><div class="board">'+start+download+'</div>')+
    (n?'<p class="travel-hint">'+message+'</p>':'')+
    '</section><section><h3>Passengers</h3><div class="passengers">'+
    cast.map(c=>{
      const locked=journal.cleared<c.unlock
      return '<button style="--ink:'+c.color+'" '+(locked||active?'disabled':'data-op="hero-'+c.id+'"')+' aria-pressed="'+(run.hero===c.id)+'"><b>'+c.name+'</b><small>'+(locked?'Clear '+roman[c.unlock]:c.title)+'</small></button>'
    }).join('')+'</div><p class="ability"><b style="color:'+hero.color+'">'+hero.power+'</b> · '+hero.trait+(active?' Switch between fights.':'')+'</p>'+
    '<h3>Stations</h3><div class="stops">'+chapters.slice(1).map((m,i)=>{
      const open=i<=journal.cleared
      return '<button '+(!open||n===i+1?'disabled':'data-op="visit-'+(i+1)+'"')+'><i>'+roman[i+1]+'</i>'+m.name+'<small>'+(journal.tickets.includes(i+1)?'Ticket  ✦':!open?'Locked':n===i+1?'Here':journal.cleared>i?'Replay':'Board')+'</small></button>'
    }).join('')+'</div></section></div>'+
    '<div class="rail-foot"><span>'+(n?'Travel time  '+clock(run.clock)+'  ·  '+run.cleared.size+'/5 stations lit':'Play the city first to carry your powers aboard.')+'</span>'+key('back',n?'Back':'Back to city',!!n)+'</div>'
  }
  if(type==='ticket')return stamp+label('Lost passenger  /  '+roman[n],'A ticket home')+
    '<p class="lead">'+map.memory+'</p><p class="details">+10 max HP · Burst restored · '+(complete?'The last stop has changed.':'Find all five for another ending.')+'</p><div class="actions">'+key('resume','Return to the line',true)+'</div>'
  if(type==='story')return stamp+label('Chapter '+roman[n]+'  /  The Last Train',map.name)+
    '<p class="speaker">'+map.voice+'</p><p class="lead">'+map.line+'</p><p class="details">Light all five stations in any order. Defeat '+map.boss+'.</p><div class="actions">'+
    key('resume','Step off the train',true)+key('journey','Map & characters')+'</div>'
  if(type==='victory'&&n){
    const unlocked=cast.find(c=>c.unlock===n)
    return stamp+label('Chapter '+roman[n]+'  /  '+map.name,last?(complete?'Homecoming':'First light'):'Line restored')+
      '<p class="lead">'+(last?ending(journal.tickets):map.end)+'</p><p class="details">'+
      (unlocked?unlocked.name+' joined the crew · ':'')+clock(run.clock)+' journey · '+run.kills+' defeated'+
      (last&&!complete?' · Find all five tickets to change the ending.':'')+'</p><div class="actions">'+
      (last?key('home','Return to the city',true):key('board','Next · '+chapters[n+1].name,true))+key('journey','Map & characters')+'</div>'
  }
  if(type==='defeat'&&n)return label(map.name,'Missed connection')+
    '<p>'+(run.encounter?.index===6?map.hint:'Dodge through a warning circle just before it fills. Break shields with Starfall or a combo finisher.')+'</p>'+
    '<p class="details">Retry with full health, a full burst and 20% damage resistance until you clear a station.</p><div class="actions">'+key('retry','Retry from checkpoint',true)+key('home','Back to city')+'</div>'
  return ''
}
