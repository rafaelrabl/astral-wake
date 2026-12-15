import * as T from 'three'
import {emitSprite} from './fx.js'

function objectives(root){
  // The crown faces the camera, with a dark edge so its silhouette
  // remains readable against bright sky and petals on every route.
  const crown=new T.Group()
  const shape=new T.Shape()
  shape.moveTo(-.39,-.27)
  for(const [x,y] of [[-.58,.19],[-.21,-.01],[0,.36],[.21,-.01],[.58,.19],[.39,-.27]])shape.lineTo(x,y)
  shape.closePath()
  const geometry=new T.ShapeGeometry(shape)
  const gold=new T.MeshBasicMaterial({color:0xffbb33})
  gold.color.multiplyScalar(1.42)
  const crest=new T.Mesh(geometry,gold)
  const edge=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x301331}))
  edge.scale.set(1.19,1.3,1)
  edge.position.z=-.03
  const stone=new T.Mesh(new T.OctahedronGeometry(.098),new T.MeshBasicMaterial({color:0x71376d}))
  stone.scale.y=1.36
  stone.position.set(0,-.076,.03)
  crown.add(edge,crest,stone)
  const floor=new T.Mesh(new T.PlaneGeometry(2.4,2.4),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{charge:{value:0},time:{value:0}},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float charge,time;
      void main(){
        float r=length(p);
        float a=atan(p.x,p.y+.00001);
        float tick=step(.88,cos(a*20.));
        float sweep=step(fract(a/6.2831853+1.),charge);
        float edge=1.-smoothstep(.012,.026,abs(r-1.));
        float fill=1.-smoothstep(.032,.045,abs(r-.92));
        float pulse=sin(time*4.)*.5+.5;
        float glow=exp(-abs(r-.98)*14.);
        float ink=max(edge,fill*mix(.19+.55*tick,1.,sweep));
        vec3 col=mix(vec3(.015,.68,.96),vec3(.31,1.,.72),sweep);
        col+=vec3(.84,1.,1.)*(sweep*fill+.24*edge);
        float opacity=ink+(.29+.14*pulse)*glow+.104*step(r,1.);
        gl_FragColor=vec4(col,min(opacity,1.));
        #include <colorspace_fragment>
      }`
  }))
  floor.rotation.x=-Math.PI*.5
  root.add(crown,floor)
  return ({time,marked,beacon},camera)=>{
    crown.visible=!!marked
    if(marked){
      crown.position.set(marked.x,marked.y+marked.tagHeight+.84+.11*Math.sin(time*5),marked.z)
      crown.quaternion.copy(camera.quaternion)
    }
    floor.visible=!!beacon
    if(beacon){
      floor.position.set(beacon.x,beacon.y+.048,beacon.z)
      floor.scale.setScalar(beacon.r)
      floor.material.uniforms.charge.value=beacon.charge
      floor.material.uniforms.time.value=time
    }
  }
}

// Reuse a single group of signals each time the line crosses into a new realm.
export function makeSignals(scene){
  const root=new T.Group()
  scene.add(root)
  const updateObjectives=objectives(root)
  const geometry=new T.TorusGeometry(1,.018,5,72)
  const crystal=new T.OctahedronGeometry()
  const pillar=new T.CylinderGeometry(.026,.22,29,8)
  const metal=new T.MeshBasicMaterial({color:0xffe6a2})
  const base=new T.RingGeometry(18.61,18.79,128)
  const flare=new T.MeshBasicMaterial({color:0xff5d46,transparent:true,opacity:.8,side:T.DoubleSide})
  const arena=new T.Mesh(base,flare)
  const fence=new T.Mesh(new T.CylinderGeometry(18.75,18.75,.26,128,1,true),flare)
  arena.rotation.x=-Math.PI*.5;root.add(arena,fence)
  const punch=new T.BoxGeometry(1.7,.87,.06)
  const signals=Array.from({length:9},(_,i)=>{
    const holder=new T.Group(),charm=new T.Group()
    const mat=new T.MeshBasicMaterial()
    const ring=new T.Mesh(geometry,metal),core=new T.Mesh(i===8?punch:crystal,mat)
    holder.add(charm);root.add(holder)
    const ray=new T.Mesh(pillar,new T.MeshBasicMaterial({transparent:true,opacity:.42,blending:T.AdditiveBlending,depthWrite:false}))
    ray.position.y=14.5;holder.add(ray)
    const bloom=emitSprite(charm,0x63ffe4,5,.65)
    charm.add(ring,core)
    if(i===8){
      const engrave=new T.MeshBasicMaterial({color:0x83311a})
      for(const z of [-.04,.04]){
        const stripe=new T.Mesh(punch,engrave)
        stripe.position.set(-.56,0,z);stripe.scale.set(.026,1,.1);core.add(stripe)
        for(let j=0;j<7;j++){
          const line=new T.Mesh(punch,engrave)
          line.position.set(.35+j*.055,0,z)
          line.scale.set(.013,.6,.1);core.add(line)
        }
        const stamp=new T.Mesh(crystal,engrave)
        stamp.scale.set(.25,.34,.02);stamp.position.set(-.11,0,z);core.add(stamp)
      }
    }else core.scale.set(.43,.88,.43)
    const orbit=new T.Mesh(geometry,mat)
    orbit.scale.setScalar(1.19);charm.add(orbit)
    const seal=new T.Mesh(geometry,mat)
    seal.rotation.x=-Math.PI*.5;seal.position.y=.12;seal.scale.setScalar(i<6?3.5:1.55)
    holder.add(seal)
    return {holder,ray,core,charm,bloom,orbit,mat}
  })
  const bellMetal=new T.MeshBasicMaterial({color:0xb5fff7})
  const halos=new T.InstancedMesh(new T.TorusGeometry(1.24,.045,5,44),bellMetal,48)
  const notes=new T.InstancedMesh(crystal,new T.MeshBasicMaterial({color:0xffe491}),48)
  const temp=new T.Object3D()
  halos.frustumCulled=notes.frustumCulled=false
  root.add(halos,notes)
  return (run,camera)=>{
    root.visible=!!run.realm
    if(!root.visible)return
    updateObjectives(run,camera)
    const {map,time,encounter}=run
    let count=0
    if(!encounter)map.bells.forEach((b,i)=>{
      if(run.chimes.has(i)||Math.hypot(b.x-camera.position.x,b.z-camera.position.z)>68)return
      temp.position.set(b.x,b.y,b.z)
      temp.scale.setScalar(1)
      temp.rotation.set(0,b.lateral?Math.PI*.5:0,0)
      temp.updateMatrix();halos.setMatrixAt(count,temp.matrix)
      temp.scale.set(.36,.67,.36)
      temp.position.y+=.13*Math.sin(time*4+i)
      temp.rotation.y=time*2
      temp.updateMatrix();notes.setMatrixAt(count++,temp.matrix)
    })
    halos.count=notes.count=count
    halos.instanceMatrix.needsUpdate=notes.instanceMatrix.needsUpdate=true
    arena.visible=fence.visible=!!encounter
    if(encounter){
      arena.position.set(encounter.x,encounter.y+.075,encounter.z)
      fence.position.set(encounter.x,encounter.y+.13,encounter.z)
      flare.opacity=.54+.22*Math.sin(time*4)
    }
    signals.forEach(({holder,ray,core,charm,bloom,orbit,mat},i)=>{
      const pt=i<6?map.courts[i+1]:map.items[i-6]
      holder.visible=!encounter&&(i<6?!run.cleared.has(i+1):!run.taken.has(i-6))&&Math.hypot(pt.x-camera.position.x,pt.z-camera.position.z)<148
      if(!holder.visible)return
      const color=i===8?0xffbe44:i>=6?0x52ffe6:i===5?run.cleared.size<5?0xc64e65:0xde87ff:0xffc267
      holder.position.set(pt.x,pt.y,pt.z)
      charm.position.y=2+Math.sin(time*2.7)*.15
      charm.rotation.y=Math.atan2(camera.position.x-pt.x,camera.position.z-pt.z)
      mat.color.setHex(color)
      bloom.material.color.setHex(color)
      ray.material.color.setHex(color)
      orbit.rotation.set(.6,time*1.5,0)
      charm.scale.setScalar(i===5?1.65:1)
      core.rotation.y=time*1.6
      ray.visible=i<6
    })
  }
}
