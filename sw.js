/* Service Worker Rumah Falak.
   - Precache aset statis aplikasi (shell) agar bisa dibuka offline dan di-install sebagai PWA.
   - Aset CDN (font, Leaflet, astronomy-engine) pakai stale-while-revalidate.
   - API data (EQuran, Nominatim, Open-Meteo, timeapi, AlQuran.cloud) dan tile peta TIDAK di-cache di sini.
     Data Qur'an & doa di-cache di IndexedDB oleh aplikasi; ini menjaga kebijakan dan kesegaran data. */
const VERSION='rf-v5-warna';
const SHELL=['./','./index.html','./css/style.css','./app.js','./js/vendor/astronomy.js','./assets/azan.mp3','./assets/leaflet/leaflet.js','./assets/leaflet/leaflet.css','./assets/leaflet/images/marker-icon.png','./assets/leaflet/images/marker-shadow.png','./manifest.webmanifest','./icons/icon.svg'];
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'cdn.jsdelivr.net'];
const NEVER_CACHE = ['equran.id', 'api.alquran.cloud', 'nominatim.openstreetmap.org', 'api.open-meteo.com', 'timeapi.io', 'tile.openstreetmap.org', 'server.arcgisonline.com', 'quran-api-id.vercel.app'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("rf-") && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (NEVER_CACHE.some(h => url.hostname.endsWith(h))) return; // biarkan langsung ke jaringan

  if (url.origin === self.location.origin) {
    // Navigasi & aset lokal: cache-first dengan jaringan sebagai cadangan.
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
        if (res.ok) caches.open(VERSION).then(c => c.put(req, res.clone()));
        return res;
      }).catch(() => caches.match('./index.html')))
    );
    return;
  }

  if (CDN_HOSTS.some(h => url.hostname.endsWith(h))) {
    e.respondWith(
      caches.open(VERSION).then(c => c.match(req).then(hit => {
        const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }))
    );
  }
});
