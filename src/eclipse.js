import * as THREE from 'three'

// Four vanishing points share a silver vault. Mapping each pattern to
// logarithmic radius packs the same razor-edged tracery into the throat
// at every scale. The surface never needs a texture or an extra render pass.
const vertexShader = `
  varying vec3 vVault;
  void main() {
    vVault = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`

const fragmentShader = `
  uniform float uTime;
  uniform float uAmount;
  varying vec3 vVault;

  float band(float distanceToSpine,float width,float aa) {
    return 1.-smoothstep(width-aa,width+aa,abs(distanceToSpine));
  }

  // A forked lance with an inset double pinstripe and a long broken barb.
  // The repeated strip is sheared in polar coordinates further down.
  float lancet(float azimuth,float depth,float aa) {
    float sector=floor(azimuth);
    float x=fract(azimuth);
    float y=fract(depth+.43*sin(sector*2.0943951)+.26*cos(sector*1.04719755));
    float fold=.55+.093*sin(sector*1.04719755);
    float stem=.09+1.04*y-1.6*max(0.,y-fold);
    float taper=max(0.,min(y*2.1,(1.-y)*2.3));
    float body=band(x-stem,.108*taper,aa);
    float flare=band(x-.038-y*.35,.063*taper,aa);
    float thread=band(x-stem-.158,.016*taper,aa);
    thread+=band(x-stem-.214,.012*taper,aa);
    float barb=band(x-.98+.88*y,.062*taper,aa)*smoothstep(.15,.43,y);
    float edge=smoothstep(.0,.046,min(y,1.-y))*smoothstep(.0,.032,min(x,1.-x));
    return edge*min(1.,max(max(body,flare),barb)+thread);
  }

  void main() {
    vec3 n=normalize(vVault);
    // Gnomonic coordinates for the nearest vortex. The four fields fade
    // out before meeting at the seams of their respective quadrants.
    vec2 side=mix(vec2(-1.),vec2(1.),step(vec2(0.),n.xz));
    float spin=side.x*side.y;
    vec3 axis=normalize(vec3(side.x*.66,.185+.028*spin,side.y*.75));
    vec3 east=normalize(vec3(axis.z,0.,-axis.x));
    vec3 north=cross(axis,east);
    vec2 q=vec2(dot(n,east),dot(n,north));
    float facing=dot(n,axis);
    float r=length(q);
    float a=atan(q.y,q.x+.000001);
    float t=uTime;
    float seam=smoothstep(.0,.19,min(abs(n.x),abs(n.z)));
    float field=smoothstep(.65,.94,facing)*seam;
    float shaft=log(r+.018);
    float swirl=spin*(a+.046*sin(a*5.+shaft*2.+t*.21))+.064*t;
    float aa=clamp(.0043/(r+.04),.003,.064);
    float wave=.87+.13*cos(t*1.24+spin);
    float outer=lancet(swirl*2.864789-2.27*shaft,shaft*1.91+t*.089,aa);
    float inner=lancet(swirl*1.909859+1.19*shaft+.97,shaft*1.35+t*.134,aa);
    float tracery=max(outer,inner*.64);

    float cloud=.012*sin(16.*n.x+9.*n.y+t*.076)*sin(13.*n.z-6.*n.x);
    float halo=exp(-4.65*r)*field;
    float haze=exp(-8.*abs(n.y-.045));
    vec3 base=vec3(.069,.083,.121)+vec3(.043,.043,.059)*haze;
    base+=cloud+vec3(.088,.09,.11)*field;
    base*=1.-.29*smoothstep(.32,.93,abs(n.y));
    vec3 silver=vec3(.79,.829,.934);
    vec3 col=base+silver*tracery*field*(.086+.22*halo);
    col+=silver*(.32*halo+.42*wave*exp(-13.*r)*field);
    float core=1.-smoothstep(.022,.048,r);
    col+=vec3(.9,.95,1.)*field*(core*1.91+exp(-32.*r)*1.24);
    gl_FragColor=vec4(col,uAmount);
    #include <colorspace_fragment>
  }
`

export function createEclipse(scene) {
  const material=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uAmount:{value:0}},
    vertexShader,fragmentShader,
    transparent:true,depthWrite:false,side:THREE.BackSide
  })
  const dome=new THREE.Mesh(new THREE.SphereGeometry(24,56,36),material)
  dome.name='Eclipse • silver vault'
  dome.renderOrder=-18
  dome.visible=false
  scene.add(dome)
  return function update(camera,time,amount,center) {
    dome.visible=amount>0
    if(!dome.visible) return
    material.uniforms.uTime.value=time
    material.uniforms.uAmount.value=Math.min(1,amount)
    // The camera can back out past the curb during an aerial combo.
    // Keep it and its mirror inside the vault even on the outermost edge.
    dome.position.set(center?.x||0,center?.y||0,center?.z||0)
    dome.scale.setScalar(Math.max(1,(camera.position.distanceTo(dome.position)+2.1)/24))
  }
}
