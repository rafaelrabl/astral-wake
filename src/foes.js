import * as T from 'three'

const PI = Math.PI
const TAU = 2 * PI
const { sin, cos } = Math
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
  vertices = []
  normals = []
  colors = []
  lights = []
  indices = []

  append(geo, tint, light = 0, x = 0, y = 0, z = 0, a = 1, b = 1, c = 1, rx = 0, ry = 0, rz = 0) {
    mat.compose(p.set(x, y, z), q.setFromEuler(new T.Euler(rx, ry, rz)), scl.set(a, b, c))
    norm.getNormalMatrix(mat)
    const offset = this.vertices.length / 3
    color.set(tint)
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

function warden(part) {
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
  part('blade','hand1',0,-.565,-.046,b => {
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
  })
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

function animateWarden(b,t,run,stride,prep,thrust,after,pain) {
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
}

// Sample the animated blade in actor space so a turn of the entire enemy
// doesn't stretch the edge of the sword into a full circle.
function bladeRibbon(root, blade) {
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
      colors.setXYZW(j+1,.53,.024,1,.26*opacity)
      colors.setXYZW(j+2,1,.025,.42,.66*opacity)
      colors.setXYZW(j+3,1,.67,.91,.96*opacity)
    }
    geo.setDrawRange(0,(count-1)*18)
    positions.needsUpdate=colors.needsUpdate=true
  }
}

const species = {
  imp: [imp,animateImp],
  wisp: [wisp,animateWisp],
  warden: [warden,animateWarden],
}
const library = new Map()
function prefab(kind) {
  if (!library.has(kind)) {
    const pieces = []
    species[kind][0]((name,parent,x,y,z,draw) => {
      const sculpt = new Sculpt()
      draw(sculpt)
      pieces.push({name,parent,x,y,z,geo:sculpt.build()})
    })
    library.set(kind,pieces)
  }
  return library.get(kind)
}

export function createFoe(kind) {
  const root = new T.Group()
  const actor = new T.Group()
  const bones = {root:actor}
  const material = voidSilk()
  root.add(actor)
  for (const {name,parent,x,y,z,geo} of prefab(kind)) {
    const m = new T.Mesh(geo,material)
    m.name = name
    m.position.set(x,y,z)
    bones[parent].add(m)
    bones[name] = m
  }
  const animate = species[kind][1]
  const ribbon = bones.blade && bladeRibbon(root,bones.blade)
  const phase = Math.random() * TAU
  let run = 0, stride = phase

  function update(dt, {time=0,mode='idle',speed=0,progress=0,hit=0}) {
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
    animate(bones,t,run,stride,prep,thrust,after,pain)
    ribbon?.(dt,mode,u)
    material.uniforms.pulse.value = sin(t*5)
    material.uniforms.charge.value = prep*(.67+.27*sin(t*21)) + .391*thrust
    material.uniforms.flash.value = clamp(hit*.885 + (dead ? u : spawn ? 1-u : 0))
  }

  update(0,{})
  return {root,update}
}
