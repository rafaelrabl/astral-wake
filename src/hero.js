import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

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
    [-.166,.021,.025,-.126,0,0xde8f74],[-.148,.074,.061,-.093],
    [-.111,.126,.118,-.048],[-.067,.157,.157,-.016],[.012,.17,.176,-.002],
    [.092,.16,.164],[.158,.098,.108],[.177,.043,.045]
  ],18)
  face.tri([-.013,-.089,-.171],[0,-.076,-.189],[.012,-.089,-.17],0xdf8868)
  face.line(0x9d5157,[[-.033,-.114,-.165],[0,-.117,-.167],[.027,-.113,-.165]],.0026)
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
  const lilac = 0x7d8bad, pearl = 0xd3dfed, hi = 0xf6fcff
  hair.loft(lilac, [
    [-.174,.09,.062,.066],[-.125,.159,.119,.071],
    [-.038,.194,.16,.054,0,silver],[.045,.205,.211,.021,0,ice],
    [.139,.172,.177,.024,0,pearl],[.207,.084,.093,.017,0,hi]
  ],16)
  // Sculpted tufts, each with a shadow glint and a sharp highlight plane.
  function lock(start, middle, end, w, side, base, shaft, point, lift) {
    const m = V(...middle), tip = V(...end), root = V(...start)
    const axis = V(...side).normalize()
    const normal = V(...lift).normalize()
    const ring = (o, r) => [
      o.clone().addScaledVector(axis,-r).toArray(),
      o.clone().addScaledVector(normal,r*.58).addScaledVector(axis,-r*.2).toArray(),
      o.clone().addScaledVector(axis,r).toArray(),
      o.clone().addScaledVector(normal,-r*.62).toArray()
    ]
    const a=ring(root,w*.69), b=ring(m,w)
    const near=ring(m.clone().lerp(tip,.53).addScaledVector(normal,-.007),w*.41)
    const cols=[shaft,point,base,lilac]
    for (let i=0; i<4; i++) {
      const j=(i+1)%4
      hair.quad(a[i],a[j],b[j],b[i],base,cols[i])
      hair.quad(b[i],b[j],near[j],near[i],cols[i],i<2?point:base)
      hair.tri(near[i],near[j],end,i<2?point:base)
    }
  }
  for (let tier=0; tier<3; tier++) {
    const count = [9,11,9][tier]
    for (let i=0; i<count; i++) {
      const a = (i/(count-1)-.5) * [3.27,3.98,4.52][tier] + .04 * sin(i*8+tier)
      const sweep = .17 * sin(i*21.35+tier*5.45) - .14
      const length = [.21,.277,.287][tier] + .04 * sin(i*9.38+tier) + .032*cos(a)
      const pt = (r, y, da=0) => [r*sin(a + da), y, r*cos(a+da)+.008]
      const b = [.023,.114,.151][tier]
      const h = [-.202,-.087,.078][tier] + .051*cos(i*3.48 + tier) + .042*cos(a*3.3)
      lock(pt(.117,b),pt([.184,.195,.18][tier],[-.084,.018,.137][tier],sweep*.35),
        pt(length,h,sweep),[.078,.08,.096][tier], [cos(a),0,-sin(a)],
        tier===0 ? shadow : lilac, tier===0 ? silver : pearl, tier===0 ? 0xb5c6e8 : hi,
        [sin(a),tier===0?.12:.62,cos(a)])
    }
  }
  for (let i=0; i<7; i++) {
    const a = i*PI*2/7
    lock([.04*sin(a),.101,.021+.055*cos(a)],[.092*sin(a),.208,.024+.102*cos(a)],
      [.202*sin(a-.55)-.026,.255+.049*cos(3*a),.046+.205*cos(a-.55)],
      .087,[cos(a),0,-sin(a)],silver,pearl,hi,[sin(a),.91,cos(a)])
  }
  // Offset fringe and long side locks leave both eyes visible.
  for (const [x, end, y, z, w] of [
    [-.151,-.189,-.147,-.103,.054],[.151,.179,-.109,-.128,.062],
    [-.129,-.165,-.062,-.164,.061],[.119,.143,-.059,-.166,.058],
    [-.062,-.114,.011,-.222,.071],[.058,.09,.002,-.215,.063],
    [.018,-.028,-.057,-.231,.065]
  ]) {
    const flank = Math.abs(x)>.145
    lock([x*.46,.163,-.071],[x,.067,flank?-.116:-.193+Math.abs(x)*.27],
      [end,y,z],w,[1,0,x*5],silver,pearl,ice,[x*4,.36,-1])
  }
  hair.build(head,mat)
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
    [-.102,.182,.128],[-.04,.179,.127],[.101,.153,.106,0,0,ink],
    [.202,.16,.109],[.367,.207,.142,0,0,blue],[.46,.236,.127],
    [.519,.205,.094],[.557,.104,.081]
  ],16)
  body.loft(0xe69780,[[.489,.083,.086],[.694,.081,.078]])
  for (const s of [-1,1]) {
    // jacket front and piping
    body.quad([.026*s,.115,-.112],[.098*s,.125,-.091],[.177*s,.46,-.087],[.027*s,.49,-.138],ink,blue)
    body.line(platinum,[[s*.026,.109,-.114],[s*.036,.311,-.145],[s*.084,.473,-.135],[s*.15,.509,-.104]],.009)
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
  body.loft(ink,[[.033,.181,.135],[.125,.176,.129]])
  for (const s of [-1,1]) {
    const slant = (p, a) => [p[0],p[1]+s*.054*sin(a),p[2]]
    body.loft(s<0 ? hide : night, [[.031,.19,.151],[.084,.187,.144]],16,slant)
    body.loft(s<0 ? pewter : platinum, [[.073,.191,.15],[.08,.191,.15]],16,slant)
    for(let i=0;i<3;i++) body.orb(platinum,s*(.08+i*.034),.062+s*(.021+.012*i),.138-i*.015,.009,.009,.008,5)
  }
  for(const s of [-1,1]) {
    body.diamond(platinum,0,.062,s*.157,.063,.056,.008)
    body.diamond(ink,0,.062,s*.168,.045,.04)
    body.diamond(glint,0,.062,s*.17,.023,.019)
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
  body.loft(ruby,[[.44,.125,.115,0,0,wine],[.485,.212,.162],[.54,.185,.15,0,0,red],
    [.585,.149,.124],[.614,.121,.109,0,0,coral]],16,fold)
  body.loft(wine,[[.495,.214,.164],[.554,.187,.154,0,0,red]],16,fold)
  body.loft(red,[[.548,.194,.162],[.591,.186,.143,0,0,coral],[.613,.129,.117,0,0,ruby]],16,fold)
  body.orb(ruby,-.126,.537,.131,.079,.078,.073)
  body.orb(platinum,-.136,.548,.193,.038,.038,.026,7)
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
    const t=v*(1-.226*u*u+.035*sin(PI*u))
    const x=.003+.054*t*t+u*(.177+.118*t)
    const y=-.746*t
    const z=.153+.195*t-.07*u*u-.114*u*u*t+.018*sin(2.94*PI*u+.94*t)*t
    return [s*x,y,z+d]
  }
  // Lapped skirt panels with a high vent and dark satin lining.
  for(let i=0;i<16;i++) {
    const v=i/16, w=v+1/16
    for(let j=0;j<20;j++) {
      const u=j/20, r=u+.05
      const c=j<1 ? shadow : j===19 ? trim : j===18 ? ink : 0x11141e
      flap.quad(cloth(u,v),cloth(r,v),cloth(r,w),cloth(u,w),c,i===15 ? blue : c)
    }
    const a=cloth(1,v), b=cloth(1,w)
    const side=(t,k)=>[s*(.184+.123*t-.014*k),-t*(.578-.092*k),.086-.194*k+.061*t]
    flap.quad(a,side(v,.54),side(w,.54),b,blue,night)
    flap.quad(side(v,.54),side(v,1),side(w,1),side(w,.54),night,ink)
    flap.line(pewter,[side(v,1),side(w,1)],.005,4)
  }
  const inlay=(u,v)=>cloth(u,v,.006)
  // Silver hooked feathers fan into a crescent along the hem.
  filigree(flap,inlay,[[.09,.987,.015],[.29,.94,.095],[.56,.903,.185],[.737,.833,.183],
    [.834,.753,.105],[.809,.693,.056],[.683,.648,0]],ice)
  filigree(flap,inlay,[[.594,.906,.16],[.376,.865,.107],[.293,.802,.064],
    [.315,.738,.036],[.467,.699,0]],platinum)
  filigree(flap,inlay,[[.935,.943,0],[.952,.801,.034],[.898,.681,.065],
    [.748,.609,.106],[.558,.545,.125],[.432,.437,.079],[.438,.312,.023],[.511,.222,0]],silver)
  filigree(flap,inlay,[[.57,.571,.116],[.418,.566,.083],[.224,.507,.035],[.157,.405,0]],ice)
  filigree(flap,inlay,[[.432,.448,.054],[.562,.402,.074],[.765,.298,.035],[.792,.152,0]],platinum)
  filigree(flap,inlay,[[.661,.626,0],[.504,.694,.091],[.574,.786,0]],ice)
  filigree(flap,inlay,[[.171,.853,0],[.109,.724,.025],[.12,.558,.026],[.067,.109,0]],steel)
  filigree(flap,inlay,[[.742,.543,0],[.868,.464,.036],[.915,.067,0]],steel)
  for(let i=0;i<20;i++) {
    const a=i/20, b=a+.05
    flap.quad(inlay(a,.978),inlay(b,.978),inlay(b,.989),inlay(a,.989),silver)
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

function makeArm(upper, lower, mat, s) {
  const a = new Surface(), b = new Surface()
  a.loft(night,[[-.29,.061,.061],[-.22,.075,.076],[-.145,.088,.092],[-.07,.098,.097],
    [.023,.093,.092,0,0,blue],[.066,.061,.071],[.082,.021,.024]])
  a.loft(ink,[[-.224,.083,.081],[-.174,.092,.096]])
  a.loft(steel,[[-.204,.091,.093],[-.194,.091,.091]])
  a.loft(ink,[[-.136,.091,.096],[-.059,.11,.112],[.018,.104,.103,0,0,blue],[.067,.079,.076],[.09,.021,.024]])
  a.loft(pewter,[[-.126,.099,.103],[-.116,.102,.107,0,0,silver]])
  for(const side of [-1,1]) {
    const shoulder=(x,y)=>[s*x,y,side*(.119-3.85*x*x-Math.max(0,y)*.22)]
    filigree(a,shoulder,[[-.034,.058,0],[.017,.005,.024],[.01,-.043,.014],
      [-.022,-.067,.015],[-.039,-.106,0]],platinum)
    filigree(a,shoulder,[[.062,.018,0],[.063,-.042,.009],[.034,-.064,.02],[.037,-.107,0]],ice)
  }
  a.rod(steel,[s*.101,.023,0],[s*.099,-.112,0],.007)
  b.loft(ink,[[-.294,.047,.05],[-.201,.049,.052],[-.151,.065,.062],[-.043,.078,.077],[.045,.046,.045]])
  b.loft(blue,[[-.185,.063,.065],[-.098,.089,.088],[-.045,.091,.092]])
  b.loft(pewter,[[-.075,.095,.092],[-.061,.095,.093,0,0,platinum]])
  b.loft(night,[[-.208,.066,.068,0,0,ink],[-.188,.071,.074,0,0,shadow],[-.139,.083,.082],[-.101,.094,.094]])
  b.loft(ink,[[-.229,.066,.067],[-.192,.069,.069]])
  b.loft(steel,[[-.218,.07,.07],[-.208,.07,.07]])
  for(const side of [-1,1]) {
    const cuff=(x,y)=>[s*x,y,side*(.124+.219*y-4*x*x)]
    filigree(b,cuff,[[.003,-.217,0],[.024,-.174,.013],[.019,-.132,.014],
      [-.01,-.1,.008],[-.028,-.053,0]],silver)
    filigree(b,cuff,[[-.031,-.165,0],[-.021,-.134,.014],[.003,-.112,0]],glint)
  }
  b.orb(night,0,-.272,0,.067,.069,.071)
  b.orb(blue,-s*.039,-.262,-.042,.035,.052,.034,7)
  for(let i=0;i<4;i++) b.orb(ink,-s*.019,-.311,(i-1.5)*.026,.049,.031,.018,6)
  a.build(upper,mat,true)
  b.build(lower,mat,true)
}

function makeLeg(thigh, shin, ankle, mat, s) {
  const a=new Surface(), b=new Surface(), foot=new Surface()
  a.loft(night,[[-.459,.079,.08],[-.38,.092,.098],[-.26,.105,.112,0,0,blue],
    [-.14,.111,.117],[-.048,.108,.107],[.036,.088,.086]])
  a.loft(ink,[[-.34,.107,.112],[-.239,.112,.119]])
  const angle = (p,t)=>[p[0],p[1]+.027*s*sin(t),p[2]]
  a.loft(hide,[[-.267,.115,.121],[-.218,.116,.127]],12,angle)
  a.loft(platinum,[[-.226,.117,.127],[-.218,.117,.127]],12,angle)
  a.orb(platinum,s*.104,-.209,.011,.018,.024,.024,6)
  a.line(trim,[[s*.064,-.324,.084],[s*.078,-.23,.085],[s*.085,-.067,.073]],.009)
  b.loft(ink,[[-.409,.086,.091],[-.305,.084,.085],[-.147,.098,.103,.015,0,blue],
    [-.052,.085,.092],[.038,.082,.084]])
  b.loft(blue,[[-.349,.093,.106],[-.251,.096,.107,.01],[-.109,.112,.118,.007]])
  b.loft(platinum,[[-.142,.113,.119,.007,0,pewter],[-.118,.114,.118,.007,0,glint]])
  b.loft(ink,[[-.218,.105,.115,.011,0,wine],[-.18,.114,.12,.012,0,blue]])
  b.loft(night,[[-.192,.116,.121,.011],[-.161,.114,.12,.011]])
  b.orb(shadow,0,-.006,-.079,.089,.092,.053,7)
  b.diamond(silver,0,-.002,-.133,.075,.096)
  b.diamond(night,0,-.002,-.139,.043,.063)
  b.line(steel,[[s*.096,-.321,0],[s*.114,-.208,.007],[s*.112,-.122,.016]],.016)
  b.diamond(steel,0,-.218,.13,.04,.067)
  b.diamond(platinum,0,-.218,.133,.024,.047)
  foot.loft(ink,[[-.115,.103,.179,-.055],[-.089,.115,.202,-.064],[-.044,.116,.202,-.064]])
  foot.loft(ink,[[-.073,.117,.203,-.064],[-.056,.117,.204,-.064,0,pewter]])
  foot.loft(night,[[-.048,.116,.203,-.063],[-.002,.11,.195,-.061,0,blue],[.025,.105,.157,-.036],
    [.059,.095,.102,-.007],[.108,.093,.101]])
  foot.loft(shadow,[[-.05,.11,.096,-.174],[.001,.101,.092,-.167,0,trim],[.019,.091,.073,-.164,0,shadow]])
  foot.loft(ink,[[.022,.114,.132,-.012],[.074,.12,.131,-.007],[.101,.107,.111]])
  foot.loft(platinum,[[.05,.12,.133,-.008],[.063,.121,.133,-.008,0,glint]])
  foot.orb(trim,0,-.022,.129,.072,.036,.018,8)
  a.build(thigh,mat,true)
  b.build(shin,mat,true)
  foot.build(ankle,mat,true)
}

function makeKey(grip, mat, glow) {
  const key=new Surface(), shine=new Surface()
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
  key.build(grip,mat)
  shine.build(grip,glow)
  const charm = joint(grip,-.3)
  const links=new Surface()
  for(let i=0;i<5;i++) {
    const y = -.035*i
    links.line(i%2?glint:platinum,[[0,y,0],[-.014,y-.02,0],[0,y-.044,0],[.014,y-.02,0],[0,y,0]],.006)
  }
  links.diamond(glint,0,-.227,.012,.05,.083,.024)
  links.diamond(glint,0,-.227,.013,.072,.028,.026)
  links.diamond(cyan,0,-.227,.016,.029,.045,.032)
  links.build(charm,mat)
  // A soft corona around the cut crystal, visible from every angle.
  const pixels=new Uint8Array(64*64*4)
  for(let y=0;y<64;y++) for(let x=0;x<64;x++) {
    const r=Math.hypot(x-31.5,y-31.5)/32
    pixels.set([255,255,255,Math.round(255*Math.pow(Math.max(0,1-r),2.25))],(y*64+x)*4)
  }
  const map=new T.DataTexture(pixels,64,64)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const bloom=new T.SpriteMaterial({map,color:0x42efff,blending:T.AdditiveBlending,transparent:true,opacity:.6,depthWrite:false})
  for (const [x,r] of [[.217,.51],[1.365,.66]]) {
    const aura=new T.Sprite(bloom)
    aura.position.x=x
    aura.scale.setScalar(r)
    grip.add(aura)
  }
  return { charm, bloom, base:joint(grip,.252), tip:joint(grip,1.746) }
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
      const width=(second?.053:.081)*(1.12-.22*t)
      const wave=phase-6.5*t
      const x=-.136-t*(second?.51:.966)*(1-.68*run)+t*(.078*sin(wave)+.21*twist)
      const y=.55-t*(second?.72:.474)*(1-.93*run-.6*air)+.075*sin(5*t)+t*.1*sin(wave)
      const z=.164+t*(.57+run*.82)+t*(.13*cos(wave)+twist*.18)
      const fold=.49*sin(wave)
      for (const i of stations[row]) {
        const v=uv[i+1], w=width*v
        pos.array[i]=x-w*.25
        pos.array[i+1]=y+w*.95
        pos.array[i+2]=z+w*fold+.016*(1-Math.abs(v))
      }
    }
    pos.needsUpdate=true
    geo.computeVertexNormals()
  }
}

// A two-link shoulder solve keeps the sword hand planted during a cut.
function makeLimb(torso, pose, s, mat) {
  const upper=joint(torso,s*.235,.451,.004)
  const lower=joint(torso)
  const legs=joint(pose)
  legs.scale.set(.89,1.035,.928)
  const thigh=joint(legs,s*.109,0)
  const shin=joint(thigh,0,-.441)
  const ankle=joint(shin,0,-.406)
  ankle.scale.set(.916,1,.849)
  const flap=joint(torso,0,.03,0)
  makeArm(upper,lower,mat,s)
  makeLeg(thigh,shin,ankle,mat,s)
  const flow=makeFlap(flap,s,mat)

  const aim=V(), elbow=V(), bend=V(), fist=V()
  function reach(target) {
    const length=clamp(target.length(),.119,.548)
    aim.copy(target).normalize()
    bend.set(.38*s,-1,.88)
    bend.addScaledVector(aim,-aim.dot(bend)).normalize()
    const along=(length*length+.28*.28-.27*.27)/(2*length)
    const rise=Math.sqrt(Math.max(.28*.28-along*along,0))
    elbow.copy(aim).multiplyScalar(along).addScaledVector(bend,rise)
    lower.position.copy(upper.position).add(elbow)
    upper.quaternion.setFromUnitVectors(down,elbow.normalize())
    fist.copy(upper.position).addScaledVector(aim,length)
    lower.quaternion.setFromUnitVectors(down,elbow.subVectors(fist,lower.position).normalize())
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
  torso.scale.set(.887,1.055,.938)
  const neck=joint(torso,0,.577)
  const head=joint(neck,0,.171,-.028)
  head.scale.set(.884,.757,.809)
  const grip=joint(pose)
  makeTorso(torso,mat)
  const eyes=makeFace(head,mat,glow)
  const hair=joint(head)
  makeHair(hair,mat)
  const scarves=[makeScarf(torso,mat,false),makeScarf(torso,mat,true)]
  const limbs=[makeLimb(torso,pose,-1,mat),makeLimb(torso,pose,1,mat)]
  const {tip,base,charm,bloom}=makeKey(grip,mat,glow)
  const wish=V(), attackHand=V(), counterGrip=new T.Quaternion()
  let phase=0, run=0, air=0, fall=0, chain=false

  function update(dt, state={}) {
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
    fall=T.MathUtils.damp(fall,dead?1:0,6,dt)
    phase+=dt*(10.3+run*4.8)*Math.min(1,run*3)
    const walk=run*present*(1-air)
    const jump=air*present
    const stride=sin(phase), bounce=cos(phase)
    const breath=sin(time*2.9)
    const lift=clamp(vy*.115,-1,1)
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
    const idleYaw=-.206+.042*sin(time*1.76)
    const lean=-.31*walk-.137*jump-.16*cut-.185*cut*strike+.267*hit-.933*roll-.652*fall
    const turn=idleYaw*present-.211*walk*stride+twist*cut-.66*spell
    pose.position.y=.964+.007*breath*present+walk*(.064*bounce*bounce-.09)
      -.075*cut-.069*strike*cut-.056*roll+rollLift-.351*fall+.021*hit
    pose.rotation.set(-2*PI*smooth(dodge,0,1),spin,.097*hit,'YXZ')
    torso.rotation.set(lean,turn,.04*present+bank*cut+.1*spell,'YXZ')
    neck.rotation.set(-.052-lean*.72+.115*hit-.53*fall-1.08*roll,-turn*.79,-bank*.59*cut-.22*hit)
    neck.rotation.y+=.077*sin(time*1.134)*(1-run)*present
    const blink=Math.max(fall,1-smooth(Math.abs(time%4.363-2.614),.018,.088))
    eyes.scale.y=1-.93*blink
    eyes.position.y=-.038*blink
    hair.rotation.x=.021*breath+.055*walk*sin(phase*2)-.08*jump*lift
    for(const limb of limbs) {
      const {s,thigh,shin,ankle,flap}=limb
      const step=stride*s
      const knee=Math.max(0,bounce*s)
      const leading=(s===1?1:0)
      // Solve each leg to the sole. The supporting foot stays level while
      // the hips dip on contact and the trailing knee folds into the stride.
      const spread=s*(.146+.151*cut-.088*walk)
      const forward=s*(.132+.192*cut)*(1-walk)+walk*(step*.556-knee*.162)
      const height=(pose.position.y/1.035-.115-walk*(.022+.348*knee))/cos(spread)
      const flex=Math.acos(clamp((height*height+forward*forward-.441**2-.406**2)/(2*.441*.406),-.99,.998))
      const hip=Math.atan2(forward,height)+Math.atan2(.406*sin(flex),.441+.406*cos(flex))
      let thighAngle=mix(hip,leading ? 1.15+.204*lift : -.232,jump)
      let shinAngle=mix(-flex,leading ? -.955 : -1.289,jump)
      thighAngle=mix(mix(thighAngle,1.928,roll),leading?1.52:0,fall)
      shinAngle=mix(mix(shinAngle,-2.14,roll),leading?-1.49:-2.03,fall)
      thigh.rotation.set(thighAngle,-s*(.164+.24*cut),spread,'YZX')
      shin.rotation.x=shinAngle
      const pitchFoot=-walk*(.113+.751*knee)-jump*.423-roll*.398
      ankle.rotation.set(mix(pitchFoot,!leading?-1.96:-.02,fall)-thighAngle-shinAngle,0,-spread)
      flap.rotation.x=-.082-.464*run-.222*air+.143*walk*step+.025*breath-.204*cut
      flap.rotation.z=s*(.037+.091*run+.105*cut)+.029*sin(time*2.7)
      flap.rotation.y=-turn*.27
      limb.flow(time,walk,step,cut*twist,air)
      if(s===1) {
        wish.set(.161+.016*breath,-.455+.018*breath,.092)
        wish.lerp(attackHand.set(.181,-.338+.064*stride,.319+.116*stride),walk)
        wish.lerp(attackHand.set(.341,-.18,.285),jump)
        // Keep the forearm outside the torso even at the end of the follow-through.
        const yaw=clamp(slashYaw-twist,.22,2.27)
        const reach=Math.sqrt(Math.max(.04,.547*.547-handHeight*handHeight))
        wish.lerp(attackHand.set(cos(yaw)*reach,handHeight,-sin(yaw)*reach),cut)
        wish.lerp(attackHand.set(.348,-.17,.23),spell)
        wish.lerp(attackHand.set(.283,-.072,-.263),roll)
        wish.lerp(attackHand.set(.367,-.171,-.093),hit)
        wish.lerp(attackHand.set(.28,-.43,-.151),fall)
        grip.position.copy(limb.reach(wish)).multiply(torso.scale).applyQuaternion(torso.quaternion)
      } else {
        wish.set(-.107,-.474+.012*breath,-.125)
        wish.lerp(attackHand.set(-.096,-.251+.048*stride,-.139-.39*stride),walk)
        wish.lerp(attackHand.set(-.414,.027+.21*lift,-.233),jump)
        wish.lerp(attackHand.set(-.32,-.17,.35*twist),cut)
        wish.lerp(attackHand.set(.015,.083,-.526),spell)
        wish.lerp(attackHand.set(.053,-.048,-.404),roll)
        wish.lerp(attackHand.set(-.365,-.178,-.063),hit)
        wish.lerp(attackHand.set(-.126,-.447,-.195),fall)
        limb.reach(wish)
      }
    }
    let yaw=-.233-.849*walk-.563*jump-.415*spell-.017*breath
    let pitch=-.451+.06*walk+.035*stride*walk+.311*jump+.229*spell+.017*breath
    yaw=mix(mix(yaw,slashYaw,cut),.037,roll)
    pitch=mix(mix(pitch,slashPitch,cut),-.062,roll)
    const tilt=.049+.32*walk+cut*(1.12-.33*strike)+.27*hit
    grip.rotation.set(tilt,mix(yaw,-.39,fall),mix(pitch,-.09,fall),'YZX')
    counterGrip.copy(grip.quaternion).invert()
    charm.rotation.set(.05+.141*sin(time*3.1)+.907*run,0,.189*sin(time*3.83)+.39*cut*twist)
    charm.quaternion.premultiply(counterGrip)
    for(const scarf of scarves) scarf(time,run,twist*cut,air)
    bloom.opacity=.52+.087*breath+.41*cut
    mat.emissive.setRGB(hit*.85,hit*.128,hit*.08)
  }
  update(0)
  return { root, update, tip, base }
}
