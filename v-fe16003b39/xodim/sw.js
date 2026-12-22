// Xodimlar web paneli — oflayn qobiq (22.12). Avval tarmoq (yangilanish darhol keladi), tarmoq yo'q bo'lsa — kesh.
// Faqat o'z saytimizning panel fayllari (GET); server javoblari va shaxsiy ma'lumot hech qachon keshlanmaydi.
const KESH = 'apteka-xodim-v1';
const BOSH = self.registration.scope;
const ILDIZ = new URL('../', BOSH).pathname;
const mumkin = (url) => {
  const u = new URL(url);
  if (u.origin !== self.location.origin || !u.pathname.startsWith(ILDIZ)) return false;
  return /^(xodim\/|src\/|vendor\/|daftar\/hisob\.mjs$|style\.css$)/.test(u.pathname.slice(ILDIZ.length));
};
const qoy = (url) => caches.open(KESH).then((c) => fetch(url).then((j) => (j.ok ? c.put(url, j) : null))).catch(() => null);

self.addEventListener('install', (e) => { e.waitUntil(qoy(BOSH).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('apteka-xodim-') && n !== KESH).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  const l = e.data && Array.isArray(e.data.kesh) ? e.data.kesh.filter((u) => typeof u === 'string' && mumkin(u)).slice(0, 200) : [];
  e.waitUntil(caches.open(KESH).then((c) => Promise.all(l.map((u) => c.match(u).then((bor) => (bor ? null : qoy(u)))))));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !mumkin(r.url)) return;
  const kalit = r.mode === 'navigate' ? BOSH : r.url;
  e.respondWith(fetch(r).then((j) => {
    if (j.ok && !j.redirected) { const n = j.clone(); e.waitUntil(caches.open(KESH).then((c) => c.put(kalit, n))); }
    return j;
  }).catch((x) => caches.match(kalit).then((k) => { if (k) return k; throw x; })));
});
