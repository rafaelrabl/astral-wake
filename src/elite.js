// Campaign combat shares Run's hit rules, telegraphs and projectile simulation.
// The street patrol and first encounter with Vesper use separate move sets.
const {sin,cos,hypot,atan2,PI,min,max}=Math
const TAU=2*PI
const bearing=(a,b)=>atan2(a.x-b.x,a.z-b.z)
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const unitStats={
  // First chapter HP, collision radius, height of the health tag
  imp:[205,.50,1.64],wisp:[215,.58,2.16],rammer:[270,.74,2.06],
  cantor:[225,.60,2.69],guard:[260,.77,2.53],
  manta:[224,.71,2.84],hare:[275,.63,2.61],
}
const bossHP=[0,3060,3850,4550,5440,6400]
const scale=[0,1.16,1.35,1.55,1.75,1.95]

export function tuneEnemy(e,realm){
  e.realm=realm
  if(e.kind==='warden'){
    e.hp=e.max=bossHP[realm]
    e.r=1.02
    e.tagHeight=4.4
    e.boss=e.armored=true
  }else{
    const [health,r,h]=unitStats[e.kind]
    e.hp=e.max=Math.round(health*scale[realm])
    e.r=r
    e.tagHeight=h
    e.armored=e.kind==='guard'
  }
  e.step=0
  e.action=''
  e.broken=0
}

// The guard's shield points where the model faces. A player can walk around
// the locked windup, break it with a finisher or cast, or punish its recovery.
export function incoming(e,amount,force,magic,player){
  if(e.kind==='hare'&&e.broken>0)return amount*1.45
  if(e.kind!=='guard')return amount
  if(magic||force>6){
    e.broken=1.1
    e.armored=false
  }
  const front=cos(e.yaw-bearing(e,player))>.28
  if(e.armored&&front)return amount*.34
  if(!front)e.armored=false
  return amount
}

function phase(e,mode,duration){
  e.mode=mode
  e.duration=duration
  e.progress=0
}

// A chain of six light hits (or three finishers) provokes a close-range
// counter. Only start between moves, never cancel a telegraph or trial.
export function pressure(run,e,heavy){
  if(run.trial||e.riposte||run.time<e.riposteCooldownUntil)return
  const chain=run.time<e.pressureUntil?e.pressure:0
  e.pressure=chain+(heavy?2:1)
  e.pressureUntil=run.time+2.3
}

export function riposteAI(run,e){
  if(!e.riposte){
    if(e.pressure<6||run.time>=e.pressureUntil||run.trial||e.quake)return false
    if(e.mode!=='move'&&e.mode!=='idle'&&!(e.mode==='recover'&&e.progress>=.5))return false
    if(distance(e,run.p)>5.4)return false
    e.pressure=0
    e.riposte=true
    e.quake=e.ranged=e.blast=e.contact=false
    e.vx=e.vz=0
    e.tx=e.x;e.tz=e.z;e.rad=5.1
    phase(e,'windup',run.eclipse?.58:.7)
    run.emit('riposte',e)
  }else if(e.mode==='windup'&&e.progress>=1){
    phase(e,'strike',.42)
    run.emit('strike',e)
  }else if(e.mode==='strike'){
    const p=run.p
    if(!e.contact&&e.progress>=.35){
      e.contact=true
      run.emit('slam',e)
      if(hypot(p.x-e.tx,p.z-e.tz)<e.rad+.12&&p.y-e.y<1.38)
        run.hurt(32+run.realm*2,bearing(e,p))
    }
    if(e.progress>=1)phase(e,'recover',.92)
  }else if(e.mode==='recover'&&e.progress>=1){
    e.riposte=false
    e.riposteCooldownUntil=run.time+2.2
    e.cd=0
    phase(e,'move',1)
  }
  return true
}

function travel(e,yaw,amount){
  e.x-=sin(yaw)*amount
  e.z-=cos(yaw)*amount
}

// Small enemies share the opening between telegraphs. The deliberate turn
// rate on a guard allows a dodge through the front to become a flank.
function advance(e,player,dt){
  const yaw=bearing(e,player), d=distance(e,player)
  const caster=e.kind==='cantor'||e.kind==='manta'
  const speed=e.boss?4.6:caster?3.1:e.kind==='guard'?3.45:5.1
  const stop=caster?9:e.boss?2.65:2.1
  const forward=d>stop?1:caster&&d<6.2?-.7:0
  const turnRate=e.kind==='guard'?2.9:9
  const angle=atan2(sin(yaw-e.yaw),cos(yaw-e.yaw))
  e.yaw+=max(-dt*turnRate,min(dt*turnRate,angle))
  travel(e,yaw,speed*dt*forward)
  travel(e,yaw+e.turn*PI/2,speed*dt*(forward?.16:.68))
  e.mode='move'
  e.speed=forward?1:.56
}

// Timings are seconds. The hit lands 35% into the strike, at the end of
// the model's anticipation motion. Area attacks lock their center beforehand.
const moves={
  //             windup, strike, recovery, radius
  pounce:       [.92,.68,.91,1.96],
  spring:       [.76,.88,0,1.82],
  rebound:      [.57,.72,1.57,2.4],
  net:          [1.32,.68,1.16,6.1],
  hymn:         [.92,.58,.67,1.06],
  bash:         [.83,.58,.92,2.34],
  sweep:        [.79,.59,.78,3.54],
  rush:         [1.01,.79,.77,2.65],
  pillar:       [1.04,.61,.65,3.26],
  quake:        [1.08,.61,.73,2.12],
  blossom:      [.95,.92,.55,1.27],
  clock:        [1.02,1.19,.67,2.41],
  blink:        [1.13,.66,.68,2.96],
  quills:       [.89,.72,.69,1.18],
  twin:         [.74,.55,.49,3.78],
}
const scores=[
  null,
  ['rush','sweep','quake','sweep'],
  ['blossom','sweep','pillar','blossom','quake'],
  ['clock','rush','sweep','pillar','quake'],
  ['blink','quills','sweep','blink','quake'],
  ['twin','rush','clock','blink','quake','blossom'],
]

function chooseAction(run,e){
  if(e.kind==='manta')return 'net'
  if(e.kind==='hare')return 'spring'
  if(e.kind==='rammer')return 'pounce'
  if(e.kind==='cantor')return 'hymn'
  if(e.kind==='guard')return 'bash'
  const score=scores[e.realm]
  const move=score[e.step%score.length]
  if(move==='quake'&&run.pulses.length)return 'pillar'
  if((move==='sweep'||move==='twin')&&distance(e,run.p)>4.4)return 'rush'
  return move
}

function telegraph(run,e,action){
  const p=run.p
  const [windup,,,radius]=moves[action]
  const aroundSelf=action==='quake'||action==='clock'
  const melee=action==='bash'||action==='sweep'||action==='twin'
  e.action=action
  e.yaw=bearing(e,p)
  e.tx=aroundSelf?e.x:melee?e.x-sin(e.yaw)*1.1:p.x
  e.tz=aroundSelf?e.z:melee?e.z-cos(e.yaw)*1.1:p.z
  e.rad=radius
  e.ranged=!melee&&!['pounce','rush','spring','rebound'].includes(action)&&!aroundSelf
  e.blast=action==='pillar'
  e.quake=action==='quake'
  e.step++
  if(e.quake)run.emit('warning',e)
  if(action==='blink'){
    // Fade back into view well before contact. Clamp against this court,
    // including the chapters which are far from the original world origin.
    const center=run.encounter
    const a=(p.yaw??e.yaw+PI)+e.turn*.61
    let x=p.x+sin(a)*2.65-center.x, z=p.z+cos(a)*2.65-center.z
    const scale=min(1,16.3/(hypot(x,z)||1))
    e.x=center.x+x*scale
    e.z=center.z+z*scale
    e.yaw=bearing(e,p)
    e.turn*=-1
  }
  if(action==='pounce'||action==='rebound')e.armored=true
  phase(e,'windup',windup*(e.boss&&run.eclipse?.8:.93))
}

function volley(run,e,count,spacing,yaw=e.yaw){
  for(let i=0;i<count;i++){
    const angle=yaw+(i-(count-1)*.5)*spacing
    run.orbs.push({x:e.x,y:e.y+1.32,z:e.z,angle,t:2.7,id:run.id++})
  }
}

function contact(run,e){
  e.contact=true
  if(e.action==='net'){
    // The opening faces the Tideweaver. Keep it wide enough for a player
    // closing in, and never materialize a light on someone leaving the circle.
    for(let i=1;i<12;i++){
      const angle=e.yaw+i*TAU/12
      const x=e.tx+sin(angle)*e.rad,z=e.tz+cos(angle)*e.rad
      if(hypot(x-run.p.x,z-run.p.z)<1.9)continue
      run.orbs.push({x,y:e.y+1.32,z,angle,t:1.43,speed:4.55,id:run.id++})
    }
    return
  }
  if(e.action==='quake'){
    e.quake=false
    // main renders one ring at a time. Never leave an invisible older hit.
    run.pulses.length=0
    run.pulses.push({x:e.x,y:e.y,z:e.z,r:0,hit:false})
    run.emit('quake',e)
    return
  }
  if(e.action==='hymn')return volley(run,e,3,.29)
  if(e.action==='blossom')return volley(run,e,5,.32)
  if(e.action==='quills')return volley(run,e,7,.16)
  if(e.action==='clock')return volley(run,e,12,TAU/12,0)
  run.emit('slam',e)
  const p=run.p
  if(hypot(p.x-e.tx,p.z-e.tz)>e.rad+.1)return
  if(p.y-e.y>(e.blast?4:e.boss?1.83:1.28))return
  const impact=e.boss?22+2*e.realm:
    (e.action==='spring'?10:e.action==='rebound'?21:e.kind==='guard'?17:14)+e.realm
  run.hurt(impact,e.yaw)
}

function strike(run,e){
  const u=e.progress
  if(['pounce','rush','spring','rebound'].includes(e.action)){
    // Translate the attack to the committed spot, with room for its target.
    const f=min(1,u/.35)
    const t=f*f*(3-2*f)
    const gap=e.boss?1.38:1.02
    e.x=e.fromX+(e.tx+sin(e.yaw)*gap-e.fromX)*t
    e.z=e.fromZ+(e.tz+cos(e.yaw)*gap-e.fromZ)*t
  }
  if(!e.contact&&u>=.35)contact(run,e)
  if(!e.echoed&&u>=.82){
    e.echoed=true
    // The second volley fills the first one's gaps, never re-aiming at
    // someone who already stepped clear of the telegraph.
    if(e.action==='clock')volley(run,e,12,TAU/12,PI/12)
    if(e.action==='blossom')volley(run,e,4,.32)
  }
  if(u>=1){
    if(e.action==='spring'){
      telegraph(run,e,'rebound')
    }else if(e.action==='twin'){
      telegraph(run,e,'sweep')
      e.step-- // the two swings count as one place in the boss pattern
      e.duration=.47
    }else{
      phase(e,'recover',moves[e.action][2])
      // Getting hit can replace the recovery animation with a flinch.
      // Let the player finish a combo without cutting the opening short.
      if(e.action==='rebound'){
        e.broken=e.duration
        e.cd=e.duration+1.19
      }
      if(!e.boss)e.armored=false
    }
  }
}

export function eliteAI(run,e,dt){
  if(!e.realm||(!e.boss&&!['rammer','guard','cantor','hare','manta'].includes(e.kind)))return false
  if(!e.hp)return true
  if(e.kind==='hare')e.broken=max(0,e.broken-dt)
  if(e.kind==='guard'){
    e.broken=max(0,e.broken-dt)
    e.armored=!e.broken&&e.mode!=='recover'&&e.mode!=='hurt'
  }
  if(e.mode==='move'||e.mode==='idle'){
    const range=e.kind==='guard'?3.09:e.kind==='rammer'?10.5:e.kind==='hare'?8:15
    const ready=e.cd<=0&&distance(e,run.p)<=range
    const busy=ready&&!e.boss&&run.attackSlotsFull
    if(ready&&!busy)telegraph(run,e,chooseAction(run,e))
    else advance(e,run.p,dt)
  }else if(e.mode==='windup'){
    // Run.damage may interrupt any boss move at half health.
    if(e.quake)e.action='quake'
    if(e.progress>=1){
      phase(e,'strike',moves[e.action][1])
      e.contact=e.echoed=false
      e.fromX=e.x
      e.fromZ=e.z
      run.emit('strike',e)
    }
  }else if(e.mode==='strike')strike(run,e)
  else if(e.progress>=1){
    if(e.mode==='recover'){
      e.cd=e.boss?(run.eclipse?.18:.34):e.kind==='manta'?1.82:e.kind==='cantor'?1.02:.78
      e.turn*=-1
    }
    phase(e,'move',1)
  }
  return true
}
