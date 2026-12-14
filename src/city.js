import * as THREE from 'three'

const { sin, cos, PI, sqrt, abs } = Math
const TAU = 2 * PI
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const up = V(0, 1, 0)
const colors = new Map()
function color(value) {
  if (typeof value !== 'number') return value
  if (!colors.has(value)) colors.set(value, new THREE.Color(value))
  return colors.get(value)
}

// Each section of the boulevard is constructed in a frame with local +Z facing
// toward the plaza. Bake the geometry into a handful of shared draw calls.
function frame(x, y, z, angle = 0, scale = 1) {
  const c = cos(angle) * scale, s = sin(angle) * scale
  return (u, v, w) => V(x + c*u - s*w, y + scale*v, z + s*u + c*w)
}
function radial(a, r = 19.35) {
  return frame(sin(a)*r, 0, -cos(a)*r, a)
}

class Batch {
  constructor() {
    this.positions = []
    this.colors = []
    this.uvs = []
    this.indices = []
  }
  face(a, b, c, d, tint, top = tint, uv = [0, 0, 1, 1]) {
    const n = this.positions.length/3, base = color(tint), tip = color(top)
    this.positions.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z)
    this.colors.push(base.r,base.g,base.b, base.r,base.g,base.b, tip.r,tip.g,tip.b)
    this.uvs.push(uv[0],uv[1], uv[2],uv[1], uv[2],uv[3])
    this.indices.push(n,n+1,n+2)
    if (d) {
      this.positions.push(d.x,d.y,d.z)
      this.colors.push(tip.r,tip.g,tip.b)
      this.uvs.push(uv[0],uv[3])
      this.indices.push(n,n+2,n+3)
    }
  }
  build(scene, name, mat) {
    const geo = new THREE.BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    if (mat.isMeshLambertMaterial) geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, mat)
    mesh.name = name
    mesh.receiveShadow = mat.isMeshLambertMaterial
    scene.add(mesh)
    this.positions = this.colors = this.uvs = this.indices = null
    return mesh
  }
}

function canvasMap(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d'))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function haloMap() {
  return canvasMap(128, ctx => {
    const g = ctx.createRadialGradient(64,64,0,64,64,64)
    for (const [t,opacity] of [[0,1],[.12,.8],[.27,.46],[.55,.14],[.8,.04],[1,0]]) {
      g.addColorStop(t,'rgba(255,255,255,'+opacity+')')
    }
    ctx.fillStyle = g
    ctx.fillRect(0,0,128,128)
  })
}

// Sixteen backlit interiors. The first three rows contain curtains and
// blinds, the last has a brass and etched-glass entrance pattern.
function windowAtlas() {
  return canvasMap(1024, ctx=>{
    let n=893
    const noise=()=>((n=Math.imul(n,48271)>>>0)/4294967296)
    for(let i=0;i<16;i++){
      ctx.save()
      ctx.translate((i%4)*256, Math.floor(i/4)*256)
      ctx.beginPath()
      ctx.rect(0,0,256,256)
      ctx.clip()
      const light=ctx.createRadialGradient(114,185,0,125,124,201)
      light.addColorStop(0,'#fff')
      light.addColorStop(.64,'#dfdfdf')
      light.addColorStop(.9,'#929292')
      light.addColorStop(1,'#515151')
      ctx.fillStyle=light
      ctx.fillRect(0,0,256,256)
      if(i<12){
        for(let x=0;x<256;x+=2) {
          ctx.fillStyle='rgba(12,18,42,'+(.105+.091*sin(x*.22)+noise()*.048)+')'
          ctx.fillRect(x,0,2,256)
        }
        ctx.fillStyle='rgba(8,12,22,.58)'
        for(let y=0;y<21+12*(i%9);y+=9){
          ctx.fillRect(0,y,256,4)
        }
        if(i%3===0) {
          ctx.fillStyle='rgba(8,16,24,.21)'
          ctx.fillRect(0,200+noise()*16,256,76)
          for(let k=0;k<4;k++) ctx.fillRect(12+noise()*228,161+noise()*53,noise()*42+9,96)
        }
      } else {
        for(let j=0;j<2;j++){
          ctx.save()
          if(j===1){ctx.translate(256,0);ctx.scale(-1,1)}
          ctx.fillStyle='rgba(8,12,29,.37)'
          ctx.fillRect(5,4,10,250)
          ctx.fillRect(19,4,3,250)
          ctx.fillRect(35,0,3,80)
          ctx.strokeStyle='rgba(2,5,20,.62)'
          ctx.lineWidth=3.5
          for(let k=0;k<3;k++){
            const l=8*k
            ctx.beginPath()
            ctx.moveTo(15,86+l)
            ctx.lineTo(87+l,44)
            ctx.lineTo(127,96-l)
            ctx.moveTo(15,217-l)
            ctx.lineTo(72-l,179)
            ctx.lineTo(127,205+l)
            ctx.stroke()
          }
          ctx.lineWidth=1.5
          ctx.beginPath()
          ctx.moveTo(68,96)
          ctx.lineTo(42,123)
          ctx.lineTo(68,150)
          ctx.lineTo(94,123)
          ctx.closePath()
          ctx.stroke()
          for(let k=-2;k<=2;k++)ctx.fillRect(68+7*k,113+3*abs(k),3,20-6*abs(k))
          ctx.restore()
        }
        const fade=ctx.createLinearGradient(0,123,0,255)
        fade.addColorStop(0,'rgba(9,11,30,0)')
        fade.addColorStop(1,'rgba(9,11,30,.8)')
        ctx.fillStyle=fade
        ctx.fillRect(0,124,256,132)
      }
      for(let j=0;j<13;j++){
        ctx.strokeStyle='rgba(7,12,21,'+(.19-j*.013)+')'
        ctx.strokeRect(j,j,256-2*j,256-2*j)
      }
      for(let k=0;k<540;k++){
        ctx.fillStyle='rgba(12,17,31,.13)'
        ctx.fillRect(noise()*256,noise()*256,noise()*2,noise()*3)
      }
      ctx.restore()
    }
  })
}

export function createCity(scene) {
  let seed = 591
  function rand(a=0, b=1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return a+(b-a)*seed/4294967296
  }
  const sample = arr => arr[Math.floor(rand(0,arr.length))]

  const stone=new Batch(), luminous=new Batch(), lights=new Batch(), stain=new Batch(), panes=new Batch()
  const colliders=[]
  const ink=0x101426, jet=0x1a2237, slate=0x2b354c, iron=0x43506a, silver=0x8097b2
  const brass=0x927865, gold=0xc6aa76, lavender=0xb1aaff, scarlet=0xff375e
  const cyan=0x70ecff, mint=0x94ffe9, white=0xeaffff, ivory=0xffe6bc
  const lit=(hex,k=1.6)=>color(hex).clone().multiplyScalar(k)
  const clock={value:0},dissolve={value:0}
  function shade(x,z,r,d=r,tint=0x081533,y=.018) {
    stain.face(V(x-r,y,z+d), V(x+r,y,z+d), V(x+r,y,z-d), V(x-r,y,z-d), tint)
  }
  function glow(pos, size, tint, power = 1) {
    // Size is stored in the corners' offsets in UV space. The vertex
    // shader expands the quad in camera space to keep halos circular.
    const c=color(tint).clone().multiplyScalar(power)
    lights.face(pos,pos,pos,pos,c,c,[-size,-size,size,size])
  }
  function stack(p, x,z, sides, rows, batch=stone) {
    let last
    for (const [y,r,tint,top=tint] of rows) {
      const row=[]
      for(let j=0;j<sides;j++) {
        const a=(j+.5)/sides*TAU
        row.push(p(x+r*sin(a),y,z+r*cos(a)))
      }
      if(last) {
        for(let j=0;j<sides;j++) {
          const k=(j+1)%sides
          if(r===0) batch.face(last[j],last[k],row[j],null,tint,top)
          else batch.face(last[j],last[k],row[k],row[j],tint,top)
        }
      }
      last=row
    }
  }
  function box(p, x,y,z, w,h,d, tint, top=tint, batch=stone) {
    const a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2
    const base=[p(a,y,r),p(b,y,r),p(b,y,l),p(a,y,l)]
    const tip=[p(a,y+h,r),p(b,y+h,r),p(b,y+h,l),p(a,y+h,l)]
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      batch.face(base[i],base[j],tip[j],tip[i],tint,top)
    }
    batch.face(...tip,top)
    batch.face(...base,tint)
  }
  function rod(a,b,width,tint, end=width, n=5, batch=stone) {
    const dir=b.clone().sub(a).normalize()
    const u=V(0,0,0).crossVectors(dir,abs(dir.y)<.98?up:V(1,0,0)).normalize()
    const v=V(0,0,0).crossVectors(dir,u)
    let prev, tip
    for(let i=0;i<=n;i++) {
      const t=TAU*i/n
      const axis=V(0,0,0).addScaledVector(u,sin(t)).addScaledVector(v,cos(t))
      const q=a.clone().addScaledVector(axis,width), s=b.clone().addScaledVector(axis,end)
      if(i) batch.face(prev,q,s,end ? tip : null,tint)
      prev=q
      tip=s
    }
  }
  function gem(p,x,y,z,w,h,tint,batch=luminous) {
    stack(p,x,z,5,[[y-h,0],[y,w,tint],[y+h,0,tint]],batch)
  }
  function diamond(p,x,y,z,w,h,t,tint,batch=stone) {
    const points = [p(x,y-h,z),p(x+w,y,z),p(x,y+h,z),p(x-w,y,z)]
    const inner = [p(x,y-h+t*1.6,z),p(x+w-t,y,z),p(x,y+h-t*1.6,z),p(x-w+t,y,z)]
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      batch.face(points[i],points[j],inner[j],inner[i],tint)
    }
  }
  function panel(p,x,y,z,w,h,tint,top=tint,batch=luminous) {
    const l=x-w*.5,r=x+w*.5
    batch.face(p(l,y,z),p(r,y,z),p(r,y+h,z),p(l,y+h,z),tint,top)
  }
  function glass(p,x,y,z,w,h,bottom,top,number) {
    const l=x-w*.5,r=x+w*.5
    const u=(number%4)*.25,v=.75-Math.floor(number/4)*.25
    panes.face(p(l,y,z),p(r,y,z),p(r,y+h,z),p(l,y+h,z),bottom,top,[u+.003,v+.003,u+.247,v+.247])
  }
  function line(p,z,w,tint,points,batch=luminous) {
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[u,v]=points[i], a=Math.atan2(y-v,u-x)
      const dx=w*.5*sin(a),dy=w*.5*cos(a)
      batch.face(p(x-dx,y-dy,z),p(u-dx,v-dy,z),p(u+dx,v+dy,z),p(x+dx,y+dy,z),tint)
    }
  }
  function arc(p,x,y,z,r,h,w,tint,full=false,batch=luminous){
    const points=[]
    for(let i=0;i<=(full?48:24);i++) {
      const t=i/24*PI
      points.push([x+r*cos(t),y+h*sin(t)])
    }
    line(p,z,w,tint,points,batch)
  }
  function star(p,x,y,z,r,tint){
    for(let k=0;k<8;k++) {
      const u=k*PI/4,v=u+PI/8,l=k%2?r*.49:r
      luminous.face(p(x,y,z),p(x+cos(u-PI/8)*r*.23,y+sin(u-PI/8)*r*.23,z),
        p(x+cos(u)*l,y+sin(u)*l,z),p(x+cos(v)*r*.23,y+sin(v)*r*.23,z),tint)
    }
  }

  // Original lettering constructed from six different stroke patterns.
  function glyph(p,x,y,z,s,tint,kind) {
    const q=(a,b,c)=>p(x+a*s,y+b*s,z+c)
    const paths=[
      [[-.34,.4],[.3,.4],[-.3,-.17],[.34,-.17],[.07,-.44]],
      [[-.36,0],[.1,.42],[.34,0],[.1,-.42],[-.36,0],[.06,0]],
      [[-.28,-.45],[-.28,.45],[.3,.16],[-.28,-.06],[.32,-.4]],
      [[-.36,.36],[0,-.4],[.33,.36],[-.22,.07],[.34,-.13]],
      [[-.34,.4],[.28,.23],[.28,-.4],[-.23,-.4],[-.23,.04],[.03,-.12]],
      [[.35,.24],[-.15,.41],[-.36,.06],[.3,.06],[-.26,-.4],[.34,-.26]]
    ]
    line(q,0,.071,tint,paths[kind%paths.length])
    if(kind%2===0) panel(q,-.41,-.36,0,.035,.68,tint)
  }
  function sign(p,x,y,z,size,count,accent,horizontal=false) {
    const w=horizontal ? (count+.6)*size : size*1.35,h=horizontal?size*1.32:(count+.62)*size
    const light=lit(accent,1.52)
    box(p,x,y-.12,z-.16,w+.26,h+.25,.32,jet,iron)
    if(z>.52){
      for(const v of [y+.09,y+h-.09]) {
        box(p,x,v,-.04+z*.5,w*.81,.096,z,slate,iron)
        for(const s of [-1,1]) gem(p,x+s*(w*.5+.062),v,z+.016,.036,.044,silver,stone)
      }
    }
    panel(p,x,y,z+.013,w,h,0x080d23,0x15132b)
    for(const dir of [-1,1]) {
      panel(p,x+dir*w*.486,y,z+.026,.036,h,accent)
      panel(p,x,y+h*(.5+.493*dir),z+.026,w,.042,accent)
      for(let j=0;j<4;j++) {
        const yy=y+h*(.5+.48*dir)+dir*j*.038
        panel(p,x,yy,z+.033,w*(1-j*.15),.026,silver)
      }
    }
    for(let i=0;i<count;i++) {
      const u=horizontal ? x+(i-(count-1)*.5)*size : x
      const v=horizontal ? y+h*.5 : y+(i+.8)*size
      glyph(p,u,v,z+.048,size,light,Math.floor(rand(0,6)))
    }
    glow(p(x,y+h*.54,z+.08),size*2.85,accent,.19)
  }
  function clockwork(p,x,y,z,r,accent){
    arc(p,x,y,z,r,r,.26,jet,true,stone)
    arc(p,x,y,z+.015,r,r,.048,accent,true)
    arc(p,x,y,z+.028,r*.82,r*.82,.021,silver,true)
    for(let i=0;i<16;i++){
      const t=i/16*TAU
      const q=(a,b,c)=>p(x+a*cos(t)+b*sin(t),y+b*cos(t)-a*sin(t),z+c)
      diamond(q,0,r*.59,.032,r*.087,r*.36,.032,i%2?iron:accent,luminous)
      panel(q,0,r*.82,.04,.034,.18,white)
    }
    star(p,x,y,z+.07,r*.53,lit(accent))
    glow(p(x,y,z+.11),r*1.3,accent,.27)
  }
  function office(p,w,h,columns,ground,accent,mode,detail=true) {
    const spacing=w/columns, floor=mode===0?2.54:2.86
    const count=Math.floor((h-ground)/floor)
    for(let j=0;j<=columns;j++){
      const x=j*spacing-w*.5
      if(detail) {
        box(p,x,ground,.082,.22,h-ground,.2,jet,iron)
        box(p,x,ground,.189,.081,h-ground,.038,iron,slate)
        if(mode===0 && j%2===0) panel(p,x,ground+.23,.211,.024,h-ground-.31,0x2e6480)
      }
      if(j===columns) continue
      const u=x+spacing*.5
      for(let l=0;l<count;l++) {
        const y=ground+.29+l*floor
        const paneWidth=spacing*(mode===0 ? .56 : .71), paneHeight=floor*(mode===2 ? .52 : .68)
        const chance=rand(), bright=chance<(detail ? .36 : .29)
        const pane=bright?sample([accent,white,0xa9d0f9,ivory,0xdbeaff]):sample([0x26366c,0x263957,0x233359])
        const k=bright?rand(.73,1.94):rand(.36,.88)
        if(!detail) {
          panel(p,u,y,.015,paneWidth,paneHeight,lit(pane,k*.68),lit(pane,k*.49))
          continue
        }
        const frameWidth=paneWidth+.16
        panel(p,u,y-.081,.012,frameWidth,paneHeight+.18,ink)
        glass(p,u,y,.017,paneWidth,paneHeight,lit(pane,k),lit(pane,k*.91),(j*7+l*5)%12)
        panel(p,u,y,.03,.052,paneHeight,ink)
        panel(p,u,y+paneHeight*.71,.033,paneWidth,.055,ink)
        box(p,u,y-.084,.063,paneWidth+.18,.082,.14,slate,iron)
        for(const s of [-1,1]) {
          panel(p,u+s*(paneWidth*.5+.054),y,.042,.042,paneHeight,iron,slate,stone)
          panel(p,u+s*paneWidth*.5,y,.04,.021,paneHeight,0x35405a)
        }
        if(mode===0) {
          panel(p,u,y-.58,.046,frameWidth,.39,jet,slate,stone)
          for(let i=0;i<3;i++) panel(p,u,y-.49+.089*i,.051,paneWidth,.028,iron,slate,stone)
        }
        if(mode!==0) {
          panel(p,u,y-.086,.04,paneWidth+.11,.086,iron,slate,stone)
          panel(p,u,y+paneHeight,.04,paneWidth+.13,.066,slate,iron,stone)
          if(mode===2) diamond(p,u,y+paneHeight+.55,.034,paneWidth*.38,.41,.074,iron)
        }
        if(l%3===0 && bright && chance<.09) glow(p(u,y+.61,.075),1.9,pane,.24)
      }
    }
    if(!detail) return
    for(let k=0;k<=count;k++){
      const y=ground+k*floor
      if(mode!==0 || k%4===0) {
        box(p,0,y-.16,.052,w,.16,.18,slate,iron)
        if(k%3===0) box(p,0,y-.37,.12,w,.25,.23,ink,slate)
      }
    }
  }

  // Curved front canopy, luminous fanlights, rows of brass lamps.
  function theatre(p,accent) {
    box(p,0,.15,.31,7.36,6.8,.61,jet,ink)
    for(let j=-2;j<=2;j++){
      const x=j*1.14
      box(p,x,.48,.67,1.15,3.54,.21,slate,iron)
      glass(p,x,.54,.79,.96,3.05,lit(ivory,1.65),lit(0xffdaa8,1.48),j+14)
      panel(p,x,.54,.8,.053,3.02,jet)
      for(const y of [.7,2.52,3.06]) panel(p,x,y,.81,.95,.055,brass)
      if(j%2===0) glow(p(x,1.64,.85),2.21,ivory,.52)
    }
    for(let j=0;j<5;j++) {
      const d=(5-j)*.37
      box(p,0,j*.102,d*.5+.56,6.47,.109,d,slate,iron)
      panel(p,0,j*.102+.081,d+.568,6.38,.014,j%2 ? silver : 0x7599ab)
    }
    for(const s of [-1,1]) {
      const x=s*3.4
      box(p,x,0,.78,.62,5.25,.78,slate,jet)
      for(let j=-1;j<=1;j++) panel(p,x+.13*j,.28,1.18,.042,4.87,accent)
      for(let j=0;j<4;j++) {
        box(p,x,j*.37,2.55-j*.39,.53,.45,.46,iron,slate)
        box(p,x,j*.37+.42,2.55-j*.39,.57,.058,.54,brass,silver)
      }
    }
    for(let i=0;i<=4;i++) {
      const r=2.41+i*.24
      arc(p,0,4,.83,r,r*.79,.213,i%2?iron:slate,false,stone)
      arc(p,0,4,.84,r,r*.79,i%2 ? .032 : .055,i%2?silver:ivory)
    }
    for(let k=0;k<23;k++){
      const a=PI*k/22
      line(p,.857,.047,iron,[[0,4],[2.43*cos(a),4+1.91*sin(a)]],stone)
    }
    for(let i=0;i<24;i++){
      const a=PI*i/24,b=PI*(i+1)/24
      const q=(t,h,r=1)=>p(cos(t)*3.66*r,h,.85+sin(t)*1.64*r)
      stone.face(q(a,3.49),q(b,3.49),q(b,4.91),q(a,4.91),jet,ink)
      stone.face(q(a,4.91),q(b,4.91),q(b,4.91,.005),q(a,4.91,.005),iron)
      stone.face(q(a,3.49),q(b,3.49),q(b,3.49,.005),q(a,3.49,.005),slate)
      for(const y of [3.52,3.67,4.69,4.87]) {
        luminous.face(q(a,y,1.01),q(b,y,1.01),q(b,y+.043,1.01),q(a,y+.043,1.01),accent)
      }
      const c=q(a,3.24,.975)
      gem(frame(c.x,c.y,c.z),0,.12,0,.062,.073,lit(ivory))
    }
    for (const dir of [-1,1]) {
      for(let i=0;i<5;i++){
        const d=dir*(1.15+i*.44)
        const depth=.87+1.68*sqrt(1-(d/3.66)**2)
        line(p,depth+.2,.135,lit(accent),[[d,3.82],[d-dir*.25,4.18],[d,4.56]])
      }
    }
    const center=4.23
    box(p,0,3.32,2.56,1.29,1.83,.21,ink,jet)
    diamond(p,0,center,2.71,1.15,1.66,.25,jet)
    diamond(p,0,center,2.73,1.07,1.52,.083,lit(accent),luminous)
    diamond(p,0,center,2.74,.86,1.25,.034,white,luminous)
    star(p,0,center,2.76,.86,lit(white,2.75))
    glow(p(0,center,2.88),3.1,accent,.58)
  }

  function lobby(p,w,accent,mode) {
    const columns=mode===2?3:4
    for(let j=0;j<columns;j++){
      const x=(j-(columns-1)*.5)*w/columns,d=w/columns*.36
      box(p,x,.15,.11,d*2.32,3.91,.27,slate,jet)
      glass(p,x,.35,.27,d*2,2.29,lit(accent,.8),lit(accent,.38),j+12)
      panel(p,x,.35,.29,.078,2.29,jet)
      for(const s of [-1,1]) {
        box(p,x+s*.112,1.08,.354,.047,.55,.084,iron,gold)
        panel(p,x+s*(d-.028),.34,.3,.034,2.27,brass)
      }
      box(p,x,.16,.254,d*2.19,.18,.44,ink,iron)
      panel(p,x,.24,.484,d*1.94,.027,lit(accent,.78))
      panel(p,x,.181,.484,d*1.81,.015,silver)
      panel(p,x,2.06,.29,d*2,.087,ink)
      arc(p,x,2.65,.32,d+.06,1.15,.19,iron,false,stone)
      arc(p,x,2.65,.33,d,.99,.032,accent)
      for(let i=0;i<9;i++){
        const a=i/8*PI
        line(p,.31,.033,silver,[[x,2.65],[x+d*cos(a),2.65+sin(a)]],stone)
      }
      for(const side of [-1,1]) {
        box(p,x+side*(d+.099),.14,.28,.16,2.59,.4,iron,slate)
        box(p,x+side*(d+.099),2.57,.28,.27,.15,.44,brass,silver)
      }
    }
    for(let k=0;k<3;k++){
      const d=.27-k*.091
      box(p,0,.033*k,.67-d*.49,w-.14*k,.038,d+.36,slate,iron)
      panel(p,0,.033*k+.016,.855,w-.24*k,.011,lit(accent,.68))
    }
    box(p,0,3.91,.51,w,.26,1.04,ink,slate)
    panel(p,0,4.05,1.04,w,.048,accent)
    panel(p,0,3.977,1.04,w-.19,.021,silver)
    for(let j=0;j<25;j++) gem(p,w*(j/24-.5)*.996,3.886,.96,.027,.035,j%3?accent:white)
    box(p,0,4.16,.22,w,.81,.46,jet,iron)
    if(mode===2) sign(p,0,4.12,.82,.59,7,accent,true)
    else for(let j=-4;j<=4;j++) diamond(p,j*.85,4.57,.5,.36,.33,.041,accent,luminous)
  }

  function tower(p,width,height,accent,mode,landmark=false) {
    const w=width, h=height
    const base=mode===0 ? 7.22 : 5.1
    // Keep the walkable boundary flush with the shopfronts. The theatre
    // landing projects further into the street than the other entrances.
    for(let i=0;i<8;i++){
      const origin=p(w*((i+.5)/8-.5),0,mode===0 ? .47 : .04)
      colliders.push({x:origin.x,z:origin.z,r:.65,h})
    }
    if(mode===0) {
      for(const side of [-1,1]){
        const end=p(side*3.4,0,1.94)
        colliders.push({x:end.x,z:end.z,r:.64})
      }
    }
    box(p,0,-12,-4,w,h+12,8,jet,mode===0?0x3b4860:slate)
    for(const side of [-1,1]) {
      const wall=(x,y,z)=>p(side*(w*.5+z),y,-4+x)
      office(wall,7.56,h,5,0,accent,mode,false)
      for(let j=0;j<=4;j++) box(wall,1.92*j-3.84,0,.065,.16,h,.15,slate,iron)
    }
    office(p,w-.89,h,mode===0?6:5,base,accent,mode)
    for(const side of [-1,1]){
      const x=side*(w*.5-.34)
      box(p,x,-6,.17,.76,h+6.32,.42,jet,iron)
      box(p,x,-4,.4,.59,h+4.5,.25,iron,slate)
      panel(p,x,.44,.536,.42,h-.68,ink)
      for(const s of [-1,1]) {
        panel(p,x+s*.21,.65,.56,.035,h-.98,silver)
        if(mode===0) panel(p,x+s*.133,.73,.56,.044,h-1,lit(accent,.48))
      }
      for(let i=0;i<h-.72;i++) {
        const yy=i+.45
        if(mode===0 || i%3===0) gem(p,x,yy,.571,.043,.067,lit(i%4===0 ? white : accent,.85))
        if(i%5===0) {
          box(p,x,yy+.31,.31,.89,.16,.53,iron,silver)
          box(p,x,yy+.47,.31,.84,.061,.55,jet,slate)
        }
      }
      stack(p,x,.15,6,[
        [h,.52],[h+.35,.46,iron],[h+.53,.32,brass],
        [h+.69,.36,silver],[h+2.9,.05,jet,slate],[h+3.46,0,iron]
      ])
      gem(p,x,h+3.51,.15,.074,.18,white)
      glow(p(x,h+3.55,.18),.75,accent,.45)
    }
    box(p,0,h-.68,.08,w+.3,.31,.71,ink,iron)
    box(p,0,h-.38,.04,w+.52,.16,.92,iron,silver)
    panel(p,0,h-.21,.5,w+.44,.064,accent)
    box(p,0,h,-3.15,w*.78,1.85,5.5,iron,jet)
    box(p,0,h+1.79,-3.33,w*.52,1.15,4.76,slate,ink)
    stack(p,0,-3.3,8,[[h+2.9,1.48],[h+3.4,1.25,steelColor()],[h+6.41,.2,ink,iron],[h+9.34,0,silver]])
    gem(p,0,h+8.77,-3.3,.114,.23,scarlet)

    if(mode===0) theatre(p,accent)
    else lobby(p,w-.86,accent,mode)
    if(landmark) {
      // The cinema and the old station form an asymmetric pair.
      if(mode===0) {
        sign(p,w*.37,7.34,1.05,.92,6,lavender)
        for(const s of [-1,1]){
          const x=s*(w*.5-.96)
          box(p,x,6.91,.54,.42,10.2,.34,jet,slate)
          for(let k=-1;k<=1;k++) panel(p,x+.11*k,7.18,.72,.035,9.78,lit(accent,.64))
          for(let j=0;j<3;j++){
            const y=8.36+3.4*j
            diamond(p,x,y,.75,.32,.5,.064,accent,luminous)
          }
        }
        sign(p,-1.23,h-4,.88,1.09,4,cyan,true)
      } else {
        const x=-1.24
        box(p,x,5.04,.34,5.28,5.7,.64,jet,slate)
        panel(p,x,5.27,.68,4.87,5.21,0x10102d)
        clockwork(p,x,7.87,.71,2.13,lavender)
        for(const dir of [-1,1]){
          const u=x+dir*2.42
          box(p,u,5.08,.72,.21,5.36,.26,iron,slate)
          for(const k of [-1,1]) {
            panel(p,u+.068*k,5.32,.862,.027,4.84,0x696d9b)
            const a=x+dir*2.18,b=7.87+k*2.27
            line(p,.724,.045,0x7f91ae,[[a-dir*1.51,b],[a,b],[a,b-k*1.51]])
            diamond(p,a-dir*.29,b-.29*k,.737,.19,.19,.042,lavender,luminous)
          }
        }
        for(const y of [5.14,10.48]) {
          box(p,x,y,.7,5.46,.12,.35,jet,iron)
          panel(p,x,y+.05,.881,5.32,.034,0x817fad)
        }
        sign(p,2.44,5.3,.94,1.06,5,0xff649d)
        for(let k=0;k<4;k++){
          panel(p,x,10.82+.103*k,.57,6.1-.33*k,.046,k%2 ? 0x615e98 : lavender)
        }
      }
    } else {
      const dir=sample([-1,1])
      sign(p,dir*w*.305,rand(5.2,6.6),.61,rand(.71,1.12),sample([4,5,6]),accent)
      if(mode===1) sign(p,-dir*1.25,11.67,.67,.8,5,sample([cyan,lavender,ivory]),true)
      // Cantilevered illuminated blades read in profile down the street.
      const blade=(u,v,d)=>p(-dir*w*.43+d*dir,v,1.46+u)
      for (const y of [5.26,9.67]) rod(p(-dir*w*.43,y,.21),p(-dir*w*.43,y,2.16),.07,iron)
      sign(blade,0,5.38,.03,.87,4,sample([white,scarlet,cyan]))
    }
  }
  function steelColor(){ return rand()>.5 ? iron : slate }

  // Set-back towers provide parallax down the side streets. Their edges
  // are stepped so the eye has a clear line to the floating central citadel.
  function skyline(x,z,w,h,angle) {
    const p=frame(x,0,z,angle)
    box(p,0,-24,-w*.5,w,h+24,w,ink,jet)
    for(const side of [-1,0,1]) {
      const q=side===0?p:(u,y,d)=>p(side*(w*.5+d),y,u-w*.5)
      office(q,w*.92,h,Math.ceil(w/1.76),-6,sample([lavender,cyan,white]),Math.floor(rand(0,3)),false)
      for(const s of [-1,1]) box(q,s*w*.48,-6,.1,.18,h+6,.2,jet,iron)
    }
    for(let i=0;i<3;i++) {
      const width=w*(1-.27*i)
      box(p,0,h+2*i,-w*.5,width,2,width,jet,slate)
      if(rand()<.46) panel(p,0,h+.25+2*i,-w*.5+width*.5+.02,width,.094,lit(sample([lavender,scarlet,cyan]),.68))
    }
    stack(p,0,-w*.5,5,[[h+5.9,.69],[h+8.61,.14,iron],[h+rand(10.3,15.4),0,slate]])
    gem(p,0,h+8.58,-w*.5,.135,.35,scarlet)
  }

  for(const s of [-1,1]){
    tower(radial(s*.672,20.78),9.2,s>0?24.78:18.54,s>0?mint:lavender,s>0?0:2,true)
    tower(radial(s*1.103,20.72),8.65,s>0?29.1:35.76,s>0?0xff416b:cyan,1)
    tower(radial(s*1.947,20.73),8.5,s>0?18.4:26.3,s>0?cyan:lavender,2)
    tower(radial(s*2.365,20.64),8.45,s>0?33.2:18.8,s>0?lavender:scarlet,1)
    tower(radial(s*2.778,20.79),8.86,s>0?21.34:32.77,s>0?0x76bdff:cyan,s>0?2:0)
    // The flyovers at ±X have no obstructions between the stepping stones.
    for(const [x,z,w] of [[15.8,-28,7.8],[22,-33,8.5],[30,-28,10],[31,-16,8],[41,-9,10],[44,1,7],[37,12,10],[24.6,15,7],[21,29,12],[8,32,8.5]]) {
      skyline(s*x,z,w,rand(13,42),s*Math.atan2(x,-z))
    }
  }

  const steam=[]
  function promenade(side) {
    // Radial sidewalks follow the circular play space. Keep the centre
    // causeway and the two side entrances free of curbs.
    for (let i=0;i<66;i++){
      const a=i/66*PI,b=(i+1)/66*PI
      if(a<.29 || abs(a-PI/2)<.148) continue
      const q=(angle,y,r)=>V(side*sin(angle)*r,y,-cos(angle)*r)
      function slab(r0,r1,h,tint){
        stone.face(q(a,h,r0),q(b,h,r0),q(b,h,r1),q(a,h,r1),tint)
      }
      const r=18.39
      slab(r,r+.24,.143,iron)
      slab(r+.25,r+1.19,.137,steelColor())
      slab(r+1.2,20.98,.131,slate)
      stone.face(q(a,0,r),q(b,0,r),q(b,.143,r),q(a,.143,r),ink,iron)
      if (i%2===0) luminous.face(q(a,.07,r-.012),q(b,.07,r-.012),q(b,.09,r-.012),q(a,.09,r-.012),0x6ab4d6)
      const p=radial(side*(a+b)*.5,19.05)
      if(i%8===0) {
        box(p,0,.14,0,.74,.018,.59,ink)
        for(let j=-4;j<=4;j++) box(p,.078*j,.162,0,.026,.008,.56,iron)
        steam.push(p(0,.15,0))
      }
      if(i%6===1) {
        for(const k of [-1,1]) {
          const u=p(.09*k,0,.57)
          stack(frame(u.x,0,u.z),0,0,6,[[.146,.035],[.16,0,silver]])
        }
      }
    }
  }

  function lamp(x,z,height) {
    const p=frame(x,0,z,Math.atan2(x,-z),height/4.5)
    colliders.push({x,z,r:.36,h:height})
    shade(x,z,1.56,1.14,ink)
    stack(p,0,0,8,[
      [0,.38],[.09,.4,jet,iron],[.16,.33,iron],[.3,.28,slate,iron],[.39,.31,brass,silver],
      [.48,.26,jet],[1.01,.22,iron,slate],[1.14,.28,brass,iron],[1.25,.13,slate],
      [3.15,.095,iron,slate],[3.3,.21,slate,brass],[3.39,.34,iron,silver],
      [3.51,.31,slate,jet],[3.57,.28,brass]
    ])
    stack(p,0,0,8,[[3.56,.23],[4.29,.34,lit(ivory,1.27),lit(white,2.18)],[4.43,.27,lit(white)]],luminous)
    stack(p,0,0,8,[[4.41,.29],[4.49,.47,jet,brass],[4.55,.46,slate],[4.8,.14,slate,iron],[4.99,.09,silver],[5.3,0,iron]])
    stack(p,0,0,8,[[4.16,.339],[4.21,.342,brass,jet],[4.25,.354,iron]])
    stack(p,0,0,8,[[.54,.268],[.571,.269,silver],[.587,.27,brass]])
    for (let i=0;i<4;i++) {
      const a=(i+.5)*PI*.5
      const u=sin(a),v=cos(a)
      rod(p(u*.26,3.51,v*.26),p(u*.46,4.51,v*.46),.029,jet,.046)
      rod(p(u*.11,3.03,v*.11),p(u*.37,3.62,v*.37),.042,iron,.019)
      gem(p,u*.37,3.66,v*.37,.044,.126,brass,stone)
      rod(p(u*.25,.3,v*.25),p(u*.2,1.15,v*.2),.034,iron)
    }
    glow(p(0,4,.06),height*.37,0xffc595,.75)
    glow(p(0,4,.06),height*.18,ivory,.82)
  }
  function post(x,z) {
    const p=frame(x,0,z)
    colliders.push({x,z,r:.19})
    shade(x,z,.83,.62,ink)
    stack(p,0,0,8,[
      [0,.18],[.08,.22,slate,iron],[.13,.173,brass],[.18,.149,iron],[.69,.122,jet,slate],
      [.72,.162,iron],[.84,.137,jet],[.89,.145,brass],[.94,.168,silver],[1.02,0,slate]
    ])
    stack(p,0,0,8,[[.734,.157],[.809,.157,lit(cyan,.75)]],luminous)
    glow(p(0,.76,0),.48,cyan,.38)
  }
  for(const s of [-1,1]){
    promenade(s)
    for(const [x,z,h] of [[4.93,12.08,4.11],[12.88,5.4,4.15],[15.6,-7.98,3.95],[6.79,-16.93,4.44],[8.8,15.72,4.34]]) lamp(s*x,z,h)
    for(const [x,z] of [[4.18,13.63],[7.56,10.97],[10.45,8.34],[13.46,3.14],[13.66,-3.15],[12.25,-8.13],[10.5,-11.06],[5.24,-17.24]]) post(s*x,z)
  }

  function vent(x,z,rotation) {
    const p=frame(x,0,z,rotation)
    box(p,0,.001,0,1.35,.028,.75,slate,iron)
    box(p,0,.028,0,1.22,.01,.64,ink)
    for(let i=-8;i<=8;i++) box(p,.069*i,.038,0,.027,.014,.61,slate,iron)
    for(const dir of [-1,1]) {
      box(p,0,.049,dir*.14,1.24,.014,.027,iron)
      for(const s of [-1,1]) stack(p,.639*s,.326*dir,5,[[.029,.025],[.046,0,silver]])
    }
    steam.push(p(0,.15,0))
  }
  function streetBox(x,z,rotation,accent) {
    const p=frame(x,0,z,rotation)
    shade(x,z,1.5,1.3,ink)
    colliders.push({x,z,r:.55,h:1.55})
    box(p,0,0,0,1.16,.19,.88,ink,slate)
    box(p,0,.19,0,1,1.31,.73,slate,iron)
    box(p,0,1.5,0,1.12,.12,.87,iron,silver)
    panel(p,0,.29,.372,.84,1.13,jet)
    panel(p,0,1.29,.382,.76,.072,accent)
    for(let i=0;i<5;i++) box(p,0,.36+.062*i,.394,.69,.038,.038,iron,slate)
    diamond(p,0,.96,.383,.23,.24,.046,silver)
    star(p,0,.96,.409,.15,accent)
    for(const s of [-1,1]){
      box(p,s*.48,.18,.37,.075,1.32,.08,iron,slate)
      for(const y of [.27,1.44]) gem(p,s*.48,y,.413,.041,.045,silver,stone)
    }
  }
  for(const s of [-1,1]) {
    vent(8.76*s,10.05,s*2.35)
    vent(12.07*s,-9.54,s*.73)
    vent(5.26*s,-16.29,s*.32)
    streetBox(s*14.77,-5.7,s*1.17,s>0 ? scarlet : cyan)
    streetBox(s*13.8,9.82,s*2.09,ivory)
  }

  function fence(start,end,r) {
    const n=Math.ceil(abs(end-start)*r/2.63)
    let last
    for(let i=0;i<=n;i++) {
      const theta=start+(end-start)*i/n
      const p=radial(theta,r),origin=p(0,0,0)
      post(origin.x,origin.z)
      if(last) {
        for(const y of [.23,.83]) rod(last(0,y,0),p(0,y,0),.038,iron,.038,5)
        rod(last(0,.75,0),p(0,.75,0),.013,cyan,.013,4,luminous)
        for(let k=0;k<5;k++) {
          const u=k/5+.1
          const a=last(0,.23,0).lerp(p(0,.23,0),u)
          const b=last(0,.83,0).lerp(p(0,.83,0),u)
          rod(a,b,.021,slate,.021,4)
        }
      }
      last=p
    }
  }
  for(const s of [-1,1]) {
    fence(.144*s,.477*s,20.34)
    fence(1.272*s,1.424*s,20.43)
    fence(1.718*s,1.89*s,20.43)
  }
  fence(2.94,TAU-2.94,20.52)

  // Cut away walls when the orbit camera passes behind a facade. The
  // reflection camera still sees the entire street below the pavement.
  function cityMaterial(kind,opts={}) {
    const Constructor=kind==='stone'?THREE.MeshLambertMaterial:THREE.MeshBasicMaterial
    const mat=new Constructor({vertexColors:true,side:THREE.DoubleSide,...opts})
    mat.customProgramCacheKey=()=> 'city-'+kind
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vStreet; varying float vHeight;\n'+shader.vertexShader
      shader.uniforms.uCityDissolve=dissolve
      shader.fragmentShader='uniform float uCityDissolve; varying vec3 vStreet; varying float vHeight;\n'+shader.fragmentShader
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        ${kind==='glow' ? 'mvPosition.xy+=uv; mvPosition.z+=.24; vMapUv=sign(uv)*.5+.5; gl_Position=projectionMatrix*mvPosition;' : ''}
        vStreet=mvPosition.xyz;
        vHeight=position.y;
      `)
      shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        if (uCityDissolve>0.) {
          float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(threshold < uCityDissolve) discard;
        }
        if (vStreet.z > -6.75 && cameraPosition.y > 0.) {
          float depth=smoothstep(5.42,6.75,-vStreet.z);
          float angle=length(vStreet.xy)/max(-vStreet.z,.1);
          float side=smoothstep(.22,.53,angle)*smoothstep(.85,2.4,-vStreet.z);
          float cover=max(depth,side*(1.-smoothstep(4.84,6.12,vHeight)));
          float noise=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if (cover <= noise) discard;
        }
      `)
    }
    return mat
  }
  const halo=haloMap()
  stone.build(scene,'City • architecture',cityMaterial('stone'))
  const glassMap=windowAtlas()
  glassMap.anisotropy=4
  panes.build(scene,'City • glass',cityMaterial('glass',{map:glassMap}))
  luminous.build(scene,'City • stained glass and neon',cityMaterial('neon'))
  const shadows=stain.build(scene,'City • contact shadows',new THREE.MeshBasicMaterial({
    map:halo,vertexColors:true,transparent:true,opacity:.9,depthWrite:false,side:THREE.FrontSide
  }))
  shadows.renderOrder=-2
  const glows=lights.build(scene,'City • arc light',cityMaterial('glow',{
    map:halo,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.FrontSide,fog:false
  }))
  glows.renderOrder=2

  // Soft curling steam trails rising from grates along the curbs.
  const mist=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({
    map:halo,color:0x9ca9cc,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.125
  }),steam.length*9)
  mist.name='City • steam'
  mist.frustumCulled=false
  for(let i=0;i<mist.count;i++){
    const vent=steam[Math.floor(i/9)]
    mist.setMatrixAt(i,new THREE.Matrix4().makeTranslation(vent.x+rand(-.16,.16),i%9/9,vent.z+rand(-.11,.11)))
  }
  mist.material.onBeforeCompile=shader=>{
    shader.uniforms.uCityTime=clock
    shader.vertexShader='uniform float uCityTime; varying float vAge;\n'+shader.vertexShader
    shader.fragmentShader='varying float vAge;\n'+shader.fragmentShader
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      vec3 vent=instanceMatrix[3].xyz;
      vAge=fract(uCityTime*.31+vent.y);
      vent.y=.26+vAge*1.96;
      vent.x+=vAge*(.57+.32*sin(uCityTime*2.+vent.z+vAge*6.));
      vec4 mvPosition=modelViewMatrix*vec4(vent,1.);
      mvPosition.xy+=position.xy*vec2(1.,1.4)*(.76+vAge*2.7);
      gl_Position=projectionMatrix*mvPosition;
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      diffuseColor.a*=smoothstep(0.,.09,vAge)*(1.-vAge);
    `)
  }
  scene.add(mist)
  return {
    colliders,
    update(dt,time,camera,amount=0) {
      clock.value=time ?? clock.value+dt
      dissolve.value=amount
      shadows.material.opacity=.9*(1-amount)
      mist.material.opacity=.125*(1-amount)
    }
  }
}
