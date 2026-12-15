import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {createHero} from '../src/hero.js'

test('unlockable heroes animate independent outfits and share the blade rig',()=>{
  const counts=new Set()
  let length
  for(const hero of ['riven','lyra','orrin']){
    const {root,update,tip,base}=createHero(hero)
    assert.equal(root.name,hero)
    for(let i=0;i<90;i++){
      const t=i/90
      update(1/60,{time:t*1.5,speed:.83,blade:['tide','ember','veil'][i%3],
        airborne:i<20,vy:9-45*t,attack:i<20?4:0,progress:i/20,
        cast:i>=20&&i<50?(i-20)/30:0,dodge:i>=50?(i-50)/40:0})
      root.updateMatrixWorld()
      const d=base.getWorldPosition(new Vector3()).distanceTo(tip.getWorldPosition(new Vector3()))
      length??=d
      assert.ok(Math.abs(d-length)<1e-5)
    }
    let count=0
    root.traverse(o=>{
      assert.ok(o.matrixWorld.elements.every(Number.isFinite))
      if(o.isMesh){
        count+=o.geometry.attributes.position.count
        for(const attribute of Object.values(o.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite))
      }
    })
    counts.add(count)
  }
  assert.equal(counts.size,3)
})
