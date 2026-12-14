import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {createHero} from '../src/hero.js'
import {blades} from '../src/run.js'

test('all three models switch cleanly during movement and keep the trail attached',()=>{
  const {root,update,tip,base}=createHero()
  const a=new Vector3(),b=new Vector3()
  const length=tip.getWorldPosition(a).distanceTo(base.getWorldPosition(b))
  const models=new Set()
  let time=0
  for(const {id} of [...blades,blades[0]]){
    for(let i=0;i<60;i++){
      const progress=i%12/12,attack=Math.floor(i/12)
      update(1/60,{time:time+=1/60,blade:id,progress,attack,speed:.9,airborne:i<15,jumps:2,vy:4-i*.2})
      root.updateMatrixWorld()
      const visible=blades.filter(({id})=>root.getObjectByName(id)?.visible)
      assert.deepEqual(visible.map(o=>o.id),[id])
      const scale=tip.getWorldPosition(a).distanceTo(base.getWorldPosition(b))
      assert.ok(Math.abs(scale-length)<1e-5)
      models.add(root.getObjectByName(id))
    }
  }
  assert.equal(models.size,3)
  root.traverse(obj=>{
    if(obj.isMesh)for(const attr of Object.values(obj.geometry.attributes)){
      assert.ok(attr.array.every(Number.isFinite),obj.name+' has invalid vertices')
    }
  })
})
