// Apenas arquivos públicos. Nunca interceptar autenticação, conversas ou administração.
const cacheName='elo-interface-v3'
const files=['/','/app.js','/install.js','/style.css','/manifest.webmanifest','/icon.png','/small.png']
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting()))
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

self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let badge=1
  try{const data=event.data?.json();if(Number.isSafeInteger(data?.badge)&&data.badge>=0)badge=data.badge}catch{}
  const tasks=[self.registration.showNotification('Elo • Nova mensagem',{
   body:'Você recebeu uma nova mensagem. Abra o Elo para conversar.',
   icon:'/small.png',badge:'/small.png',tag:'elo-message',renotify:true
  })]
  if('setAppBadge' in self.navigator)tasks.push(self.navigator.setAppBadge(badge))
  await Promise.allSettled(tasks)
 })())
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const home=windows.find(w=>new URL(w.url).pathname==='/')
  if(home)await home.focus()
  else await self.clients.openWindow('/')
 })())
})
