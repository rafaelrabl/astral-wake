import {shortcut} from './skyrail.js'
// North is negative Z. Every edge is a physical walkable span, including the
// return routes. The same geometry drives the map, navigation and collision.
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
  // Courts 1–5 can be reached in either direction. 6 is the chapter terminus.
  coords:[[0,0],[0,1],[-1,1],[-1,2],[1,1],[1,2],[0,3],[0,2]],
  links:['01','12','23','37','14','45','57','76','17'],secret:[2,-1,0],springs:[[3,0,1],[4,1,0]],
  hint:'The Ferryman lunges in a straight line. Dodge sideways.'
},{
  name:'Orchard of Glass',boss:'Briar, Choir of One',tint:0xff86d3,voice:'Lyra',
  line:'Each tree grew from a name scratched off the timetable. Put your ear to the glass. They’re still singing.',
  clue:'Climb past the eastern nursery. The last fruit has a name inside.',
  memory:'A name on a seed packet. Lyra, age nine. I planted this tree myself. How did I forget my own funeral?',
  end:'Briar falls quiet. For the first time, Lyra hears the missing part of the song. It’s a train whistle, five notes short.',
  places:['Seed Vault','Rose Steps','North Nursery','Wind Chimes','Glasshouse','Root Choir','The First Tree'],
  coords:[[0,0],[0,1],[1,2],[1,3],[-1,2],[-1,3],[0,4],[0,2],[0,3]],
  links:['01','17','72','23','38','74','45','58','86','78'],secret:[2,1,0],springs:[[1,-1,0],[5,-1,0]],
  hint:'Briar fires in chords. Move across the spread between shots.'
},{
  name:'The Brass Meridian',boss:'Meridian, the Timekeeper',tint:0xffbd54,voice:'Nell · Radio',
  line:'Orrin, if you can hear me, stop winding the clocks. Every minute you buy us costs the city another morning.',
  clue:'At the far end of the western arm, walk against the hands.',
  memory:'A ticket stamped 00:01. Orrin’s log says the city survived the flood. Only the passengers stayed behind.',
  end:'Orrin hands me his watch. It ticks once. “Eleven years I’ve kept that minute alive. I thought I could change who got on.”',
  places:['Dial Zero','South Spindle','The Long Hand','Escapement','Sun Court','Zenith','Midnight'],
  coords:[[0,0],[0,1],[-2,1],[-2,2],[0,2],[1,2],[1,3],[-1,1],[-1,2],[1,1]],
  links:['01','17','72','23','38','84','45','56','78','14','19','95'],secret:[2,-1,0],springs:[[3,0,1],[5,1,0]],
  hint:'Jump the rings. Wait for the second hand before moving in.'
},{
  name:'Archive of Snow',boss:'The Pale Archivist',tint:0xb5cfff,voice:'Orrin',
  line:'A ticket is a promise of a destination. We filed theirs away so the train could never arrive.',
  clue:'Look north from the western stacks, past the torn pages.',
  memory:'Five empty envelopes. Each is addressed to someone who survived. Mine still smells of my sister’s coat.',
  end:'The final ledger opens. Under “Passengers” are five names. Under “Driver” is mine. Nell had taken my shift.',
  places:['Return Desk','Index Hall','West Stacks','Snow Garden','East Stacks','Reading Room','Sealed Ledger'],
  coords:[[0,0],[0,1],[-1,2],[-1,1],[1,2],[1,3],[0,4],[0,2],[0,3]],
  links:['01','13','32','27','17','74','45','58','86','78'],secret:[2,0,1],springs:[[3,-1,0],[5,1,0]],
  hint:'The Archivist steps behind you. Lock on and watch the floor.'
},{
  name:'The Hollow Sun',boss:'Vesper, the Last Light',tint:0xff694c,voice:'Nell · Radio',
  line:'Vesper is the promise I made at the wheel. No one leaves this train until everyone gets home. Help me break it.',
  clue:'The last ticket hangs east of the burning chapel.',
  memory:'A transfer slip for the driver. Destination left blank. I write “Home” on the line and fold it into my palm.',
  end:'The sun rises. The passengers step onto the platform one by one. The cab rolls past, empty. In the window I see my own reflection wave.',
  places:['Ash Terminal','Broken Crown','Ember Chapel','Red Choir','West Bastion','Last Signal','The Driver’s Seat'],
  coords:[[0,0],[0,1],[1,1],[1,3],[-1,2],[-1,4],[0,5],[1,2],[0,2],[0,4]],
  links:['01','12','27','73','78','18','84','45','59','96','89'],secret:[2,1,0],springs:[[1,-1,0],[5,-1,0]],
  hint:'Vesper remembers every guardian. Save your burst for the eclipse.'
}]
export const homecoming='The doors open. I offer Nell the last ticket. “Where to?” she asks. “You’re off duty,” I tell her. For once she lets me drive.'
export const roman=['','I','II','III','IV','V']
export function ending(tickets){
  return [1,2,3,4,5].every(n=>tickets.includes(n))?homecoming:chapters[5].end
}
function layout(id){
  const story=chapters[id],tiles=[],roads=[],items=[]
  const span=106+id*4
  function tile(x,z,w,d,kind,y=0){
    const t={x,z,w,d,kind,y}
    tiles.push(t)
    return t
  }
  const courts=story.coords.map(([x,z],i)=>{
    const size=!i?30:i<=6?42:19
    return Object.assign(tile(x*span,-z*span,size,size,i<=6?'court':'isle'),{index:i,name:story.places[i]||'Junction',edges:[]})
  })
  function bridge(a,b,width){
    const alongX=a.x!==b.x,half=alongX?'w':'d'
    const dir=alongX?Math.sign(b.x-a.x):Math.sign(b.z-a.z)
    const gap=Math.abs(alongX?b.x-a.x:b.z-a.z)-(a[half]+b[half])/2
    const off=(a[half]-b[half])*dir/4
    const road=tile((a.x+b.x)/2+(alongX?off:0),(a.z+b.z)/2+(alongX?0:off),alongX?gap:width,alongX?width:gap,'bridge')
    road.from=a;road.to=b
    roads.push(road)
  }
  for(const [i,j] of story.links){
    const a=courts[i],b=courts[j]
    a.edges.push(b.index);b.edges.push(a.index)
    bridge(a,b,i==='0'||j==='6'?12:8.5)
  }
  for(const [i,dx,dn] of story.springs){
    const a=courts[i]
    const b=tile(a.x+dx*62,a.z-dn*62,16,16,'isle')
    bridge(a,b,5.5)
    items.push({x:b.x,z:b.z,y:0,kind:'spring'})
  }
  // Three bells on the branch lines. A dash on the low notes and a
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
  // Keep the old branch note indices intact for returning players.
  const entry=roads[0]
  for(let k=0;k<3;k++){
    const side=[0,1,-1,1,-1,1][id]
    bells.push({x:[0,2.4*side,-1.8*side][k],z:entry.z+(1-k)*entry.d*.28,
      y:k===2?3.5:1.28,lateral:false,interval:[0,7,12][k]})
  }
  const [i,dx,dn]=story.secret,a=courts[i]
  for(let n=0;n<6;n++){
    const d=26.5+n*8.6
    const size=n===5?9:5.8
    const turn=[0,0,1.8,-1.7,1.6,-1][id]*Math.sin(n*1.35)
    const t=tile(a.x+dx*d+dn*turn,a.z-dn*d+dx*turn,size,size,'step',1.32*(n+1))
    if(n===5)items.push({x:t.x,z:t.z,y:t.y,kind:'ticket'})
  }
  return {...story,id,courts,tiles,roads,items,bells,rail:shortcut(id,courts)}
}
export const maps=chapters.map((c,id)=>id?layout(id):null)
export function tileAt(map,x,z){
  return map.tiles.find(t=>Math.abs(x-t.x)<=t.w/2+.035&&Math.abs(z-t.z)<=t.d/2+.035)
}
// Find the shortest route from the nearest section of track. Never point
// players diagonally into the void or through a closed boss gate.
export function route(map,p,cleared){
  const here=tileAt(map,p.x,p.z)
  const dist=t=>Math.hypot(p.x-t.x,p.z-t.z)
  const near=map.courts.reduce((a,b)=>dist(a)<dist(b)?a:b)
  const start=here?.from?[here.from,here.to].filter(t=>t.index!=null):[near]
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
        if(across<3.6&&here?.kind!=='step')via.shift()
      }
      return {point:via[0],goal:t}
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
