import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Campaign} from '../src/campaign.js'
import {maps,heightAt,tileAt,route} from '../src/line.js'

// Use a normal checkpoint and only movement and jump inputs. A respawn
// could otherwise mask an impossible return jump off a narrow span.
function move(run,target,fps,jump=false){
  const {p}=run
  for(let i=0;i<fps*16;i++){
    const distance=Math.hypot(p.x-target.x,p.z-target.z)
    if(distance<.12&&!p.airborne&&Math.abs(p.y-target.y)<.06)return
    const direction=Math.atan2(p.x-target.x,p.z-target.z)
    const press=new Set()
    if(jump&&(i===0||i===Math.round(fps*.38)))press.add('jump')
    run.step(1/fps,{direction,mag:Math.min(1,distance*1.6),press},direction)
  }
  assert.fail('Could not reach '+[target.x,target.y,target.z]+' from '+[p.x,p.y,p.z])
}

for(const map of maps.slice(1)){
  test(map.name+' treasure perch is reachable in both directions with the default double jump',()=>{
    const {perch}=map,{approach,bridge}=perch
    assert.equal(tileAt(map,approach.x,approach.z),bridge)
    assert.equal(heightAt(bridge,approach.x,approach.z),approach.y)
    assert.equal(tileAt(map,perch.x,perch.z).kind,'perch')
    assert.equal(route(map,perch,new Set([1,2,3])).point,approach)
    for(const fps of [30,60,120]){
      let falls=0
      const run=new Campaign(map.id,e=>{if(e==='return')falls++},{checkpoint:3,cleared:[1,2,3]})
      move(run,approach,fps)
      move(run,perch,fps,true)
      assert.equal(tileAt(map,run.p.x,run.p.z),perch)
      move(run,approach,fps,true)
      assert.equal(tileAt(map,run.p.x,run.p.z),bridge)
      assert.equal(falls,0,'Unexpected respawn at '+fps+' fps')
    }
  })
}
