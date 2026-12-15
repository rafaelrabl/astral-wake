import test from 'node:test'
import assert from 'node:assert/strict'
import { Campaign } from '../src/campaign.js'
import { Run } from '../src/run.js'
import { createFoe } from '../src/foes.js'
import { eliteAI } from '../src/elite.js'

// An isolated court, using the game's own cooldowns, knockback, collision,
// damage and half-health interruption. Only advance the enemy under test.
function duel(kind,realm=1,d=3){
  const events=[]
  const run=new Campaign(realm,(event,e)=>events.push([event,e?.action]))
  run.encounter=run.map.courts[6]
  run.backTo(run.encounter)
  run.spawn(kind,run.p.x,run.p.z-d)
  const foe=run.foes[0]
  assert.equal(run.p.y,run.encounter.y)
  assert.equal(foe.y,run.encounter.y)
  function until(predicate){
    for(let i=0;i<600;i++){
      if(predicate())return
      run.enemy(foe,1/60)
    }
    assert.fail(kind+' did not reach expected state, last action '+foe.action+' / '+foe.mode)
  }
  return {run,foe,events,until}
}

test('the original square keeps its own AI and health values',()=>{
  const run=new Run()
  for(const kind of ['imp','wisp','warden'])run.spawn(kind,0,0)
  assert.deepEqual(run.foes.map(e=>e.hp),[76,86,780])
  for(const e of run.foes)assert.equal(eliteAI(run,e,1/60),false)
})

test('a rammer lands on the original marker even when the player moves',()=>{
  for(const evade of [false,'strafe','jump']){
    const {run,foe,until}=duel('rammer',1,9)
    until(()=>foe.mode==='windup')
    const landing=foe.tz
    assert.ok(foe.armored)
    if(evade==='strafe')run.p.x+=4
    if(evade==='jump')run.p.y+=2
    until(()=>foe.mode==='recover')
    assert.ok(Math.abs(foe.z-landing)<1.6)
    assert.equal(foe.armored,false)
    assert.equal(run.p.hp,run.p.max-(evade?0:12))
  }
})

test('front strikes are reduced until a finisher or magic breaks the guard',()=>{
  for(const [force,magic] of [[11,false],[8,true]]){
    const {run,foe,until}=duel('guard',3,2.4)
    until(()=>foe.mode==='move')
    run.damage(foe,100,3)
    assert.equal(foe.hp,foe.max-34)
    assert.equal(foe.mode,'move')
    run.damage(foe,50,force,magic)
    assert.equal(foe.hp,foe.max-84)
    assert.equal(foe.armored,false)
    assert.equal(foe.mode,'hurt')
  }
  const {run,foe,until}=duel('guard',3,2.4)
  until(()=>foe.mode==='move')
  run.p.z=foe.z-2
  run.damage(foe,50,3)
  assert.equal(foe.hp,foe.max-50)
})

test('cantors fire a three-note spread, Briar fills the gaps in a second volley',()=>{
  for(const [kind,count,final] of [['cantor',3,3],['warden',5,9]]){
    const {run,foe,until}=duel(kind,2,7)
    until(()=>run.orbs.length>0)
    assert.equal(run.orbs.length,count)
    until(()=>foe.mode==='recover')
    assert.equal(run.orbs.length,final)
    assert(run.orbs.every(o=>o.y===run.encounter.y+1.32))
    assert.equal(new Set(run.orbs.map(o=>o.angle)).size,final)
    assert.equal(new Set(run.orbs.map(o=>o.id)).size,final)
  }
})

test('the clock fires two interleaved rings of twelve',()=>{
  const {run,foe,until}=duel('warden',3)
  until(()=>foe.mode==='recover')
  assert.equal(run.orbs.length,24)
  const angles=run.orbs.map(o=>o.angle).sort((a,b)=>a-b)
  for(let i=1;i<angles.length;i++){
    assert.ok(Math.abs(angles[i]-angles[i-1]-Math.PI/12)<1e-6)
  }
})

test('Tideweaver leaves an opening towards itself and closes on the original cast site',()=>{
  const {run,foe,until}=duel('manta',2,9)
  until(()=>foe.mode==='windup')
  const {tx,tz,rad}=foe
  run.p.x+=3
  until(()=>run.orbs.length)
  assert.equal(run.orbs.length,11)
  for(const o of run.orbs){
    assert.equal(o.y,run.encounter.y+1.32)
    assert.ok(Math.abs(Math.hypot(o.x-tx,o.z-tz)-rad)<1e-6)
    assert.ok(Math.cos(o.angle-foe.yaw)<.9)
    assert.ok(o.speed*o.t>rad&&o.speed<5)
    assert.ok(Math.abs(o.x-Math.sin(o.angle)*rad-tx)<1e-6)
    assert.ok(Math.abs(o.z-Math.cos(o.angle)*rad-tz)<1e-6)
  }
})

test('Tideweaver’s net can be interrupted or crossed without spawning a shot on the hero',()=>{
  const {run,foe,until}=duel('manta',2,9)
  until(()=>foe.mode==='windup')
  run.damage(foe,44,8,true)
  assert.equal(foe.mode,'hurt')
  until(()=>foe.mode==='windup')
  run.p.x=foe.tx+foe.rad
  until(()=>run.orbs.length)
  assert.equal(run.orbs.length,10)
  assert.ok(run.orbs.every(o=>Math.hypot(o.x-run.p.x,o.z-run.p.z)>1.9))
})

test('Tickjack locks both landing zones separately and takes extra damage after the rebound',()=>{
  const {run,foe,until}=duel('hare',3,6)
  until(()=>foe.mode==='windup')
  assert.equal(foe.action,'spring')
  run.p.x+=3
  until(()=>foe.action==='rebound')
  assert.equal(foe.tx,run.p.x)
  assert.equal(foe.mode,'windup')
  assert.equal(foe.armored,true)
  run.p.x-=3
  until(()=>foe.mode==='recover')
  assert.equal(run.p.hp,run.p.max)
  assert.equal(foe.armored,false)
  run.damage(foe,100,3)
  assert.equal(foe.max-foe.hp,145)
  until(()=>foe.mode==='move')
  run.damage(foe,100,3)
  assert.equal(foe.max-foe.hp,290)
  until(()=>foe.mode==='windup')
  assert.equal(foe.broken,0)
})

test('the Archivist reappears behind the player inside the translated arena',()=>{
  const {run,foe,until}=duel('warden',4)
  until(()=>foe.action==='blink')
  assert.ok(foe.z>run.p.z)
  assert.ok(Math.hypot(run.encounter.x-foe.x,run.encounter.z-foe.z)<17)
  assert.equal(foe.tx,run.p.x)
  assert.equal(foe.tz,run.p.z)
})

test('Vesper follows a close sword strike with a second telegraphed cut',()=>{
  const {events,until}=duel('warden',5)
  until(()=>events.filter(([name])=>name==='strike').length===2)
  assert.deepEqual(events.filter(([name])=>name==='strike').map(e=>e[1]),['twin','sweep'])
})

test('eclipse cancels every chapter opener and deals one visible shockwave',()=>{
  for(let realm=1;realm<=5;realm++){
    const {run,foe,events,until}=duel('warden',realm)
    until(()=>foe.mode==='windup')
    run.damage(foe,foe.max,9,true)
    assert.equal(foe.hp,foe.max*.5)
    assert.ok(run.eclipse)
    until(()=>foe.mode==='recover')
    assert.equal(run.pulses.length,1)
    assert.equal(run.pulses[0].y,run.encounter.y)
    assert.equal(run.orbs.length,0)
    assert.equal(events.filter(([name])=>name==='quake').length,1)
    assert.equal(foe.shield>0,false)
  }
})

test('a shockwave on the Tide Gate hits a grounded player and passes under a jump',()=>{
  for(const jump of [false,true]){
    const {run,foe,until}=duel('warden',1,5)
    run.phase='battle'
    until(()=>foe.mode==='windup')
    run.damage(foe,foe.max,9,true)
    until(()=>foe.mode==='recover')
    const [wave]=run.pulses
    for(let i=0;i<36&&!wave.hit;i++){
      run.step(1/60,{mag:0,direction:0,press:new Set(jump&&!i?['jump']:[])},0)
    }
    assert(wave.hit)
    assert.equal(run.p.hp===run.p.max,jump)
  }
})

test('new models keep finite joint transforms and share cached geometry per design',()=>{
  const silhouettes=new Set()
  for(const [kind,realm] of [['rammer',1],['cantor',2],['guard',3],['manta',2],['hare',3],...[0,1,2,3,4,5].map(i=>['warden',i])]){
    const actor=createFoe(kind,realm)
    const copy=createFoe(kind,realm)
    const mesh=actor.root.getObjectByName('body')
    assert.equal(mesh.geometry,copy.root.getObjectByName('body').geometry)
    if(kind==='warden')silhouettes.add(actor.root.getObjectByName('wing1').geometry)
    for(const mode of ['spawn','move','windup','strike','recover','hurt','dead']){
      for(const progress of [0,.28,.35,.82,1]){
        actor.update(1/60,{mode,progress,time:3.3,speed:1,action:realm===4?'blink':'clock',hp:50,max:100})
        actor.root.updateMatrixWorld(true)
        actor.root.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)))
      }
    }
  }
  assert.equal(silhouettes.size,6)
})
