import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/run.js'
import { seal, shards } from '../src/world.js'

const dt = 1 / 60
const idle = { press: new Set(), direction: 0, mag: 0, hold: false }
const key = action => ({ ...idle, press: new Set([action]) })
function walkTo(p, target) {
  return { ...idle, mag: 1, direction: Math.atan2(p.x - target.x, p.z - target.z) }
}
function advance(run, frames, input = idle) {
  for (let i = 0; i < frames; i++) run.step(dt, input, input.direction)
}
function simulation() {
  const events = []
  const run = new Run([], (name, value) => events.push({ name, value }), {x:0,y:0,z:13})
  return { run, records: name => events.filter(e => e.name === name).map(e => e.value) }
}

test('a ground jump and one aerial jump are allowed before landing resets the count', () => {
  const { run, records } = simulation()
  advance(run, 1, key('jump'))
  advance(run, 20)
  const firstHeight = run.p.y
  assert.ok(firstHeight > 1)
  advance(run, 1, key('jump'))
  advance(run, 9)
  advance(run, 1, key('jump'))
  assert.ok(run.p.y > firstHeight)
  assert.equal(records('jump').length, 2)
  advance(run, 90)
  assert.equal(run.p.y, 0)
  assert.equal(run.p.airborne, false)
  assert.equal(run.p.jumps, 0)
  assert.equal(records('land').length, 1)
})

test('walking through a shard grants health and capacity only once', () => {
  const { run, records } = simulation()
  const [x,z] = shards.find(([x,z]) => x < 0 && z > 10)
  const target = { x, z }
  const original = { x: run.p.x, z: run.p.z }
  for (const point of [target, original, target]) {
    const input = walkTo(run.p, point)
    for (let i = 0; i < 150 && Math.hypot(run.p.x-point.x, run.p.z-point.z) > .5; i++) {
      advance(run, 1, input)
    }
    assert.ok(Math.hypot(run.p.x-point.x, run.p.z-point.z) <= .5)
  }
  assert.equal(records('pickup').length, 1)
  assert.equal(run.taken.size, 1)
  assert.equal(run.p.hp, 105)
  assert.equal(run.p.max, 105)
  assert.equal(run.phase, 'explore')
})

test('dodging avoids damage, restores MP once on a perfect dodge, and respects cooldown', () => {
  const { run, records } = simulation()
  advance(run, 1, key('cast'))
  advance(run, 40)
  const before = run.p.mp
  const origin = run.p.z
  advance(run, 1, key('dash'))
  run.hurt(10, 0)
  run.hurt(10, 0)
  assert.equal(run.p.hp, 100)
  assert.equal(records('perfect').length, 1)
  assert.ok(Math.abs(run.p.mp - before - 15) < .1)
  advance(run, 30)
  assert.ok(run.p.z < origin - 3)
  advance(run, 1, key('dash'))
  assert.equal(records('dodge').length, 1)
  run.hurt(10, 0)
  assert.equal(run.p.hp, 90)
  advance(run, 20)
  advance(run, 1, key('dash'))
  assert.equal(records('dodge').length, 2)
})

// Use the same movement, held attacks and cast presses as a browser player.
// No direct changes to health, position, wave state or enemy behavior.
function play(run, defend=true) {
  const { p } = run
  const enemy = run.nearest()
  const input = walkTo(p, enemy || seal)
  if (enemy) {
    const range = Math.hypot(p.x - enemy.x, p.z - enemy.z)
    input.press = new Set()
    input.mag = range > 1.8 ? 1 : 0
    input.hold = range < 5.5
    if (p.mp >= run.cost && !p.cast && !p.attack && !p.castCd) {
      input.press.add('cast')
    }
    if(defend){
      if(run.counter)input.press.add('interact')
      if(run.pulses.some(o=>Math.abs(o.r-Math.hypot(p.x-o.x,p.z-o.z))<4)&&!p.airborne)input.press.add('jump')
      if(run.live.some(e=>e.mode==='windup'&&e.progress>.9&&Math.hypot(p.x-e.tx,p.z-e.tz)<e.rad+.35)&&!p.dashCd)
        input.press.add('dash')
    }
  }
  return input
}

for (const fps of [30, 60, 120]) {
  test(`three waves, two upgrades and Warden phase change through victory at ${fps} FPS`, t => {
    t.mock.method(Math, 'random', () => 0)
    const { run, records } = simulation()
    for (let i = 0; i < fps * 90 && run.phase !== 'victory' && run.phase !== 'defeat'; i++) {
      if (run.phase === 'choice') {
        const ids = run.options.map(option => option.id)
        assert.equal(new Set(ids).size, 3)
        assert.ok(ids.every(id => !run.gifts.has(id)))
        const time = run.time
        advance(run, 12, key('attack'))
        assert.equal(run.time, time)
        run.choose(-1)
        assert.equal(run.phase, 'choice')
        const id = run.wave === 1 ? 'edge' : 'storm'
        assert.ok(ids.includes(id))
        run.choose(ids.indexOf(id))
        assert.ok(run.gifts.has(id))
        assert.equal(run.p.mp, 60)
        assert.equal(run.phase, 'battle')
      }
      const input = play(run)
      run.step(1 / fps, input, input.direction)
    }
    assert.equal(run.phase, 'victory')
    assert.deepEqual(records('wave'), [1, 2, 3])
    assert.deepEqual(records('gift').map(g => g.id), ['edge', 'storm'])
    assert.equal(records('choice').length, 2)
    assert.equal(records('eclipse').length, 1)
    assert.ok(records('quake').length > 0)
    assert.ok(records('swing').includes(4))
    assert.ok(records('beam').length > 0)
    assert.ok(run.p.hp > 0)
    assert.equal(run.kills, 12)
    assert.equal(run.live.length, 0)
    const end = run.time
    advance(run, 60, key('cast'))
    assert.equal(run.time, end)
    assert.equal(records('victory').length, 1)
  })
}

test('unanswered enemy attacks lead to a single defeat and stop gameplay', () => {
  const { run, records } = simulation()
  for (let i = 0; i < 60 * 90 && run.phase !== 'dying'; i++) {
    advance(run, 1, run.phase === 'explore' ? walkTo(run.p, seal) : idle)
  }
  assert.equal(run.phase, 'dying')
  assert.equal(run.p.dead, true)
  assert.equal(run.p.hp, 0)
  assert.equal(records('defeat').length, 0)
  advance(run, 60)
  assert.equal(run.phase, 'defeat')
  const end = run.time
  advance(run, 60, key('attack'))
  assert.equal(run.time, end)
  assert.equal(records('defeat').length, 1)
  assert.equal(records('swing').length, 0)
})

test('holding attack and casting without defensive inputs is no longer enough to beat the square',t=>{
  t.mock.method(Math,'random',()=>0)
  const {run}=simulation()
  for(let i=0;i<60*90&&!['victory','defeat'].includes(run.phase);i++){
    if(run.phase==='choice')run.choose(0)
    const input=play(run,false)
    run.step(dt,input,input.direction)
  }
  assert.equal(run.phase,'defeat')
})
