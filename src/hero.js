import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeRelic } from './hero-blades.js'

const PI = Math.PI
const V = (x, y, z) => new T.Vector3(x, y, z)
const down = V(0, -1, 0)
const clamp = T.MathUtils.clamp
const mix = T.MathUtils.lerp
const smooth = T.MathUtils.smoothstep
const { sin, cos } = Math
const ink = 0x070912, night = 0x111420, blue = 0x202534, trim = 0x393e51
const platinum = 0xb5c4db, glint = 0xe9f9ff, pewter = 0x515c76, hide = 0x191726
const ice = 0xe7f5ff, steel = 0x7d8ca6, silver = 0xc3d0dd, shadow = 0x373f57
const wine = 0x370620, ruby = 0x970e2a, red = 0xc41633, coral = 0xeb2e43
const brass = 0xb77b4c, champagne = 0xffdd9b, satin = 0x283349
const colors = new Map()
function color(c) {
  if (!colors.has(c)) colors.set(c, new T.Color(c))
  return colors.get(c)
}
function joint(parent, x = 0, y = 0, z = 0) {
  const part = new T.Group()
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

// Batch the hand-cut surfaces into one mesh per articulated piece.
class Surface {
  constructor() {
    this.p = []
    this.c = []
  }
  tri(a, b, d, ca, cb = ca, cd = ca) {
    this.p.push(...a, ...b, ...d)
    for (const c of [ca, cb, cd]) {
      const col = color(c)
      this.c.push(col.r, col.g, col.b)
    }
  }
  quad(a, b, d, e, c, end = c) {
    this.tri(a, b, d, c, c, end)
    this.tri(a, d, e, c, end, end)
  }
  // Each cross section gives height, radii, Z and X offsets, and tint.
  loft(c, rings, sides = 12, deform) {
    const loops = rings.map(([y, w, h, z = 0, x = 0], n) =>
      Array.from({ length: sides }, (_, i) => {
        const a = i * 2 * PI / sides
        const p = [x + w * sin(a), y, z + h * cos(a)]
        return deform ? deform(p, a, n) : p
      }))
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      for (let n = 1; n < rings.length; n++) {
        const l = loops[n - 1], h = loops[n]
        this.quad(l[i], l[j], h[j], h[i], rings[n - 1][5] ?? c, rings[n][5] ?? c)
      }
      for (const k of [0, loops.length - 1]) {
        const [y, , , z = 0, x = 0, col = c] = rings[k]
        const l = loops[k]
        this.tri(l[i], l[j], [x, y, z], col)
      }
    }
  }
  orb(c, x, y, z, w, h = w, d = w, sides = 10) {
    this.loft(c, [-1.47, -.88, -.38, .25, .75, 1.47].map(a =>
      [y + h * sin(a), w * cos(a), d * cos(a), z, x]), sides)
  }
  rod(c, a, b, w, end = w, sides = 6) {
    const axis = V(...b).sub(V(...a)).normalize()
    const u = V().crossVectors(axis, Math.abs(axis.y) > .95 ? V(1,0,0) : down).normalize()
    const v = V().crossVectors(axis, u)
    const circle = (p, radius, i) => {
      const t = i * 2 * PI / sides
      return V(...p).addScaledVector(u, radius * sin(t)).addScaledVector(v, radius * cos(t)).toArray()
    }
    for (let i = 0; i < sides; i++) {
      this.quad(circle(a, w, i), circle(a, w, i+1), circle(b, end, i+1), circle(b, end, i), c)
    }
  }
  line(c, points, r, sides = 5) {
    for(let i = 1; i < points.length; i++) this.rod(c, points[i-1], points[i], r, r, sides)
  }
  shape(c, points, z, thick = 0, side = c) {
    const tris = T.ShapeUtils.triangulateShape(points.map(([x,y]) => new T.Vector2(x,y)), [])
    const top = points.map(([x,y]) => [x,y,z])
    const bottom = points.map(([x,y]) => [x,y,z-thick])
    for (const [a,b,d] of tris) {
      this.tri(top[a], top[b], top[d], c)
      if (thick) this.tri(bottom[d], bottom[b], bottom[a], c)
    }
    if (thick) for (let i=0; i<points.length; i++) {
      const j = (i + 1) % points.length
      this.quad(bottom[i], bottom[j], top[j], top[i], side)
    }
  }
  diamond(c, x, y, z, w, h, depth = 0) {
    this.shape(c, [[x-w,y],[x,y+h],[x+w,y],[x,y-h]], z, depth)
  }
  build(parent, mat, soften=false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.computeVertexNormals()
    const mesh = new T.Mesh(soften ? toCreasedNormals(g, .925) : g, mat)
    mesh.castShadow = !mat.isMeshBasicMaterial
    parent.add(mesh)
    return mesh
  }
}

function makeFace(head, cloth, glow) {
  const skin = 0xf6beab
  const face = new Surface()
  face.loft(skin, [
    [-.183,.024,.024,-.115,0,0xd18c7d],[-.173,.049,.048,-.092],[-.156,.081,.088,-.062],
    [-.127,.116,.127,-.03],[-.089,.14,.15,-.014],[-.054,.155,.171,-.002],[.012,.162,.178,-.002],
    [.092,.16,.164],[.158,.098,.108],[.177,.043,.045]
  ],18)
  face.tri([-.018,-.095,-.164],[0,-.086,-.191],[0,-.027,-.174],0xd4907f,0xf2b398,skin)
  face.tri([.019,-.094,-.164],[0,-.086,-.191],[0,-.027,-.174],skin,0xffccb3,skin)
  face.tri([-.015,-.094,-.164],[0,-.086,-.191],[.012,-.095,-.163],0xc68471)
  face.line(0x9d5157,[[-.035,-.121,-.158],[0,-.124,-.162],[.03,-.12,-.158]],.0022)
  face.line(0xffdfca,[[-.017,-.132,-.158],[.012,-.132,-.157]],.0018)
  const eyes = new Surface()
  for (const s of [-1,1]) {
    face.orb(0xeb987c, s*.16,-.059,.006,.026,.046,.023)
    face.orb(platinum, s*.174,-.094,.008,.014,.014,.014,6)
    if (s === -1) {
      face.rod(glint, [-.172,-.094,.008], [-.183,-.143,.008], .004)
      face.diamond(0x1af6ff,-.183,-.155,.017,.013,.024,.021)
    }
    // Place painted eyes directly on the curved plane of each cheekbone.
    function eye(c, pts, d) {
      const v = pts.map(([x,y]) => [x*s,y,-.195+x*.462-d])
      for (let i = 2; i < v.length; i++) eyes.tri(v[0],v[i-1],v[i],c)
    }
    eye(ink, [[.023,-.026],[.093,-.012],[.139,-.006],[.112,-.046],[.057,-.062],[.036,-.052]],.001)
    eye(0xfffaf3,[[.029,-.035],[.074,-.023],[.115,-.019],[.105,-.051],[.067,-.062],[.038,-.055]],.003)
    eye(0x192144,[[.047,-.031],[.082,-.022],[.093,-.03],[.087,-.055],[.066,-.062],[.047,-.052]],.005)
    eye(0x059dcf,[[.049,-.039],[.086,-.035],[.084,-.053],[.068,-.06],[.052,-.053]],.007)
    eye(0x6efaff,[[.053,-.05],[.083,-.048],[.079,-.055],[.064,-.058]],.009)
    eye(0x102445,[[.058,-.026],[.077,-.026],[.076,-.043],[.066,-.05],[.058,-.043]],.011)
    eye(0xffffff,[[.076,-.029],[.087,-.028],[.086,-.037],[.077,-.038]],.014)
    eye(0x675779,[[.023,-.008],[.105,.029],[.13,.027],[.09,.016],[.029,-.016]],.005)
  }
  face.build(head, cloth, true)
  return eyes.build(head, glow)
}

function makeHair(head, mat) {
  const hair = new Surface()
  const lilac=0x7183a3, pearl=0xdce9f7, hi=0xf7fbff
  hair.loft(lilac, [
    [-.162,.094,.068,.066],[-.123,.152,.108,.068],[-.046,.18,.153,.045],
    [.03,.183,.185,.022,0,silver],[.123,.161,.173,.024,0,pearl],
    [.169,.129,.135,.021,0,pearl],[.202,.034,.057,.006,0,hi]
  ],20)
  // Each lock follows a swept spline. Its flattened oval section twists
  // into a point, with a second, fine strand following the highlighted edge.
  function lock(curve,width,out,tone,flyaway=false) {
    const spline=new T.CatmullRomCurve3(curve.map(p=>V(...p)))
    const outward=V(...out).normalize(), tangent=V(), u=V(), v=V()
    const mid=[0x9caeca,0xc0cfe4,pearl][tone]
    const lit=[0xbdcce2,pearl,hi][tone]
    const dark=[0x50627f,0x8294b7,0xb4c6de][tone]
    let last,glimmer
    for(let i=0;i<=9;i++) {
      const t=i/9, p=spline.getPoint(t)
      spline.getTangent(t,tangent)
      u.crossVectors(tangent,outward).normalize()
      v.crossVectors(u,tangent).normalize()
      const radius=width*(.62+.72*sin(PI*t))*(1-t*t)
      const point=(x,z)=>p.clone().addScaledVector(u,radius*x).addScaledVector(v,radius*z).toArray()
      const section=[point(-1,0),point(-.61,.39),point(.054,.53),point(.66,.32),
        point(1,.02),point(.2,-.54),point(-.52,-.4)]
      const palette=[mid,lit,mid,mid,dark,dark,dark]
      if(last)for(let k=0;k<section.length;k++) {
        const n=(k+1)%section.length
        hair.quad(last[k],last[n],section[n],section[k],i===1?dark:palette[k],i===9?mid:palette[k])
      }
      if(flyaway){
        const lift=.009*sin(t*PI)+.028*t*t
        p.addScaledVector(v,lift).addScaledVector(u,-.54*radius-.009*t)
        const fine=[p.clone().addScaledVector(u,radius*.068).toArray(),p.clone().addScaledVector(u,-radius*.068).toArray()]
        if(glimmer)hair.quad(...glimmer,fine[1],fine[0],lit)
        glimmer=fine
      }
      last=section
    }
  }
  for(let tier=0;tier<3;tier++){
    const count=[11,13,10][tier]
    for(let i=0;i<count;i++){
      const a=(i/(count-1)-.5)*[3.18,4,4.33][tier]+.031*sin(i*8+tier)
      const skew=.17*sin(i*17+tier*5.45)-.21
      const pt=(r,y,d=0)=>[r*sin(a+d),y,r*cos(a+d)+.008]
      const r=[.204,.242,.292][tier]+.039*sin(i*9.38+tier)+.031*cos(a)
      const y=[-.208,-.139,-.043][tier]+.042*cos(i*3.48+tier)+.033*cos(a*3.3)
      lock([pt(.062,[.014,.125,.182][tier],-.34),
        pt([.153,.171,.143][tier],[-.038,.052,.171][tier],-.155),
        pt([.173,.211,.214][tier],[-.127,-.046,.074][tier],skew*.42),
        pt(r,y,skew)], [.046,.057,.061][tier],[sin(a),.21*tier,cos(a)],tier,i%2===0)
    }
  }
  for(let i=0;i<9;i++){
    const a=PI*2*i/9
    const end=[.235*sin(a-.54)-.024,.171+.064*sin(a*3.719),.023+.216*cos(a-.54)]
    lock([[-.028,.168,.034],[.053*sin(a),.201,.02+.082*cos(a)],
      [.142*sin(a-.21),.192+.03*cos(7*a),.031+.152*cos(a-.21)],end],
      .052,[sin(a),1.01,cos(a)],2,i%2===0)
  }
  // Wisps over the temples and an asymmetric fringe follow the jaw line.
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      lock([[s*.09,.13,-.04],[s*.158,.074,-.073-i*.027],[s*(.184-i*.012),-.02,-.087-i*.033],
        [s*(.139+.012*i),-.155+i*.043,-.119-i*.034]],.035,[s,.24,-.56],i>1?2:1,true)
    }
  }
  for(const [x,tx,y,w] of [[-.118,-.16,-.05,.043],[-.079,-.112,-.004,.044],
    [-.039,-.103,-.042,.035],[.118,.146,-.051,.045],[.07,.108,.003,.038],
    [.032,.052,-.014,.042],[.004,-.043,-.062,.036]]){
    lock([[-.027,.179,-.035],[x*.5,.135,-.146],[x,.054,-.212+.32*Math.abs(x)],
      [tx,y,-.217+.35*Math.abs(tx)]],w,[x*4,.31,-1],2,true)
  }
  // Longer, wind-swept strands break up the outline at the nape.
  for(let i=0;i<8;i++){
    const a=PI*(i/7-.5)
    const pt=(r,y,b)=>[r*sin(a+b),y,r*cos(a+b)]
    lock([pt(.135,.15,.07),pt(.216,.061,0),pt(.236,-.038,-.121),
      pt(.282+.064*cos(a*6),-.166+.077*sin(i*7.84),-.485)],
      .035,[sin(a),.13,cos(a)],i%2?1:2,true)
  }
  lock([[-.049,.174,0],[.006,.225,.025],[-.077,.255,.079],[-.174,.244,.114]],
    .036,[.12,1,.46],2,true)
  hair.build(head,mat,true)
}

function chainLinks(sheet, curve, count, radius) {
  const point=V(), along=V(), cross=V()
  const z=V(0,0,1)
  for(let i=0;i<count;i++) {
    const t=(i+.5)/count
    curve.getPointAt(t,point)
    curve.getTangentAt(t,along)
    cross.crossVectors(along,z).normalize()
    cross.applyAxisAngle(along,i%2 ? 1.097 : -.253)
    const ring=[]
    for(let k=0;k<=8;k++) {
      const a=k*PI/4
      ring.push(point.clone().addScaledVector(along,1.58*radius*cos(a))
        .addScaledVector(cross,radius*sin(a)).toArray())
    }
    sheet.line(i%2 ? steel : glint,ring,.321*radius,4)
  }
}

function makeTorso(parent, mat) {
  const body = new Surface()
  body.loft(night, [
    [-.102,.182,.128],[-.04,.179,.127],[.056,.167,.112],[.12,.154,.106,0,0,ink],
    [.164,.153,.112],[.23,.164,.119],[.312,.193,.137,0,0,blue],
    [.369,.208,.145,0,0,blue],[.421,.218,.14],[.473,.236,.124],
    [.495,.226,.115],[.524,.182,.099],[.565,.11,.08]
  ],24)
  body.loft(0xe69780,[[.489,.083,.086],[.694,.081,.078]])
  for (const s of [-1,1]) {
    // jacket front and piping
    body.quad([.026*s,.115,-.112],[.098*s,.125,-.091],[.177*s,.46,-.087],[.027*s,.49,-.138],ink,blue)
    body.line(steel,[[s*.026,.109,-.114],[s*.036,.311,-.145],[s*.084,.473,-.135],[s*.15,.509,-.104]],.006)
    const lapel=(u,v)=>[s*u,v,-.157+1.23*u*u+.035*(v-.36)]
    filigree(body,lapel,[[.036,.192,0],[.068,.339,.028],[.101,.415,.053],[.17,.529,.022]],satin)
    filigree(body,lapel,[[.048,.221,0],[.082,.349,.007],[.145,.414,.01],[.184,.482,0]],champagne)
    body.line(trim,[[s*.126,.12,.071],[s*.145,.298,.092],[s*.193,.45,.082]],.01)
    body.line(ink,[[s*.13,.282,-.097],[s*.182,.35,-.091],[s*.23,.463,-.062]],.022)
    body.line(platinum,[[s*.144,.285,-.109],[s*.19,.35,-.092],[s*.236,.443,-.061]],.005)
    for(let i=0;i<3;i++) body.orb(glint, s*(.052+i*.008),.19+.062*i,-.126-i*.006,.01,.01,.011,5)
  }
  // The mantle overlaps a long, embroidered leather yoke.
  body.loft(ink,[[.206,.037,.021,.118],[.308,.115,.057,.118],
    [.394,.179,.079,.094,0,blue],[.46,.204,.107,.068],[.52,.184,.104,.057]],18)
  for(const s of [-1,1]) {
    const back=(u,v)=>[s*u,v,.187-.78*u*u-Math.max(0,.327-v)*.314]
    filigree(body,back,[[.182,.485,0],[.151,.411,.017],[.099,.382,.021],
      [.065,.343,.012],[.051,.291,.007],[.012,.219,0]],ice)
    filigree(body,back,[[.139,.401,.015],[.122,.339,.014],[.076,.318,0]],platinum)
    filigree(body,back,[[.099,.455,0],[.059,.412,.018],[.022,.407,.013],
      [.046,.377,.008],[.06,.358,0]],silver)
    filigree(body,back,[[.048,.335,0],[.033,.313,.01],[.018,.252,0]],glint)
    body.line(steel,[[s*.21,.473,.083],[s*.158,.356,.125],[s*.081,.283,.162],[0,.2,.148]],.005)
    body.line(pewter,[[s*.155,.32,.096],[s*.09,.235,.122],[s*.068,.132,.107]],.005)
    const collarArc=new T.QuadraticBezierCurve3(V(.15*s,.487,.145),V(.09*s,.408,.2),V(0,.443,.193))
    chainLinks(body,collarArc,11,.0082)
  }
  body.diamond(platinum,0,.373,.192,.042,.093)
  body.diamond(ink,0,.373,.195,.031,.072)
  body.diamond(glint,0,.355,.198,.011,.119)
  body.diamond(wine,0,.394,.202,.019,.035)
  body.diamond(coral,0,.394,.205,.009,.023)
  // Leather capelet. Its scalloped shoulder overlaps the raised back collar.
  const mantle=(u,v)=>{
    const x=-.321+.276*u
    const y=.506+.053*sin(PI*u)-v*(.112+.097*u+.025*cos(4.4*u))
    const z=.032+.147*sin(u*1.52)+(.053+.049*cos(3*u))*sin(v*PI*.72)
    return [x-.024*v*(1-u),y,z]
  }
  for(let j=0;j<20;j++){
    const a=j/20,b=(j+1)/20
    for(let i=0;i<7;i++){
      const t=i/7,v=(i+1)/7
      body.quad(mantle(a,t),mantle(b,t),mantle(b,v),mantle(a,v),i%4?blue:night,satin)
    }
    body.line(brass,[mantle(a,1),mantle(b,1)],.008)
    body.line(silver,[mantle(a,.91),mantle(b,.91)],.003)
  }
  body.orb(brass,-.206,.437,.151,.039,.037,.019)
  body.orb(champagne,-.206,.437,.166,.032,.029,.012)
  body.orb(wine,-.206,.437,.177,.024,.021,.011)
  body.diamond(coral,-.206,.437,.189,.009,.022)
  chainLinks(body,new T.QuadraticBezierCurve3(V(-.206,.441,.168),
    V(-.156,.22,.21),V(.047,.354,.2)),17,.009)
  body.loft(ink,[[.033,.181,.135],[.125,.176,.129]])
  for (const s of [-1,1]) {
    const slant = (p, a) => [p[0],p[1]+s*.054*sin(a),p[2]]
    body.loft(s<0 ? hide : night, [[.031,.19,.151],[.084,.187,.144]],16,slant)
    body.loft(s<0 ? pewter : brass, [[.073,.191,.15],[.08,.191,.15]],16,slant)
    for(let i=0;i<3;i++) body.orb(platinum,s*(.08+i*.034),.062+s*(.021+.012*i),.138-i*.015,.009,.009,.008,5)
  }
  for(const s of [-1,1]) {
    body.diamond(platinum,0,.062,s*.157,.063,.056,.008)
    body.diamond(ink,0,.062,s*.168,.045,.04)
    body.diamond(champagne,0,.062,s*.17,.023,.019)
  }
  body.loft(hide,[[-.048,.059,.089,.012,-.189],[.077,.059,.089,.012,-.18]],8)
  body.loft(pewter,[[.024,.062,.093,.012,-.184],[.077,.062,.093,.012,-.185]],8)
  body.orb(platinum,-.242,.037,.028,.012)
  for(const s of [-1,1]) {
    chainLinks(body,new T.CubicBezierCurve3(V(.034*s,.068,.181),
      V(.083*s,s===1?-.204:-.113,.232),V(.208*s,-.113,.218),V(.21*s,.059,.067)),
      s===1 ? 17 : 14,.0117)
  }
  chainLinks(body,new T.QuadraticBezierCurve3(V(.01,.049,.189),
    V(.112,-.053,.221),V(.196,.017,.106)),12,.0093)
  // High folded cowl with a knot on the left shoulder.
  const fold = (p,a,i) => [p[0],p[1]+.027*cos(a-.7)+.013*sin(a*3+i*.46),p[2]]
  body.loft(ruby,[[.462,.15,.119,0,0,wine],[.496,.201,.154],[.528,.195,.151,0,0,red],
    [.573,.166,.136],[.598,.118,.109,0,0,coral]],26,fold)
  body.loft(wine,[[.508,.197,.158],[.526,.203,.157,0,0,red],[.562,.175,.146,0,0,ruby]],24,fold)
  body.loft(red,[[.545,.177,.147],[.577,.166,.139,0,0,coral],[.603,.122,.11,0,0,ruby]],24,fold)
  body.orb(ruby,-.126,.537,.131,.079,.078,.073)
  body.orb(champagne,-.136,.548,.193,.038,.038,.026,10)
  body.orb(wine,-.136,.55,.215,.019,.02,.012,7)
  body.build(parent,mat,true)
}

// A tapered brush stroke follows the UV surface of a garment.
function filigree(sheet, surface, vertices, tint=platinum) {
  const path=new T.CatmullRomCurve3(vertices.map(([x,y,r])=>V(x,y,r)))
  let lastA, lastB
  const p=V()
  const steps=vertices.length*4
  for(let i=0;i<=steps;i++) {
    path.getPoint(i/steps,p)
    const a=surface(p.x-p.z,p.y), b=surface(p.x+p.z,p.y)
    if(i) sheet.quad(lastA,lastB,b,a,tint)
    lastA=a
    lastB=b
  }
}

function makeFlap(parent, s, mat) {
  const flap=new Surface()
  function cloth(u,v,d=0) {
    const t=v*(.952-.128*u+.094*sin(PI*1.39*u)+s*.021)
    const x=.001+.025*t*t+u*(.183+.122*t+.05*t*t)
    const y=-.746*t
    const z=.15+.178*t-.072*u*u-.091*u*u*t+.024*sin(3.9*PI*u+.94*t)*t
    return [s*x,y,z+d]
  }
  // Lapped skirt panels with a high vent and dark satin lining.
  for(let i=0;i<16;i++) {
    const v=i/16, w=v+1/16
    for(let j=0;j<20;j++) {
      const u=j/20, r=u+.05
      const c=j<1 ? shadow : j===19 ? trim : j===18 ? ink : 0x151925
      flap.quad(cloth(u,v),cloth(r,v),cloth(r,w),cloth(u,w),c,i===15 ? blue : c)
    }
    const a=cloth(1,v), b=cloth(1,w)
    const side=(t,k)=>[s*(.184+.124*t-.027*k),-t*(.551-.128*k),.086-.207*k+.051*t]
    flap.quad(a,side(v,.54),side(w,.54),b,blue,night)
    flap.quad(side(v,.54),side(v,1),side(w,1),side(w,.54),night,ink)
    flap.line(pewter,[side(v,1),side(w,1)],.005,4)
  }
  // Two overlapping, bias-cut layers peel away from the hips over a
  // crimson lining. The same field animates hem, piping and embroidery.
  for(let layer=0;layer<2;layer++){
    const fold=(u,v,offset=0)=>{
      const t=v*(layer ? .226+.275*u : .93+.115*u)
      const [x,y,z]=cloth(u,t,offset)
      return layer
        ? [x+s*.018*v*u,y,z+.016+.033*v+.013*v*sin(PI*3*u)]
        : [x+s*.016*u*t,y-.065*v,z-.024-.022*v]
    }
    for(let j=0;j<20;j++){
      const a=j/20,b=a+.05
      for(let i=0;i<8;i++){
        const t=i/8,v=t+.125
        const tint=layer?(j<2?shadow:satin):(j<3?wine:0x660e2a)
        flap.quad(fold(a,t),fold(b,t),fold(b,v),fold(a,v),
          i===0 ? ink : tint,i===7&&!layer ? ruby : tint)
      }
      flap.quad(fold(a,.973,.002),fold(b,.973,.002),fold(b,1,.002),fold(a,1,.002),layer?brass:hide)
      if(layer)flap.quad(fold(a,.922,.003),fold(b,.922,.003),fold(b,.94,.003),fold(a,.94,.003),steel)
    }
  }
  const inlay=(u,v)=>cloth(u,v,.006)
  // Silver hooked feathers fan into a crescent along the hem.
  filigree(flap,inlay,[[.09,.987,.015],[.29,.94,.095],[.56,.903,.185],[.737,.833,.183],
    [.834,.753,.105],[.809,.693,.056],[.683,.648,0]],platinum)
  filigree(flap,inlay,[[.594,.906,.16],[.376,.865,.107],[.293,.802,.064],
    [.315,.738,.036],[.467,.699,0]],platinum)
  filigree(flap,inlay,[[.935,.943,0],[.952,.801,.034],[.898,.681,.065],
    [.748,.609,.106],[.558,.545,.125],[.432,.437,.079],[.438,.312,.023],[.511,.222,0]],steel)
  filigree(flap,inlay,[[.57,.571,.116],[.418,.566,.083],[.224,.507,.035],[.157,.405,0]],ice)
  filigree(flap,inlay,[[.432,.448,.054],[.562,.402,.074],[.765,.298,.035],[.792,.152,0]],platinum)
  filigree(flap,inlay,[[.661,.626,0],[.504,.694,.091],[.574,.786,0]],ice)
  filigree(flap,inlay,[[.171,.853,0],[.109,.724,.025],[.12,.558,.026],[.067,.109,0]],steel)
  filigree(flap,inlay,[[.742,.543,0],[.868,.464,.036],[.915,.067,0]],steel)
  for(let i=0;i<20;i++) {
    const a=i/20, b=a+.05
    flap.quad(inlay(a,.978),inlay(b,.978),inlay(b,.989),inlay(a,.989),champagne)
  }
  const geo=flap.build(parent,mat,true).geometry
  const pos=geo.attributes.position
  const normal=geo.attributes.normal
  pos.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  const base=pos.array.slice(), restNormal=normal.array.slice()
  // Sample the motion along the length of the coat. It keeps the inlay
  // attached to the same folds without a separate skinned mesh.
  const offsets=new Float32Array(66)
  return (time,walk,step,twist,air) => {
    for(let k=0;k<=32;k++) {
      const t=k/32, wave=time*3.46+s*1.14-5*t+step*.37*walk
      offsets[k*2]=t*t*(.046*sin(wave)+.092*twist+.091*walk*step)
      offsets[k*2+1]=t*t*(.048*cos(wave)+.149*walk+.087*air-.056*step*walk)
    }
    for(let i=0;i<base.length;i+=3) {
      const v=clamp(-base[i+1]*42.21,0,31.99)
      const n=Math.floor(v), f=v-n, k=n*2
      pos.array[i]=base[i]+mix(offsets[k],offsets[k+2],f)
      pos.array[i+2]=base[i+2]+mix(offsets[k+1],offsets[k+3],f)
      // Inverse transpose of the local shear keeps rain highlights moving
      // with the folds, without splitting normals at the embroidery seams.
      normal.array[i+1]=restNormal[i+1]+42.21*(
        (offsets[k+2]-offsets[k])*restNormal[i]+
        (offsets[k+3]-offsets[k+1])*restNormal[i+2])
    }
    pos.needsUpdate=true
    normal.needsUpdate=true
  }
}

// Smooth joint binding. Twelve weighted rotations preserve limb volume
// through the elbow and knee, including the lining and embroidered details.
function fitSleeve(surface,parent,mat,bendAt) {
  const mesh=surface.build(parent,mat,true)
  const {position,normal}=mesh.geometry.attributes
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  const rest=position.array.slice(), dirs=normal.array.slice()
  const weights=Array.from({length:13},()=>[])
  for(let i=0;i<rest.length;i+=3) {
    const t=smooth(-rest[i+1],bendAt-.072,bendAt+.072)
    weights[Math.round(t*12)].push(i)
  }
  const motion=new T.Quaternion(), matrix=new T.Matrix4()
  return rotation=>{
    const p=position.array,n=normal.array
    for(let b=1;b<=12;b++){
      if(!weights[b].length)continue
      motion.identity().slerp(rotation,b/12)
      const m=matrix.makeRotationFromQuaternion(motion).elements
      for(const i of weights[b]){
        const x=rest[i], y=rest[i+1]+bendAt, z=rest[i+2]
        p[i]=m[0]*x+m[4]*y+m[8]*z
        p[i+1]=m[1]*x+m[5]*y+m[9]*z-bendAt
        p[i+2]=m[2]*x+m[6]*y+m[10]*z
        const nx=dirs[i],ny=dirs[i+1],nz=dirs[i+2]
        n[i]=m[0]*nx+m[4]*ny+m[8]*nz
        n[i+1]=m[1]*nx+m[5]*ny+m[9]*nz
        n[i+2]=m[2]*nx+m[6]*ny+m[10]*nz
      }
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}

const biceps=.302, forearm=.298, legScale=1.097
function makeArm(upper, lower, mat, s) {
  const arm=new Surface(), glove=new Surface()
  arm.loft(night,[
    [-.573,.039,.037],[-.52,.045,.045],[-.457,.056,.055,0,.002*s,blue],
    [-.408,.063,.067,.002,.003*s,blue],[-.372,.06,.062],
    [-.342,.052,.054,.003],[-.326,.054,.055,.009,0,trim],
    [-.312,.051,.056,.008],[-.3,.049,.054,.005],[-.286,.054,.054,.002],
    [-.265,.051,.061],[-.233,.058,.068,-.006,-.003*s],
    [-.18,.065,.077,-.007,-.002*s,blue],[-.14,.067,.08,-.003,0,blue],
    [-.105,.073,.078],[-.076,.084,.085,.003,.003*s,blue],
    [-.037,.091,.092,.002,.006*s,blue],[-.008,.094,.091,.001,.005*s],
    [.031,.085,.083,0,-.002*s],[.064,.063,.069,0,-.014*s],[.082,.031,.04,0,-.026*s]
  ],18)
  const seam=(p,a)=>[p[0],p[1]+.026*sin(a)*s+.012*cos(a),p[2]]
  arm.loft(ink,[[-.215,.063,.075],[-.192,.068,.08]],16,seam)
  arm.loft(steel,[[-.211,.065,.076],[-.205,.067,.078]],16,seam)
  // Brushed silver filaments follow the curve of each shoulder.
  for(const side of [-1,1]){
    const panel=(x,y)=>[x*s,y,side*(.097-4.1*x*x-.135*Math.abs(y)-1.9*Math.max(0,y)*Math.max(0,y))]
    filigree(arm,panel,[[.048,.042,0],[.023,-.01,.018],[-.021,-.039,.02],
      [-.03,-.076,.008],[-.015,-.139,0]],steel)
    filigree(arm,panel,[[.029,-.006,0],[.04,-.055,.009],[.027,-.084,.019],[.005,-.107,.011],[.011,-.173,0]],platinum)
    filigree(arm,panel,[[.058,-.064,0],[.049,-.129,.006],[.028,-.179,0]],ice)
  }
  // An asymmetric stitched bracer, tapered toward the wrist.
  const bias=(p,a)=>[p[0],p[1]+.038*sin(a)*s-.013*cos(a),p[2]]
  arm.loft(ink,[[-.558,.047,.045],[-.49,.051,.054,0,0,blue],
    [-.424,.067,.068],[-.393,.07,.07,0,0,trim]],16,bias)
  arm.loft(s===1?silver:pewter,[[-.405,.071,.071],[-.397,.071,.072]],16,bias)
  for(const side of [-1,1]){
    const cuff=(x,y)=>[s*x,y,side*(.073+.165*(y+.402)-4.5*x*x)]
    filigree(arm,cuff,[[.021,-.54,0],[-.012,-.482,.014],[-.026,-.426,.009],
      [.001,-.399,.008],[.029,-.366,0]],s===1?ice:steel)
    filigree(arm,cuff,[[-.031,-.512,0],[.004,-.465,.011],[.018,-.429,0]],platinum)
  }
  arm.loft(hide,[[-.549,.048,.048],[-.521,.054,.054]],14)
  arm.loft(pewter,[[-.541,.049,.049],[-.535,.05,.05]],14)
  arm.orb(platinum,.048*s,-.534,.007,.007,.012,.012,6)

  glove.loft(ink,[[-.327,.037,.048],[-.303,.042,.053,.001,0,blue],
    [-.269,.043,.049],[-.236,.042,.041]],12)
  glove.loft(wine,[[-.259,.045,.045],[-.249,.046,.046,0,0,ruby]],12)
  for(let i=0;i<4;i++){
    const z=(i-1.5)*.023
    const l=[.061,.074,.073,.057][i]
    const end=s===1?-.346:-.321-l*.72
    glove.loft(ink,[[end,.011,.01,z,-s*.014],[end+.017,.014,.011,z,.012*s],
      [-.319,.016,.012,z,.021*s,blue],[-.302,.014,.011,z,.018*s]],7)
    glove.orb(trim,.033*s,-.316,z,.007,.009,.009,5)
  }
  glove.rod(blue,[-s*.016,-.272,-.033],[-s*.047,-.306,-.023],.022,.016,8)
  glove.orb(ink,-s*.043,-.313,-.014,.016,.021,.023,7)
  glove.build(lower,mat,true)
  const deform=fitSleeve(arm,upper,mat,biceps)
  const relative=new T.Quaternion()
  return ()=>deform(relative.copy(upper.quaternion).invert().multiply(lower.quaternion))
}

function makeLeg(thigh,shin,ankle,mat,s){
  const leg=new Surface(), foot=new Surface()
  leg.loft(night,[[-.866,.056,.064],[-.794,.054,.064,.003],[-.745,.056,.062,.007,0,blue],
    [-.688,.061,.071,.013],[-.611,.073,.083,.012,-s*.004,blue],
    [-.565,.079,.084,.014,-s*.002,blue],[-.514,.067,.074,.006],
    [-.476,.063,.068,-.007],[-.456,.065,.07,-.012],[-.441,.067,.069,-.015,0,blue],
    [-.421,.065,.068,-.013],[-.398,.068,.073,-.009],[-.38,.074,.075,-.006],
    [-.319,.079,.089,-.007,0,blue],[-.23,.093,.106,-.009,0,blue],
    [-.162,.104,.119,0,.002*s],[-.09,.11,.119,.006],[-.029,.108,.115],[.042,.09,.093]],18)
  const seam=(p,a)=>[p[0],p[1]+s*.049*sin(a),p[2]]
  leg.loft(ink,[[-.289,.091,.105,-.008],[-.258,.094,.109,-.008]],16,seam)
  leg.loft(pewter,[[-.271,.093,.107,-.008],[-.264,.095,.109,-.008]],16,seam)
  leg.line(trim,[[s*.064,-.324,.062],[s*.078,-.23,.073],[s*.084,-.067,.073]],.005)
  leg.loft(ink,[[-.815,.068,.078],[-.756,.059,.069,.006],[-.693,.068,.078,.01,0,blue],
    [-.599,.083,.089,.013],[-.54,.084,.091,.01,0,blue],[-.503,.076,.084,.004]],18)
  const lip=(p,a)=>[p[0],p[1]-.02*cos(a),p[2]]
  leg.loft(trim,[[-.534,.086,.093,.009],[-.512,.082,.09,.007,0,night]],16,lip)
  leg.loft(steel,[[-.525,.086,.093,.009],[-.52,.085,.093,.009]],16,lip)
  const guard=(x,y)=>[s*x,y,-.092-.017*cos((y+.47)*11)+4.6*x*x]
  filigree(leg,guard,[[.009,-.779,0],[.026,-.641,.018],[.021,-.526,.039],[-.009,-.459,.034],[-.023,-.409,0]],shadow)
  filigree(leg,guard,[[.019,-.673,0],[.027,-.544,.01],[-.01,-.482,.018],[-.02,-.428,0]],platinum)
  leg.line(pewter,[[s*.066,-.776,.001],[s*.075,-.637,.028],[s*.078,-.534,.033]],.008)
  leg.loft(hide,[[-.81,.071,.079],[-.789,.071,.078,.002]],14)
  leg.orb(steel,s*.071,-.8,0,.011,.01,.016,6)
  // A low heel, narrow sole and elongated, softly pointed toe.
  foot.loft(ink,[[-.115,.078,.164,-.064],[-.096,.092,.191,-.081],
    [-.075,.093,.202,-.081]],18)
  foot.loft(pewter,[[-.084,.095,.198,-.081],[-.078,.095,.202,-.081]],18)
  foot.loft(night,[[-.077,.094,.202,-.081],[-.047,.093,.201,-.079,0,blue],
    [-.017,.084,.172,-.062],[.016,.078,.131,-.029],[.052,.07,.085,-.004],[.084,.066,.071]],18)
  foot.loft(ink,[[-.071,.081,.075,-.207],[-.052,.084,.081,-.201],
    [-.028,.072,.062,-.188,0,trim],[-.018,.052,.039,-.17]],14)
  foot.loft(hide,[[-.015,.084,.142,-.036],[.008,.083,.137,-.032]],16)
  foot.line(steel,[[s*.077,-.021,-.068],[s*.082,-.006,-.032],[s*.07,.008,.031]],.006)
  foot.build(ankle,mat,true)
  const deform=fitSleeve(leg,thigh,mat,.441)
  return ()=>deform(shin.quaternion)
}

function tideglass(key,shine,links) {
  const azure=0x147de6, cyan=0x00eeff, white=0xe3ffff
  key.rod(ink,[-.246,0,0],[.212,0,0],.033,.036,10)
  for(const x of [-.202,-.156,-.108,.108,.156]) key.rod(platinum,[x,0,0],[x+.024,0,0],.039,.039,10)
  // Open, swept bow around the hilt.
  for(const s of [-1,1]) {
    const bow = [[-.25,0],[-.203,s*.115],[.042,s*.187],[.218,s*.131],[.206,s*.059],[.032,s*.133],[-.178,s*.082],[-.202,0]]
    key.shape(night,bow,.031,.062,shadow)
    const wing = [[.357,0],[.169,s*.174],[.021,s*.236],[.095,s*.154],[-.014,s*.16],[.09,s*.121],[.207,0]]
    key.shape(blue,wing,.039,.078,shadow)
    for(const side of [-1,1]) {
      const z=side*.044
      key.line(platinum,[[-.239,0,z],[-.201,s*.114,z],[.048,s*.184,z],[.17,s*.161,z]],.008)
      key.shape(platinum,[[.357,0],[.169,s*.174],[.021,s*.236],[.168,s*.137]],z)
      key.shape(silver,[[.1,s*.122],[.181,s*.1],[.137,s*.094],[.04,s*.123]],z)
    }
    key.rod(glint,[-.247,0,0],[-.197,s*.108,0],.025,.02)
  }
  key.diamond(shadow,-.23,0,.045,.099,.085,.09)
  key.diamond(pewter,.215,0,.056,.177,.142,.112)
  key.diamond(night,.215,0,.061,.123,.104,.122)
  key.orb(platinum,.215,0,0,.091,.085,.086)
  shine.orb(cyan,.215,0,0,.067,.067,.096)
  shine.orb(cyan,-.239,0,0,.032,.031,.059,8)
  const blade = [[.193,0],[.345,.097],[.505,.065],[1.166,.077],[1.37,.131],[1.555,.088],
    [1.745,0],[1.538,-.126],[1.28,-.109],[1.163,-.071],[.522,-.065],[.354,-.116]]
  key.shape(shadow,blade,.027,.054,ink)
  const bit = [[1.066,.054],[1.19,.224],[1.101,.383],[1.281,.337],[1.328,.174],[1.435,.188],
    [1.56,.392],[1.592,.238],[1.556,.057],[1.315,.026]]
  key.shape(trim,bit,.046,.092,ink)
  const spine = [[.296,0],[.412,.067],[.534,.04],[1.192,.047],[1.353,.103],
    [1.593,.036],[1.699,0],[1.505,-.073],[1.362,-.091],[1.198,-.044],[.50,-.043],[.367,-.078]]
  key.shape(ink,spine,.036,.072,blue)
  for(const side of [-1,1]) {
    const z=side*.048
    for(const s of [-1,1]) {
      key.line(s===1?steel:ice, [[.354,s*.089,z],[.522,s*.058,z],[1.146,s*.065,z]],.008)
      key.shape(pewter,[[.266,s*.046],[.594,s*.106],[.437,s*.031],[.281,0]],z)
      key.shape(steel,[[1.062,s*.063],[1.253,s*.126],[1.362,s*.113],[1.198,s*.049]],z)
      shine.shape(white,[[.131,s*.153],[.169,s*.133],[.237,s*.073],[.171,s*.113]],z)
    }
    key.shape(ink,[[1.123,.111],[1.21,.223],[1.162,.339],[1.259,.303],[1.319,.105]],side*.053)
    key.shape(night,[[1.369,.112],[1.478,.209],[1.546,.333],[1.53,.125]],side*.053)
    key.line(glint,[[1.156,.342,side*.057],[1.268,.324,side*.057],[1.323,.173,side*.057],[1.443,.185,side*.057],[1.542,.351,side*.057]],.015)
    key.diamond(platinum,1.235,.227,side*.058,.031,.072)
    shine.diamond(cyan,1.235,.227,side*.062,.015,.045)
    shine.diamond(azure,1.352,.011,side*.061,.344,.084)
    shine.shape(cyan,[[.366,0],[.534,.023],[1.194,.027],[1.344,.079],[1.647,0],[1.341,-.071],[1.187,-.027],[.535,-.023]],side*.063)
    shine.diamond(white,.931,0,side*.065,.563,.009)
    for(let k=0;k<4;k++) {
      const x=.52+k*.179
      key.shape(ink,[[x,-.049],[x+.017,-.049],[x+.08,.047],[x+.067,.047]],side*.068)
      key.shape(steel,[[x,-.045],[x+.005,-.047],[x+.061,.043]],side*.07)
    }
    key.line(glint,[[1.164,-.067,side*.051],[1.309,-.112,side*.051],[1.538,-.126,side*.051],[1.748,0,side*.051]],.009)
    key.diamond(steel,1.365,0,side*.069,.208,.152)
    key.diamond(night,1.365,0,side*.072,.16,.118)
    shine.diamond(cyan,1.365,0,side*.075,.112,.063)
    shine.diamond(white,1.365,0,side*.077,.022,.11)
  }
  for(let i=0;i<5;i++) {
    const y = -.035*i
    links.line(i%2?glint:platinum,[[0,y,0],[-.014,y-.02,0],[0,y-.044,0],[.014,y-.02,0],[0,y,0]],.006)
  }
  links.diamond(glint,0,-.227,.012,.05,.083,.024)
  links.diamond(glint,0,-.227,.013,.072,.028,.026)
  links.diamond(cyan,0,-.227,.016,.029,.045,.032)
  return 0x42efff
}

function makeKey(grip,mat,glow) {
  const variants = new Map()
  let equipped
  // A soft corona around the cut crystal, visible from every angle.
  const pixels=new Uint8Array(64*64*4)
  for(let y=0;y<64;y++) for(let x=0;x<64;x++) {
    const r=Math.hypot(x-31.5,y-31.5)/32
    pixels.set([255,255,255,Math.round(255*Math.pow(Math.max(0,1-r),2.25))],(y*64+x)*4)
  }
  const map=new T.DataTexture(pixels,64,64)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const bloom=new T.SpriteMaterial({map,blending:T.AdditiveBlending,transparent:true,opacity:.6,depthWrite:false})
  for (const [x,r] of [[.217,.51],[1.365,.66]]) {
    const aura=new T.Sprite(bloom)
    aura.position.x=x
    aura.scale.setScalar(r)
    grip.add(aura)
  }
  // The anchors and glows belong to the hand, so drawing another blade
  // never invalidates the world-space markers held by the trail renderer.
  const charm=joint(grip,-.3)
  function equip(id) {
    const name=id==='ember'||id==='veil' ? id : 'tide'
    if(equipped?.name===name)return
    let variant=variants.get(name)
    if(!variant){
      const metal=new Surface(), light=new Surface(), links=new Surface()
      const color=name==='tide'?tideglass(metal,light,links):makeRelic(name,metal,light,links)
      const mesh=joint(grip)
      mesh.name=name
      metal.build(mesh,mat)
      light.build(mesh,glow)
      variant={name,mesh,color,pendant:links.build(charm,mat)}
      variants.set(name,variant)
    }
    if(equipped)equipped.mesh.visible=equipped.pendant.visible=false
    equipped=variant
    equipped.mesh.visible=equipped.pendant.visible=true
    bloom.color.setHex(equipped.color)
  }
  return { equip,charm,bloom,base:joint(grip,.252),tip:joint(grip,1.746) }
}

// Each trim and embroidered star shares the same moving cloth surface.
function makeScarf(parent, mat, second) {
  const cloth=new Surface()
  const rows = 32
  const motif=i=>Math.max(0,1-Math.abs(i-26)/3)
  const edgeAt=i=>[-1,-.82,-.73,-.44*motif(i),0,.44*motif(i),.71,.81,1]
  const stripes=[wine,steel,ruby,platinum,glint,red,steel,ruby]
  for(let i=0;i<rows;i++) {
    const here=edgeAt(i), next=edgeAt(i+1)
    for(let n=0;n<stripes.length;n++) {
      if(here[n]===here[n+1] && next[n]===next[n+1]) continue
      cloth.quad([i,here[n],0],[i,here[n+1],0],[i+1,next[n+1],0],[i+1,next[n],0],
        i===rows-2 ? platinum : stripes[n])
    }
  }
  const mesh=cloth.build(parent,mat)
  const geo=mesh.geometry, pos=geo.attributes.position
  const uv=pos.array.slice()
  pos.setUsage(T.DynamicDrawUsage)
  geo.attributes.normal.setUsage(T.DynamicDrawUsage)
  const stations=Array.from({length:rows+1},()=>[])
  for(let i=0; i<uv.length; i+=3) stations[uv[i]].push(i)
  mesh.frustumCulled=false
  return (time,run,twist,air) => {
    const phase=time*4.8 + (second? 1.5 : 0)
    for(let row=0; row<=rows; row++) {
      const t=row/rows
      const width=(second?.049:.077)*(1.07-.09*t-.15*t*t)
      const wave=phase-6.5*t
      const x=-.136-t*(second?.553:.957)*(1-.64*run)+t*(.13*sin(wave)+.29*twist)
      const y=.55-t*(second?.707:.485)*(1-.91*run-.6*air)+.058*sin(6*t)+t*.132*sin(wave)
      const z=.164+t*(.558+run*.82)+t*(.161*cos(wave)+twist*.18)
      const fold=.64*sin(wave)
      const notch=.079*t**14
      for (const i of stations[row]) {
        const v=uv[i+1], w=width*v
        pos.array[i]=x-w*(.27-.18*run)-notch*v*v
        pos.array[i+1]=y+w*(.92-.34*fold)
        pos.array[i+2]=z+w*fold+.016*(1-v*v)
      }
    }
    pos.needsUpdate=true
    geo.computeVertexNormals()
  }
}

// A two-link shoulder solve keeps the sword hand planted during a cut.
function makeLimb(torso, pose, s, mat) {
  const upper=joint(torso,s*.225,.458,.004)
  const lower=joint(torso)
  const legs=joint(pose)
  legs.scale.set(.882,legScale,.926)
  const thigh=joint(legs,s*.109,0)
  const shin=joint(thigh,0,-.441)
  const ankle=joint(shin,0,-.406)
  ankle.scale.set(.916,1,.849)
  const flap=joint(torso,0,.03,0)
  const sleeve=makeArm(upper,lower,mat,s)
  const trousers=makeLeg(thigh,shin,ankle,mat,s)
  const flow=makeFlap(flap,s,mat)

  const aim=V(), elbow=V(), bend=V(), fist=V()
  function reach(target) {
    const length=clamp(target.length(),.119,biceps+forearm-.001)
    aim.copy(target).normalize()
    bend.set(.24*s,-.51,1.1)
    bend.addScaledVector(aim,-aim.dot(bend)).normalize()
    const along=(length*length+biceps*biceps-forearm*forearm)/(2*length)
    const rise=Math.sqrt(Math.max(biceps*biceps-along*along,0))
    elbow.copy(aim).multiplyScalar(along).addScaledVector(bend,rise)
    lower.position.copy(upper.position).add(elbow)
    upper.quaternion.setFromUnitVectors(down,elbow.normalize())
    fist.copy(upper.position).addScaledVector(aim,length)
    lower.quaternion.setFromUnitVectors(down,elbow.subVectors(fist,lower.position).normalize())
    sleeve()
    trousers()
    return fist
  }
  return {s,thigh,shin,ankle,flap,flow,reach}
}

/**
 * The controller owns root position and yaw. A yaw of zero faces -Z.
 * update receives seconds, normalized speed, air state, and action phases
 * in [0,1]. attack is the one-based combo step and progress its local phase.
 * Read tip and base in world space after updating to draw the blade trail.
 */
export function createHero() {
  const root=new T.Group()
  root.name='Warden'
  const mat=new T.MeshPhongMaterial({
    vertexColors:true,side:T.DoubleSide,shininess:39,specular:0x56637a
  })
  // Grazing light picks out the leather seams even in the city's shadows.
  mat.onBeforeCompile=shader=>{
    const token='#include <opaque_fragment>'
    shader.fragmentShader=shader.fragmentShader.replace(token,`
      float rimPower=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.7);
      outgoingLight+=diffuseColor.rgb*.112+vec3(.096,.168,.241)*rimPower;
      ${token}
    `)
  }
  const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const model=joint(root)
  model.scale.setScalar(1.071)
  const pose=joint(model,0,.95)
  const torso=joint(pose)
  torso.scale.set(.87,1.012,.928)
  const neck=joint(torso,0,.577)
  const head=joint(neck,0,.171,-.028)
  head.scale.set(.851,.79,.814)
  const grip=joint(pose)
  makeTorso(torso,mat)
  const eyes=makeFace(head,mat,glow)
  const hair=joint(head)
  makeHair(hair,mat)
  const scarves=[makeScarf(torso,mat,false),makeScarf(torso,mat,true)]
  const limbs=[makeLimb(torso,pose,-1,mat),makeLimb(torso,pose,1,mat)]
  const {tip,base,charm,bloom,equip}=makeKey(grip,mat,glow)
  const wish=V(), attackHand=V(), counterGrip=new T.Quaternion()
  let phase=0, run=0, air=0, fall=0, chain=false
  let flutter=0, trailing=0, impact=0, descending=false, secondJump=0

  function update(dt, state={}) {
    equip(state.blade)
    const {time=0,speed=0,airborne=false,vy=0,attack=0,progress=0,dodge=0,hit=0,cast=0,dead=false}=state
    const p=clamp(progress,0,1)
    const swing=attack ? smooth(p,.19,.696) : 0
    // A buffered backhand continues directly from the first cut's release.
    if(attack===1 && state.queued && p<.8) chain=true
    if(!attack || attack>2 || (attack===2 && p>.16)) chain=false
    const windup=chain && attack===2 ? 1 : smooth(p,0,.16)
    const release=chain && attack===1 ? 1 : 1-smooth(p,.69,1)
    const cut=attack ? windup*release : 0
    const roll=sin(PI*clamp(dodge,0,1))
    const rollLift=.177*smooth(dodge,.246,.406)*(1-smooth(dodge,.417,.542))
    const spell=cast ? smooth(cast,0,.22)*(1-smooth(cast,.69,1)) : 0
    const present=Math.max(0,1-Math.max(roll,cut,spell,hit))
    const target=clamp(speed,0,1)
    run=T.MathUtils.damp(run,dead?0:target,13,dt)
    air=T.MathUtils.damp(air,airborne?1:0,19,dt)
    secondJump=T.MathUtils.damp(secondJump,airborne&&state.jumps===2?1:0,14,dt)
    fall=T.MathUtils.damp(fall,dead?1:0,6,dt)
    if(descending&&!airborne)impact=1
    descending=airborne&&vy<0
    impact=T.MathUtils.damp(impact,0,13,dt)
    flutter=T.MathUtils.damp(flutter,run,6.4,dt)
    phase+=dt*(8.1+run*6.66)*smooth(run,0,.4)
    const walk=run*present*(1-air)
    const jump=air*present
    const stride=sin(phase), bounce=cos(phase)
    const breath=sin(time*2.9)
    const lift=Math.tanh(vy*.16)
    const strike=sin(PI*swing)
    let slashYaw=0, slashPitch=0, handHeight=0, twist=0, bank=0
    // Diagonal forehand, rising backhand, launcher, then a full pirouette.
    if(attack === 1) {
      slashYaw=mix(-.51,3.54,swing)
      slashPitch=mix(.66,-.41,swing)
      handHeight=mix(.064,-.237,swing)
      twist=mix(-.73,1.22,swing)
      bank=mix(-.21,.16,swing)
    } else if(attack === 2) {
      slashYaw=mix(3.43,-.36,swing)
      slashPitch=mix(-.36,.41,swing)
      handHeight=mix(-.211,.045,swing)
      twist=mix(1.13,-.86,swing)
      bank=mix(.24,-.26,swing)
    } else if(attack === 3) {
      slashYaw=mix(.18,2.52,swing)
      slashPitch=mix(-.697,1.186,swing)
      handHeight=mix(-.243,.312,swing)
      twist=mix(-.58,.69,swing)
      bank=.26-.41*swing
    } else if(attack === 4) {
      slashYaw=.755+.7*swing
      slashPitch=mix(.486,-.29,swing)
      handHeight=.1-.29*swing
      twist=mix(-.486,.575,swing)
      bank=.18*sin(PI*swing)
    }
    const spin=attack===4 ? -1.03*smooth(p,0,.19)+2*PI*smooth(p,.186,.851)+1.03*smooth(p,.78,1) : 0
    const idleYaw=-.365+.036*sin(time*1.76)
    const rest=present*(1-run)*(1-air)
    const lean=-.329*walk-jump*(.116+.116*lift)-.16*cut-.185*cut*strike+.267*hit-.933*roll-.652*fall-.167*impact
    const turn=idleYaw*rest-.244*walk*(stride+.18*bounce)+twist*cut-.66*spell+(-.28+.61*secondJump)*jump
    trailing=T.MathUtils.damp(trailing,twist*cut,9.3,dt)
    pose.position.x=-.028*rest+.029*walk*bounce
    pose.position.y=1.012+.006*breath*rest+walk*(.057*stride*stride-.082)-.076*impact
      -.075*cut-.069*strike*cut-.056*roll+rollLift-.414*fall+.041*hit
    pose.rotation.set(-2*PI*smooth(dodge,0,1),spin,.097*hit,'YXZ')
    torso.rotation.set(lean,turn,-.048*rest+.065*walk*bounce+bank*cut+.1*spell+(-.102+.258*secondJump)*jump,'YXZ')
    neck.rotation.set(-.052-lean*.72+.115*hit-.53*fall-1.08*roll,-turn*.79,-bank*.59*cut-.22*hit)
    neck.rotation.y+=.077*sin(time*1.134)*(1-run)*present
    const blink=Math.max(fall,1-smooth(Math.abs(time%4.363-2.614),.018,.088))
    eyes.scale.y=1-.93*blink
    eyes.position.y=-.038*blink
    hair.rotation.x=.021*breath+.055*walk*sin(phase*2)-.08*jump*lift-.15*impact
    hair.rotation.z=.023*sin(time*3.4)+.034*walk*bounce+.062*(trailing-twist*cut)
    for(const limb of limbs) {
      const {s,thigh,shin,ankle,flap}=limb
      const step=stride*s
      const knee=Math.max(0,bounce*s)
      const leading=(s===1?1:0)
      // Solve each leg to the sole. The supporting foot stays level while
      // the hips dip on contact and the trailing knee folds into the stride.
      const spread=s*(.142+.152*cut-.114*walk)+.041*rest
      const forward=s*(.138+.192*cut)*(1-walk)+walk*(step*.546-knee*.152)-.046*rest
      const height=(pose.position.y/legScale-.115-walk*(.021+.293*knee)-.047*knee*walk*walk)/cos(spread)
      const flex=Math.acos(clamp((height*height+forward*forward-.441**2-.406**2)/(2*.441*.406),-.99,.998))
      const hip=Math.atan2(forward,height)+Math.atan2(.406*sin(flex),.441+.406*cos(flex))
      const raised=leading ? 1-secondJump : secondJump
      let thighAngle=mix(hip,mix(-.216-.164*lift,.914+.466*lift,raised),jump)
      let shinAngle=mix(-flex,mix(-.969-.41*lift,-1.03-.19*lift,raised),jump)
      thighAngle=mix(mix(thighAngle,1.928,roll),leading?1.52:0,fall)
      shinAngle=mix(mix(shinAngle,-2.14,roll),leading?-1.49:-2.03,fall)
      thigh.rotation.set(thighAngle,-s*(.134+.24*cut+.144*rest-.091*walk),spread,'YZX')
      shin.rotation.x=shinAngle
      const pitchFoot=-walk*(.113+.751*knee)-jump*.423-roll*.398
      ankle.rotation.set(mix(pitchFoot,!leading?-1.96:-.02,fall)-thighAngle-shinAngle,0,-spread)
      flap.rotation.x=-.075-.449*flutter-.222*air+.138*walk*step+.028*sin(time*2.4+s*.6)-.212*cut
      flap.rotation.z=s*(.009+.121*flutter+.122*cut)+.022*sin(time*2.7+s)
      flap.rotation.y=-turn*.52+.189*trailing
      limb.flow(time,walk,step,trailing,air)
      if(s===1) {
        wish.set(.237+.012*breath,-.507+.01*breath,.046)
        wish.lerp(attackHand.set(.185,-.341+.076*stride,.32+.148*stride),walk)
        wish.lerp(attackHand.set(.385,-.192+.211*lift+.202*secondJump,.268-.29*secondJump),jump)
        // Keep the forearm outside the torso even at the end of the follow-through.
        const yaw=clamp(slashYaw-twist,.22,2.27)
        const reach=Math.sqrt(Math.max(.04,.596*.596-handHeight*handHeight))
        wish.lerp(attackHand.set(cos(yaw)*reach,handHeight,-sin(yaw)*reach),cut)
        wish.lerp(attackHand.set(.348,-.17,.23),spell)
        wish.lerp(attackHand.set(.283,-.072,-.263),roll)
        wish.lerp(attackHand.set(.367,-.171,-.093),hit)
        wish.lerp(attackHand.set(.28,-.43,-.151),fall)
        grip.position.copy(limb.reach(wish)).multiply(torso.scale).applyQuaternion(torso.quaternion)
      } else {
        wish.set(-.149,-.546+.014*breath,-.086)
        wish.lerp(attackHand.set(-.087,-.275+.131*stride,-.161-.407*stride-.035*bounce),walk)
        wish.lerp(attackHand.set(-.476,.052+.314*lift-.264*secondJump,-.192+.322*secondJump),jump)
        wish.lerp(attackHand.set(-.32,-.17,.35*twist),cut)
        wish.lerp(attackHand.set(.015,.083,-.526),spell)
        wish.lerp(attackHand.set(.053,-.048,-.404),roll)
        wish.lerp(attackHand.set(-.365,-.178,-.063),hit)
        wish.lerp(attackHand.set(-.126,-.447,-.195),fall)
        limb.reach(wish)
      }
    }
    let yaw=-.187-.816*walk-.563*jump-.415*spell-.021*breath-.046*walk*bounce
    let pitch=-.39+.083*walk+.051*stride*walk+(.304+.138*lift+.276*secondJump)*jump+.229*spell+.017*breath
    yaw=mix(mix(yaw,slashYaw,cut),.037,roll)
    pitch=mix(mix(pitch,slashPitch,cut),-.062,roll)
    const tilt=.049+.32*walk+cut*(1.12-.33*strike)+.27*hit
    grip.rotation.set(tilt,mix(yaw,-.39,fall),mix(pitch,-.09,fall),'YZX')
    counterGrip.copy(grip.quaternion).invert()
    charm.rotation.set(.05+.141*sin(time*3.1)+.907*run,0,.189*sin(time*3.83)+.39*cut*twist)
    charm.quaternion.premultiply(counterGrip)
    for(const scarf of scarves) scarf(time,flutter,trailing,air)
    bloom.opacity=.52+.087*breath+.41*cut
    mat.emissive.setRGB(hit*.85,hit*.128,hit*.08)
  }
  update(0)
  return { root, update, tip, base }
}
