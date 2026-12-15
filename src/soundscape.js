// The portable build carries recipes rather than recordings. Render each sound
// on first use and cache the result. Even a layered hit needs only one source.
const rate=24000
const {PI,sin,cos,exp,min,max,random,abs,sqrt}=Math
const pick=()=>random()*2-1
const clamp=x=>max(-1,min(1,x))
const levels={
  swing1:.34,swing2:.34,swing3:.35,swing4:.43,hit:.56,heavy:.63,hurt:.61,shield:.47,
  jump:.19,dodge:.31,perfect:.31,step:.12,land:.26,equip:.23,click:.19,select:.14,
  kill:.41,spawn:.32,danger:.4,quake:.55,cast:.45,burst:.65,pickup:.21,upgrade:.28,
  victory:.38,defeat:.35,portal:.41,approach:.23,
  drop:.043,thunder:.081,surf:.085,petal:.035,tick:.054,gust:.048,ember:.04,
}
function render(ctx,name,realm,scratch){
  let length=0
  // A damped resonant band of air, or a struck partial with a fast pitch bend.
  // Change the resonator frequency every 8 samples for smooth moving formants.
  function layer(start,seconds,f,last,volume,attack=.001,q=0){
    const offset=Math.round(start*rate),n=Math.round(seconds*rate),peak=Math.round(attack*rate)
    const release=exp(-5.3/max(1,n-peak))
    const fall=exp(-8/n)
    const slide=(last/f)**(8/n)
    const w=2*PI/rate
    let phase=0,a=0,b=0,y1=0,y2=0,x1=0,x2=0,drive=0,level=0
    for(let i=0;i<n;i++){
      level=i<peak?level+volume/peak:level*release
      if(q){
        if(!(i%8)){
          const r=exp(-w*f/(2*q))
          a=2*r*cos(w*f);b=r*r;drive=sqrt(1-b)
          f*=slide
        }
        const x=pick(),y=drive*(x-x2)+a*y1-b*y2
        y2=y1;y1=y;x2=x1;x1=x
        scratch[offset+i]+=level*y
      }else{
        phase+=f*w
        f=last+(f-last)*fall
        scratch[offset+i]+=sin(phase)*level
      }
    }
    length=max(length,n+offset)
  }
  const air=(t,d,f,to,v,attack=.002,q=1.1)=>layer(t,d,f,to,v,attack,q)
  function thud(t,d,v,f=62){
    layer(t,d,f*3.1,f,v,.004)
    air(t,d*.73,317,f,.69*v,.005)
    air(t,.044,1720,280,.46*v,.001)
  }
  function glass(t,f,d,v){
    for(const [ratio,decay,gain] of [[1,1,1],[1.003,.82,.39],[2.014,.57,.29],[2.73,.27,.12],[4.12,.18,.07]]){
      const k=f*ratio
      if(k<9000)layer(t,d*decay,k*1.004,k,v*gain,.003)
    }
    air(t,.056,4100,2020,v*.42)
  }
  function shards(t,n,v){
    for(let i=0;i<n;i++){
      const when=t+random()**1.6*n*.044
      const f=1210+random()*2600
      layer(when,.1+random()*.28,f,f,v*(.55+random()*.45))
      air(when,.034,f*1.5,f,v*.64)
    }
  }
  function flourish(t,notes,gap,v,d=1.38){
    notes.forEach((note,i)=>glass(t+i*gap,293.66*2**(note/12),d,v*(1-.05*i)))
  }
  if(name.startsWith('swing')){
    const i=+name.at(-1),fin=i===4,f=[0,1190,810,1340,630][i],d=fin?.57:.29
    air(0,d,f*2,220,.5,.055)
    air(.016,d*.75,269,f*3,.64,.04,.62)
    air(.026,d,f*.48,84,.72,.05)
    air(.042,.083,4870,1130,.31,.021)
    layer(.041,d,157,49,.55,.033)
    layer(.044,d*1.26,f*1.67,f*1.06,.151,.031)
    if(fin){thud(.085,.56,.67);shards(.101,6,.086)}
  }else if(name==='hit'||name==='heavy'||name==='hurt'||name==='shield'){
    const heavy=name==='heavy',hurt=name==='hurt',metal=name==='shield'
    thud(0,heavy||hurt?.51:.285,metal?.55:1.04,heavy?49:hurt?44:78)
    air(.002,.106,hurt?1830:4120,451,.75)
    for(let i=0;i<6;i++)air(.007+random()*.047,.044,2390+pick()*1330,365,.34)
    if(!hurt){
      const f=metal?645:heavy?983:1317
      for(const ratio of [1,1.51,2.14,3.8]){
        const k=f*ratio
        layer(.004,metal?.78:.267,k*1.042,k,(metal?.66:.29)/sqrt(ratio))
      }
      shards(.017,heavy?10:4,.137)
    }else{
      air(.024,.68,370,76,.69,.08)
      layer(.13,.5,119,38,.51,.027)
    }
  }else if(name==='step'||name==='land'){
    const wet=realm<2,hard=realm===3,snow=realm===4,big=name==='land'
    thud(0,big?.34:.145,.89,big?69:108)
    air(.014,.117,750,361,.81)
    air(.027,big?.35:.18,snow?3710:1930,610,snow?.71:.37,.025)
    if(wet)for(let i=0;i<9;i++){
      const k=830+random()*2210
      layer(.01+random()*.07,.04,k,k*1.45,.16)
    }
    if(hard)glass(.016,352,.18,.27)
    if(realm===2)shards(.029,3,.134)
    if(big)air(.003,.41,260,1970,.42,.045)
  }else if(name==='dodge'||name==='jump'){
    const dash=name==='dodge'
    air(0,.35,dash?1620:260,dash?150:2080,.71,.043,.6)
    air(.014,.274,4290,620,.23,.041)
    air(.04,.36,295,91,.54,.049)
    thud(.004,.175,.44)
    if(!dash)shards(.09,3,.094)
  }else if(name==='perfect'||name==='equip'||name==='click'||name==='select'){
    const ui=name==='click'||name==='select'
    air(0,.06,3100,380,.56)
    thud(0,.111,.52,166)
    if(ui){
      glass(.006,name==='click'?881:587,.366,.46)
      if(name==='click')glass(.047,1175,.42,.29)
    }else{
      air(0,.505,441,2470,.63,.089,2)
      glass(.052,1479,.71,.44)
      shards(.051,7,.131)
      if(name==='perfect')flourish(.066,[12,19],.057,.51)
    }
  }else if(name==='kill'||name==='quake'||name==='burst'||name==='cast'){
    const quake=name==='quake',burst=name==='burst',kill=name==='kill'
    const t=quake||kill?.006:burst?.19:.096
    if(t>.02)air(0,.4,400,3100,.7,t)
    thud(t,quake||burst?1.18:.63,1.12,quake?38:55)
    air(t,1.09,2130,150,.54,.015)
    air(t+.027,1.24,221,71,.52,.085)
    if(!quake){
      shards(t,burst?21:10,.176)
      air(t,.8,360,4510,.4,.145)
      if(kill)layer(t,.6,674,141,.4,.035)
      else flourish(t,burst?[0,7,12,16,19,24]:[7,12,19],.054,.42,burst?2.24:1.18)
    }
    if(burst)thud(.455,1.32,.68,42)
  }else if(name==='spawn'||name==='danger'||name==='defeat'){
    const alarm=name==='danger',lost=name==='defeat'
    const n=lost?1:2
    for(let i=0;i<n;i++){
      const at=i*(alarm?.248:.137)
      thud(at,lost?1.6:.62,.82,alarm?81:44)
      air(at,1.14,alarm?250:920,alarm?1570:88,.43,.134)
      for(let j=1;j<=6;j++){
        const f=(alarm?107:74)*(j+.009*i)
        layer(at,lost?2.52:.85,f*.69,f*(1-i*.11),.47/j,.069)
      }
    }
    if(lost)flourish(.071,[7,3,2,-5],.205,.38,1.95)
  }else if(name==='pickup'||name==='upgrade'||name==='victory'){
    const small=name==='pickup',win=name==='victory'
    air(0,small?.29:1.34,1240,6250,.19,.081)
    flourish(0,small?[12,19]:win?[0,7,12,16,19,26]:[7,12,14,19],small?.057:win?.135:.085,.57,small?.69:1.52)
    if(!small){thud(.018,.72,.33);shards(.055,9,.063)}
  }else if(name==='portal'||name==='approach'){
    const cross=name==='portal'
    // The same pair of resonances rises on approach and opens out at transit.
    air(0,1.63,cross?2650:235,cross?96:2290,.47,.185,1.45)
    air(.077,1.64,470,140,.46,.294)
    for(const f of [73.41,110,220,440]){
      layer(0,2.011,f*.91,f,.42,.315)
      layer(0,2.23,f*.88,f*1.011,.32,.412)
    }
    if(cross){thud(.191,1.46,1.3,46);shards(.15,22,.114)}
    flourish(cross?.19:.08,cross?[0,12,19,26]:[7,14],.151,.44,1.8)
  }else if(name==='drop'){
    const k=740+random()*1470
    layer(0,.079,k,k*1.28,.6)
    air(0,.103,4210,1150,.62)
  }else if(name==='thunder'||name==='surf'||name==='gust'){
    const f=name==='thunder'?122:name==='surf'?710:365
    for(let i=0;i<4;i++)air(.36*i,2.76,f*(1+random()),f*.36,.46,i===0?.12:.49,.88)
  }else if(name==='petal'){
    glass(0,1174,1.45,.43)
    shards(.08,4,.075)
  }else if(name==='tick'){
    thud(0,.084,.87,244)
    glass(.005,765,.196,.38)
  }else if(name==='ember'){
    for(let i=0;i<6;i++)air(random()*.57,.089,2820,550,.5)
  }else return null
  const buffer=ctx.createBuffer(1,length,rate)
  const data=buffer.getChannelData(0)
  let peak=.001
  for(let i=0;i<length;i++){
    const v=scratch[i]
    data[i]=v/(1+.53*abs(v))
    peak=max(peak,abs(data[i]))
  }
  const gain=levels[name]/peak
  for(let i=0;i<length;i++)data[i]*=gain*min(1,(length-i)/96)
  scratch.fill(0,0,length)
  return buffer
}

export function createSoundscape(ctx,destination){
  const start=ctx.currentTime,cache=new Map(),scratch=new Float32Array(rate*4)
  // Narrow, dark early reflections give the strikes a room without smearing
  // their attacks. Magic gets a more distant, wider return.
  const room=ctx.createConvolver()
  const ir=ctx.createBuffer(2,Math.round(ctx.sampleRate*1.41),ctx.sampleRate)
  const bed=ctx.createBuffer(2,rate*6,rate)
  for(let c=0;c<2;c++){
    const wash=bed.getChannelData(c),tail=ir.getChannelData(c)
    for(let i=0;i<wash.length;i++)wash[i]=pick()
    let haze=0
    for(let i=Math.round((.019+c*.005)*ctx.sampleRate);i<tail.length;i++){
      haze+=(pick()-haze)*.31
      tail[i]=haze*(1-i/tail.length)**5
    }
    for(let k=0;k<8;k++)tail[Math.floor((.023+random()*.103)*ctx.sampleRate)]+=pick()*3
  }
  room.buffer=ir
  room.connect(destination)
  const sky=ctx.createBufferSource(),wind=ctx.createBiquadFilter(),level=ctx.createGain()
  sky.buffer=bed;sky.loop=true
  wind.type='lowpass';wind.Q.value=-4
  level.gain.value=0
  sky.connect(wind).connect(level).connect(destination)
  sky.start(start)

  let realm=0,accent,storm,foot=1
  function setRealm(id){
    realm=id
    const t=ctx.currentTime
    accent=t+.43;storm=t+5
    wind.frequency.setTargetAtTime([3950,1860,850,590,440,1070][realm],t,.29)
    level.gain.setTargetAtTime([.033,.044,.049,.051,.071,.046][realm],t,.49)
  }
  setRealm(0)

  function play(name,at,pitch=1,pan=0,interval=0){
    if(!(name in levels))return
    const shoe=name==='step'||name==='land'
    const variation=shoe?realm*3+Math.floor(random()*3)
      :['hit','heavy','drop','tick'].includes(name)?Math.floor(random()*4):0
    const key=name+'-'+variation
    if(!cache.has(key))cache.set(key,render(ctx,name,realm,scratch))
    const source=ctx.createBufferSource(),position=ctx.createStereoPanner()
    source.buffer=cache.get(key)
    const tuned=['portal','approach','victory','defeat','upgrade','pickup','cast','perfect','burst','petal'].includes(name)
    if(tuned)pitch=2**(([0,-2,3,-3,1,-5][realm]+interval)/12)
    source.playbackRate.value=pitch*(1+pick()*(tuned?.003:shoe?.097:.027))
    const amp=ctx.createGain()
    amp.gain.value=tuned?.53:shoe?.17:.28
    source.connect(position).connect(destination)
    position.connect(amp).connect(room)
    if(name.startsWith('swing')||name==='dodge'||name==='portal'){
      const side=name.at(-1)%2?-1:1
      position.pan.setValueAtTime(clamp(pan+side*.61),at)
      position.pan.linearRampToValueAtTime(clamp(pan-side*.48),at+.138)
      position.pan.linearRampToValueAtTime(clamp(pan),at+.34)
    }else{
      if(name==='step'){foot=-foot;pan+=foot*.14}
      position.pan.value=clamp(pan+pick()*.08)
    }
    source.start(at)
  }
  function weather(now){
    if(now>=accent){
      const name=['drop','surf','petal','tick','gust','ember'][realm]
      play(name,now,.83+random()*.29,pick()*.91)
      accent=now+[.28,3.8,4,1,3.2,1.3][realm]+random()*[.86,3,7,0,3.2,2][realm]
    }
    if(!realm&&now>=storm){
      play('thunder',now,.88+random()*.21,pick()*.56)
      storm=now+18+random()*27
    }
  }
  return {play,weather,setRealm}
}
