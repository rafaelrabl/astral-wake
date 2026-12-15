import * as T from 'three'

const {sin,cos,hypot,min,max,PI,ceil}=Math
const TAU=2*PI
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const names=['','Light the 3 lanterns','Jump into both roses','Jump as the dial closes','Run out of your echoes','Stay in the moving sun']
const duration=[0,11,10,6,5.4,11]
const radii=[0,1.9,2,3.8,3.15,3]

// Phase two opens with the normal shockwave. Wait until it has swept past
// the hero before introducing a second objective. The guardian stays hittable.
export function startTrial(run){
  const boss=run.live.find(e=>e.boss)
  if(!boss||!run.realm||!run.encounter||run.trial)return
  run.trial={boss,base:run.encounter.y,age:-2.55,step:0,score:0,marks:[],hint:''}
}

function resolve(run,success){
  const {p,trial:{boss}}=run
  run.trial=null
  if(!success){
    // Missing a bonus cannot end a run.
    if(p.hp>1)run.hurt(min(8,p.hp-1),p.yaw)
    run.emit('trial','Eclipse holds · Keep fighting')
    return
  }
  run.charge=100
  p.hp=min(p.max,p.hp+25)
  p.inv=max(p.inv,1.15)
  run.orbs.length=0
  run.pulses.length=0
  Object.assign(boss,{mode:'recover',progress:0,duration:2.2,quake:false})
  // Completing a trial earns the entire stagger, even under a long combo.
  boss.riposteCooldownUntil=run.time+boss.duration
  run.emit('resonance',{x:boss.x,y:boss.y+1.55,z:boss.z})
  run.damage(boss,boss.max*.08,10,true)
  run.emit('trial','Guardian staggered · +25 HP · Burst ready')
}

function begin(run,t){
  const {p,encounter:c,realm:id}=run
  // Build around a point between the hero and the court's center. This keeps
  // even a goal placed beside an edge-bound hero within the walkable circle.
  const length=distance(p,c),r=min(8,length)
  const angle=length>.1?Math.atan2(p.x-c.x,p.z-c.z):p.yaw
  t.x=c.x+r*sin(angle);t.z=c.z+r*cos(angle)
  t.angle=angle
  if(id<=2){
    for(const offset of id===1?[-1.3,1.3,PI]:[-1.72,1.72]){
      const a=angle+offset
      t.marks.push({x:t.x+5.9*sin(a),z:t.z+5.9*cos(a),y:t.base+(id===2?2.54:1.28)})
    }
  }else t.marks.push({x:p.x,z:p.z,y:t.base})
  run.emit('trial',names[id])
}

export function updateTrial(run,dt){
  const {p,realm:id,trial:t}=run
  if(!t||run.paused)return
  if(!t.boss.hp||p.dead||run.phase!=='battle'){run.trial=null;return}
  t.age+=dt
  if(t.age<0)return
  if(!t.marks.length)begin(run,t)
  const remaining=max(0,duration[id]-t.age)
  t.progress=t.age/duration[id]
  let detail=''
  if(id<=2){
    const total=id===1?3:2
    for(const mark of t.marks){
      if(mark.lit||distance(mark,p)>radii[id]||id===2&&p.y-t.base<1.1)continue
      mark.lit=true;t.score++
      run.emit('resonance',mark)
    }
    if(t.score===total)return resolve(run,true)
    const next=t.marks.filter(m=>!m.lit).sort((a,b)=>distance(a,p)-distance(b,p))[0]
    t.goal={x:next.x,y:next.y+1.9,z:next.z}
    detail=t.score+'/'+total+' · '+ceil(remaining)+'s'
  }else if(id===3||id===4){
    const clock=id===3,mark=t.marks[0],period=duration[id]/3
    if(clock){mark.x=p.x;mark.z=p.z}
    // The brass dial follows the hero. An echo marks a fixed position, then
    // strikes there even if the hero has already run away.
    if(t.age+1e-6>=(t.step+1)*period){
      const safe=clock?p.y-t.base>.56:distance(p,mark)>radii[id]
      if(safe){
        t.score++
        run.emit('resonance',{x:mark.x,y:t.base+.24,z:mark.z})
      }else run.emit('slam',{tx:mark.x,y:t.base,tz:mark.z,rad:radii[id]})
      t.step++
      if(t.step===3)return resolve(run,t.score>=2)
      mark.x=p.x;mark.z=p.z
    }
    t.progress=(t.age-t.step*period)/period
    detail=(t.step+1)+'/3 · '+((1-t.progress)*period).toFixed(1)+'s'
  }else{
    const goal=t.marks[0],a=t.angle+t.age*.63
    goal.x=t.x+5.2*sin(a);goal.z=t.z+5.2*cos(a)
    const inside=distance(p,goal)<radii[id]
    if(inside)t.score+=dt
    if(t.score>=2)return resolve(run,true)
    t.goal=inside?null:{x:goal.x,y:t.base+3.75,z:goal.z}
    detail=Math.floor(t.score*50)+'% · '+ceil(remaining)+'s'
  }
  const prompt=id===3&&t.progress>.72?'Jump now':names[id]
  t.hint=prompt+' · '+detail
  if(!remaining)resolve(run,false)
}

// Floor seals share a unit disc. Their radius is the simulation's actual
// reach, independent of the camera and of the chapter's world-space origin.
function makeSeal(root){
  const mesh=(parent,geometry,color,alpha=1)=>{
    const material=new T.MeshBasicMaterial({color,opacity:alpha,transparent:true,side:T.DoubleSide,depthWrite:false,fog:false})
    const m=new T.Mesh(geometry,material)
    parent.add(m)
    return m
  }
  const glyph=new T.Group()
  root.add(glyph)
  const dial=new T.Group()
  glyph.add(dial)
  const disc=mesh(dial,new T.CircleGeometry(1,72),0xffffff,.19)
  const rim=mesh(dial,new T.RingGeometry(.95,1,72),0xffffff,.91)
  const pulse=mesh(dial,new T.RingGeometry(.93,1,72),0xffffff,.92)
  const etch=new T.Shape()
  etch.moveTo(-.014,.75);etch.lineTo(.014,.75);etch.lineTo(.01,.9);etch.lineTo(-.01,.9)
  const marks=new T.ShapeGeometry(Array.from({length:12},(_,i)=>{
    const a=TAU*i/12
    return new T.Shape(etch.getPoints().map(v=>v.rotateAround(new T.Vector2(),a)))
  }))
  const ticks=mesh(dial,marks,0xfffcdb)
  const hand=mesh(dial,new T.PlaneGeometry(.035,.87).translate(0,.435,0),0xffec94)
  for(const item of [disc,rim,pulse,ticks,hand])item.rotation.x=-PI/2
  // The light fades vertically so even a player looking through a seal can
  // read incoming attacks. A band of moving light describes the safe edge.
  const halo=new T.Mesh(new T.CylinderGeometry(1,1,1,48,1,true),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{tint:{value:new T.Color()},time:{value:0},power:{value:0}},
    vertexShader:`
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      uniform vec3 tint;
      uniform float time,power;
      void main(){
        float u=v.x*6.2831853;
        float ray=pow(max(0.,sin(u*18.+time+sin(7.*u-time))),12.);
        float band=fract(v.y-time*.3);
        float alpha=(.23+ray*.5+.32*exp(-band*45.))*(1.-v.y)*(1.-v.y);
        gl_FragColor=vec4(tint,alpha*power);
        #include <colorspace_fragment>
      }`
  }))
  glyph.add(halo)
  const symbol=new T.Group()
  glyph.add(symbol)
  const gem=mesh(symbol,new T.OctahedronGeometry(.42),0xfffdee)
  const cage=mesh(symbol,new T.OctahedronGeometry(.54),0xffffff)
  cage.material.wireframe=true
  const lantern=mesh(symbol,new T.LatheGeometry([
    [0,-1.04],[.18,-.71],[.61,-.41],[.36,-.46],[.36,.41],[.61,.41],[.13,.77],[0,1.05]
  ].map(([x,y])=>new T.Vector2(x,y)),6),0x6dfeff,.74)
  const petals=[]
  for(let i=0;i<6;i++){
    const a=TAU*i/6
    const petal=mesh(symbol,new T.OctahedronGeometry(.49),0xff99ec,.9)
    petal.position.set(.66*sin(a),.16,.66*cos(a))
    petal.scale.set(.62,.85,1.39)
    petal.rotation.order='YXZ'
    petal.rotation.set(-.35,a,0)
    petals.push(petal)
  }
  return (id,mark,t,time)=>{
    glyph.visible=!!mark&&!mark.lit
    if(!glyph.visible)return
    glyph.position.set(mark.x,.08,mark.z)
    const r=radii[id],clock=id===3,echo=id===4
    const color=[0,0x40f6ff,0xff74cf,0xffb52c,0xff274f,0xffd457][id]
    for(const item of [disc,rim,cage])item.material.color.setHex(color)
    dial.scale.setScalar(r)
    const filling=clock||echo
    const k=filling?1-t.progress:id===5?t.score/2:(time*.72)%1
    pulse.scale.setScalar(max(.01,k))
    pulse.material.opacity=filling?.94:id===5?.77:.79*(1-k)
    disc.material.opacity=.16+(filling?.21*t.progress:.04*sin(time*4))
    hand.visible=clock
    hand.rotation.z=-TAU*t.progress
    halo.scale.set(r,echo?1.65:id===5?6:id===2?3.5:2.24,r)
    halo.position.y=halo.scale.y/2
    halo.material.uniforms.tint.value.setHex(color)
    halo.material.uniforms.time.value=time
    halo.material.uniforms.power.value=id===5?1.22:clock?.23:.87
    symbol.visible=id!==3&&id!==5
    if(!symbol.visible)return
    symbol.position.y=echo?1.25+4*(1-t.progress):mark.y-t.base+.14*sin(time*3.1)
    symbol.rotation.y=time*1.35
    lantern.visible=id===1
    cage.visible=id!==1
    gem.scale.y=echo?2.15:id===1?1.62:1
    gem.material.color.setHex(echo?color:0xffffff)
    cage.scale.y=gem.scale.y
    for(const petal of petals)petal.visible=id===2
  }
}

export function createTrials(scene){
  const root=new T.Group()
  root.name='Eclipse trials'
  root.visible=false
  scene.add(root)
  const seals=Array.from({length:3},()=>makeSeal(root))
  return (run,time)=>{
    const {trial:t,realm}=run
    root.visible=!!t&&t.age>=0&&!!t.boss.hp&&run.phase==='battle'
    if(!root.visible)return
    root.position.y=t.base
    seals.forEach((show,i)=>show(realm,t.marks[i],t,time))
  }
}
