import * as T from 'three'

const { cos, sin, PI }=Math
const black=0x100b22, dusk=0x352142, silver=0xd4eafa, white=0xfffaff
const gold=0xffb349, pale=0xffedac, bronze=0x9d4622, fire=0xff531e, heart=0xffdf59
const iris=0x8656ff, lilac=0xd0a6ff, violet=0x46198c, pearl=0xffdfff

// Build curved metal ribbons with a bevel on both faces. Control points carry
// center coordinates and half-width, so each prong can taper to a fine point.
function plume(sheet,path,front,edge,back,thickness=.038,steps=22) {
  const curve=new T.CatmullRomCurve3(path.map(([x,y,w])=>new T.Vector3(x,y,w)))
  let last
  for(let i=0;i<=steps;i++){
    const t=i/steps
    const {x,y,z:w}=curve.getPoint(t), d=curve.getTangent(t)
    const r=Math.max(.0003,w)/Math.max(.0001,Math.hypot(d.x,d.y))
    const at=(u,h)=>[x-d.y*r*u,y+d.x*r*u,h*thickness]
    const ring=[at(-1,0),at(-.68,.74),at(.16,1),at(.79,.68),at(1,0),at(.79,-.68),at(.16,-1),at(-.68,-.74)]
    if(last)for(let k=0;k<8;k++){
      const n=(k+1)%8
      const color=[back,front,front,edge,edge,front,front,back][k]
      sheet.quad(last[k],last[n],ring[n],ring[k],color)
    }
    last=ring
  }
}
function arc(sheet,x,y,r,w,start,end,face,bevel,depth=.038){
  const n=Math.ceil(Math.abs(end-start)*4)
  const path=[]
  for(let i=0;i<=n;i++){
    const a=start+(end-start)*i/n
    path.push([x+r*cos(a),y+r*sin(a),w])
  }
  plume(sheet,path,face,bevel,black,depth,n*2)
}
function gem(sheet,x,y,w,h,top,shade,z=.06){
  for(const s of [-1,1]){
    const center=[x-w*.2,y+h*.12,z*s*1.36]
    for(let i=0;i<8;i++){
      const a=i*PI/4, b=(i+1)*PI/4
      sheet.tri([x+w*cos(a),y+h*sin(a),s*z],[x+w*cos(b),y+h*sin(b),s*z],center,i<4?top:shade,shade,top)
    }
  }
}
function star(sheet,x,y,r,n,col,z=.073,spin=0){
  const pts=[]
  for(let i=0;i<n*2;i++){
    const a=i*PI/n+spin, rad=(i%2?.27:1)*r
    pts.push([x+rad*cos(a),y+rad*sin(a)])
  }
  for(const s of [-1,1])sheet.shape(col,pts,s*z)
}

function solstice(metal,light){
  // Solar fan guard, a flamberge channel and a serrated sun dial.
  for(const s of [-1,1]){
    const mirror=path=>path.map(([x,y,r])=>[x,y*s,r])
    plume(metal,mirror([[-.262,.0,.026],[-.197,.088,.024],[-.103,.125,.016],[.055,.133,.029],[.205,.072,.054],[.28,0,.032]]),bronze,gold,pale)
    plume(metal,mirror([[.27,.005,.054],[.168,.116,.067],[.052,.172,.051],[-.08,.187,.028],[-.166,.239,0]]),gold,pale,bronze,.05)
    plume(metal,mirror([[.281,.049,.04],[.183,.173,.044],[.108,.228,.027],[.032,.302,0]]),bronze,gold,pale,.038)
    plume(light,mirror([[.21,.079,0],[.111,.143,.019],[.009,.17,.011],[-.11,.208,0]]),fire,heart,heart,.061,12)
    plume(metal,mirror([[.215,.009,.056],[.385,.057,.036],[.528,.075,.028],[.684,.047,.021],[.896,.068,.025],[1.121,.071,.032],[1.34,.103,.057],[1.571,.078,.043],[1.746,0,0]]),bronze,pale,gold,.04,40)
    plume(light,mirror([[.301,.014,.006],[.493,.03,.017],[.719,.023,.014],[.929,.042,.016],[1.22,.026,.009],[1.361,.039,0]]),fire,heart,fire,.048,26)
    for(const z of [-.058,.058]){
      metal.shape(gold,[[.238,s*.103],[.456,s*.064],[.601,s*.11],[.441,s*.018],[.353,s*.026]],z)
      metal.shape(pale,[[.242,s*.098],[.399,s*.078],[.458,s*.059],[.325,s*.049]],z)
    }
  }
  metal.shape(0x49122c,[[.214,0],[.458,.058],[.817,.034],[1.31,.077],[1.61,.083],[1.743,0],[1.533,-.099],[1.296,-.079],[.85,-.044],[.448,-.063]],.025,.05,bronze)
  for(const s of [-1,1]){
    light.diamond(heart,.817,0,s*.044,.534,.019)
    light.diamond(white,.864,0,s*.049,.417,.007)
    for(let i=0;i<4;i++){
      const x=.535+i*.158
      metal.diamond(gold,x,0,s*.055,.037,.052)
      light.diamond(fire,x,0,s*.061,.021,.036)
    }
  }
  // The upper rays curve into long teeth, with shorter teeth between them.
  for(let i=0;i<9;i++){
    const angle=(i-1)*PI/8
    const ray=(r,a,w)=>[1.379+r*cos(a),.035+r*sin(a),w]
    const length=[.212,.331,.24,.407,.295,.451,.262,.438,.275][i]
    plume(metal,[ray(.125,angle-.12,.039),ray(.185,angle-.025,.046),ray(length*.847,angle+.058,.019),ray(length,angle-.098,0)],i%2?gold:bronze,pale,fire,.037,10)
    if(i===3 || i===5 || i===7){
      plume(light,[ray(.176,angle,.018),ray(.249,angle+.025,.02),ray(.314,angle+.05,.012),ray(length*.97,angle-.098,0)],fire,heart,heart,.055,9)
    }
  }
  arc(metal,1.379,.035,.165,.027,0,2*PI,gold,pale,.062)
  arc(light,1.379,.035,.136,.009,0,2*PI,fire,heart,.068)
  gem(light,1.379,.035,.102,.102,heart,fire,.077)
  star(light,1.379,.035,.084,8,white,.112)
  arc(metal,.212,0,.096,.027,0,2*PI,gold,pale,.061)
  gem(light,.212,0,.068,.073,heart,fire,.067)
  star(light,.212,0,.078,4,white,.1)
  gem(light,-.237,0,.03,.031,heart,fire)
  return [0xff7022,gold,heart]
}

function nightfall(metal,light){
  // Open lunar guard and two intersecting sickles around a suspended star.
  plume(metal,[[-.287,.014,0],[-.184,.137,.021],[-.007,.163,.028],[.157,.112,.033],[.278,-.01,.016]],dusk,lilac,violet)
  plume(metal,[[-.231,.018,.028],[-.168,-.116,.024],[-.047,-.166,.025],[.1,-.143,.03],[.189,-.093,.052],[.237,.06,.044],[.19,.212,.031],[.099,.267,0]],violet,silver,lilac,.054)
  plume(metal,[[.217,.025,.048],[.317,-.114,.041],[.306,-.228,.023],[.217,-.315,0]],dusk,lilac,violet,.05)
  for(const s of [-1,1]){
    const mirror=path=>path.map(([x,y,w])=>[x,y*s,w])
    plume(metal,mirror([[.202,0,.053],[.407,.081,.034],[.571,.071,.019],[.898,.022,.021],[1.239,.093,.038],[1.49,.067,.042],[1.746,0,0]]),dusk,silver,iris,.035,37)
    plume(light,mirror([[.312,.013,0],[.529,.041,.013],[.79,.019,.009],[1.069,.043,.012],[1.332,.079,0]]),iris,pearl,violet,.044,34)
    for(const z of [-.051,.051]){
      metal.shape(silver,[[.336,s*.042],[.448,s*.083],[.565,s*.067],[.46,s*.104],[.411,s*.133]],z)
      metal.shape(violet,[[.247,s*.027],[.491,s*.107],[.315,s*.034]],z)
    }
    light.diamond(lilac,1.003,0,s*.03,.731,.012)
    light.diamond(white,.993,0,s*.034,.706,.004)
  }
  for(const [x,w] of [[.592,.019],[.757,.033],[.908,.042],[1.071,.024]]){
    metal.diamond(violet,x,0,.048,w*1.43,w*1.86,.096)
    gem(light,x,0,w,w*1.25,pearl,iris,.051)
  }
  plume(metal,[[1.026,.428,0],[1.117,.23,.043],[1.223,.118,.074],[1.374,.087,.081],
    [1.507,.134,.073],[1.613,.276,.052],[1.619,.386,.017],[1.582,.49,0]],violet,silver,dusk,.046,34)
  plume(metal,[[1.185,.357,0],[1.198,.214,.028],[1.308,.143,.04],[1.454,.159,.041],[1.532,.249,.018],[1.522,.376,0]],dusk,lilac,silver,.053)
  plume(light,[[1.045,.381,0],[1.157,.203,.016],[1.293,.11,.015],[1.429,.123,.012],[1.59,.277,.017],[1.599,.426,0]],iris,pearl,lilac,.066,27)
  plume(metal,[[1.03,-.014,0],[1.227,-.086,.034],[1.432,-.101,.029],[1.603,-.062,.018],[1.736,.005,0]],dusk,lilac,iris,.04)
  arc(metal,1.37,.301,.097,.012,0,PI*2,silver,iris,.036)
  star(light,1.37,.301,.152,4,lilac,.04,.031)
  gem(light,1.37,.301,.047,.078,pearl,iris,.052)
  star(light,1.37,.301,.048,4,white,.078)
  for(const [x,y,w] of [[1.354,.012,.097],[.219,0,.086],[-.239,.001,.04]]){
    metal.diamond(silver,x,y,.062,w*1.36,w*1.45,.124)
    metal.diamond(dusk,x,y,.069,w*1.16,w*1.29,.138)
    gem(light,x,y,w*.8,w,pearl,iris,.073)
    star(light,x,y,w*.81,4,white,.107)
  }
  return [0xb365ff,silver,lilac]
}

// Emit the two alternative relics into the hero's existing material batches.
export function makeRelic(name,metal,light,charm){
  const solar=name==='ember'
  metal.rod(black,[-.264,0,0],[.232,0,0],.028,.034,12)
  const [aura,rim,crystal]=solar?solstice(metal,light):nightfall(metal,light)
  for(const x of [-.198,-.149,-.1,.084,.132,.178]){
    metal.rod(rim,[x,0,0],[x+.013,0,0],.036,.036,10)
  }
  metal.diamond(solar?bronze:dusk,-.241,0,.037,.091,.068,.074)
  for(let i=0;i<6;i++) {
    const y=-.03*i
    charm.line(i%2?rim:white,[[0,y,0],[-.012,y-.019,0],[0,y-.038,0],[.012,y-.019,0],[0,y,0]],.005,4)
  }
  if(solar){
    arc(charm,0,-.224,.036,.007,0,PI*2,rim,pale,.016)
    star(charm,0,-.224,.068,8,crystal,.021)
  } else {
    plume(charm,[[.039,-.188,0],[0,-.193,.012],[-.026,-.223,.018],[.002,-.265,.017],[.046,-.258,0]],silver,iris,lilac,.017,13)
    star(charm,.029,-.224,.035,4,crystal,.02)
  }
  return aura
}
