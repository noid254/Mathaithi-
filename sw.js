/* Mathaithi United app: keeps the site working on a weak connection and opens offline with the last news and fixtures.
   Pages and club data come from the network first; photos and the crest come from the cache first.
   Sign-in, orders, admin and every other /api/ call always go to the network. Bump VERSION to refresh the cache. */
const VERSION = 'mu-v1', SHELL = ['/', '/index.html', '/manifest.webmanifest', '/img/crest.png', '/img/icon-192.png', '/img/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const put = (req, res) => { if (res && res.ok && res.type !== 'opaqueredirect') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (u.pathname.startsWith('/admin')) return;
    if (u.pathname === '/api/public') { e.respondWith(fetch(req).then(r => put(req, r)).catch(() => caches.match(req))); return; }
    if (u.pathname.startsWith('/api/')) return;
    if (req.mode === 'navigate') { e.respondWith(fetch(req).then(r => put('/', r)).catch(() => caches.match('/').then(r => r || caches.match('/index.html')))); return; }
    if (/^\/(img|uploads)\//.test(u.pathname) || u.pathname === '/manifest.webmanifest') { e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => put(req, r)))); return; }
    return;
  }
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(caches.match(req).then(hit => { const net = fetch(req).then(r => put(req, r)).catch(() => hit); return hit || net; }));
});
