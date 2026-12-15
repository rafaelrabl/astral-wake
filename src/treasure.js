import * as T from 'three'

const {PI,sin,cos,min,max}=Math
const tau=2*PI, hinge=.765, depth=.55
const gold=0xefaa47, brass=0x9d5425, shine=0xffe6a3, ink=0x100f22, night=0x252746
const tint=(c,p)=>new T.Color(c).multiplyScalar(p)

// The brass fittings follow the same bevels as the lacquered case. Bake the
// warm reflections into the facets so the gold still reads in dark districts.
function casework(hue){
  const pos=[],rgb=[]
  const enamel=tint(hue,.22).lerp(new T.Color(ink),.35)
  const metal=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
  const swatches=new Map()
  function vertex(v,c){
    if(!swatches.has(c))swatches.set(c,new T.Color(c))
    pos.push(...v)
    const {r,g,b}=swatches.get(c)
    rgb.push(r,g,b)
  }
  function face(a,b,c,d,lo,hi=lo){
    vertex(a,lo);vertex(b,lo);vertex(c,hi)
    if(d){vertex(c,hi);vertex(d,hi);vertex(a,lo)}
  }
  function mesh(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    pos.length=rgb.length=0
    return new T.Mesh(geo,metal)
  }
  // Loft an eight-sided rectilinear profile. The last rows turn inward to
  // form the walls of the empty chest, visible when the lid swings open.
  function loft(x,z,rows,bevel=.09){
    let prev
    for(const [y,u,w,c,h=c] of rows){
      const b=min(bevel,u*.8,w*.8)
      const points=[[u-b,w],[u,w-b],[u,b-w],[u-b,-w],[b-u,-w],[-u,b-w],[-u,w-b],[b-u,w]]
      const next=points.map(([a,d])=>[a+x,y,d+z])
      if(prev)for(let i=0;i<8;i++){
        const j=(i+1)%8,k=[1.54,.59,.63,.74,1.3,.52,1.7,1][i]
        face(prev[i],prev[j],next[j],next[i],tint(c,k),tint(h,k))
      }
      prev=next
    }
  }
  // A cut stone in a stepped bezel, also used on the ends of the coffer.
  function seal(x,y,z,r,side=0){
    const at=(a,d,h)=>[x+r*(side?side*h:sin(a)*d),y+r*cos(a)*d,z+r*(side?sin(a)*d:h)]
    const rows=[[1,0,brass],[1,.1,gold],[.91,.16,shine],[.8,.14,brass],[.76,.18,gold],[.74,.19,ink],[0,.19,ink]]
    for(let i=0;i<16;i++){
      const a=i*PI/8,b=a+PI/8
      for(let j=1;j<rows.length;j++){
        const [u,h]=rows[j-1],[v,k,c]=rows[j]
        face(at(a,u,h),at(b,u,h),at(b,v,k),at(a,v,k),tint(c,1+.42*sin(a*3+1)))
      }
    }
    for(let i=0;i<8;i++){
      const a=i*PI/4,b=a+PI/4
      face(at(a,i%2?.34:1.15,.22),at(b,i%2?1.15:.34,.22),at(0,0,.53),null,i%2?gold:shine)
      face(at(a,i%2?.18:.87,.26),at(b,i%2?.87:.18,.26),at(0,0,.64),null,tint(hue,i%2?.7:2),tint(hue,4.2))
    }
  }
  for(const s of [-1,1])for(const f of [-1,1]){
    loft(.76*s,.4*f,[[.012,.115,.115],[.06,.144,.144,brass,shine],[.13,.098,.098,gold,brass]],.035)
  }
  loft(0,0,[
    [.1,.88,.51],[.13,.934,.553,gold,shine],[.2,.934,.553,brass,gold],
    [.22,.909,.532,shine],[.24,.891,.52,ink],[.57,.91,.53,ink,enamel],
    [.64,.932,.541,night],[.655,.95,.56,brass,shine],[.708,.95,.56,brass,gold],
    [.726,.926,.54,shine],[.733,.92,.536,hue],[.75,.92,.536,ink],[.75,.8,.41,gold],
    [.28,.78,.39,night,ink],[.26,0,0,ink]
  ])
  for(const s of [-1,1]){
    for(const x of [.67,.879]){
      const w=x===.67?.067:.033
      loft(s*x,0,[[.18,w,.54],[.226,w+.014,.565,shine,gold],[.32,w,.554,brass,shine],
        [.6,w,.554,brass,gold],[.67,w+.014,.565,shine,gold],[.72,w,.55,brass]],.018)
    }
    // A fluted wing motif runs from the central lock into each strap.
    for(const f of [-1,1])for(let i=0;i<3;i++){
      const h=.595-.11*i,z=f*.542,x=.596-.059*i
      face([s*.14,.38,z],[s*x,h-.041,z],[s*(x+.035),h+.032,z],[s*.14,.418,z],brass,i===1?hue:shine)
    }
    seal(.93*s,.45,0,.207,s)
  }
  // The keyhole stays below the seam so it never clips the lid.
  seal(0,.485,.555,.267)
  const body=mesh()

  // Cylindrical vault and ribs. All coordinates here are relative to the
  // hinge pin, so the lower back edge stays fixed throughout the rotation.
  const bow=(x,a,r)=>[x,.036+sin(a)*r*.83,depth+cos(a)*r]
  function vault(x0,x1,r,c,gilded=false){
    for(let i=0;i<22;i++){
      const a=i*PI/22,b=(i+1)*PI/22
      const k=.48+.53*sin(a)**2+1.23*cos(a*3.1+.44)**14
      face(bow(x0,a,r),bow(x1,a,r),bow(x1,b,r),bow(x0,b,r),tint(c,k))
      for(const x of [x0,x1]){
        const end=gilded?r-.055:0
        face(bow(x,a,end),bow(x,b,end),bow(x,b,r),bow(x,a,r),gilded?brass:night,gilded?shine:enamel)
      }
    }
  }
  vault(-.914,.914,.543,enamel)
  for(const s of [-1,1]){
    for(const x of [.67,.875]){
      const w=x===.67?.076:.042
      vault(s*(x-w),s*(x+w),.575,gold,true)
      vault(s*(x-w*.72),s*(x+w*.72),.58,brass,true)
      vault(s*(x-w*.42),s*(x+w*.42),.59,shine,true)
    }
    vault(s*.45,s*.471,.55,hue,true)
    seal(s*.931,.161,depth,.14,s)
  }
  loft(0,depth,[[-.012,.92,.55],[.008,.946,.56,brass,shine],[.058,.946,.56,gold],[.088,.92,.54,shine,brass]])
  face([-.915,.005,.012],[.915,.005,.012],[.915,.005,1.088],[-.915,.005,1.088],night,ink)
  // A maker's mark on the underside of the lid.
  for(const s of [-1,1]){
    const mark=(x,z)=>[x,-.002,depth+z]
    face(mark(-.81,s*.43),mark(.81,s*.43),mark(.81,s*.417),mark(-.81,s*.417),brass,gold)
    face(mark(s*.81,.43),mark(s*.798,.43),mark(s*.798,-.43),mark(s*.81,-.43),brass,gold)
    for(const f of [-1,1]){
      face(mark(s*.63,0),mark(s*.082,f*.071),mark(0,0),null,brass,shine)
      face(mark(s*.082,f*.071),mark(0,f*.35),mark(0,0),null,gold,brass)
      face(mark(s*.78,f*.389),mark(s*.78,f*.25),mark(s*.575,f*.389),null,brass,gold)
    }
  }
  seal(0,.164,depth+.53,.15)
  const lid=mesh()

  // Eight-cut crystal with a miniature escapement circling its waist.
  for(let i=0;i<8;i++){
    const a=tau*i/8,b=a+PI/4
    const gem=(t,r,h)=>[r*sin(t),h,r*cos(t)]
    const p=gem(a,.225,.046),q=gem(b,.225,.046)
    face(p,q,[0,-.46,0],null,tint(hue,i%2?2.1:.65),tint(hue,.33))
    face(p,q,[0,.46,0],null,tint(hue,i%2?.73:1.54),0xfffaff)
  }
  for(let i=0;i<48;i++){
    const a=tau*i/48,b=tau*(i+1)/48,r=i%4<2?.395:.35
    const orbit=(t,d)=>[sin(t)*d,.17*cos(t),cos(t)*d]
    face(orbit(a,.31),orbit(b,.31),orbit(b,r),orbit(a,r),gold,shine)
  }
  return {body,lid,stone:mesh()}
}

// A single billboard batch per chest for the glints, reflected light and
// sparks. Each particle stays in chest space, with no camera dependency.
function gleams(hue){
  const points=[],uv=[],data=[]
  function sprite(x,y,z,size,kind,phase){
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      points.push(x,y,z);uv.push(u,v);data.push(size,kind,phase)
    }
  }
  sprite(0,.485,.755,.57,0,0)
  sprite(0,.86,0,1.65,1,0)
  sprite(0,.77,0,.83,2,0)
  for(let i=0;i<34;i++){
    const a=i*2.4,r=.43+.55*(i%7)/6
    sprite(r*sin(a),.3+(i%5)*.24,r*.66*cos(a),.055+.065*(i%4)/3,3,i/34)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('style',new T.Float32BufferAttribute(data,3))
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.5,0),3.7)
  const uniforms={t:{value:0},age:{value:-1},lift:{value:0},hue:{value:new T.Color(hue)}}
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 style;
      uniform float t,age,lift;
      varying vec2 corner;
      varying float strength,star;
      void main(){
        corner=uv;
        float s=style.x,kind=style.y,p=style.z;
        vec3 pos=position;
        float burst=clamp((age-.16)*1.5,0.,1.);
        strength=1.;
        star=0.;
        if(kind<.5){
          strength=.52+.18*sin(t*3.);
        }else if(kind<1.5){
          strength=.13+.05*sin(t*2.)+max(0.,1.-abs(age-.37)*3.)*1.76;
        }else if(kind<2.5){
          strength=lift;
          pos.y+=1.55*lift;
        }else{
          star=1.;
          float v=fract(t*.43+p*5.);
          pos.y+=.92*v;
          pos.xz*=.98+.24*cos(t+p*75.);
          strength=sin(v*3.14159)*(.52+.48*sin(t*3.3+p*55.));
          if(age>.16){
            float q=clamp((age-.16)*(.5+p*.41),0.,1.);
            pos.xz*=1.+1.4*burst;
            pos.y=.68+q*(5.2+position.y*4.)-4.*q*q;
            strength=(1.-q)*1.95;
            s*=1.87;
          }
        }
        strength*=1.-smoothstep(1.48,2.1,age);
        vec4 mv=modelViewMatrix*vec4(pos,1.);
        mv.xy+=s*uv;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform vec3 hue;
      varying vec2 corner;
      varying float strength,star;
      void main(){
        vec2 p=abs(corner);
        float f=max(0.,1.-length(p));
        float rays=exp(-19.*min(p.x,p.y))*f;
        vec3 c=hue*f*f*f+star*(hue+.45)*(rays+2.*pow(f,6.));
        gl_FragColor=vec4(c*strength,1.);
        #include <colorspace_fragment>
      }`
  })
  return new T.Mesh(geo,mat)
}

export function createTreasure(scene){
  const active=new Map()
  const models=new Map()
  const shade=new T.Mesh(new T.PlaneGeometry(3.2,2.14),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 uv0;
      void main(){
        uv0=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 uv0;
      void main(){
        vec2 q=abs(uv0-.5);
        float shade=1.-smoothstep(.0,.235,length(max(q-.235,0.)));
        gl_FragColor=vec4(.008,.003,.018,.85*shade*shade);
        #include <colorspace_fragment>
      }`
  }))
  shade.rotation.x=-PI/2
  shade.position.y=.024
  shade.renderOrder=-2
  function animate(chest,t){
    const {lid,stone,light,age}=chest
    const progress=max(0,min(1,(age-.08)/.59))
    const u=progress-1
    lid.rotation.x=-1.87*(1+2.28*u**3+1.28*u**2)
    const lift=T.MathUtils.smoothstep(age,.24,.87)*(1-T.MathUtils.smoothstep(age,1.55,2.04))
    stone.visible=lift>0
    stone.position.y=.77+1.55*lift+.06*sin(5*t)
    stone.rotation.y=t*3.7
    stone.scale.setScalar(min(1,2*lift))
    lid.material.color.setScalar(1-.68*T.MathUtils.smoothstep(age,1.15,2.04))
    light.visible=age<2.12
    light.material.uniforms.t.value=t
    light.material.uniforms.age.value=age
    light.material.uniforms.lift.value=lift
  }
  function clear(){
    for(const {root,light,lid} of active.values()){
      root.removeFromParent()
      lid.material.dispose()
      light.material.dispose()
      light.geometry.dispose()
    }
    active.clear()
  }
  function refresh(chests,opened=new Set()){
    clear()
    for(const {id,x,y,z,yaw=0,hue=0x54f6ec} of chests){
      if(!models.has(hue))models.set(hue,casework(hue))
      const model=models.get(hue)
      const body=model.body.clone(),lid=model.lid.clone(),stone=model.stone.clone(),light=gleams(hue)
      body.material=lid.material=model.body.material.clone()
      const root=new T.Group()
      root.position.set(x,y,z)
      root.rotation.y=yaw
      lid.position.set(0,hinge,-depth)
      root.add(body,lid,stone,light,shade.clone())
      scene.add(root)
      const chest={root,lid,stone,light,age:opened.has(id)?3:-1}
      active.set(id,chest)
      animate(chest,0)
    }
  }
  function update(dt,time){
    for(const chest of active.values()){
      if(chest.age>2.12)continue
      if(chest.age>=0)chest.age+=dt
      animate(chest,time)
    }
  }
  function open(id){
    const chest=active.get(id)
    if(chest&&chest.age<0)chest.age=0
  }
  function dispose(){
    clear()
    shade.material.dispose()
    shade.geometry.dispose()
    for(const {body,lid,stone} of models.values()){
      body.material.dispose()
      for(const m of [body,lid,stone])m.geometry.dispose()
    }
    models.clear()
  }
  return {refresh,update,open,dispose}
}
