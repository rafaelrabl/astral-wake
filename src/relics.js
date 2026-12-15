// Stable chest IDs double as the save format. A player's collection survives
// changing bearer, missing a train or starting another run.
const charm=(id,name,desc)=>({id,name,desc,type:'Charm',cost:0})
const skill=(id,name,desc,cost)=>({id,name,desc,type:'Skill',cost})
const crystal=n=>({id:'crystal'+n,name:'Memory prism',desc:'+1 permanent ability point',type:'Prism'})
const tables=[
  [charm('dew','Dewdrop','Recover 4 HP for each foe you defeat.'),
   skill('feather','Glide','Hold jump while falling to drift across gaps.',2)],
  [skill('echoing','Backbeat','A perfect dodge instantly refreshes your dash.',1),
   charm('reef','Coral loop','Reprise restores 12 HP.'),
   crystal(1)],
  [charm('briar','Rose thorn','Reflect 25 damage when struck at close range.'),
   skill('petal','Petal storm','Air strikes replenish 5 extra MP per hit.',1),
   crystal(2)],
  [skill('rush','Fast forward','Dodge recovers 25% faster.',2),
   charm('sundial','Sundial','Deal 25% more damage on the fourth strike.'),
   crystal(3)],
  [charm('ink','Inkstone','Starfall costs 4 less MP.'),
   skill('veilstep','Ghost light','Reprise grants a full second of invulnerability.',2),
   crystal(4)],
  [skill('pulse','Overtone','Finish a combo to charge 8% burst.',2),
   charm('dawnstar','Daybreak','At full health, deal 20% more damage.'),
   crystal(5)]
]
export const relics=tables.flat()
const byId=new Map(relics.map(r=>[r.id,r]))
export const capacity=bag=>2+bag.opened.filter(id=>byId.get(id)?.type==='Prism').length
export const spent=bag=>bag.skills.reduce((n,id)=>n+byId.get(id).cost,0)
export function inventory(value){
  const valid=Array.isArray(value?.opened)?value.opened:[]
  const opened=relics.map(r=>r.id).filter(k=>valid.includes(k))
  const bag={opened,charm:null,skills:[]}
  if(opened.includes(value?.charm)&&byId.get(value.charm).type==='Charm')bag.charm=value.charm
  if(Array.isArray(value?.skills))for(const id of new Set(value.skills)){
    if(opened.includes(id)&&byId.get(id).type==='Skill')toggle(bag,id)
  }
  return bag
}
export function toggle(bag,id){
  if(!bag.opened.includes(id))return false
  const item=byId.get(id)
  if(item.type==='Charm')bag.charm=bag.charm===id?null:id
  else if(item.type==='Skill'){
    if(bag.skills.includes(id))bag.skills=bag.skills.filter(k=>k!==id)
    else if(item.cost+spent(bag)<=capacity(bag))bag.skills.push(id)
    else return false
  }else return false
  return true
}
export function collect(bag,id){
  if(!byId.has(id)||bag.opened.includes(id))return false
  bag.opened.push(id)
  if(!bag.charm||byId.get(id).type==='Skill')toggle(bag,id)
  return true
}
export function treasureFor(map){
  const places=[{x:1.55,y:0,z:79,yaw:-.32},{x:-10,y:6.1,z:60,yaw:.24}]
  if(map){
    const tier=[0,3,1,4,2,4][map.id]
    const step=map.tiles.filter(t=>t.kind==='step')[tier]
    const {x,y,z,yaw}=map.perch
    places.splice(0,2,{x:1.6,y:0,z:-8,yaw:-.25},{x,y,z,yaw},
      {x:step.x,y:step.y,z:step.z,yaw:Math.atan2(step.anchor.x-step.x,step.anchor.z-step.z)})
    // Teach the interaction in the first two worlds. Later, follow the
    // side line past the pool to find its reward on the terrace lip.
    if(map.id>2){
      const pool=map.tiles.filter(t=>t.kind==='isle')[map.id===4?1:0]
      const yaw=Math.atan2(pool.anchor.x-pool.x,pool.anchor.z-pool.z)
      places[0]={x:pool.x-3.8*Math.sin(yaw),y:pool.y,z:pool.z-3.8*Math.cos(yaw),yaw}
    }
  }
  return tables[map?.id||0].map((r,i)=>({...places[i],...r,hue:[0x60ffe8,0xffbb60,0xd497ff][i]}))
}
export function nearChest(run,bag){
  if(run.p.dead||run.ride||run.inStreet||!['explore','free'].includes(run.phase))return
  const p=run.p
  return run.chests.find(c=>!bag.opened.includes(c.id)&&Math.abs(c.y-p.y)<1.25&&Math.hypot(c.x-p.x,c.z-p.z)<3)
}
