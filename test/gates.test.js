import test from 'node:test'
import assert from 'node:assert/strict'
import {Run} from '../src/run.js'
import {Campaign,validSave} from '../src/campaign.js'
import {restore} from '../src/progress.js'
import {maps,tileAt} from '../src/line.js'
import {atEntrance,atStation,stationOpen,cityGates,insideGate,canTravel,gatesFor,remember,completeJourney} from '../src/gates.js'
import {streetFloor} from '../src/district.js'

const empty=()=>({save:null,hero:'riven',cleared:0,tickets:[]})
const reload=data=>restore({getItem:()=>JSON.stringify(data)})
const frame=1/60
function walk(run,target,until){
  for(let i=0;i<60*12;i++){
    const dx=run.p.x-target.x,dz=run.p.z-target.z
    if(until())return
    const direction=Math.atan2(dx,dz)
    run.step(frame,{direction,press:new Set(),mag:Math.min(1,Math.hypot(dx,dz))},direction)
  }
  assert.fail('Failed to reach '+[target.x,target.z]+' from '+[run.p.x,run.p.z])
}

test('the first run is a continuous city chase with no travel triggers before Vesper falls',()=>{
  const record=empty(),r=new Run()
  assert.deepEqual(cityGates(record),[])
  for(let i=0;i<120&&!r.inStreet;i++){
    assert.deepEqual(gatesFor(r,record),[])
    r.step(frame,{mag:1,direction:0,press:new Set()},0)
  }
  assert.equal(r.patrol.name,'Arcade')
  r.clearStreet(true)
  assert.equal(r.charge,100)
  assert.deepEqual(gatesFor(r,record),[])
  r.phase='battle'
  assert.deepEqual(gatesFor(r,record),[])
  completeJourney(record,r)
  r.phase='free'
  assert.equal(gatesFor(r,record)[0].z,-12)
  const saved=reload(record)
  assert.equal(saved.save.blade,'ember')
  assert.equal(saved.save.arriving,true)
  assert.deepEqual(cityGates(saved).map(g=>g.id),[1,-1])
  const replay=new Run()
  assert.deepEqual(gatesFor(replay,saved),[])
  replay.phase='free'
  assert.equal(gatesFor(replay,saved)[0].id,1)
  // Replaying the prologue cannot replace an existing campaign.
  remember(saved,new Campaign(1,undefined,{cleared:[1],checkpoint:1}).save())
  completeJourney(saved,r)
  assert.equal(saved.save.checkpoint,1)
})
test('returning saves still start in the arcade and reaching the clock is an explicit choice',()=>{
  const save=new Campaign(3,undefined,{cleared:[1],checkpoint:1}).save()
  const record=reload({...empty(),cleared:2,save})
  const r=new Run()
  assert(!atStation(r))
  assert(!atEntrance(r))
  assert(!stationOpen(empty()))
  assert(stationOpen(record))
  assert.deepEqual(gatesFor(r,record),[])
  walk(r,{x:0,z:113},()=>atEntrance(r))
  assert.deepEqual(gatesFor(r,record),[])
  assert(!atEntrance({...r,p:{...r.p,x:3}}))
  assert(!atEntrance({...r,phase:'battle'}))
  assert(!atEntrance({...r,realm:3}))
  const hub=new Run()
  hub.station=true
  assert(atStation(hub))
  assert(!atEntrance(hub))
  assert.deepEqual(gatesFor(hub,record).map(g=>g.id),[3,-1,1,2])
  assert.deepEqual(record.save,save)
})
test('the tracks remain a direct route and every unlocked doorway is reachable without hitting the patrol',()=>{
  const record=empty()
  record.cleared=5
  const doors=cityGates(record)
  assert.equal(doors.length,6)
  for(const g of doors){
    const r=new Run()
    assert.equal(streetFloor(g.x,g.z),0)
    walk(r,g,()=>doors.some(o=>insideGate(r.p,o)))
    assert(insideGate(r.p,g))
    assert(canTravel(r))
  }
  const r=new Run()
  for(let i=0;i<100&&!r.inStreet;i++){
    r.step(frame,{mag:1,direction:0,press:new Set()},0)
    assert(!doors.some(g=>insideGate(r.p,g)))
  }
  assert(r.inStreet)
  assert(!canTravel(r))
})
test('a gate requires entering the aperture and an inactive encounter',()=>{
  for(const g of cityGates({...empty(),cleared:5})){
    assert(!insideGate({...g,y:3.9},g))
    assert(!insideGate({...g,x:g.x+1.6*Math.cos(g.yaw),z:g.z-1.6*Math.sin(g.yaw)},g))
    assert(!insideGate({...g,x:g.x+.8*Math.sin(g.yaw),z:g.z+.8*Math.cos(g.yaw)},g))
  }
  for(const phase of ['battle','dying','choice','defeat','victory'])assert(!canTravel({phase,p:{}}))
})
test('every station gains a reachable return gate, every guardian opens the correct exit',()=>{
  const data=empty()
  for(let i=1;i<=5;i++){
    const r=new Campaign(i)
    for(let n=0;n<=5;n++){
      if(n)r.cleared.add(n)
      const g=gatesFor(r,data).at(-1)
      assert.equal(g.id,0)
      const t=r.map.courts[n]
      assert.equal(tileAt(r.map,g.x,g.z),t)
      assert.equal(g.base,t.y)
      assert.equal(g.y,t.y+3)
      assert(insideGate({...g,y:t.y},g))
      assert(!insideGate({...g,y:t.y-.21},g))
      assert(!insideGate({...g,y:t.y+3.5},g))
      r.backTo(t)
      walk(r,g,()=>insideGate(r.p,g))
      assert(canTravel(r))
    }
    r.phase='free'
    r.cleared.add(6)
    r.backTo(r.map.courts[6])
    completeJourney(data,r)
    const exit=gatesFor(r,data)[0]
    assert.equal(exit.id,i===5?0:i+1)
    assert.equal(exit.base,r.map.courts[6].y)
    walk(r,exit,()=>insideGate(r.p,exit))
    assert.equal(r.phase,'free')
    assert.equal(reload(data).cleared,i)
    if(i<5)assert.equal(reload(data).save.id,i+1)
  }
  assert.equal(data.save,null)
})
test('an earlier world does not overwrite a later checkpoint, including pre-portal saves',()=>{
  const old=empty()
  old.cleared=2
  old.save=new Campaign(3,undefined,{cleared:[1,3],checkpoint:3,hp:79}).save()
  const record=reload(old)
  assert.deepEqual(record.routes[3],old.save)
  remember(record,new Campaign(2).save())
  const both=reload(record)
  assert.deepEqual(both.routes[3],old.save)
  assert.equal(cityGates(both).find(g=>g.id===3).tag,'Resume  ·  III')
  completeJourney(both,new Campaign(2))
  assert.deepEqual(both.save,old.save)
  assert(validSave(both.save))
  const bad={...both,routes:{2:both.save,1:{id:1,hp:-1}}}
  assert.deepEqual(Object.keys(reload(bad).routes),['3'])
})
for(const map of maps.slice(1))test('skyrail delivers the player into '+map.rail.end.name+' with four steering rewards',()=>{
  let rings=0
  const r=new Campaign(map.id,name=>{if(name==='resonance')rings++},{cleared:[1],checkpoint:1,charge:0})
  const {start,end}=map.rail
  assert.equal(start.y,map.courts[1].y)
  assert.equal(end,map.courts[2])
  walk(r,start,()=>Math.hypot(r.p.x-start.x,r.p.z-start.z)<.2)
  r.step(frame,{press:new Set(['jump']),mag:0,direction:0},0)
  assert(r.ride)
  assert(!canTravel(r))
  for(let i=0;i<800&&r.ride;i++){
    const next=map.rail.rings[r.ride.next]
    const goal=(next?.lane||0)-r.ride.lane
    r.step(frame,{mag:Math.min(1,Math.abs(goal)*3),direction:-Math.sign(goal)*Math.PI/2,press:new Set()},0)
    assert.ok([r.p.x,r.p.z,r.p.y,r.p.yaw].every(Number.isFinite))
  }
  assert.equal(rings,4)
  assert.equal(r.charge,60)
  assert(!r.ride)
  assert.equal(r.p.y,end.y)
  r.step(frame,{mag:0,direction:0,press:new Set()},0)
  assert.equal(r.encounter,end)
})
