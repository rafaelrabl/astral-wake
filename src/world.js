import * as T from 'three'
import {assetUrl} from './assets.js'
import {pavement} from './rain.js'
import { cache, districtShards, streetFloor } from './district.js'
import { emitSprite } from './fx.js'

export const shards = [[8.8,-12],[-16.75,-6.1],[-10.9,14.7],[-32,-1],[32,1],...districtShards]
export const seal = { x: 0, z: -5 }
const pi = Math.PI
const tau = pi*2
const stones = [-1,1].flatMap(s => [[24*s,0,1.8,.55],[28*s,-.6*s,1.55,1.15],[32*s,s,2.25,1.8]])
export function ground(x,z) {
  if (x*x+z*z <= 21*21) return 0
  for (const [px,pz,r,h] of stones) if ((x-px)**2+(z-pz)**2 <= (r+.17)**2) return h
  return streetFloor(x,z)
}
export function approachAngle(a,b,f) {
  return a + Math.atan2(Math.sin(b-a),Math.cos(b-a))*Math.min(1,f)
}

function createSky(scene, maps) {
  const mesh = new T.Mesh(new T.SphereGeometry(160,48,32), new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{ front:{value:maps.nocturne}, rear:{value:maps.storm}, time:{value:0} },
    vertexShader:`
    varying vec3 dir;
    void main() {
      dir=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`
    uniform sampler2D front, rear;
    uniform float time;
    varying vec3 dir;
    void main(){
      vec3 v=normalize(dir);
      float a=atan(v.x,-v.z);
      float r=abs(a);
      float lat=asin(v.y);
      // The walls of the sky wrap around the camera. Join the two banks of clouds at eye level.
      float p=1.0-abs(1.0-r/.84);
      float q=1.0-abs(1.0-(3.141593-r)/1.25);
      float y=lat/.525+.42;
      vec3 f=texture2D(front,vec2(.5+sign(a)*p*.5,y)).rgb;
      vec3 b=texture2D(rear,vec2(.5-sign(a)*q*.5,lat/.84+.5)).rgb;
      vec3 rgb=mix(f,b,smoothstep(1.04,1.68,r));
      rgb=mix(rgb,vec3(.003,.006,.014),smoothstep(.964,1.012,y));
      rgb=mix(rgb,vec3(.008,.015,.028),1.-smoothstep(-.05,.17,y));
      rgb=mix(rgb,vec3(.012,.017,.041),smoothstep(.35,1.05,-lat));
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`
  }))
  mesh.renderOrder=-99
  scene.add(mesh)
  return mesh
}

function makeGround(scene,map) {
  const update=pavement(scene,map)
  const slab = new T.MeshStandardMaterial({color:0x222836,flatShading:true})
  const gold = new T.MeshStandardMaterial({color:0x64788b})
  const light= new T.MeshBasicMaterial({color:0x61fcff})
  const stone=map.clone();stone.repeat.set(.5,.5)
  const tile=new T.MeshPhongMaterial({map:stone,color:0x64778d})
  const islands=new T.Group()
  scene.add(islands)
  for (const [x,z,r,h] of [[0,0,21,0],...stones]){
    const parent=r===21?scene:islands
    const n=r===21?160:12
    function add(rt,rb,height,offset,material) {
      const o=new T.Mesh(new T.CylinderGeometry(rt,rb,height,n),material)
      o.position.set(x,h-offset-height/2,z)
      o.receiveShadow=true
      parent.add(o)
    }
    add(r,r*.975,.21,n===12?0:.012,tile)
    add(r*.985,r*.955,.07,.2,gold)
    add(r*.955,r*.88,.26,.27,slab)
    add(r*.87,r*.84,.055,.53,light)
    add(r*.86,r*.04,r*.99,.585,slab)
    if(n===12){
      const o=new T.Mesh(new T.RingGeometry(r*.78,r*.805,12),light)
      o.rotation.x=-pi/2;o.position.set(x,h+.013,z);parent.add(o)
    }
  }
  return (time,inverted)=>{
    islands.visible=!inverted
    update(time,inverted)
  }
}

function makeSeal(scene) {
  const root=new T.Group()
  root.position.set(seal.x,2.04,seal.z)
  root.scale.set(.55,.78,.62)
  scene.add(root)
  const metal=new T.MeshPhongMaterial({color:0x8e94bf,emissive:0x1a1f2c,specular:0xfffdb5,shininess:12})
  const gleam=new T.MeshBasicMaterial({color:0xb6fcff})
  const ice=new T.MeshBasicMaterial({color:0x8cffff})
  const gate=new T.Mesh(new T.CircleGeometry(1.75,96),new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{time:{value:0}},
    vertexShader:`varying vec2 p;
    void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time;
    varying vec2 p;
    void main(){
      float r=length(p);
      float a=atan(p.y,p.x);
      float twist=sin(a*3.+r*13.-time*1.8+1.6*sin(a*5.+r*4.-time));
      float streak=.5+.5*cos(r*43.+a*2.-time*3.+twist*2.);
      float intensity=clamp(r+.085*twist+.045*streak,0.,1.);
      vec3 col=mix(vec3(.001,.002,.006),vec3(.062,.014,.17),pow(intensity,1.6));
      col+=vec3(.12,.079,.55)*pow(intensity,5.);
      col+=vec3(.32,.68,1.)*pow(r,12.);
      float strands=sin(a*15.+twist*5.+r*37.-time*2.)*cos(a*9.-time*3.+r*23.);
      col+=vec3(.37,.2,.9)*smoothstep(.72,1.,strands)*smoothstep(.24,.91,r);
      gl_FragColor=vec4(col,.85+.15*r);
      #include <colorspace_fragment>
    }`
  }))
  root.add(gate)
  const halo=new T.Group(), star=new T.Group()
  root.add(halo,star)
  function torus(parent,r,t,material){
    parent.add(new T.Mesh(new T.TorusGeometry(r,t,6,96),material))
  }
  torus(root,1.79,.069,metal);torus(root,1.87,.014,gleam)
  torus(root,1.71,.022,ice);torus(halo,2.01,.013,metal)
  torus(star,.52,.012,gleam);torus(star,.59,.008,gleam)
  const gem=new T.OctahedronGeometry()
  for(let i=0;i<32;i++) {
    const a=tau*i/32, p=new T.Mesh(gem,i%4===0?gleam:metal)
    p.rotation.z=-a
    p.position.set(Math.sin(a)*1.99,Math.cos(a)*1.99,0)
    p.scale.set(.075,i%4===0?.37:.12,.065);halo.add(p)
  }
  for(let i=0;i<8;i++){
    const a=tau*i/8, p=new T.Mesh(gem,i%2===0?gleam:ice)
    p.rotation.z=-a
    p.position.set(Math.sin(a)*.4,Math.cos(a)*.4,.05)
    p.scale.set(i%2===0?.116:.045,i%2===0?.64:.29,.08)
    star.add(p)
  }
  const sparks=new Float32Array(98*3)
  const geometry=new T.BufferGeometry()
  const sparkPos=new T.BufferAttribute(sparks,3)
  geometry.setAttribute('position',sparkPos)
  const motes=new T.Points(geometry,new T.PointsMaterial({size:.055,color:0xb8a5ff,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
  motes.frustumCulled=false;root.add(motes)
  const flare=emitSprite(star,0x32d4fa,2,.75)
  const veil=emitSprite(root,0x3336bd,7,.38)
  star.position.z=.12
  const light=new T.PointLight(0x628aff,36,9)
  root.add(light)
  return (time,active,camera)=>{
    root.visible=active
    if(!active)return
    root.rotation.y=Math.atan2(camera.position.x-root.position.x,camera.position.z-root.position.z)
    gate.material.uniforms.time.value=time
    for(let i=0;i<98;i++){
      const a=i*24.8+time*.73
      const u=(i*.123+time*.51)%1
      const r=1.94+(1-u)*(.49+.43*Math.sin(a*7))
      sparkPos.setXYZ(i,Math.sin(a)*r,Math.cos(a)*r,.45*Math.sin(i+time*2))
    }
    sparkPos.needsUpdate=true
    halo.rotation.z=time*.16
    star.rotation.z=-time*.27
    flare.material.opacity=.65+.26*Math.cos(time*3)
    veil.material.opacity=.34+.12*Math.sin(time*2)
    root.position.y=1.68+.072*Math.sin(time*2)
  }
}

function makeShard(scene,[x,z],i) {
  const root=new T.Group()
  root.position.set(x,ground(x,z)+1.35,z);scene.add(root)
  const core=new T.Mesh(new T.OctahedronGeometry(),new T.MeshPhongMaterial({color:0x5cffff,emissive:0x0080bb,flatShading:true,specular:0xffffff}))
  core.scale.set(.29,.64,.29)
  root.add(core)
  const frame=new T.Mesh(new T.TorusGeometry(.52,.018,6,4),new T.MeshBasicMaterial({color:0xffdf8e}))
  frame.scale.y=1.52
  root.add(frame)
  const glow=emitSprite(root,0x2fdcff,2.7,.8)
  if(z<20)root.add(new T.PointLight(0x23dbff,3.2,3.4))
  const baseY=root.position.y
  return (time,taken)=>{
    root.visible=!taken
    if(taken)return
    root.position.y=baseY+.14*Math.sin(time*2+i)
    core.rotation.y=time*2
    frame.rotation.y=time*1.1+i
    glow.material.opacity=.68+.16*Math.sin(time*3)
  }
}

function makeCache(scene){
  // The violet astrolabe marks the last jump of the west roof route.
  const root=new T.Group(),dial=new T.Group()
  root.position.set(cache.x,cache.y+.06,cache.z)
  scene.add(root);root.add(dial)
  const moon=new T.MeshBasicMaterial({color:0xffe6ae,side:T.DoubleSide})
  const lilac=new T.MeshBasicMaterial({color:0xc2a1ff,side:T.DoubleSide})
  const stone=new T.MeshPhongMaterial({color:0x301f48,specular:0x948ccb})
  const hoop=(r,w,m)=>new T.Mesh(new T.TorusGeometry(r,w,5,48),m)
  const plinth=new T.Mesh(new T.CylinderGeometry(.96,1.22,.23,8),stone)
  root.add(plinth)
  for(const [r,m] of [[1.14,lilac],[.89,moon],[.57,lilac]]){
    const circle=hoop(r,.026,m)
    circle.rotation.x=-pi/2;circle.position.y=.13;root.add(circle)
  }
  const cage=hoop(.85,.024,moon)
  dial.add(cage,hoop(.79,.018,lilac))
  const star=new T.Mesh(new T.OctahedronGeometry(.44),lilac)
  star.scale.set(.55,1.48,.55);dial.add(star)
  for(let i=0;i<8;i++){
    const a=pi*i/4,mark=new T.Mesh(star.geometry,i%2?lilac:moon)
    mark.position.set(Math.sin(a)*.85,Math.cos(a)*.85,0)
    mark.rotation.z=-a;mark.scale.set(.14,i%2?.24:.58,.14);dial.add(mark)
  }
  const glow=emitSprite(dial,0xa03bff,7,1)
  const beam=new T.Mesh(new T.CylinderGeometry(.036,.29,10,12),new T.MeshBasicMaterial({
    color:0xad78ff,transparent:true,opacity:.32,blending:T.AdditiveBlending,depthWrite:false
  }))
  beam.position.y=5;root.add(beam)
  return (t,taken)=>{
    root.visible=!taken
    dial.position.y=1.6+.1*Math.sin(t*2)
    dial.rotation.y=.6*Math.sin(t)
    cage.rotation.x=t;star.rotation.y=t*1.6
    glow.material.opacity=.95+.26*Math.sin(3*t)
  }
}

export async function makeWorld(scene){
  const loader=new T.TextureLoader()
  const maps={}
  await Promise.all(['nocturne','storm','onyx'].map(async name=>{
    const t=await loader.loadAsync(assetUrl('art/'+name+'.webp'))
    t.colorSpace=T.SRGBColorSpace;maps[name]=t
  }))
  scene.fog=new T.FogExp2(0x273651,.0165)
  scene.add(new T.HemisphereLight(0xc0d7ff,0x8183ae,.9))
  const sun=new T.DirectionalLight(0xdee5ff,1.25)
  sun.position.set(-11,20,6);sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-22,right:22,bottom:-22,top:22,near:.1,far:65})
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;sun.shadow.radius=2
  scene.add(sun)
  const rim=new T.DirectionalLight(0x79d4ff,2.35)
  rim.position.set(1,4,-10);scene.add(rim)
  const sky=createSky(scene,maps)
  const town=new T.Group()
  scene.add(town)
  const rain=makeGround(town,maps.onyx)
  const updateSeal=makeSeal(town)
  const crystals=shards.map((p,i)=>makeShard(town,p,i))
  const prize=makeCache(town)
  return Object.assign((time,camera,phase,taken,inverted,cacheOpen,realm)=>{
    sky.position.copy(camera.position)
    town.visible=!realm
    if(realm)return
    prize(time,inverted||cacheOpen)
    rain(time,inverted)
    updateSeal(time,phase==='explore',camera)
    crystals.forEach((f,i)=>f(time,inverted||taken.has(i)))
  },{onyx:maps.onyx,fog:scene.fog})
}
