import * as T from 'three'

const {sin,cos,PI,hypot,max,min}=Math
const trails=[null,[17,1],[19,-1],[21,1],[15,1],[28,-1]]
export function shortcut(id,courts){
  const [height,s]=trails[id]
  const end=courts[2],station=courts[1]
  const start={x:station.x+Math.sign(end.x-station.x)*12,y:station.y,z:station.z-12}
  const dx=end.x-start.x,dz=end.z-start.z,len=hypot(dx,dz)
  const right={x:-dz/len,z:dx/len}
  function point(t,lane=0){
    const curve=sin(t*PI)
    // Swing out from the incline to expose the drop and the next landing.
    const lateral=lane+s*curve*17
    return {x:start.x+dx*t+right.x*lateral,z:start.z+dz*t+right.z*lateral,
      y:start.y+(end.y-start.y)*t+height*4*t*(1-t)}
  }
  const rings=[0,-2.8,2.8,0].map((lane,i)=>{
    const t=.23+i*.18
    return {...point(t,s*lane),t,lane:s*lane}
  })
  return {start,end,point,rings,clearance:Array.from({length:37},(_,i)=>point(i/36)),
    seconds:max(4.2,len/25),heading:Math.atan2(-dx,-dz)}
}
export function ready(run){
  const {start,end}=run.map.rail
  return run.cleared.has(1)&&!run.cleared.has(end.index)&&!run.encounter&&
    hypot(run.p.x-start.x,run.p.z-start.z)<2.5
}
export function launch(run){
  run.ride={t:0,lane:0,next:0,points:0}
  run.p.airborne=true
  run.p.dodge=run.p.attack=run.p.cast=run.p.vx=run.p.vz=0
  run.lock=null
  run.emit('launch',run.map.rail)
}
export function glide(run,dt,input,yaw){
  const {p,ride:r,map:{rail}}=run
  r.t=min(1,r.t+dt/rail.seconds)
  const sideways=sin(yaw-input.direction)*input.mag
  r.lane=max(-4,min(4,r.lane+sideways*dt*9))
  const q=rail.point(r.t,r.lane*min(1,(1-r.t)*6))
  const ahead=rail.point(r.t+.02,r.lane*min(1,(1-r.t)*6))
  p.vy=(q.y-p.y)/dt
  p.yaw=Math.atan2(q.x-ahead.x,q.z-ahead.z)
  Object.assign(p,q)
  const ring=rail.rings[r.next]
  if(ring&&r.t>=ring.t){
    r.next++
    if(Math.abs(r.lane-ring.lane)<1.86){
      r.points++
      run.charge=min(100,run.charge+15)
      p.hp=min(p.max,p.hp+8)
      run.emit('resonance',ring)
    }
  }
  if(r.t>=1){
    run.ride=null
    run.backTo(rail.end)
    run.emit('touchdown',r.points)
  }
}

// An optional express route through the skyline. Leave the regular bridge
// open, even when the route has been unlocked.
export function makeRail(root,map){
  const {rail}=map,group=new T.Group()
  root.add(group)
  const color=new T.Color(0x61ffdc)
  const light=new T.MeshBasicMaterial({color:color.clone().multiplyScalar(2),side:T.DoubleSide})
  const glint=new T.MeshBasicMaterial({color:0xffe6a3,side:T.DoubleSide})
  const line=new T.MeshBasicMaterial({color,transparent:true,opacity:.58,depthWrite:false,blending:T.AdditiveBlending})
  const vec=o=>new T.Vector3(o.x,o.y,o.z)
  function add(g,m,p){
    const mesh=new T.Mesh(g,m)
    group.add(mesh)
    mesh.position.copy(p)
    return mesh
  }
  const pad=vec(rail.start)
  pad.y+=.07
  for(const radius of [1.32,2.03,2.22])add(new T.RingGeometry(radius-.09,radius,48),radius===2.03?glint:light,pad).rotation.x=-PI/2
  for(const lane of [-1,0,1]){
    const path=new T.CatmullRomCurve3(rail.clearance.slice(0,-2).map((_,i)=>vec(rail.point(i/36,lane*.43))))
    add(new T.TubeGeometry(path,45,lane?.028:.081,5),lane?light:line,pad.clone().set(0,.1,0))
  }
  const arrows=[]
  for(let i=0;i<3;i++){
    const mesh=add(new T.ConeGeometry(.56,.51,4,1,true),i===1?glint:light,pad)
    mesh.scale.z=.53
    mesh.rotation.y=rail.heading
    arrows.push(mesh)
  }
  const halos=rail.rings.map(r=>{
    const mesh=add(new T.TorusGeometry(1.86,.084,6,40),glint,vec(r))
    const next=vec(rail.point(r.t+.01,r.lane))
    mesh.lookAt(next)
    mesh.position.y+=1
    return mesh
  })
  const dots=new T.InstancedMesh(new T.OctahedronGeometry(.12),light,72)
  dots.frustumCulled=false;group.add(dots)
  const m=new T.Matrix4()
  return run=>{
    group.visible=!run.encounter&&run.cleared.has(1)&&!run.cleared.has(rail.end.index)
    if(!group.visible)return
    for(let i=0;i<72;i++){
      const t=(i/72+run.time*.125)%.94
      const q=rail.point(t,sin(i*12+run.time)*.84)
      dots.setMatrixAt(i,m.makeTranslation(q.x,q.y+.27+.42*cos(i*12),q.z))
    }
    dots.instanceMatrix.needsUpdate=true
    arrows.forEach((a,i)=>{a.position.y=pad.y+.6+i*.6+.22*sin(4*run.time)})
    halos.forEach((h,i)=>h.visible=i>=(run.ride?.next||0))
  }
}
