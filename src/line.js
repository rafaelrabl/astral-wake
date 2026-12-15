import {shortcut} from './skyrail.js'
// North is negative Z. The same geometry drives the map, navigation and collision.
export const cast=[
  {id:'riven',name:'Riven',unlock:0,title:'Courier',color:'#82eaff',power:'Starbreak',trait:'Fast charge. Detonate a wide circle of stars.'},
  {id:'lyra',name:'Lyra',unlock:1,title:'Bell keeper',color:'#ffb4db',power:'Refrain',trait:'Stronger spells. Heal and call down a shower of light.'},
  {id:'orrin',name:'Orrin',unlock:3,title:'Astronomer',color:'#ffdb86',power:'Zenith',trait:'Take 20% less damage. Shatter armor at close range.'}
]
export const chapters=[null,{
  name:'The Drowned Line',boss:'The Ferryman',tint:0x50ebeb,voice:'Riven',
  line:'My sister used to drive this train. Tonight I heard her call my stop. She died eleven years ago.',
  clue:'Beyond the western platform, a staircase rises out of the tide.',
  memory:'Two child fares, one punch. On the back, in Nell’s hand — “If the water rises, put my brother on first.”',
  end:'Lyra pulls the station bell out of the water. “That wasn’t a distress call, Riven. Listen to the pauses. She’s counting us.”',
  places:['Low Water','Signal House','West Platform','Fish Market','Breakwater','Old Ferry','Tide Gate'],
  // The viaduct descends into the fish market, then climbs above the flood.
  coords:[[0,0,0],[0,95,8],[-122,95,26],[-122,184,13],[10,184,30],[10,278,44],[10,387,55]],
  widths:[12,8,7,15,8,12],secret:[2,-1,0],springs:[[3,0,1],[4,1,0]],
  hint:'The Ferryman lunges in a straight line. Dodge sideways.'
},{
  name:'Orchard of Glass',boss:'Briar, Choir of One',tint:0xff86d3,voice:'Lyra',
  line:'Each tree grew from a name scratched off the timetable. Put your ear to the glass. They’re still singing.',
  clue:'Climb past the eastern nursery. The last fruit has a name inside.',
  memory:'A name on a seed packet. Lyra, age nine. I planted this tree myself. How did I forget my own funeral?',
  end:'Briar falls quiet. For the first time, Lyra hears the missing part of the song. It’s a train whistle, five notes short.',
  places:['Seed Vault','Rose Steps','North Nursery','Wind Chimes','Glasshouse','Root Choir','The First Tree'],
  // Spiral around the crown of the orchard, with a plunge into the roots.
  coords:[[0,0,0],[0,102,12],[113,102,27],[113,196,42],[0,196,19],[-96,196,33],[-96,308,56]],
  widths:[13,7,10,8,6,14],secret:[2,1,0],springs:[[1,-1,0],[5,-1,0]],
  hint:'Briar fires in chords. Move across the spread between shots.'
},{
  name:'The Brass Meridian',boss:'Meridian, the Timekeeper',tint:0xffbd54,voice:'Nell · Radio',
  line:'Orrin, if you can hear me, stop winding the clocks. Every minute you buy us costs the city another morning.',
  clue:'At the far end of the western arm, walk against the hands.',
  memory:'A ticket stamped 00:01. Orrin’s log says the city survived the flood. Only the passengers stayed behind.',
  end:'Orrin hands me his watch. It ticks once. “Eleven years I’ve kept that minute alive. I thought I could change who got on.”',
  places:['Dial Zero','South Spindle','The Long Hand','Escapement','Sun Court','Zenith','Midnight'],
  // A square clock hand traced from the lower spindle to the high meridian.
  coords:[[0,0,0],[0,111,5],[-118,111,32],[-118,225,47],[0,225,23],[91,225,8],[91,362,41]],
  widths:[12,11,7,13,9,10],secret:[2,-1,0],springs:[[3,0,1],[5,1,0]],
  hint:'Jump the rings. Wait for the second hand before moving in.'
},{
  name:'Archive of Snow',boss:'The Pale Archivist',tint:0xb5cfff,voice:'Orrin',
  line:'A ticket is a promise of a destination. We filed theirs away so the train could never arrive.',
  clue:'Look north from the western stacks, past the torn pages.',
  memory:'Five empty envelopes. Each is addressed to someone who survived. Mine still smells of my sister’s coat.',
  end:'The final ledger opens. Under “Passengers” are five names. Under “Driver” is mine. Nell had taken my shift.',
  places:['Return Desk','Index Hall','West Stacks','Snow Garden','East Stacks','Reading Room','Sealed Ledger'],
  // The high gallery leads over the low reading room, out to the spire.
  coords:[[0,0,0],[0,92,16],[-100,92,28],[-189,92,44],[-189,213,19],[-66,213,7],[-66,332,36]],
  widths:[10,8,14,8,11,7],secret:[2,0,1],springs:[[3,-1,0],[5,1,0]],
  hint:'The Archivist steps behind you. Lock on and watch the floor.'
},{
  name:'The Hollow Sun',boss:'Vesper, the Last Light',tint:0xff694c,voice:'Nell · Radio',
  line:'Vesper is the promise I made at the wheel. No one leaves this train until everyone gets home. Help me break it.',
  clue:'The last ticket hangs east of the burning chapel.',
  memory:'A transfer slip for the driver. Destination left blank. I write “Home” on the line and fold it into my palm.',
  end:'The sun rises. The passengers step onto the platform one by one. The cab rolls past, empty. In the window I see my own reflection wave.',
  places:['Ash Terminal','Broken Crown','Ember Chapel','Red Choir','West Bastion','Last Signal','The Driver’s Seat'],
  // One last fall from the broken crown before the long climb into sunlight.
  coords:[[0,0,0],[0,130,24],[136,130,3],[136,255,28],[6,255,52],[6,352,39],[6,492,75]],
  widths:[13,8,11,6,9,16],secret:[2,1,0],springs:[[3,1,0],[4,-1,0]],
  hint:'Vesper remembers every guardian. Save your burst for the eclipse.'
}]
export const homecoming='The doors open. I offer Nell the last ticket. “Where to?” she asks. “You’re off duty,” I tell her. For once she lets me drive.'
export const roman=['','I','II','III','IV','V']
export function ending(tickets){
  return [1,2,3,4,5].every(n=>tickets.includes(n))?homecoming:chapters[5].end
}
export function railingBays(span){return Math.ceil(span/6.19)}
function lookout(tile,crossing,id){
  // A double jump off the side of the third crossing. Centre the takeoff
  // in one railing bay, with a large, flat landing across a short gap.
  const side=[0,-1,1,-1,1,1][id]
  const acrossX=crossing.axis==='x',span=Math.max(crossing.w,crossing.d)
  const bays=railingBays(span)
  const fraction=[0,.34,.67,.26,.61,.41][id]
  const along=(Math.floor(fraction*bays)+.5)/bays-.5
  const dx=acrossX?0:side,dz=acrossX?side:0
  const edge=Math.min(crossing.w,crossing.d)/2
  const x=crossing.x+(acrossX?along*span:0),z=crossing.z+(acrossX?0:along*span)
  const y=heightAt(crossing,x,z)
  const perch=tile(x+dx*(edge+6.6),z+dz*(edge+6.6),7,7,'perch',y+2.35)
  perch.bridge=crossing
  perch.approach={x:x+dx*(edge-1.35),y,z:z+dz*(edge-1.35)}
  perch.yaw=Math.atan2(-dx,-dz)
  return perch
}
function layout(id){
  const story=chapters[id],tiles=[],roads=[],items=[]
  function tile(x,z,w,d,kind,y=0){
    const t={x,z,w,d,kind,y}
    tiles.push(t)
    return t
  }
  // Authored in metres east, north, up. Each station is a flat combat
  // floor. Only the space between platform edges contributes to the grade.
  const courts=story.coords.map(([x,north,y],i)=>{
    const size=i?42:30
    return Object.assign(tile(x,-north,size,size,'court',y),{index:i,name:story.places[i],edges:[]})
  })
  function bridge(a,b,width){
    const alongX=a.x!==b.x,half=alongX?'w':'d'
    const dir=alongX?Math.sign(b.x-a.x):Math.sign(b.z-a.z)
    const gap=Math.abs(alongX?b.x-a.x:b.z-a.z)-(a[half]+b[half])/2
    const off=(a[half]-b[half])*dir/4
    const road=tile((a.x+b.x)/2+(alongX?off:0),(a.z+b.z)/2+(alongX?0:off),alongX?gap:width,alongX?width:gap,'bridge')
    road.from=a;road.to=b
    road.y=(a.y+b.y)*.5
    road.axis=alongX?'x':'z'
    road.grade=(b.y-a.y)*dir/gap
    roads.push(road)
  }
  for(let i=0;i<6;i++){
    const a=courts[i],b=courts[i+1]
    a.edges.push(b.index);b.edges.push(a.index)
    bridge(a,b,story.widths[i])
  }
  const perch=lookout(tile,roads[3],id)
  for(const [i,dx,dn] of story.springs){
    const a=courts[i]
    const rise=items.length?7:Math.max(-8,-a.y)
    const b=tile(a.x+dx*54,a.z-dn*54,16,16,'isle',a.y+rise)
    b.anchor=a
    bridge(a,b,5.5)
    items.push({x:b.x,z:b.z,y:b.y,kind:'spring'})
  }
  // Three bells between stations. A dash on the low notes and a
  // well-timed double jump on the high one refill the burst between fights.
  const bells=[]
  for(const [j,t] of roads.entries()){
    if(!j||!t.to.index||t.to.index===6)continue
    for(let k=0;k<3;k++){
      const high=k===(j+id)%3
      const f=(k-1)*.31,side=((k+j)%2?1:-1)*1.75
      const along=t.w>t.d
      bells.push({x:t.x+(along?t.w*f:side),z:t.z+(along?side:t.d*f),
        y:high?3.9:1.28,lateral:along})
    }
  }
  // The entry melody follows the three chimes on the first incline.
  const entry=roads[0]
  for(let k=0;k<3;k++){
    const side=[0,1,-1,1,-1,1][id]
    bells.push({x:[0,2.4*side,-1.8*side][k],z:entry.z+(1-k)*entry.d*.28,
      y:k===2?3.5:1.28,lateral:false,interval:[0,7,12][k]})
  }
  for(const b of bells)b.y+=heightAt(tileAt({tiles},b.x,b.z),b.x,b.z)
  const [i,dx,dn]=story.secret,a=courts[i]
  for(let n=0;n<6;n++){
    const d=26.5+n*8.6
    const size=n===5?9:5.8
    const turn=[0,0,1.8,-1.7,1.6,-1][id]*Math.sin(n*1.35)
    const t=tile(a.x+dx*d+dn*turn,a.z-dn*d+dx*turn,size,size,'step',a.y+1.32*(n+1))
    t.anchor=a
    if(n===5)items.push({x:t.x,z:t.z,y:t.y,kind:'ticket'})
  }
  return {...story,id,courts,tiles,roads,items,bells,perch,rail:shortcut(id,courts)}
}
export const maps=chapters.map((c,id)=>id?layout(id):null)
export function tileAt(map,x,z){
  return map.tiles.find(t=>Math.abs(x-t.x)<=t.w/2+.035&&Math.abs(z-t.z)<=t.d/2+.035)
}
// The exact plane is shared by the rendered stone, its railings, chimes,
// collision and shadows. Flat tiles deliberately have no grade.
export function heightAt(t,x,z){
  if(!t)return -30
  if(!t.grade)return t.y
  return t.y+t.grade*(t.axis==='x'?x-t.x:z-t.z)
}
// Find the shortest route from the nearest section of track. Never point
// players diagonally into the void or through a closed boss gate.
export function route(map,p,cleared){
  const here=tileAt(map,p.x,p.z)
  const dist=t=>Math.hypot(p.x-t.x,p.z-t.z)
  const near=map.courts.reduce((a,b)=>dist(a)<dist(b)?a:b)
  const span=here?.bridge||here
  const start=span?.from?[span.from,span.to].filter(t=>t.index!=null):[here?.anchor||near]
  const queue=start.map(t=>({t,d:dist(t),via:[t]})),seen=new Set()
  while(queue.length){
    queue.sort((a,b)=>a.d-b.d)
    const {t,d,via}=queue.shift()
    if(seen.has(t.index))continue
    seen.add(t.index)
    if(t.index>0&&t.index<=6&&!cleared.has(t.index)&&(t.index!==6||cleared.size>=5)){
      if(via.length>1){
        const [from,next]=via
        const across=from.x===next.x?Math.abs(p.x-next.x):Math.abs(p.z-next.z)
        const clearance=map.widths[Math.min(from.index,next.index)]*.5-.55
        if(across<Math.min(3.6,clearance)&&!here?.anchor&&!here?.to?.anchor)via.shift()
      }
      return {point:here?.approach||via[0],goal:t}
    }
    for(const i of t.edges)if(!seen.has(i))queue.push({t:map.courts[i],d:d+Math.hypot(map.courts[i].x-t.x,map.courts[i].z-t.z),via:[...via,map.courts[i]]})
  }
  return {point:near,goal:near}
}

// Short radio calls during travel leave the controls and view unobstructed.
export const radio=[null,
  ['Mind the bell notes on the tracks. They’ll give you strength.', 'I can hear a second whistle west of the platform.'],
  ['The flowers bloom when I sing. I don’t remember teaching them the tune.', 'The glass is warm. Someone passed through here just before us.'],
  ['That clock is running backwards. Its second hand is pointing at us.', 'I kept a light burning for her in the tower. She never looked up.'],
  ['The snow is paper. Look closely. Every flake has a name.', 'They kept a whole shelf for the people who never got off.'],
  ['Leave the lights on when you go. I want to see the city.', 'One more station. Then come find me in the cab.']
]
