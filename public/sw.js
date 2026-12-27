/* Sim Lab: offline use. Online, files come fresh from the site, all from the same version; offline, the last copy is used. */
const CACHE = 'simlab-1';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'store.js', 'sync.js', 'engine.js', 'evo.js', 'par.js', 'sims.js', 'kingdom.js', 'wild.js', 'lay.js', 'race.js', 'trade.js', 'simedit.js', 'more.js', 'eco.js', 'simhost.js', 'simart.js', 'simui.js', 'plan.js', 'gen.js', 'genui.js', 'guide.js', 'arena.js', 'arenaui.js', 'puzzles.js', 'host.js', 'render.js', 'tools.js', 'recap.js', 'move.js', 'app.js', 'worker.js', 'manifest.webmanifest', 'icon-192.png', 'fonts/chakra-500.woff2', 'fonts/chakra-600.woff2', 'fonts/chakra-700.woff2', 'fonts/plex-400.woff2', 'fonts/plex-500.woff2', 'fonts/plex-600.woff2'].map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('simlab-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (x) { return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? await c.match('index.html') : null) || Response.error(); }
  })());
});
