// Qarz daftar — oflayn qobiq (10.12, audit №7). .exe doim asosiy manzilni ochadi; sayt manzili (DNS) ishlamay qolsa ham sahifa
// shu keshdan ochiladi va kalit (shu manzilning xotirasida) joyida qoladi. Server so'rovlari (Supabase) keshlanmaydi.
// Tartib: avval tarmoq (yangilanish darhol keladi), bo'lmasa — kesh. Faqat shu papkaning GET fayllari.
const KESH = 'qarz-daftar-v16';   // 24.12 kech: ustiga qo'shilganda filial, javobsiz so'rov 20 s, takror yozuvdan himoya
const FAYLLAR = ['./', './index.html', './daftar.mjs', './hisob.mjs', './chek.mjs', './daftar.css', '../vendor/qrcode.mjs'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(KESH).then((c) => c.addAll(FAYLLAR)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('qarz-daftar-') && n !== KESH).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  const ruxsat = FAYLLAR.some((f) => new URL(f, self.registration.scope).pathname === u.pathname) || u.pathname.endsWith('/daftar/');
  if (!ruxsat) return;
  e.respondWith(fetch(r).then((javob) => {
    if (javob.ok) { const n = javob.clone(); caches.open(KESH).then((c) => c.put(r, n)); }
    return javob;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then((k) => k || caches.match(new URL('./index.html', self.registration.scope).href))));
});
