import {inventory} from './relics.js'
import {validSave} from './campaign.js'
import {cast,maps} from './line.js'

export const slot='aw-last-train-1'
// The previous layout had a different number of chimes per world.
// Its final three IDs belonged to the approach. Keep those notes and the
// surviving route IDs, ignoring the removed side tracks, never the checkpoint.
function migrate(route){
  if(!route||route.layout===2||!Number.isInteger(route.id)||!maps[route.id]||!Array.isArray(route.chimes))return route
  const oldCount=[0,24,27,33,27,30][route.id]
  if(route.chimes.some(i=>!Number.isInteger(i)||i<0||i>=oldCount))return route
  const last=maps[route.id].bells.length-3
  const chimes=route.chimes.filter(i=>i<last||i>=oldCount-3).map(i=>i<last?i:last+i-oldCount+3)
  return {...route,layout:2,chimes}
}
export function restore(storage){
  const record={hero:'riven',tickets:[],cleared:0,save:null}
  try{
    const saved=JSON.parse(storage.getItem(slot))
    if(saved){
      if(saved.bag)record.bag=inventory(saved.bag)
      if(Number.isInteger(saved.cleared)&&saved.cleared>=0&&saved.cleared<=5)record.cleared=saved.cleared
      record.tickets=[1,2,3,4,5].filter(n=>saved.tickets?.includes(n))
      if(cast.some(c=>c.id===saved.hero&&c.unlock<=record.cleared))record.hero=saved.hero
      const routes={}
      for(let i=1;i<=Math.min(record.cleared+1,5);i++){
        const checkpoint=migrate(saved.routes?.[i])
        if(checkpoint?.id===i&&validSave(checkpoint))routes[i]=checkpoint
      }
      saved.save=migrate(saved.save)
      if(validSave(saved.save)&&saved.save.id<=record.cleared+1){
        record.save=saved.save
        routes[saved.save.id]=saved.save
      }
      if(Object.keys(routes).length)record.routes=routes
    }
  }catch{}
  return record
}
export const journal=restore({getItem:key=>localStorage.getItem(key)})
journal.bag??=inventory()
export function write(){
  try{localStorage.setItem(slot,JSON.stringify(journal));return true}
  catch{return false}
}
