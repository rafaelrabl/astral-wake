import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene} from 'three'
import {Campaign} from '../src/campaign.js'
import {createEclipse} from '../src/eclipse.js'
import {createTrials,updateTrial} from '../src/trials.js'

const dt=1/60

function setup(id){
  const events=[]
  const run=new Campaign(id,(name,data)=>events.push([name,data]))
  const court=run.map.courts[6]
  run.encounter=court
  run.phase='battle'
  run.backTo(court)
  run.p.z+=18.45
  run.p.hp=55
  run.spawn('warden',court.x,court.z)
  const boss=run.foes[0]
  assert.equal(run.p.y,court.y)
  assert.equal(boss.y,court.y)
  boss.mode='move'
  run.damage(boss,boss.max,0,true)
  assert.equal(run.trial.boss,boss)
  assert.equal(boss.hp,boss.max/2)
  // Advance the brief shield before isolating the trial from other attacks.
  for(let i=0;i<70;i++){
    run.enemy(boss,dt)
    updateTrial(run,dt)
  }
  assert.equal(run.trial.hint,'')
  return {run,boss,events,court}
}

// Drive each objective from the edge of the translated arena using actual
// running speeds and jump arcs. Only the guardian's attacks are omitted.
for(let id=1;id<=5;id++)test('eclipse trial '+id+' can be solved with movement and jumps',()=>{
  const {run,boss,court,events}=setup(id)
  let prompted=false
  for(let i=0;i<60*15&&run.trial;i++){
    const t=run.trial,{p}=run
    const input={press:new Set(),direction:0,mag:0}
    if(t.hint){
      prompted=true
      if(t.goal)assert(t.goal.y>court.y)
      if(id===3){
        if(t.progress>.78&&!p.airborne)input.press.add('jump')
      }else if(id===4){
        input.mag=1
        input.direction=t.step%2?Math.PI:0
      }else{
        const target=t.goal||t.marks[0]
        const d=Math.hypot(p.x-target.x,p.z-target.z)
        assert(Math.hypot(court.x-target.x,court.z-target.z)<18.75)
        input.direction=Math.atan2(p.x-target.x,p.z-target.z)
        input.mag=Math.min(1,d)
        if(id===2&&d<3.6&&!p.airborne)input.press.add('jump')
      }
    }
    run.move(dt,input,0)
    updateTrial(run,dt)
  }
  assert(prompted)
  assert.equal(run.trial,null)
  assert.equal(run.p.hp,80)
  assert.equal(run.charge,100)
  assert.equal(boss.mode,'recover')
  assert(boss.hp<boss.max/2)
  for(let i=0;i<6;i++)run.damage(boss,2,11)
  assert.equal(boss.pressure,0)
  assert.equal(boss.riposteCooldownUntil,run.time+boss.duration)
  assert(events.some(([name])=>name==='resonance'))
  for(const [name,point] of events)if(name==='resonance')assert(point.y>court.y)
})

test('standing under an elevated rose still requires a jump',()=>{
  const {run,court}=setup(2)
  for(let i=0;i<100;i++)updateTrial(run,dt)
  const mark=run.trial.marks[0]
  Object.assign(run.p,{x:mark.x,z:mark.z})
  assert.equal(run.p.y,court.y)
  updateTrial(run,dt)
  assert(!mark.lit)
  run.p.y+=1.3
  updateTrial(run,dt)
  assert(mark.lit)
})

test('all trials expire without locking the fight or ending a low-health run',()=>{
  for(let id=1;id<=5;id++){
    const {run,boss,court,events}=setup(id)
    run.p.hp=5
    for(let i=0;i<60*16;i++)updateTrial(run,dt)
    assert.equal(run.trial,null)
    assert.equal(run.phase,'battle')
    assert.equal(boss.hp,boss.max/2)
    assert.equal(run.p.hp,1)
    if(id===3||id===4){
      const misses=events.filter(([name])=>name==='slam')
      assert.equal(misses.length,3)
      assert(misses.every(([,data])=>data.y===court.y))
    }
  }
})

test('trial markers follow active mechanics and clear with the guardian',()=>{
  const scene=new Scene(),show=createTrials(scene)
  for(let id=1;id<=5;id++){
    const {run,boss,court}=setup(id)
    show(run,0)
    assert.equal(scene.children[0].visible,false)
    for(let i=0;i<60*3;i++)updateTrial(run,dt)
    show(run,3)
    assert.equal(scene.children[0].visible,true)
    assert.equal(scene.children[0].position.y,court.y)
    scene.updateMatrixWorld()
    scene.traverse(m=>assert(m.matrixWorld.elements.every(Number.isFinite)))
    boss.hp=0
    updateTrial(run,dt)
    show(run,4)
    assert.equal(run.trial,null)
    assert.equal(scene.children[0].visible,false)
  }
})

test('the eclipse vault follows the arena floor and returns to the city',()=>{
  const scene=new Scene(),show=createEclipse(scene),camera=new PerspectiveCamera()
  const {court}=setup(5)
  camera.position.set(court.x,court.y+6,court.z+9)
  show(camera,0,1,court)
  const [vault]=scene.children
  assert.deepEqual(vault.position.toArray(),[court.x,court.y,court.z])
  assert.equal(vault.scale.y,1)
  camera.position.set(0,6,9)
  show(camera,0,1)
  assert.deepEqual(vault.position.toArray(),[0,0,0])
})
