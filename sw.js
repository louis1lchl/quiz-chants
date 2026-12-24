/* Service worker : l'appli s'ouvre sans connexion, et les sons écoutés ou téléchargés restent disponibles. */
const SHELL_CACHE = 'chants-shell-v11';
const SOUND_CACHE = 'chants-sons';      // partagé avec la page d'accueil (téléchargements)
const FONT_CACHE = 'chants-polices';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'catalog.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.png',
  'frmap.js', 'oiseaux/', 'oiseaux/index.html', 'oiseaux/data.js', 'amphibiens/', 'amphibiens/index.html', 'amphibiens/data.js', 'amphibiens/criteres.js', 'reptiles/', 'reptiles/index.html', 'reptiles/data.js', 'reptiles/criteres.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('chants-shell-') && k !== SHELL_CACHE).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Sons : d'abord le cache, sinon le réseau (et on garde une copie)
  if (url.origin === location.origin && /\/(sons\/\d{3}\.mp3|photos\/[^/]+\.webp)$/.test(url.pathname)) {
    e.respondWith(caches.open(SOUND_CACHE).then(async c => {
      const hit = await c.match(url.pathname);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.status === 200) c.put(url.pathname, res.clone());
      return res;
    }));
    return;
  }

  // Polices Google : cache d'abord
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); c.put(req, res.clone()); return res; }
      catch (err) { return new Response('', {status: 504}); }
    }));
    return;
  }

  // Pages et fichiers de l'appli : réseau d'abord (pour recevoir les mises à jour), cache sinon
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok && res.status === 200) caches.open(SHELL_CACHE).then(c => c.put(req, res.clone()));
      return res;
    }).catch(async () => {
      const hit = await caches.match(req, {ignoreSearch: true});
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const p = url.pathname;
        const page = p.includes('/oiseaux') ? 'oiseaux/index.html' : p.includes('/amphibiens') ? 'amphibiens/index.html' : 'index.html';
        return caches.match(new URL(page, self.registration.scope).href);
      }
      return new Response('', {status: 504});
    }));
  }
});
