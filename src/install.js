// The portable game also runs inside the offline navigation response. Neither
// that document nor a file:// download should try to register or fetch assets.
if(import.meta.env.PROD&&!globalThis.__GAME_FILES__&&
   (location.protocol==='https:'||location.protocol==='http:')&&
   (location.pathname==='/'||location.pathname==='/index.html')){
  for(const [rel,href] of [['manifest','/manifest.webmanifest'],['apple-touch-icon','/aw-192.png']]){
    const link=document.createElement('link')
    link.rel=rel
    link.href=href
    document.head.append(link)
  }
  if(window.isSecureContext&&'serviceWorker' in navigator&&!navigator.connection?.saveData){
    // Let the opening scene and the first music cue load before requesting
    // the larger backup. The standalone download is also available on demand.
    const prepare=()=>setTimeout(()=>{
      navigator.serviceWorker.register('/aw-sw.js',{scope:'/',updateViaCache:'none'})
        .catch(()=>{}) // Private browsing may disable storage. Online play still works.
    },3000)
    if(document.readyState==='complete')prepare()
    else window.addEventListener('load',prepare,{once:true})
  }
}
