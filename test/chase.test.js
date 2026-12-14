import test from 'node:test'
import assert from 'node:assert/strict'
import {chaseTarget} from '../src/chase.js'
import {obstruction,streetWalls} from '../src/district.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const visible=(a,b,pad)=>obstruction({...a,y:0},{...b,y:0},pad)===1

test('an open street returns the original player and ignores height',()=>{
  const player=Object.freeze({x:0,z:58,y:3})
  assert.equal(chaseTarget(Object.freeze({x:-1,z:65}),player),player)
})

for (const [area,startZ,x,z] of [['Arcade',88,15.3,85],['Lantern Row',65,16,63],['North Gate',40,-15.5,45]]) {
  test(area+' patrol walks around the shops without clipping or stalling',()=>{
    const player=Object.freeze({x,z})
    for(const r of [.5,.58]){
      const enemy={x:0,z:startZ,r}
      assert.ok(!visible(enemy,player,0))
      let waypoints=0
      for(let i=0;i<480&&distance(enemy,player)>.15;i++){
        const point=chaseTarget(enemy,player)
        if(point!==player)waypoints++
        assert.ok(visible(enemy,point,r-.0001))
        const step=Math.min(1,.065/distance(enemy,point))
        enemy.x+=(point.x-enemy.x)*step
        enemy.z+=(point.z-enemy.z)*step
        const before={...enemy}
        streetWalls(enemy,0,r)
        assert.ok(distance(before,enemy)<.0001)
      }
      assert.ok(waypoints>0)
      assert.ok(distance(enemy,player)<.16)
      assert.equal(chaseTarget(enemy,player),player)
    }
  })
}

test('replan when the player changes sides and immediately resume a direct chase',()=>{
  const enemy={x:0,z:88},player={x:15,z:86}
  assert.ok(chaseTarget(enemy,player).x>0)
  player.x=-15
  assert.ok(chaseTarget(enemy,player).x<0)
  player.x=1
  assert.equal(chaseTarget(enemy,player),player)
})

test('a wall contact can slide free and a narrow passage has a safe approach',()=>{
  const enemy={x:5-.58,z:86,r:.58}
  const corner=chaseTarget(enemy,{x:15,z:86})
  assert.ok(visible(enemy,corner,.5799))
  assert.ok(distance(enemy,corner)>1)
  const gate={x:0,z:40}
  const narrow={x:-10,z:30.5}
  const end=chaseTarget(gate,narrow)
  assert.ok(visible(gate,end,.58))
  assert.ok(visible(end,narrow,0))
})
