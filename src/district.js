// North is -Z. The same footprints drive the architecture, movement and sight lines.
export const blocks = []
function block(kind, left, right, north, south, h) {
  blocks.push({kind,x:(left+right)/2,z:(north+south)/2,w:right-left,d:south-north,h})
}
for(const side of [-1,1]){
  const sideBlock=(type,a,b,z0,z1,h)=>block(type,side<0?-b:a,side<0?-a:b,z0,z1,h)
  for(const [z,h] of [[30,24],[46,36],[62,21],[78,32],[94,25]])
    sideBlock('wall',18,26,z,z+16,h+(side===1?4:0))
  sideBlock('wall',3.1,18,24,30,18)
  sideBlock('tower',13.6,17.9,95,113,side===1?21:28)
}
block('wall',-18,18,113,121,29)
// West roof run. The lowest canopy takes one jump, the next gaps a running leap.
block('step',-10,-3.6,91,94,1.45)
block('roof',-13,-5,83,91,3.05)
block('roof',-12,-3,70,78,4.55)
block('roof',-13,-5,56,65,6.1)
block('roof',-12,-4,42,51,7.65)
block('roof',-13,-5,31,37,5.25)
block('step',-14.8,-11.9,71,77,2.1)
block('step',-9,-4.5,37,40,2.5)
// Lantern alley runs behind the taller east shops.
block('tower',5,13,81,91,16)
block('tower',6,13,69,76,23)
block('step',4,10,63,66,1.5)
block('roof',3,12.5,55,63,3.15)
block('roof',5.5,13,42,50,4.75)
block('step',4,9,39,42,2.25)
block('tower',4.5,13,31,36,23)
export const entrance={x:0,z:103,y:0}
export const cache={x:-8,z:46,y:7.65}

// Navigation and encounter markers are in world coordinates, including elevation.
export const patrols = [
  {name:'Arcade', x:0,z:88, members:[['imp',-1.6,88],['imp',1.8,86]]},
  {name:'Lantern Row', x:0,z:65, members:[['imp',-1.4,64],['imp',2,66],['wisp',0,60]]},
  {name:'North Gate', x:0,z:40, members:[['wisp',-1,36],['imp',-2,41],['imp',2,39]]},
]
// The guardians float over the treasure roof and disperse if you drop to the street.
export const watch={name:'Crown Heights',...cache,members:[['wisp',-10.5,43.6],['wisp',-5.5,43.6]]}
export const districtShards=[[-8,87],[-7,74],[-9,60],[15.3,85],[8,46],[-15.5,50]]
export function inDistrict(x,z){
  return z>=30 && z<=113 && Math.abs(x)<=18 ||
    z>=18 && z<=30 && Math.abs(x)<=3.1
}
export function streetFloor(x,z){
  if(!inDistrict(x,z))return -30
  for(const b of blocks){
    if(Math.abs(x-b.x)<=b.w/2 && Math.abs(z-b.z)<=b.d/2)return b.h
  }
  return 0
}
// Resolve the nearest face, leaving a little forgiveness at the lip of a jump.
export function streetWalls(o,y,r){
  if(o.z<18)return
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
  if(o.z<30 && o.z>=19.8) o.x=clamp(o.x,-3.1+r,3.1-r)
  o.x=clamp(o.x,-18+r,18-r)
  o.z=Math.min(o.z,113-r)
  for(const b of blocks){
    if(y>=b.h-.14)continue
    const dx=o.x-b.x,dz=o.z-b.z
    const px=b.w/2+r-Math.abs(dx),pz=b.d/2+r-Math.abs(dz)
    if(px<=0 || pz<=0)continue
    if(px<pz)o.x+=Math.sign(dx||1)*px
    else o.z+=Math.sign(dz||1)*pz
  }
}
// A segment/slab test shared by the chase camera, magic, lock-on and enemy AI.
export function obstruction(a,b,pad=0){
  if(a.z<18 && b.z<18)return 1
  let nearest=1
  const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y
  for(const box of blocks){
    const w=box.w/2+pad,d=box.d/2+pad
    const x0=box.x-w-a.x,x1=x0+w*2,z0=box.z-d-a.z,z1=z0+d*2
    if(dx===0&&(x0>0||x1<0)||dz===0&&(z0>0||z1<0))continue
    const near=Math.max(0,dx?(dx>0?x0:x1)/dx:0,dz?(dz>0?z0:z1)/dz:0)
    const far=Math.min(1,dx?(dx>0?x1:x0)/dx:1,dz?(dz>0?z1:z0)/dz:1)
    if(near>=far||near>=nearest)continue
    const top=box.h+pad
    if(a.y+near*dy<top)nearest=near
    else if(dy<0&&a.y+far*dy<top)nearest=Math.min(nearest,(top-a.y)/dy)
  }
  return nearest
}
