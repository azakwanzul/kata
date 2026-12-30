// Offline support. App files: newest when online, saved copy when not. Data, pictures and fonts: saved once, then reused.
const V = 'kata-v21', DATA = 'kata-data-v4';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/engine.js', 'js/geo.js', 'js/lang.js', 'js/map.js', 'js/memory.js', 'js/push.js', 'js/stage.js', 'js/roots.js', 'js/rating.js', 'js/rating-ui.js', 'js/sound.js', 'js/store.js', 'js/sync.js', 'js/place.js', 'js/pairs.js', 'js/type.js', 'js/sound-es.js', 'js/sound-fr.js', 'js/extra.js', 'js/more.js', 'games/index.js', 'vendor/ts-fsrs.js', 'fonts/ui.woff2', 'fonts/roman.woff2', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kata-') && x !== V && x !== DATA).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/\/(data|img|fonts)\//.test(u.pathname)) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request.url, { cache: 'no-cache' }).then(n => { if (n.ok) { const c = n.clone(); e.waitUntil(caches.open(DATA).then(s => s.put(e.request, c))); } return n; })));
  else e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(n => { if (n.ok) { const c = n.clone(); e.waitUntil(caches.open(V).then(s => s.put(e.request, c))); } return n; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
self.addEventListener('message', e => { if (e.data?.keep) e.waitUntil((async () => { const c = await caches.open(DATA); for (const u of e.data.keep) if (!(await c.match(u))) await c.add(new Request(u, { cache: 'no-cache' })).catch(() => { }); })()); });
