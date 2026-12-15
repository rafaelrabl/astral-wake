import * as T from 'three'

const V=T.Vector3, additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
let soft, spark
function texture(star=false){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const p=c.getContext('2d')
  const g=p.createRadialGradient(64,64,0,64,64,64)
  for(const [k,v] of [[0,1],[.08,.88],[.22,.47],[.46,.17],[.8,.025],[1,0]])g.addColorStop(k,'rgba(255,255,255,'+v+')')
  p.fillStyle=g;p.fillRect(0,0,128,128)
  if(star) {
    p.translate(64,64)
    p.fillStyle='white'
    p.beginPath()
    for(let i=0;i<8;i++){
      const r=i%2?7:i%4?39:60
      p.lineTo(r*Math.sin(Math.PI*i/4),r*Math.cos(Math.PI*i/4))
    }
    p.fill()
  }
  return new T.CanvasTexture(c)
}
export function softTexture(){ return soft??=texture() }
export function emitSprite(parent,color,size,opacity) {
  const o=new T.Sprite(new T.SpriteMaterial({...additive,map:softTexture(),color,opacity,fog:false}))
  o.scale.setScalar(size)
  parent.add(o)
  return o
}
export function shadow(parent,r) {
  const s=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:softTexture(),color:0x0b0623,opacity:.94
  }))
  s.renderOrder=-2;s.scale.set(r*3.6,r*2.7,1);s.rotation.x=-Math.PI/2
  parent.add(s)
  return s
}

const ringGeo=new T.RingGeometry(.93,1,80)
const planeGeo=new T.CircleGeometry(1,72)
export function telegraph(scene) {
  const root=new T.Group()
  function disc(geo,opacity) {
    const m=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,opacity,depthWrite:false,color:0xff2860}))
    m.rotation.x=-Math.PI/2
    root.add(m);return m
  }
  disc(planeGeo,.18)
  disc(ringGeo,.7)
  const inner=disc(ringGeo,.94)
  inner.material.color.setHex(0xffbb82)
  root.visible=false;scene.add(root)
  return {root,update(x,y,z,r,t){
    root.visible=t>0
    if(!root.visible)return
    root.position.set(x,y+.04,z)
    root.scale.setScalar(r);inner.scale.setScalar(t)
  }}
}

// A continuous world-space ribbon following the actual edge of the animated weapon.
function swordRibbon(scene,hero){
  const n=18, geo=new T.BufferGeometry()
  const colors=[],index=[]
  for(let i=0;i<n;i++){
    const a=1-i/(n-1)
    colors.push(.22*a,.22*a,.22*a,1.06*a,1.06*a,1.06*a,1.9*a,1.9*a,1.9*a)
    if(i)for(let k=i*3;k<i*3+2;k++)index.push(k-3,k-2,k,k,k-2,k+1)
  }
  const pos=new T.BufferAttribute(new Float32Array(n*9),3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos);geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(index)
  const trail=new T.Mesh(geo,new T.MeshBasicMaterial({...additive,vertexColors:true,side:T.DoubleSide}))
  trail.frustumCulled=false;trail.renderOrder=5;scene.add(trail)
  const points=[], a=new V(), b=new V()
  let prev=-1
  return (time,active,finisher,id)=>{
    if(time<prev)points.length=0
    if(time===prev)return
    prev=time
    if(active) {
      hero.tip.getWorldPosition(b);hero.base.getWorldPosition(a)
      points.unshift({t:time,tip:b.clone().lerp(a,-.08),base:a.clone().lerp(b,.13)})
    }
    while(points.length && (points.length>n || time-points.at(-1).t>.15))points.pop()
    trail.visible=points.length>=2
    if(!trail.visible)return
    for(let i=0;i<points.length;i++){
      const {tip,base,t}=points[i]
      const age=Math.min(1,(time-t)/.15)
      a.lerpVectors(base,tip,age*.88)
      b.lerpVectors(a,tip,.89)
      pos.setXYZ(3*i,a.x,a.y,a.z)
      pos.setXYZ(3*i+1,b.x,b.y,b.z)
      pos.setXYZ(3*i+2,tip.x,tip.y,tip.z)
    }
    geo.setDrawRange(0,(points.length-1)*12);pos.needsUpdate=true
    trail.material.opacity=.8*(1-(time-points[0].t)/.15)
    trail.material.color.setHex(id==='ember'?(finisher?0xffdf83:0xff7922):id==='veil'?(finisher?0xffa4fb:0xab78ff):finisher?0xffdf95:0x68efff)
  }
}

export function createFx(scene,hero){
  const blade=swordRibbon(scene,hero)
  spark??=texture(true)
  const parts=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({...additive,map:spark,fog:false}),1000)
  parts.frustumCulled=false;parts.renderOrder=6;scene.add(parts)
  const temp=new T.Object3D(), tint=new T.Color(),up=new V(0,1,0)
  const particles=[],pulses=[],dust=[]
  const rnd=(a,b)=>a+(b-a)*Math.random()
  const ringMaterial=new T.MeshBasicMaterial({...additive,side:T.DoubleSide})
  function ring(x,y,z,color,r,life=.4,vertical=false) {
    const m=new T.Mesh(ringGeo,ringMaterial.clone())
    m.material.color.setHex(color)
    m.position.set(x,y+.045,z)
    if(!vertical)m.rotation.x=-Math.PI/2
    scene.add(m);pulses.push({m,t:0,life,r})
  }
  function burst(x,y,z,color,n=18,power=5,size=.45,gravity=8) {
    for(let i=0;i<n;i++){
      const v=new V(rnd(-1,1),rnd(-.45,1.35),rnd(-1,1)).multiplyScalar(power*rnd(.2,1.2))
      particles.push({x,y,z,v,color,gravity,life:rnd(.17,.61),age:0,size:rnd(.33,1.6)*size})
    }
  }
  function flash(x,y,z,color,size=2,life=.19){
    particles.push({x,y,z,v:new V(),color,gravity:0,life,age:0,size})
  }
  function beam(x,y,z,color) {
    for(let i=0;i<56;i++){
      flash(x+rnd(-.18,.18),y+i*.34,z+rnd(-.18,.18),i%2?color:0xffffff,rnd(.85,1.8),rnd(.22,.46))
    }
    ring(x,y,z,color,4.75,.48)
    burst(x,y+.6,z,color,62,7,.64,-5)
  }
  for(let i=0;i<95;i++){
    dust.push({x:rnd(-22,22),y:rnd(0,11),z:rnd(-22,22),c:i%3===0?0x85eaff:i%3===1?0xffce68:0x75b4f1,size:rnd(.035,.12)})
  }
  function update(dt,time,cam,state,realm){
    blade(time,state.attack && state.progress>.15 && state.progress<.72,state.attack===4,state.blade)
    for(let i=pulses.length-1;i>=0;i--){
      const p=pulses[i], f=(p.t+=dt)/p.life
      if(f>=1){scene.remove(p.m);p.m.material.dispose();pulses.splice(i,1);continue}
      p.m.scale.setScalar(p.r*(1-(1-f)**2))
      p.m.material.opacity=(1-f)**1.25
    }
    let count=0
    temp.quaternion.copy(cam.quaternion)
    function draw(x,y,z,c,size,intensity){
      if(count>=1000)return
      temp.position.set(x,y,z);temp.scale.setScalar(size);temp.updateMatrix()
      parts.setMatrixAt(count,temp.matrix)
      parts.setColorAt(count++,tint.setHex(c).multiplyScalar(intensity))
    }
    // Keep motes in world space while following the hero up the line.
    // Wrapping off-camera avoids moving every particle with each jump.
    const low=realm?cam.position.y-5:0
    for (let i=0;i<dust.length;i++){
      const d=dust[i],t=time*.56+i
      const height=d.y+time*.21
      draw(d.x+state.x+Math.sin(t),height-11*Math.floor((height-low)/11),d.z+.6*Math.cos(t)+state.z,d.c,d.size,.35+1.9*Math.sin(t*1.76)**6)
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i], a=1-(p.age+=dt)/p.life
      if(a<=0){particles.splice(i,1);continue}
      p.x+=dt*p.v.x;p.z+=dt*p.v.z;p.y+=dt*p.v.y
      p.v.y-=p.gravity*dt
      draw(p.x,p.y,p.z,p.color,Math.sqrt(a)*p.size,2.1*a)
    }
    parts.count=count
    parts.instanceMatrix.needsUpdate=parts.instanceColor.needsUpdate=true
  }
  return {ring,burst,flash,beam,update}
}
