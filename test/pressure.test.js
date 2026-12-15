import test from 'node:test'
import assert from 'node:assert/strict'
import {Run,criticalLevel} from '../src/run.js'
import {Campaign} from '../src/campaign.js'

const dt=1/60
function duel(id=0){
  const events=[]
  const record=event=>events.push(event)
  const r=id?new Campaign(id,record):new Run([],record,{x:0,y:0,z:0})
  if(id){
    r.encounter=r.map.courts[6]
    r.backTo(r.encounter)
  }
  r.phase='battle'
  r.spawn('warden',r.p.x,r.p.z-2)
  const e=r.foes[0]
  Object.assign(e,{mode:'move',progress:0})
  function until(check){
    for(let i=0;i<240&&!check();i++)r.step(dt,{press:new Set(),mag:0,direction:0},0)
    assert(check(),e.mode+' after '+events.join(','))
  }
  return {r,e,events,until}
}

test('health warnings scale with max HP, reset on healing and never sound during defeat',()=>{
  const p={max:160,hp:160}
  for(const [hp,level] of [[41,0],[40,1],[21,1],[20,2],[1,2],[0,0],[66,0]]){
    p.hp=hp
    assert.equal(criticalLevel(p),level)
  }
  assert.equal(criticalLevel({max:100,hp:1,dead:true}),0)
})

test('in every world, finishers provoke one counter followed by a punish window and a cooldown',()=>{
  for(let realm=0;realm<=5;realm++){
    const {r,e,until,events}=duel(realm)
    for(let i=0;i<3;i++)r.damage(e,10,11)
    until(()=>e.riposte)
    assert.equal(e.mode,'windup')
    assert(!e.contact)
    assert.equal(e.tx,e.x)
    assert.equal(e.tz,e.z)
    assert.equal(r.p.hp,r.p.max)
    until(()=>e.contact)
    assert.equal(r.p.hp,r.p.max-32-2*realm)
    const hp=e.hp
    r.damage(e,20,3)
    assert.equal(e.hp,hp-27)
    until(()=>!e.riposte)
    assert.equal(events.filter(x=>x==='riposte').length,1)
    for(let i=0;i<6;i++)r.damage(e,1,3)
    assert.equal(e.pressure,0)
    assert.equal(hp-e.hp,33)
  }
})

test('a late dodge through the counter earns a Reprise, a jump avoids it, backing off resets pressure',()=>{
  for(const input of ['dash','jump']){
    const {r,e,until,events}=duel()
    for(let i=0;i<5;i++)r.damage(e,10,3)
    r.time+=2.4
    r.damage(e,10,3)
    assert.equal(e.pressure,1)
    for(let i=0;i<5;i++)r.damage(e,10,3)
    until(()=>e.riposte)
    until(()=>input==='dash'?e.mode==='strike':e.progress>.65)
    r.step(dt,{press:new Set([input]),mag:0,direction:0},0)
    until(()=>e.contact)
    assert.equal(r.p.hp,r.p.max)
    if(input==='dash'){
      assert(events.includes('perfect'))
      r.step(dt,{press:new Set(['interact']),mag:0,direction:0},0)
      assert(events.includes('reprise'))
    }
  }
})

test('an announced attack finishes first and an eclipse cancels a counter without a double hit',()=>{
  const {r,e,events,until}=duel(1)
  until(()=>e.mode==='windup')
  for(let i=0;i<6;i++)r.damage(e,2,3)
  until(()=>e.riposte)
  assert(events.indexOf('slam')>=0&&events.indexOf('slam')<events.indexOf('riposte'))
  r.damage(e,e.max,11)
  assert(r.eclipse&&r.trial)
  assert.equal(e.riposte,false)
  assert.equal(e.pressure,0)
  until(()=>events.includes('quake'))
  for(let i=0;i<6;i++)r.damage(e,2,3)
  assert.equal(e.pressure,0)
})

test('wisps commit to a target, alternate single and fan shots, and open with a fan later',()=>{
  for(const id of [0,3]){
    const {r,e,until}=duel(id)
    r.foes=[]
    r.spawn('wisp',e.x,e.z-6)
    const w=r.foes[0]
    until(()=>w.mode==='windup')
    r.p.x+=1
    until(()=>w.progress>.55)
    assert.equal(w.tx,r.p.x)
    r.p.x+=2
    until(()=>r.orbs.length)
    assert.notEqual(w.tx,r.p.x)
    assert.equal(r.orbs.length,id?3:1)
    until(()=>w.mode==='windup'&&w.step===2)
    until(()=>w.mode==='strike'&&w.contact)
    assert.equal(new Set(r.orbs.map(o=>o.angle)).size,3)
  }
})
