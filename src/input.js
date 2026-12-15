const bindings={
  KeyJ:'attack',KeyX:'attack',KeyK:'cast',KeyE:'interact',ShiftLeft:'dash',ShiftRight:'dash',
  KeyL:'dash',Space:'jump',KeyQ:'lock',Tab:'lock',KeyV:'burst'
}
const actions=['jump','dash','attack','cast','lock',null,'interact','burst']
const padBit=i=>1<<i
function buttons(pad){
  let state=0
  for(let i=0;i<16;i++)if(pad.buttons[i]?.pressed)state|=padBit(i)
  return state
}
function menuFocus(menu,direction){
  const items=[...menu.querySelectorAll('button:not(:disabled),input[type=range]')].filter(el=>el.getClientRects().length)
  if(!items.length)return
  let i=items.indexOf(document.activeElement)
  if(i<0)i=0
  else if(direction)i=(i+direction+items.length)%items.length
  const item=items[i]
  if(item!==document.activeElement){
    item.focus({preventScroll:true})
    item.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  return item
}
export function inputManager(canvas, handlers) {
  const keys=new Set(),press=new Set(),held=new Set()
  let drag,stick,stickX=0,stickZ=0,touched=false
  let mouseLook=false,mouseAttack=false
  let padActive=false,padAttack=false,padId=-1,previous=0,menuDir=0,repeat=0
  let tilted=false,waitForNeutral=false
  const touch=matchMedia('(pointer:coarse)').matches
  const joy=document.querySelector('#joystick')
  const menu=document.querySelector('#menu')
  const btns=[...document.querySelectorAll('#skills button,#interact')]
  function device(pad){
    if(padActive===pad)return
    padActive=pad
    menu.classList.toggle('pad',pad)
    if(pad&&mouseLook){
      mouseLook=false
      releaseMouse()
    }
  }
  function use(action){
    if(handlers.blocked())return
    press.add(action);held.add(action);touched=true
  }
  function release(action){held.delete(action)}
  function reset(){
    keys.clear();press.clear();held.clear()
    mouseAttack=padAttack=false
    menuDir=repeat=0
    waitForNeutral=tilted
    joy.hidden=true;stickX=stickZ=0;stick=drag=null
  }
  // Keep the player's choice across menus, but let the browser show the cursor
  // for every upgrade, pause screen and end-of-run prompt.
  function releaseMouse(){
    mouseAttack=false
    if(document.pointerLockElement===canvas)document.exitPointerLock()
  }
  function resume(){
    if(!mouseLook||handlers.blocked()||document.pointerLockElement===canvas)return
    // In embedded browsers without pointer lock, move freely inside the canvas.
    // Some browsers return void here, others reject a promise on denial.
    try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
  }
  function toggleMouse(){
    mouseLook=!mouseLook
    if(mouseLook){
      touched=true
      resume()
    }else releaseMouse()
  }
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement===canvas){
      if(!mouseLook||handlers.blocked())releaseMouse()
    }else if(mouseLook&&!handlers.blocked()){
      // The browser can consume Escape or deliver both change events after
      // the lock is already gone. Only pause if gameplay still wants capture.
      handlers.command('Escape')
    }
  })
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return
    device(false)
    handlers.unlock()
    if(!e.repeat&&handlers.command(e.code)){e.preventDefault();return}
    if(handlers.blocked())return
    if(e.code==='KeyC'){if(!e.repeat)toggleMouse();return}
    if(e.code in bindings||e.code.startsWith('Arrow'))e.preventDefault()
    if(!e.repeat&&bindings[e.code])use(bindings[e.code])
    keys.add(e.code)
  })
  window.addEventListener('keyup',e=>{
    keys.delete(e.code)
    if(bindings[e.code])release(bindings[e.code])
  })
  document.addEventListener('pointerdown',()=>{
    device(false)
    handlers.unlock()
  })
  window.addEventListener('blur',()=>{
    reset()
    if((mouseLook||padActive)&&!handlers.blocked())handlers.command('Escape')
  })
  for(const b of btns){
    b.addEventListener('pointerdown',e=>{
      b.setPointerCapture(e.pointerId)
      use(b.dataset.action)
    })
    b.addEventListener('lostpointercapture',()=>release(b.dataset.action))
    b.addEventListener('click',e=>{if(!e.detail){use(b.dataset.action);release(b.dataset.action)}})
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('mousedown',e=>{
    if(handlers.blocked())return
    if(e.button===0){
      if(!mouseLook){toggleMouse();return}
      mouseAttack=true
      press.add('attack')
    }else if(e.button===2)use('cast')
    else if(e.button===1)use('lock')
  })
  window.addEventListener('mouseup',e=>{
    if(e.button===0)mouseAttack=false
    if(e.button===2)release('cast')
    if(e.button===1)release('lock')
  })
  canvas.addEventListener('mousemove',e=>{
    if(!mouseLook||handlers.blocked()||(!e.movementX&&!e.movementY))return
    handlers.orbit(-e.movementX*.0026,e.movementY*.0026,true)
  })
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'||handlers.blocked())return
    e.preventDefault() // Don't turn a touch or pen gesture into a mouse click.
    const pos={x:e.clientX,y:e.clientY,id:e.pointerId}
    canvas.setPointerCapture(e.pointerId)
    if(e.pointerType==='touch'&&e.clientX<innerWidth*.5){
      stick=pos;joy.hidden=false
      joy.style.left=stick.x+'px';joy.style.top=stick.y+'px'
      joy.firstElementChild.style.transform=''
    }else if(e.button===2){use('cast')}
    else if(e.button===1){use('lock')}
    else drag={...pos,sum:0,touch:e.pointerType==='touch'}
  })
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId===stick?.id){
      const x=e.clientX-stick.x,z=e.clientY-stick.y,l=Math.max(42,Math.hypot(x,z))
      stickX=x/l;stickZ=z/l
      joy.firstElementChild.style.transform='translate('+stickX*40+'px,'+stickZ*40+'px)'
    }
    if(e.pointerId!==drag?.id)return
    const x=e.clientX-drag.x,y=e.clientY-drag.y
    drag.sum+=Math.abs(x)+Math.abs(y);drag.x=e.clientX;drag.y=e.clientY
    if(drag.sum>4){
      handlers.orbit(-x*(drag.touch?.007:.005),y*.0035);touched=true
    }
  })
  function end(e){
    if(e.pointerId===stick?.id){stick=null;stickX=stickZ=0;joy.hidden=true}
    if(e.pointerId===drag?.id){
      if(!drag.touch&&drag.sum<=4&&e.type==='pointerup'){
        use('attack');release('attack')
      }
      drag=null
    }
    if(e.pointerType!=='mouse'){release('cast');release('lock')}
  }
  canvas.addEventListener('pointerup',end)
  canvas.addEventListener('pointercancel',end)
  function disconnect(){
    if(padActive&&!handlers.blocked())handlers.command('Escape')
    padId=-1;previous=0;padAttack=tilted=waitForNeutral=false
    device(false)
  }
  function controller(){
    let pads
    try{pads=navigator.getGamepads?.()}catch{return}
    if(!pads)return
    if(pads[padId]?.connected)return pads[padId]
    return pads.find(p=>p&&p.connected!==false)
  }
  function navigate(dt,edge,mask,lx,ly){
    const screen=menu.dataset.screen
    if((screen==='pause'||screen==='journey'||screen==='gear')&&(edge&(padBit(1)|padBit(9)))){
      handlers.command('Escape')
      return
    }
    // Both card rows and stacked menus follow their natural reading order.
    const active=document.activeElement
    if(active?.type==='range'&&(mask&(padBit(14)|padBit(15)))){
      if(!(edge&(padBit(14)|padBit(15))))return
      active.value=+active.value+(edge&padBit(15)?5:-5)
      active.dispatchEvent(new Event('input'))
      return
    }
    const axis=Math.abs(lx)>Math.abs(ly)?lx:ly
    const dir=mask&(padBit(12)|padBit(14))?-1:mask&(padBit(13)|padBit(15))?1:
      tilted&&!waitForNeutral?Math.sign(axis):0
    const move=dir&&(dir!==menuDir||(repeat-=dt)<=0)
    if(move)repeat=dir===menuDir ? .16 : .4
    menuDir=dir
    if(move||edge||!document.activeElement?.matches('#menu button:enabled,#menu input[type=range]')){
      const active=menuFocus(menu,move?dir:0)
      if(edge&padBit(0))active?.click()
    }
  }
  const down=code=>keys.has(code)?1:0
  function read(dt,yaw){
    let x=down('KeyD')-down('KeyA')+stickX,z=down('KeyS')-down('KeyW')+stickZ
    let rx=down('ArrowRight')-down('ArrowLeft'),ry=down('ArrowDown')-down('ArrowUp')
    const pad=controller()
    if(pad){
      if(pad.index!==padId){
        previous=0;padAttack=false;padId=pad.index
      }
      const axis=i=>{
        const n=pad.axes[i]||0
        return Math.sign(n)*Math.max(0,Math.abs(n)-.17)/.83
      }
      const lx=axis(0),ly=axis(1),cx=axis(2),cy=axis(3)
      tilted=Math.max(Math.abs(lx),Math.abs(ly))>.52
      if(!tilted)waitForNeutral=false
      // Remember presses across a pause, reward or story transition. Holding
      // jump through a scene cut must never silently select the first item.
      const mask=buttons(pad),edge=mask&~previous
      previous=mask
      if(!(mask&padBit(2)))padAttack=false
      if(document.hasFocus()){
        if(edge||(!padActive&&(lx||ly||cx||cy)))handlers.unlock()
        if(edge||lx||ly||cx||cy)device(true)
        if(handlers.blocked()){
          if(padActive)navigate(dt,edge,mask,lx,ly)
        }else if(edge&padBit(9)){
          handlers.command('Escape')
        }else if(edge&padBit(8)){
          handlers.command('KeyT')
        }else{
          x+=lx;z+=ly;rx+=cx;ry+=cy
          if(edge&padBit(5))handlers.command('KeyR')
          for(let i=0;i<actions.length;i++)if(actions[i]&&(edge&padBit(i))){
            press.add(actions[i]);touched=true
            if(i===2)padAttack=true
          }
        }
      }
    }else if(padId!==-1)disconnect()
    if(rx||ry)handlers.orbit(-rx*dt*2.7,ry*dt*1.35)
    const mag=Math.min(1,Math.hypot(x,z))
    if(mag>.1)touched=true
    return {mag,glide:held.has('jump')||!!(padActive&&(previous&padBit(0))),direction:yaw+Math.atan2(-x,-z),hold:mouseAttack||padAttack||held.has('attack'),press}
  }
  return {read,reset,releaseMouse,resume,touch,get pad(){return padActive},get mouseLook(){return mouseLook},get touched(){return touched}}
}
