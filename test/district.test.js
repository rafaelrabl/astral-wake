import test from 'node:test'
import assert from 'node:assert/strict'
import {Run, blades} from '../src/run.js'
import {ground, seal, shards} from '../src/world.js'
import {cache, obstruction, patrols} from '../src/district.js'

const dt=1/60
function drive(run,x,z,jump=false){
  const p=run.p
  for(let i=0;i<330;i++){
    const d=Math.hypot(p.x-x,p.z-z)
    if(d<.12&&!p.airborne&&(!jump||i>0))return
    const press=new Set()
    if(jump&&(i===0||i===23))press.add('jump')
    run.step(dt,{press,direction:Math.atan2(p.x-x,p.z-z),mag:Math.min(1,d*1.6)},0)
  }
  assert.fail('Could not reach '+[x,z]+' from '+[p.x,p.y,p.z]+' in '+run.phase)
}

test('the west canopy and four running jumps lead to Nightfall',()=>{
  const run=new Run()
  drive(run,0,93)
  drive(run,-7,93,true)
  assert.equal(run.p.y,1.45)
  for(const [z,y] of [[87,3.05],[74,4.55],[60,6.1],[46,7.65]]){
    if(z===74)drive(run,-8,83.8)
    if(z===60)drive(run,-8,70.8)
    if(z===46)drive(run,-8,56.8)
    drive(run,-8,z,true)
    assert.equal(run.p.y,y)
    assert.equal(ground(run.p.x,run.p.z),y)
  }
  assert.equal(run.taken.size,3)
  assert.equal(run.p.blade,'veil')
  assert.equal(run.area,'Crown Heights')
  assert.ok(run.switchBlade())
  assert.equal(run.p.blade,'tide')
  assert.ok(!run.equip('ember'))
  assert.ok(run.equip('veil'))
  drive(run,0,46)
  assert.equal(run.p.y,0)
})

test('the back alleys and east roof have accessible shards and wall collision',()=>{
  const run=new Run()
  drive(run,0,93)
  drive(run,15.3,93)
  drive(run,15.3,85)
  drive(run,15.3,67.5)
  drive(run,8,67.5)
  drive(run,8,64.5,true)
  drive(run,8,56,true)
  drive(run,8,46,true)
  assert.equal(run.p.y,4.75)
  drive(run,8,53)
  drive(run,-15.5,53)
  drive(run,-15.5,50)
  assert.equal(run.taken.size,3)
  assert.equal(run.p.max,115)
  assert.equal(ground(cache.x,cache.z),cache.y)
  assert.equal(shards.length,11)
  assert.ok(obstruction({x:0,y:1,z:83},{x:16,y:1,z:83})<1)
  assert.equal(obstruction({x:0,y:6,z:74},{x:-16,y:6,z:74}),1)
  for(let i=0;i<100;i++)run.step(dt,{press:new Set(),mag:1,direction:-Math.PI/2},0)
  assert.ok(run.p.x < -12)
})

test('a full run through the streets can clear the square, then retry with district powers',t=>{
  t.mock.method(Math,'random',()=>0)
  const events=[]
  const run=new Run([],name=>events.push(name))
  const p=run.p
  let offers=0
  for(let frame=0;frame<60*115&&run.phase!=='victory'&&run.phase!=='defeat';frame++){
    if(run.phase==='choice'){
      assert.equal(run.streetChoice,offers<2)
      offers++
      run.choose(0)
    }
    const foe=run.nearest()
    const {x,z}=foe || seal
    const d=Math.hypot(p.x-x,p.z-z)
    const press=new Set()
    if(run.counter)press.add('interact')
    if(foe&&d<6&&run.charge>=100)press.add('burst')
    if(run.pulses.some(o=>Math.abs(o.r-Math.hypot(p.x-o.x,p.z-o.z))<4)&&!p.airborne)press.add('jump')
    if(run.live.some(e=>e.mode==='windup'&&e.progress>.9&&Math.hypot(p.x-e.tx,p.z-e.tz)<e.rad+.35)&&!p.dashCd)
      press.add('dash')
    if(foe&&p.mp>=run.cost&&!p.attack&&!p.cast&&!p.castCd)press.add('cast')
    run.step(dt,{mag:foe?Number(d>1.8):Number(!run.inStreet),direction:Math.atan2(p.x-x,p.z-z),hold:!!foe&&d<5.5,press},0)
  }
  assert.equal(run.phase,'victory')
  assert.equal(run.cleared.size,patrols.length)
  assert.equal(run.kills,20)
  assert.equal(run.gifts.size,4)
  assert.equal(offers,4)
  assert.equal(events.filter(e=>e==='equip').length,1)
  assert.equal(events.filter(e=>e==='patrol').length,3)
  const retry=new Run()
  retry.restoreSquare(run.squareSave)
  assert.equal(retry.p.blade,'ember')
  assert.equal(retry.cleared.size,3)
  assert.equal(retry.gifts.size,2)
  assert.equal(retry.p.max,run.squareSave.max)
  assert.equal(retry.kills,8)
})

test('the blades change MP, finisher strength and attack timing',()=>{
  const simulate=(id,finisher)=>{
    const run=new Run([],undefined,{x:0,y:0,z:13})
    run.unlock(id)
    run.spawn('imp',0,11)
    const foe=run.live[0]
    foe.mode='idle';foe.progress=1
    run.p.mp=0
    if(finisher){run.p.cutWindow=.1;run.p.lastCut=3}
    for(let i=0;i<14;i++)run.fight(dt,{press:new Set(),hold:true,mag:0},0)
    return {mp:run.p.mp,damage:foe.max-foe.hp,t:run.p.progress}
  }
  const [normal,sun,moon]=blades.map(b=>simulate(b.id,true))
  assert.equal(normal.mp,6)
  assert.equal(sun.damage-normal.damage,30)
  assert.ok(moon.t>normal.t)
})

test('the rooftop cache summons aerial sentries, then grants one upgrade',()=>{
  const run=new Run([],undefined,{...cache})
  for(let i=0;i<600&&run.phase!=='choice';i++){
    run.step(dt,{press:new Set(),mag:0,direction:0,hold:i>0},0)
    if(i===1){
      assert.equal(run.p.blade,'veil')
      assert.equal(run.live.length,2)
      assert.ok(run.live.every(e=>e.y===cache.y))
    }
    assert.equal(run.p.y,cache.y)
  }
  assert.ok(run.streetChoice)
  run.choose(0)
  assert.equal(run.gifts.size,1)
  assert.equal(run.phase,'explore')
  drive(run,-9,45)
  assert.equal(run.live.length,0)
})

test('Twin Comet repeats the hit, Soul Bloom heals and Skybound allows a third jump',()=>{
  const run=new Run([],undefined,{x:0,y:0,z:13})
  run.gifts=new Set(['echo','harvest','wings'])
  run.p.hp=50
  run.spawn('imp',0,10)
  const foe=run.live[0]
  foe.mode='idle';foe.progress=1
  run.meteor(foe)
  assert.equal(foe.hp,32)
  for(let i=0;i<32;i++)run.fight(dt,{mag:0,press:new Set()},0)
  assert.equal(foe.hp,10)
  run.damage(foe,12,1)
  assert.equal(run.p.hp,62)
  for(let i=0;i<36;i++)run.fight(dt,{mag:0,press:new Set(i%10===0?['jump']:[])},0)
  assert.equal(run.p.jumps,3)
})
