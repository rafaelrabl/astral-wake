import * as T from 'three'
import {softTexture} from './fx.js'

// The comet meets the pavement just as a running player trips the Arcade patrol.
// Evaluate the wake along the flight path so it stays continuous at low FPS.
export function createArrival(scene){
  const {sin,cos,exp,min,PI}=Math
  const impact=.82
  const gold=0xffac37,ice=0x44dfff,white=0xfff0cc
  const additive={transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}
  const lights=new T.InstancedMesh(new T.PlaneGeometry(),
    new T.MeshBasicMaterial({...additive,map:softTexture()}),544)
  lights.frustumCulled=false
  lights.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const ripple=new T.Mesh(new T.RingGeometry(.978,1,80),new T.MeshBasicMaterial({...additive,color:ice}))
  ripple.rotation.x=-PI/2
  ripple.position.set(0,.06,88)
  lights.count=0
  ripple.visible=false
  scene.add(lights,ripple)
  const point=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,0,1),facing=new T.Quaternion()
  let t=0,count
  function glow(x,y,z,tint,power,width,height=width,angle=0){
    if(power<.004)return
    point.position.set(x,y,z)
    point.scale.set(width,height,1)
    point.quaternion.setFromAxisAngle(up,angle).premultiply(facing)
    point.updateMatrix()
    lights.setMatrixAt(count,point.matrix)
    lights.setColorAt(count++,color.setHex(tint).multiplyScalar(power))
  }
  function glint(x,y,z,size,power,tint,angle){
    glow(x,y,z,tint,1.4*power,size*2.7)
    glow(x,y,z,white,3*power,size*.78)
    glow(x,y,z,white,2.4*power,size*3,size*.055,angle)
    glow(x,y,z,tint,2*power,size*1.72,size*.063,angle+PI/2)
  }

  // Keep the head between the facades up to the last few feet of its dive.
  function flight(aspect){
    const remaining=(impact-t)/impact
    const spread=min(1,.26+aspect*.65)
    for(let i=0;i<80;i++){
      const age=i/80,u=remaining+age*.82
      if(u<0||u>1.17)continue
      const x=-u*(5+4*u)*spread,y=.24+u*(10.4-1.6*u),z=88+u*7
      const angle=Math.atan2(3.2*u-10.4,(5+8*u)*spread)
      const energy=(1-age)**2
      const w=.95-.42*age
      glow(x,y,z,ice,.29*energy,w*1.8)
      glow(x,y,z,white,1.18*energy,w*.76,w*.41,angle)
      if(i===0)glint(x,y,z,2.1,1,ice,-.12+t*.3)
      const r=sin(min(1,u*2)*PI*.5)*(.28+age*.86)
      const a=u*11+t*4
      for(const side of [-1,1]){
        const dx=side*r*cos(a)
        const px=x+dx,py=y+dx*.74,pz=z+side*r*sin(a)
        glow(px,py,pz,side===1?gold:ice,1.6*energy,w*.8,w*.3,angle)
        if(i%4===0)glow(px+dx,py+.18*sin(i),pz,gold,2.8*energy,.58,.16,angle)
      }
    }
  }
  const embers=Array.from({length:132},(_,i)=>{
    const a=2.4*i,r=2+Math.random()*6
    return {x:r*cos(a),z:r*sin(a),speed:2+Math.random()*9,
      size:.09+.27*Math.random(),life:.56+Math.random()*1.15,
      color:i%4===0?ice:i%3===0?white:gold}
  })
  function scatter(age){
    const blast=exp(-age*8)
    glint(0,.45,88,3.8,blast,gold,0)
    glow(0,.26,88,ice,blast*2,16,.48)
    ripple.visible=age<.56
    ripple.scale.setScalar(.24+5.8*(1-exp(-age*4)))
    ripple.material.opacity=1.6*exp(-age*5)
    for(const [i,e] of embers.entries()){
      // Finer cinders hang in the rain after the initial ballistic shower.
      const drift=i%3===0
      const life=e.life*(drift?2.6:1)
      if(age>=life)continue
      const d=(1-exp(-age*2.2))*.61
      const y=.18+(drift?e.speed*d*.63+age*.42:age*(e.speed-8*age))
      if(y<0)continue
      const x=e.x*d+(drift?.43*sin(age*2+i)*d:0),z=88+e.z*d
      const size=e.size*(1-age/life)
      const power=drift?1.1+1.6*sin(i+age*7)**4:2.8
      const angle=Math.atan2(e.speed-16*age,e.x*exp(-age*2.2))
      glow(x,y,z,e.color,power,size*(drift?1:1+3.2*exp(-age*4)),size*.67,angle)
      if(drift&&i%4===0)glow(x,y,z,white,power*.85,size*.22,size*2.3)
    }
  }
  return {
    update(dt,camera){
      t+=dt
      count=0
      facing.copy(camera.quaternion)
      if(t<impact+.68)flight(camera.aspect)
      if(t>=impact)scatter(t-impact)
      lights.count=count
      lights.instanceMatrix.needsUpdate=true
      if(count)lights.instanceColor.needsUpdate=true
    },
    dispose(){
      for(const mesh of [lights,ripple]){
        scene.remove(mesh)
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      lights.dispose()
    }
  }
}
