import {startTrial} from './trials.js'
import {shards, seal, ground, approachAngle} from './world.js'
import {eliteAI,incoming,tuneEnemy,pressure,riposteAI} from './elite.js'
import {chaseTarget} from './chase.js'
import {cache, entrance, patrols, streetWalls, obstruction, watch} from './district.js'

export const blades=[
  {id:'tide',name:'Tideglass',color:'#7cecff',desc:'Recover 6 MP per hit. Cast Starfall more often.'},
  {id:'ember',name:'Solstice',color:'#ffad62',desc:'Each combo ends in a solar burst for 30 extra damage.'},
  {id:'veil',name:'Nightfall',color:'#d2a3ff',desc:'Slash 20% faster and deal 50% more damage in the air.'},
]
function visible(a,b){
  if(a.realm||b.realm||(a.z<18&&b.z<18))return true
  return obstruction({x:a.x,y:(a.y||0)+1,z:a.z},{x:b.x,y:(b.y||0)+1,z:b.z})===1
}
const {cos,sin,hypot,atan2,min,max,abs}=Math
export function criticalLevel(p){
  if(p.dead||p.hp<=0||p.hp>p.max/4)return 0
  return p.hp<=p.max/8?2:1
}
const attacks=[0,.345,.33,.41,.58]
export const upgrades=[
  {id:'edge',name:'Razor Moon',desc:'Deal 35% more damage with every sword strike.',icon:'attack'},
  {id:'storm',name:'Black Star',desc:'Starfall strikes a wider area and deals double damage.',icon:'cast'},
  {id:'drain',name:'Blood Pact',desc:'Recover 6 HP with every fourth hit you land.',icon:'attack'},
  {id:'blink',name:'Afterimage',desc:'Dodge twice as often. Leave a damaging shockwave behind.',icon:'dash'},
  {id:'guard',name:'Iron Halo',desc:'Gain 30 max HP and take 25% less damage.',icon:'jump'},
  {id:'flux',name:'Overflow',desc:'Cut the cost of Starfall in half. Restore MP twice as fast.',icon:'cast'},
  {id:'wings',name:'Skybound',desc:'Gain a third jump and deal 40% more damage in the air.',icon:'jump'},
  {id:'echo',name:'Twin Comet',desc:'Starfall strikes a second time for half damage.',icon:'cast'},
  {id:'harvest',name:'Soul Bloom',desc:'Each enemy defeated restores 12 HP and 10 MP.',icon:'dash'},
  {id:'nova',name:'Supernova',desc:'Finishers reach twice as far and deal 50% more damage.',icon:'attack'},
]
export const talents=[
  {id:'comet',name:'Afterglow',desc:'Build your burst 40% faster on every hit.',icon:'burst'},
  {id:'ward',name:'Safe Passage',desc:'Gain two seconds of protection after a burst.',icon:'burst'},
  {id:'spark',name:'White Noise',desc:'Perfect dodges charge half your burst and heal 10 HP.',icon:'dash'},
  {id:'well',name:'Second Wind',desc:'Once per fight, survive a fatal hit and recover 40 HP.',icon:'jump'},
  {id:'dawn',name:'First Light',desc:'Deal 50% more damage to enemies above 80% HP.',icon:'attack'},
  {id:'dusk',name:'Lights Out',desc:'Deal 40% more damage below 40% HP.',icon:'attack'},
  {id:'prism',name:'Prism',desc:'Burst reaches every enemy in the fight.',icon:'burst'},
  {id:'tempo',name:'Quickstep',desc:'Dash farther. Run 18% faster on the ground.',icon:'dash'},
  {id:'coda',name:'Coda',desc:'Every twelfth hit deals 80 bonus damage.',icon:'attack'},
  {id:'lull',name:'Still Water',desc:'Take 40% less damage while casting or airborne.',icon:'cast'},
  {id:'hush',name:'Hush',desc:'A perfect dodge clears all incoming shots.',icon:'dash'},
  {id:'ion',name:'Ion Trail',desc:'Casting Starfall now charges 12% of your burst.',icon:'cast'}
]
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const bearing=(a,b)=>atan2(a.x-b.x,a.z-b.z)
function constrain(o,r,center){
  const x=center?.x||0,z=center?.z||0
  const n=hypot(o.x-x,o.z-z)
  if(n>r){o.x=x+(o.x-x)*r/n;o.z=z+(o.z-z)*r/n}
}
function separate(a,b,d){
  const l=distance(a,b)
  if(l<d) {
    const k=(d-l)/(l||1)
    a.x+=(a.x-b.x)*k
    a.z+=(a.z-b.z)*k
  }
}
function mode(e,s,t){
  e.mode=s;e.duration=t;e.progress=0
}
function go(o,yaw,d){o.x-=sin(yaw)*d;o.z-=cos(yaw)*d}

export class Run {
  constructor(colliders=[],emit=()=>{},start=entrance){
    this.gear=new Set();this.counter=0
    this.realm=0;this.hero='riven';this.charge=0;this.revived=false
    this.colliders=colliders
    this.emit=emit
    this.p={...start,blade:'tide',yaw:0,vx:0,vz:0,vy:0,airborne:false,jumps:0,speed:0,
      hp:100,max:100,mp:60,inv:0,hit:0,attack:0,progress:0,cast:0,dodge:0,
      lastCut:0,cutWindow:0,dashCd:0,castCd:0,queued:false,dead:false}
    this.time=0;this.elapsed=0;this.phase='explore';this.wave=0
    this.kills=0;this.hits=0;this.chain=0;this.best=0;this.chainTimer=0
    this.foes=[];this.orbs=[];this.taken=new Set();this.gifts=new Set()
    this.id=0;this.meleeBuffer=0;this.lock=null;this.focus=null;this.clearTime=0
    this.eclipse=false;this.pulses=[]
    this.lastGround={...start}
    this.unlocked=new Set(['tide'])
    this.cleared=new Set()
    this.patrol=null;this.streetChoice=false;this.comet=null
    this.squareSave=null
  }
  get inStreet(){return !!this.patrol}
  get area(){
    const {x,y,z}=this.p
    if(z<19.5)return 'Eclipse Square'
    if(y>=1.35&&ground(x,z)>0)return 'Crown Heights'
    if(z<36)return 'North Gate'
    if(Math.abs(x)>12)return x<0?'Silk Alley':'Lantern Alley'
    return z>80?'Starfall Arcade':z>53?'Lantern Row':'Bell Court'
  }
  get objective(){
    if(this.patrol===watch)return 'Rooftop sentries  ·  '+this.live.length+' left'
    if(this.patrol)return 'Defeat the patrol  ·  '+this.live.length+' left'
    if(this.p.z<19.5)return 'Approach the rift'
    if(this.onCacheRoute)return 'Jump to the violet beacon'
    return 'Reach Eclipse Square'
  }
  get onCacheRoute(){
    const {x,y,z}=this.p
    return !this.unlocked.has('veil')&&x < -2&&y>1.3&&z>=42&&z<95
  }
  get waypoint(){
    if(this.onCacheRoute)return {...cache,y:cache.y+3}
    if(this.p.z>34)return {x:0,y:3.6,z:31}
    return {...seal,y:3.8}
  }
  equip(id){
    if(!this.unlocked.has(id)||this.p.blade===id||this.p.dead)return false
    this.p.blade=id
    this.emit('equip',blades.find(b=>b.id===id))
    return true
  }
  switchBlade(){
    const owned=blades.filter(b=>this.unlocked.has(b.id))
    const i=owned.findIndex(b=>b.id===this.p.blade)
    return this.equip(owned[(i+1)%owned.length].id)
  }
  unlock(id){
    this.unlocked.add(id)
    this.equip(id)
  }
  get cost(){return (this.gifts.has('flux')?10:20)-(this.gear.has('ink')?4:0)}
  get live(){return this.foes.filter(e=>e.hp>0)}
  get attackSlotsFull(){
    return this.foes.filter(e=>e.mode==='windup').length>=(this.realm>=3?3:2)
  }
  get paused(){return ['choice','victory','defeat'].includes(this.phase)}
  nearest(range=Infinity,yaw=this.p.yaw){
    let best=null,score=Infinity
    for(const e of this.foes){
      if(e.hp<=0)continue
      const d=distance(this.p,e)
      if(d>range||!visible(this.p,e))continue
      const value=d-.93*cos(yaw-bearing(this.p,e))-(this.lock===e?3:0)
      if(value<score){score=value;best=e}
    }
    return best
  }
  spawn(kind,x,z){
    const boss=kind==='warden',imp=kind==='imp'
    const hp=boss?780:imp?76:86
    const e={id:this.id++,kind,x,z,y:this.encounter?.y??this.patrol?.y??0,hp,max:hp,boss,imp,yaw:0,speed:0,hit:0,
      vx:0,vz:0,cd:.22+this.id%4*.21,turn:this.id%2?1:-1,step:0,r:boss?1.02:imp?.5:.58}
    if(boss)Object.assign(e,{pressure:0,pressureUntil:0,riposte:false,riposteCooldownUntil:0})
    if(this.realm)tuneEnemy(e,this.realm)
    if(!this.inStreet)constrain(e,14.7,this.encounter)
    else streetWalls(e,e.y,e.r)
    e.yaw=bearing(e,this.p)
    mode(e,'spawn',.65)
    this.foes.push(e)
    this.emit('spawn',e)
  }
  beginPatrol(patrol){
    this.patrol=patrol;this.clearTime=0
    this.emit('patrol',patrol)
    for(const group of patrol.members)this.spawn(...group)
  }
  visitStreets(){
    const p=this.p
    if(!this.unlocked.has('veil')&&hypot(p.x-cache.x,p.z-cache.z,p.y-cache.y)<1.9){
      if(this.inStreet)this.clearStreet(false)
      p.hp=p.max;p.mp=60
      if(this.phase==='explore')this.beginPatrol(watch)
      this.unlock('veil')
      return
    }
    if(this.phase==='free')return
    if(this.patrol){
      // A runner can break contact, then come back for the reward.
      const leave=this.patrol===watch
        ? p.y<cache.y-.8||distance(p,cache)>7
        : distance(p,this.patrol)>17||(!p.airborne&&p.y>1.3)
      if(this.live.length&&leave){
        this.clearStreet(false)
      }
      return
    }
    if(p.z<=19||p.y>1.35)return
    for(const patrol of patrols){
      if(this.cleared.has(patrol)||distance(p,patrol)>8.8||!visible(p,patrol))continue
      this.beginPatrol(patrol)
      break
    }
  }
  clearStreet(won){
    const group=this.patrol
    this.foes=[];this.orbs=[];this.patrol=this.lock=this.focus=this.comet=null
    this.clearTime=this.chain=0
    this.emit('safe',won)
    if(!won)return
    this.cleared.add(group)
    if(group===patrols[0]){
      this.p.hp=min(this.p.max,this.p.hp+35);this.p.mp=60
      this.charge=100
      this.unlock('ember')
    }else{
      this.streetChoice=true
      this.offer()
    }
  }
  // Arena retries keep the loadout earned on the way in, without stacking gifts.
  saveSquare(){
    const {blade,max}=this.p
    this.squareSave={blade,max,unlocked:[...this.unlocked],gifts:[...this.gifts],
      taken:[...this.taken],cleared:[...this.cleared],kills:this.kills,best:this.best,elapsed:this.elapsed}
  }
  restoreSquare(save){
    if(!save)return
    for(const key of ['taken','cleared','unlocked','gifts'])this[key]=new Set(save[key])
    for(const key of ['kills','best','elapsed'])this[key]=save[key]
    Object.assign(this.p,{max:save.max,hp:save.max,blade:save.blade})
  }
  startWave(){
    if(!this.wave)this.saveSquare()
    this.phase='battle'
    this.wave++
    this.clearTime=0
    const p=this.p
    this.emit('wave',this.wave)
    p.attack=p.dodge=p.cast=p.lastCut=p.cutWindow=0
    p.inv=1.1
    const basis=atan2(p.x,p.z)
    p.yaw=this.wave===1?bearing(p,{x:0,z:-5}):basis
    const add=(kind,a,d)=>this.spawn(kind,p.x-sin(basis+a)*d,p.z-cos(basis+a)*d)
    if(this.wave===1){
      this.spawn('imp',-2.7,-4.2);this.spawn('imp',2.8,-5.7)
      this.spawn('imp',.3,-8.7);this.spawn('imp',-5.3,-8.4)
    }else if(this.wave===2){
      add('imp',-.79,5.6);add('imp',.64,6);add('imp',0,8.2)
      add('wisp',-.43,10.6);add('wisp',.49,11)
    }else{
      add('warden',0,8)
      add('wisp',-.82,7);add('wisp',.82,7)
    }
  }
  choose(i){
    if(this.phase!=='choice'||!this.options[i])return
    const {id}=this.options[i]
    this.gifts.add(id)
    if(id==='guard')this.p.max+=30
    this.p.hp=min(this.p.max,this.p.hp+35+(id==='guard'?30:0))
    this.p.mp=60
    this.emit('gift',this.options[i])
    if(this.streetChoice){
      this.streetChoice=false;this.phase='explore'
    }else this.startWave()
  }
  complete(){
    this.chain=0;this.orbs.length=0;this.lock=this.focus=this.comet=null
    if(this.wave===3){
      this.eclipse=false
      this.phase='victory';this.emit('victory')
    }else this.offer()
  }
  offer(){
    this.phase='choice'
    const available=(this.realm?[...upgrades,...talents]:upgrades).filter(u=>!this.gifts.has(u.id))
    this.options=[]
    for(let i=0;i<3&&available.length;i++)this.options.push(available.splice(Math.floor(Math.random()*available.length),1)[0])
    this.emit('choice',this.options)
  }
  damage(e,amount,force,magic=false){
    if(!e.hp || e.mode==='spawn'&&e.progress<.31)return
    if(e.boss && e.shield>0)return
    if(e.boss&&e.riposte&&e.contact)amount*=1.35
    if(this.gear.has('dawnstar')&&this.p.hp===this.p.max)amount*=1.2
    if(e.realm){
      if(this.gifts.has('dawn')&&e.hp>e.max*.8)amount*=1.5
      if(this.gifts.has('dusk')&&this.p.hp<this.p.max*.4)amount*=1.4
      if(this.gifts.has('coda')&&(this.hits+1)%12===0)amount+=80
      amount=incoming(e,amount,force,magic,this.p)
    }
    amount=Math.round(amount)
    if(!this.bursting)this.charge=min(100,this.charge+(this.hero==='riven'?5:4)*(this.gifts.has('comet')?1.4:1))
    e.hp=max(0,e.hp-amount);e.hit=1
    if(e.boss && !this.eclipse && e.hp<=e.max*.5){
      this.eclipse=true
      e.pressure=0;e.riposte=false
      e.shield=1.05
      e.hp=e.max*.5
      mode(e,'windup',1.45)
      e.ranged=e.blast=false;e.quake=true
      e.tx=e.x;e.tz=e.z;e.rad=2.1
      if(this.realm)startTrial(this)
      this.emit('eclipse',e)
    }else if(e.boss&&e.hp)pressure(this,e,force>6||magic)
    this.hits++;this.chain++;this.chainTimer=2.3
    this.best=max(this.chain,this.best)
    if(this.hits%4===0&&this.gifts.has('drain'))this.p.hp=min(this.p.max,this.p.hp+6)
    if(!magic)this.p.mp=min(60,this.p.mp+(this.p.blade==='tide'?6:3))
    const a=bearing(this.p,e)
    const knockback=force*(e.riposte?0:e.boss?.1:1)
    e.vx=-sin(a)*knockback
    e.vz=-cos(a)*knockback
    this.emit('impact',{e,amount,heavy:force>6,magic})
    if(!e.hp){
      mode(e,'dead',.4)
      if(this.gifts.has('harvest')){
        this.p.hp=min(this.p.max,this.p.hp+12);this.p.mp=min(60,this.p.mp+10)
      }
      if(this.gear.has('dew'))this.p.hp=min(this.p.max,this.p.hp+4)
      this.kills++;this.emit('kill',e)
      if(this.lock===e)this.lock=this.nearest()
    }else if(!e.boss && !e.armored && e.mode!=='strike' && (e.mode!=='windup'||force>6)){
      mode(e,'hurt',.25)
    }
  }
  hurt(amount,angle){
    const p=this.p
    if(p.inv>0||p.dead){
      if(p.dodge&&p.dodge<.54&&!p.perfect) {
        p.perfect=true;p.mp=min(60,p.mp+15)
        if(this.gifts.has('spark')){this.charge=min(100,this.charge+50);p.hp=min(p.max,p.hp+10)}
        if(this.gifts.has('hush'))this.orbs.length=0
        this.counter=1.05
        if(this.gear.has('echoing'))p.dashCd=0
        this.emit('perfect')
      }
      return
    }
    if(this.secondChance)amount*=.80
    if(this.hero==='orrin')amount*=.8
    if(this.gifts.has('lull')&&(p.cast||p.airborne))amount*=.6
    amount=Math.round(amount*(this.gifts.has('guard')?.75:1))
    p.hp=max(0,p.hp-amount)
    p.hit=1;p.inv=.84
    this.chain=0
    p.vx-=sin(angle)*10
    p.vz-=cos(angle)*10
    this.emit('hurt',amount)
    if(p.hp&&this.gear.has('briar')){
      const foe=this.nearest(4)
      if(foe)this.damage(foe,25,4,true)
    }
    if(!p.hp&&!this.revived&&this.gifts.has('well')){
      p.hp=40;p.inv=1.5;this.revived=true;this.emit('revive')
    }
    if(!p.hp){
      p.attack=p.dodge=p.cast=0;p.dead=true
      this.phase='dying';this.clearTime=.93
    }
  }
  cut(aimForward){
    const p=this.p
    p.attack=p.cutWindow>0?p.lastCut%4+1:1;p.progress=0
    p.lastCut=p.attack;p.cutWindow=attacks[p.attack]+.36
    this.meleeBuffer=0
    this.focus=this.nearest(aimForward?7.5:15)
    if(this.focus)p.yaw=bearing(p,this.focus)
    this.struck=new Set();this.finisher=false
    this.emit('swing',p.attack)
  }
  meteor(target,echo=false){
    if(this.realm&&target.y==null){
      const floor=this.floorAt(target.x,target.z)
      target={...target,y:floor<0?this.lastGround.y:floor}
    }
    this.emit('beam',target)
    const boost=this.gifts.has('storm')
    for(const e of this.live)if(distance(e,target)<(boost?6.6:4.7)&&visible(target,e)){
      this.damage(e,(boost?88:44)*(echo?.5:1)*(this.hero==='lyra'?1.45:1),8,true)
    }
    if(!echo&&this.gifts.has('echo'))this.comet={x:target.x,y:target.y,z:target.z,t:.4}
  }
  burst(){
    if(this.charge<100){this.emit('charging');return}
    const p=this.p
    this.charge=0;this.bursting=true
    const [range,power]=this.hero==='lyra'?[15,135]:this.hero==='orrin'?[9,300]:[12,180]
    const radius=this.gifts.has('prism')?40:range
    p.inv=max(p.inv,this.gifts.has('ward')?2:.72)
    if(this.hero==='lyra')p.hp=min(p.max,p.hp+26)
    this.orbs.length=0
    this.emit('burst',radius)
    for(const e of this.live)if(distance(p,e)<radius&&visible(p,e)){
      this.emit('beam',e)
      this.damage(e,power,12,true)
    }
    this.bursting=false
  }
  fight(dt,input,yaw){
    const p=this.p
    this.counter=max(0,this.counter-dt)
    if(this.counter&&input.press.has('interact')){
      const target=this.nearest(16)
      if(target){
        this.counter=0
        p.dodge=p.cast=0
        p.inv=this.gear.has('veilstep')?1:.48
        p.lastCut=3;p.cutWindow=.1
        this.cut(false)
        this.focus=target;p.yaw=bearing(p,target)
        this.emit('reprise',target)
        if(this.gear.has('reef'))p.hp=min(p.max,p.hp+12)
        // The slash travels to the attacker, so it works against ranged fire
        // without ever moving the player through a wall or off a ledge.
        this.struck.add(target)
        this.damage(target,88,11)
        return
      }
    }
    if(input.press.has('burst'))this.burst()
    if(this.comet&&(this.comet.t-=dt)<=0){this.meteor(this.comet,true);this.comet=null}
    if(this.lock&&!visible(p,this.lock))this.lock=null
    if(input.press.has('attack'))this.meleeBuffer=.24
    else this.meleeBuffer=max(0,this.meleeBuffer-dt)
    p.queued=input.hold||this.meleeBuffer>0
    if(input.press.has('lock')){
      this.lock=this.lock?null:this.nearest(Infinity,yaw)
      this.emit('lock',this.lock)
    }
    if(input.press.has('dash')&&p.dashCd<=0){
      p.attack=p.cast=0
      p.dodge=.001;p.perfect=false;p.inv=.42
      p.dashCd=(this.gifts.has('blink')?.38:.76)*(this.gear.has('rush')?.75:1)
      p.yaw=input.mag>.1?input.direction:yaw
      if(p.airborne)p.vy=max(p.vy,1.3)
      this.emit('dodge',p)
      if(this.gifts.has('blink')){
        for(const e of this.live)if(distance(p,e)<3.8&&visible(p,e))this.damage(e,23,7,true)
      }
    }
    if(p.dodge){
      p.dodge+=dt/.34
      go(p,p.yaw,dt*(18-12*p.dodge)*(this.gifts.has('tempo')?1.24:1))
      if(p.dodge>=1)p.dodge=0
      return
    }
    if(input.press.has('jump')&&p.jumps<(this.gifts.has('wings')?3:2)){
      p.vy=p.jumps?8.8:10;p.jumps++;p.airborne=true
      this.emit('jump',p)
    }
    if(input.press.has('cast')&&p.castCd<=0){
      if(p.mp<this.cost)this.emit('low')
      else{
        p.cast=.001;p.attack=0;p.castCd=.94;p.mp-=this.cost
        if(this.gifts.has('ion'))this.charge=min(100,this.charge+12)
        this.focus=this.nearest(18)
        if(this.focus)p.yaw=bearing(p,this.focus)
        this.emit('cast')
      }
    }
    if(p.cast){
      const last=p.cast
      p.cast+=dt/.62
      if(last<.38&&p.cast>=.38){
        const target=this.focus||{x:p.x-3*sin(p.yaw),z:p.z-3*cos(p.yaw)}
        this.meteor(target)
      }
      if(p.cast>=1)p.cast=0
      return
    }
    if(!p.attack&&p.queued)this.cut(input.mag>.1)
    if(p.attack){
      const n=p.attack
      p.progress+=dt*(p.blade==='veil'?1.2:1)/attacks[n]
      if(p.progress<.46){
        if(this.focus?.hp&&visible(p,this.focus)){
          const d=distance(p,this.focus)
          p.yaw=approachAngle(p.yaw,bearing(p,this.focus),dt*29)
          go(p,p.yaw,min(max(0,d-.93-this.focus.r),dt*(n===4?20:19)))
        }else go(p,p.yaw,dt*4.85)
      }
      if(p.progress>=.32&&p.progress<.68){
        if(n===4&&!this.finisher){
          this.finisher=true
          if(this.gear.has('pulse')&&this.nearest(4))this.charge=min(100,this.charge+8)
          if(p.blade==='ember'||this.gifts.has('nova'))this.emit('finisher',this.gifts.has('nova')?7.7:3.85)
        }
        for(const e of this.live){
          const d=distance(p,e)
          const arc=cos(p.yaw-bearing(p,e))
          const nova=n===4&&this.gifts.has('nova')
          const reach=nova?7.7:n===4?3.85:2.55
          if(this.struck.has(e)||d>reach+e.r||abs(p.y-e.y)>(e.boss?4.7:3.18)||!visible(p,e))continue
          if(n!==4 && arc<-.18 && d>1.45)continue
          this.struck.add(e)
          let dmg=[0,19,21,24,39][n]*(this.gifts.has('edge')?1.35:1)
          if(p.airborne)dmg*=1.18*(p.blade==='veil'?1.5:1)*(this.gifts.has('wings')?1.4:1)
          if(n===4&&this.gear.has('sundial'))dmg*=1.25
          if(p.airborne&&this.gear.has('petal'))p.mp=min(60,p.mp+5)
          if(nova)dmg*=1.5
          if(n===4&&p.blade==='ember')dmg+=30
          this.damage(e,dmg,n===4?11:3.2)
        }
      }
      if(p.progress>=1||(n!==4&&p.progress>.84&&p.queued)){
        p.attack=0;p.progress=0
        if(p.queued)this.cut(input.mag>.1)
      }
    }
  }
  move(dt,input,yaw){
    const p=this.p
    p.hit=max(0,p.hit-dt*3.4)
    for(const key of ['inv','castCd','dashCd','cutWindow'])p[key]=max(0,p[key]-dt)
    const onDeck=this.patrol===watch&&!p.airborne
    this.fight(dt,input,yaw)
    const damp=1-Math.exp(-dt*(p.airborne?8:17))
    const speed=(p.dodge?0:p.attack||p.cast?1.55:!p.airborne&&this.gifts.has('tempo')?9.2:7.8)*input.mag
    p.vx+=(-sin(input.direction)*speed-p.vx)*damp
    p.vz+=(-cos(input.direction)*speed-p.vz)*damp
    p.x+=dt*p.vx;p.z+=dt*p.vz
    p.speed=min(1,hypot(p.vx,p.vz)/7.8)
    if(!p.attack&&!p.dodge&&!p.cast){
      if(this.lock)p.yaw=approachAngle(p.yaw,bearing(p,this.lock),1-Math.exp(-dt*20))
      else if(input.mag>.07)p.yaw=approachAngle(p.yaw,input.direction,1-Math.exp(-dt*20))
    }
    if(p.airborne && p.attack && p.vy<0)p.vy=max(-2.2,p.vy)
    p.vy-=24*dt
    if(p.airborne&&input.glide&&this.gear.has('feather'))p.vy=max(-2.45,p.vy)
    const old=p.y
    p.y+=dt*p.vy
    if(this.realm){
      if(this.encounter)constrain(p,18.75,this.encounter)
      this.travel(old)
      return
    }
    if(!this.eclipse)for(const c of this.colliders)if(p.y<(c.h??1.1))separate(p,c,c.r+.31)
    if(this.phase==='battle')constrain(p,18.75)
    else if((p.z>=19.8&&abs(p.x)<3.1)||p.z>20.2){
      streetWalls(p,max(old,p.y),.33)
    }else if(abs(p.z)>2.35&&abs(p.x)<21)constrain(p,20.2)
    // Auto-lunges stop just inside a roof lip. Running, dodging or jumping
    // still lets the player leave the fight in any direction.
    if(onDeck&&p.attack&&input.mag<.1){
      p.x=max(-11.68,min(-4.32,p.x));p.z=max(42.32,min(50.68,p.z))
    }
    const floor=ground(p.x,p.z)
    if(p.y<=floor&&old>=floor-.28&&p.vy<=0){
      if(p.airborne&&p.vy<-5)this.emit('land',p)
      p.y=floor;p.vy=0;p.jumps=0;p.airborne=false
      if(hypot(p.x,p.z)<19.8||p.z>=20)this.lastGround={x:p.x,y:p.y,z:p.z}
    }else p.airborne=true
    if(p.y<-4){
      Object.assign(p,this.lastGround,{vy:0,vx:0,vz:0,dodge:0,attack:0,cast:0})
      this.emit('return',p)
    }
    shards.forEach(([x,z],i)=>{
      if(!this.eclipse&&!this.taken.has(i)&&hypot(p.x-x,p.z-z,p.y-ground(x,z))<1.6){
        this.taken.add(i);p.hp+=5;p.max+=5
        this.emit('pickup',p)
      }
    })
    if(this.phase==='explore'||this.phase==='free')this.visitStreets()
    if(this.phase==='explore'&&!this.inStreet&&distance(p,seal)<3.7)this.startWave()
  }
  enemy(e,dt){
    const p=this.p
    if(e.shield>0)e.shield-=dt
    e.progress=min(1,e.progress+dt/e.duration)
    e.cd-=dt
    e.hit=max(0,e.hit-dt*5.2)
    e.x+=e.vx*dt;e.z+=e.vz*dt
    e.vx*=Math.exp(-dt*6.2);e.vz*=Math.exp(-dt*6.2)
    const d=distance(p,e),a=bearing(e,p)
    e.speed=0
    if(!e.hp)return
    if(!(e.boss&&riposteAI(this,e))&&!eliteAI(this,e,dt))this.standardEnemy(e,dt,p,d,a)
    for(const other of this.foes)if(other!==e&&other.hp)separate(e,other,e.r+other.r)
    if(!this.eclipse)for(const c of this.colliders)separate(e,c,e.r+c.r)
    if(abs(p.y-e.y)<1.5)separate(e,p,e.r+.42)
    if(this.patrol===watch){
      e.x=max(-11.3,min(-4.7,e.x));e.z=max(42.7,min(50.3,e.z))
    }else if(this.inStreet)streetWalls(e,0,e.r)
    else constrain(e,17.4,this.encounter)
  }
  standardEnemy(e,dt,p,d,a){
    if(e.mode==='move'||e.mode==='idle'){
      const melee=e.imp||e.boss
      const reach=e.boss?3.6:e.imp?2.05:12
      e.yaw=approachAngle(e.yaw,a,dt*9)
      const rush=e.boss&&this.eclipse
      if(e.cd<=0&&(e.boss||(d<reach&&!this.attackSlotsFull&&visible(e,p)))){
        e.step++
        e.blast=e.boss && (d>5||e.step%3===0)
        e.ranged=!melee||e.blast
        e.yaw=a
        const reach=e.boss?1.04:.75
        e.tx=e.ranged?p.x:e.x-sin(a)*reach
        e.tz=e.ranged?p.z:e.z-cos(a)*reach
        e.rad=e.blast?3.2:e.boss?3.45:e.imp?1.67:1.02
        if(rush&&e.step%3===2){
          e.tx=e.x;e.tz=e.z;e.rad=2.1;e.quake=true;e.ranged=e.blast=false
          this.emit('warning',e)
        }
        mode(e,'windup',e.boss?(rush?.63:.87):e.imp?.57:.8)
      }else{
        const speed=e.boss?(rush?5.8:4.15):e.imp?4.55:3.4
        const target=this.inStreet&&!e.y?chaseTarget(e,p):p
        if(target!==p){
          const heading=bearing(e,target)
          go(e,heading,min(speed*dt,distance(e,target)))
          e.yaw=approachAngle(e.yaw,heading,dt*14)
          e.speed=1
        }else{
          const forward=melee?(d>reach*.8?1:0):d>10?1:d<6?-1:0
          go(e,a,speed*forward*dt)
          go(e,a+e.turn*Math.PI/2,dt*speed*(forward===0?.81:.14))
          e.speed=forward===0?.55:1
        }
        e.mode='move'
      }
    }else if(e.mode==='windup'){
      // Track an early sidestep, then commit to the visible marker.
      if(e.ranged&&e.duration*(1-e.progress)>.46&&visible(e,p)){
        e.yaw=a;e.tx=p.x;e.tz=p.z
      }
      if(e.progress>=1){
        mode(e,'strike',e.boss?.56:.35);e.contact=false
        this.emit('strike',e)
      }
    }else if(e.mode==='strike'){
      if(e.progress<.34&&!e.ranged&&!e.quake)go(e,e.yaw,dt*(e.imp?5.5:3.4))
      if(!e.contact&&e.progress>=.35){
        e.contact=true
        if(e.quake){
          e.quake=false
          this.pulses.push({x:e.x,y:e.y,z:e.z,r:0,hit:false})
          this.emit('quake',e)
        }else if(e.ranged&&!e.boss){
          const angle=atan2(e.x-e.tx,e.z-e.tz)
          const spread=e.step%2===0||this.realm>=3
          for(const offset of spread?[-.24,0,.24]:[0])
            this.orbs.push({x:e.x,z:e.z,y:e.y+1.32,angle:angle+offset,t:2.5,id:this.id++})
        }else{
          this.emit('slam',e)
          if(visible(p,e)&&hypot(p.x-e.tx,p.z-e.tz)<e.rad+.12&&p.y-e.y<(e.blast?4:e.boss?1.8:1.15))
            this.hurt(e.boss?29:this.patrol===patrols[0]?12:15+this.realm,e.yaw)
        }
      }
      if(e.progress>=1)mode(e,'recover',e.boss?.63:.54)
    }else if(e.progress>=1){
      if(e.mode==='recover')e.cd=e.boss?.33:e.imp?.6:1
      mode(e,'move',1)
    }
  }
  step(dt,input,yaw){
    if(this.paused)return
    this.time+=dt
    const p=this.p
    if(this.phase==='dying'){
      if((this.clearTime-=dt)<=0){this.phase='defeat';this.emit('defeat')}
      return
    }
    p.mp=min(60,p.mp+dt*(this.gifts.has('flux')?6:3))
    if((this.chainTimer-=dt)<=0)this.chain=0
    this.move(dt,input,yaw)
    if(this.phase!=='battle'&&!this.inStreet)return
    this.elapsed+=dt
    for(const e of this.foes)this.enemy(e,dt)
    this.foes=this.foes.filter(e=>e.hp||e.progress<1)
    for(const o of this.orbs){
      go(o,o.angle,(o.speed??(11.25+this.realm*.38))*dt);o.t-=dt
      if(this.inStreet&&ground(o.x,o.z)>=o.y){o.t=0;continue}
      if(distance(p,o)<.88&&abs(p.y+.83-o.y)<1.03){
        o.t=0;this.hurt(16+this.realm,o.angle);this.emit('pop',o)
      }
    }
    this.orbs=this.orbs.filter(o=>o.t>0)
    for (const wave of this.pulses){
      wave.r+=13*dt
      if(!wave.hit&&abs(distance(p,wave)-wave.r)<.58){
        wave.hit=true
        if(p.y-wave.y<.85)this.hurt(25+this.realm,bearing(wave,p))
      }
    }
    this.pulses=this.pulses.filter(w=>w.r<30)
    if(p.dead)return
    if(!this.live.length){
      this.orbs.length=this.pulses.length=0
      this.clearTime+=dt
      if(this.clearTime>.72){
        if(this.inStreet)this.clearStreet(true)
        else this.complete()
      }
    }
  }
}
