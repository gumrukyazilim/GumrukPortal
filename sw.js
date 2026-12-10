// GümrükPortal Service Worker v5
const CACHE_NAME = 'gumrukportal-v167';

self.addEventListener('install', event => {
  console.log('[SW] v6 Yüklendi');
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  console.log('[SW] v167 Aktif');
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(name => name !== CACHE_NAME)
          .map(name => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = event.request.url;
  
  // Bu URL'leri ASLA cache'leme - her zaman ağdan al
  if (
    url.includes('script.google.com') ||
    url.includes('firebase') ||
    url.includes('firebaseio.com') ||
    url.includes('googleapis.com') ||
    url.includes('tcmb.gov.tr') ||
    url.includes('codetabs.com') ||
    url.includes('corsproxy.io') ||
    url.includes('ui-avatars.com')
  ) {
    return; // Cache bypass
  }

  // POST isteklerini cache'leme
  if (event.request.method !== 'GET') {
    return;
  }

  const req = /\.(html|js)(\?|$)/i.test(url) ? new Request(event.request, { cache: 'no-cache' }) : event.request;
  event.respondWith(
    fetch(req)
      .then(response => {
        if (response && response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});
