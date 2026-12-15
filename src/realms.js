import * as T from 'three'
import {makeRail} from './skyrail.js'
import {heightAt,railingBays} from './line.js'

const {PI, sin, cos, abs, min, max, floor, hypot, sqrt} = Math
const tau=2*PI
const v=(x,y,z)=>new T.Vector3(x,y,z)
const white=0xfff8ea, gold=0xf1c071, brass=0xa47341, steel=0x638497
const ink=0x101324, black=0x080c19, midnight=0x15283a
const hues=new Map()
function rgb(h) {
  if(typeof h!=='number') return h
  if(!hues.has(h)) hues.set(h,new T.Color(h))
  return hues.get(h)
}
const tint=(h,power)=>rgb(h).clone().multiplyScalar(power)

const realms=[
  null,
  {fog:0x15516a,density:.013,sky:0x177999,base:0x152941,wall:0x236178,pale:0x81bcbc,bright:0x63ffe4,alt:0xffba57},
  {fog:0x69528b,density:.0094,sky:0x986cd1,base:0x241d42,wall:0x693467,pale:0xffc7ea,bright:0xff86d5,alt:0x90fdee},
  {fog:0x7d4837,density:.013,sky:0xcd6933,base:0x302235,wall:0x954d2c,pale:0xffcb74,bright:0xffbd4b,alt:0x76edeb},
  {fog:0x788dbd,density:.016,sky:0x91acdd,base:0x495680,wall:0x9ca9ce,pale:0xfaf5ef,bright:0x9ce8ff,alt:0xffcd79},
  {fog:0x49122b,density:.014,sky:0x9f1732,base:0x211323,wall:0x46213d,pale:0xad7894,bright:0xff3049,alt:0xff8a4c}
]

// Architecture is authored in local frames. Local +Z points into a court.
function frame(x,y,z,angle=0,scale=1) {
  const c=cos(angle)*scale,s=sin(angle)*scale
  return (u,h,w)=>v(x+c*u-s*w,y+h*scale,z+s*u+c*w)
}
function offset(p,x,y,z,k=1) {
  return (u,h,w)=>p(x+u*k,y+h*k,z+w*k)
}
// A vertical shear preserves truly upright columns, doors and lamps while
// the four corners of each piece sit exactly on the same ramp as the hero.
function onDeck(t,p) {
  if(!t.grade)return p
  return (u,h,w)=>{
    const q=p(u,h,w)
    q.y+=heightAt(t,q.x,q.z)-t.y
    return q
  }
}
function rng(seed) {
  return (lo=0,hi=1)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return lo+(hi-lo)*seed/4294967296
  }
}

// A draw call per finish per chunk, including all the small metalwork.
class Batch {
  pos=[]; col=[]; uv=[]; idx=[]
  face(a,b,c,d,lower,upper=lower,tex=[0,0,1,1]){
    const i=this.pos.length/3, l=rgb(lower),h=rgb(upper)
    this.pos.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
    this.col.push(l.r,l.g,l.b,l.r,l.g,l.b,h.r,h.g,h.b)
    this.uv.push(tex[0],tex[1],tex[2],tex[1],tex[2],tex[3])
    this.idx.push(i,i+1,i+2)
    if(d){
      this.pos.push(d.x,d.y,d.z)
      this.col.push(h.r,h.g,h.b)
      this.uv.push(tex[0],tex[3])
      this.idx.push(i,i+2,i+3)
    }
  }
  build(root,material,name) {
    if(!this.idx.length) return
    const g=new T.BufferGeometry()
    g.setIndex(this.idx)
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.col,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    if(material.isMeshLambertMaterial) g.computeVertexNormals()
    const obj=new T.Mesh(g,material)
    obj.name=name
    root.add(obj)
    this.pos=this.col=this.uv=this.idx=null
    return obj
  }
}

function paint(size,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  draw(canvas.getContext('2d'),size)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// Each pavement carries the seal of its district. The RGB channels are
// independent masks for metal, light and inlaid stone.
function sealAtlas(id) {
  return paint(1536,(c,n)=>{
    const metal='#ff0000',light='#00ff00',stone='#0000ff'
    c.fillStyle='#000'
    c.fillRect(0,0,n,n)
    c.translate(n/2,n/2)
    c.scale(n/1000,n/1000)
    function path(points,hue,w,fill) {
      c.beginPath()
      for(const [x,y] of points)c.lineTo(x,y)
      if(fill){c.closePath();c.fillStyle=fill;c.fill()}
      if(w){c.lineWidth=w;c.strokeStyle=hue;c.stroke()}
    }
    function ring(r,hue,w,dashes=[]) {
      c.beginPath();c.arc(0,0,r,0,tau)
      c.strokeStyle=hue;c.lineWidth=w
      c.setLineDash(dashes);c.stroke();c.setLineDash([])
    }
    const repeat=(count,draw)=>{
      c.save()
      for(let j=0;j<count;j++){draw(j);c.rotate(tau/count)}
      c.restore()
    }
    const diamond=(h,r,w,color,fill)=>path([[0,h-r],[w,h],[0,h+r],[-w,h],[0,h-r]],color,1.8,fill)
    ring(390,stone,44)
    ring(423,metal,2)
    ring(416,light,1.5)
    ring(371,metal,3)
    ring(377,metal,1)
    ring(390,metal,7,[2,8])
    ring(282,metal,1.5)
    repeat(16,i=>{
      diamond(399,14,9,metal,i%4===0 ? light : stone)
      if(i%4===0) path([[-48,425],[0,466],[48,425],[0,439],[-48,425]],metal,2,stone)
    })
    if(id===1){
      // A transit compass and a ring of traverses.
      repeat(8,i=>{
        const r=i%2 ? 262 : 354
        path([[0,44],[-52,139],[0,r],[52,139],[0,44]],metal,2,stone)
        path([[0,54],[-34,144],[0,r-21]],light,1.3,metal)
        diamond(163,39,14,metal,stone)
      })
      ring(319,metal,15,[2,12])
      ring(330,light,1.4)
    }else if(id===2){
      repeat(10,()=>{
        c.beginPath();c.moveTo(0,31)
        c.bezierCurveTo(-98,168,-43,277,0,354)
        c.bezierCurveTo(54,245,92,166,0,31)
        c.fillStyle=stone;c.fill()
        c.strokeStyle=metal;c.lineWidth=2;c.stroke()
        diamond(201,112,23,light)
        diamond(237,35,11,metal,metal)
      })
    }else if(id===3){
      for(const r of [109,167,248,316]){
        ring(r,stone,29);ring(r-14,metal,2);ring(r+14,metal,2)
        ring(r,metal,13,[3,10])
      }
      repeat(12,()=>{
        diamond(343,18,8,light,metal)
        path([[-3,54],[0,285],[3,54]],metal,1,metal)
      })
      repeat(3,()=>{
        c.save();c.translate(0,185)
        ring(73,metal,2);ring(47,light,1.6);ring(63,metal,8,[3,8])
        c.restore()
      })
    }else if(id===4){
      repeat(6,()=>{
        path([[0,28],[0,347]],metal,8)
        for(let j=0;j<4;j++) {
          const y=95+j*44
          path([[-69,y+61],[0,y],[69,y+61]],metal,5)
          path([[-69,y+68],[0,y+7],[69,y+68]],light,1)
        }
        diamond(326,28,12,light,stone)
      })
      ring(236,stone,9);ring(236,metal,2)
    }else{
      repeat(17,i=>{
        const r=i%2 ? 356 : 293
        path([[-9,70],[45,146],[11,195],[48,r],[-31,169],[-9,70]],metal,2,stone)
        path([[-3,100],[36,148],[0,184],[35,r-36]],light,2.4)
      })
      ring(190,light,2,[43,18])
      ring(158,metal,2)
    }
    ring(63,stone,44);ring(83,metal,3);ring(57,light,1.4)
    repeat(4,()=>diamond(32,26,8,metal,stone))
  })
}

// Texture stamps for flower clusters and the stacks of the snow library.
function blossomMap() {
  const random=rng(732)
  return paint(384,c=>{
    for(let i=0;i<355;i++) {
      const t=i*2.39996,r=153*sqrt(random())
      const x=192+cos(t)*r,y=191+sin(t)*r
      const k=random(8,21)
      c.fillStyle=['#ffd8ee','#ffadd8','#fff3ff','#f99fd6'][i%4]
      c.beginPath();c.ellipse(x,y,k,k*.53,t,0,tau);c.fill()
      if(i%4===0){
        c.fillStyle='#fff5ec'
        for(let j=0;j<5;j++){
          const a=j*tau/5+t
          c.beginPath()
          c.ellipse(x+cos(a)*9,y+sin(a)*9,11,5,a,0,tau)
          c.fill()
        }
        c.fillStyle='#ffe184'
        c.beginPath();c.arc(x,y,4,0,tau);c.fill()
      }
    }
  })
}
function libraryMap() {
  const random=rng(537)
  return paint(768,c=>{
    c.fillStyle='#170f28';c.fillRect(0,0,768,768)
    for(let j=0;j<8;j++){
      const y=j*96+83
      for(let x=6;x<750;){
        const w=random(11,31),h=random(46,83)
        c.fillStyle=['#49989e','#b95d71','#9274a5','#9b6b46','#364f89','#743858'][floor(random(0,6))]
        c.fillRect(x,y-h,w,h)
        c.fillStyle='#34204988';c.fillRect(x+w*.7,y-h,w*.3,h)
        c.fillStyle='#ecba75'
        c.fillRect(x+1,y-h+5,w-2,2)
        c.fillRect(x+1,y-7,w-2,2)
        if(random()>.42)c.fillRect(x+w*.21,y-h+13,w*.58,9)
        x+=w+1
      }
      c.fillStyle='#8c6b5c';c.fillRect(0,y,768,7)
      c.fillStyle='#dbb387';c.fillRect(0,y,768,2)
      const g=c.createLinearGradient(0,y-76,0,y)
      g.addColorStop(0,'#000739aa');g.addColorStop(1,'#0c001000')
      c.fillStyle=g;c.fillRect(0,y-76,768,76)
    }
  })
}

function deckMaterial(onyx,seal,palette,id,time) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,defines:{REALM:id},
    uniforms:{uRock:{value:onyx},uSeal:{value:seal},uTime:time,
      haze:{value:rgb(palette.fog)},density:{value:palette.density},
      base:{value:rgb(palette.base)},shine:{value:rgb(palette.bright)},gold:{value:rgb(id===5?0xcf6752:0xe9bd81)}},
    vertexShader:`
      varying vec2 local,world;
      varying vec3 data;
      varying vec3 pos;
      varying float dist;
      void main(){
        pos=position;
        data=color;local=uv-.5;world=position.xz;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        dist=-mv.z;gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      uniform sampler2D uRock,uSeal;
      uniform float uTime;
      uniform vec3 base,shine,gold,haze;
      uniform float density;
      varying vec2 local,world;
      varying vec3 data;
      varying vec3 pos;
      varying float dist;
      float line(float d,float w) { return 1.-smoothstep(w,w+max(.007,fwidth(d)),abs(d)); }
      void main(){
        vec2 st=(.5-abs(local))*data.xy;
        float edge=min(st.x,st.y);
        vec2 tile=world*vec2(.55,.78);
        vec2 grout=abs(fract(tile+.5)-.5);
        vec3 rock=texture2D(uRock,world*.095).rgb;
        float ripple=texture2D(uRock,world*.14+uTime*.015).g;
        float gleam=pow(max(0.,.5+.5*sin(world.y*.8+world.x*.16+rock.r*5.+ripple*3.)),5.);
        vec3 col=base*(.74+rock.g*1.1)+shine*(.011+.029*gleam);
        col*=1.-line(min(grout.x,grout.y),.004)*.54;
        float rim=line(edge-.24,.024)+.37*line(edge-.45,.012);
        col=mix(col,gold*.61,rim);
        if(data.z<.5){
          vec3 mark=texture2D(uSeal,local+.5).rgb;
          col=mix(col,base*.42,mark.b);
          col=mix(col,gold*(.55+rock.b*.32),mark.r);
          col=mix(col,shine*.57,mark.g);
        }else if(data.z<1.5){
          vec2 b=data.x<data.y?st:st.yx;
          float d=data.x<data.y?world.y:world.x;
          float w=.5*min(data.x,data.y);
          float x=w-b.x;
          // Projected light and inlays follow the long axis of each
          // crossing. Use the existing stone and seal textures throughout.
          #if REALM==1
            float t=uTime*.47;
            vec2 a=world*.68+vec2(t*.3,t*.1);
            float net=cos(a.x*3.+sin(a.y*3.+t))+.75*sin(a.y*2.+cos(a.x*3.-t));
            float pool=pow(.5+.5*cos(d*1.63+t+.64*sin(x*.75)),6.);
            col+=shine*(pool*.053+pow(1.-min(1.,abs(net)),5.)*.064);
            float rail=abs(x-w*.43);
            col*=1.-line(rail,.11)*.6;
            col+=gold*.53*line(rail,.043);
            col+=shine*.31*line(rail-.12,.016);
            col+=gold*.16*line(fract(d*.67)-.5,.04)*line(rail,.32);
          #elif REALM==2
            float curl=sin(d*.87+sin(d*1.74)*.35);
            float vine=x-w*.49;
            col+=shine*.16*line(vine-.58*curl,.036);
            col+=gold*.17*line(vine+.58*curl,.029);
            vec2 petal=vec2(vine,mod(d,3.61)-1.805);
            float angle=atan(petal.y,petal.x+.0001);
            float flower=length(petal)-.26-.16*cos(angle*5.);
            col+=shine*(.39*line(flower,.027)+.085*(1.-smoothstep(-.05,.05,flower)));
            col+=shine*.067*smoothstep(.15,.43,rock.r+ripple*.4);
          #elif REALM==3
            vec2 dial=vec2(x,mod(d,10.)-5.)/min(w*.68,3.92);
            vec3 clockwork=texture2D(uSeal,clamp(dial*.5+.5,0.,1.)).rgb;
            col=mix(col,gold*.59,clockwork.r);
            col+=shine*.4*clockwork.g;
            col+=gold*.21*line(b.x-1.42,.19)*step(.76,fract(d*2.7));
          #elif REALM==4
            float cloth=x-min(2.42,w*.59);
            vec3 weave=vec3(.103,.018,.052)*(.77+.86*rock.r);
            float diamond=abs(mod(d,1.3)-.65)*.63+abs(cloth+.39);
            weave+=gold*.63*(line(diamond-.25,.033)+line(cloth+.71,.024));
            weave+=gold*.44*line(cloth+.09,.047);
            weave+=vec3(.052,.031,.048)*line(abs(mod(d,4.)-2.)+x-1.57,.026);
            col=mix(col,weave,1.-smoothstep(-.04,.04,cloth));
            col+=shine*.096*pow(max(0.,cos(d*.91+x*.73)),5.);
          #elif REALM==5
            vec2 joint=abs(fract(world*vec2(.4,.21)+.5+.45*rock.r+.13*rock.g)-.5);
            float rift=min(joint.x,joint.y);
            float ember=.55+.37*sin(rock.g*9.+d*1.2+uTime*1.96);
            col*=.55+.45*rock.g;
            col+=shine*(.22*pow(1.-rift,12.)+.29*line(rift,.006))*ember*smoothstep(.2,w*.81,x);
            col+=gold*.41*line(x-.59,.029);
          #endif
          float stripe=line(b.x-.91,.04)+.35*line(b.x-1.08,.015);
          col=mix(col,gold*.62,stripe);
          col+=shine*.33*line(b.x-.64,.027)*step(.3,fract(d*.36));
          float lane=abs(fract(d*.22)-.5);
          col+=gold*.32*line(lane-.22,.012)*step(b.x,.64);
        }else if(data.z>2.5){
          float r=length(local);
          float a=atan(local.y,local.x+.0001);
          float rose=r-.246-.056*cos(8.*a);
          col+=gold*(line(edge-.24,.059)+.52*line(edge-.49,.027));
          col+=gold*.72*(line(r-.37,.005)+line(rose,.005));
          col+=shine*.25*(1.-smoothstep(-.05,.05,rose));
        }else{
          col+=shine*.52*line(edge-.61,.031);
          float a=abs(local.x)+abs(local.y);
          col+=gold*.56*line(a-.29,.007);
        }
        col+=shine*.28*line(edge-.084,.042);
        #if REALM==1 || REALM==2
          // The polished surface reflects a stylised sky and the lights
          // above the rails. Derivatives recover each span's own slope.
          vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
          vec3 view=normalize(pos-cameraPosition);
          vec3 ray=reflect(view,n);
          float graze=pow(1.-clamp(abs(dot(n,view)),0.,1.),2.);
          vec2 uv=ray.xz/(abs(dot(ray,n))+.13)+world*.108;
          uv+=vec2(rock.g,ripple)*.078;
          float shimmer=texture2D(uRock,uv*.55).r;
          float plume=pow(.5+.5*cos(uv.x*6.+1.2*sin(uv.y*3.)),5.);
          #if REALM==2
            vec3 sheen=mix(vec3(.09,.16,.49),vec3(.94,.28,.59),smoothstep(.19,.62,shimmer));
            sheen+=vec3(.36,1.,.98)*plume*.42;
            col+=sheen*(.05+.28*graze)*(.41+shimmer);
            // Fractured blue glass seams and points of starlight.
            vec2 pane=fract(mat2(.41,.19,-.41,.19)*world)-.5;
            col+=vec3(.18,.67,.91)*(.035+.09*graze)*line(abs(pane.y)+abs(pane.x)-.5,.003);
            col+=vec3(1.,.64,.85)*pow(max(0.,shimmer),6.)*.92;
          #else
            col+=mix(shine,gold,plume)*(.016+.16*graze)*shimmer;
          #endif
        #endif
        col=mix(col,haze,1.-exp(-density*density*dist*dist));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
}

// Tint the existing cloud painting rather than replacing it. The last
// realm eclipses the light source with a corona of moving radial filaments.
function atmosphere(parent,id,p,rock,time,random) {
  const values={rock:{value:rock},clock:time,haze:{value:rgb(p.fog)},
    sky:{value:rgb(p.sky)},fire:{value:rgb(p.bright)},spark:{value:rgb(p.alt)}}
  const defines={REALM:id}
  const sky=new T.Mesh(new T.SphereGeometry(147,42,26),new T.ShaderMaterial({
    uniforms:values,defines,transparent:true,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D rock;
      uniform float clock;
      uniform vec3 haze,sky,fire,spark;
      varying vec3 direction;
      void main(){
        vec3 n=normalize(direction);
        float t=clock*.031;
        vec2 st=n.xy*vec2(1.,2.)+n.z*.42;
        float bands=texture2D(rock,st*.47+vec2(t*.3,0.)).r;
        float clouds=texture2D(rock,st*1.1+bands*.29-vec2(t*.18,t*.05)).g;
        float low=1.-smoothstep(-.23,.54,n.y);
        vec3 col=mix(sky*.32,haze,low)+sky*(clouds+.38*bands)*.59;
        float alpha=.26+.43*low+clouds*.22;
        #if REALM==1 || REALM==2 || REALM==4
          float arc=.32+.14*sin(n.x*4.+t)+.32*bands;
          col+=fire*exp(-abs(n.y-arc)*17.)*(.32+.49*clouds);
          col+=sky*exp(-abs(n.y-arc+.074)*25.)*.52;
        #endif
        #if REALM==2
          float sunset=exp(-abs(n.y-.13-bands*.08)*6.);
          float silk=sin(n.x*8.+n.z*4.+t+clouds*.32);
          float ribbon=exp(-abs(n.y-.37-.21*silk)*19.);
          col=mix(col*.66,vec3(1.,.32,.19),sunset*.55);
          col+=spark*ribbon*(.08+bands*.34);
          alpha=.29+.42*low;
        #endif
        #if REALM==3
          vec2 offset=n.xy-vec2(0.,.162);
          float angle=atan(offset.y,offset.x+.00001);
          float r=length(offset);
          float lines=exp(-430.*abs(r-.225))+.61*exp(-370.*abs(r-.25));
          lines+=step(.93,sin(angle*72.+clock*.073))*(1.-smoothstep(.01,.014,abs(r-.238)));
          col+=fire*lines*1.7*step(n.z,0.);
        #endif
        #if REALM==5
          vec2 offset=n.xy-vec2(0.,.149);
          float r=length(offset)+step(0.,n.z);
          float a=atan(offset.y,offset.x+.000001);
          float corona=.48+.19*sin(15.*a+clock*.7)+.13*sin(37.*a-t)+.18*clouds;
          float d=r-.15;
          col=vec3(.023,.002,.013)+sky*(clouds*.63+bands*.51)+fire*exp(-abs(d)*9.)*corona;
          col+=spark*exp(-abs(d)*110.)*(1.9+corona);
          col+=fire*pow(max(0.,cos(5.*a+t)),17.)*.45*exp(-abs(d)*7.);
          col=mix(vec3(.006,.002,.011)+fire*.04*clouds,col,smoothstep(-.007,.001,d));
          alpha=.92+.08*(1.-smoothstep(.21,.32,r));
        #endif
        gl_FragColor=vec4(col,alpha);
        #include <colorspace_fragment>
      }`
  }))
  sky.renderOrder=-84
  sky.frustumCulled=false
  parent.add(sky)
  const ocean=new T.Mesh(new T.PlaneGeometry(372,372),new T.ShaderMaterial({
    uniforms:values,defines,side:T.DoubleSide,
    vertexShader:`
      varying vec3 pos;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`
      varying vec3 pos;
      uniform vec3 haze,fire,sky,spark;
      uniform float clock;
      uniform sampler2D rock;
      void main(){
        vec3 v=pos-cameraPosition;
        vec2 uv=pos.xz*.034;
        float t=clock*.031;
        float n=texture2D(rock,uv+vec2(t,0.)).g;
        float m=texture2D(rock,uv*.57+n*.13+vec2(0.,t)).r;
        vec3 col=haze*.43+sky*(n+m*.5)*.49;
        #if REALM==1
          float wave=texture2D(rock,uv*vec2(1.7,6.)+vec2(-t+n*.6,t)).b;
          float moon=pow(max(0.,-normalize(v).z),18.);
          col=haze*.24+fire*(.04+wave*.27)+spark*moon*pow(wave,3.)*2.6;
          col+=fire*.38*pow(max(0.,sin(pos.z*.71+m*18.+t)),14.)*wave;
        #elif REALM==5
          col=sky*(.22+.34*m)+fire*pow(min(1.,n+m*.52),3.);
        #else
          col+=sky*.35*pow(n+m*.33,2.);
        #endif
        gl_FragColor=vec4(mix(col,haze,smoothstep(21.,145.,length(v))),1.);
        #include <colorspace_fragment>
      }`
  }))
  ocean.rotation.x=-PI*.5
  parent.add(ocean)
  const count=id===4?2850:id===2?1300:670, points=new Float32Array(count*3)
  for(let i=0;i<points.length;i++) points[i]=random()
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(points,3))
  const dust=new T.Points(geo,new T.ShaderMaterial({
    uniforms:values,defines,depthWrite:false,transparent:true,
    blending:(id===2||id===4)?T.NormalBlending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock;
      varying float age,seed;
      void main(){
        float t=clock;
        vec3 p=position*vec3(52.,19.,52.);
        seed=position.x;
        #if REALM==4 || REALM==2
          p.y-=t*(.56+.61*position.z);
          p.x+=sin(t+p.y)+t*.48;
        #else
          p.y+=t*(.67+position.z);
          p.x+=sin(t*.72+p.y*.73);
        #endif
        p.xz=mod(p.xz-cameraPosition.xz,52.)-26.+cameraPosition.xz;
        p.y=mod(p.y-cameraPosition.y,19.)+cameraPosition.y-6.;
        vec4 mv=viewMatrix*vec4(p,1.);
        float d=distance(cameraPosition,p);
        age=smoothstep(.71,3.,d)*(1.-smoothstep(15.,26.,d))*(.48+.52*position.y);
        gl_Position=projectionMatrix*mv;
        #if REALM==2 || REALM==4
          gl_PointSize=clamp((22.+seed*75.)/max(-mv.z,1.),1.,17.);
        #else
          gl_PointSize=clamp((16.+seed*61.)/max(-mv.z,1.),1.,15.);
        #endif
      }`,
    fragmentShader:`
      uniform vec3 fire,spark;
      uniform float clock;
      varying float age,seed;
      void main(){
        vec2 p=gl_PointCoord-.5;
        vec3 col=mix(fire,spark,seed)*1.6;
        #if REALM==2
          float a=clock*2.+seed*22.;
          p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
          p.y=p.y*(1.45+1.6*abs(cos(a*1.7)))+.17*sin(p.x*6.);
          col=mix(vec3(1.,.41,.74),vec3(1.,.84,.93),seed);
          p*=.89;
        #elif REALM==4
          col=vec3(.97,.98,1.);
        #endif
        gl_FragColor=vec4(col,age*(1.-smoothstep(.02,.48,length(p))));
        #include <colorspace_fragment>
      }`
  }))
  dust.frustumCulled=false
  parent.add(dust)
  return camera=>{
    sky.position.copy(camera.position)
    ocean.position.set(camera.position.x,id===1 ? -1.32+.26*sin(time.value*.49) : -22,camera.position.z)
  }
}

function finish(kind,params={}) {
  const Material=kind==='stone'?T.MeshLambertMaterial:T.MeshBasicMaterial
  const material=new Material({vertexColors:true,side:T.DoubleSide,...params})
  material.customProgramCacheKey=()=> 'realm-'+kind
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 sight;\n'+shader.vertexShader
    shader.fragmentShader='varying vec3 sight;\n'+shader.fragmentShader
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      ${kind==='glow' ? 'mvPosition.xy+=uv; mvPosition.z+=.13; vMapUv=sign(uv)*.5+.5; gl_Position=projectionMatrix*mvPosition;' : ''}
      sight=mvPosition.xyz;
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(sight.z > -7.65){
        float edge=smoothstep(.18,.52,length(sight.xy)/max(-sight.z,.1));
        float cover=max(smoothstep(6.26,7.65,-sight.z),edge*smoothstep(.52,1.98,-sight.z));
        if(cover<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
      }
    `)
  }
  return material
}

export function createRealm(root,map,onyx) {
  const id=map.id,P=realms[id],tiles=map.tiles
  // Separate seeds keep the composition independent of weather density.
  const layoutSeeds=[0,1991365588,3649250053,1012167222,2503258731,32968856]
  const random=rng(layoutSeeds[id]),pick=a=>a[floor(random(0,a.length))]
  const {bright,alt,pale,base,wall}=P
  const time={value:0},owned=new T.Group()
  owned.name='Crossing '+id
  root.add(owned)
  const rock=onyx.clone()
  rock.colorSpace=T.NoColorSpace
  rock.wrapS=rock.wrapT=T.RepeatWrapping
  rock.anisotropy=4
  rock.needsUpdate=true
  const sky=atmosphere(owned,id,P,rock,time,rng(881+id*233))
  const halo=paint(96,c=>{
    const g=c.createRadialGradient(48,48,0,48,48,48)
    for(const [t,h] of [[0,1],[.13,.77],[.36,.34],[.67,.07],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+h+')')
    c.fillStyle=g;c.fillRect(0,0,96,96)
  })
  const seal=sealAtlas(id)
  const atlas=id===2?blossomMap():id===4?libraryMap():null
  const textures=[rock,halo,seal,atlas].filter(Boolean)
  const surfaces={
    stone:finish('stone'),light:finish('light'),
    glow:finish('glow',{map:halo,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,side:T.FrontSide}),
    ground:deckMaterial(rock,seal,P,id,time),
    detail:atlas ? finish('detail',{map:atlas,alphaTest:.47}):null
  }
  const decks=new Batch(),zones=[]
  let zone,stone,light,glow,detail
  function begin() {
    stone=new Batch();light=new Batch();glow=new Batch();detail=new Batch()
  }
  function bake(into) {
    stone.build(into,surfaces.stone,'Architecture')
    light.build(into,surfaces.light,'Filigree')
    detail.build(into,surfaces.detail,'Ornament')
    const flares=glow.build(into,surfaces.glow,'Glimmer')
    if(flares)flares.renderOrder=2
  }
  function moving(center,rotation,tick,build) {
    const saved=[stone,light,glow,detail]
    const group=new T.Group()
    group.position.copy(center);group.rotation.order='YXZ';group.rotation.y=-rotation
    zone.group.add(group)
    begin()
    build(frame(0,0,0))
    bake(group)
    ;[stone,light,glow,detail]=saved
    zone.motion.push(t=>tick(group,t))
  }
  function rect(p,x,y,z,w,h,color,top=color,batch=light) {
    const a=x-w*.5,b=x+w*.5
    batch.face(p(a,y,z),p(b,y,z),p(b,y+h,z),p(a,y+h,z),color,top)
  }
  function box(p,x,y,z,w,h,d,color,top=color,batch=stone) {
    const a=x-w*.5,b=x+w*.5,l=z-d*.5,r=z+d*.5
    const row=h=>[p(a,h,r),p(b,h,r),p(b,h,l),p(a,h,l)]
    const low=row(y),high=row(y+h)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      batch.face(low[i],low[j],high[j],high[i],color,top)
    }
    batch.face(...high,top)
    batch.face(...low,color)
  }
  function rod(a,b,r,color,end=r,sides=5,batch=stone,top=color) {
    const dir=b.clone().sub(a).normalize()
    const u=v(0,0,0).crossVectors(dir,abs(dir.y)<.98?v(0,1,0):v(1,0,0)).normalize()
    const w=dir.clone().cross(u)
    let last,tail
    for(let j=0;j<=sides;j++){
      const angle=tau*j/sides
      const axis=v(0,0,0).addScaledVector(u,sin(angle)).addScaledVector(w,cos(angle))
      const q=a.clone().addScaledVector(axis,r),s=b.clone().addScaledVector(axis,end)
      if(j)batch.face(last,q,s,end?tail:null,color,top)
      last=q;tail=s
    }
  }
  function column(p,x,z,n,rows,batch=stone) {
    let last
    for(const [y,r,hue,top=hue] of rows){
      const row=[]
      for(let j=0;j<n;j++){
        const a=tau*(j+.5)/n
        row.push(p(x+r*sin(a),y,z+r*cos(a)))
      }
      if(last)for(let j=0;j<n;j++){
        const k=(j+1)%n
        batch.face(last[j],last[k],row[k],r?row[j]:null,hue,top)
      }
      last=row
    }
  }
  function ring(p,x,y,z,r,w,hue,sweep=tau,n=36,batch=light) {
    const point=(angle,d)=>p(x+cos(angle)*d,y+sin(angle)*d,z)
    let a=point(0,r),b=point(0,r-w)
    for(let i=1;i<=n;i++) {
      const c=point(sweep*i/n,r),d=point(sweep*i/n,r-w)
      batch.face(a,c,d,b,hue)
      a=c;b=d
    }
  }
  function jewel(p,x,y,z,r,h,hue) {
    column(p,x,z,5,[[y-h,0],[y,r,tint(hue,.54),hue],[y+h,0,hue,tint(white,1.36)]],light)
  }
  function flare(pos,r,hue,power=.72) {
    const c=tint(hue,power)
    glow.face(pos,pos,pos,pos,c,c,[-r,-r,r,r])
  }
  function lamp(p,x,y,z,k=1,hue=alt) {
    const q=offset(p,x,y,z,k)
    column(q,0,0,6,[[0,.28],[.15,.22,wall,pale],[.28,.19,brass,gold]])
    column(q,0,0,6,[[.25,.126],[.74,.19,hue,tint(white,1.92)],[.88,.1,white]],light)
    column(q,0,0,6,[[.79,.24],[.92,.17,wall,gold],[1.23,0,brass,gold]])
    flare(q(0,.57,.03),1.25*k,hue,.95)
  }
  function strut(p,points,r,hue,batch=stone,n=5) {
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      rod(p(a[0],a[1],a[2]),p(b[0],b[1],b[2]),a[3]??r,hue,b[3]??r,n,batch)
    }
  }

  function pedestal(p,h,r) {
    column(p,0,0,8,[
      [-11,r*.91],[-1,r,ink,wall],[-.65,r*1.13,wall,pale],[-.1,r,base,wall],
      [.12,r*.96,brass,gold],[.65,r*.8,wall,pale],[h-.52,r*.61,wall,base],
      [h-.32,r*.75,brass,gold],[h,r,pale,wall],[h,0,pale]
    ])
  }
  function pinnacle(p,h,w) {
    const cap=id===5?base:id===3?brass:wall
    box(p,0,-12,0,w,h+12,w,base,wall)
    for(const dir of [-1,1]) {
      box(p,dir*w*.464,-6,w*.5,.16,h+6,.26,base,pale)
      rect(p,dir*w*.37,h*.17,w*.51,.054,h*.73,bright)
      for(let j=1;j<h*.43;j++) {
        const y=j*2
        if(random()>.56)rect(p,dir*w*.133,y,w*.508,w*.093,1.29,tint(pick([bright,alt,white]),.76))
      }
    }
    column(p,0,0,4,[
      [h-.2,w*.81],[h+.26,w*.76,pale,wall],[h+.51,w*.67,brass,gold],
      [h+w*1.12,w*.15,cap,base],[h+w*1.24,w*.2,wall,gold],[h+w*1.96,0,cap,pale]
    ])
    jewel(p,0,h+w*1.56,0,.142,.69,bright)
    flare(p(0,h+w*1.56,0),1.41,bright)
  }
  function fragment(p,h,w,lean,crystal=false) {
    // Uneven cut planes and bright seams. Individual faces share the
    // same internal gradient to read as prismatic glass or split basalt.
    const tip=p(lean,h,0)
    const verts=[]
    for(let i=0;i<6;i++) {
      const t=i*tau/6,y=h*random(.51,.89)
      verts.push(p(w*sin(t)+lean*y/h,y,w*cos(t)))
    }
    for(let j=0;j<6;j++){
      const end=(j+1)%6,t=j*tau/6,u=t+tau/6
      const a=p(w*.77*sin(t),-1,w*.77*cos(t)),b=p(w*.77*sin(u),-1,w*.77*cos(u))
      const face=crystal?light:stone
      const hue=crystal?pick([alt,bright,pale,0xb299ff]):pick([wall,base,ink,0x552544])
      face.face(a,b,verts[end],verts[j],crystal?tint(hue,.085):black,crystal?tint(hue,.63):hue)
      face.face(verts[j],verts[end],tip,null,crystal?tint(hue,.45):hue,crystal?white:0xb34c5b)
      if(j%3===0) {
        rod(a,verts[j],.021,crystal?hue:bright,.029,3,light)
        rod(verts[j],tip,.027,crystal?white:bright,.006,3,light)
      }
    }
  }

  // The Drowned Line. A derelict electric train, iron gantries, and
  // semaphore lights suspended over the flood.
  function girder(p,w,y,h,depth) {
    for(const a of [y,y+h]) box(p,0,a,0,w,.137,depth,base,steel)
    const n=Math.ceil(w/1.53)
    for(let i=0;i<n;i++) {
      const x=w*(i/n-.5),u=x+w/n
      rod(p(x,y,0),p(u,y+h,0),.059,steel,.059,4)
      rod(p(x,y+h,0),p(u,y,0),.044,wall,.044,4)
    }
  }
  function train(p,n) {
    const yellow=0xfcd48a
    for(let k=0;k<n;k++){
      const q=offset(p,k*10.74,0,0)
      box(q,0,.36,0,10.48,.65,2.38,black,steel)
      box(q,0,1.01,0,10.36,2.76,2.72,wall,0x469890)
      box(q,0,3.8,0,10.55,.19,2.81,base,brass)
      box(q,0,3.95,0,10.25,.25,2.56,steel,wall)
      for(const x of [-3.38,-1.23,1.23,3.38]) box(q,x,4.19,0,1.49,.17,1.32,base,steel)
      for(const s of [-1,1]) {
        const side=(x,y,z)=>q(x,y,s*(1.363+z))
        rect(side,0,1.38,0,10.26,.092,yellow)
        rect(side,0,1.57,0,10.26,.035,0xefd498)
        rect(side,0,3.63,0,10.26,.049,bright)
        for(let i=-3;i<=3;i++) {
          const x=i*1.39
          box(side,x,1.88,.036,1.28,1.48,.09,midnight,brass)
          const lightOn=(k*4+i+3)%5!==0
          rect(side,x,1.99,.088,1.095,1.26,lightOn?yellow:base,lightOn?white:steel)
          rect(side,x,2.98,.09,1.104,.055,base)
          if(i%3===0){
            rect(side,x,1.05,.094,.084,2.32,base)
            for(const a of [-1,1])rect(side,x+a*.64,1,.095,.047,2.69,brass)
          }
        }
        for(const x of [-4.3,-3.3,3.3,4.3]) {
          ring(side,x,.48,.12,.43,.43,ink,tau,12)
          ring(side,x,.48,.13,.33,.06,steel,tau,12)
          ring(side,x,.48,.14,.13,.13,brass,tau,8)
        }
        if(k===0||k===n-1) {
          const end=k===0?-1:1
          const cab=(a,b,c)=>q(end*(5.2+c),b,a)
          rect(cab,s*.57,2.04,.02,.99,1.42,0x3f7777,0xf5dfaa)
          ring(cab,s*.71,1.55,.043,.19,.19,white,tau,12)
          flare(cab(s*.71,1.55,.11),1.48,yellow,1.14)
          rect(cab,0,1.01,.023,2.54,.12,yellow)
        }
      }
      strut(q,[[-1.4,4.24,0],[.2,5.19,0],[1.57,4.24,0]],.064,steel)
      box(q,.2,5.13,0,1.11,.1,.78,steel)
    }
  }
  function locomotive(p,travelling=false) {
    // The old engine at Low Water sits beside the first span. Its nose
    // and headlamp face the track that disappears beneath the flood.
    if(!travelling)box(p,-5,-.58,0,20,.62,3.54,base,steel)
    train(offset(p,-10.08,.05,0),1)
    box(p,0,.81,0,9.52,.46,2.95,base,wall)
    box(p,0,1.22,0,9.43,.152,3.18,brass,gold)
    rod(p(-2.01,2.48,0),p(4.28,2.48,0),1.26,wall,1.26,16,stone,midnight)
    for(const x of [-1.76,-.38,1.23,2.8,4.14]){
      rod(p(x,2.48,0),p(x+.109,2.48,0),1.29,brass,1.29,16,stone,gold)
    }
    const front=(u,y,z)=>p(4.33+z,y,u)
    ring(front,0,2.48,0,1.28,1.28,ink,tau,22)
    ring(front,0,2.48,.018,1.16,.093,gold,tau,22)
    ring(front,0,2.48,.03,.87,.045,steel,tau,22)
    ring(front,0,2.48,.054,.36,.36,tint(white,2.4),tau,18)
    flare(front(0,2.48,.14),2.71,alt,1.51)
    column(p,2.4,0,9,[[3.47,.54],[3.82,.38,brass,gold],[4.72,.39,midnight],[5.16,.66,wall,brass],[5.31,.71,gold],[5.31,0,ink]])
    column(p,.21,0,9,[[3.61,.44],[4.01,.44,brass],[4.27,0,gold]])
    box(p,-3.22,1.32,0,2.97,3.25,2.96,midnight,wall)
    box(p,-3.22,4.57,0,3.32,.19,3.48,brass,gold)
    box(p,-3.22,4.77,0,3.25,.25,3.32,wall,base)
    for(const dir of [-1,1]){
      const side=(x,y,z)=>p(x,y,dir*(1.49+z))
      for(const x of [-4.09,-3.23,-2.36]){
        rect(side,x,2.56,0,.73,1.52,alt,white)
        rect(side,x,3.79,.02,.71,.05,ink)
      }
      rect(side,-3.21,2.17,.02,2.93,.063,gold)
      for(const x of [-3.8,-1.89,.02,1.93,3.8]){
        const r=abs(x)>3 ? .62 : .87
        ring(side,x,r,.04,r,r,ink,tau,16)
        ring(side,x,r,.064,r*.93,.098,gold,tau,16)
        for(let i=0;i<8;i++){
          const a=tau*i/8
          rod(side(x,r,.089),side(x+cos(a)*r*.9,r+sin(a)*r*.9,.089),.045,steel,.045,4)
        }
        ring(side,x,r,.133,.16,.16,alt,tau,8)
      }
      rect(side,0,.78,.149,4.03,.099,brass)
      rod(p(-1.73,2.17,dir*1.28),p(4.1,2.17,dir*1.28),.061,gold)
      lamp(p,4.38,1.3,1.35*dir,.71,alt)
    }
  }
  // The lost train passes over the line as the player comes out of
  // the glass tunnel. Its return is hidden behind the viaduct towers.
  function nightTrain(center,angle) {
    const p=frame(center.x,center.y,center.z,angle)
    girder(p,160,-1.43,1.18,3.23)
    for(const s of [-1,1]){
      box(p,0,-.17,s*.77,160,.17,.13,steel,pale)
      box(p,0,-.31,s*1.6,160,.08,.08,alt,white,light)
      for(const x of [17,47,74]){
        const q=offset(p,s*x,0,0)
        column(q,0,0,8,[[-52,2.4],[-8,1.14,ink,wall],[-1.42,3.2,wall,steel]])
        for(const a of [-1,1])rod(q(0,-8,0),q(8*a,-1.41,0),.34,brass,.2)
        lamp(q,0,.2,1.92,1.34,alt)
      }
    }
    moving(center,angle,(g,t)=>{
      const x=(t*12+82)%206-85
      g.position.set(center.x+x*cos(angle),center.y,center.z+x*sin(angle))
    },q=>{
      locomotive(q,true)
      train(offset(q,-31.56,.05,0),2)
      // Fine streaks stream off the wheels and carriage roof.
      for(let j=0;j<21;j++) {
        const y=random(.16,4.07),x=random(-37,-28)
        rod(q(x,y,1.51),q(x-random(4,17),y+.74,1.51),.052,j%3?bright:alt,0,3,light)
      }
    })
  }
  function lineSide(p,w,angle,index) {
    const len=w-1
    box(p,0,-.8,-3.97,len,.34,4.18,base,wall)
    for(const d of [-3.18,-4.76])box(p,0,-.46,d,len,.137,.14,steel,pale)
    for(let k=0;k<len;k++) box(p,k-len/2,-.54,-3.97,.24,.086,2.81,brass,base)
    if(index%3!==2){
      const n=floor(len/10.74)
      train(offset(p,-(n-1)*5.37,-.32,-3.97),n)
    }
    const bays=Math.ceil(w/9)
    for(let i=0;i<=bays;i++){
      const u=(i/bays-.5)*(w-1.42)
      const q=offset(p,u,0,-1.05)
      pedestal(q,7.63,.37)
      for(const s of [-1,1]) {
        rod(q(0,5.46,0),q(s*2.15,7.6,0),.107,steel,.075,4)
        jewel(q,s*.31,5.95,0,.08,.19,alt)
      }
      if(i%2===0)lamp(q,0,7.81,0,.88)
    }
    girder(offset(p,0,0,-1),w,7.51,.91,.39)
    box(p,0,8.48,-2.36,w,.19,4.43,wall,steel)
    rect(p,0,7.484,-.77,w,.046,bright)
    if(index===0||index===6){
      const center=p(-9,6.51,-12.56)
      const start=random(0,23)
      moving(center,angle,(g,t)=>{
        const travel=32*sin((t+start)*.123)
        g.position.set(center.x+cos(angle)*travel,center.y,center.z+sin(angle)*travel)
      },q=>train(q,2))
      girder(offset(p,0,0,-12.57),104,5.46,.92,2.56)
      for(const s of [-1,1]) box(p,0,6.42,-12.57+s*.77,105,.102,.136,steel)
    }
  }
  function signal(p) {
    pedestal(p,4.48,.42)
    box(p,0,4.48,0,.93,2.55,.67,black,steel)
    for(let i=0;i<3;i++){
      const y=4.94+i*.82
      ring(p,0,y,.362,.338,.338,brass,tau,12)
      ring(p,0,y,.378,.26,.26,i===2?tint(bright,2.2):0x412235,tau,14)
      box(p,0,y+.34,.23,.84,.075,.62,steel,base)
    }
    flare(p(0,6.55,.43),2,bright)
    lamp(p,0,7.06,0,.78,alt)
  }

  // Orchard of Glass. Curving trunks divide into sprays of crystal,
  // with cutout clusters of petals facing several different directions.
  function blossom(p,x,y,z,r,amount) {
    const center=p(x,y,z)
    for(let j=0;j<amount;j++){
      const a=j*2.4,t=random(-1,1),h=sqrt(1-t*t)*random(.46,1.01)
      const q=center.clone().add(v(cos(a)*r*h,t*.58*r,sin(a)*r*h))
      const k=random(.36,.79)*r,turn=random(0,PI)
      const edge=v(k*cos(turn),random(-.27,.33)*k,k*sin(turn))
      const rise=v(random(-.48,.48)*k,k*.79,random(-.61,.61)*k)
      q.y=max(q.y,3.51+rise.y+abs(edge.y))
      const a1=q.clone().sub(edge),a2=q.clone().add(edge)
      const bottom=tint(0xee659c,.42+t*.28),top=tint(pick([0xffc7ea,0xff8ade,0xe3bdff]),1.01+t*.32)
      detail.face(a1.clone().sub(rise),a2.clone().sub(rise),a2.add(rise),a1.add(rise),bottom,top)
    }
  }
  function tree(p,k,rich=true) {
    const q=offset(p,0,0,0,k)
    column(q,0,0,8,[[-8,.04],[-1.3,2.12,base,wall],[-.29,1.82,wall,pale],[0,0,0x48365d]])
    const trunk=[[0,-.23,0,1.06],[-.37,1.3,0,.66],[-.28,2.32,-.34,.51],[.44,3.43,-.27,.39],
      [.34,4.13,.14,.32],[.91,5.15,.22,.21],[.33,6.54,0,.139],[.66,7.56,0,.034]]
    strut(q,trunk,.25,0x563554,stone,8)
    strut(q,[[0,.46,.54],[-.18,1.55,.53],[.22,2.46,.04],[.58,3.32,.19],[.71,4.51,.43]],.028,alt,light,4)
    for(let j=0;j<5;j++){
      const a=tau*j/5
      rod(q(-.17,1.16,.13),q(1.63*cos(a),-.09,1.49*sin(a)),.346,0x503355,.04,5)
    }
    const count=rich?11:7
    for(let i=0;i<count;i++){
      const t=i/count,a=i*2.4+.68,b=4.3+t*3.79+random(-.28,.45)
      const u=(1-t)*4.37+.79,x=u*cos(a),z=u*sin(a)*.74
      const center=trunk[2+floor(3.8*t)]
      const end=[x,b,z,.022],fork=[x*.64,b-1.06,z*.67,.11]
      strut(q,[[...center.slice(0,3),.207],[x*.36,b-1.34,z*.23,.148],fork,end],.15,0x603157)
      rod(q(...fork),q(x+.76,b-.17,z-.52),.097,0x603157,.023,4)
      blossom(q,x,b,z,k*(rich?1.89:1.55),rich?22:14)
      if(i%3===0) {
        const h=random(.6,1.1)
        rod(q(...fork),q(fork[0],fork[1]-h,fork[2]),.014,gold,.013,4)
        jewel(q,fork[0],fork[1]-h-.24,fork[2],.109,.34,alt)
        flare(q(fork[0],fork[1]-h-.24,fork[2]),.86*k,alt,.83)
      }
    }
    flare(q(0,5,-.4),4.3*k,bright,.24)
    for(let i=-2;i<=2;i++) fragment(offset(q,i*.55,0,.47),random(.7,1.82),random(.17,.28),i*.25,true)
  }

  // A single landmark seen from below at Rose Steps, from the branches
  // on the way down from Wind Chimes and from behind at the Glasshouse.
  function heartwood(p) {
    const seed=rng(796)
    column(p,0,0,13,[[-54,.7],[-28,8,ink,base],[-15,5,base,wall],[-7,2.1,wall,pale]])
    for(let i=0;i<8;i++){
      const a=i*tau/8
      const q=(x,y,z)=>p(x*cos(a)-z*sin(a),y,x*sin(a)+z*cos(a))
      strut(q,[[0,-10,0,1.3],[6,-19,-2,.94],[8,-28,3,.6],[2,-43,4,.038]],1,wall,stone,7)
      strut(q,[[0,-9,0,.4],[7,-19,-2,.22],[8.6,-28,3,.14],[2,-43,4,.02]],1,alt,light)
    }
    for(const s of [-1,1]){
      const q=(x,y,z)=>p(x*s,y,z*s)
      const branch=[[0,-23,0,4],[-3,-15,-1,3],[6,-7,0,2.6],[9,0,2,2],[9,6,0,1.68],[15,11,-2,1.16],[25,14,0,.2]]
      strut(q,branch,1,0x602655,stone,10)
      for(const d of [-1,1]){
        strut(q,branch.map(([x,y,z,r])=>[x,y,z+r*d]),.13,alt,light)
        const fork=[[9,1,1,1.63],[18,6,6*d,1.1],[27,6,8*d,.72],[32,11,4*d,.13]]
        strut(q,fork,1,0x642357,stone,8)
        strut(q,fork.map(([x,y,z,r])=>[x,y,z+r]),.11,gold,light)
      }
      for(let j=0;j<20;j++){
        const x=seed(8,34),y=8+sin(x*.14)*5+seed(0,7),z=seed(-10,10)
        rod(q(x*.72,9,z*.5),q(x,y,z),.32,wall,.02)
        blossom(q,x,y,z,seed(4,8),29)
        const h=seed(6,23)
        rod(q(x,y,z),q(x,y-h,z),.047,gold)
        jewel(q,x,y-h-1,z,.41,1.36,j%3?bright:alt)
        flare(q(x,y-h-1,z),3.12,j%3?bright:alt,.73)
      }
    }
    moving(p(0,0,0),0,(g,t)=>{g.rotation.z=t*.075},q=>{
      ring(q,0,0,0,8.52,.23,tint(gold,2),tau,84)
      ring(q,0,0,0,7.97,.086,white,tau,84)
      for(let j=0;j<12;j++){
        const a=tau*j/12,r=j%2?7.56:5.82
        const at=(d,u,z=0)=>q(d*cos(a)-u*sin(a),d*sin(a)+u*cos(a),z)
        for(const s of [-1,1]){
          const lip=at(4.66,s*1.08)
          light.face(at(1,0),lip,at(4.62,0,s*.39),null,0xde1c58,bright)
          light.face(at(4.62,0,s*.39),lip,at(r,0),null,bright,white)
          rod(lip,at(r,0),.098,tint(gold,1.84),.03,4,light)
        }
        jewel(q,8.46*cos(a),8.46*sin(a),0,.31,.52,alt)
      }
    })
    jewel(p,0,0,0,1.61,3.54,tint(alt,2.3))
    for(const d of [-1,1])flare(p(0,0,d*1.55),6,alt,.76)
  }

  // The glasshouse is an open arcade. The descent from the chimes
  // begins level with the cupola and passes between the two east piers.
  function glasshouse(p) {
    const panes=new Batch()
    const circle=(a,h,r)=>p(r*cos(a),h,r*sin(a))
    for(let i=0;i<24;i++){
      const a=i*tau/24,b=a+tau/24
      const curve=(u,k)=>circle(u,14+16*sin(k),25*cos(k))
      for(let j=0;j<7;j++){
        const k=j*.194,l=k+.194
        const u=curve(a,k),w=curve(b,k),y=curve(b,l),z=curve(a,l)
        const hue=i%3===1?0x9086ff:alt
        panes.face(u,w,y,z,tint(hue,.56),j%2?bright:0x69daff)
        rod(u,z,i%3===0?.19:.076,i%3===0?gold:pale,.08,4,light)
        if(j%3===0)rod(u,w,.12,j?gold:brass,.12,4)
        if(j===0||j===6)rod(w,z,.061,pale,.063,4,light)
      }
      if(i%6===2||i%6===4){
        const x=25*cos(a),z=25*sin(a)
        column(p,x,z,8,[[-26,.12],[-3,1.87,base,wall],[1,1.25,wall,gold],[2,.89,brass,pale],
          [11,.68,base,wall],[13,1.72,wall,gold],[14,1.87,brass,pale],[17,0,wall,pale]])
        rod(circle(a,1,23.98),circle(a,13,24.34),.091,alt,.072,5,light)
      }
      if(i%6===0){
        for(const dir of [-1,1]){
          const arch=(u,h)=>circle(a+dir*u,14-h,25)
          rod(arch(.51,6.1),arch(.37,2.1),.31,brass,.26)
          rod(arch(.37,2.1),arch(0,0),.26,brass,.18)
          rod(arch(.5,7.1),arch(.37,2.1),.072,bright,.08,5,light)
        }
        jewel(p,25*cos(a),12,25*sin(a),.84,2.06,bright)
        flare(circle(a,11,25),4.1,bright,.55)
      }
    }
    column(p,0,0,12,[[29.32,5.47],[30,5.12,brass,gold],[32,3.8,wall,pale],[34,2,brass,gold],[43,0,wall,pale]])
    jewel(p,0,43,0,.79,2.81,alt)
    flare(p(0,43,0),6.1,alt,.91)
    panes.build(zone.group,new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.31,side:T.DoubleSide,depthWrite:false}),'Glasshouse')
  }

  // The market lights trace a catenary, not a row of level gates.
  function market(p,w) {
    for(const s of [-1,1]) {
      const q=offset(p,s*w,0,s*2.7)
      pedestal(q,12.5,.42)
      lamp(q,0,12.52,0,1.64)
    }
    const point=u=>p(u*w,8.52+3.68*u*u,2.7*u)
    for(let j=-7;j<7;j++){
      rod(point(j/7),point((j+1)/7),.059,brass)
      if(j%2)continue
      const {x,y,z}=point(j/7),q=frame(x,y,z),hue=j%4?0xff634f:alt
      column(q,0,0,7,[[-1.45,.19],[-1.24,.39,brass,gold],[-.67,.52,hue,tint(white,1.45)],[-.11,.34,white,hue],[0,.09,brass]],light)
      flare(q(0,-.8,0),2.57,hue,.94)
    }
  }

  // The Brass Meridian. The wheels have open spokes and independently
  // turning escapements, so a moving sky can be seen between the teeth.
  function wheel(p,r,teeth,hue=gold) {
    const q=offset(p,0,0,0,r)
    ring(q,0,0,0,.94,.17,brass,tau,teeth*2,stone)
    ring(q,0,0,.018,.92,.032,hue)
    ring(q,0,0,.018,.81,.019,hue)
    ring(q,0,0,0,.196,.09,brass,tau,16,stone)
    ring(q,0,0,.018,.151,.027,alt)
    for(let i=0;i<teeth;i++) {
      const t=tau*i/teeth
      const a=(x,y,z)=>q(x*cos(t)+y*sin(t),y*cos(t)-x*sin(t),z)
      rect(a,0,.924,.001,2.77/teeth,.103,hue,brass,stone)
      if(i%(teeth/6)===0) {
        rect(a,0,.162,.003,.084,.625,brass,hue,stone)
        rect(a,0,.224,.017,.016,.488,hue)
      }
    }
  }
  function timepiece(p,angle,r,animated) {
    const q=offset(p,0,0,0,r)
    ring(q,0,0,0,1.04,1.04,0x151227,tau,44)
    ring(q,0,0,.028,1.08,.111,brass,tau,48,stone)
    for(const rad of [1.046,.972,.704,.669,.341]) ring(q,0,0,.038,rad,.013,rad>.96?bright:gold,tau,48)
    for(let i=0;i<60;i++){
      const t=i*tau/60
      const a=(x,y,z)=>q(x*cos(t)+y*sin(t),y*cos(t)-x*sin(t),z)
      if(i%5===0) {
        const count=(i/5+2)%3+1
        for(let j=0;j<count;j++) rect(a,.034*(j-(count-1)*.5),.74,.043,.017,.158,white)
        rect(a,0,.739,.041,.045*count,.012,gold)
        rect(a,0,.895,.041,.045*count,.012,gold)
        rect(a,0,.43,.042,.016,.198,brass)
      }
      rect(a,0,.917,.039,i%5 ? .005 : .012,.037,gold)
    }
    const hands=f=>{
      rect(f,0,-.17,.102,.049,.76,bright)
      rect(f,0,-.121,.108,.014,.61,white)
      rect(f,-.318,0,.074,.84,.028,alt)
      ring(f,0,0,.14,.118,.118,gold,tau,12)
      ring(f,0,0,.155,.069,.069,white,tau,12)
    }
    if(animated) {
      const phase=p(0,0,0).x*.091
      moving(p(0,0,0),angle,(g,t)=>{g.rotation.z=-t*.17+phase},f=>hands(offset(f,0,0,0,r)))
    }else hands(q)
    flare(p(0,0,.4),r*.62,bright,.39)
  }
  function orrery(p,angle,h,mechanical=true) {
    pedestal(offset(p,0,0,-1.47),h-1,2.12)
    box(p,0,1,-1.7,2.93,h+4.4,1.53,base,wall)
    for(const side of [-1,1]) {
      const x=side*2.85
      column(p,x,-.85,8,[[-8,.96],[h*.6,.66,base,brass],[h+3.1,.42,brass,wall],[h+3.39,.69,gold],[h+7,0,base,gold]])
      rect(p,x,1.26,.084,.056,h*.42,bright)
      rod(p(x,h-2.1,.3),p(x,.62,.3),.045,brass)
      jewel(p,x,1,.3,.21,.76,alt)
    }
    timepiece(offset(p,0,h,.96),angle,3.54,mechanical)
    if(mechanical) {
      moving(p(-2.41,h-3.98,1.14),angle,(g,t)=>{g.rotation.z=t*.31},q=>wheel(q,1.91,24))
      moving(p(1.11,h-4.91,1.18),angle,(g,t)=>{g.rotation.z=-t*.22},q=>wheel(q,2.35,30))
    }else wheel(offset(p,1,h-4,1.18),2.27,24)
    ring(p,0,h,1.1,4.27,.065,gold)
    ring(p,0,h,1.1,4.58,.027,alt,PI)
    jewel(p,0,h+4.59,1.17,.37,.73,white)
  }

  // The Archive. Each shelf uses a single painted panel. Stone pilasters,
  // the leaded rose windows and the brass galleries stand proud of it.
  function rose(p,r) {
    const q=offset(p,0,0,0,r)
    ring(q,0,0,0,1,.99,0x1e3466)
    ring(q,0,0,.022,1.094,.12,pale,tau,32,stone)
    ring(q,0,0,.043,1,.028,bright)
    for(let j=0;j<12;j++){
      const t=j*tau/12
      const f=(x,y,z)=>q(x*cos(t)+y*sin(t),y*cos(t)-x*sin(t),z)
      light.face(f(0,.19,.038),f(.125,.67,.038),f(0,.904,.038),f(-.125,.67,.038),
        0x4f80ec,j%2?0xefe7ff:bright)
      ring(f,0,.648,.051,.172,.028,white,tau,12)
    }
    ring(q,0,0,.052,.23,.033,alt)
    ring(q,0,0,.061,.132,.132,white,tau,12)
    flare(q(0,0,.19),r*.98,bright,.42)
  }
  function stacks(p,width,h) {
    const cols=max(1,floor(width/4.7))
    const dx=width/cols
    box(p,0,-9,-1.04,width,9+h,1.9,wall,pale)
    for(let j=0;j<cols;j++){
      const x=dx*(j-(cols-1)/2),w=dx*.42
      for(let y=.46;y<h-5.9;y+=3.65) {
        const top=min(y+3.59,h-3.77)
        const flipped=(j+floor(y))%2===0
        const hue=[0x897fb8,0xb88d80,0x808bb3][(j+floor(y))%3]
        detail.face(p(x-w,y,.012),p(x+w,y,.012),p(x+w,top,.012),p(x-w,top,.012),
          hue,0xffd4ba,flipped?[1,0,0,1]:[0,0,1,1])
        box(p,x,y-.22,.21,dx-.11,.22,.52,wall,pale)
        rect(p,x,y-.13,.477,dx-.11,.024,gold)
        if((j+floor(y))%3===0)lamp(p,x+w*.79,y,.396,.82)
      }
      ring(p,x,h-3.09,.035,w,.165,pale,PI,18,stone)
      rose(offset(p,x,h-3.14,.11),min(1.42,w*.78))
    }
    for(let j=0;j<=cols;j++) {
      const x=dx*j-width*.5
      column(p,x,.15,6,[[-7,.43],[.38,.49,wall,pale],[.63,.32,brass,gold],[h-.51,.29,pale,wall],
        [h,.55,wall,pale],[h+.25,.45,gold],[h+2.9,0,wall,pale]])
      rect(p,x,1,.492,.052,h-1.6,bright)
    }
    box(p,0,h-.3,.06,width,.31,.74,wall,white)
    rect(p,0,h-.11,.437,width,.072,alt)
  }
  function cathedral(p,w) {
    const half=w*.5,h=half+4.1
    for(const side of [-1,1]){
      const q=offset(p,side*half,0,0)
      pedestal(q,7.43,.64)
      const curve=[]
      for(let j=0;j<=9;j++){
        const t=j/9
        curve.push([side*half*(1-t*t),6.53+t*(h-5.66),0])
      }
      strut(p,curve,.27,pale,stone,6)
      strut(p,curve.map(([x,y])=>[x,y-.43,.12]),.049,bright,light,4)
      jewel(q,0,8.35,0,.23,1.21,alt)
    }
    rose(offset(p,0,h+.43,0),1.25)
  }

  // The Hollow Sun. Buttresses split along incandescent seams, and shards
  // float just clear of their sockets in the broken curtain wall.
  function keep(p,h,angle,animated=false) {
    fragment(p,h,2.2,-1.48)
    for(const dir of [-1,1]){
      fragment(offset(p,dir*2.12,0,-1),h*.78,1.38,dir*1.76)
      const x=dir*1.34
      strut(p,[[x*1.42,-.45,1.06],[x*1.31,h*.4,1.48],[x*.61,h*.57,1.33],[x*1.81,h*.82,.79]],.074,bright,light,4)
      flare(p(x*1.29,h*.4,1.47),2.61,bright,.48)
      rod(p(x*2.68,-8,-.52),p(x*3.47,h*1.49,-.52),.084,bright,.011,4,light)
    }
    const sy=h*.41
    ring(p,0,sy,2.21,2.53,2.53,black)
    ring(p,0,sy,2.24,2.62,.127,tint(bright,2.7))
    ring(p,0,sy,2.24,2.9,.034,alt)
    flare(p(0,sy-2.47,2.36),1.72,bright)
    if(animated) {
      moving(p(0,sy,2.25),angle,(g,t)=>{g.rotation.z=t*.117},q=>{
        for(let i=0;i<15;i++) {
          const u=tau*i/15,k=random(.52,1.71)
          const b=(d,a)=>q(d*cos(u+a),d*sin(u+a),0)
          stone.face(b(2.84,-.095),b(3.21,.04),b(3.32+k,.13),null,wall,pale)
          light.face(b(2.82,-.036),b(3.24,.04),b(3.22+k,.136),null,bright,alt)
        }
      })
    }
  }

  // Keep the entire walkable rectangle clear, including the landings
  // where bridges turn and the gaps into the hidden staircase.
  function free(t,point,rx,rz) {
    if(map.rail.clearance.some(q=>abs(q.x-point.x)<rx+5&&abs(q.z-point.z)<rz+5))return false
    return !tiles.some(other=>other!==t &&
      abs(other.x-point.x)<rx+other.w*.5+.32 &&
      abs(other.z-point.z)<rz+other.d*.5+.32)
  }
  function platform(t) {
    const {x,z,w,d,y,kind}=t
    const p=onDeck(t,frame(x,y,z)),u=w*.5,h=d*.5
    const data={r:w,g:d,b:kind==='court'?0:kind==='bridge'?1:kind==='perch'?3:2}
    decks.face(p(-u,0,h),p(u,0,h),p(u,0,-h),p(-u,0,-h),data)
    const bridge=kind==='bridge',step=kind==='step'||kind==='perch'
    const depth=bridge?1.18:step?1.71:3.37
    box(p,0,-depth,0,w,depth-.075,d,base,wall)
    box(p,0,-.214,0,w+.047,.206,d+.047,wall,pale)
    box(p,0,-.332,0,w+.055,.081,d+.055,step?0xffbe53:bright,bright,light)
    box(p,0,-.62,0,w+.09,.118,d+.09,brass,pale)
    if(bridge) {
      const along=w>d,span=max(w,d),width=min(w,d)
      const q=onDeck(t,frame(x,y,z,along?0:PI*.5))
      girder(q,span,-2.16,.93,.29)
      for(let j=0;j<span/22;j++){
        const a=(j+.5)/Math.ceil(span/22)-.5
        column(q,a*span,0,6,[[-20,.56],[-3.4,.74,base,wall],[-1.2,width*.31,wall,pale]])
      }
    } else {
      box(p,0,-depth-.25,0,w*.96,.3,d*.96,brass,base)
      column(p,0,0,8,[[-depth-min(w,d)*.58,.2],[-depth,min(w,d)*.5,ink,wall]])
      if(kind==='perch'){
        const q=frame(x,y,z,-t.yaw)
        // Keep the entire front and sides unobstructed for jumping back.
        for(const s of [-1,1]){
          const x=s*(u-.32)
          lamp(q,x,.075,-h+.43,1.53,gold)
          for(const d of [-1,1]){
            const pos=q(x,-.61,d*(h-.32))
            jewel(q,x,-.61,d*(h-.32),.29,.87,gold)
            flare(pos,2.2,gold,.75)
          }
        }
        for(let i=0;i<4;i++){
          const side=frame(x,y,z,i*PI*.5)
          rect(side,0,-.96,h+.02,w,.087,gold,white)
          for(const s of [-1,1])rod(side(s*u,-1.7,h),side(0,-4.65,.3),.17,brass,.05,5,light)
        }
      }else if(step){
        for(const s of [-1,1]) {
          jewel(p,s*u,-.56,h,.082,.362,alt)
          flare(p(s*u,-.3,h),.86,alt,.39)
        }
      }
    }
  }
  function rim(p,len) {
    const w=len-.16
    box(p,0,-.24,-.26,w,.47,.44,base,wall)
    rect(p,0,.085,-.033,w,.056,id===4?alt:bright)
    const n=max(1,Math.round(len/2.5))
    for(let i=0;i<n;i++){
      const x=w*((i+.5)/n-.5)
      if(id===2) {
        const h=random(.39,1.02)
        fragment(offset(p,x,0,-.51),h,.163,random(-.31,.31),true)
        if(random()>.61)flare(p(x,.43,-.53),.88,bright,.38)
      } else {
        box(p,x,.17,-.28,.157,.63,.183,wall,pale)
        jewel(p,x,.91,-.28,.069,.17,id===5?bright:alt)
      }
    }
    if(id!==2)box(p,0,.72,-.29,w,.083,.15,base,id===5?wall:gold)
  }
  function bridgePortal(p,w) {
    if(id===1){
      for(const s of [-1,1]){
        const x=s*(w*.5+.63),q=offset(p,x,0,0)
        pedestal(q,8.41,.42)
        rod(q(0,5.92,0),q(-s*2.15,8.29,0),.098,steel)
        lamp(q,0,8.98,0,1.22)
      }
      girder(p,w+2.33,8.28,.77,.39)
      box(p,0,8.14,0,w+2,.067,.37,bright,bright,light)
      timepiece(offset(p,0,8.52,.38),0,1.13,false)
    }
    if(id===4)cathedral(p,w+1.83)
  }
  // Under the flood. A glass pressure tube, with two banks of fish
  // sweeping past the outer ribs and a third shoal cresting the vault.
  function aquarium(p,r,length) {
    const glass=new Batch(),ribs=5,depth=length/ribs
    const arc=(a,z)=>p(r*cos(a),3+r*sin(a),z)
    for(let i=0;i<20;i++) {
      const t=i*PI/20,u=(i+1)*PI/20
      glass.face(arc(t,-length/2),arc(u,-length/2),arc(u,length/2),arc(t,length/2),0x38bfff)
      if(i%5===0)rod(arc(t,-length/2),arc(t,length/2),.08,steel)
    }
    for(const s of [-1,1]) {
      const x=r*s
      glass.face(p(x,0,-length/2),p(x,3,-length/2),p(x,3,length/2),p(x,0,length/2),0x49eaff)
      box(p,x,3,0,.24,.21,length,brass,gold)
      box(p,x,.75,0,.26,.04,length,bright,white,light)
    }
    glass.build(zone.group,new T.ShaderMaterial({
      depthWrite:false,transparent:true,side:T.DoubleSide,
      uniforms:{clock:time},
      vertexShader:`
        varying vec3 pos;
        void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader:`
        varying vec3 pos;
        uniform float clock;
        void main(){
          float t=clock*.56;
          vec2 uv=vec2(pos.z,pos.x+pos.y*.91);
          vec2 a=uv*.67+vec2(t*.3,t*.1);
          float d=cos(a.x*3.+sin(a.y*3.+t))+.75*sin(a.y*2.+cos(a.x*3.-t));
          float caustic=pow(1.-min(1.,abs(d)),5.);
          float rim=pow(.5+.5*cos(a.x*1.63+t+.64*sin(a.y*.75)),6.);
          vec3 c=vec3(.008,.22,.52)+vec3(.23,1.,.96)*(caustic*.29+rim*.22);
          gl_FragColor=vec4(c,.32+.1*rim+.07*caustic);
          #include <colorspace_fragment>
        }`
    }),'Tidal glass')
    for(let i=0;i<=ribs;i++){
      const z=length/2-depth*i
      for(const s of [-1,1]){
        pedestal(offset(p,r*s,0,z),3.22,.47)
        rod(p(r*s,3,z),p(r*s,4,z),.14,gold)
        lamp(p,(r-.38)*s,2.38,z,1.4,bright)
      }
      for(const dz of [-.24,.24])ring(p,0,3,z+dz,r+.12,.35,brass,PI,28,stone)
      ring(p,0,3,z,r-.26,.076,i%2?bright:white,PI,28)
      for(let j=0;j<20;j++){
        const a=j*PI/20,b=(j+1)*PI/20
        stone.face(arc(a,z-.24),arc(b,z-.24),arc(b,z+.24),arc(a,z+.24),wall,pale)
      }
    }
    const scatter=rng(878)
    for(const s of [-1,0,1]){
      const center=p(s*(r+3),s?3.73:r+4.9,0)
      moving(center,0,(g,t)=>{
        g.position.z=center.z+sin(t*.19+s*.7)*8
        g.position.y=center.y+sin(t*.6+s)*.45
        if(!s)g.position.x=sin(t*.4)*5
      },q=>{
        for(let i=0;i<68;i++){
          const a=scatter(-1,1),y=scatter(-2.2,2.4),z=scatter(-length*.39,length*.39)
          const scale=scatter(.4,1.25),tail=s||1
          const body=(u,h,k=0)=>s?q(a*1.52+k*scale,y+scale*h,z+tail*scale*u):q(y*2.7+u*scale,a+k,z+h*scale)
          const hue=i%6===0?alt:bright
          light.face(body(-.69,0),body(-.04,-.23),body(.57,0),body(0,.27),tint(hue,.54),white)
          light.face(body(.49,0),body(.92,-.27),body(.804,0),body(.92,.24),hue,pale)
          light.face(body(-.17,.029,.012),body(.31,.03,.012),body(.53,.34,.012),null,0x3371a6,hue)
        }
      })
    }
  }

  // The orchard's fruit glows in the throat of each pendant flower.
  // Cupped petals are folded around a central vein and edged in light.
  function arbor(p,r,length){
    const sample=rng(311)
    function orchid(q,k){
      for(let i=0;i<11;i++){
        const angle=tau*i/11
        const part=(x,h,d)=>q(k*(d*cos(angle)-x*sin(angle)),k*h,k*(d*sin(angle)+x*cos(angle)))
        const size=i%2?.79:1
        const root=part(0,0,0),valley=part(0,-.64,1.32*size),tip=part(0,-.22,2.78*size)
        for(const s of [-1,1]){
          const rim=part(s*.59,.086,1.62*size)
          light.face(root,rim,valley,null,0x96368c,0xff88a7)
          light.face(valley,rim,tip,null,0xff699e,0xffe6f4)
          rod(rim,tip,.024,pale,.011,3,light)
        }
      }
      jewel(q,0,-.63*k,0,.41*k,k,alt)
      flare(q(0,-.99*k,0),1.56*k,alt,.63)
    }
    for(let j=0;j<=3;j++){
      const z=(.5-j/3)*length
      for(const s of [-1,1]){
        const b=(u,h,d)=>p(s*(r+.61-u),h*(1+j*.21),z+d+s*sin(j)*4)
        const t=[[0,-5,0,1.34],[0,2,0,.89],[-.73,4,.63,.66],[0,6.1,.69,.52],[2,8,0,.44],[4,9.5,0,.14]]
        strut(b,t,.61,0x573050,stone,8)
        strut(b,t.slice(1).map(([x,y,d])=>[x+.24,y,d+.34]),.048,alt,light)
        for(let i=0;i<5;i++){
          const x=sample(-1.78,3.34),y=8+x*.4+sample(-.3,.3),d=sample(-3.7,3.7)
          rod(b(0,6.1,.69),b(x,y,d),.24,wall,.034,5)
          blossom(b,x,y,d,sample(1.7,2.97),25)
        }
        for(let m=0;m<8;m++){
          const h=sample(3.13,7.67),x=sample(-1,.74),d=sample(-3,3)
          rod(b(x,8.35,d),b(x,h,d),.019,gold)
          jewel(b,x,h-.39,d,.13,.52,m%2?pale:alt)
          flare(b(x,h-.41,d),.83,m%2?bright:alt,.52)
        }
        orchid(offset(b,.55,6.63,2.37),.81)
      }
    }
  }

  // The pendulums share a single sightline down the crossing. Even at
  // the bottom of their swing the jeweled weights clear a double jump.
  function escapement(p,r,length){
    for(let i=0;i<5;i++){
      const z=length*(.5-i*.25),q=offset(p,0,0,z)
      for(const s of [-1,1]) {
        const x=s*(r+1.12)
        pedestal(offset(q,x,0,0),19,1.26)
        box(q,x,2,0,1.73,16,1.66,base,brass)
        rect(q,x,2,.847,.068,15,alt)
        rod(q(x,8,0),q(0,17,0),.37,brass)
        const gear=offset(q,x+s*2.33,6.67,1.01)
        if(i%2)wheel(gear,4.4,36)
        else timepiece(gear,0,3.26,false)
      }
      girder(q,2*r+4,16,1.03,1.5)
      wheel(offset(q,0,19,-1.71),6,36)
      if(i===2)timepiece(offset(q,0,16.3,-1.27),0,6.42,true)
      moving(q(0,16.6,1.1),0,(g,t)=>{g.rotation.z=.87*sin(t*1.6+i*2.08)},f=>{
        for(const s of [-1,1])rod(f(s*.22,0,0),f(s*.16,-6.5,0),.078,gold)
        rect(f,0,-6,0,.063,6,alt)
        ring(f,0,-6.64,0,1.39,.31,gold)
        ring(f,0,-6.64,0,1.06,.08,alt)
        ring(f,0,-6.64,0,1.52,.04,white)
        jewel(f,0,-6.64,0,.51,1.19,bright)
        flare(f(0,-6.64,0),1.64,bright,.42)
      })
    }
  }

  // Stacks on both sides, a vaulted roof of crossing ribs and a flock
  // of open books suspended in the nave.
  function nave(p,r,length){
    for(const s of [-1,1]) {
      const shelf=(u,h,d)=>p(s*(r+1.21-d),h,s*u)
      stacks(shelf,length,14.4)
      box(shelf,0,7.27,.1,length,.31,2,brass,gold)
      box(shelf,0,7.64,.1,length,.044,2.1,alt,white,light)
    }
    const width=length/6
    for(let i=0;i<=6;i++){
      const z=length/2-i*width
      cathedral(offset(p,0,0,z),r*2)
      if(i===6)break
      for(const s of [-1,1]){
        const a=p(s*r,8.05,z),b=p(s*r,8.05,z-width)
        const c=p(0,12.41,z-width),d=p(0,12.41,z)
        stone.face(a,b,c,d,base,wall)
        for(const end of [-1,1]){
          const tip=z-width/2
          strut(p,[[s*r,6.96,tip+end*width/2],[s*r*.72,9.044,tip+end*width*.36],[0,11.74,tip]],.15,brass)
        }
      }
      rod(p(0,11.83,z-width/2),p(0,8.91,z-width/2),.04,brass)
      lamp(p,0,8.12,z-width/2,1.82)
    }
    const center=p(0,0,0)
    moving(center,0,(g,t)=>{g.position.y=center.y+.35*sin(t*.71)},q=>{
      for(let i=0;i<21;i++){
        const z=length*(.5-i/21),x=(r+.44)*(i%2?1:-1),h=4.2+1.12*sin(i*1.17)+p(0,0,z).y-center.y
        const b=(u,y,v)=>q(x+u*cos(i)-v*sin(i),h+y+u*.36*sin(i),z+u*sin(i)+v*cos(i))
        for(const s of [-1,1]){
          for(let j=0;j<3;j++){
            const edge=j*.19+.16
            light.face(b(0,0,-.44),b(0,0,.44),b(s*.67,edge,.44),b(s*.67,edge,-.44),j?alt:0x67355a,j?pale:0x97587b)
          }
        }
        flare(b(0,.2,0),.94,alt,.43)
      }
    })
  }

  // Two ranks of wardens hold up a fractured halo at the end of the line.
  function procession(p,r,length){
    for(let i=0;i<6;i++)for(const s of [-1,1]){
      const z=length*(.5-i/5)
      const q=(x,y,d)=>p(s*(r+2.03-x+.28*d),y,z+.28*x+d)
      const ash=0x291931
      column(q,0,0,9,[[-12,2.91],[0,2.42,ink,wall],[.31,2.42,brass,gold],
        [.42,1.86,base,ash],[4,1.01,ash,base],[6.36,1.93,base,wall],[6.87,1.17,wall,ash],
        [7.6,1.08,ash,base],[8.93,0,wall,pale]])
      for(const d of [-1,1]){
        const arm=[[.01,6.03,d*1.82,.81],[1.14,4.52,d*1.25,.48],[1.57,5.18,d*.23,.37]]
        strut(q,arm,.5,ash,stone,7)
        rod(q(.95,7.61,d*.67),q(1.1,7.3,d*.14),.054,alt,.014,4,light)
        strut(q,[[1.6,6.15,d],[1.19,3.8,d*.5],[1.89,.43,d*1.06]],.04,bright,light)
      }
      ring(q,0,8,-1.35,1.77,.062,bright)
      ring(q,0,8,-1.35,1.52,.106,alt)
      rod(q(1.74,1.04,0),q(1.74,8.43,0),.09,brass)
      jewel(q,1.74,1.28,0,.27,1.04,alt)
      jewel(q,1.74,7.71,0,.38,1.38,bright)
      flare(q(1.74,7.72,0),2.52,bright,.82)
      flare(q(1.74,1.67,0),1.54,alt,.6)
      const tip=p(s*.16,10.4,z)
      rod(q(-1.6,-2,0),q(-2.26,14.98,0),1.37,black,.19,7,stone,wall)
      rod(q(-2,14.34,0),tip,1,wall,.13,6,stone,pale)
      rod(q(-1.5,13.07,0),tip,.094,bright,.017,4,light)
    }
    const eclipse=offset(p,0,14.31,-length*.29)
    ring(eclipse,0,0,0,5.59,5.59,black)
    ring(eclipse,0,0,.06,5.74,.19,tint(alt,2.87))
    ring(eclipse,0,0,.08,6.05,.05,bright)
    moving(eclipse(0,0,.12),0,(g,t)=>{g.rotation.z=t*.096},q=>{
      for(let i=0;i<88;i++){
        const a=i*tau/88,dir=(d,f)=>q(d*cos(a+f),d*sin(a+f),0)
        light.face(dir(5.72,-.028),dir(5.72,.028),dir(6.31+sin(i*1.71)*.4,.15),null,alt,bright)
        if(i%12===0)flare(dir(5.69,0),1.68,alt,.82)
      }
    })
  }

  function takeoff(q,width){
    // Two floor chevrons and a trail of fireflies describe the double
    // jump across the gap. These have no collision or required pickups.
    const arrows=new Batch()
    for(const s of [-1,1]){
      lamp(q,s*(width/2-.14),0,-.21,1.18,gold)
      for(const z of [.32,1.14]){
        arrows.face(q(0,.026,z),q(s*1.04,.026,z+.61),q(s*1.04,.026,z+.94),q(0,.026,z+.33),tint(white,1.42),gold)
      }
      for(let j=0;j<7;j++){
        const t=j/6,x=s*(.88+.46*t),y=.26+2.35*t+3.26*t*(1-t),z=-.17-2.85*t
        jewel(q,x,y,z,.067,.137,gold)
        flare(q(x,y,z),.56,gold,.48)
      }
    }
    // The marker is flush with the ground, so don't fade it as the chase
    // camera moves close to it like the surrounding architecture.
    arrows.build(zone.group,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),'Double jump')
  }
  function causeway(t) {
    const side=t.w>t.d,w=min(t.w,t.d),d=max(t.w,t.d)
    const angle=side?PI*.5:0
    const p=onDeck(t,frame(t.x,t.y,t.z,angle)),n=railingBays(d)
    const entrance=t.from?.index===0&&t.to?.index===1
    if(id===1&&entrance){
      aquarium(offset(p,0,0,d*.21),w*.5+.86,d*.43)
      nightTrain(p(0,8.52,-d*.24),angle)
    }else if(entrance)[null,null,arbor,escapement,nave,procession][id](p,w*.5+.86,d-12)
    if(id===1&&t.to.index===6) nightTrain(p(0,12,0),angle+PI)
    for(const dir of [-1,1]) {
      const a=angle+dir*PI*.5
      for(let j=0;j<n;j++){
        const u=(j+.5)/n-.5
        const base=p(dir*w*.5,0,u*d)
        const q=onDeck(t,frame(base.x,t.y,base.z,a))
        const spans=d/n
        if(t===map.perch.bridge&&hypot(base.x-map.perch.approach.x,base.z-map.perch.approach.z)<1.5){
          takeoff(q,spans)
          continue
        }
        if(!free(t,q(0,0,-.47),side?spans*.43:.26,side ? .26 : spans*.43))continue
        rim(q,spans)
        if(j%3===0)lamp(q,0,.76,-.38,1.17,id===5?bright:alt)
        if(entrance||j%3!==(dir>0?1:2))continue
        const deep=q(0,0,-5.22)
        if(!free(t,deep,5,5))continue
        if(id===1) {
          if(j%2===0)signal(offset(q,0,0,-1.23))
          else pinnacle(offset(q,0,0,-7.42),random(5,14),3.7)
        }
        if(id===2) tree(offset(q,0,-.21,-4.07),random(.84,1.28),false)
        if(id===3) {
          const y=random(3,8.5),r=random(3,4.63)
          pedestal(offset(q,0,0,-3.69),y,.89)
          if(j===1) {
            moving(q(0,y,-2.52),a,(g,t)=>{g.rotation.z=dir*.22*t},m=>wheel(m,r,24))
          }else wheel(offset(q,0,y,-2.52),r,18)
        }
        if(id===4)stacks(offset(q,0,0,-2.48),8,random(9,16))
        if(id===5){
          fragment(offset(q,0,0,-3),random(8,21),1.41,random(-3.1,3.1))
          fragment(offset(q,3,-.4,-1.77),random(2.4,6),.86,1)
          rod(q(2,-11,-4),q(-1,34,-4),.072,bright,.006,3,light)
        }
      }
    }
    if(id===1&&t.to.index===3){
      for(const s of [-1,0,1])market(offset(p,0,0,s*d*.34),w*.5+.73)
    }else if(!entrance&&(id===1||id===4)&&w>6) {
      const count=d>66?3:2
      for(let j=0;j<count;j++){
        const u=(d-11)*(j/(count-1)-.5)
        bridgePortal(offset(p,0,0,u),w)
      }
    }
  }
  function plaza(t) {
    const {x,y,z,w,d}=t, main=t.kind==='court'
    for(let face=0;face<4;face++){
      const a=face*PI*.5,len=face%2?d:w,r=(face%2?w:d)*.5
      const p=frame(x+r*sin(a),y,z-r*cos(a),a)
      const room=(u,span,depth)=>{
        const pt=p(u,0,-depth*.5)
        return free(t,pt,face%2?depth*.5:span*.5,face%2?span*.5:depth*.5)
      }
      const sides=Math.ceil(len/4.55)
      for(let j=0;j<sides;j++){
        const u=((j+.5)/sides-.5)*len
        if(!room(u,len/sides,5.5))continue
        const q=offset(p,u,0,0)
        rim(q,len/sides)
        if(j%2===0) lamp(q,0,.5,-.35,1.36,id===5?bright:alt)
      }
      if(!main) {
        if(room(0,3.48,4.3)) {
          if(id===2)tree(offset(p,0,0,-3.85),.71,false)
          else if(id===5)fragment(offset(p,0,0,-2.44),5.24,1.2,1.76)
          else pedestal(offset(p,0,0,-1.36),4.32,.56)
        }
        continue
      }
      if(id===1 && face%2===1 && room(0,len-1,15)) {
        lineSide(p,len,a,t.index+face)
        continue
      }
      if(id===4 && face%2===1 && room(0,len-1,4.2)) {
        stacks(offset(p,0,0,-1.4),len-1,random(12,21))
        continue
      }
      const slots=len<35?3:4
      for(let j=0;j<slots;j++) {
        if(id===2&&((t.index===1&&face===0)||(t.index===4&&face===2))&&(j===1||j===2))continue
        let u=len*((j+.5)/slots-.5)
        if(face===0 && len===30)u+=Math.sign(u)*1.69
        const q=offset(p,u,0,-3.42)
        const freeBay=room(u,len/slots*.702,7.3)
        if(!freeBay)continue
        const feature=face===0 || j===1
        switch(id) {
          case 1:
            if(t.index===0 && face===0 && j===0) {
              locomotive(q)
              pinnacle(offset(q,-2.72,0,-5),12.8,3.21)
            } else if(feature) {
              signal(offset(q,-1.57,0,1.86))
              pinnacle(offset(q,1.76,0,-1.77),random(11,21),3.13)
              if(j%2===0)timepiece(offset(q,1.77,6.17,.029),a,1.83,false)
            }else pinnacle(q,random(8,21),3.1)
            break
          case 2:
            if(feature || j%2===0)tree(q,random(1.03,1.39),true)
            else for(let k=-2;k<=2;k++)fragment(offset(q,k*1.41,0,random(-2,1.2)),random(3.1,9.3),.87,k*.83,true)
            break
          case 3:
            if(feature)orrery(q,a,random(6.7,9.86),face===0||j===1)
            else pinnacle(q,random(9,23),4.89)
            break
          case 4:
            stacks(q,face===0 && len===30 ? 6.43 : len/slots-.39,random(12,22))
            break
          case 5:
            if(feature)keep(q,random(13,20),a,face===0)
            else fragment(q,random(9,24),2.71,random(-3,3))
            break
        }
      }
    }
  }

  // Distant fragments belong to the nearest court and disappear in fog
  // before their chunk is culled. No scatter is placed over another path.
  function skyline(t) {
    for(let j=0;j<18;j++){
      const a=tau*(j+random(-.27,.27))/18
      const dist=random(38,72), x=t.x+sin(a)*dist,z=t.z-cos(a)*dist
      if(id===2&&abs(x)<26&&abs(z+149)<30)continue
      if(id===1&&(abs(z+59)<7||abs(z+332)<7))continue
      if(!free(t,v(x,0,z),8,8))continue
      const p=frame(x,random(-12,.32)+t.y*random(.34,.98),z,a)
      const h=random(14,36)
      if(id===2) {
        fragment(p,h,random(2.2,5.7),random(-3,3),true)
        if(j%4===0)tree(offset(p,-3,h*.74,0),1.46,false)
      } else if(id===5) {
        fragment(p,h*1.29,random(2.43,5.4),random(-5,5))
        pinnacle(offset(p,3.87,0,-5.1),h*.87,5.9)
      } else {
        pinnacle(p,h,random(4,8))
        if(id===3 && j%2===0)wheel(offset(p,1,h*.68,4.3),random(4,8),24)
      }
    }
  }

  tiles.forEach(t=>{
    begin()
    const group=new T.Group()
    group.name=t.name||t.kind
    owned.add(group)
    zone={x:t.x,z:t.z,group,motion:[],radius:hypot(t.w,t.d)*.5+(t.kind==='court'?48:0)}
    zones.push(zone)
    platform(t)
    if(t.kind==='bridge')causeway(t)
    else if(t.kind==='court'||t.kind==='isle')plaza(t)
    if(t.kind==='court')skyline(t)
    if(id===2&&t.index===1)heartwood(frame(0,30,-149))
    if(id===2&&t.index===4)glasshouse(frame(t.x,t.y,t.z))
    bake(group)
  })
  const animateRail=makeRail(owned,map)
  decks.build(owned,surfaces.ground,'Inlaid paving')

  return {
    fog:new T.FogExp2(P.fog,P.density),
    update(t,camera,run) {
      animateRail(run)
      time.value=t
      sky(camera)
      for(const part of zones) {
        part.group.visible=hypot(camera.position.x-part.x,camera.position.z-part.z)<part.radius+138
        if(part.group.visible)for(const tick of part.motion)tick(t)
      }
    },
    dispose() {
      owned.removeFromParent()
      const materials=new Set(Object.values(surfaces).filter(Boolean))
      owned.traverse(obj=>{
        if(obj.geometry)obj.geometry.dispose()
        if(obj.material)materials.add(obj.material)
      })
      for(const mat of materials)mat.dispose()
      for(const tex of textures)tex.dispose()
    }
  }
}
