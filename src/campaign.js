import {ready,launch,glide} from './skyrail.js'
import {Run,blades,upgrades,talents} from './run.js'
import {maps,route,tileAt,cast} from './line.js'
import {updateTrial} from './trials.js'

const {min,max,sin,cos,hypot}=Math
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const enemies={i:'imp',w:'wisp',r:'rammer',g:'guard',c:'cantor',b:'warden',m:'manta',h:'hare'}
// Read each score left to right. There is a short recovery between groups.
// A station always has the same battle regardless of the path taken.
const scores=[
  null,
  ['iiiw iiim','iiwr riri miri','iirr wrmi','iiiiw irimr riiiw','ririw iimwr rriwi','biw'],
  ['iiic rimc','iwrc iiciw crirm','rrii micc','ciwi ciimr ircri','iiccr wriic rcimc','bci'],
  ['iigh grih','grwi higi icigh','ichg rgmi','gric rihgc iggci','cigmi ghgrc ciirg','bgi'],
  ['imcg rhigc','cicir hggwi ircgc','cmwir gghrc','griwc ihrmc icgrg','ccigi griwc hrggr','bcr'],
  ['girhi gcmir','rgric ccgir mhgrc','cgrig rhcim','ggric ichmr rrgcg','icgcr ghrig grgmc','bgc']
]
// Each map has a different hazard in its two outermost battles.
export const hazards=['','High tide','Crosswind','Clock sweep','Whiteout','Solar flare']
const tips=['','Jump the tide rings','Dodge the petal volleys','Jump the clock pulse','Watch the crossfire','Dodge the rotating rays']
export function wavesFor(id,index){return scores[id][index-1].split(' ')}
export function loadout(run){
  return {hero:run.hero,blade:run.p.blade,unlocked:[...run.unlocked],max:run.p.max,
    gifts:[...run.gifts],best:run.best,elapsed:run.elapsed,kills:run.kills,clock:run.clock??run.time}
}

export class Campaign extends Run{
  constructor(id=1,emit,save={}){
    super([],emit,{x:0,z:0,y:0})
    this.realm=id
    this.map=maps[id]
    this.hero=save.hero||'riven'
    this.unlocked=new Set(save.unlocked||['tide','ember'])
    this.gifts=new Set(save.gifts)
    this.cleared=new Set(save.cleared)
    this.taken=new Set(save.taken)
    this.chimes=new Set(save.chimes)
    this.clock=save.clock||0
    this.elapsed=save.elapsed||0;this.kills=save.kills||0;this.best=save.best||0
    this.charge=save.charge??55
    this.encounter=null
    this.p.blade=save.blade||'tide'
    this.p.hp=this.p.max=save.max||110
    this.p.hp=save.hp??this.p.max
    this.checkpoint=save.checkpoint||0
    this.wave=0;this.score=[];this.cue=0
    this.backTo(this.map.courts[this.checkpoint])
  }
  backTo(t){
    const p=this.p
    this.lastGround={x:t.x,y:t.y,z:t.z}
    Object.assign(p,this.lastGround,{vy:0,vx:0,vz:0,dodge:0,attack:0,cast:0,airborne:false,jumps:0})
  }
  get area(){return this.encounter?.name||this.map.name}
  get onStairs(){return tileAt(this.map,this.p.x,this.p.z)?.kind==='step'&&!this.taken.has(2)}
  get waypoint(){
    if(this.onStairs)return {...this.map.items[2],y:this.map.items[2].y+2}
    return {...route(this.map,this.p,this.cleared).point,y:3.3}
  }
  get objective(){
    if(this.ride)return 'Steer through the rings  ·  '+this.ride.points+' / 4'
    if(ready(this))return 'Jump to ride to '+this.map.rail.end.name
    if(this.encounter)return 'Wave '+this.wave+' / '+this.score.length+'   ·   '+this.live.length+' left'
    if(this.onStairs)return 'Reach the lost ticket'
    const goal=route(this.map,this.p,this.cleared).goal
    if(goal.index===6)return 'Face '+this.map.boss
    return this.cleared.size+' / 5 lit   ·   '+goal.name
  }
  get hazard(){return [3,5].includes(this.encounter?.index)?this.realm:0}
  get hazardTip(){return tips[this.hazard]}
  get title(){return this.encounter?.index===6?this.map.boss:this.encounter?.name}
  get onCacheRoute(){return false}
  get floor(){return tileAt(this.map,this.p.x,this.p.z)?.y??-30}
  save(){
    return {...loadout(this),id:this.realm,cleared:[...this.cleared],taken:[...this.taken],chimes:[...this.chimes],
      checkpoint:this.checkpoint,charge:Math.floor(this.charge),hp:this.p.hp}
  }
  travel(old){
    const p=this.p
    const tile=tileAt(this.map,p.x,p.z)
    const floor=tile?.y??-30
    if(p.y<=floor&&old>=floor-.28&&p.vy<=0){
      if(p.airborne&&p.vy<-5)this.emit('land',p)
      p.y=floor;p.vy=0;p.jumps=0;p.airborne=false
      if(tile.kind==='step')this.lastGround={x:tile.x,y:tile.y,z:tile.z}
      else if(Math.abs(p.x-tile.x)<tile.w/2-.55&&Math.abs(p.z-tile.z)<tile.d/2-.55)
        this.lastGround={x:p.x,y:0,z:p.z}
    }else p.airborne=true
    if(p.y<max(-4,this.lastGround.y-5)){
      this.backTo(this.lastGround)
      this.emit('return',p)
      return
    }
    if(this.encounter||!tile)return
    if(tile.kind==='bridge')for(const [i,t] of this.map.bells.entries()){
      if(this.chimes.has(i)||hypot(p.x-t.x,p.y+1-t.y,p.z-t.z)>1.38)continue
      this.chimes.add(i)
      p.hp=min(p.max,p.hp+4);this.charge=min(100,this.charge+10)
      this.emit('chime',t)
    }
    if(p.airborne)return
    for(const [i,t] of this.map.items.entries()){
      if(this.taken.has(i)||dist(p,t)>2.1||Math.abs(p.y-t.y)>.2)continue
      this.taken.add(i)
      p.max+=t.kind==='ticket'?10:5;p.hp=p.max;p.mp=60;this.charge=100
      if(t.kind==='ticket'){
        const station=this.map.secret[0]
        if(this.cleared.has(station))this.checkpoint=station
        this.backTo(this.map.courts[station])
        this.emit('ticket',this.map)
      }else this.emit('spring',t)
      if(this.phase!=='free')this.emit('save')
      return
    }
    if(this.phase==='free'||!tile.index||tile.index>6||this.cleared.has(tile.index)||dist(p,tile)>13.5)return
    if(tile.index===6&&this.cleared.size<5){
      if(this.time>this.cue){this.emit('sealed');this.cue=this.time+6}
      return
    }
    this.encounter=tile
    this.revived=false
    this.score=wavesFor(this.realm,tile.index)
    this.startWave()
  }
  startWave(){
    this.phase='battle'
    this.wave++;this.clearTime=0;this.danger=5.5
    this.p.inv=1.35
    const {x,z}=this.encounter
    const heading=Math.atan2(this.p.x-x,this.p.z-z)
    const group=this.score[this.wave-1]
    this.emit('wave',this.wave)
    for(let i=0;i<group.length;i++){
      const a=heading+i*Math.PI*2/group.length
      const d=group[i]==='b'?3.5:i%2?7:5.7
      this.spawn(enemies[group[i]],x-sin(a)*d,z-cos(a)*d)
    }
  }
  step(dt,input,yaw){
    if(this.paused)return
    this.clock+=dt
    if(!this.ride&&!this.p.airborne&&this.phase==='explore'&&input.press.has('jump')&&ready(this))launch(this)
    if(this.ride){
      this.time+=dt
      glide(this,dt,input,yaw)
      return
    }
    if(this.trial&&this.phase==='battle')updateTrial(this,dt)
    if(this.hazard&&this.live.length&&this.phase==='battle'){
      this.danger-=dt
      const {x,z}=this.encounter
      if(this.danger<=0){
        this.danger=8.5
        if(this.hazard===1||this.hazard===3){
          this.pulses.push({x,z,r:0,hit:false})
          this.emit('quake',{x,z})
        }else{
          const n=this.hazard===5?14:8
          for(let i=0;i<n;i++){
            const angle=i*Math.PI*2/n+this.time
            const d=this.hazard===4?17:0
            this.orbs.push({x:x+sin(angle)*d,y:1.32,z:z+cos(angle)*d,angle,t:3.1,id:this.id++})
          }
          this.emit('beam',{x,y:0,z})
        }
      }else if(this.danger<=1.35&&this.danger+dt>1.35)this.emit('danger',this.hazardTip)
    }
    super.step(dt,input,yaw)
  }
  complete(){
    this.lock=this.focus=this.comet=null
    this.orbs.length=this.pulses.length=this.chain=0
    if(this.wave<this.score.length){
      this.p.hp=min(this.p.max,this.p.hp+12);this.p.mp=min(60,this.p.mp+25)
      this.startWave()
      return
    }
    this.cleared.add(this.encounter.index)
    this.checkpoint=this.encounter.index
    if(this.checkpoint===6){
      this.eclipse=false
      this.phase='victory';this.emit('victory')
      return
    }
    this.phase='explore';this.wave=0;this.encounter=null;this.secondChance=false
    this.emit('safe',true)
    this.p.hp=min(this.p.max,this.p.hp+35);this.p.mp=60
    if(this.cleared.size===1||this.cleared.size===4)this.offer()
    else this.finishStation()
  }
  choose(i){
    if(this.phase!=='choice'||!this.options[i])return
    const choice=this.options[i]
    this.gifts.add(choice.id)
    if(choice.id==='guard'){this.p.max+=30;this.p.hp+=30}
    this.emit('gift',choice)
    this.phase='explore'
    this.finishStation()
  }
  finishStation(){
    this.emit('station',this.map.courts[this.checkpoint])
    this.emit('save')
  }
}

// Only restore known save formats. All text in the UI comes from the current
// build, never from a previous browser session.
const stat=n=>Number.isFinite(n)&&n>=0
const ids=a=>a.map(v=>v.id)
const subset=(a,allowed)=>Array.isArray(a)&&a.every(n=>allowed.includes(n))&&new Set(a).size===a.length
export function validSave(s){
  return !!(s&&Number.isInteger(s.id)&&maps[s.id]&&ids(cast).includes(s.hero)&&
    subset(s.unlocked,ids(blades))&&s.unlocked.includes(s.blade)&&
    subset(s.gifts,ids([...upgrades,...talents]))&&s.gifts.length<=5+2*s.id&&
    subset(s.chimes??[],maps[s.id].bells.map((_,i)=>i))&&subset(s.taken,[0,1,2])&&subset(s.cleared,[1,2,3,4,5])&&
    [0,...s.cleared].includes(s.checkpoint)&&s.hp>0&&s.hp<=s.max&&s.max<=500&&
    [s.charge,s.kills,s.best,s.clock,s.elapsed,s.max,s.hp].every(stat))
}
