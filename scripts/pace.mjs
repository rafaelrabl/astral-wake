import {Campaign,loadout} from '../src/campaign.js'
import {route} from '../src/line.js'
import assert from 'node:assert/strict'

// Fixed-input estimate in simulation seconds, excluding menus and hit-stop.
// Only uses movement, ability presses, target selection and checkpoint retries.
export function simulate({hero='riven',seed=7,pace=1,full=true,carry=false}={}){
  const dt=1/60,reports=[]
  let save=carry?{gifts:['edge','storm','guard','wings'],max:155,blade:'ember',unlocked:['tide','ember']}:{}
  const original=Math.random
  try{
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    for(let id=1;id<=5;id++){
      let total=0,time=0,retries=0,falls=0,hits=0,heroHP=0
      const emit=(key,data)=>{
        if(key==='return')falls++
        if(key==='save')save=r.save()
        if(key==='impact')hits++
        if(key==='hurt')heroHP+=data
      }
      let r=new Campaign(id,emit,{...save,hero})
      save=r.save()
      const startKills=r.kills
      for(;total<1000&&r.phase!=='victory';total+=dt){
        if(r.phase==='defeat'){
          if(++retries>6)break
          r=new Campaign(id,emit,{...save,hp:save.max,charge:100})
          r.secondChance=true
        }
        if(r.phase==='choice'){
          const prefs=['edge','guard','drain','harvest','nova','echo','storm','comet','prism','lull','well']
          const pick=prefs.find(id=>r.options.some(o=>o.id===id))
          r.choose(Math.max(0,r.options.findIndex(o=>o.id===pick)))
        }
        const p=r.p,foe=r.nearest(),press=new Set()
        const target=foe||r.encounter||route(r.map,p,r.cleared).point
        const d=Math.hypot(p.x-target.x,p.z-target.z)
        const yaw=Math.atan2(p.x-target.x,p.z-target.z)
        let mag=foe?Number(d>1.8):Math.min(pace,d*.85)
        if(foe){
          time+=dt
          if(p.mp>=r.cost&&!p.attack&&!p.cast&&!p.castCd&&d>3)press.add('cast')
          if(full&&r.charge>=100&&d<7)press.add('burst')
          if(full&&r.pulses.some(o=>Math.abs(o.r-Math.hypot(p.x-o.x,p.z-o.z))<4)&&!p.airborne)press.add('jump')
          if(full&&r.foes.some(e=>e.mode==='windup'&&e.progress>.87&&Math.hypot(p.x-e.tx,p.z-e.tz)<e.rad+.35)&&!p.dashCd)press.add('dash')
        }
        r.step(dt,{mag,direction:yaw,press,hold:!!foe&&d<5.4},yaw)
      }
      const result={id,seconds:Math.round(total),fighting:Math.round(time),kills:r.kills-startKills,hits,damage:heroHP,retries,falls,build:[...r.gifts].join(' ')}
      if(r.phase!=='victory')throw Error('At '+[r.p.x,r.p.z]+' → '+JSON.stringify(r.waypoint)+' '+r.phase+' '+r.objective+' '+JSON.stringify(result))
      reports.push(result)
      save=loadout(r)
    }
  }finally{Math.random=original}
  return reports
}
if(import.meta.main||process.argv[1]?.endsWith('pace.mjs')){
  for(const [hero,carry] of [['riven',false],['riven',true],['lyra',false],['orrin',false]]){
    const reports=simulate({hero,carry})
    assert.equal(reports.length,5)
    console.log(hero,carry?'with city powers':'direct',reports.reduce((n,r)=>n+r.seconds,0))
    console.table(reports)
  }
}
