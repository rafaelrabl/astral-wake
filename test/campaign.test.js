import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Campaign,validSave,wavesFor} from '../src/campaign.js'
import {maps,ending,homecoming,tileAt,heightAt} from '../src/line.js'
import {restore} from '../src/progress.js'
import {simulate} from '../scripts/pace.mjs'

const dt=1/60,idle={press:new Set(),mag:0,direction:0}
function walk(r,t,jump=false){
  for(let i=0;i<1200;i++){
    const {x,y,z}=r.p
    const d=Math.hypot(x-t.x,z-t.z)
    if(d<.13&&!r.p.airborne&&Math.abs(t.y-y)<.2)return
    const press=jump&&(i===0||i===24)?new Set(['jump']):idle.press
    const direction=Math.atan2(x-t.x,z-t.z)
    r.step(dt,{press,direction,mag:Math.min(1,d*1.6)},direction)
  }
  assert.fail('Failed to reach '+[t.x,t.y,t.z]+' from '+[r.p.x,r.p.y,r.p.z]+' in '+r.area)
}
test('all five chapters are beatable with movement and combat inputs',()=>{
  const results=simulate()
  assert.equal(results.length,5)
  assert.equal(results.reduce((sum,c)=>sum+c.kills,0),319)
  assert.equal(results.reduce((sum,c)=>sum+c.falls,0),0)
})
test('70 distinct encounter waves and traversable bridges with no hidden gaps',()=>{
  let count=0
  for(const m of maps.slice(1)){
    for(let i=1;i<=6;i++)count+=wavesFor(m.id,i).length
    for(const t of m.roads){
      const a=t.from,b=t.to
      let prev=a.y
      for(let i=0;i<=300;i++){
        const f=i/300,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f
        const tile=tileAt(m,x,z)
        assert(tile===a||tile===t||tile===b)
        const y=heightAt(tile,x,z)
        assert(Math.abs(y-prev)<.25)
        assert((y-prev)*(b.y-a.y)>=0)
        prev=y
      }
      assert.equal(prev,b.y)
    }
  }
  assert.equal(count,70)
})
for(const m of maps.slice(1)){
  test(m.name+' has a reachable ticket that survives a reload',()=>{
    const [index,dx,dn]=m.secret
    const c=m.courts[index]
    let tickets=0
    const r=new Campaign(m.id,ev=>{if(ev==='ticket')tickets++},{checkpoint:index,cleared:[index]})
    walk(r,{x:c.x+dx*19,z:c.z-dn*19,y:c.y})
    for(const t of m.tiles.filter(t=>t.kind==='step').slice(0,5))walk(r,t,true)
    const t=m.items[2]
    for(let i=0;i<120&&!tickets;i++){
      const direction=Math.atan2(r.p.x-t.x,r.p.z-t.z)
      const mag=Math.min(1,Math.hypot(r.p.x-t.x,r.p.z-t.z)*1.6)
      const press=i===0||i===24?new Set(['jump']):idle.press
      r.step(dt,{press,mag,direction},direction)
    }
    assert.equal(tickets,1)
    assert.equal(r.p.max,120)
    assert.equal(r.charge,100)
    assert.equal(r.p.x,c.x)
    assert.equal(r.p.y,c.y)
    const save=JSON.parse(JSON.stringify(r.save()))
    assert(validSave(save))
    const loaded=new Campaign(m.id,undefined,save)
    assert(loaded.taken.has(2))
    assert.equal(loaded.p.y,c.y)
    assert.equal(loaded.p.max,120)
  })
}
test('both side springs refill a hero, save progress and only award their bonus once',()=>{
  for(const m of maps.slice(1))for(const [i,t] of m.items.slice(0,2).entries()){
    const n=m.springs[i][0]
    const r=new Campaign(m.id,undefined,{cleared:[n],checkpoint:n})
    r.p.hp=6
    walk(r,t)
    assert(r.taken.has(i))
    assert.equal(r.p.hp,115)
    assert.equal(r.p.max,115)
    assert.equal(r.charge,100)
  }
})
test('a fall off a bridge returns the player to stable ground and only one bell is consumed',()=>{
  let falls=0
  const r=new Campaign(1,ev=>{if(ev==='return')falls++},{cleared:[1],checkpoint:1})
  const t=r.map.bells[0]
  walk(r,{...t,y:r.floorAt(t.x,t.z)})
  assert.equal(r.chimes.size,1)
  for(let i=0;i<110&&!falls;i++)r.step(dt,{...idle,mag:1},0)
  assert.equal(falls,1)
  assert(r.lastGround.y>0)
  for(let i=0;i<140;i++)r.step(dt,idle,0)
  assert.equal(r.floor,r.p.y)
  assert.equal(r.floor,r.lastGround.y)
  assert.equal(falls,1)
  assert.equal(r.charge,65)
  assert.equal(r.chimes.size,1)
})
test('an unfinished route cannot wake the guardian or forge a checkpoint',()=>{
  const r=new Campaign(1,undefined,{checkpoint:6,cleared:[1,2,3,4]})
  r.step(dt,idle,0)
  assert(!r.encounter)
  assert(!validSave(r.save()))
  const bad={cleared:0,hero:'lyra',tickets:[1,1,7],save:r.save()}
  assert.deepEqual(restore({getItem:()=>JSON.stringify(bad)}),{cleared:0,hero:'riven',tickets:[1],save:null})
  assert.equal(restore({getItem(){throw Error()}}).save,null)
})
test('the fifth ticket changes the ending, whatever the order',()=>{
  assert.notEqual(ending([1,2,3,5]),homecoming)
  assert.equal(ending([1,3,2,5,4]),homecoming)
})
test('each hero has a different burst and spends the meter exactly once',()=>{
  for(const [hero,dmg,hp] of [['riven',180,60],['lyra',135,86],['orrin',300,60]]){
    const r=new Campaign(5,undefined,{hero})
    r.spawn('guard',0,-2)
    const foe=r.live[0]
    foe.mode='idle';r.p.hp=60;r.charge=100;r.burst();r.burst()
    assert.equal(foe.hp,foe.max-dmg)
    assert.equal(r.charge,0)
    assert.equal(r.p.hp,hp)
  }
})
