// App-shell cache so the stage works offline. Videos live in IndexedDB, not here.
const CACHE = 'holo-stage-v22';
const VISION_CACHE = 'holo-stage-vision-v1';
const SHELL = ['./', 'index.html', 'style.css', 'i18n.js', 'app.js', 'currents.js', 'story.js', 'ui.js', 'vision.js', 'vision-worker.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'ocean_currents/index.html'];

self.addEventListener('install', e => {
  // cache: 'reload' bypasses the browser's HTTP cache so a new version is really fetched
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== VISION_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first for the shell (so updates arrive), cache as offline fallback.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const visionAsset = [
    'https://docs.opencv.org/4.12.0/opencv.js',
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/',
    'https://cdn.jsdelivr.net/gh/arenaxr/apriltag-js-standalone@1c1eb8856e14b3e14516c935b1438c68abc6ae0c/html/',
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  ].some(asset => asset.endsWith('/') ? url.href.startsWith(asset) : url.href === asset);
  if (visionAsset) {
    e.respondWith((async () => {
      const cache = await caches.open(VISION_CACHE);
      const cached = await cache.match(e.request);
      if (cached) return cached;
      const response = await fetch(e.request);
      if (response.ok || response.type === 'opaque') {
        try { await cache.put(e.request, response.clone()); } catch { /* Storage may be full. */ }
      }
      return response;
    })());
    return;
  }
  if (url.origin !== location.origin || /\.(mp4|glb)$/i.test(url.pathname) || url.pathname.includes('/demo/')) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })   // always revalidate with the server
      .then(r => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
