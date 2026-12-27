// Keeps the app itself on the phone so it opens offline. The voice files are saved separately by voice/worker.js.
const CACHE = 'reader-1';
const FILES = ['./', 'manifest.webmanifest', 'icons/180.png', 'icons/192.png', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'voice/worker.js', 'voice/ort.wasm.min.js', 'voice/ort-wasm-simd.wasm',
  'fonts/atkinson-hyperlegible-latin-400-normal.woff2', 'fonts/atkinson-hyperlegible-latin-700-normal.woff2', 'fonts/atkinson-hyperlegible-latin-ext-400-normal.woff2', 'fonts/atkinson-hyperlegible-latin-ext-700-normal.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('reader-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.bin')) return;
  const get = () => fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
  if (e.request.mode === 'navigate') { // newest version when online, saved one when the network is slow or gone
    const fresh = get();
    e.respondWith(Promise.race([fresh, new Promise((_, no) => setTimeout(no, 4000))]).catch(() => caches.match('./').then(r => r || fresh)));
  } else e.respondWith(caches.match(e.request).then(r => r || get())); // change CACHE above when any of these files change
});
