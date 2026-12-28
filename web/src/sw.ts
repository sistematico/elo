// Apenas arquivos públicos. Nunca interceptar autenticação, conversas ou administração.
declare const self: ServiceWorkerGlobalScope
// Preenchidos por scripts/build-sw.ts.
declare const __FILES__: string[]
declare const __CACHE__: string

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(__CACHE__)
    await cache.addAll(__FILES__)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('elo-interface-') && key !== __CACHE__) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search || !__FILES__.includes(url.pathname)) return
  event.respondWith((async () => {
    // O cache só é escrito na instalação, para a página e seus arquivos serem sempre da mesma versão.
    const saved = await (await caches.open(__CACHE__)).match(url.pathname)
    if (saved && url.pathname.startsWith('/assets/')) return saved
    try {
      return await fetch(request)
    } catch (error) {
      if (saved) return saved
      throw error
    }
  })())
})

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let badge = 1
    try {
      const data = event.data?.json()
      if (Number.isSafeInteger(data?.badge) && data.badge >= 0) badge = data.badge
    } catch { }
    // renotify ainda não consta nos tipos do TypeScript.
    const options: NotificationOptions & { renotify: boolean } = {
      body: 'Você recebeu uma nova mensagem. Abra o Elo para conversar.',
      icon: '/small.png', badge: '/small.png', tag: 'elo-message', renotify: true,
    }
    const tasks: Promise<unknown>[] = [self.registration.showNotification('Elo • Nova mensagem', options)]
    if ('setAppBadge' in self.navigator) tasks.push(self.navigator.setAppBadge(badge))
    await Promise.allSettled(tasks)
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const home = windows.find(w => new URL(w.url).pathname === '/')
    if (home) await home.focus()
    else await self.clients.openWindow('/')
  })())
})

export { }
