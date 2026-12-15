import {ready,launch,glide} from './skyrail.js'
import {Run,blades,upgrades,talents} from './run.js'
import {maps,route,tileAt,heightAt,cast} from './line.js'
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
// [station, wave, captain type]. One hunt and one beacon in each world.
// The first wave at a station always leaves room to read the arena.
const hunts=[null,[2,3,'m'],[4,2,'c'],[1,2,'h'],[2,2,'g'],[4,3,'r']]
const beacons=[null,[4,2],[2,3],[4,2],[1,2],[2,2]]
const holdSeconds=5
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
    const {point}=route(this.map,this.p,this.cleared)
    return {...point,y:point.y+3.3}
  }
  get objective(){
    if(this.ride)return 'Steer through the rings  ·  '+this.ride.points+' / 4'
    if(ready(this))return 'Jump to ride to '+this.map.rail.end.name
    if(this.marked)return 'Defeat the crowned foe to break the wave'
    if(this.beacon)return 'Hold the circle '+Math.ceil((1-this.beacon.charge)*holdSeconds)+'s or clear the wave'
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
  floorAt(x,z){return heightAt(tileAt(this.map,x,z),x,z)}
  get floor(){return this.floorAt(this.p.x,this.p.z)}
  save(){
    return {...loadout(this),layout:2,id:this.realm,cleared:[...this.cleared],taken:[...this.taken],chimes:[...this.chimes],
      checkpoint:this.checkpoint,charge:Math.floor(this.charge),hp:this.p.hp}
  }
  travel(old){
    const p=this.p
    const tile=tileAt(this.map,p.x,p.z)
    const floor=heightAt(tile,p.x,p.z)
    // Keep feet on the grade when running or dashing downhill. Once
    // airborne, only a descending crossing of the surface can land.
    const onSlope=!p.airborne&&Math.abs(old-floor)<.55
    if(tile&&p.vy<=0&&(onSlope||p.y<=floor&&old>=floor-.28)){
      if(p.airborne&&p.vy<-5)this.emit('land',p)
      p.y=floor;p.vy=0;p.jumps=0;p.airborne=false
      if(tile.kind==='step')this.lastGround={x:tile.x,y:tile.y,z:tile.z}
      else if(Math.abs(p.x-tile.x)<tile.w/2-.55&&Math.abs(p.z-tile.z)<tile.d/2-.55)
        this.lastGround={x:p.x,y:floor,z:p.z}
    }else p.airborne=true
    const fallFrom=tile?min(floor,this.lastGround.y):this.lastGround.y
    if(p.y<max(-4,fallFrom-5)){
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
    const {x,y,z,index}=this.encounter
    const heading=Math.atan2(this.p.x-x,this.p.z-z)
    const group=this.score[this.wave-1]
    const active=([station,wave])=>index===station&&this.wave===wave
    const hunt=hunts[this.realm]
    const captain=active(hunt)?group.indexOf(hunt[2]):-1
    this.marked=null
    this.beacon=active(beacons[this.realm])?{x,y,z,r:4.7,charge:0}:null
    this.emit('wave',this.wave)
    const formation=i=>{
      if(captain>=0){
        // An open V shields a stronger captain. Leave a route up either
        // side for a player who wants to go straight for the crown.
        if(i===captain)return [0,7.2]
        const flank=(i-(i>captain?1:0)-(group.length-2)/2)*4.8
        return [flank,Math.abs(flank)*.56-2.2]
      }
      if(this.wave===2&&!this.beacon){
        // A pincer, with space to dodge down the middle.
        const side=i%2?1:-1
        return [side*8.6,(Math.floor(i/2)-.5)*6.8+side*1.7]
      }
      if(this.wave===3&&!this.beacon){
        const side=(i-(group.length-1)/2)*4.8
        return [side,7-Math.abs(side)*.76]
      }
      const a=(i+(this.beacon ? .5 : 0))*Math.PI*2/group.length
      const d=this.beacon?12.3:group[i]==='b'?3.5:i%2?7:5.7
      return [-sin(a)*d,cos(a)*d]
    }
    for(let i=0;i<group.length;i++){
      const [u,d]=formation(i)
      this.spawn(enemies[group[i]],x-sin(heading)*d+cos(heading)*u,z-cos(heading)*d-sin(heading)*u)
      if(i===captain){
        const e=this.foes.at(-1)
        this.marked=e
        e.marked=true
        e.hp=e.max=Math.round(e.max*1.65)
      }
    }
  }
  damage(e,...args){
    super.damage(e,...args)
    if(this.marked===e&&e.hp===0)this.releaseWave('hunt',e)
  }
  releaseWave(kind,{x,y,z}){
    // Dissolving a tether defeats every linked enemy without granting
    // additional hits, lifesteal, MP or charge for the collateral damage.
    const linked=this.live
    this.marked=this.beacon=this.lock=this.focus=this.comet=null
    this.orbs.length=this.pulses.length=0
    for(const e of linked){
      Object.assign(e,{hp:0,mode:'dead',progress:0,duration:.4,released:true})
      this.kills++
      this.emit('kill',e)
    }
    this.emit('release',{kind,x,y,z,count:linked.length})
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
      const {x,y,z}=this.encounter
      if(this.danger<=0){
        this.danger=8.5
        if(this.hazard===1||this.hazard===3){
          this.pulses.push({x,y,z,r:0,hit:false})
          this.emit('quake',{x,y,z})
        }else{
          const n=this.hazard===5?14:8
          for(let i=0;i<n;i++){
            const angle=i*Math.PI*2/n+this.time
            const d=this.hazard===4?17:0
            this.orbs.push({x:x+sin(angle)*d,y:y+1.32,z:z+cos(angle)*d,angle,t:3.1,id:this.id++})
          }
          this.emit('beam',{x,y,z})
        }
      }else if(this.danger<=1.35&&this.danger+dt>1.35)this.emit('danger',this.hazardTip)
    }
    if(this.beacon&&this.phase==='battle'&&this.live.length&&!this.p.airborne&&dist(this.p,this.beacon)<=this.beacon.r){
      this.beacon.charge+=dt/holdSeconds
      if(this.beacon.charge>=1-1e-8)this.releaseWave('beacon',this.beacon)
    }
    super.step(dt,input,yaw)
  }
  complete(){
    this.marked=this.beacon=null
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
