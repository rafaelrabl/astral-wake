import * as T from 'three'

// Photograph the idle rig before it enters the world. The portrait uses the
// same hair, costume and face as the player without shipping extra textures.
export function portrait(renderer,{root,head}){
  const lyra=root.name==='lyra'
  const size=256
  const scene=new T.Scene()
  scene.add(root)
  const center=head.getWorldPosition(new T.Vector3())
  center.y-=.036
  const span=lyra?.329:.344
  const camera=new T.OrthographicCamera(-span,span,span,-span,.1,6)
  camera.position.copy(center).add(new T.Vector3(-.69,.13,-2.6))
  camera.lookAt(center)
  function light(color,intensity,x,y,z){
    const key=new T.DirectionalLight(color,intensity)
    key.position.set(x,y,z)
    scene.add(key)
  }
  scene.add(new T.HemisphereLight(0xfff1fc,0xa58bc2,1.26))
  light(0xffeddb,1.94,1,1.4,-2)
  light(lyra?0xff96c2:0x79cfff,3.8,-1,.87,1)
  light(0xffdc91,2.4,1,1,1)
  const target=new T.WebGLRenderTarget(size,size,{samples:4,colorSpace:T.SRGBColorSpace})
  const pixels=new Uint8Array(size*size*4)
  const last=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel()
  const clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha()
  const xr=renderer.xr.enabled
  try{
    renderer.xr.enabled=false
    renderer.setRenderTarget(target)
    renderer.setClearColor(0,0)
    renderer.clear()
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(target,0,0,size,size,pixels)
  }finally{
    renderer.setRenderTarget(last,face,mip)
    renderer.setClearColor(clear,alpha)
    renderer.xr.enabled=xr
    scene.remove(root)
    target.dispose()
  }
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  const image=ctx.createImageData(size,size)
  const stride=4*size
  for(let y=0;y<size;y++){
    const start=(size-1-y)*stride
    image.data.set(pixels.subarray(start,start+stride),y*stride)
  }
  ctx.putImageData(image,0,0)
  ctx.globalCompositeOperation='destination-over'
  const halo=ctx.createRadialGradient(99,101,41,113,127,158)
  halo.addColorStop(0,lyra?'#ffcdaf':'#ffc660')
  halo.addColorStop(.42,lyra?'#bc416c':'#2a619c')
  halo.addColorStop(1,lyra?'#350d39':'#0a0c2a')
  ctx.fillStyle=halo
  ctx.fillRect(0,0,size,size)
  return canvas.toDataURL()
}
