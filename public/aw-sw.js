// The build inserts the standalone game's SHA-256 digest. Every new release
// changes this worker and triggers one install, even if its logic is identical.
const cacheName='astral-wake-offline-v1'
const offline='/Astral-Wake.html'
const integrity='sha256-__AW_DIGEST__'
async function update(){
  // Integrity verification rejects incomplete downloads and fallback pages
  // before the previous playable build is replaced.
  const res=await fetch(offline,{integrity,priority:'low',cache:'no-cache',credentials:'omit',mode:'same-origin',redirect:'error'})
  if(res.status!==200||!res.headers.get('content-type')?.startsWith('text/html'))throw Error('Missing game')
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
  // Online navigations never refresh the backup themselves.
  const network=fetch(req,{cache:'no-store'})
  event.respondWith(network.catch(async()=>{
    const saved=await (await caches.open(cacheName)).match(offline)
    return saved||Response.error()
  }))
})
