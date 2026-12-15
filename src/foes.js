import * as T from 'three'

const PI = Math.PI
const TAU = 2 * PI
const { sin, cos, atan2 } = Math
const sides = [-1, 1]
const clamp = x => Math.max(0, Math.min(1, x))
function smooth(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}

const ink = 0x14102b, shade = 0x241846, violet = 0x503288, amethyst = 0x9267e7
const metal = 0x443c6c, gold = 0xe7a659
const ivory = 0xd8e8f5, pearl = 0xb5c7dc, chrome = 0x8196b9, frost = 0x93f4fa
const carbon = 0x0d1020, steel = 0x353c5e
const rose = 0xff218e, lilac = 0xff9bdb, pupil = 0xfff8bd, amber = 0xffad25

// All rigid pieces moving together are baked into a single draw. "Light" is
// the emission of each vertex, keeping the gems luminous even in silhouette.
function voidSilk() {
  return new T.ShaderMaterial({
    vertexColors: true, fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      pulse: { value: 0 }, charge: { value: 0 }, flash: { value: 0 },
    },
    vertexShader: `
      attribute float light;
      varying vec3 vColor, vNormal, vEye;
      varying float vLight;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        vNormal = normalMatrix * normal;
        vEye = -mvPosition.xyz;
        vColor = color;
        vLight = light;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float pulse, charge, flash;
      varying vec3 vColor, vNormal, vEye;
      varying float vLight;
      #include <fog_pars_fragment>
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vEye);
        float diffuse = dot(n, vec3(-.57,.72,.39));
        float rim = pow(1. - max(0., dot(n,v)), 3.);
        float shade = .46 + .27*smoothstep(-.4,.15,diffuse) + .49*smoothstep(.15,.55,diffuse);
        float glint = pow(max(0.,dot(n,normalize(vec3(-.53,.81,.32) + v))), 32.);
        vec3 c = vColor * shade + vec3(.136,.17,.285)*glint;
        c += rim * mix(vec3(.18,.15,.57),vec3(.13,.74,.98),smoothstep(.0,.8,n.y));
        c = mix(c, vColor*(1.+pulse*.12), min(vLight,1.)) + vColor * max(0.,vLight-1.);
        c += charge * (.13 + rim*.73 + .33*vLight) * vec3(1.,.04,.25);
        gl_FragColor = vec4(mix(c,vec3(1.,.93,.99), flash),1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

const ball = new T.SphereGeometry(1, 14, 9)
const stone = new T.OctahedronGeometry(1)
const color = new T.Color(), mat = new T.Matrix4(), norm = new T.Matrix3()
const q = new T.Quaternion(), p = new T.Vector3(), scl = new T.Vector3()
class Sculpt {
  constructor(palette){this.palette=palette}
  vertices = []
  normals = []
  colors = []
  lights = []
  indices = []

  append(geo, tint, light = 0, x = 0, y = 0, z = 0, a = 1, b = 1, c = 1, rx = 0, ry = 0, rz = 0) {
    mat.compose(p.set(x, y, z), q.setFromEuler(new T.Euler(rx, ry, rz)), scl.set(a, b, c))
    norm.getNormalMatrix(mat)
    const offset = this.vertices.length / 3
    color.set(this.palette?.get(tint)??tint)
    const { position, normal } = geo.attributes
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mat)
      this.vertices.push(p.x, p.y, p.z)
      p.fromBufferAttribute(normal, i).applyNormalMatrix(norm)
      this.normals.push(p.x, p.y, p.z)
      this.colors.push(color.r, color.g, color.b)
      this.lights.push(light)
    }
    const idx = geo.index?.array
    for (let i = 0; i < (idx ? idx.length : position.count); i++) {
      this.indices.push(offset + (idx ? idx[i] : i))
    }
  }

  ell(tint, x, y, z, a, b, c, rz = 0, ry = 0, rx = 0, light = 0) {
    this.append(ball, tint, light, x, y, z, a, b, c, rx, ry, rz)
  }

  gem(tint, x, y, z, a, b, c, light = 0, rz = 0, ry = 0, rx = 0) {
    this.append(stone, tint, light, x, y, z, a, b, c, rx, ry, rz)
  }

  ring(tint, x, y, z, radius, thickness, light = 0, rx = 0, ry = 0, rz = 0, arc = TAU) {
    this.append(new T.TorusGeometry(radius, thickness, 5, Math.max(8, Math.ceil(8 * arc)), arc),
      tint, light, x, y, z, 1, 1, 1, rx, ry, rz)
  }

  // Variable cross-section loft along a spine. A four-sided loft gives
  // a folded enamel feather. More facets give the taper of a horn or tendril.
  sweep(tint, points, light = 0, facets = 7) {
    const pos = [], idx = []
    const width = new T.Vector3(), tangent = new T.Vector3(), depth = new T.Vector3()
    const prev = new T.Vector3()
    for (let i = 0; i < points.length; i++) {
      const [x, y, z, r = 0, d = r] = points[i]
      const a = points[Math.max(0, i - 1)], b = points[Math.min(i + 1, points.length - 1)]
      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      width.set(tangent.y, -tangent.x, 0)
      if (width.lengthSq() < 0.0001) width.set(1, 0, 0)
      if (width.dot(prev) < 0) width.negate()
      prev.copy(width.normalize())
      depth.crossVectors(tangent, width)
      for (let k = 0; k < facets; k++) {
        const angle = k * TAU / facets
        p.set(x,y,z).addScaledVector(width, Math.max(r,.0001)*cos(angle))
          .addScaledVector(depth, Math.max(d,.0001)*sin(angle))
        pos.push(p.x, p.y, p.z)
        if (!i) continue
        const base = (i - 1) * facets, j = base + k, next = base + (k + 1) % facets
        idx.push(j, next, next + facets, j, next + facets, j + facets)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setIndex(idx)
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    const result = facets <= 4 ? geo.toNonIndexed() : geo
    result.computeVertexNormals()
    this.append(result, tint, light)
  }

  build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('light', new T.Float32BufferAttribute(this.lights, 1))
    geo.setIndex(this.indices)
    return geo
  }
}

function star(b, x, y, z, radius, tint = ivory) {
  b.gem(tint, x,y,z, radius, radius*.19, radius*.18, 1)
  b.gem(tint, x,y,z, radius*.26, radius*1.52, radius*.18, 1)
}

function imp(part) {
  part('body', 'root', 0, .45, 0, b => {
    b.ell(ink, 0,0,.06, .235,.32,.25, 0,0,-.28)
    b.ell(shade, 0,.13,-.04, .29,.14,.245)
    b.gem(violet, 0,.025,-.18, .18,.26,.115)
    b.gem(rose, 0,.02,-.286, .055,.117,.034, 1.1)
    for (const s of sides) {
      b.sweep(violet, [[0,.01,-.21,.021],[s*.17,.1,-.15,.037],[s*.35,.27,.11]], .08, 4)
      b.sweep(amethyst, [[0,-.065,-.246],[s*.113,.045,-.225,.022],[s*.24,.14,-.143]], .45, 4)
    }
  })
  part('head', 'body', 0,.39,-.105, b => {
    b.ell(ink, 0,0,0, .42,.332,.35)
    b.ell(shade, 0,.047,-.019, .415,.312,.35)
    b.ell(0x0e0a21, 0,-.04,-.142, .369,.246,.246)
    for (const s of sides) {
      // Swept ears with a luminous interior and flared cheek tufts.
      b.sweep(shade, [[s*.236,.088,0,.161,.13],[s*.33,.237,.018,.137,.109],
        [s*.422,.407,.056,.076,.073],[s*.471,.574,.108,.029],[s*.478,.697,.176]], 0, 9)
      b.sweep(violet, [[s*.238,.141,-.098],[s*.335,.245,-.095,.071,.021],
        [s*.416,.411,-.013,.044,.019],[s*.472,.58,.091]], 0, 4)
      b.sweep(rose, [[s*.308,.2,-.134],[s*.36,.313,-.087,.026,.007],
        [s*.43,.46,.015]], 1, 4)
      b.sweep(metal, [[s*.251,-.032,-.068,.088,.08],[s*.387,.004,-.027,.073,.082],
        [s*.546,.087,.048]], 0, 4)
      b.sweep(violet, [[s*.217,-.164,-.055,.066],[s*.346,-.133,-.064,.066],[s*.481,-.064,.048]], 0, 4)
      b.ell(amber, s*.151,-.049,-.369, .053,.121,.043, -s*.44, -s*.23, 0,1.14)
      b.ell(pupil, s*.147,-.046,-.397, .031,.086,.016, -s*.44, -s*.23, 0,1.18)
      b.sweep(amethyst, [[s*.069,.013,-.378],[s*.176,.083,-.337,.026,.027],
        [s*.263,.132,-.279,.022,.021],[s*.339,.227,-.206]], .2, 4)
      b.gem(rose,s*.276,-.094,-.302,.041,.013,.024,1,s*.43)
    }
    b.gem(gold,0,.164,-.352,.068,.108,.035,.15)
    b.gem(lilac,0,.164,-.38,.035,.076,.02,1)
  })
  for (const s of sides) {
    part('arm'+s, 'body', s*.235,.099,-.003, b => {
      b.sweep(ink, [[0,0,0,.08],[s*.12,-.15,.025,.062],[s*.161,-.262,-.055,.096],
        [s*.145,-.31,-.093,.11]])
      b.ell(shade,s*.147,-.293,-.103,.142,.153,.144)
      b.gem(violet,s*.166,-.25,-.17,.145,.154,.089,.02,s*.35)
      b.gem(rose,s*.17,-.257,-.254,.022,.072,.018,1.16,s*.24)
      for (let i = -1; i <= 1; i++) {
        const x = s*(.138 + i*.082)
        b.sweep(amethyst, [[x,-.32,-.149,.056],[x,-.391,-.215,.041],
          [x-s*.017,-.461+.041*Math.abs(i),-.291]], .25, 5)
      }
    })
    part('foot'+s, 'body', s*.134,-.126,.116, b => {
      b.ell(shade,0,-.105,.012, .126,.155,.145)
      b.ell(ink,s*.021,-.231,-.053, .127,.092,.194)
      b.gem(violet,s*.017,-.231,-.181,.097,.083,.101,.1)
    })
  }
  part('tail','body',0,-.029,.23,b => {
    b.sweep(shade, [[0,0,0,.059],[.135,.015,.216,.047],[.28,.074,.399,.034],
      [.382,.21,.484,.033],[.411,.33,.514,.033]])
    b.gem(violet,.414,.384,.52, .108,.194,.108,.05,-.135)
    b.gem(rose,.414,.396,.598,.055,.126,.055,1,-.135)
  })
}

function wisp(part) {
  part('body','root',0,1.29,0,b => {
    b.ell(carbon,0,0,0,.32,.393,.292)
    b.gem(pearl,0,-.021,-.119,.333,.468,.241)
    b.gem(steel,0,-.358,0,.172,.252,.183)
    b.gem(lilac,0,-.561,0,.079,.124,.091,1)
    for (const s of sides) {
      b.sweep(ivory, [[s*.046,-.372,-.117],[s*.258,-.153,-.092,.096,.134],
        [s*.329,.099,-.055,.104,.121],[s*.304,.279,.01,.067,.099],[s*.434,.573,.101]],0,4)
      b.sweep(chrome, [[s*.026,-.355,-.16],[s*.239,-.144,-.219,.027,.02],
        [s*.315,.092,-.172,.028,.022],[s*.277,.281,-.067,.021],[s*.412,.548,.094]],.34,4)
      b.sweep(frost,[[0,.155,-.309,.038,.057],[s*.169,.286,-.206,.079,.083],
        [s*.246,.471,-.079]],.2,4)
    }
    b.gem(chrome,0,.335,-.179,.122,.194,.101,.29)
    star(b,0,.335,-.291,.061,lilac)
    // An rose iris in a four-pointed bezel.
    b.gem(ivory,0,0,-.319,.308,.181,.074,.4)
    b.gem(ink,0,0,-.343,.261,.146,.069)
    b.ell(rose,0,0,-.405,.137,.111,.042,0,0,0,1.16)
    b.gem(ink,0,0,-.442,.05,.106,.017)
    star(b,-.036,.029,-.463,.027,ivory)
    b.gem(rose,0,-.229,-.237,.039,.078,.059,1)
  })
  part('halo','body',0,0,.103,b => {
    b.ring(chrome,0,0,0,.563,.014,.39)
    b.ring(rose,0,0,0,.608,.006,1)
    for (let k = 0; k < 4; k++) {
      const a = PI*k/2
      b.ring(frost,0,0,0,.634,.023,.8,0,0,a+.16,PI/2-.32)
      b.gem(chrome,sin(a)*.607,cos(a)*.607,0,.097,.184,.073,.43,-a)
      b.gem(lilac,sin(a)*.609,cos(a)*.609,-.064,.045,.112,.036,1,-a)
      const t = a + PI/4
      b.gem(rose,sin(t)*.585,cos(t)*.585,0,.031,.072,.038,1,-t)
    }
  })
  for (const s of sides) {
    part('fin'+s,'body',s*.238,.046,.017,b => {
      b.sweep(pearl, [[0,0,0,.053],[s*.207,.028,.078,.148,.113],[s*.427,.17,.174,.098,.069],
        [s*.655,.395,.262]],0,4)
      b.sweep(steel, [[s*.133,-.051,.045,.093],[s*.348,.014,.154,.132,.096],
        [s*.612,.092,.246,.077,.064],[s*.825,.237,.285]],.09,4)
      b.sweep(rose, [[s*.178,.027,-.058],[s*.398,.165,.088,.016],[s*.609,.333,.222]],1,4)
      b.sweep(ivory, [[s*.05,-.086,.1],[s*.316,-.159,.162,.116,.061],
        [s*.657,-.107,.249]],0,4)
      b.gem(ivory,s*.367,-.002,.058,.068,.101,.037,.66,-s*.887)
    })
    part('veil'+s,'body',s*.109,-.245,.129,b => {
      b.sweep(chrome, [[0,0,0,.07],[s*.103,-.177,.066,.132,.082],[s*.134,-.434,.219,.084,.046],
        [s*.263,-.586,.312,.061,.031],[s*.489,-.755,.365]],.12,4)
      b.sweep(lilac, [[0,0,-.031],[s*.088,-.189,-.023,.024],
        [s*.126,-.429,.163,.024],[s*.271,-.577,.269,.017],[s*.456,-.719,.347]],1,4)
    })
  }
  part('orb','body',0,0,-.664,b => {
    b.ell(rose,0,0,0,.217,.217,.217,0,0,0,1.15)
    star(b,0,0,-.214,.161,ivory)
    b.ring(lilac,0,0,0,.29,.02,1,0,.38)
    b.ring(lilac,0,0,0,.417,.01,1,.65,0)
  })
}

function warden(part,realm) {
  part('body','root',0,2.035,0,b => {
    b.ell(ink,0,-.139,0,.396,.692,.297)
    b.ell(ivory,0,.313,0,.566,.461,.328)
    b.sweep(pearl,[[0,.654,0,.218],[0,.452,0,.643,.397],
      [0,.072,0,.448,.361],[0,-.281,0,.209,.266]],0,10)
    // Interleaving armor plates and the eclipse core.
    for (const s of sides) {
      for (let k=0;k<3;k++) {
        const h = .188 - k*.184
        b.sweep(k===0 ? ivory : chrome,[[0,h-.297,-.33],[s*.227,h-.096,-.298,.062,.047],
          [s*.484,h+.105,-.117,.076,.064],[s*.555,h+.242,.016]],0,4)
        b.sweep(k===0 ? chrome : frost,[[0,h-.309,-.334],[s*.212,h-.161,-.309,.019],
          [s*.426,h-.009,-.178]],.27,4)
      }
      b.sweep(ivory,[[0,.189,-.369,.089],[s*.309,.399,-.352,.131,.069],
        [s*.573,.633,-.185,.104,.074],[s*.789,.827,.114]],0,4)
      b.sweep(chrome,[[0,.205,-.448],[s*.307,.418,-.421,.032],
        [s*.524,.618,-.279,.023],[s*.756,.793,.069]],.28,4)
      b.sweep(carbon,[[s*.113,.319,-.426],[s*.253,.511,-.401,.021],
        [s*.386,.56,-.319,.018],[s*.45,.67,-.267]],0,4)
      b.gem(frost,s*.264,.425,-.423,.032,.069,.032,.93,-s*.54)
    }
    b.gem(chrome,0,.163,-.411,.239,.366,.067,.25)
    b.gem(ink,0,.163,-.46,.195,.309,.056)
    b.gem(rose,0,.163,-.488,.128,.247,.097,1.1)
    star(b,0,.163,-.582,.101,ivory)
    b.ell(chrome,0,-.414,0,.379,.059,.308)
    b.gem(chrome,0,-.455,-.308,.159,.119,.084,.3)
    b.gem(rose,0,-.455,-.364,.086,.061,.041,1)
  })
  part('head','body',0,.85,-.019,b => {
    b.ell(pearl,0,0,0,.312,.369,.315)
    b.gem(ivory,0,-.084,-.116,.345,.359,.256)
    b.gem(ink,0,-.033,-.237,.309,.216,.188)
    for (const s of sides) {
      b.sweep(rose,[[s*.022,-.078,-.428],[s*.113,-.024,-.363,.035,.041],
        [s*.216,.048,-.288,.018],[s*.29,.118,-.215]],1.24,4)
      b.gem(ivory,s*.098,-.034,-.403,.019,.063,.021,1,-s*.45)
      b.sweep(pearl,[[s*.027,-.094,-.368],[s*.138,.087,-.326,.054,.047],
        [s*.258,.161,-.226,.07,.058],[s*.347,.303,-.089]],0,4)
      b.sweep(chrome,[[s*.011,.014,-.362],[s*.206,.227,-.224,.076,.068],
        [s*.351,.399,-.082,.041,.045],[s*.423,.637,.086]],.17,4)
      b.sweep(ivory,[[s*.219,.011,.036,.089],[s*.373,.248,.085,.149,.135],
        [s*.544,.392,.148,.096,.122],[s*.627,.608,.232,.053],
        [s*.676,.824,.335]],0,4)
      b.sweep(frost,[[s*.256,.084,-.044],[s*.369,.253,-.056,.058],
        [s*.544,.392,.023,.039],[s*.625,.615,.186]],.42,4)
      b.sweep(chrome,[[s*.046,-.39,-.21],[s*.159,-.158,-.282,.026],
        [s*.304,.008,-.108]],.17,4)
      b.sweep(steel,[[s*.246,.054,-.082],[s*.389,.265,-.117,.027],
        [s*.553,.398,-.013,.018],[s*.623,.601,.159]],.09,4)
      for (let k=0;k<3;k++) {
        const x=.574-k*.069, y=.025-k*.167
        b.sweep(pearl,[[s*.184,.082-k*.051,.089,.047],
          [s*.337,.067-k*.116,.238,.101,.059],[s*x,y,.484]],0,4)
        b.gem(steel,s*.352,y+.062,.165,.014,.091,.023,.24,-s*1.08)
      }
    }
    b.gem(ivory,0,.308,-.286,.151,.428,.12)
    b.gem(chrome,0,.29,-.392,.079,.297,.069,.29)
    b.gem(rose,0,.29,-.446,.048,.161,.044,1)
  })
  part('halo','body',0,.909,.314,b => {
    if(realm)return crown(b,realm)
    b.ring(chrome,0,0,0,.845,.026,.55)
    b.ring(rose,0,0,0,.926,.011,1)
    for (let k=0;k<12;k++) {
      const t=k*PI/6
      b.gem(ivory,.891*sin(t),.891*cos(t),0,.046,k%3 === 0 ? .177 : .091,.028,.71,-t)
      b.ring(frost,0,0,0,.963,.027,.75,0,0,t+.077,PI/6-.154)
    }
  })
  part('cloak','body',0,-.443,.098,b => {
    b.sweep(carbon,[[0,.018,0,.319,.229],[0,-.236,.106,.362,.151],
      [0,-.463,.243,.206,.091],[0,-.96,.415]],0,8)
    b.sweep(steel,[[0,.019,-.296,.161,.057],[0,-.213,-.302,.137,.073],
      [0,-.487,-.262,.093,.054],[0,-.782,-.218]],.03,4)
    b.gem(chrome,0,-.31,-.362,.101,.226,.034,.26)
    b.gem(frost,0,-.31,-.398,.057,.168,.023,.56)
    star(b,0,-.31,-.423,.056,lilac)
    for (const s of sides) {
      b.sweep(ivory,[[s*.286,.088,-.009,.143],[s*.397,-.245,-.077,.192,.191],
        [s*.569,-.58,-.035,.162,.148],[s*.817,-.887,.138]],0,4)
      b.sweep(chrome,[[s*.238,.028,-.181],[s*.387,-.231,-.266,.034],
        [s*.574,-.578,-.182,.023],[s*.8,-.887,.138]],.2,4)
      b.sweep(steel,[[s*.168,-.075,.209,.161],[s*.55,-.544,.289,.181,.137],
        [s*.713,-.989,.556,.111,.096],[s*.927,-1.342,.876]],.05,4)
      b.sweep(rose,[[s*.285,-.294,.129],[s*.605,-.721,.246,.023],
        [s*.721,-.974,.455,.021],[s*.917,-1.319,.845]],1,4)
    }
  })
  for (const s of sides) {
    part('leg'+s,'body',s*.184,-.51,-.04,b => {
      b.sweep(pearl,[[0,.109,0,.156],[s*.035,-.173,-.048,.181,.182],
        [s*.093,-.545,-.126,.133,.123],[s*.087,-.679,-.112,.083]],0,8)
      b.sweep(steel,[[s*.062,-.231,-.217],[s*.083,-.394,-.21,.021],
        [s*.149,-.471,-.217,.019],[s*.188,-.56,-.173]],.06,4)
      b.sweep(carbon,[[s*.089,-.516,-.115,.091],[s*.091,-.65,-.094,.143,.151],
        [s*.092,-.923,.042,.131,.126],[s*.111,-1.177,.095,.075],
        [s*.124,-1.281,-.058,.09],[s*.138,-1.379,-.285]],0,7)
      b.gem(chrome,s*.089,-.633,-.23,.139,.207,.082,.14)
      b.gem(steel,s*.089,-.613,-.298,.084,.173,.044,.18)
      b.gem(frost,s*.089,-.626,-.336,.04,.109,.029,.97)
      for (const k of sides) {
        b.sweep(frost,[[s*.089+k*.103,-.691,-.19],
          [s*.095+k*.072,-.816,-.129,.018],
          [s*.098+k*.04,-1.022,-.042,.011],[s*.116,-1.167,-.009]],.79,4)
      }
      b.sweep(pearl,[[s*.105,-1.127,.059,.069],[s*.124,-1.257,-.087,.092,.073],
        [s*.164,-1.361,-.341]],0,4)
    })
    part('wing'+s,'body',s*.362,.291,.329,b => {
      if(realm)return mantle(b,realm,s)
      // Splayed blades on a hinged central pin. Their shared vanishing
      // point makes a legible fan even from the far side of the arena.
      for (let k=0;k<6;k++) {
        const x = [1.737,2.082,2.203,2.041,1.813,1.287][k]
        const y = [1.715,1.123,.421,-.264,-.877,-1.365][k]
        const root = .218, L = .719+k*.051
        const stripe = k%2 ? carbon : pearl
        b.sweep(stripe, [[s*root,0,0,.116],[s*x*.388,y*.285,.165,.197,.126],
          [s*x*.727,y*.595,.267,.135,.091],[s*x,y,.416]],0,4)
        b.sweep(k%2 ? chrome : steel, [[s*root,0,-.059],
          [s*x*.388,y*.285,.033,.048,.032],[s*x*.727,y*.595,.171,.033,.028],
          [s*x,y,.413]],.41,4)
        b.gem(k%2 ? rose : steel, s*x*.605,y*.473,.077,.038,.115,.046,
          1,-s*Math.atan2(x,y))
        b.gem(chrome,s*x*.941,y*.981-.126,.465,.023,.074,.026,.8,-s*L)
      }
      b.gem(chrome,s*.555,.076,.102,.279,.411,.149,.21,-s*.891)
      b.gem(ink,s*.555,.076,.019,.23,.347,.129,.15,-s*.891)
      b.gem(rose,s*.555,.076,-.073,.115,.215,.067,1,-s*.891)
    })
    part('upper'+s,'body',s*.552,.38,0,b => {
      b.ell(ink,0,-.271,0,.159,.416,.171)
      b.ell(chrome,0,-.434,0,.176,.065,.185)
      b.ell(ivory,s*.048,-.009,0,.326,.298,.335)
      b.sweep(ivory,[[s*.032,-.21,-.293],[s*.162,.049,-.21,.19,.162],
        [s*.346,.268,-.052,.124,.139],[s*.449,.513,.054]],0,4)
      b.sweep(chrome,[[s*.033,-.219,-.303],[s*.162,.051,-.367,.034],
        [s*.317,.256,-.203,.023],[s*.431,.485,.023]],.37,4)
      b.gem(frost,0,.016,-.323,.089,.147,.058,.58,-s*.237)
    })
    part('hand'+s,'upper'+s,0,-.598,0,b => {
      b.ell(ink,0,-.216,0,.17,.308,.187)
      b.sweep(chrome,[[0,-.499,-.018,.081],[0,-.357,-.017,.196,.202],
        [0,-.046,.01,.256,.234],[0,.141,.032]],0,6)
      b.gem(ivory,0,-.21,-.179,.191,.321,.093)
      b.gem(chrome,0,-.21,-.267,.101,.184,.045,.36)
      b.gem(rose,0,-.21,-.296,.064,.128,.031,1)
      b.ell(ink,0,-.528,-.038,.169,.175,.157)
      for (let i=-1;i<=1;i++) {
        const x=i*.089
        b.sweep(pearl,[[x,-.471,-.148,.035],[x,-.587,-.164,.043],
          [x,-.686,-.141,.031],[x,-.76,-.029]],.06,5)
      }
    })
  }
  const weapon=b=>{
    b.sweep(chrome,[[0,0,-.552,.054],[0,0,.424,.054]])
    b.gem(chrome,0,0,.445,.087,.119,.164,.27)
    for (const s of sides) {
      b.sweep(chrome,[[0,0,-.383,.115],[s*.296,0,-.288,.086,.079],
        [s*.431,0,-.367,.059],[s*.539,0,-.627]],.31,4)
      b.sweep(pearl,[[s*.038,0,-.376],[s*.17,0,-.731,.061,.062],
        [s*.121,0,-1.677,.035,.038],[0,0,-2.62]],.51,4)
    }
    b.gem(rose,0,0,-.418,.149,.155,.245,1)
    b.gem(carbon,0,0,-1.446,.204,.085,1.122,.42)
    b.gem(rose,0,0,-1.454,.132,.096,1.165,1.15)
    b.gem(lilac,0,0,-1.489,.05,.101,1.182,1.15)
    if(realm)regalia(b,realm)
  }
  part('blade','hand1',0,-.565,-.046,weapon)
  if(realm===5)part('offBlade','hand-1',0,-.565,-.046,weapon)
}

function animateImp(b, t, run, stride, prep, thrust, after, pain) {
  const leap = thrust * (1-after)
  const gait = sin(stride)
  b.body.position.set(0,.451 + .019*sin(t*4.5) + .077*Math.abs(gait)*run
    - .144*prep + .349*leap - .042*after,
    .153*prep - .559*thrust + .121*pain)
  b.body.rotation.set(-.19*run - .13*prep - .42*leap + .39*pain, .09*run*gait, .035*sin(t*3))
  b.head.rotation.set(.079*sin(t*3.1)+.14*run+.29*leap-.141*prep, .268*sin(t*1.7)*(1-run),
    .111*cos(t*2)+pain*.45)
  b.tail.rotation.set(.44*cos(t*6)+.28*prep-.34*thrust,.92*sin(t*4.5),-.17)
  for (const s of sides) {
    b['arm'+s].rotation.set(.156+run*gait*s*.73-.784*prep+1.317*thrust-.499*after,
      -.076*s,s*(.092+.101*cos(t*4)+.971*prep+.074*thrust))
    b['foot'+s].rotation.x = -gait*run*s*1.045-.58*leap
  }
}

function animateWisp(b,t,run,stride,prep,thrust,after,pain) {
  b.body.position.set(0,1.291+.115*sin(t*3)+.179*prep-.14*thrust,
    .131*prep-.248*thrust+.127*pain)
  b.body.rotation.set(-.209*run-.15*thrust+.221*pain,.138*cos(t*2),.097*sin(t*1.66)+.24*pain)
  b.halo.rotation.set(.19*sin(t*2),.266*cos(t*2.1),t*.501+prep*1.46+thrust*1.46)
  b.halo.scale.setScalar(1+.225*prep+.357*thrust)
  for (const s of sides) {
    b['fin'+s].rotation.z = s*(.33*sin(t*5.2) + .504*prep-.633*thrust)
    b['veil'+s].rotation.set(-.293+.203*cos(t*3.8)-.482*run, .376*sin(t*2.12),s*.153*sin(t*3))
  }
  b.orb.visible = prep > .005
  b.orb.scale.setScalar(prep)
  b.orb.rotation.z = t * 5.2
  b.orb.position.z = -.59-.41*(1-prep)
}

function animateWarden(b,t,run,stride,prep,thrust,after,pain,state,realm) {
  const sweep = thrust*(1-after)
  b.body.position.set(0,2.035+.067*sin(t*2.5)+.182*prep-.235*thrust,
    .12*prep-.33*sweep+.048*pain)
  b.body.rotation.set(-.184*run+.16*prep-.173*thrust+.104*pain,
    -.458*prep+.265*thrust+.594*after,.047*cos(t*2)-.078*thrust)
  b.head.rotation.set(-.103-.122*prep+.173*thrust+.097*run+.141*pain,
    .468*prep-.198*thrust-.432*after+.109*sin(t*1.7),.051*sin(t*1.3))
  b.halo.rotation.z = .24*t + .46*prep + .86*thrust
  b.cloak.rotation.set(-.155+.095*cos(t*2.21)-.476*run-.631*sweep,.153*sin(t*2.41),0)
  for (const s of sides) {
    b['leg'+s].rotation.set(s*.139-.235*run-.52*sweep+.189*prep+.07*sin(t*2.15),0,
      s*(.052+.073*cos(t*1.64)))
    b['wing'+s].rotation.set(.116*cos(t*1.7),
      s*(-.104+.248*sin(t*2)-.42*run-.487*prep+.631*sweep),
      s*(.098*cos(t*2.36)+.324*prep-.15*thrust))
    b['wing'+s].scale.setScalar(1+.141*prep+.211*thrust)
  }
  b['upper-1'].rotation.set(.199+.107*sin(t*2.34)+.468*prep-.397*thrust,0,
    -.368-.105*cos(t*2)-.364*prep-.471*sweep)
  b['hand-1'].rotation.x = .551+.077*sin(t*2)+.378*prep
  b.upper1.rotation.set(.163+.872*prep+.789*thrust,0,.285+.462*prep-.327*thrust)
  b.hand1.rotation.x = .269+.425*prep+.249*thrust
  const lift = -.268 + 1.218*prep + .13*thrust-.167*after
  const arc = -.591 - .991*prep + .619*thrust + .871*after
  b.blade.rotation.set(lift-b.upper1.rotation.x-b.hand1.rotation.x,arc,.631-.578*prep+.731*thrust)
  if(realm)animateCrown(b,t,prep,thrust,after,state,realm)
}

// Sample the animated blade in actor space so a turn of the entire enemy
// doesn't stretch the edge of the sword into a full circle.
function bladeRibbon(root, blade, realm) {
  const edge=realm?new T.Color(wardrobe(realm).get(rose)):new T.Color(1,.025,.42)
  const glimmer=realm?new T.Color(wardrobe(realm).get(lilac)):new T.Color(1,.67,.91)
  const steps = 24
  const history = Array.from({length:steps},()=>({
    hilt:new T.Vector3(), tip:new T.Vector3(), age:0,
  }))
  const positions = new T.BufferAttribute(new Float32Array(steps*4*3),3)
  const colors = new T.BufferAttribute(new Float32Array(steps*4*4),4)
  positions.setUsage(T.DynamicDrawUsage)
  colors.setUsage(T.DynamicDrawUsage)
  const index = []
  for (let j=0;j<steps-1;j++) {
    for (let i=4*j;i<4*j+3;i++) index.push(i,i+1,i+5, i,i+5,i+4)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',positions)
  geo.setAttribute('color',colors)
  geo.setIndex(index)
  const mat=new T.MeshBasicMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide,
    vertexColors:true, blending:T.AdditiveBlending, fog:false,
  })
  mat.forceSinglePass=true
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false
  mesh.visible=false
  root.add(mesh)
  const path=new T.Matrix4(), scratch=new T.Vector3()
  let count=0
  return (dt,mode,u) => {
    const active=mode==='strike'
    if (!active && mode!=='recover' && mode!=='windup') count=0
    for (let i=0;i<count;i++) history[i].age+=dt
    while (count && history[count-1].age>.156) count--
    if (active || (mode==='windup' && u>.88)) {
      path.identity()
      for (let joint=blade;joint!==root;joint=joint.parent) {
        joint.updateMatrix()
        path.premultiply(joint.matrix)
      }
      const sample=history.pop()
      sample.age=0
      sample.hilt.set(0,0,-.415).applyMatrix4(path)
      sample.tip.set(0,0,-2.675).applyMatrix4(path)
      history.unshift(sample)
      count=Math.min(steps,count+1)
    }
    mesh.visible=count>=2 && mode!=='windup'
    if (!mesh.visible) return
    for (let i=0;i<count;i++) {
      const {hilt,tip,age}=history[i]
      const opacity=1-smooth(age/.156)
      const j=4*i
      scratch.lerpVectors(tip,hilt,opacity)
      positions.setXYZ(j,scratch.x,scratch.y,scratch.z)
      scratch.lerpVectors(tip,hilt,.34*opacity)
      positions.setXYZ(j+1,scratch.x,scratch.y,scratch.z)
      scratch.lerpVectors(tip,hilt,.043*opacity)
      positions.setXYZ(j+2,scratch.x,scratch.y,scratch.z)
      positions.setXYZ(j+3,tip.x,tip.y,tip.z)
      colors.setXYZW(j,.27,.09,1,0)
      if(realm)colors.setXYZW(j+1,edge.r*.58,edge.g*.74,edge.b,.26*opacity)
      else colors.setXYZW(j+1,.53,.024,1,.26*opacity)
      colors.setXYZW(j+2,edge.r,edge.g,edge.b,.66*opacity)
      colors.setXYZW(j+3,glimmer.r,glimmer.g,glimmer.b,.96*opacity)
    }
    geo.setDrawRange(0,(count-1)*18)
    positions.needsUpdate=colors.needsUpdate=true
  }
}

const species = {
  imp: [imp,animateImp],
  wisp: [wisp,animateWisp],
  warden: [warden,animateWarden],
  rammer: [rammer,animateRammer],
  cantor: [cantor,animateCantor],
  guard: [guard,animateGuard],
  manta: [manta,animateManta],
  hare: [hare,animateHare],
}
const library = new Map()
function prefab(kind,realm) {
  const key=kind==='warden'?kind+realm:kind
  if (!library.has(key)) {
    const pieces = []
    const palette=realm&&kind==='warden'?wardrobe(realm):null
    species[kind][0]((name,parent,x,y,z,draw) => {
      const sculpt = new Sculpt(palette)
      draw(sculpt)
      pieces.push({name,parent,x,y,z,geo:sculpt.build()})
    },realm)
    library.set(key,pieces)
  }
  return library.get(key)
}

export function createFoe(kind,realm=0) {
  const root = new T.Group()
  const actor = new T.Group()
  const bones = {root:actor}
  const material = voidSilk()
  root.add(actor)
  for (const {name,parent,x,y,z,geo} of prefab(kind,realm)) {
    const m = new T.Mesh(geo,material)
    m.name = name
    m.position.set(x,y,z)
    bones[parent].add(m)
    bones[name] = m
  }
  const animate = species[kind][1]
  const ribbon = bones.blade && bladeRibbon(root,bones.blade,realm)
  const secondRibbon = bones.offBlade && bladeRibbon(root,bones.offBlade,realm)
  const phase = Math.random() * TAU
  let run = 0, stride = phase

  function update(dt, state) {
    const {time=0,mode='idle',speed=0,progress=0,hit=0}=state
    const t = time+phase, u = clamp(progress)
    const dead = mode === 'dead', spawn = mode === 'spawn'
    const life = spawn ? smooth(u/.64) + .082*sin(PI*clamp((u-.59)/.41)) :
      dead ? 1 - smooth(u) : 1
    actor.scale.set(life, life*(1 + (spawn ? sin(PI*u)*.24 : 0)), life)
    actor.rotation.y = (spawn ? -PI*(1-smooth(u)) : dead ? PI*u*u : 0)
    actor.position.y = dead ? .841*u : 0
    run += (clamp(speed)-run)*(1-Math.exp(-dt*12))
    stride += dt*(7+run*10)
    const strike = mode === 'strike', recover = mode === 'recover'
    const prep = mode === 'windup' ? smooth(u/.87) : strike ? 1-smooth(u/.35) : 0
    const thrust = strike ? smooth(u/.35) : recover ? 1-smooth(u) : 0
    const after = strike ? smooth((u-.35)/.65) : recover ? thrust : 0
    const pain = mode === 'hurt' ? Math.max(clamp(hit),1-smooth(u)) : clamp(hit)
    animate(bones,t,run,stride,prep,thrust,after,pain,state,realm)
    ribbon?.(dt,mode,u)
    secondRibbon?.(dt,mode,u)
    material.uniforms.pulse.value = sin(t*5)
    material.uniforms.charge.value = prep*(.67+.27*sin(t*21)) + .391*thrust
    material.uniforms.flash.value = clamp(hit*.885 + (dead ? u : spawn ? 1-u : 0))
  }

  update(0,{})
  return {root,update}
}

// The Tideweaver carries its own light below a pair of articulated fans.
// The fins cup the lantern, then snap wide as the net closes.
const lagoon=0x143469, reef=0x07b0c1, foam=0x58ffef, coral=0xff4a84
function manta(part){
  part('body','root',0,1.58,0,b=>{
    b.ell(lagoon,0,0,.02,.534,.319,.793)
    b.ell(ink,0,-.021,-.45,.436,.267,.441)
    b.gem(gold,0,.184,-.68,.125,.11,.342,.26)
    b.gem(foam,0,.202,-.733,.057,.091,.318,1.26)
    for(let i=0;i<4;i++)b.gem(i%2?reef:gold,0,.28-.02*i,-.232+.231*i,.265-.04*i,.122,.297,.3)
    for(const s of sides){
      for(let j=0;j<2;j++){
        const x=s*(.157+.143*j),z=-.828+.094*j
        b.ell(coral,x,0,z,.086,.117-.031*j,.051,-s*.59,-s*.4,0,1.24)
        b.gem(pupil,x,-.007,z-.048,.033,.068-.021*j,.024,1.66,-s*.59)
      }
      b.sweep(gold,[[s*.108,.134,-.849],[s*.362,.189,-.672,.052],
        [s*.47,.11,-.344,.095],[s*.579,-.022,-.093,.05]],.46,4)
      b.sweep(reef,[[s*.292,-.14,-.673,.094],[s*.479,-.184,-.858,.085],
        [s*.608,-.057,-1.053,.054],[s*.588,.156,-1.096]],.51)
      b.gem(foam,s*.588,.146,-1.096,.037,.089,.037,1.27)
    }
    b.sweep(reef,[[0,.013,.515,.178],[0,-.061,1.033,.065],
      [0,-.34,1.738,.028],[0,-.193,2.127]],.49)
  })
  part('lantern','body',0,-.248,-.265,b=>{
    b.gem(coral,0,-.317,0,.229,.31,.229,1.63)
    b.gem(pupil,0,-.317,0,.116,.266,.254,2)
    for(const y of [-.097,-.549])b.ring(gold,0,y,0,.154,.026,.55,PI/2)
    for(let i=0;i<6;i++){
      const x=sin(i*PI/3),z=cos(i*PI/3)
      b.sweep(gold,[[x*.08,0,z*.08,.025],[x*.276,-.29,z*.276,.029],
        [x*.132,-.538,z*.132,.018],[x*.032,-.617,z*.032]],.51,4)
    }
    b.gem(foam,0,-.706,0,.056,.177,.066,1.5)
  })
  for(const s of sides){
    part('wing'+s,'body',s*.318,.018,0,b=>{
      for(let j=0;j<5;j++){
        const z=j*.191-.443,x=1-j*.099
        b.sweep(j%2?lagoon:reef,[[0,0,z,.153,.211],[s*.322,.017,z+.066,.102,.215],
          [s*.582*x,.053,z+.107,.071,.164],[s*.762*x,.14,z+.271]],.095,7)
        b.sweep(foam,[[0,.107,z],[s*.296,.12,z+.077,.021],
          [s*.65*x,.1,z+.168]],.85,4)
      }
      b.sweep(gold,[[0,.054,-.481,.062],[s*.286,.063,-.491,.053],
        [s*.685,.093,-.388,.024]],.36,5)
      b.gem(foam,s*.347,.139,-.161,.136,.022,.093,1)
    })
    part('tip'+s,'wing'+s,s*.526,.064,-.292,b=>{
      for(let j=0;j<4;j++){
        const z=j*.149,y=.52-.14*j,x=.82-.094*j
        b.sweep(j%2?reef:lagoon,[[0,-.03,z,.06,.147],[s*.312,y*.31,z+.039,.066,.132],
          [s*x*.74,y*.77,z+.183,.046,.117],[s*x,y,z+.426]],.23)
        b.sweep(foam,[[0,0,z-.071],[s*.332,y*.344,z-.074,.025],
          [s*x*.75,y*.78,z+.096,.02],[s*x,y,z+.426]],1.2,4)
      }
    })
    part('tail'+s,'body',s*.322,-.111,.342,b=>{
      for(let j=0;j<2;j++){
        const h=j?.74:1,x=s*(.494+j*.22),tint=j?gold:foam
        const trail=[]
        for(let i=0;i<20;i++){
          const u=i/19
          trail.push([x*sin(u*2.452),-1.11*h*sin(u*2.06),u*1.18,.042-u*.028])
        }
        b.sweep(tint,trail,.95,6)
        b.gem(j?foam:coral,x*.636,-.98*h,1.18,.065,.108,.073,1.3)
      }
    })
  }
}
function animateManta(b,t,run,stride,prep,thrust,after,pain){
  const drift=sin(t*3.1)
  b.body.position.y=1.58+.14*drift+.31*prep-.21*thrust+.09*pain
  b.body.rotation.set(-run*.159+.087*cos(t*3.1)+.3*prep-.25*thrust,0,.11*sin(t*2.7)+.316*pain)
  b.lantern.rotation.set(.21*cos(t*3.1)-.37*prep+.39*thrust,t*1.76,0)
  b.lantern.scale.setScalar(1+.53*prep+.16*thrust)
  for(const s of sides){
    b['wing'+s].rotation.set(.095*drift,-s*.19*run,s*(.42*drift-1.17*prep+.61*thrust))
    b['tip'+s].rotation.z=s*(-.1+.44*sin(t*3.1-1.15)-.4*prep+.17*after)
    b['tail'+s].rotation.set(-.35*run+.19*cos(t*3.1-.7),s*sin(t*2.2)*.24,
      s*(.112*sin(t*3.4+s)+.35*prep+.51*thrust))
  }
}

// Tickjack has no waist. Its escapement winds up as the coil compresses,
// the second leap spins the key back, and the mechanism slumps on recovery.
const lacquer=0xbc193d, vanilla=0xffebbe, flame=0xff7233
function hare(part){
  part('body','root',0,.49,0,b=>{
    b.ell(ink,0,.028,.06,.339,.267,.32)
    b.ring(gold,0,.138,0,.32,.034,.47,PI/2)
    b.ell(vanilla,0,.21,.373,.172,.177,.178)
    for(const s of sides){
      b.ell(lacquer,s*.267,.023,.102,.206,.297,.304)
      b.ring(gold,s*.441,.049,.097,.131,.034,.57,0,PI/2)
      b.gem(flame,s*.467,.051,.098,.053,.092,.081,1.53)
    }
  })
  part('coil','body',0,.107,0,b=>{
    const turns=[]
    for(let j=0;j<=54;j++){
      const a=j*TAU/12
      turns.push([.186*sin(a),.53*j/54,.186*cos(a),.032])
    }
    b.sweep(gold,turns,.49,6)
    b.gem(flame,0,.264,0,.094,.36,.094,1.68)
  })
  part('head','body',0,.643,-.068,b=>{
    b.ell(lacquer,0,.099,.046,.431,.41,.38)
    b.ell(carbon,0,.122,-.153,.409,.312,.262)
    b.ring(gold,0,-.151,0,.319,.049,.26,PI/2)
    for(const s of sides){
      b.sweep(vanilla,[[s*.155,-.149,-.361],[s*.303,-.034,-.324,.102,.057],
        [s*.412,.177,-.187,.128,.088],[s*.35,.363,-.102,.074],[s*.154,.519,0]],.12,6)
      b.sweep(gold,[[0,.225,-.36,.097],[s*.239,.342,-.264,.063],[s*.423,.54,-.265]],.34,4)
      b.ell(flame,s*.143,.12,-.391,.12,.061,.033,s*.52,-s*.28,0,1.98)
      b.gem(vanilla,s*.149,.122,-.418,.022,.053,.013,1.7)
      for(let j=0;j<2;j++)b.sweep(gold,[[s*.126,-.05,-.392,.015],
        [s*.293,-.046-.023*j,-.375,.027],[s*.603,.033-.167*j,-.234]],.27,4)
    }
    b.gem(gold,0,-.008,-.423,.073,.047,.044,.39)
    b.gem(vanilla,0,.32,-.329,.081,.224,.069,.48)
    b.gem(flame,0,.33,-.386,.052,.108,.038,1.7)
  })
  part('key','head',0,.151,.353,b=>{
    b.sweep(gold,[[0,0,0,.055],[0,0,.344,.072]],.36)
    for(const s of sides)b.ring(gold,s*.214,0,.366,.192,.053,.43)
    b.gem(flame,0,0,.38,.089,.11,.083,1.26)
  })
  for(const s of sides){
    part('ear'+s,'head',s*.176,.363,.04,b=>{
      b.sweep(vanilla,[[0,0,0,.084],[s*.059,.27,.019,.136,.088],
        [s*.098,.581,.067,.115,.071],[s*.061,.951,.139]],.07)
      b.sweep(lacquer,[[0,.051,-.091],[s*.059,.29,-.082,.081,.025],
        [s*.096,.556,-.01,.066,.036],[s*.062,.895,.114]],.21,4)
      for(let i=0;i<3;i++)b.gem(gold,s*.083,.328+i*.122,-.104+.029*i,.071,.022,.024,.68,-s*.139)
      b.ring(gold,s*.058,.267,.018,.134,.021,.34,PI/2)
    })
    part('foot'+s,'body',s*.323,-.088,.071,b=>{
      b.sweep(steel,[[0,.04,0,.113],[s*.055,-.133,.147,.079],[0,-.258,-.022,.119]])
      b.ell(lacquer,0,-.245,-.174,.208,.152,.381)
      b.ell(bronze,0,-.245,-.386,.19,.132,.209)
      b.ring(gold,0,-.254,-.27,.166,.024,.44)
      for(let j=-1;j<2;j++)b.gem(vanilla,j*.092,-.282,-.558,.049,.048,.114,.43)
    })
  }
}
function animateHare(b,t,run,stride,prep,thrust,after,pain,state){
  const leap=state.mode==='strike'?sin(PI*clamp(state.progress/.35)):0
  const rebound=state.action==='rebound'
  const limp=rebound?(state.broken>0?smooth(state.broken/.85):after):0
  const hop=Math.max(0,sin(stride*.682))*run
  b.body.position.y=.49+.119*hop+(rebound?1.67:1.04)*leap-.099*prep-.042*thrust
  b.body.rotation.x=.217*pain-.092*prep-.257*leap-.048*run
  const stretch=1-.643*prep+.164*leap+.051*cos(t*4.2)-.423*limp+.09*hop
  b.coil.scale.y=stretch
  b.head.position.y=.229+.414*stretch
  b.head.rotation.set(.036*sin(t*4)+.148*prep-.366*limp,.098*cos(t*3),-.354*limp+.13*sin(t*2.8))
  b.key.rotation.z=TAU*(.12*t+(rebound?2:1)*prep)
  for(const s of sides){
    b['ear'+s].rotation.set(.162+.25*hop+.71*prep+.97*leap+.18*sin(t*5+s),
      .168*s,-s*(.22+.147*sin(t*3+s)+.89*limp))
    b['foot'+s].rotation.x=-.566*prep-.275*hop+.72*leap
    b['foot'+s].position.y=-.088+.091*prep+.064*thrust
  }
}

// A heavy, four-legged charger. The thin rear legs, low muzzle and large
// forward-curving horns keep the direction of its pounce legible from above.
const brass=0xeaa24b, ember=0xff4a26, coal=0x291e34, bronze=0x8c4c36
function rammer(part){
  part('body','root',0,.76,0,b=>{
    b.ell(coal,0,.03,.13,.43,.369,.764)
    b.ell(ink,0,.09,-.235,.503,.479,.586)
    for(let i=0;i<5;i++){
      const z=-.43+.244*i
      b.sweep(i%2?bronze:brass,[[0,.211,z,.132],[0,.52-.036*i,z+.105,.121,.169],
        [0,.736-.051*i,z+.418]],0,4)
      for(const s of sides){
        const x=s*(.476-.018*i)
        b.sweep(i%2?steel:metal,[[s*.116,.394,z-.061,.08],[x*.86,.286,z,.151,.184],
          [x,.043,z+.025,.124,.128],[x,-.232,z+.231]],0,4)
        b.sweep(ember,[[x*.67,.398,z],[x*.99,.28,z,.032],
          [x*1.11,.043,z+.069,.024],[x,-.138,z+.149]],1,4)
      }
    }
  })
  part('head','body',0,.142,-.622,b=>{
    b.ell(coal,0,.04,0,.44,.423,.433)
    b.sweep(carbon,[[0,.189,-.206,.33,.2],[0,-.116,-.298,.335,.207],
      [0,-.216,-.421,.208,.177],[0,-.249,-.53,.129,.072]],0,8)
    b.gem(steel,0,-.187,-.517,.169,.145,.108)
    b.gem(ink,0,-.155,-.602,.119,.076,.067)
    b.gem(brass,0,.231,-.359,.208,.319,.126,.04)
    b.gem(ember,0,.248,-.478,.086,.211,.047,1)
    star(b,0,.242,-.528,.063,pupil)
    for(const s of sides){
      for(let k=0;k<4;k++){
        const y=.367-k*.182
        b.sweep(k%2?coal:bronze,[[s*.264,y*.62,0,.107],[s*.449,y,.048,.118,.165],
          [s*(.612+.022*k),y*1.42-.018,.384]],0,4)
        b.gem(ember,s*.462,y,-.089,.043,.095,.03,.91,s*(1.027+k*.37))
      }
      b.sweep(bronze,[[s*.264,.175,-.061,.124],[s*.472,.298,-.117,.167],
        [s*.593,.429,-.25,.126],[s*.666,.507,-.493,.089],
        [s*.651,.531,-.735,.043],[s*.554,.559,-.94]],.02,8)
      b.sweep(brass,[[s*.489,.408,-.145],[s*.597,.544,-.271,.052],
        [s*.673,.582,-.468,.05],[s*.657,.572,-.74,.026],[s*.554,.56,-.938]],.34,4)
      b.sweep(ember,[[s*.348,.226,-.168],[s*.49,.26,-.269,.032],
        [s*.571,.41,-.413,.022],[s*.598,.511,-.718]],1,4)
      b.sweep(brass,[[s*.042,.02,-.489],[s*.268,.161,-.389,.074,.059],
        [s*.447,.267,-.316]],.12,4)
      b.gem(amber,s*.206,.014,-.474,.167,.052,.059,1.52,s*.427,-s*.245)
      b.gem(pupil,s*.19,.007,-.514,.046,.069,.021,1.15,s*.16)
      b.sweep(ivory,[[s*.207,-.129,-.428,.053],[s*.221,-.241,-.49,.044],
        [s*.169,-.424,-.577]],.22,5)
    }
  })
  for(const s of sides)for(const leg of [0,1]){
    part('paw'+leg+s,'body',s*.318,0,leg?.484:-.341,b=>{
      const size=leg?.176:.209
      b.ell(metal,0,-.08,.04,size,.282,.237)
      b.sweep(ink,[[0,-.082,.039,.127],[0,-.308,leg?.169:.026,.151,.164],
        [s*.039,-.628,-.009,.143,.131]])
      b.gem(bronze,0,-.331,-.066,size,.277,.112,.09)
      b.gem(brass,0,-.346,-.16,size*.59,.156,.052,.31)
      b.ell(bronze,s*.04,-.608,-.069,.197,.139,.24)
      for(let i=-1;i<=1;i++)b.gem(brass,s*.04+i*.107,-.657,-.232,.057,.067,.135,.21,0,-i*.137)
    })
  }
  part('tail','body',0,.062,.741,b=>{
    b.sweep(coal,[[0,0,0,.114],[0,.027,.297,.075],[0,.189,.504,.057],
      [0,.433,.595,.049],[0,.65,.606,.047]])
    b.gem(brass,0,.692,.624,.109,.232,.124,.14)
    b.gem(ember,0,.776,.606,.064,.272,.124,1)
  })
}

function animateRammer(b,t,run,stride,prep,thrust,after,pain,state){
  const leap=state.mode==='strike'?sin(PI*clamp(state.progress/.385)):0
  b.body.position.y=.763+.023*sin(t*4)+.097*run*Math.abs(sin(stride))-.175*prep+.562*leap-.064*thrust
  b.body.rotation.x=-.059*run-.131*prep+.144*pain
  b.head.position.z=-.622-.175*thrust+.047*pain
  b.head.rotation.set(-.052+.069*sin(t*2.9)-.239*prep+.142*leap+.2*pain,.057*cos(t*3),.061*sin(t*2.21))
  b.tail.rotation.set(.227*sin(t*4)-.317*prep,.541*cos(t*2.31),.114*sin(t*3))
  for(const s of sides)for(const leg of [0,1]){
    const paw=b['paw'+leg+s], sign=leg?-1:1, beat=sin(stride+s*.64)*sign
    paw.rotation.x=beat*run*.75+sign*(.39*prep+.837*leap-.25*thrust)
    paw.position.y=.145*prep+.056*thrust+.093*Math.max(0,cos(stride+s*.64)*sign)*run
  }
}

// The Cantor's hood and sleeves move independently of the three resonators.
// They form a chord across the front of the robe before the volley.
const dusk=0x332061, orchid=0x945ae0, bellGold=0xffcb77, pink=0xff89e4
function cantor(part){
  part('body','root',0,1.355,0,b=>{
    b.sweep(dusk,[[0,.387,0,.098],[0,.201,0,.285,.216],[0,-.17,.063,.193,.196],
      [0,-.51,.112,.363,.284],[0,-.669,.117,.506,.382],[0,-.662,.123,.093]],0,12)
    b.ring(bellGold,0,-.615,.119,.418,.027,.23,PI/2)
    b.ring(orchid,0,-.723,.129,.49,.013,.93,PI/2)
    for(let j=0;j<8;j++){
      const a=TAU*j/8
      b.sweep(j%2?orchid:pearl,[[.114*sin(a),.105,-.095*cos(a),.058],
        [.221*sin(a),-.206,.06-.212*cos(a),.083,.062],
        [.405*sin(a),-.505,.106-.306*cos(a),.119,.087],
        [.527*sin(a),-.844+.116*(j%2),.129-.437*cos(a)]],.12,4)
    }
    b.gem(bellGold,0,.045,-.229,.128,.267,.082,.28)
    b.gem(rose,0,.047,-.306,.083,.176,.059,1)
    star(b,0,.047,-.366,.071,pupil)
    b.gem(amethyst,0,-.841,.133,.119,.239,.123,.49)
    b.gem(pink,0,-1.039,.146,.069,.162,.09,1)
  })
  part('head','body',0,.457,0,b=>{
    b.ring(bellGold,0,.021,.131,.423,.016,.7)
    b.ring(pink,0,.021,.131,.461,.009,1)
    for(let i=-3;i<=3;i++){
      const a=i*.372
      b.gem(i%2?pearl:bellGold,.479*sin(a),.021+.479*cos(a),.129,.032,i===0?.178:.102,.042,.76,-a)
    }
    b.sweep(ink,[[0,-.287,.038,.193],[0,-.033,0,.365,.298],[0,.142,.037,.302,.272],
      [0,.328,.092,.17,.176],[0,.403,.366]],0,12)
    b.gem(ivory,0,-.074,-.218,.239,.298,.128,.21)
    b.gem(dusk,0,.028,-.322,.207,.142,.049,.12)
    for(const s of sides){
      b.sweep(bellGold,[[0,.156,-.268],[s*.218,.096,-.25,.057,.043],
        [s*.268,-.103,-.211,.048,.039],[s*.33,-.311,-.123]],.36,4)
      b.gem(pink,s*.092,.013,-.367,.068,.025,.014,1.12,-s*.287)
      b.sweep(dusk,[[s*.253,.061,-.053,.091],[s*.307,-.116,-.065,.149,.174],
        [s*.347,-.236,.031,.083,.124],[s*.494,-.39,.239]],0,5)
    }
    star(b,0,.134,-.343,.066,bellGold)
  })
  for(const s of sides)part('sleeve'+s,'body',s*.228,.188,0,b=>{
    b.sweep(dusk,[[0,0,0,.124],[s*.186,-.154,.034,.106],
      [s*.306,-.4,-.014,.204,.188],[s*.36,-.547,-.072,.243,.212],
      [s*.36,-.532,-.072,.011]],.03,9)
    b.gem(pearl,s*.173,-.122,-.097,.151,.218,.088,.08,s*.713)
    b.gem(orchid,s*.283,-.324,-.138,.118,.197,.095,.56,s*.48)
    b.ring(bellGold,s*.36,-.549,-.071,.223,.022,.47,PI/2,0,s*.269)
    b.gem(pink,s*.385,-.631,-.073,.068,.133,.069,1)
  })
  for(let i=0;i<3;i++)part('chime'+i,'body',0,0,0,b=>{
    b.gem(bellGold,0,.13,0,.055,.116,.044,.83)
    b.ell(orchid,0,0,0,.137,.151,.142,0,0,0,.67)
    b.ring(bellGold,0,0,0,.189,.018,.89)
    b.gem(pink,0,0,-.086,.092,.14,.083,1.13)
    star(b,0,0,-.185,.071,pupil)
  })
}

function animateCantor(b,t,run,stride,prep,thrust,after,pain){
  b.body.position.y=1.355+.106*sin(t*2.9)+.266*prep-.16*thrust
  b.body.rotation.set(-.198*run+.093*prep+.264*pain,.146*cos(t*2.1),.072*sin(t*2))
  b.head.rotation.set(-.063+.21*prep+.048*cos(t*3.1),-.131*cos(t*2.1),-.09*cos(t*1.79))
  for(const s of sides)b['sleeve'+s].rotation.set(.23+.52*thrust,.115*s,
    s*(.188+.208*cos(t*3.3)+1.181*prep+.438*thrust))
  for(let i=0;i<3;i++){
    const a=TAU*i/3+t*1.81
    const chime=b['chime'+i], free=1-prep
    chime.position.set(.888*sin(a)*free+(i-1)*.517*prep,
      (-.218+.193*cos(a*2))*free+(.021-.097*Math.abs(i-1))*prep,
      .612*cos(a)*free-.607*prep)
    chime.scale.setScalar(1+prep*.278-thrust*.851)
    chime.rotation.z=t*2.25+i
  }
}

// A heavy sentry. The kite shield pivots away during a stagger so its
// physical pose reflects the same opening used for the guard damage check.
const jade=0x18d4bd, enamel=0x174861, slate=0x192442
function guard(part){
  part('body','root',0,1.121,0,b=>{
    b.ell(slate,0,.021,.038,.489,.521,.31)
    b.gem(steel,0,.142,-.118,.577,.519,.306)
    b.gem(brass,0,.162,-.391,.201,.298,.054,.21)
    b.gem(jade,0,.167,-.437,.121,.216,.049,1)
    b.ell(brass,0,-.223,0,.425,.061,.348)
    for(const s of sides){
      b.sweep(enamel,[[s*.317,-.136,0,.109],[s*.394,-.377,0,.212,.26],[s*.45,-.665,.059]],0,4)
      b.sweep(brass,[[s*.272,-.232,-.211],[s*.383,-.369,-.264,.039],[s*.45,-.66,.044]],.24,4)
      b.ell(steel,s*.532,.292,0,.294,.237,.308)
      b.sweep(chrome,[[s*.315,.29,.035,.149],[s*.609,.42,.012,.193,.193],[s*.881,.581,.146]],.04,4)
      b.gem(brass,s*.571,.313,-.282,.097,.171,.067,.31,-s*.442)
    }
  })
  part('head','body',0,.632,-.018,b=>{
    b.ell(slate,0,.038,0,.338,.339,.295)
    b.gem(chrome,0,-.073,-.082,.356,.326,.243)
    b.gem(ink,0,-.007,-.24,.317,.162,.141)
    b.gem(jade,0,.012,-.367,.254,.028,.052,1.14)
    b.gem(brass,0,.116,-.361,.042,.203,.042,.41)
    b.sweep(brass,[[0,.177,-.249,.106],[0,.301,-.129,.074,.142],
      [0,.439,.018,.107,.166],[0,.524,.338,.065,.185],[0,.313,.651]],.11,4)
    for(const s of sides){
      b.sweep(enamel,[[s*.083,.138,-.278],[s*.259,.169,-.132,.129,.166],
        [s*.409,.213,.024,.094,.069],[s*.524,.428,.121]],0,4)
      b.sweep(brass,[[s*.015,.081,-.364],[s*.286,.096,-.236,.026],
        [s*.467,.298,.048]],.33,4)
    }
  })
  for(const s of sides){
    part('boot'+s,'body',s*.239,-.293,0,b=>{
      b.ell(slate,0,-.237,.057,.174,.323,.172)
      b.sweep(steel,[[0,-.331,.012,.162],[0,-.512,.017,.19,.177],
        [s*.031,-.774,-.021,.164]])
      b.gem(chrome,0,-.434,-.157,.183,.291,.082,.09)
      b.gem(brass,0,-.428,-.234,.091,.169,.028,.28)
      b.ell(slate,s*.018,-.697,-.121,.194,.126,.26)
      b.gem(brass,s*.018,-.706,-.275,.171,.118,.166,.29)
    })
    part('arm'+s,'body',s*.521,.228,0,b=>{
      b.sweep(slate,[[0,0,0,.162],[s*.125,-.289,-.064,.169],
        [s*.129,-.416,-.279,.173],[s*.097,-.357,-.505,.139]])
      b.gem(chrome,s*.153,-.387,-.185,.185,.238,.212,.12)
      b.ell(bronze,s*.097,-.372,-.491,.152,.172,.158)
    })
  }
  part('shield','body',-.171,-.046,-.568,b=>{
    b.sweep(brass,[[0,-.848,-.005],[0,-.372,-.038,.596,.116],[0,.32,0,.709,.113],
      [0,.534,.043,.424,.093],[0,.681,.083]],.24,4)
    b.sweep(enamel,[[0,-.772,-.044],[0,-.322,-.107,.534,.138],[0,.286,-.064,.644,.121],
      [0,.503,-.017,.381,.093],[0,.612,.014]],0,4)
    for(const s of sides){
      b.sweep(jade,[[0,-.611,-.163],[s*.392,-.289,-.157,.024],
        [s*.508,.211,-.108,.019],[s*.127,.453,-.138]],.91,4)
      b.sweep(chrome,[[s*.054,-.371,-.209],[s*.264,-.192,-.222,.087,.07],
        [s*.348,.098,-.152,.107,.061],[s*.62,.417,-.036]],0,4)
      b.gem(brass,s*.517,.249,-.119,.041,.092,.033,.39,-s*.49)
    }
    b.ring(brass,0,.016,-.239,.234,.021,.61)
    b.gem(brass,0,0,-.247,.15,.451,.072,.46)
    b.gem(carbon,0,0,-.316,.108,.341,.061)
    b.gem(jade,0,0,-.363,.062,.241,.052,1)
    star(b,0,0,-.417,.075,pupil)
  })
  part('mace','arm1',.101,-.36,-.488,b=>{
    b.sweep(brass,[[0,-.292,0,.044],[0,.538,0,.054]],.21)
    b.gem(chrome,0,.498,0,.187,.417,.17,.12)
    b.gem(enamel,0,.518,0,.214,.249,.195)
    for(const s of sides)b.gem(brass,s*.14,.526,0,.092,.281,.115,.37,-s*.129)
    b.gem(jade,0,.526,-.184,.086,.154,.047,1)
  })
}

function animateGuard(b,t,run,stride,prep,thrust,after,pain,state){
  const gait=sin(stride*.6)*run
  const down=Math.max(0,state.broken||0)
  const open=Math.min(1,down*4+(state.mode==='recover'?1-state.progress:0))
  b.body.position.y=1.125+.017*sin(t*3)+.046*Math.abs(gait)-.082*prep
  b.body.rotation.set(.12*prep-.15*thrust+.167*pain,.193*prep-.159*thrust,.032*gait)
  b.head.rotation.set(.105*prep-.063*pain,-.191*prep+.14*thrust,.031*cos(t*2))
  for(const s of sides){
    b['boot'+s].rotation.x=s*gait*.5+.197*prep
    b['boot'+s].position.y=-.293+.065*prep
    b['arm'+s].rotation.x=s===1?.146+.976*prep+.46*thrust:.116-.613*prep+.607*thrust
  }
  b.mace.rotation.x=-.34-.782*prep-1.602*thrust
  b.shield.rotation.set(-.099*prep-.166*thrust,.129+.75*open,-.133*prep+.44*open)
  b.shield.position.set(-.17-.142*prep-.549*open,-.034+.079*prep-.298*open,
    -.583+.153*prep-.679*thrust+.268*open)
}

// These are cast into the static meshes at construction time, keeping a
// single material and a shared set of geometries for every chapter's boss.
function wardrobe(realm){
  const [plate,mail,edge,inlay,dark,core,light]=[
    null,
    [0xba8755,0x356e75,0xdaa96e,0x97ffed,0x122839,0x0beacd,0xd4fff1],
    [0xffc7d0,0xa86491,0xf6d289,0xc0ffcb,0x401c50,0xff3289,0xffd0ec],
    [0xc77a37,0x764528,0xfdd174,0xb7e6ff,0x302235,0xffaa23,0xfff0a3],
    [0xf8fcff,0xc2dcff,0xa2aeed,0xd1ffff,0x434d8e,0x6988ff,0xaeffff],
    [0x47405b,0x251930,0xe06d60,0xff6968,0x171323,0xff1534,0xffcd83],
  ][realm]
  return new Map([[ivory,plate],[pearl,mail],[chrome,edge],[frost,inlay],
    [steel,dark],[rose,core],[lilac,light]])
}

function cog(b,x,y,z,r,teeth){
  b.ring(steel,x,y,z,r*.82,r*.123,.02)
  b.ring(chrome,x,y,z-.061,r*.91,r*.026,.41)
  b.ring(rose,x,y,z-.062,r*.734,r*.017,.93)
  for(let i=0;i<teeth;i++){
    const a=TAU*i/teeth
    const px=sin(a)*r,py=cos(a)*r
    b.sweep(ivory,[[x+px*.8,y+py*.8,z,.178*r,.099*r],
      [x+px*.987,y+py*.987,z,.141*r,.114*r],[x+px*1.03,y+py*1.03,z,.128*r,.013*r]],.15,4)
    if(i%2===0)b.sweep(chrome,[[x,y,z,.05*r],[x+px*.615,y+py*.615,z,.061*r],
      [x+px*.765,y+py*.765,z,.099*r]],.22,4)
  }
  b.gem(chrome,x,y,z,.258*r,.258*r,.13,.43)
  star(b,x,y,z-.133,.128*r,lilac)
}

function flower(b,x,y,z,r){
  for(let i=0;i<6;i++){
    const a=i*PI/3
    b.gem(i%2?ivory:pearl,x+sin(a)*r*.58,y+cos(a)*r*.58,z,
      r*.317,r*.536,r*.193,.38,-a)
  }
  b.gem(rose,x,y,z-.131*r,r*.37,r*.37,r*.29,1.23)
  star(b,x,y,z-.423*r,r*.237,pupil)
}

function crown(b,realm){
  if(realm===1){
    // A brass tide dial with three broken crests.
    for(let i=0;i<3;i++){
      const a=i*TAU/3+.143
      b.ring(chrome,0,0,0,1.002,.037,.58,0,0,a,1.82)
      b.ring(rose,0,0,0,.934,.014,1,0,0,a+.18,1.82)
      b.gem(frost,cos(a)*.99,sin(a)*.99,0,.058,.176,.045,.93,a-PI/2)
      b.gem(chrome,cos(a+.12)*.93,sin(a+.12)*.93,0,.049,.107,.041,.69,a+.12-PI/2)
    }
    b.ring(pearl,0,0,0,.863,.025,.21)
  }else if(realm===2){
    b.ring(chrome,0,0,0,.787,.018,.61)
    for(let i=0;i<14;i++){
      const a=TAU*i/14,x=sin(a),y=cos(a),r=i%2?1.32:1.074
      b.sweep(i%2?pearl:ivory,[[.411*x,.411*y,0],[.813*x,.813*y,.047,.142,.077],
        [x*r*.826,y*r*.826,.031,.105,.044],[x*r,y*r,.094]],.34,4)
      b.gem(i%2?rose:chrome,.864*x,.864*y,-.038,.033,.184,.023,.95,-a)
    }
  }else if(realm===3){
    b.ring(ivory,0,0,0,1.047,.062,.28)
    b.ring(chrome,0,0,-.041,.992,.017,.81)
    b.ring(rose,0,0,0,.787,.014,.88)
    for(let i=0;i<60;i++){
      const a=TAU*i/60, hour=i%5===0
      b.gem(hour?lilac:chrome,.906*sin(a),.906*cos(a),0,hour?.036:.011,
        hour?.119:.044,.017,hour?1:.43,-a)
      if(i%15===0)b.gem(chrome,sin(a)*1.13,cos(a)*1.13,0,.103,.25,.056,.61,-a)
    }
  }else if(realm===4){
    b.ring(chrome,0,0,0,.881,.019,.81)
    for(let i=0;i<8;i++){
      const a=i*PI/4,x=sin(a),y=cos(a)
      b.gem(pearl,x*.793,y*.793,0,.064,.576,.043,.6,-a)
      b.gem(lilac,x*.917,y*.917,-.035,.023,.354,.024,1.18,-a)
      for(const s of sides)b.gem(frost,x*1.026+s*y*.108,y*1.026-s*x*.108,
        0,.036,.189,.031,.63,-a-s*.77)
    }
  }else{
    b.ell(0x0b0611,0,0,.048,1.052,1.052,.086)
    b.ring(rose,0,0,-.037,1.048,.053,1.31)
    b.ring(lilac,0,0,-.065,1.014,.016,1.15)
    for(let i=0;i<23;i++){
      const a=TAU*i/23,x=sin(a),y=cos(a),r=1.2+(i%3)*.146
      b.sweep(i%3?rose:chrome,[[x*.981,y*.981,-.061,.012],[x*1.073,y*1.073,-.052,.073,.02],
        [x*r-y*.19,y*r+x*.19,-.01]],.92,4)
      if(i%3===0)b.ring(rose,0,0,-.023,1.169,.012,1,0,0,a,.389)
    }
  }
}

function mantle(b,realm,s){
  if(realm===1){
    // A curled prow, three blades of sea glass and a swinging lantern.
    b.sweep(pearl,[[s*.069,0,0,.19],[s*.916,.16,.098,.201,.167],
      [s*1.66,.583,.21,.169,.103],[s*1.911,1.03,.22,.087],[s*1.815,1.35,.206]],.08,4)
    b.sweep(chrome,[[s*.136,.137,-.111],[s*.905,.198,-.094,.036],
      [s*1.636,.57,.091,.068],[s*1.882,1.033,.125,.043],[s*1.826,1.345,.197]],.32,4)
    for(let k=0;k<3;k++){
      const x=1.508-k*.252
      b.sweep(k%2?ivory:steel,[[s*x,(x-.7)*.4,.15,.11],[s*(x-.256),-.161,.134,.218,.092],
        [s*(x-.281),-.496-k*.221,.301,.097,.083],[s*(x-.021),-.834-k*.26,.48]],.07,4)
      b.sweep(rose,[[s*x,.13,.002],[s*(x-.256),-.161,.033,.028],
        [s*(x-.281),-.496-k*.221,.201,.017],[s*(x-.021),-.834-k*.26,.475]],1,4)
    }
    b.sweep(chrome,[[s*1.803,.714,.22,.021],[s*1.803,-.15,.22,.021]],.35)
    b.gem(chrome,s*1.803,-.305,.198,.257,.447,.215,.41)
    b.gem(rose,s*1.803,-.304,.063,.177,.289,.148,1.23)
    star(b,s*1.803,-.307,-.089,.121,pupil)
  }else if(realm===2){
    for(let k=0;k<4;k++){
      const a=1.031-k*.694,x=cos(a)*2.143,y=sin(a)*1.897
      b.sweep(k%2?pearl:ivory,[[s*.19,0,0,.106],[s*x*.514,y*.327,.165,.312,.13],
        [s*x*.813,y*.765,.179,.213,.143],[s*x,y,.345]],.09,4)
      b.sweep(chrome,[[s*.211,0,-.037],[s*x*.514,y*.327,.017,.054],
        [s*x*.813,y*.765,.027,.039],[s*x,y,.338]],.39,4)
    }
    b.sweep(0x264f50,[[s*.164,-.341,-.024,.082],[s*.898,-.108,-.127,.075],
      [s*1.341,.49,-.148,.067],[s*1.746,.959,-.162,.059],[s*2.345,1.163,-.053]],.16,4)
    for(let k=0;k<3;k++)flower(b,s*(.971+k*.444),-.027+k*.507,-.208,.324-k*.044)
  }else if(realm===3){
    b.sweep(steel,[[s*.09,0,0,.231],[s*.759,.133,.044,.213,.13],
      [s*1.54,.405,.143,.169,.118],[s*2.17,.943,.261]],0,4)
    b.sweep(chrome,[[s*.206,.033,-.157],[s*1.081,.251,-.101,.043],
      [s*1.532,.416,.017,.053],[s*2.16,.941,.242]],.47,4)
    for(let k=0;k<3;k++){
      const x=1.23-.237*k,h=1.31+.161*k
      b.sweep(chrome,[[s*x,-.237,.044,.028],[s*x,-h,.233,.018]],.47)
      b.gem(k===1?lilac:ivory,s*x,-h,.223,.09,.221,.092,.63)
    }
    cog(b,s*1.698,.484,.133,.633,10)
    cog(b,s*1.633,-.464,.093,.37,8)
  }else if(realm===4){
    // An opened codex. Each folded page fans from the bound lower corner.
    for(let k=0;k<6;k++){
      const x=1.21+.171*k,y=1.721-.302*k,z=.258-k*.047
      b.sweep(k%2?pearl:ivory,[[s*.324,-.528,z,.096],
        [s*(x*.68),y*.261-.111,z,.342,.053],
        [s*(x*.887),y*.722,z,.254,.049],[s*x,y,z]],.18,4)
      b.sweep(chrome,[[s*.475,-.449,z-.061],[s*(x*.72),y*.325-.097,z-.058,.022],
        [s*x,y,z-.016]],.43,4)
      for(let j=0;j<3;j++){
        const f=.737+j*.064
        b.gem(steel,s*x*f,y*f-.241+j*.026,z-.069,.017,.119-j*.016,.009,.12,
          -s*atan2(x,y+.528)+PI/2)
      }
    }
    for(let k=0;k<3;k++){
      const x=1.318+k*.311
      b.gem(chrome,s*x,-.587-k*.065,.124,.163,.526-k*.115,.124,.25,s*.222)
      b.gem(frost,s*x,-.587-k*.065,0,.052,.343-k*.073,.04,.94,s*.222)
    }
  }else{
    for(let k=0;k<7;k++){
      const a=1.09-k*.37,r=k%2?2.151:2.808,x=cos(a)*r,y=sin(a)*r*.815
      b.sweep(k%2?ivory:steel,[[s*.187,0,0,.118],[s*x*.421,y*.305,.12,.215,.149],
        [s*x*.724,y*.712,.136,.154,.086],[s*x,y,.266]],.02,4)
      b.sweep(rose,[[s*.391,0,-.064],[s*x*.421,y*.305,-.031,.057],
        [s*x*.724,y*.712,.046,.023],[s*x,y,.251]],1,4)
      b.gem(k%2?rose:chrome,s*x*.969,y-.186,.237,.044,.149,.046,.87,-s*atan2(x,y))
    }
    b.gem(rose,s*.974,0,-.142,.289,.481,.174,.82,-s*.868)
    b.gem(carbon,s*.974,0,-.221,.218,.419,.158,.22,-s*.868)
    star(b,s*.974,0,-.388,.137,lilac)
  }
}

function regalia(b,realm){
  if(realm===3){
    b.ring(chrome,0,0,-1.709,.401,.045,.79,PI/2)
    b.ring(lilac,0,0,-1.709,.339,.014,.88,PI/2)
  }
  for(const s of sides){
    if(realm===1){
      b.sweep(chrome,[[0,0,-.696],[s*.273,0,-1.027,.073,.059],
        [s*.345,0,-1.768,.072,.089],[s*.268,0,-2.445]],.45,4)
      b.gem(rose,s*.307,0,-1.511,.058,.055,.466,.86)
    }else if(realm===2){
      b.sweep(pearl,[[0,0,-.427],[s*.349,.031,-.952,.153,.104],
        [s*.266,-.059,-1.341,.083,.061],[s*.107,0,-1.834]],.31,4)
      b.gem(chrome,s*.214,0,-1.58,.116,.061,.256,.43,0,s*.532)
    }else if(realm===4){
      for(let k=0;k<5;k++)b.gem(pearl,s*.166,0,-1.08-k*.254,
        .119,.056,.374,.47,0,-s*.51)
    }else if(realm===5){
      for(let k=0;k<4;k++)b.gem(rose,s*.231,0,-1.404-k*.234,
        .068,.043,.156,1,0,-s*.428)
    }
  }
}

function animateCrown(b,t,prep,thrust,after,state,realm){
  const {action,mode,progress}=state
  const charge=state.hp<=state.max*.5 ? 1 : 0
  b.halo.scale.setScalar(1+.119*prep+.068*charge)
  if(realm===3)b.halo.rotation.z=-Math.floor(t*2)*PI/30
  if(realm===4)b.halo.rotation.z=-t*.401+.19*prep
  if(realm===5)b.halo.rotation.z=t*(.521+.38*charge)
  const opened=action==='clock'||action==='quills'||action==='blossom'
  for(const s of sides){
    const wing=b['wing'+s]
    wing.rotation.z+=s*(realm===1?.036:realm===2?.093*cos(t*4.85):realm===5?-.108:0)
    if(charge)wing.scale.multiplyScalar(1.09)
    if(opened)wing.rotation.y+=s*(.271*prep+.207*thrust)
  }
  if(opened){
    b['upper-1'].rotation.z-=1.1*prep+.67*thrust
    b.upper1.rotation.z+=.675*prep+.412*thrust
  }
  if(b.offBlade){
    b['upper-1'].rotation.x+=1.161*thrust
    b.offBlade.rotation.set(-1.073+1.328*prep-.618*thrust,.621+1.043*prep-.852*thrust-.677*after,-.61)
  }
  if(action==='blink'&&mode==='windup'){
    const fade=1-smooth(progress/.36)
    b.body.scale.set(1-fade*.76,1+fade*.528,1-fade*.76)
    b.body.rotation.y+=TAU*fade
  }else b.body.scale.setScalar(1)
}
