import {blocks, inDistrict, obstruction, streetWalls} from './district.js'

const radius=.58
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const onGround=({x,z})=>({x,z,y:0})
const routes=new WeakMap()
let graph

// A small network of turning points just outside the same expanded rectangles
// used by streetWalls. The extra clearance lets a moving enemy round the corner
// without having to snap to an exact point or graze the face of the next shop.
function buildGraph(){
  const nodes=[]
  for(const block of blocks){
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const x=block.x+sx*(block.w/2+radius+.14)
      const z=block.z+sz*(block.d/2+radius+.14)
      if(!inDistrict(x,z))continue
      const node={x,z,y:0}
      streetWalls(node,0,radius)
      if(node.x===x&&node.z===z)nodes.push(node)
    }
  }
  // Precompute shortest distances between all fixed corners once. A change
  // in the player's position only changes the final leg of each route.
  const costs=nodes.map(a=>Float64Array.from(nodes,b=>
    obstruction(a,b,radius)===1?distance(a,b):Infinity))
  const count=nodes.length
  for(let k=0;k<count;k++)for(let i=0;i<count;i++){
    const through=costs[i][k]
    if(!Number.isFinite(through))continue
    for(let j=0;j<count;j++)costs[i][j]=Math.min(costs[i][j],through+costs[k][j])
  }
  return {nodes,costs}
}

function costsToPlayer(player,goal){
  const route=routes.get(player)
  if(route&&distance(goal,route.goal)<.25)return route.steps
  const {nodes,costs}=graph
  const steps=route?.steps??new Float64Array(nodes.length)
  steps.fill(Infinity)
  for(let i=0;i<nodes.length;i++){
    if(obstruction(nodes[i],goal,radius)===1){
      const leg=distance(nodes[i],goal)
      for(let j=0;j<nodes.length;j++)steps[j]=Math.min(steps[j],costs[i][j]+leg)
    }
  }
  routes.set(player,{goal,steps})
  return steps
}

// In the narrow passages behind the gate the hero fits, but a full-sized
// patrol does not. Approach the visible mouth of the passage and wait there.
function approachPoint(player){
  const goal=onGround(player)
  streetWalls(goal,0,radius+.01)
  if(obstruction(goal,goal,radius)===1)return goal
  const p=onGround(player)
  let best=Infinity, target=goal
  for(const node of graph.nodes){
    const d=distance(node,p)
    if(d>=best||obstruction(node,p)<1)continue
    best=d
    target=node
  }
  return target
}

export function chaseTarget(enemy,player){
  const start=onGround(enemy)
  // Shrink only by the contact tolerance, so a foe standing flush against a
  // shop can slide along it and a smaller imp can leave a tighter corner.
  const clearance=(enemy.r??radius)-.0001
  if(obstruction(start,onGround(player),clearance)===1)return player
  graph??=buildGraph()
  // The hero fits closer to a wall than the patrol, and may be on a roof.
  // Aim for the nearest walkable face without moving the actual player.
  const goal=approachPoint(player)
  if(obstruction(start,goal,clearance)===1)return {x:goal.x,z:goal.z}
  const costs=costsToPlayer(player,goal)
  let best=Infinity, target=null
  for(let i=0;i<graph.nodes.length;i++){
    const node=graph.nodes[i]
    const leg=distance(start,node)
    const total=leg+costs[i]
    if(leg<.05||total>=best||obstruction(start,node,clearance)!==1)continue
    best=total
    target=node
  }
  return target?{x:target.x,z:target.z}:{x:start.x,z:start.z}
}
