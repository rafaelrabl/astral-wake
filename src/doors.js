import {Vector3} from 'three'
import {createPortal} from './portal.js'
import {canTravel,gatesFor,insideGate} from './gates.js'

const {max,min,hypot}=Math
const pos=new Vector3()
export function makeDoors(scene,audio){
  let active=[],close,occupied
  const labels=document.querySelector('#portals')
  function refresh(run,record){
    for(const entry of active)entry.portal.dispose()
    labels.replaceChildren()
    const gates=run.gates=gatesFor(run,record)
    run.exit=run.phase==='free'?gates[0]:null
    active=gates.map(g=>{
      const portal=createPortal(g.hue)
      scene.add(portal.root)
      portal.root.position.set(g.x,g.base,g.z)
      portal.root.rotation.y=g.yaw
      const label=document.createElement('div')
      label.className='destination'
      label.innerHTML='<small>'+g.tag+'</small><b>'+g.title+'</b>'
      label.dataset.to=g.id
      label.style.setProperty('--hue','#'+g.hue.toString(16).padStart(6,'0'))
      labels.append(label)
      return {portal,label,g}
    })
    close=null
    occupied=gates.find(g=>insideGate(run.p,g))
  }
  function update(run,camera){
    const awake=canTravel(run)
    let near
    const placed=[]
    for(const {portal,label,g} of active){
      const d=hypot(g.x-run.p.x,g.base-run.p.y,g.z-run.p.z)
      label.hidden=true
      portal.root.visible=awake&&d<68
      if(!portal.root.visible)continue
      const k=max(0,1-d/6)
      portal.update(run.time,k)
      if(d<3.8)near=g
      // Repeated station exits only need a label on approach. Keep the
      // longer sightline for the main route, including the final ride home.
      if(d>(run.realm&&g.id===0&&g!==run.exit?12:34))continue
      pos.set(g.x,g.base+5.68,g.z).project(camera)
      if(pos.z>1||pos.z<0||Math.abs(pos.x)>1.08||pos.y<-.78)continue
      const w=innerWidth<640?72:102
      const x=max(w,min(innerWidth-w,(pos.x+1)*innerWidth/2))
      const minY=innerWidth<660||innerHeight<480?122:innerWidth<1100?165:188
      const y=max(minY,min(innerHeight*.7,(1-pos.y)*innerHeight/2))
      if(placed.some(p=>Math.abs(p.x-x)<w*1.72&&Math.abs(p.y-y)<50))continue
      placed.push({x,y})
      label.hidden=false
      label.style.left=x+'px'
      label.style.top=y+'px'
    }
    if(near&&near!==close)audio.play('approach')
    close=near
  }
  function entered(run){
    const gate=run.gates.find(g=>insideGate(run.p,g))
    // A gate can materialize under the player when a fight ends.
    // Wait for a deliberate entry so a reward never steals control.
    const entered=gate&&gate!==occupied&&canTravel(run)
    occupied=gate
    if(entered)return gate
  }
  return {refresh,entered,update}
}
