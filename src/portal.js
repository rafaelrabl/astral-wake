import * as T from 'three'

// One sculpted frame for both faces. Sweep a bevelled section from the
// threshold to the keystone, and turn the two pinnacles around their axes.
function arch(light){
  const {sin,cos,PI}=Math
  const gold=new T.Color(0xe4aa51),ink=new T.Color(0x263552)
  const pos=[],rgb=[],idx=[]
  function sweep(count,path,profile){
    const n=profile.length
    for(let i=0;i<=count;i++)for(let j=0;j<n;j++){
      const [x,z,v,color=gold]=profile[j]
      const a=pos.length/3
      const [u,h,w,glint=1]=path(i/count,x,z)
      pos.push(u,h,w)
      rgb.push(v*glint*color.r,v*glint*color.g,v*glint*color.b)
      if(i&&j)idx.push(a-n-1,a-1,a,a,a-n,a-n-1)
    }
  }
  const profile=[
    [0,0,1.3,light],[0,.105,3,light],[.035,.13,1.3,light],[.058,.16,2],
    [.084,.15,.46],[.1,.08,.19],[.123,.081,1,ink],[.158,.085,2,ink],
    [.164,.11,.43],[.186,.145,2.1],[.22,.13,.62],[.238,.09,.13],
    [.25,.06,1,ink],[.345,.061,1.6,ink],[.365,.08,1.65],[.394,.06,.36],[.394,0,.2]
  ]
  const path=(t,u,z)=>{
    const a=PI*.5*Math.max(0,t*24-1)/23
    return [(1.48+u)*cos(a),t ? 2.45+(1.42+u)*sin(a)+.49*(1-cos(a)) : 0,z]
  }
  // Faceted inlays, repeating the four-pointed star of the city.
  function gem(x,y,z,w,h,d,c){
    sweep(4,(t,r,k)=>[x+w*r*sin(t*PI*2),y+h*r*cos(t*PI*2),z+k,1+.69*r*cos(t*PI*2+.6)],
      [[0,-d,.32,c],[1,0,.72,c],[0,d,2.4,c]])
  }
  for(const s of [-1,1]){
    const x=s*1.865
    sweep(12,(t,r,h)=>[x+sin(t*PI*2)*r,h,r*cos(t*PI*2),.23+1.85*cos(t*PI*6+.15)**4],[
      [.295,0,.28],[.29,.115,1.7],[.225,.17,.42],[.22,.19,1,ink],
      [.177,.46,2,ink],[.198,.49,1.4],[.17,.54,.32],[.144,.56,.52],
      [.15,.63,1.24],[.14,.65,.36],[.136,2.23,.77],[.148,2.25,1.63],
      [.137,2.33,.68],[.216,2.42,1.8],[.181,2.47,.38],[.167,2.62,2,ink],
      [.186,2.65,1.55],[.13,2.75,.65],[.114,2.79,1,ink],[.074,3.31,2,ink],
      [.081,3.34,1.86],[.054,3.39,.42],[.086,3.44,2],[0,3.96,1]
    ])
    for(const f of [-1,1]){
      sweep(24,(t,u,z)=>{
        const [x,y]=path(t,u,z)
        return [s*x,y,f*z,.94+.27*cos(t*14.)]
      },profile)
      gem(x,1.445,f*.14,.037,.77,.042,light)
      gem(x,1.445,f*.187,.098,.14,.042,gold)
      gem(x,2.54,f*.172,.095,.15,.048,light)
      for(let j=2;j<24;j+=2){
        const [a,b]=path(j/24,.297,0)
        gem(s*a,b,f*.074,.034,.051,.035,j%6?gold:light)
      }
      gem(s*1.56,3.67,f*.088,.094,.52,.085,gold)
    }
  }
  for(const f of [-1,1]){
    const z=f*.19
    sweep(36,(t,r,d)=>[sin(t*2*PI)*r,4.59+cos(t*2*PI)*r,z+f*d],
      [[0,0,1,ink],[.294,0,2,ink],[.307,.028,2],[.348,0,.49],[.348,-.16,.33]])
    gem(0,4.59,f*.236,.15,.87,.084,gold)
    gem(0,4.59,f*.236,.64,.117,.072,gold)
    gem(0,4.59,f*.318,.104,.253,.057,light)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(idx)
  return new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}))
}

// Periodic, mipmapped noise keeps the fine filaments stable on distant doors.
let noise,users=0
function field(){
  const tex=new T.DataTexture(Uint8Array.from({length:128*128},()=>256*Math.random()),128,128,T.RedFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
const vertexShader=`
  varying vec2 uvDoor;
  void main(){
    uvDoor=position.xy;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const uniformsGLSL=`
  varying vec2 uvDoor;
  uniform float t, proximity;
  uniform vec3 tint;
`
const vortex=uniformsGLSL+`
  uniform sampler2D mist;
  float noiseAt(vec2 uv){return texture2D(mist,uv/128.).r;}
  void main(){
    vec2 p=uvDoor;
    p.y-=2.02;
    // Signed distance to the pointed arch and to its sill.
    float u=abs(p.x)/1.48;
    float top=max(0.,(p.y-.43-.49*(1.-u))/1.42);
    float edge=min(p.y+2.02,1.48*(1.-length(vec2(u,top))));
    if(edge<0.) discard;
    p.y*=.79;
    float r=length(p);
    float spin=2.3*r+t*.32;
    vec2 v=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p;
    vec2 q=v*3.1+vec2(.1*t,-.25*t);
    vec2 curl=vec2(noiseAt(q),noiseAt(q+27.))-.5;
    vec2 w=v+.17*curl;
    float n=.52*noiseAt(w*6.-t*.23)+.28*noiseAt(w*16.+t*.32)
           +.14*noiseAt(w*33.-t*.29)+.06*noiseAt(w*81.);
    float crest=sin(21.*length(w)+n*7.+t*2.);
    float flame=exp(-6.*edge)*(.3+n*1.8);
    float swirl=smoothstep(.22,.74,n)*(.48+.48*crest);
    vec3 col=vec3(.008,.011,.043)+vec3(.059,.025,.165)*n;
    col+=tint*(.021+swirl*(.16+.48*r)+flame*1.35);
    col+=vec3(.74,.89,1.)*(exp(-44.*edge)*3.+flame*flame*.35);
    // Pinprick stars behind the moving clouds, and one distant vanishing point.
    float star=noiseAt(p*36.+.12*curl);
    float ray=exp(-abs(p.x)*59.-abs(p.y)*3.)+exp(-abs(p.y)*108.-abs(p.x)*1.3);
    col+=(.54+tint)*(.5+proximity)*exp(-r*4.8);
    col+=vec3(.96,.93,.87)*(ray+smoothstep(.88,.985,star)*2.)*(.92+.19*sin(t*2.7));
    gl_FragColor=vec4(col*(.84+.48*proximity),1.);
    #include <colorspace_fragment>
  }
`
const threshold=uniformsGLSL+`
  void main(){
    vec2 p=abs(uvDoor);
    float r=length(p);
    float a=atan(uvDoor.x,uvDoor.y+.00001);
    float ticks=step(.73,cos(40.*a+t*1.5));
    float lines=exp(-83.*abs(r-2.27))+ticks*exp(-19.*abs(r-2.17))+.45*exp(-77.*abs(r-2.07));
    float chevron=abs(fract((p.y-p.x*.59)*2.5+t*1.7)-.5);
    float guide=exp(-chevron*10.)*(1.-smoothstep(.25,.62,p.x))*smoothstep(.12,.45,p.y)*(1.-smoothstep(1.59,2.,r));
    vec3 col=(tint+.18)*(lines+guide*2.+exp(-p.y*2.));
    col*=1.-smoothstep(2.33,2.85,r);
    gl_FragColor=vec4(col,.55+.42*proximity);
    #include <colorspace_fragment>
  }
`

export function createPortal(hue){
  const root=new T.Group(),tint=new T.Color(hue)
  const uniforms={t:{value:0},proximity:{value:0},tint:{value:tint},mist:{value:noise??=field()}}
  users++
  const curtain=new T.Mesh(new T.PlaneGeometry(2.96,4.36).translate(0,2.18,0),
    new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:vortex,side:T.DoubleSide}))
  const pad=new T.Mesh(new T.PlaneGeometry(5.7,5.7),new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader:threshold,transparent:true,blending:T.AdditiveBlending,depthWrite:false
  }))
  pad.position.y=.045
  pad.rotation.x=-Math.PI*.5
  root.add(arch(tint),curtain,pad)
  let disposed=false
  return {
    root,
    update(time,near=0){
      uniforms.t.value=time
      uniforms.proximity.value=near
    },
    dispose(){
      if(disposed)return
      disposed=true
      root.removeFromParent()
      for(const m of root.children){m.geometry.dispose();m.material.dispose()}
      if(!--users){noise.dispose();noise=null}
    }
  }
}
