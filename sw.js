/* TopoManager στο κινητό — service worker.
   Κρατά μέσα στο κινητό τη σελίδα, τα δεδομένα και τα κομμάτια χάρτη που έχεις δει,
   ώστε να ανοίγει και όταν ο υπολογιστής του γραφείου είναι κλειστός ή δεν έχεις σήμα. */
const SHELL = 'tm-shell-v31', DATA = 'tm-data', TILES = 'tm-tiles';
// BASE: «/» όταν τη σελίδα τη δίνει ο υπολογιστής, «/manager/» όταν είναι στο site (topomap.gr/manager/)
const BASE = new URL(self.registration.scope).pathname;
const SHELL_FILES = ['', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/proj4.js', 'vendor/smartq.js',
  'vendor/polygon-clipping.min.js', 'vendor/check_full.js', 'vendor/check_phone.js', 'logo.png',
  'manifest.webmanifest', 'm-192.png', 'm-512.png', 'm-apple.png'].map(f => BASE + f);
const MAX_TILES = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(SHELL_FILES.map(u =>
    fetch(u, {credentials: 'include'}).then(r => r.ok ? c.put(u, r) : null).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tm-shell') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function fetchT(req, ms) {           // ο υπολογιστής κλειστός: μην περιμένεις πολύ
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  return fetch(req, {signal: ac.signal}).finally(() => clearTimeout(t));
}
async function stamp(resp) {          // ίδια απάντηση + πότε αποθηκεύτηκε
  const h = new Headers(resp.headers); h.set('X-TM-At', String(Date.now()));
  h.delete('content-encoding'); h.delete('content-length');   // το σώμα είναι ήδη αποσυμπιεσμένο
  return new Response(await resp.blob(), {status: resp.status, statusText: resp.statusText, headers: h});
}
async function offlineCopy(cacheName, key) {
  const r = await (await caches.open(cacheName)).match(key);
  if (!r) return null;
  const h = new Headers(r.headers); h.set('X-TM-Offline', '1');
  return new Response(await r.blob(), {status: 200, headers: h});
}
async function trimTiles() {
  const c = await caches.open(TILES); const ks = await c.keys();
  for (let i = 0; i < ks.length - MAX_TILES; i++) await c.delete(ks[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // κομμάτια χάρτη (Esri / OSM): από το κινητό αν υπάρχουν, αλλιώς από το internet και φύλαξέ τα
  if (url.origin !== location.origin) {
    if (!/arcgisonline|arcgis\.com|openstreetmap/.test(url.host)) return;
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      try { const r = await fetch(req); if (r.ok && r.type === 'cors') { c.put(req, r.clone()); if (Math.random() < .02) trimTiles() } return r }
      catch (err) { return new Response('', {status: 504}) }
    }));
    return;
  }

  // δεδομένα: πρώτα από τον υπολογιστή, αλλιώς το τελευταίο αντίγραφο
  if (url.pathname === BASE + 'api/data') {
    e.respondWith((async () => {
      try {
        const r = await fetchT(req, 6000);
        if (r.ok) { const s = await stamp(r); (await caches.open(DATA)).put('/api/data', s.clone()); return s }
        if (r.status === 401) return r;                     // άλλαξε ο κωδικός: να ξαναμπεί
        return (await offlineCopy(DATA, '/api/data')) || r;
      } catch (err) {
        return (await offlineCopy(DATA, '/api/data')) || new Response('{"detail":"offline"}', {status: 503, headers: {'content-type': 'application/json'}});
      }
    })());
    return;
  }
  if (url.pathname.startsWith(BASE + 'api/')) return;            // π.χ. /api/stamp: μόνο από το δίκτυο

  // η σελίδα: πρώτα από τον υπολογιστή (για να παίρνει τις νέες εκδόσεις), αλλιώς από το κινητό
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const r = await fetchT(req, 5000);
        if (r.ok && (url.pathname === BASE || url.pathname === BASE + 'index.html') && !url.search) (await caches.open(SHELL)).put(BASE, r.clone());
        if (r.ok || r.status === 401 || r.status === 429 || url.search) return r;
        // π.χ. 502: ο υπολογιστής ανοιχτός αλλά το TopoManager κλειστό → η σελίδα από το κινητό
        return (await (await caches.open(SHELL)).match(BASE)) || r;
      } catch (err) {
        return (await (await caches.open(SHELL)).match(BASE)) || new Response('Χωρίς σύνδεση', {status: 503});
      }
    })());
    return;
  }
  // ο κώδικας του «Πλήρους ελέγχου»: πρώτα από το δίκτυο (μετά από ενημέρωση να μην τρέχει μία φορά ο παλιός), αλλιώς από το κινητό
  if (/\/vendor\/check_(full|phone)\.js$/.test(url.pathname)) {
    e.respondWith(caches.open(SHELL).then(async c => {
      try { const r = await fetchT(req, 4000); if (r.ok) { c.put(url.pathname, r.clone()); return r } } catch (err) {}
      return (await c.match(url.pathname)) || new Response('', {status: 504});
    }));
    return;
  }
  // τα υπόλοιπα αρχεία της σελίδας: από το κινητό, και ανανέωση στο παρασκήνιο
  e.respondWith(caches.open(SHELL).then(async c => {
    const hit = await c.match(url.pathname);
    const net = fetch(req).then(r => { if (r.ok) c.put(url.pathname, r.clone()); return r }).catch(() => null);
    return hit || (await net) || new Response('', {status: 504});
  }));
});
