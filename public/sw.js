const CACHE_NAME = 'monitor-temporais-v1';
const ASSETS_TO_CACHE = [
  '/',
  '/manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then(response => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'ALERTA_LOCAL') {
    self.registration.showNotification(event.data.titulo || '⚠️ ALERTA DE TEMPORAL', {
      body: event.data.mensagem || 'Risco meteorológico detectado em sua área.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      vibrate: [500, 250, 500],
      tag: 'temporal-alerta'
    });
  }
});
