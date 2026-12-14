import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

export function pavement(scene,map) {
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.NoColorSpace
  // One contiguous mirror for the plaza and streets. A second Reflector
  // would render the whole city again, including the first mirror.
  const perimeter=new T.Shape()
  const a=Math.acos(3.1/21)
  perimeter.absarc(0,0,21,-a,Math.PI+a)
  for(const [x,z] of [[-3.1,30],[-18,30],[-18,110],[18,110],[18,30],[3.1,30]])
    perimeter.lineTo(x,-z)
  perimeter.closePath()
  const wet=new Reflector(new T.ShapeGeometry(perimeter,90),{
    multisample:0,textureWidth:Math.min(innerWidth,1024),textureHeight:Math.min(innerHeight,640),clipBias:.001,
    shader:{
      uniforms:{ ...Reflector.ReflectorShader.uniforms,rock:{value:null},clock:{value:0},eclipse:{value:false} },
      vertexShader:`
      uniform mat4 textureMatrix;
      varying vec4 projected;
      varying vec2 world;
      void main(){
        projected=textureMatrix*vec4(position,1.);
        world=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader:`
      varying vec4 projected;
      varying vec2 world;
      uniform sampler2D rock,tDiffuse;
      uniform bool eclipse;
      uniform float clock;
      vec2 hash(vec2 p){
        return fract(sin(vec2(dot(p,vec2(13.71,41.34)),dot(p,vec2(31.52,49.29))))*14758.);
      }
      void main(){
        if(eclipse && world.y < -20. && dot(world,world)>441.)discard;
        vec2 uv=world*.123;
        vec2 proj=projected.xy/projected.w;
        vec2 noise=vec2(texture2D(rock,uv).r,texture2D(rock,uv.yx+.38).b);
        float wetness=smoothstep(.15,.43,texture2D(rock,uv*.45).g*.75+noise.y*.25);
        vec2 p=world*2.7;
        vec2 rand=hash(floor(p));
        float age=fract(clock*1.72+rand.x*48.);
        vec2 dp=fract(p)-.5-(rand-.5)*.51;
        float hit=length(dp)-age*.29;
        float ripple=sin(hit*80.)*max(0.,1.-abs(hit)*16.)*(1.-age)*step(.71,rand.y);
        vec2 grout=abs(fract(world*vec2(.52,.9)+.5)-.5);
        float tile=1.-smoothstep(.002,.006,min(grout.x,grout.y));
        float streak=(noise.y-.27)*(.27-.206*wetness);
        proj+=vec2((noise.x-.28)*.023,streak+.02*ripple)+tile*.004;
        vec2 d=vec2(.0003,.0025+.007*(1.-wetness));
        vec3 refl=texture2D(tDiffuse,proj).rgb*.4;
        refl+=.2*(texture2D(tDiffuse,proj+d).rgb+texture2D(tDiffuse,proj-d).rgb);
        refl+=.1*(texture2D(tDiffuse,proj+d*2.).rgb+texture2D(tDiffuse,proj-d*2.).rgb);
        float fresnel=1.-cameraPosition.y/max(.1,distance(cameraPosition,vec3(world.x,0.,-world.y)));
        float width=world.y< -20.?2.52:4.96;
        float lines=1.-smoothstep(.003,.02,abs(abs(world.x)-width));
        if(world.y< -30.)lines*=.34;
        vec3 col=vec3(.032,.048,.084)*pow(noise.x,1.35);
        col+=min(refl,vec3(3.))*(.13+.47*wetness)*(.36+.92*fresnel);
        col+=vec3(.08,.14,.18)*abs(ripple)*wetness;
        col+=vec3(.16,.18,.22)*lines;
        col*=1.-.6*tile;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
    }
  })
  wet.material.uniforms.rock.value=map
  wet.rotation.x=-Math.PI*.5;scene.add(wet)
  const data=[],lengths=[]
  for(let i=0;i<4700;i++){
    const x=(Math.random()-.5)*40,y=Math.random()*17,z=(Math.random()-.5)*40
    const l=.075+Math.random()*.27
    data.push(x,y,z,x,y,z)
    lengths.push(0,l)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('streak',new T.Float32BufferAttribute(lengths,1))
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3))
  const rain=new T.LineSegments(geo,new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{clock:{value:0}},
    vertexShader:`
    uniform float clock;
    attribute float streak;
    varying float alpha;
    void main(){
      vec3 p=position;
      p.y=mod(p.y-clock*12.,17.);
      p.x=mod(p.x+clock*1.1-cameraPosition.x+20.,40.)-20.+cameraPosition.x;
      p.z=mod(p.z-cameraPosition.z+20.,40.)-20.+cameraPosition.z;
      p.xy+=vec2(.091,-1.)*streak;
      float d=distance(cameraPosition,p);
      alpha=smoothstep(1.,5.,d)*(1.-smoothstep(8.,23.,d))*.32;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    varying float alpha;
    void main(){gl_FragColor=vec4(.34,.55,.72,alpha);}
    `
  }))
  rain.frustumCulled=false;scene.add(rain)
  return (time,inverted)=>{
    wet.material.uniforms.eclipse.value=inverted
    rain.material.uniforms.clock.value=time
    wet.material.uniforms.clock.value=time
  }
}
