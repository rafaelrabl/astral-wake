import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Campaign,wavesFor} from '../src/campaign.js'
import {maps} from '../src/line.js'

const idle={mag:0,direction:0,press:new Set()}
function start(id,station,wave){
  const releases=[]
  const run=new Campaign(id,(name,data)=>{if(name==='release')releases.push(data)})
  run.encounter=run.map.courts[station]
  run.backTo(run.encounter)
  run.wave=wave-1
  run.score=wavesFor(id,station)
  run.startWave()
  return {run,releases}
}

test('one hunt and one beacon per chapter with unobstructed spawns inside the court',()=>{
  for(const map of maps.slice(1)){
    let hunts=0,beacons=0
    for(let i=1;i<=6;i++){
      const score=wavesFor(map.id,i)
      for(let j=1;j<=score.length;j++){
        const {run}=start(map.id,i,j)
        const {x,y,z}=run.encounter
        assert.equal(run.live.length,score[j-1].length)
        if(run.marked)hunts++
        if(run.beacon)beacons++
        assert(!(run.marked&&run.beacon))
        if(j===1||i===6)assert(!run.marked&&!run.beacon)
        for(const e of run.live){
          assert.equal(e.y,y)
          assert(Math.hypot(e.x-x,e.z-z)<14.71)
          assert(!run.live.some(b=>b!==e&&Math.hypot(e.x-b.x,e.z-b.z)<e.r+b.r))
        }
      }
    }
    assert.equal(hunts,1)
    assert.equal(beacons,1)
  }
})

test('defeating the crowned captain cancels projectiles and releases each follower exactly once',()=>{
  const {run,releases}=start(1,2,3)
  const {marked}=run,count=run.live.length
  assert(marked.marked)
  for(let i=0;i<42;i++)run.step(1/60,idle,0)
  run.lock=run.live.find(e=>e!==marked)
  run.orbs.push({x:1,y:0,z:0})
  run.damage(marked,marked.max,10,true)
  run.damage(marked,marked.max,10,true)
  assert.equal(run.live.length,0)
  assert.equal(run.kills,count)
  assert.equal(run.hits,1)
  assert.equal(run.lock,null)
  assert.equal(run.orbs.length,0)
  assert.equal(run.marked,null)
  assert.equal(releases.length,1)
  assert.equal(releases[0].kind,'hunt')
  assert.equal(releases[0].count,count-1)
})

test('the beacon pauses in the air and outside the circle, then clears the wave after five seconds',()=>{
  const {run,releases}=start(1,4,2)
  run.step(1/60,{...idle,press:new Set(['jump'])},0)
  const progress=run.beacon.charge
  for(let i=0;i<18;i++)run.step(1/60,idle,0)
  assert.equal(run.beacon.charge,progress)
  const {x,y,z,r}=run.beacon
  run.backTo({x:x+r+1,y,z})
  run.step(1/60,idle,0)
  assert.equal(run.beacon.charge,progress)
  run.backTo(run.encounter)
  for(let i=0;i<300&&run.beacon;i++)run.step(1/60,idle,0)
  assert.equal(run.live.length,0)
  assert.equal(releases[0].kind,'beacon')
  assert.equal(run.beacon,null)
  for(let i=0;i<48;i++)run.step(1/60,idle,0)
  assert.equal(run.wave,3)
  assert.equal(run.beacon,null)
})

test('players can win a beacon wave through combat alone',()=>{
  const {run,releases}=start(1,4,2)
  for(let i=0;i<42;i++)run.step(1/60,idle,0)
  for(const e of run.live)run.damage(e,e.max*3,10,true)
  for(let i=0;i<48;i++)run.step(1/60,idle,0)
  assert.equal(run.wave,3)
  assert.equal(releases.length,0)
  assert.equal(run.beacon,null)
})
