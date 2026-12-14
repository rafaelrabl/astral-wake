const bindings={
  KeyJ:'attack',KeyX:'attack',KeyK:'cast',KeyE:'cast',ShiftLeft:'dash',ShiftRight:'dash',
  KeyL:'dash',Space:'jump',KeyQ:'lock',Tab:'lock'
}
const actions=['jump','dash','attack','cast','lock']
export function inputManager(canvas, handlers) {
  const keys=new Set(),press=new Set(),held=new Set()
  let drag,stick,stickX=0,stickZ=0,gamepad=[],touched=false
  const touch=matchMedia('(pointer:coarse)').matches
  const joy=document.querySelector('#joystick')
  const btns=[...document.querySelectorAll('#skills button')]
  function use(action){
    if(handlers.blocked())return
    press.add(action);held.add(action);touched=true
  }
  function release(action){held.delete(action)}
  function reset(){
    keys.clear();press.clear();held.clear()
    joy.hidden=true;stickX=stickZ=0;stick=drag=null
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return
    handlers.unlock()
    if(!e.repeat&&handlers.command(e.code)){e.preventDefault();return}
    if(handlers.blocked())return
    if(e.code in bindings||e.code.startsWith('Arrow'))e.preventDefault()
    if(!e.repeat&&bindings[e.code])use(bindings[e.code])
    keys.add(e.code)
  })
  window.addEventListener('keyup',e=>{
    keys.delete(e.code)
    if(bindings[e.code])release(bindings[e.code])
  })
  document.addEventListener('pointerdown',handlers.unlock)
  window.addEventListener('blur',reset)
  for(const b of btns){
    b.addEventListener('pointerdown',e=>{
      b.setPointerCapture(e.pointerId)
      use(b.dataset.action)
    })
    b.addEventListener('lostpointercapture',()=>release(b.dataset.action))
    b.addEventListener('click',e=>{if(!e.detail){use(b.dataset.action);release(b.dataset.action)}})
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('pointerdown',e=>{
    if(handlers.blocked())return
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
    release('cast');release('lock')
  }
  canvas.addEventListener('pointerup',end)
  canvas.addEventListener('pointercancel',end)
  const down=code=>keys.has(code)?1:0
  function read(dt,yaw){
    let x=down('KeyD')-down('KeyA')+stickX,z=down('KeyS')-down('KeyW')+stickZ
    let rx=down('ArrowRight')-down('ArrowLeft'),ry=down('ArrowDown')-down('ArrowUp')
    const pad=navigator.getGamepads?.()[0]
    if(pad){
      const axis=i=>Math.abs(pad.axes[i])>.17?pad.axes[i]:0
      x+=axis(0);z+=axis(1);rx+=axis(2);ry+=axis(3)
      for(const i of [0,1,2,3,4,5,9]){
        const b=pad.buttons[i]?.pressed
        if(b&&!gamepad[i]){
          handlers.unlock()
          if(i===9)handlers.command('Escape')
          else if(handlers.blocked())handlers.command(['Enter','Escape','Digit1','Digit2','Digit3'][i])
          else if(i===5)handlers.command('KeyR')
          else use(actions[i])
        }else if(!b&&gamepad[i])release(actions[i])
        gamepad[i]=b
      }
    }
    if(rx||ry)handlers.orbit(-rx*dt*2.7,ry*dt*1.35)
    const mag=Math.min(1,Math.hypot(x,z))
    if(mag>.1)touched=true
    return {mag,direction:yaw+Math.atan2(-x,-z),hold:held.has('attack'),press}
  }
  return {read,reset,touch,get touched(){return touched}}
}
