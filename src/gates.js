import {chapters,roman} from './line.js'
import {Campaign,loadout} from './campaign.js'

const {PI,sin,cos}=Math
const colors=[0xffbd5e,0x52dfff,0xff76bd,0xffb13e,0xabbaff,0xff592e]
export const stationOpen=record=>!!(record.save||record.cleared||record.routes?.[1])
export const atStation=run=>!!run.station&&!run.realm&&run.p.z>95&&!run.inStreet&&run.phase==='explore'
// Saving unlocks the building, never the portals in the opening view.
// Cross the doors beneath the clock or take a gold return gate to see them.
export const stationEntrance={id:0,title:'Starfall Station',hue:colors[0]}
export function atEntrance(run){
  const p=run.p
  return !run.realm&&!atStation(run)&&canTravel(run)&&p.z>=111.5&&Math.abs(p.x)<2.2&&p.y<3
}
const door=(id,x,z,yaw,tag,title,hue,base=0)=>({id,x,z,yaw,tag,title,hue,base,y:base+3})
const home=(x,z,a,base)=>door(0,x,z,a,'Return','Starfall Station',colors[0],base)
const story=(id,x,z,yaw,tag,base)=>door(id,x,z,yaw,tag+'  ·  '+roman[id],chapters[id].name,colors[id],base)
export const destination=record=>record.save?.id??Math.min(5,record.cleared+1)
export function cityGates(record){
  if(!stationOpen(record))return []
  const first=destination(record)
  const gates=[story(first,5.25,97.75,-PI/4,record.save?'Continue':record.cleared>=5?'Replay':'Main story'),
    door(-1,-5.25,97.75,PI/4,'Quick battle','Eclipse Square',0xb885ff)]
  const wings=[[10.7,102,-1.47],[-10.7,102,1.47],[6.3,108,-2.36],[-6.3,108,2.36]]
  for(let i=1;i<=Math.min(record.cleared+1,5);i++){
    if(i===first)continue
    gates.push(story(i,...wings.shift(),record.routes?.[i]?'Resume':i<=record.cleared?'Replay':'Story'))
  }
  return gates
}

export function gatesFor(run,record){
  if(!run.realm){
    if(run.phase!=='free')return run.station?cityGates(record):[]
    const id=destination(record)
    return [story(id,0,-12,0,record.save?.arriving?'Next world':record.save?'Continue':'Main story')]
  }
  // The gold doors sit diagonally off the tracks, clear of the main routes,
  // springs and hidden staircase. Every cleared station gains a way home.
  const gates=[]
  if(run.phase==='free'){
    const end=run.map.courts[6]
    gates.push(run.realm===5?home(end.x,end.z-13,0,end.y):
      story(run.realm+1,end.x,end.z-13,0,'Next world',end.y))
    if(run.realm<5)gates.push(home(end.x-13,end.z,PI/2,end.y))
  }
  const start=run.map.courts[0]
  gates.push(home(start.x-9,start.z,PI/2,start.y))
  for(const i of run.cleared){
    if(i===6)continue
    const t=run.map.courts[i]
    gates.push(home(t.x-12,t.z+12,PI*.75,t.y))
  }
  return gates
}
export function canTravel(run){
  return !run.ride&&!run.inStreet&&(run.phase==='explore'||run.phase==='free')&&!run.p.dead
}
// Use a thin oriented trigger inside the opening. Walking past the jamb
// or landing on top of it should never send you to a different world.
export function insideGate(p,g){
  const x=p.x-g.x,y=p.y-g.base,z=p.z-g.z
  return y>=-.2&&y<3.4&&Math.abs(x*cos(g.yaw)-z*sin(g.yaw))<1.46&&Math.abs(z*cos(g.yaw)+x*sin(g.yaw))<.54
}
// Keep independent checkpoints so taking a detour through an old world
// never discards a half-finished later one. Older saves have a single slot.
export function remember(record,save){
  record.routes??={}
  record.routes[save.id]=save
  record.save=save
}
export function completeJourney(record,run){
  const id=run.realm
  // Save the prologue reward as soon as the first gate appears. A reload
  // before crossing it must not cost a new player the earned loadout.
  if(!id){
    if(!stationOpen(record))remember(record,{...new Campaign(1,undefined,loadout(run)).save(),arriving:true})
    return
  }
  record.cleared=Math.max(record.cleared,id)
  record.routes??={}
  delete record.routes[id]
  if(id<5){
    const next=record.routes[id+1]??{...new Campaign(id+1,undefined,loadout(run)).save(),arriving:true}
    remember(record,next)
  }else record.save=Object.values(record.routes).at(-1)??null
}
