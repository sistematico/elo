// Apenas arquivos públicos. Nunca interceptar autenticação, conversas ou administração.
const cacheName='elo-interface-v1'
const files=['/','/app.js','/install.js','/style.css','/manifest.webmanifest','/icon.png','/small.png']
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith('elo-interface-')&&key!==cacheName)await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==self.location.origin||url.search||!files.includes(url.pathname))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    try{
      const response=await fetch(request)
      if(response.ok&&!response.redirected)await cache.put(url.pathname,response.clone()).catch(()=>{})
      return response
    }catch(error){
      const saved=await cache.match(url.pathname)
      if(saved)return saved
      throw error
    }
  })())
})
