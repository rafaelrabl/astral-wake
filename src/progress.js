import {validSave} from './campaign.js'
import {cast} from './line.js'

export const slot='aw-last-train-1'
export function restore(storage){
  const record={hero:'riven',tickets:[],cleared:0,save:null}
  try{
    const saved=JSON.parse(storage.getItem(slot))
    if(saved){
      if(Number.isInteger(saved.cleared)&&saved.cleared>=0&&saved.cleared<=5)record.cleared=saved.cleared
      record.tickets=[1,2,3,4,5].filter(n=>saved.tickets?.includes(n))
      if(cast.some(c=>c.id===saved.hero&&c.unlock<=record.cleared))record.hero=saved.hero
      const routes={}
      for(let i=1;i<=Math.min(record.cleared+1,5);i++){
        const checkpoint=saved.routes?.[i]
        if(checkpoint?.id===i&&validSave(checkpoint))routes[i]=checkpoint
      }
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
export function write(){
  try{localStorage.setItem(slot,JSON.stringify(journal));return true}
  catch{return false}
}
