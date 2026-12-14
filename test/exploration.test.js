import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { createCity } from '../src/city.js'
import { Run } from '../src/run.js'

// Build the same street geometry as the browser. The canvas only paints
// window and lamp textures, so it doesn't need a graphics context here.
function createColliders() {
  const ctx = new Proxy({}, { get: () => () => ctx })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  try {
    return createCity(new Group()).colliders
  } finally {
    delete globalThis.document
  }
}

function travel(run, x, z, jump = false) {
  const p = run.p
  for (let frame = 0; frame < 420; frame++) {
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < .1 && !p.airborne && p.y >= 0) return
    const input = {
      mag: Math.min(d * .75, 1),
      direction: Math.atan2(p.x - x, p.z - z),
      press: new Set(jump && !frame ? ['jump'] : []),
    }
    run.step(1 / 60, input, 0)
  }
  assert.fail('Failed to reach ' + [x,z])
}

const square={x:0,y:0,z:13}

test('all five plaza shards are reachable with street collisions active and the rift unopened', () => {
  const run = new Run(createColliders(),undefined,square)
  for(const [x,z] of [[-10.9,14.7],[-10,1],[-16.75,-6.1],[-14,0]]) travel(run,x,z)
  for(const s of [-1,1]) {
    travel(run,20*s,0)
    for(const [x,z] of [[24,0],[28,-.6],[32,1],[28,-.6],[24,0],[20,0]]) travel(run,s*x,s*z,true)
  }
  travel(run,9,0)
  travel(run,8.8,-12)
  assert.equal(run.taken.size,5)
  assert.equal(run.p.hp,125)
  assert.equal(run.phase,'explore')
})

test('missing a platform returns the hero to the plaza', () => {
  let recovered = false
  const run = new Run([], name => { if (name==='return') recovered = true },square)
  travel(run,18,0)
  for(let i=0;i<100&&!recovered;i++) run.step(1/60,{mag:1,direction:-Math.PI/2,press:new Set()},0)
  assert.ok(recovered)
  assert.ok(run.p.x<20 && run.p.y===0)
})
