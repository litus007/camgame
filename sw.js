/* PopToy - service worker: guarda la web en una memoria cau per poder jugar sense internet.
   Primer prova la xarxa (per tenir sempre l'ultima versio) i, si no n'hi ha, fa servir el que te desat. */
const CACHE = 'poptoy-v2';
const CORE = [
  '/', '/index.html', '/manifest.webmanifest',
  '/css/style.css', '/css/camera.css',
  '/js/main.js', '/js/audio.js', '/js/art.js', '/js/camera.js', '/js/illustrations.js',
  '/js/motion.js', '/js/net.js', '/js/octopus.js', '/js/profile.js', '/js/util.js',
  '/js/online.js', '/js/online-config.js', '/js/descarrega.js',
  '/js/games/index.js', '/js/games/ball.js', '/js/games/bubbles.js', '/js/games/defend.js',
  '/js/games/duel-ball.js', '/js/games/duel-bubbles.js', '/js/games/duel-rope.js', '/js/games/fish.js', '/js/games/mirror.js',
  '/js/games/rhythm.js', '/js/games/scrub.js', '/js/games/sequence.js', '/js/games/soccer.js',
  '/js/games/statue.js', '/js/games/tug.js',
  '/vendor/jsQR.js', '/vendor/qrcode.js',
  '/icons/icon-180.png', '/icons/icon-192.png', '/icons/icon-512.png',
  '/art/ball.webp', '/art/bg-menu.jpg', '/art/bubble.webp', '/art/enemy-crab.webp',
  '/art/enemy-grump.webp', '/art/enemy-jelly.webp', '/art/fish-gold.webp', '/art/fish-silver.webp',
  '/art/logo-poptoy.webp', '/art/note.webp', '/art/pearl.webp', '/art/pop-avatar.webp',
  '/art/pop-cheer.webp', '/art/pop-happy.webp', '/art/pop-sad.webp', '/art/pop-think.webp',
  '/art/pop-wow.webp', '/art/rope-knot.webp', '/art/soccer-ball.webp'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Les senyals del mode TV i la descarrega de l'APK van sempre a la xarxa.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/download/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const home = await cache.match('/index.html');
        if (home) return home;
      }
      throw err;
    }
  })());
});
