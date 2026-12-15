import test from 'node:test'
import assert from 'node:assert/strict'
import {inputManager} from '../src/input.js'

// Standard mapping, including an empty first slot and a disconnected pad.
function fixture(t){
  const gamepad={connected:true,index:1,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false}))}
  const canvas=new EventTarget(),win=new EventTarget(),doc=new EventTarget()
  const commands=[],selected=[],rotations=[]
  const menu={dataset:{screen:''},classList:{toggle(){}},querySelectorAll:()=>items}
  const items=Array.from({length:3},(_,i)=>({
    getClientRects:()=>[{}],matches:()=>true,scrollIntoView(){},
    focus(){doc.activeElement=this},click(){selected.push(i)}
  }))
  doc.hasFocus=()=>true
  doc.querySelector=s=>s==='#menu'?menu:{}
  doc.querySelectorAll=()=>[]
  const mocks={window:win,document:doc,matchMedia:()=>({matches:false}),
    navigator:{getGamepads:()=>[null,gamepad.connected?gamepad:null]}}
  for(const [key,value] of Object.entries(mocks)){
    const saved=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>saved?Object.defineProperty(globalThis,key,saved):delete globalThis[key])
  }
  function show(screen){
    menu.dataset.screen=screen
    doc.activeElement=null
    input.reset()
  }
  const input=inputManager(canvas,{
    blocked:()=>!!menu.dataset.screen,unlock(){},orbit:(...a)=>rotations.push(a),
    command(key){
      commands.push(key)
      if(key==='Escape')show(menu.dataset.screen?'':'pause')
      if(key==='KeyT')show('journey')
    }
  })
  function read(...pressed){
    gamepad.buttons.forEach((v,i)=>{v.pressed=pressed.includes(i)})
    const {press,hold,mag}=input.read(1/60,0)
    const events=[...press]
    press.clear()
    return {events,hold,mag}
  }
  return {gamepad,win,doc,commands,selected,rotations,menu,items,show,input,read}
}

test('gamepad movement, orbit, burst and switching between devices',t=>{
  const {gamepad,win,commands,rotations,input,read}=fixture(t)
  gamepad.axes=[.13,0,0,.13]
  assert.equal(read().mag,0)
  assert.equal(input.pad,false)
  gamepad.axes=[0,-1,.7,0]
  const move=read(0,1,2,3,4,5,7)
  assert.equal(move.mag,1)
  assert.deepEqual(move.events,['jump','dash','attack','cast','lock','burst'])
  assert.deepEqual(commands,['KeyR'])
  assert.ok(rotations[0][0]<0)
  assert.equal(input.pad,true)
  gamepad.axes.fill(0)
  assert.deepEqual(read(2,7),{events:[],hold:true,mag:0})
  assert.equal(read().hold,false)
  win.dispatchEvent(Object.assign(new Event('keydown'),{code:'KeyV'}))
  assert.deepEqual(read().events,['burst'])
  assert.equal(input.pad,false)
  read(2)
  gamepad.connected=false
  assert.equal(read().hold,false)
  assert.equal(commands.at(-1),'Escape')
  assert.equal(input.pad,false)
})

test('held jump and left stick do not pick a reward, and pause supports back',t=>{
  const {gamepad,doc,commands,selected,menu,items,show,read}=fixture(t)
  gamepad.axes[1]=-1
  read(0)
  show('choice')
  for(let i=0;i<36;i++)read(0)
  assert.equal(doc.activeElement,items[0])
  assert.deepEqual(selected,[])
  gamepad.axes[1]=0
  read(1)
  assert.deepEqual(commands,[])
  read(15)
  assert.equal(doc.activeElement,items[1])
  read(0)
  read(0)
  assert.deepEqual(selected,[1])
  show('')
  read(9)
  assert.equal(menu.dataset.screen,'pause')
  read()
  gamepad.axes[0]=1
  read()
  assert.equal(doc.activeElement,items[1])
  read(1)
  assert.equal(menu.dataset.screen,'')
  assert.deepEqual(read(1).events,[])
  read(8)
  assert.equal(menu.dataset.screen,'journey')
  read(1)
  assert.equal(menu.dataset.screen,'')
})
