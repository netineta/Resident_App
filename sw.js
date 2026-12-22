// Service worker: keeps the site's own files (not the documents) available offline.
// Network first, so updates show at once; the cached copy is used only when offline.
const CACHE = 'myh-v29';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/fb.js', 'js/shared.js', 'js/md.js', 'js/config.js', 'content/public.json', 'img/banner.jpg', 'img/banner-night.svg', 'img/opening.svg', 'img/opening-night.svg', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('admin')) return;
  // The opening animation comes from the cache first, so it starts at once on a slow network.
  if (u.pathname.includes('/img/opening')) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); return; }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
