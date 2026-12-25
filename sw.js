/* Uplift service worker (same update flow as Dayflow).
   Only same-origin files are handled. Firebase / Google / YouTube requests are cross-origin and never intercepted.
   A new version installs in the background and WAITS; the page shows "Update available — Reload" and posts
   { type: 'SKIP_WAITING' } when the user taps Reload. Bump CACHE on every release. */
const CACHE = 'uplift-v13';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];
const isMedia = req => req.destination === 'video' || req.destination === 'audio' || /\.(mp4|m4v|mov|webm|mp3|m4a|ogg)(\?|#|$)/i.test(req.url);
const cacheable = res => !!res && res.status === 200 && res.type === 'basic' && !res.headers.has('content-range');
const store = (c, key, res) => { try { c.put(key, res).catch(() => {}); } catch (e) {} };

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, {cache: 'reload'})))));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('uplift-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.headers.has('range') || isMedia(req)) return;
  if (req.mode === 'navigate') {   /* network first so updates arrive; cached shell when offline */
    e.respondWith(
      fetch(req).then(res => {
        if (cacheable(res)) { const copy = res.clone(); caches.open(CACHE).then(c => store(c, './index.html', copy)).catch(() => {}); }
        return res;
      }).catch(() => caches.open(CACHE).then(c => c.match('./index.html').then(hit => hit || c.match('./'))))
    );
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
    if (cacheable(res)) store(c, req, res.clone());
    return res;
  }))));
});
