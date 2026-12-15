// Store one verified, sample-free portable game. No HTML navigations, Vite
// chunks, saved games, or resources requested by a player enter this cache.
const cacheName='astral-wake-offline-v1'
const offline='/Astral-Wake.html'
async function update(){
  const res=await fetch(offline,{cache:'no-cache',credentials:'omit',mode:'same-origin',redirect:'error'})
  if(res.status!==200||!res.headers.get('content-type')?.startsWith('text/html'))throw Error('Missing game')
  const html=await res.clone().text()
  // Avoid replacing a known good build with the host's fallback index page.
  if(!html.includes('globalThis.__GAME_FILES__=')||!html.includes('id="third-party-notices"')||
     !html.includes('id="game"')||/audio\/mpeg|\.mp3|\/src\/main\.js/i.test(html))throw Error('Invalid game')
  await (await caches.open(cacheName)).put(offline,res)
}
self.addEventListener('install',event=>{
  event.waitUntil(update().then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil(self.clients.claim())
})
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||req.mode!=='navigate')return
  const url=new URL(req.url)
  if(url.origin!==self.location.origin||!['/','/index.html',offline].includes(url.pathname))return
  // Always load the latest deployment online. Refresh the backup separately
  // so a new release is available offline even when this worker is unchanged.
  const network=fetch(req,{cache:'no-store'})
  event.waitUntil(network.then(res=>res.ok&&update()).catch(()=>{}))
  event.respondWith(network.catch(async()=>{
    const saved=await (await caches.open(cacheName)).match(offline)
    return saved||Response.error()
  }))
})
