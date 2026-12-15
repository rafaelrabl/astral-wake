import test from 'node:test'
import assert from 'node:assert/strict'
import {capacity,collect,inventory,nearChest,relics,spent,toggle,treasureFor} from '../src/relics.js'
import {Campaign} from '../src/campaign.js'
import {restore} from '../src/progress.js'
import {Run} from '../src/run.js'
import {streetFloor} from '../src/district.js'
import {heightAt,maps,tileAt} from '../src/line.js'

test('all 17 chests stand on accessible surfaces, respect height and open only once',()=>{
  const bag=inventory()
  for(const map of maps){
    const run=map?new Campaign(map.id):new Run()
    run.chests=treasureFor(map)
    for(const c of run.chests){
      const floor=map?heightAt(tileAt(map,c.x,c.z),c.x,c.z):streetFloor(c.x,c.z)
      assert.equal(c.y,floor)
      Object.assign(run.p,{x:c.x,y:c.y+2,z:c.z})
      assert(!nearChest(run,bag))
      run.p.y=c.y
      assert.equal(nearChest(run,bag),c)
      run.phase='battle'
      assert(!nearChest(run,bag))
      run.phase='explore'
      assert(collect(bag,c.id))
      assert(!nearChest(run,bag))
      assert(!collect(bag,c.id))
    }
  }
  assert.equal(bag.opened.length,17)
  assert.equal(capacity(bag),7)
  assert(spent(bag)<=7)
  assert.equal(bag.charm,'dew')
  assert(toggle(bag,'ink'))
  assert.equal(bag.charm,'ink')
  assert(toggle(bag,'ink'))
  assert.equal(bag.charm,null)
})

test('inventory discards forged items and cannot overspend or stack a skill',()=>{
  const bag=inventory({opened:['echoing','echoing','feather','fake'],skills:['echoing','feather','echoing'],charm:'reef'})
  assert.deepEqual(bag,{opened:['feather','echoing'],skills:['echoing'],charm:null})
  assert(!toggle(bag,'feather'))
  assert(!toggle(bag,'reef'))
  assert(toggle(bag,'echoing'))
  assert(toggle(bag,'feather'))
  assert.equal(spent(bag),2)
  assert(collect(bag,'crystal3'))
  assert(toggle(bag,'echoing'))
  assert.equal(spent(bag),3)
  assert.equal(new Set(relics.map(r=>r.id)).size,relics.length)
})

test('pre-terrace saves keep stations, gear and approach notes when redundant tracks disappear',()=>{
  for(const [id,count] of [[1,24],[2,27],[3,33],[4,27],[5,30]]){
    const save=new Campaign(id,undefined,{cleared:[1,2],checkpoint:2,taken:[2],chimes:[4,14,count-1]}).save()
    delete save.layout
    const saved={cleared:id-1,tickets:[1],save,routes:{[id]:save},bag:{opened:['dew'],charm:'dew'}}
    const reload=obj=>restore({getItem:()=>JSON.stringify(obj)})
    const after=reload(saved)
    assert.deepEqual(after.save.chimes,[4,14])
    assert.equal(after.save.checkpoint,2)
    assert.equal(after.bag.charm,'dew')
    assert.deepEqual(after.routes[id],after.save)
    assert.deepEqual(reload(after),after)
  }
})

const input=(...actions)=>({press:new Set(actions),mag:0,direction:0})
test('Reprise is a single response to a perfect dodge, reaches a distant attacker and respects equipped effects',()=>{
  const run=new Run([],undefined,{x:0,y:0,z:0}),p=run.p
  run.gear=new Set(['reef','echoing','veilstep'])
  run.spawn('imp',p.x,p.z-12)
  const foe=run.foes[0]
  Object.assign(foe,{mode:'idle',hp:210,max:210})
  Object.assign(p,{hp:42,dodge:.2,inv:.4,dashCd:.63})
  run.hurt(20,0)
  assert(run.counter>0)
  assert.equal(p.dashCd,0)
  run.fight(.01,input('interact'),0)
  assert.equal(foe.hp,122)
  assert.equal(p.inv,1)
  assert.equal(p.hp,54)
  assert.equal(run.counter,0)
  run.fight(.01,input('interact'),0)
  assert.equal(foe.hp,122)
  run.counter=.004
  run.fight(.01,input('interact'),0)
  assert.equal(foe.hp,122)
})
test('Glide applies only while falling with jump held, Inkstone stacks with Overflow',()=>{
  const run=new Campaign()
  run.gear=new Set(['feather','ink'])
  assert.equal(run.cost,16)
  run.gifts.add('flux')
  assert.equal(run.cost,6)
  Object.assign(run.p,{airborne:true,vy:-9,y:5})
  run.move(.01,{...input(),glide:true},0)
  assert.equal(run.p.vy,-2.45)
  run.move(.01,input(),0)
  assert(run.p.vy< -2.45)
})
