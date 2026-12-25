// Qarz daftar (10.12) — aptekadagi kompyuter ekranidagi dastur. Egasi: «qarz daftar kompyuter ekranida chiqishi kerak —
// undirilmagan, muddati o'tgan; daftardagi qarzlarni o'zim kiritaman»; «exe qilamiz, hamma ko'radi».
// Egasi qarorlari (10.12): qarz faqat shu yerda yoziladi va bekor qilinadi (telefonda — faqat ko'rish); «kim berdi» — xodim
// PIN'i (4 raqam, Mini App'da o'zi qo'yadi); telefon ixtiyoriy (24.12: yozilmasa — bergan xodim javob beradi va qatorda ko'rinadi);
// 1 kundan keyin xodim bekor/tahrir qila olmaydi — faqat direktor; yangi qarzga QR — mijoz skaner qilsa bot xabar yuboradi;
// izohlar (ko'tarmadi, va'da — yangi muddat, pulsiz keldi); ustiga qo'shish — istalgan xodim o'z PIN'i bilan (15.12); foiz — direktor Mini App panelida qo'yadi (14.12),
// to'lovni qabul qilgan xodimga. Hamyonlarga va kunlik daftarga yozmaydi. Yozuv o'chirilmaydi — bekor qilinadi.
// Sahifa Cloudflare «apteka»dan (miniapp/daftar/) ochiladi — .exe qobig'i (tools/qarz-daftar/) Edge ilova oynasida ochadi.
// Server: Edge api → /kompyuter/daftar_* (kalit — X-Kalit, direktor Mini App'da oladi).
import * as D from './hisob.mjs';
import { chekEl, chekMatn } from './chek.mjs';

const SUPABASE = 'https://pxhnbtkaghmtnvyimvgd.supabase.co/functions/v1/api/kompyuter/';
const WORKER = 'https://apteka.javohir-abdullayev2025.workers.dev/api/kompyuter/';
const KATTA = 1000000;   // shundan katta summa tekshirishda sariq ogohlantirish bilan
const K = { kalit: 'daftar.kalit', xodim: 'daftar.xodim', filial: 'daftar.filial', kompyuter: 'daftar.kompyuter', eslatma: 'daftar.eslatma',   // bo'lim eslab qolinmaydi (22.12): dastur doim «Qo'ng'iroq»dan ochiladi
 
  chek: 'daftar.chek' };   // 12.12: pul topshirish chekini chiqaradimi (asosiy filial id; bo'sh — chiqarmaydi). Filial tanlanmaydi (egasi)
const CHEK_DAVR = 30000;   // zaxira: kutib turadigan so'rov zanjiri uzilsa (yoki eski Edge) — shu oraliqda qayta so'raladi
const CHEK_KUT = 25;       // 16.12: server chekni shuncha soniyagacha kutib turadi (chek paydo bo'lsa ~1 s da qaytadi)
export const VERSIYA = 'v17';   // sahifa versiyasi = sw.js KESH oxiri (test tekshiradi)
const EXE = 'http://127.0.0.1:47219';   // QarzDaftar.exe 1.5 chek xizmati (faqat shu kompyuter ichida)

export function ishgaTushir({ fetchFn = (...a) => fetch(...a), saqla = window.localStorage, ildiz = document.getElementById('ilova'), soat = () => Date.now(),
  qrChiz = null, exeFetch } = {}) {
  const doc = ildiz.ownerDocument;
  const win = doc.defaultView;
  // 12.12 (exe 1.5): chekni QarzDaftar.exe o'zi chiqaradi — shu kompyuterning ichki manzili (tashqariga chiqmaydi).
  const exeSor = exeFetch !== undefined ? exeFetch : (typeof win.fetch === 'function' ? (...a) => win.fetch(...a) : null);
  const ol = (k) => { try { return saqla.getItem(k) || ''; } catch { return ''; } };
  const yoz = (k, v) => { try { if (v) saqla.setItem(k, v); else saqla.removeItem(k); } catch { /* xotira yopiq */ } };

  const h = (tag, at = {}, ...bola) => {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(at || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'class') e.className = v;
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const b of bola.flat()) if (b != null && b !== false) e.append(b instanceof win.Node ? b : String(b));
    return e;
  };

  // Apple uslubi (10.12): SVG ikonkalar va harakat. Harakat faqat «kamroq harakat» o'chiq brauzerda (jsdom'da — yo'q).
  const IKON = { yangi: ['M20 11a8 8 0 1 0-2.34 5.66', 'M20 4v7h-7'], sozla: ['M4 6h9', 'M17 6h3', 'M4 12h3', 'M11 12h9', 'M4 18h11', 'M19 18h1',
    'M15 4v4', 'M9 10v4', 'M17 16v4'], tel: ['M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z'], orqa: ['M19 12H5', 'm11 6-6 6 6 6'], pul: ['M4 6h16v12H4z', 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'], vaqt: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7v5l3 2'], ong: ['m9 5 7 7-7 7'],
    yop: ['M6 6l12 12', 'M18 6 6 18'], qosh: ['M12 5v14', 'M5 12h14'] };
  const ikon = (nom) => {
    const NS = 'http://www.w3.org/2000/svg';
    const s = doc.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ikon'); s.setAttribute('aria-hidden', 'true');
    for (const d of IKON[nom]) { const p = doc.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }
    return s;
  };
  const harakat = () => !!(win.matchMedia && !win.matchMedia('(prefers-reduced-motion: reduce)').matches && win.requestAnimationFrame);

  // kalitBuzuq — server kalitni rad etdi: avtomatik so'rovlar to'xtaydi (audit 10.12 №1 — eski kalit bilan takror 401 IP blokiga
  // olib kelib, kengaytma va nakladnoyni ham to'xtatardi), yangi kalit saqlanguncha.
  const S = { malumot: null, qarzlar: [], bolim: 'bugun', davr: 'hafta', filial: '', kim: '', tartib: '', qidiruv: '', xato: '', yuklanmoqda: false, yangilandi: 0, oyna: null, kalitBuzuq: false,
    kirish: true, chekBand: false, chekXato: '', chekOxirgi: null };
  const sorovId = () => (win.crypto && win.crypto.randomUUID ? win.crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

  // So'rov: avval to'g'ridan Supabase, tarmoq xatosida — Cloudflare o'tkazgichi orqali (DNS muammosi, 06.11).
  class KalitXato extends Error {}
  async function sor(amal, body = {}, { signal } = {}) {
    const kalit = ol(K.kalit);
    if (!kalit) throw new KalitXato('Kalit kiritilmagan');
    const sarlavha = { 'content-type': 'application/json', 'x-kalit': kalit };
    const nom = ol(K.kompyuter);
    if (nom) sarlavha['x-kompyuter'] = encodeURIComponent(nom);
    let r, j = null, osildi = false;   // osildi — javobsiz uzilgan yo'l: so'rov serverga yetgan bo'lishi mumkin
    for (const asos of [SUPABASE, WORKER]) {
      // 24.12: javob umuman kelmasa (internet «osilib» qolsa) — 20 soniyadan keyin ikkinchi yo'l; oyna abadiy «band» bo'lib qolmasin.
      const AC = win.AbortController || globalThis.AbortController;
      const ctl = !signal && AC ? new AC() : null;
      const tm = ctl ? setTimeout(() => ctl.abort(), 20000) : null;
      const s = signal || (ctl && ctl.signal);
      try {
        const x = await fetchFn(asos + amal, { method: 'POST', headers: sarlavha, body: JSON.stringify(body), ...(s ? { signal: s } : {}) });
        try { j = await x.json(); } catch (e) { if (s && s.aborted) throw e; j = null; }
        r = x;
        break;
      } catch { if (ctl && ctl.signal.aborted) osildi = true; if (signal && signal.aborted) break; /* keyingisi */ } finally { if (tm) clearTimeout(tm); }
    }
    if (!r) throw new Error('Internetga ulanib bo\'lmadi — aloqani tekshiring');
    if (r.status === 401) { S.kalitBuzuq = true; throw new KalitXato((j && j.xato) || 'Kalit noto\'g\'ri'); }
    if (r.status !== 200 || !j) throw Object.assign(new Error((j && j.xato) || 'Serverda xato (' + r.status + ') — birozdan keyin qayta urinib ko\'ring'), { javob: !!(j && j.xato) && r.status < 500 && !osildi });   // javob — server rad etdi (yozilmagani aniq)
    return j.natija;
  }

  const filialNom = () => Object.fromEntries(((S.malumot && S.malumot.filiallar) || []).map((f) => [f.id, f.nom]));
  const xodimNom = () => Object.fromEntries(((S.malumot && S.malumot.xodimlar) || []).map((x) => [x.id, x.ism]));
  const xodimlar = () => (S.malumot && S.malumot.xodimlar) || [];
  const bugun = () => (S.malumot && S.malumot.bugun) || new Date(soat() + 5 * 3600000).toISOString().slice(0, 10);
  const topQarz = (id) => S.qarzlar.find((x) => x.id === id);

  // 24.12: yuklash ketayotganda yana so'ralsa (masalan to'lov saqlangach) — tugagach yana bir marta, ekranda eski qoldiq qolmasin.
  let yukJoriy = null, yukKeyin = null;
  function yukla(o) {
    if (!yukJoriy) { yukJoriy = yuklaBir(o).finally(() => { yukJoriy = null; }); return yukJoriy; }
    if (!yukKeyin) yukKeyin = yukJoriy.then(() => { yukKeyin = null; return yukla({ jim: true }); });
    return yukKeyin;
  }
  async function yuklaBir({ jim = false } = {}) {
    if (jim && S.kalitBuzuq) return;   // avtomatik yangilash — buzuq kalit bilan yuborilmaydi
    S.yuklanmoqda = true;
    if (!jim) chiz();
    try {
      S.malumot = await sor('daftar_royxat');
      S.qarzlar = (S.malumot.qarzlar || []).map((q) => D.qarzHolat(q, S.malumot.bugun));
      S.xato = '';
      S.yangilandi = soat();
      eslat();
    } catch (e) {
      if (e instanceof KalitXato) { S.yuklanmoqda = false; kalitOyna(e.message); return; }
      S.xato = e.message;
    }
    S.yuklanmoqda = false;
    if (!(jim && S.filtrOchiq)) chiz();   // 22.12 audit: tanlanayotgan filtr ro'yxati fondagi yangilashda yopilib qolmasin
    if (S.oyna && S.oyna.yangila && !S.oyna.band) S.oyna.yangila();
  }

  // Ertalabki eslatma (Windows bildirishnomasi) — kuniga bir marta, ruxsat berilgan bo'lsa.
  function eslat() {
    const N = win.Notification;
    if (!N || N.permission !== 'granted') return;
    const x = D.xulosa(S.qarzlar, bugun());
    if (!x.otganSoni && !x.bugunSoni) return;
    if (ol(K.eslatma) === bugun()) return;
    yoz(K.eslatma, bugun());
    try {
      new N('Qarz daftar', { body: [x.bugunSoni ? 'Bugun ' + x.bugunSoni + ' ta qarz muddati keldi' : '', x.otganSoni ? x.otganSoni + ' ta qarz muddati o\'tgan' : ''].filter(Boolean).join(', ') });
    } catch { /* bildirishnoma ochilmadi */ }
  }

  // Oyna sarlavhasi va ikonkasi: muddati o'tganlar soni (vazifalar panelida ko'rinadi).
  function belgi(n) {
    doc.title = (n ? '(' + n + ') ' : '') + 'Qarz daftar';
    if (S.belgiSon === n) return;
    S.belgiSon = n;
    let c, g;
    try { c = doc.createElement('canvas'); c.width = c.height = 64; g = typeof win.HTMLCanvasElement.prototype.getContext === 'function' && !/jsdom/i.test(win.navigator.userAgent) ? c.getContext('2d') : null; } catch { return; }
    if (!g) return;
    g.fillStyle = '#0B7A6B'; g.beginPath(); g.roundRect ? g.roundRect(4, 4, 56, 56, 12) : g.rect(4, 4, 56, 56); g.fill();
    g.fillStyle = '#fff'; g.fillRect(18, 16, 28, 34);
    g.fillStyle = '#0B7A6B'; for (const y of [24, 32, 40]) g.fillRect(22, y, 20, 3);
    if (n) {
      g.fillStyle = '#D70015'; g.beginPath(); g.arc(46, 18, 17, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 22px Segoe UI, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(n > 99 ? '99' : String(n), 46, 19);
    }
    let l = doc.querySelector('link[rel="icon"]');
    if (!l) { l = doc.createElement('link'); l.rel = 'icon'; doc.head.append(l); }
    try { l.href = c.toDataURL('image/png'); } catch { /* */ }
  }

  // Filial/xodim filtri (22.12). Qidiruvga ta'sir qilmaydi — aks holda «topilmadi» deb, xodim «daftarda yo'q» deb o'ylardi.
  const filialMos = (q) => !S.filial || (S.filial === '-' ? !q.filialId : q.filialId === S.filial);
  const filtrli = () => S.qarzlar.filter((q) => filialMos(q) && (!S.kim || q.xodimId === S.kim));
  const berilgan = (dan) => D.berilganlar(S.qarzlar.filter(filialMos), dan).filter((y) => !S.kim || y.xodimId === S.kim);
  const tolovlar = (dan) => D.tolovlar(S.qarzlar, dan).filter((y) => !S.kim || y.xodimId === S.kim);
  const BOSHQA = ['boshqa', 'ochiq', 'eski', 'telsiz', 'yopiq'];   // «Boshqa» ichidagi bo'limlar
  // Bo'lim almashsa filtr va tartib tozalanadi — ko'rinmay qolgan filtr ro'yxatni yashirmasin.
  const bolimga = (id) => { S.kirish = S.bolim !== id; S.bolim = id; S.qidiruv = ''; S.filial = ''; S.kim = ''; S.tartib = ''; chiz(); if (win.scrollY) win.scrollTo(0, 0); };
  // Ekrandagi ro'yxat (Excel ham aynan shuni oladi — audit 10.12).
  const korinadigan = () => {
    if (S.qidiruv.trim()) {
      const t = D.qidir(S.qarzlar, S.qidiruv);
      // 14.12 audit: qidiruv to'lab bo'lgan mijozni ham topadi (oldin «Topilmadi» deb, xodim «daftarda yo'q» deb o'ylardi).
      return S.bolim === 'yopiq' ? D.boLim(t, 'yopiq') : [...D.boLim(t, 'ochiq'), ...D.boLim(t, 'yopiq')];
    }
    if (S.bolim === 'bugun') return D.qongiroqlar(filtrli(), bugun()).map((x) => x.q);
    if (S.bolim === 'yangi') return [...new Set(berilgan(D.davrBoshi(bugun(), S.davr)).map((y) => y.q))];
    if (S.bolim === 'tolov') return [...new Set(tolovlar(D.davrBoshi(bugun(), S.davr)).map((y) => y.q))];
    if (S.bolim === 'boshqa') return D.boLim(S.qarzlar, 'ochiq');
    return D.tartibla(D.boLim(filtrli(), S.bolim), S.tartib);
  };

  // 14.12 audit (WCAG 2.4.3): fokus kaliti — sahifa qayta chizilganda yoki oyna yopilganda fokus shu elementga qaytadi.
  const fokusKalit = (el) => { const k = el && el.closest && ildiz.contains(el) ? el.closest('[data-k]') : null; return k ? k.getAttribute('data-k') : null; };
  const fokusQayt = (k) => { const el = k && ildiz.querySelector('[data-k="' + k + '"]'); if (el && doc.activeElement !== el) el.focus(); };

  // ——— Asosiy ekran ———
  function chiz() {
    const fk = S.oyna ? null : fokusKalit(doc.activeElement);
    // Audit 10.12 №4: fondagi yangilashda qidiruv maydonidagi kursor yo'qolmasin.
    const a = doc.activeElement;
    const qidiruvdaEdi = a && a.classList && a.classList.contains('qidiruv') ? [a.selectionStart, a.selectionEnd] : null;
    belgi(D.xulosa(S.qarzlar, bugun()).otganSoni);
    const dan = D.davrBoshi(bugun(), S.davr);
    const soni = { bugun: D.qongiroqlar(S.qarzlar, bugun()).filter((x) => !x.qilindi).length, yangi: D.berilganlar(S.qarzlar, dan).length, tolov: D.tolovlar(S.qarzlar, dan).length };
    const bolimTugma = (id, nom) => { const ha = !S.qidiruv && (S.bolim === id || (id === 'boshqa' && BOSHQA.includes(S.bolim)));
      return h('button', { class: 'bolim' + (ha ? ' faol' : ''), type: 'button', 'data-k': 'b-' + id, 'aria-pressed': String(ha), onclick: () => bolimga(id) },
        nom, soni[id] != null && S.malumot ? h('span', { class: 'son' }, String(soni[id])) : null); };
    const qidiruv = h('input', { class: 'qidiruv', type: 'search', placeholder: 'Ism yoki telefonning oxirgi 4 raqami', title: 'Qidirish (Ctrl+K)', value: S.qidiruv,
      'aria-label': 'Qidirish: ism, telefon yoki uning oxirgi 4 raqami', 'aria-describedby': 'qidiruv-natija' });
    const mazmun = h('div', { class: 'mazmun' });
    // 15.12: qidiruvda nechta topilgani (ekran o'quvchi ham aytadi).
    const natijaSoni = h('div', { class: 'qidiruv-natija', id: 'qidiruv-natija', role: 'status', 'aria-live': 'polite' });
    const nav = h('nav', { class: 'bolimlar', 'aria-label': 'Bo\'limlar' },
      bolimTugma('bugun', 'Qo\'ng\'iroq'), bolimTugma('yangi', 'Berilgan'), bolimTugma('tolov', 'To\'lovlar'), bolimTugma('boshqa', 'Boshqa'));
    const royxatChiz = () => {
      const qidir = !!S.qidiruv.trim();
      const r = korinadigan();
      mazmun.replaceChildren(...(!S.malumot ? [h('div', { class: 'quti' }, h('div', { class: 'bosh' }, S.yuklanmoqda ? 'Yuklanmoqda…' : ''))]
        : qidir ? [royxatKor(r, true)] : S.bolim === 'bugun' ? [boshKor(), h('div', { class: 'ikki-qism' }, qongiroqKor(), yonKor())] : S.bolim === 'yangi' ? yangiKor() : S.bolim === 'tolov' ? tolovKor()
          : S.bolim === 'boshqa' ? boshqaKor() : [boshqaTepa(), royxatKor(r, false)]));
      natijaSoni.textContent = qidir && r.length ? r.length + ' ta topildi' : '';
      nav.classList.toggle('qidiruvda', qidir);
    };
    qidiruv.addEventListener('input', () => { S.qidiruv = qidiruv.value; royxatChiz(); });
    royxatChiz();

    ildiz.replaceChildren(...[
      h('header', { class: 'tepa' },
        h('h1', {}, 'Qarz daftar'), qidiruv,
        h('div', { class: 'tugmalar' },
          h('button', { class: 'oddiy' + (S.yuklanmoqda ? ' aylan' : ''), type: 'button', title: 'Yangilash (F5)', 'aria-label': 'Yangilash', 'data-k': 'yangila', 'aria-busy': S.yuklanmoqda ? 'true' : null, onclick: () => yukla() }, ikon('yangi')),
          h('button', { class: 'oddiy', type: 'button', title: 'Sozlamalar', 'aria-label': 'Sozlamalar', 'data-k': 'sozla', onclick: sozlamaOyna }, ikon('sozla')),
          S.bolim === 'bugun' ? null : h('button', { class: 'asosiy', type: 'button', title: 'Qarz yozish (F2)', 'aria-label': 'Qarz yozish', 'aria-keyshortcuts': 'F2', 'data-k': 'yoz', onclick: () => qarzOyna(null) }, ikon('qosh'), h('span', { class: 'tugma-matn' }, 'Qarz yozish')))),
      S.xato ? h('div', { class: 'xabar xato', role: 'alert' }, S.xato, ' ', h('button', { class: 'havola', type: 'button', onclick: () => yukla() }, 'Qayta urinish')) : null,
      S.kalitBuzuq ? h('div', { class: 'xabar xato', role: 'alert' }, 'Kalit ishlamayapti — yangi kalit qo\'ying. ', h('button', { class: 'havola', type: 'button', onclick: () => kalitOyna('') }, 'Kalit qo\'yish')) : null,
      nav,
      natijaSoni,
      mazmun,
      h('footer', { class: 'past' },
        h('button', { class: 'havola', type: 'button', onclick: excel }, 'Ro\'yxatni Excel\'ga olish'),
        h('span', {}, S.yangilandi ? 'Yangilandi: ' + new Date(S.yangilandi).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : ''))].filter(Boolean));
    if (S.kirish && S.malumot) {   // birinchi yuklash va bo'lim almashganda; fondagi har daqiqalik yangilashda — yo'q
      S.kirish = false;
      if (harakat()) mazmun.classList.add('kirish');
    }
    if (qidiruvdaEdi && !S.oyna) { qidiruv.focus(); try { qidiruv.setSelectionRange(qidiruvdaEdi[0], qidiruvdaEdi[1]); } catch { /* */ } }
    else if (fk) fokusQayt(fk);
    ildiz.inert = !!S.oyna;
  }

  // Ishdan ketgan xodim ro'yxatda yo'q — kompyuter nomi xodim nomidek chiqib qolmasin.
  const kimNom = (id, zaxira) => xodimNom()[id] || (id ? 'Sobiq xodim' : zaxira || '—');
  const boshMatn = (qalin, matn) => h('div', { class: 'bosh' }, h('b', {}, qalin), matn ? h('div', {}, matn) : null);

  const tugma = (sinf, nom, ik, fn, at = {}) => h('button', { class: sinf, type: 'button', onclick: fn, ...at }, ik ? ikon(ik) : null, h('span', {}, nom));
  // Kun: «Bugun 10:37», «20-oktabr 16:10» (soat — yozuv o'sha kuni kiritilgan bo'lsa).
  const vaqtKor = (kun, ts) => [kun === bugun() || kun === D.kunQosh(bugun(), -1) ? D.kunQisqa(kun, bugun()) : D.kunSoz(kun, bugun()).split(',')[0], D.soatKor(ts, kun)].filter(Boolean).join(' ');
  const kunNomi = (k) => { const b = bugun(); return k === b || k === D.kunQosh(b, -1) ? D.kunQisqa(k, b) + ', ' + D.kunNom(k) : D.kunSoz(k, b); };
  const tanlov = (nom, k, qatorlar, hammasi = 'Hamma ' + nom.toLowerCase()) => {
    const s = h('select', { class: 'filtr' + (S[k] ? ' faol' : ''), 'aria-label': nom, 'data-k': 'f-' + k }, h('option', { value: '' }, hammasi), qatorlar.map(([v, m]) => h('option', { value: v }, m)));
    s.value = S[k];
    s.addEventListener('pointerdown', () => { S.filtrOchiq = true; });
    s.addEventListener('blur', () => { S.filtrOchiq = false; });
    s.addEventListener('change', () => { S.filtrOchiq = false; S[k] = s.value; chiz(); });
    return s;
  };
  const xodimTanlov = () => tanlov('Xodim', 'kim', [...xodimlar().map((x) => [x.id, x.ism]), ...(S.kim && !xodimNom()[S.kim] ? [[S.kim, 'Sobiq xodim']] : [])]);
  const davrQator = () => { const d = (id, nom) => h('button', { class: 'chip' + (S.davr === id ? ' faol' : ''), type: 'button', 'data-k': 'd-' + id, 'aria-pressed': String(S.davr === id), onclick: () => { S.davr = id; chiz(); } }, nom);
    return h('div', { class: 'davr-qator' }, h('div', { class: 'chiplar', role: 'group', 'aria-label': 'Davr' }, d('bugun', 'Bugun'), d('hafta', 'Shu hafta'), d('oy', 'Shu oy')), xodimTanlov()); };
  const davrNomi = () => ({ bugun: 'Bugun', hafta: 'Shu hafta', oy: 'Shu oy' }[S.davr]);
  const hisobQuti = (nom, n, qismlar) => h('div', { class: 'quti hisob' }, h('div', { class: 'hisob-bosh' }, h('small', {}, nom), h('div', { class: 'katta-son' }, D.som(n) + ' so\'m')),
    h('div', { class: 'hisob-qism' }, qismlar.map(([m, s, sinf]) => h('div', {}, h('small', {}, m), h('b', { class: sinf || null }, D.som(s))))));

  // Bosh ekran tepasi: hamma qarz, bugungi hisob va ikki asosiy amal.
  function boshKor() {
    const b = bugun(), x = D.xulosa(S.qarzlar, b);
    return h('div', { class: 'bosh-tepa' },
      hisobQuti('Hamma qarz, ' + x.ochiqSoni + ' ta', x.jami, [['Bugun berildi', D.berilganlar(S.qarzlar, b).reduce((a, y) => a + y.summa, 0)], ['Bugun qaytdi', D.qaytgan(S.qarzlar, b), 'yashil']]),
      h('div', { class: 'ikki-amal' }, tugma('asosiy', 'Qarz yozish', 'qosh', () => qarzOyna(null), { title: 'Qarz yozish (F2)', 'aria-keyshortcuts': 'F2', 'data-k': 'yoz' }),
        tugma('ikkilamchi', 'To\'lov olish', 'pul', () => tolovTanla(), { title: 'To\'lov olish (F4)', 'aria-keyshortcuts': 'F4', 'data-k': 'tol' })));
  }

  // Bitta qarz qatori: ism — summa, holati — telefon, oxirgi gap. Hammasi bitta tugma (mijoz sahifasini ochadi).
  function qator(q, { qilindi = false } = {}) {
    const iz = D.oxirgiIzoh(q);
    const tel = q.tel || (q.tellar || [])[0];
    return h('button', { class: 'b-qator qator h-' + q.holat + (qilindi ? ' qilindi' : '') + (S.yorit === q.id ? ' yoritilgan' : ''), type: 'button', 'data-k': 'q-' + q.id, onclick: () => tafsilotOyna(q.id) },
      h('b', { class: 'b-ism' }, q.ism, q.foiz ? h('span', { class: 'foiz-belgi', title: 'Undirgan xodimga foiz' }, q.foiz + '%') : null),
      h('b', { class: 'b-pul' }, D.som(q.holat === 'bekor' ? q.summa : q.qoldiq)),
      h('span', { class: 'b-kim hl' }, D.holatKor(q)), h('span', { class: 'b-jami' }, tel ? D.telKor(tel).replace('+998 ', '') : telsizMatn(q)),
      iz ? h('span', { class: 'b-izoh oxirgi' }, D.izohMatn(iz, bugun())) : null);
  }
  // 24.12 (egasi): telefonsiz qarzda telefon o'rnida — bergan xodim (u javob beradi). Eski daftar qarzini direktor kiritgan — u bergan emas.
  const telsizMatn = (q) => (q.eski ? 'telefoni yo\'q' : kimNom(q.xodimId, q.kompyuter) + ' bergan');
  const filtrBor = () => !!(S.filial || S.kim);

  // «Boshqa»: qolgan ro'yxatlar — bittadan qator, soni va summasi bilan.
  const BOSHQA_NOM = { ochiq: ['Hamma qarzlar', 'to\'lanmagan hamma qarz'], eski: ['Eski qarzlar', 'muddati 90 kundan ko\'p o\'tgan'], telsiz: ['Telefoni yo\'q', 'telefon raqami yozilmagan'], yopiq: ['Yopilgan', 'to\'lab bo\'lgan va bekor qilingan'] };
  function boshqaKor() {
    return [h('div', { class: 'quti berilgan' }, Object.entries(BOSHQA_NOM).map(([id, [nom, izoh]]) => { const r = D.boLim(S.qarzlar, id);
      return h('button', { class: 'b-qator', type: 'button', 'data-k': 'x-' + id, onclick: () => bolimga(id) }, h('b', { class: 'b-ism' }, nom), h('b', { class: 'b-pul' }, r.length + ' ta'),
        h('span', { class: 'b-kim' }, izoh), h('span', { class: 'b-jami' }, id === 'yopiq' ? '' : D.som(r.reduce((a, q) => a + q.qoldiq, 0)) + ' so\'m')); }))];
  }
  const boshqaTepa = () => h('div', { class: 'boshqa-tepa' }, h('button', { class: 'havola', type: 'button', 'data-k': 'orqa', title: 'Orqaga (Esc)', onclick: () => bolimga('boshqa') }, ikon('orqa'), h('span', {}, (BOSHQA_NOM[S.bolim] || [''])[0])),
    h('div', { class: 'filtrlar' }, tanlov('Filial', 'filial', [...filiallar().map((x) => [x.id, x.nom]), ...(S.filial === '-' || S.qarzlar.some((q) => !q.filialId) ? [['-', 'Filial yozilmagan']] : [])]), xodimTanlov(),
      S.bolim === 'yopiq' ? null : tanlov('Tartib', 'tartib', [['summa', 'Katta qarz'], ['ism', 'Alifbo']], 'Kechikkan')));

  function royxatKor(r, qidir) {
    if (r.length) return h('div', { class: 'quti royxat' }, ...r.map((q) => qator(q)), S.bolim === 'yopiq' && !qidir ? null
      : h('div', { class: 'jami' }, r.length + ' ta qarz', h('b', {}, 'Jami ' + D.som(r.reduce((a, q) => a + (q.bekor ? 0 : q.qoldiq), 0)) + ' so\'m')));
    return h('div', { class: 'quti' }, qidir ? boshMatn('«' + S.qidiruv.trim() + '» bo\'yicha topilmadi.', 'Ismning bir qismini (lotin yoki kirillda) yoki telefonning oxirgi 4 raqamini yozib ko\'ring. To\'lab bo\'lgan qarzlar ham qidiriladi.')
      : S.qarzlar.length === 0 ? boshMatn('Daftar bo\'sh.', '«+ Qarz yozish» tugmasi bilan qarz yozing. Qog\'oz daftardagi eski qarzlarni direktor Sozlamalardan kiritadi.')
        : boshMatn(S.bolim === 'telsiz' ? 'Hamma qarzda telefon bor.' : S.bolim === 'eski' ? '90 kundan oshgan qarz yo\'q.' : 'Bu bo\'limda qarz yo\'q.', filtrBor() ? 'Filial yoki xodim tanlangan — hammasini ko\'rish uchun «hammasi»ga qaytaring.' : ''));
  }

  // «Bugun qo'ng'iroq»: gaplashilmaganlar tepada, bugun gaplashilganlari — pastda alohida.
  function qongiroqKor() {
    const r = D.qongiroqlar(S.qarzlar, bugun());
    const kut = r.filter((x) => !x.qilindi), bol = r.filter((x) => x.qilindi);
    return h('div', { class: 'quti royxat' },
      ...kut.map((x) => qator(x.q)),
      kut.length ? null : S.qarzlar.length ? boshMatn('Bugun qo\'ng\'iroq qilinadigan qarz qolmadi.', 'Muddati 90 kundan oshganlar — «Boshqa» → «Eski qarzlar»da.')
        : boshMatn('Daftar bo\'sh.', '«+ Qarz yozish» tugmasi bilan qarz yozing.'),
      bol.length ? h('div', { class: 'ajratgich' }, 'Bugun gaplashilgan') : null,
      ...bol.map((x) => qator(x.q, { qilindi: true })));
  }

  // Keng oynada o'ng tomonda: oxirgi berilgan qarzlar (tor oynada — «Berilgan» bo'limi yetadi).
  function yonKor() {
    const oxirgi = D.berilganlar(S.qarzlar).slice(0, 5);
    return h('aside', { class: 'quti yon', 'aria-label': 'Oxirgi berilgan qarzlar' }, h('h2', {}, 'Oxirgi berilgan qarzlar'),
      oxirgi.length ? null : h('div', { class: 'kichik' }, 'Hali yangi qarz yozilmagan.'),
      ...oxirgi.map((y) => h('button', { class: 'oxirgi-qarz', type: 'button', 'data-k': 'o-' + y.q.id + '-' + y.ts, onclick: () => tafsilotOyna(y.q.id) },
        h('b', {}, D.som(y.summa)), h('span', {}, y.q.ism), h('small', {}, vaqtKor(y.kun, y.ts) + ', ' + kimNom(y.xodimId, y.q.kompyuter) + ' berdi'))));
  }

  // «To'lovlar» (22.12): kim to'ladi, naqd yoki karta, qaysi xodim qabul qildi, yana qancha qarzi bor.
  const USUL = { naqd: 'Naqd', karta: 'Karta', '': 'Belgilanmagan' };
  function tolovKor() {
    const r = tolovlar(D.davrBoshi(bugun(), S.davr)), u = D.usulBoyicha(r);
    return [davrQator(),
      r.length ? hisobQuti(davrNomi() + ' qaytgan pul, ' + r.length + ' ta to\'lov', r.reduce((a, y) => a + y.summa, 0), [['Naqd', u.naqd], ['Karta', u.karta], ...(u.yoq ? [['Belgilanmagan', u.yoq]] : [])]) : null,
      h('div', { class: 'quti berilgan' }, r.length ? D.kunBoyicha(r).map((g) => [h('div', { class: 'b-kun' }, h('span', {}, kunNomi(g.kun)), h('span', {}, D.som(g.summa))), ...g.r.map((y) => { const soat = D.soatKor(y.ts, y.kun);
        return h('button', { class: 'b-qator', type: 'button', 'data-k': 't-' + y.id, onclick: () => tafsilotOyna(y.q.id) }, h('b', { class: 'b-ism' }, y.q.ism), h('b', { class: 'b-pul' }, D.som(y.summa)),
          h('span', { class: 'b-kim' }, h('i', { class: 'usul ' + (y.usul || 'yoq') }, USUL[y.usul]), ' ' + (soat ? soat + ', ' : '') + kimNom(y.xodimId, y.q.kompyuter) + ' qabul qildi'),
          h('span', { class: 'b-jami' + (y.q.bekor || y.q.qoldiq > 0 ? '' : ' yashil') }, y.q.bekor ? 'qarz bekor qilingan' : y.q.qoldiq > 0 ? 'hozir qarzi ' + D.som(y.q.qoldiq) : 'qarzi tugagan')); })]).flat()
        : boshMatn(davrNomi() + ' to\'lov bo\'lmagan.', S.kim ? 'Bitta xodim tanlangan.' : 'Mijoz pul olib kelsa — bosh ekranda «To\'lov olish».'))].filter(Boolean);
  }

  // «Yangi berilgan» (22.12, egasi: tor oynada «g'alati turibdi», xodim kartochkalari kerak emas): kunlar bo'yicha; har qatorda — kimga, qancha,
  // soat, kim berdi, nima; mijozning hamma qarzi va qachon qaytarishi. Bitta xodimniki kerak bo'lsa — tepadagi «Xodim» filtri.
  function yangiKor() {
    const b = bugun();
    const r = berilgan(D.davrBoshi(b, S.davr));
    const nomi = davrNomi();
    const muddat = ({ q }) => (q.holat === 'yopildi' ? ['Qarzini to\'lagan', 'yashil'] : q.holat === 'otgan' ? ['Qaytarish muddati ' + -q.kun + ' kun o\'tgan', 'qizil']
      : q.holat === 'bugun' ? ['Bugun qaytaradi', ''] : q.muddat ? [D.kunSoz(q.muddat, b) + ' kuni qaytaradi', ''] : ['Qaytarish kuni yozilmagan', '']);
    const satr = (y) => {
      const jami = y.q.qoldiq;
      const [m, sinf] = muddat(y);
      const soat = D.soatKor(y.ts, y.kun);
      return h('button', { class: 'b-qator' + (S.yorit === y.q.id ? ' yoritilgan' : ''), type: 'button', 'data-k': 'y-' + y.q.id + '-' + y.ts, onclick: () => tafsilotOyna(y.q.id) },
        h('b', { class: 'b-ism' }, y.q.ism), h('b', { class: 'b-pul' }, D.som(y.summa)),
        h('span', { class: 'b-kim' }, (soat ? soat + ', ' : '') + kimNom(y.xodimId, y.q.kompyuter) + ' berdi', y.matn ? [': ', h('span', {}, y.matn)] : null),
        h('span', { class: 'b-jami' }, jami > y.summa ? 'hozir qarzi ' + D.som(jami) : ''),
        h('span', { class: 'b-muddat' + (sinf ? ' ' + sinf : '') }, m));
    };
    return [davrQator(),
      r.length ? h('div', { class: 'quti hisob' }, h('div', { class: 'hisob-bosh' }, h('small', {}, nomi + ' ' + r.length + ' ta qarz berildi'), h('div', { class: 'katta-son' }, D.som(r.reduce((a, y) => a + y.summa, 0)) + ' so\'m'))) : null,
      h('div', { class: 'quti berilgan' }, r.length ? D.kunBoyicha(r).map((g) => [h('div', { class: 'b-kun' }, h('span', {}, kunNomi(g.kun)), h('span', {}, D.som(g.summa))), ...g.r.map(satr)]).flat()
        : boshMatn(nomi + ' qarz berilmagan.', filtrBor() ? 'Filial yoki xodim tanlangan.' : ''))].filter(Boolean);
  }

  // ——— Oynalar (modal) ———
  // sahifa — butun oynani egallaydi (mijoz, tarix). ozi — shu oynani qayta ochadi: undan ochilgan forma yopilsa, unga qaytiladi; orqa — «Orqaga» boshqa joyga; tepada «Orqaga»; tepaQosh — sarlavha yonidagi telefon.
  function oyna(sarlavha, ichi, { yangila, sahifa = false, tepaQosh = null, ozi = null, orqa } = {}) {
    // Bir oynadan boshqasiga (yoki hali so'nayotgan oyna bo'lsa) — varaq qayta chiqmaydi, faqat ichi almashadi;
    // so'nayotgan fon darhol olinadi (ikki qora fon ustma-ust tushmasin).
    const ketayotgan = [...doc.querySelectorAll('.fon.ketmoqda')];
    const almash = !!S.oyna || ketayotgan.length > 0;
    ketayotgan.forEach((f) => f.remove());
    const qayt = S.oyna ? S.oyna.qayt : fokusKalit(doc.activeElement);
    const qaytish = orqa !== undefined ? orqa : sahifa || !S.oyna ? null : S.oyna.ozi || S.oyna.orqa;
    yop(true, true);
    const quti = h('div', { class: 'oyna' + (sahifa ? ' sahifa' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': sarlavha });
    const fon = h('div', { class: 'fon' + (sahifa ? ' sahifa-fon' : '') + (almash ? ' almash' : ''), onclick: (e) => { if (e.target === fon && !sahifa) yop(); } }, quti);
    const tuz = () => quti.replaceChildren(sahifa ? h('div', { class: 'sahifa-tepa' }, h('button', { class: 'havola orqaga', type: 'button', title: 'Orqaga (Esc)', onclick: () => yop() }, ikon('orqa'), 'Orqaga'),
      h('div', { class: 'sahifa-nom' }, h('h2', {}, sarlavha), ...(tepaQosh ? tepaQosh() : [])))
      : h('div', { class: 'oyna-tepa' }, h('h2', {}, sarlavha), h('button', { class: 'yopish', type: 'button', 'aria-label': 'Yopish', title: 'Yopish (Esc)', onclick: () => yop() }, ikon('yop'))), ...[].concat(ichi()).filter((x) => x != null && x !== false));
    tuz();
    doc.body.append(fon);
    const o = { fon, band: false, qayt, ozi, orqa: qaytish, yangila: yangila ? () => { if (yangila() !== false) tuz(); } : null };
    S.oyna = o;
    ildiz.inert = true;   // 14.12 audit (WCAG 2.4.3): Tab oynadan orqadagi sahifaga chiqib ketmaydi
    const f = quti.querySelector('[autofocus]') || quti.querySelector('input, select, button.asosiy');
    if (f) f.focus();
    return o;
  }
  // Saqlanayotganda (band) Escape/fon bosilishi oynani yopmaydi (audit 10.12: yopilgan oyna javobdan keyin qayta ochilardi).
  function yop(majbur = false, darhol = false) {
    if (!S.oyna || (!majbur && S.oyna.band)) return;
    if (!majbur && S.oyna.orqa) { S.oyna.orqa(); return; }
    const f = S.oyna.fon, qayt = S.oyna.qayt;
    S.oyna = null;
    ildiz.inert = false;
    if (!(majbur && darhol)) win.setTimeout(() => { if (!S.oyna) fokusQayt(qayt); }, 0);   // fokus oynani ochgan tugmaga qaytadi
    if (darhol || !harakat()) { f.remove(); return; }
    // Yopilish harakati: oyna DOM'da 0,26 s qoladi, lekin bosilmaydi va ekran o'quvchiga ko'rinmaydi.
    f.classList.add('ketmoqda'); f.setAttribute('aria-hidden', 'true'); f.inert = true;
    win.setTimeout(() => f.remove(), 280);
  }

  // 14.12 audit: yangi yozilgan qarz ro'yxatda ko'rinsin — kerak bo'lsa «Hammasi» bo'limiga o'tadi, qator 8 soniya belgilanadi.
  function yorit(id) {
    S.yorit = id;
    S.qidiruv = '';
    if (!korinadigan().some((x) => x.id === id)) { const q = topQarz(id); S.filial = ''; S.kim = ''; S.bolim = q && q.eski ? 'ochiq' : 'yangi'; S.kirish = true; }
    chiz();
    const el = ildiz.querySelector('.yoritilgan');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
    win.setTimeout(() => { if (S.yorit === id) { S.yorit = null; if (!S.oyna) chiz(); } }, 8000);
  }

  // Pastdagi qisqa xabar (masalan «Qarz yozildi ✓» + «QR ko'rsatish»): 15 soniyada o'zi yo'qoladi.
  function bildir(matn, tugmalar = []) {
    doc.querySelectorAll('.bildirish').forEach((x) => x.remove());
    const b = h('div', { class: 'bildirish' }, h('span', {}, matn),
      ...tugmalar.filter(Boolean).map(([nom, fn]) => h('button', { class: 'havola', type: 'button', onclick: () => { b.remove(); fn(); } }, nom)),
      h('button', { class: 'yopish', type: 'button', 'aria-label': 'Yopish', onclick: () => b.remove() }, ikon('yop')));
    doc.body.append(b);
    let jonli = doc.querySelector('.jonli-hudud');   // doimiy jonli hudud — ekran o'quvchi xabarni o'qiydi
    if (!jonli) { jonli = h('div', { class: 'jonli-hudud', role: 'status', 'aria-live': 'polite' }); doc.body.append(jonli); }
    jonli.textContent = matn;
    win.setTimeout(() => b.remove(), 20000);
    return b;
  }
  const maydon = (yorliq, el, ...izoh) => h('label', { class: 'maydon' }, h('span', {}, yorliq), el, ...izoh);
  const xatoJoy = () => h('div', { class: 'xabar xato', role: 'alert', hidden: true });
  const xatoKorsat = (joy, m) => { joy.textContent = m; joy.hidden = !m; };
  // Audit 11.12 №1: summa tagida so'z bilan («bir million besh yuz ming so'm») — 150 000 o'rniga 1 500 000 ko'zga tashlansin;
  // 1 mln va undan katta — sariq. Dasturda qiymat qo'yilsa — 'input' hodisasi yuboriladi (so'z ham yangilanadi).
  const summaInput = (v) => {
    const i = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: v ? D.som(v) : '' });
    const soz = h('div', { class: 'summa-soz', 'aria-live': 'polite' });
    const yangi = () => { const n = D.somOqi(i.value); soz.textContent = n ? D.somSoz(n) : ''; soz.classList.toggle('katta', !!n && n >= KATTA); };
    i.addEventListener('input', () => { const n = i.value.replace(/\D/g, '').slice(0, 12); i.value = n ? D.som(n) : ''; yangi(); });
    yangi();
    i.soz = soz;
    i.qut = h('div', { class: 'summa-qut' }, i, h('span', { 'aria-hidden': 'true' }, 'so\'m'));
    return i;
  };
  // 14.12 audit: sana tagida so'z bilan — «21.12.2026, dushanba (7 kundan keyin)» (brauzerdagi «дд.мм.гггг» xodimga tushunarsiz).
  const sanaSoz = (input, asos = () => bugun()) => {
    const el = h('div', { class: 'sana-soz', 'aria-live': 'polite' });
    const yangi = () => { const v = input.value; if (!v) { el.textContent = ''; return; }
      const n = D.kunSon(v) - D.kunSon(asos());
      el.textContent = sanaNom(v) + (n > 0 ? ' (' + n + ' kundan keyin)' : n === 0 ? ' (bugun)' : ''); };
    input.addEventListener('input', yangi); input.addEventListener('change', yangi);
    yangi();
    return el;
  };
  const somKor = (n) => h('span', { class: 'tq-pul' }, h('b', {}, D.som(n) + ' so\'m'), h('small', {}, D.somSoz(n)));
  const kattaOgoh = (n) => (n >= KATTA ? D.som(n) + ' so\'m — katta summa. Nol ortiqcha yozilmaganini tekshiring.' : '');
  const sanaNom = (s) => (s ? D.sanaKor(s) + ', ' + D.kunNom(s) : '');

  // Audit 11.12 №1: saqlashdan oldin qisqa tekshirish (kim, qancha, qachon). Birinchi bosish — tekshirish chiqadi,
  // ikkinchisi — saqlaydi. Ma'lumot maydoni o'zgarsa (PIN'dan boshqa) — tekshirish qaytadan.
  function tasdiqQatlam(forma, tugmalar) {
    const quti = h('div', { class: 'tasdiq', role: 'status', 'aria-live': 'polite', hidden: true });
    const asl = tugmalar.map(([t]) => t.textContent);
    let ok = false;
    const qayt = () => { ok = false; quti.hidden = true; tugmalar.forEach(([t], i) => { t.textContent = asl[i]; }); };
    const ozgardi = (e) => { if (ok && !(e.target.classList && e.target.classList.contains('pin'))) qayt(); };
    const ulan = (f) => { f.addEventListener('input', ozgardi, true); f.addEventListener('change', ozgardi, true); };   // capture: dasturdagi hodisalar ko'tarilmaydi
    if (forma) ulan(forma);
    return {
      quti, qayt, ulan,
      // true — tekshirish hozir ko'rsatildi (saqlanmaydi); false — tasdiqlangan, saqlansin.
      kerak(qatorlar, ogoh, bosilgan = 0) {
        if (ok) return false;
        quti.replaceChildren(h('b', {}, 'Tekshiring, to\'g\'rimi?'),
          ...qatorlar.filter(Boolean).map(([k, v]) => h('div', { class: 'tq' }, h('span', {}, k), h('span', {}, v))),
          ...(ogoh ? [h('div', { class: 'tq-ogoh' }, ogoh)] : []));   // 14.12: null «null» matni bo'lib chiqardi
        quti.hidden = false;
        ok = true;
        tugmalar.forEach(([t, matn]) => { t.textContent = matn; });
        const t = tugmalar[bosilgan] && tugmalar[bosilgan][0];
        // 14.12 audit: tasdiq va «Ha, to'g'ri» tugmasi oyna pastida qolib ketmasin — ko'rinadigan joyga suriladi.
        win.setTimeout(() => { if (t && t.isConnected) { t.focus(); if (quti.scrollIntoView) quti.scrollIntoView({ block: 'end' }); } }, 0);
        return true;
      },
    };
  }
  const HA = 'Ha, to\'g\'ri — saqlash';
  const filiallar = () => (S.malumot && S.malumot.filiallar) || [];
  const filialTanlov = (v) => h('select', {}, h('option', { value: '' }, '— tanlanmagan —'),
    filiallar().map((f) => h('option', { value: f.id, selected: f.id === v }, f.nom)));
  // Filial qarz limiti (11.12, direktor Mini App'da qo'yadi): eski daftardan ko'chirilgan summa kirmaydi, ustiga qo'shilgani — kiradi; oshsa — faqat direktor PIN'i bilan (server tekshiradi).
  const limitBor = () => filiallar().some((f) => f.limit);
  const limitHol = (filialId, qosh = 0, istisno = null) => {
    const f = filiallar().find((x) => x.id === filialId);
    if (!f || !f.limit) return null;
    const o = D.filialOchiq(S.qarzlar, filialId, istisno);
    return { f, o, qoldi: Math.max(0, f.limit - o), oshdi: o + qosh > f.limit };
  };
  const limitMatn = (filialId, istisno) => { const l = limitHol(filialId, 0, istisno);
    return l ? 'Bu filialda yana ' + D.som(l.qoldi) + ' so\'m qarz berish mumkin (chegara ' + D.som(l.f.limit) + ')' : ''; };
  const limitOgoh = (filialId, qosh, istisno) => { const l = limitHol(filialId, qosh, istisno);
    return l && l.oshdi ? '⚠ ' + l.f.nom + ' qarz limitidan oshadi (yana ' + D.som(l.qoldi) + ' so\'m gacha mumkin) — buni faqat direktor o\'z PIN\'i bilan yozadi.' : ''; };
  const ogohlar = (...a) => a.filter(Boolean).join(' ');
  const sanaChiplar = (input, kunlar, asos = () => bugun()) => {
    const tugmalar = kunlar.map(([n, matn]) => {
      const t = h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false', onclick: () => { input.value = n == null ? '' : D.kunQosh(asos(), n); input.dispatchEvent(new win.Event('input')); } }, matn);
      t.kun = n; return t;
    });
    const belgila = () => tugmalar.forEach((t) => { const ha = !!input.value && t.kun != null && input.value === D.kunQosh(asos(), t.kun); t.classList.toggle('faol', ha); t.setAttribute('aria-pressed', String(ha)); });
    input.addEventListener('input', belgila); input.addEventListener('change', belgila);
    belgila();
    return h('div', { class: 'chiplar' }, tugmalar);
  };

  // «Kim» — xodim ismi tugmalari + PIN (4 raqam). pin: false — PIN'siz (izoh). faqat — ruxsat etilgan id'lar (masalan ustiga
  // qo'shish — faqat bergan xodim). PIN'i yo'q xodim tanlanmaydi (Mini App'da qo'yishi kerak).
  function kimTanlov({ pin = true, faqat = null, sarlavha = 'Kim?' } = {}) {
    const ruxsat = (x) => !faqat || faqat.includes(x.id);
    const royxat = xodimlar().filter(ruxsat);
    // Audit 10.12 (3-davra): PIN so'raladigan joyda oldingi xodim oldindan tanlanmaydi — keyingi xodim o'z PIN'ini
    // hamkasbi nomiga terib, uni bloklab qo'ymasin. Faqat bitta mumkin bo'lgan xodim bo'lsa — o'zi tanlanadi.
    let tanlangan = royxat.length === 1 && (!pin || royxat[0].pin) ? royxat[0].id : '';   // 14.12: PIN'siz izohda ham oldingi xodim tanlanmaydi
    const pinI = pin ? h('input', { class: 'pin', type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'one-time-code', 'aria-label': 'PIN kod (4 raqam)' }) : null;
    if (pinI) pinI.addEventListener('input', () => { pinI.value = pinI.value.replace(/\D/g, '').slice(0, 4); });
    const tugmalar = h('div', { class: 'kim', role: 'group', 'aria-label': sarlavha });
    const chizT = () => tugmalar.replaceChildren(...royxat.map((x) => {
      const yoq = pin && !x.pin;
      return h('button', { type: 'button', class: 'kim-chip' + (x.id === tanlangan ? ' faol' : ''), 'aria-pressed': String(x.id === tanlangan), disabled: yoq,
        title: yoq ? 'PIN kod qo\'ymagan — Telegram → Apteka → «Qarz» bo\'limida qo\'ysin' : null,
        onclick: () => { tanlangan = x.id; chizT(); if (pinI) { pinI.value = ''; pinI.focus(); } } }, x.ism, yoq ? h('small', {}, ' · PIN yo\'q') : null);
    }));
    chizT();
    const xato = h('div', { class: 'kichik qizil', role: 'alert', hidden: true });
    return {
      el: h('div', { class: 'maydon' }, h('span', {}, sarlavha + (pin ? ' Ismingizni bosing' : '')), tugmalar,
        pinI ? h('label', { class: 'pin-qator' }, h('span', {}, 'PIN kodingiz (4 raqam)'), pinI) : null, xato,
        !royxat.length ? h('div', { class: 'kichik' }, 'Bu amalni qila oladigan xodim yo\'q.') : null),
      qiymat() {
        if (!tanlangan) throw new Error(pin ? 'Ismingizni bosing va PIN kodni tering' : 'Kim yozayotganini tanlang');
        if (pinI && !/^\d{4}$/.test(pinI.value)) { pinI.focus(); throw new Error('PIN — 4 ta raqam'); }
        return pin ? { xodimId: tanlangan, pin: pinI.value } : { xodimId: tanlangan };
      },
      eslab() { yoz(K.xodim, tanlangan); },
      pinXato(m) { if (pinI && m) { pinI.value = ''; pinI.focus(); } xato.textContent = m; xato.hidden = !m; },
      tozala() { if (pinI) pinI.value = ''; xato.hidden = true; },
    };
  }
  class PinXato extends Error {}
  const pinTekshir = (r) => { if (r && r.pinXato) throw new PinXato(r.pinXato); return r; };

  // 24.12: javob kelmagan so'rov serverda yozilgan bo'lishi mumkin. O'sha ma'lumot qayta yuborilsa — server takrorni biladi (sorov id);
  // ma'lumot o'zgartirilgan bo'lsa — yuborilmaydi (server eski yozuvni «saqlandi» deb qaytarib, yangi summa yozilmay qolardi).
  const JAVOBSIZ = 'Internet uzilgan edi. Oynani yopib, F5 bosing: oldingi yozuv saqlangan bo\'lishi mumkin';
  function yuboruvchi(amal) {
    let sorov = sorovId(), oxirgi = null;
    return async (m, k) => {
      const izi = JSON.stringify([m, k.xodimId]);
      if (oxirgi !== null && oxirgi !== izi) throw new Error(JAVOBSIZ);
      oxirgi = izi;
      try {
        const r = pinTekshir(await sor(amal, { sorov, ...m, ...k }));
        sorov = sorovId(); oxirgi = null;
        return r;
      } catch (e) { if (e.javob || e instanceof PinXato || e instanceof KalitXato) oxirgi = null; throw e; }
    };
  }

  // Bitta forma — bitta «band» bayrog'i (audit 10.12 №3: Ctrl+Enter va Enter ketma-ket ikki qarz yozardi): hamma tugmalar o'chadi.
  async function bajar(o, forma, joy, kim, fn) {
    if (o.band) return false;
    o.band = true;
    forma.classList.add('band');
    const tugmalar = [...forma.querySelectorAll('button')];
    tugmalar.forEach((t) => { t.dataset.oldin = t.disabled ? '1' : ''; t.disabled = true; });
    xatoKorsat(joy, '');
    if (kim) kim.pinXato('');
    try { await fn(); return true; } catch (e) {
      if (e instanceof KalitXato) { o.band = false; kalitOyna(e.message); return false; }
      if (e instanceof PinXato && kim) kim.pinXato(e.message); else xatoKorsat(joy, e.message);
      return false;
    } finally {
      o.band = false;
      forma.classList.remove('band');
      tugmalar.forEach((t) => { if (t.isConnected) t.disabled = t.dataset.oldin === '1'; });
    }
  }
  // Oyna hali o'shami (foydalanuvchi yopmaganmi) — javobdan keyin boshqa oyna ochishdan oldin.
  const ochiqmi = (o) => S.oyna === o;

  // ——— Yangi qarz yoki tahrir (q berilsa) ———
  // eski: true — qog'oz daftardan (faqat direktor; Sozlamalar orqali ochiladi — audit 11.12 №5: belgi har xodimga ko'rinmasin).
  function qarzOyna(q, { eski: eskiRejim = false } = {}) {
    const b = bugun();
    const eskimi = () => (q ? !!q.eski : eskiRejim);
    const telShart = !!(q && q.tel && !q.eski);   // 24.12: telefon ixtiyoriy; yozilgani tahrirda o'chirilmaydi, faqat almashtiriladi
    const ism = h('input', { type: 'text', maxlength: 80, autocomplete: 'off', autofocus: true, value: q ? q.ism : '', placeholder: 'Masalan: Karimova Dilnoza' });
    const tel = h('input', { type: 'tel', autocomplete: 'off', value: q && q.tel ? q.tel.slice(4) : '', placeholder: '90 123 45 67' });
    // 15.12: qo'shimcha telefonlar (3 tagacha) — mijozning boshqa raqami yoki qarindoshiniki; qidiruvda ham topiladi.
    const tellar = [];
    const tellarJoy = h('div', { class: 'tellar' });
    const telQosh = h('button', { class: 'havola', type: 'button' }, '+ Qo\'shimcha telefon');
    const tellarChiz = () => { tellarJoy.replaceChildren(tellar.length ? h('span', {}, 'Qo\'shimcha telefon') : '', ...tellar.map((i, n) => h('div', { class: 'tel' }, h('span', {}, '+998'), i,
      h('button', { class: 'havola', type: 'button', 'aria-label': 'Bu raqamni olib tashlash', onclick: () => { tellar.splice(n, 1); tellarChiz(); telQosh.focus(); } }, '✕')))); telQosh.hidden = tellar.length >= 3; };
    const telYangi = (v) => { const i = h('input', { type: 'tel', autocomplete: 'off', value: v ? v.slice(4) : '', placeholder: '90 123 45 67', 'aria-label': 'Qo\'shimcha telefon' }); tellar.push(i); return i; };
    (q && q.tellar ? q.tellar : []).forEach(telYangi);
    telQosh.addEventListener('click', () => { const i = telYangi(); tellarChiz(); i.focus(); });
    tellarChiz();
    // 25.12 (egasi): tahrirda birinchi summa emas — HOZIRGI qarz o'zgaradi. Yopilgan qarzda summa tahrirlanmaydi.
    const yopilgan = !!(q && !(q.qoldiq > 0));
    const summa = summaInput(q ? q.qoldiq : null);
    const farq = h('div', { class: 'kichik', 'aria-live': 'polite' });
    const farqYangila = () => { const s = D.somOqi(summa.value);
      farq.textContent = !s || s === q.qoldiq ? 'Jami olgan ' + D.som(q.summa) + ', to\'lagan ' + D.som(q.tolangan) + '. Mijoz pul bersa — bu yerda emas, «To\'lov olish»da yozing.'
        : D.som(q.qoldiq) + ' → ' + D.som(s) + ': qarzi ' + D.som(Math.abs(s - q.qoldiq)) + ' so\'m ' + (s > q.qoldiq ? 'ko\'payadi' : 'kamayadi'); };
    if (q && !yopilgan) { summa.addEventListener('input', farqYangila); farqYangila(); }
    const olingan = h('input', { type: 'date', max: b, value: q ? q.olingan : b });
    const olinganJoy = maydon('Olingan kun *', olingan);
    const muddat = h('input', { type: 'date', min: q && eskimi() ? q.olingan : b, value: q && q.muddat ? q.muddat : '' });
    const filial = filialTanlov(q ? q.filialId : ol(K.filial));
    const limitJoy = h('div', { class: 'kichik', 'aria-live': 'polite' });
    const limitYangila = () => { limitJoy.textContent = eskimi() ? '' : limitMatn(filial.value, q ? q.id : null); };
    filial.addEventListener('change', limitYangila);
    limitYangila();
    const izoh = h('input', { type: 'text', maxlength: 300, autocomplete: 'off', value: q && q.izoh ? q.izoh : '', placeholder: 'Masalan: Kardiomagnil' });
    const direktorlar = xodimlar().filter((x) => x.rol === 'direktor').map((x) => x.id);
    const kim = kimTanlov({ sarlavha: q ? 'Kim o\'zgartiryapti?' : 'Kim berdi?', faqat: !q && eskiRejim ? direktorlar : null });
    const ogoh = h('div', { class: 'xabar ogoh', hidden: true });
    olinganJoy.hidden = !eskimi();
    const tekshir = () => {
      ogoh.replaceChildren();
      ogoh.hidden = true;
      if (q) return;
      const asosiy = eskiRejim ? null : D.telAsosiy(S.qarzlar, tel.value);
      if (asosiy) {   // 22.12 (egasi): bitta mijoz — bitta qarz, yangisi ustiga qo'shiladi
        ogoh.hidden = false;
        ogoh.append('Bu raqam daftarda bor: ', h('b', {}, asosiy.ism), ' — qarzi ' + D.som(asosiy.qoldiq) + ' so\'m (' + D.holatMatn(asosiy) + '). Yozsangiz, shu qarzning ustiga qo\'shiladi.');
        return;
      }
      const bir = D.telOchiq(S.qarzlar, tel.value);
      if (bir.length) {
        ogoh.hidden = false;
        ogoh.append('Bu raqamda ochiq qarz bor: ', ...bir.map((x, i) => [i ? ', ' : '', h('b', {}, x.ism), ' — ' + D.som(x.qoldiq) + ' so\'m (' + D.holatMatn(x) + ') ',
          h('button', { class: 'havola', type: 'button', onclick: () => qoshOyna(x) }, 'Ustiga qo\'shish')]).flat());
        return;
      }
      // Telefonsiz: shu ismli ochiq qarz — ustiga qo'shish taklifi (ismdosh bo'lishi mumkin, shuning uchun o'zi tanlaydi).
      const ismli = eskiRejim || tel.value.replace(/\D/g, '') ? [] : D.ismOchiq(S.qarzlar, ism.value).slice(0, 3);
      if (ismli.length) {
        ogoh.hidden = false;
        ogoh.append('Shu ismda ochiq qarz bor: ', ...ismli.map((x, i) => [i ? ', ' : '', h('b', {}, x.ism), ' — ' + D.som(x.qoldiq) + ' so\'m (' + D.holatMatn(x) + ') ',
          h('button', { class: 'havola', type: 'button', onclick: () => qoshOyna(x) }, 'Ustiga qo\'shish')]).flat(), ' Boshqa odam bo\'lsa — davom eting.');
        return;
      }
      const o = D.otganBormi(S.qarzlar, ism.value, tel.value);
      if (o.length) { ogoh.hidden = false; ogoh.textContent = '⚠ Bu mijozning muddati o\'tgan qarzi bor: ' + o.map((x) => D.som(x.qoldiq) + ' so\'m (' + D.holatMatn(x) + ')').join(', '); return; }
      const u = D.telUlangan(S.qarzlar, tel.value);
      if (u) { ogoh.hidden = false; ogoh.append('Bu raqam Telegram\'ga ulangan (', h('b', {}, u.ism), ') — saqlansa, shu odamga darhol xabar boradi. Raqamni tekshiring.'); }
    };
    ism.addEventListener('input', tekshir); tel.addEventListener('input', tekshir);
    const joy = xatoJoy();
    let sorov = sorovId();   // audit 10.12 №2: bitta forma — bitta so'rov id (xatodan keyin qayta bosish ikkinchi qarz yozmaydi)
    const malumot = () => {
      const s = D.somOqi(summa.value);
      [ism, tel, summa, muddat, olingan, filial].forEach((x) => x.removeAttribute('aria-invalid'));
      const xato = (el, m) => { el.setAttribute('aria-invalid', 'true'); el.focus(); return new Error(m); };
      if (ism.value.trim().length < 2) throw xato(ism, 'Ism-familiyani yozing');
      const telN = tel.value.replace(/\D/g, '').length;
      if (telN ? telN < 9 : telShart) throw xato(tel, telN ? 'Telefon — 9 raqam (bilmasangiz, bo\'sh qoldiring)' : 'Telefonni o\'chirib bo\'lmaydi — yangisini yozing');
      for (const i of tellar) {
        i.removeAttribute('aria-invalid');
        const n = i.value.replace(/\D/g, '').length;
        if (n && n < 9) throw xato(i, 'Qo\'shimcha telefon — 9 raqam (keragi bo\'lmasa ✕ bilan olib tashlang)');
      }
      if (!eskimi() && !telN && tellar.some((i) => i.value.replace(/\D/g, ''))) throw xato(tel, 'Raqamni shu yerga yozing — qo\'shimchasi ikkinchi raqam uchun');
      if (!s && !yopilgan) throw xato(summa, q && /0/.test(summa.value) ? 'Qarz 0 bo\'lmaydi — to\'lagan bo\'lsa «To\'lov olish», xato bo\'lsa «Qarzni bekor qilish»' : 'Summani yozing');
      if (!eskimi() && !muddat.value) throw xato(muddat, 'Qaytarish kunini tanlang — masalan «+7 kun» tugmasini bosing');
      if (eskimi() && !olingan.value) throw xato(olingan, 'Olingan kunni tanlang');
      if (!eskimi() && !filial.value && limitBor() && (q ? q.filialId : !(D.telAsosiy(S.qarzlar, tel.value) || {}).filialId)) throw xato(filial, 'Filialni tanlang');
      // Audit 10.12 (3-davra): eski daftar qarzida qaytarish kuni bo'sh bo'lsa — olingan kun (muddati o'tgan bo'lib ko'rinadi,
      // eslatma boradi); aks holda «muddat yozilmagan» bo'lib «Muddati o'tgan» bo'limidan tushib qolardi.
      return { ism: ism.value.trim(), tel: tel.value.trim(), tellar: tellar.map((i) => i.value.trim()).filter((v) => v.replace(/\D/g, '')), ...(q ? { qoldiq: yopilgan ? q.qoldiq : s, qoldiqEski: q.qoldiq } : { summa: s }), muddat: muddat.value || (eskimi() ? olingan.value : ''), filialId: filial.value, izoh: izoh.value.trim(),
        ...(eskimi() ? { olingan: olingan.value } : {}) };
    };
    // Qaror (yangi qarz yoki ustiga) so'rov yuborilgandan keyin o'zgarmaydi: javob yo'qolib qayta bosilsa, bitta qarz ikki xil yozilib qolmasin.
    let qaror = null, yuborildi = false, yuborilgan = '';
    // Tahrirda limit: shu qarzning biror filialdagi ulushi oshsa (server ham shunday tekshiradi).
    const tahrirLimit = (m) => { const y = { ...D.qoldiqTahrir(q, m.qoldiq), filialId: m.filialId };
      const fil = [...new Set([m.filialId, ...(y.qoshimchalar || []).map((x) => x.filialId)].filter(Boolean))];
      return fil.map((f) => { const u = D.filialOchiq([y], f); return u > D.filialOchiq([q], f) ? limitOgoh(f, u, q.id) : ''; }).find(Boolean) || ''; };
    const yubor1 = (m) => { yuborildi = true; yuborilgan = JSON.stringify(m); };
    const saqla = (keyin) => async () => {
      const m = malumot();
      const k = kim.qiymat();
      if (!q && !eskiRejim) {
        // Javob kelmagan yozuv saqlangan bo'lishi mumkin — ma'lumot o'zgartirilsa eski qaror bilan yuborilmaydi (boshqa mijozga ketib qolmasin).
        if (yuborildi && yuborilgan !== JSON.stringify(m)) throw new Error(JAVOBSIZ);
        if (!yuborildi) qaror = D.telAsosiy(S.qarzlar, m.tel);
        if (qaror) { await ustiga(qaror, m, k); return; }
      }
      const lOgoh = q ? tahrirLimit(m) : eskimi() ? '' : limitOgoh(m.filialId, m.summa, null);
      if (lOgoh && !direktorlar.includes(k.xodimId)) throw new Error(lOgoh.replace('⚠ ', '') + ' Ismlardan «Direktor»ni tanlang.');
      const telR = m.tel.replace(/\D/g, '');
      if (tq.kerak([['Mijoz', m.ism + (telR ? ' · ' + D.telKor('+998' + telR.slice(-9)) : '')],
        telR || eskimi() ? null : ['Telefon', 'yozilmagan — ' + (xodimNom()[q ? q.xodimId : k.xodimId] || 'bergan xodim') + ' javob beradi'],
        m.tellar.length ? ['Qo\'shimcha tel.', m.tellar.map((t) => D.telKor('+998' + t.replace(/\D/g, '').slice(-9))).join(', ')] : null,
        !q ? ['Qarz', somKor(m.summa)] : m.qoldiq !== q.qoldiq ? ['Hozirgi qarzi', [D.som(q.qoldiq) + ' → ', somKor(m.qoldiq)]] : yopilgan ? null : ['Hozirgi qarzi', D.som(q.qoldiq) + ' so\'m (o\'zgarmaydi)'],
        eskimi() ? ['Olingan', sanaNom(m.olingan)] : null,
        ['Qaytaradi', m.muddat ? sanaNom(m.muddat) + (eskimi() ? '' : ' (' + (D.kunSon(m.muddat) - D.kunSon(b)) + ' kundan keyin)') : '—'],
        [q ? 'O\'zgartiryapti' : 'Bergan', xodimNom()[k.xodimId] || '']],
        ogohlar(!q ? kattaOgoh(m.summa) : m.qoldiq > q.qoldiq ? kattaOgoh(m.qoldiq) : '', lOgoh), keyin ? 1 : 0)) return;
      let r;
      if (q) {
        try { r = pinTekshir(await sor('daftar_tahrir', { id: q.id, ...m, ...k })); } catch (e) { if (e.javob && /hozirgina o'zgardi/.test(e.message)) await yukla({ jim: true }); throw e; }   // qayta ochilganda yangi qoldiq
      }
      else {
        yubor1(m);
        try { r = pinTekshir(await sor('daftar_yoz', { sorov, ...m, eski: eskimi(), ...(eskimi() ? {} : { tekshir: true }), ...k })); } catch (e) {
          if (e.javob || e instanceof PinXato) yuborildi = false;   // server rad etdi — yozilmagan
          if (e.javob && /ochiq qarz bor/.test(e.message)) { await yukla({ jim: true }); tekshir(); tq.qayt(); }   // boshqa kompyuterdan yozilgan
          throw e;
        }
      }
      sorov = sorovId();
      yoz(K.filial, filial.value);
      kim.eslab();
      await yukla({ jim: true });
      if (!q && r && r.id) yorit(r.id);
      if (!q && !keyin && r && r.id) {
        // Audit 11.12 №6: QR har safar o'zi chiqmaydi — pastdagi xabarda «QR ko'rsatish» (mijoz xohlasa).
        yop(true);   // band paytida ham yopilsin (sinov 10.12: eski qarz «Saqlash»dan keyin oyna ochiq qolib, ikki marta yozilardi)
        bildir('Qarz yozildi ✓ ' + m.ism + ' — ' + D.som(m.summa) + ' so\'m', [
          r.havola ? ['QR ko\'rsatish', () => qrOyna(r.id, r.havola, false)] : null, ['Ochish', () => tafsilotOyna(r.id)]]);
        return;
      }
      if (!ochiqmi(o)) return;
      if (keyin) {
        for (const i of [ism, tel, summa, muddat, izoh]) i.value = '';
        tellar.length = 0; tellarChiz();
        summa.dispatchEvent(new win.Event('input'));
        kim.tozala();
        tekshir();
        tq.qayt();
        holat.textContent = 'Saqlandi ✓ — keyingisini yozing';
        ism.focus();
      } else if (q) tafsilotOyna(q.id);
      else yop(true);
    };
    async function ustiga(e, m, k) {
      if (m.tellar.length) throw new Error('Bu mijoz daftarda bor — qo\'shimcha telefonni uning sahifasidan qo\'shing (bu yerda ✕ bosing)');
      const lOgoh = limitOgoh(m.filialId || e.filialId, m.summa);
      if (lOgoh && !direktorlar.includes(k.xodimId)) throw new Error(lOgoh.replace('⚠ ', '') + ' Ismlardan «Direktor»ni tanlang.');
      if (tq.kerak([['Mijoz', e.ism + ' · ' + D.telKor(e.tel)], ['Ustiga qo\'shiladi', somKor(m.summa)], ['Qarzi bo\'ladi', D.som(e.qoldiq + m.summa) + ' so\'m'],
        ['Qaytaradi', sanaNom(m.muddat) + ' (' + (D.kunSon(m.muddat) - D.kunSon(b)) + ' kundan keyin)'], ['Bergan', xodimNom()[k.xodimId] || '']],
      ogohlar(D.skelet(e.ism) !== D.skelet(m.ism) ? 'Daftarda bu raqam «' + e.ism + '» nomida.' : '', kattaOgoh(m.summa), lOgoh))) return;
      yubor1(m);
      try { pinTekshir(await sor('daftar_qosh', { sorov, qarzId: e.id, summa: m.summa, filialId: m.filialId, izoh: m.izoh.slice(0, 200), muddat: m.muddat, ...k })); } catch (x) { if (x.javob || x instanceof PinXato) yuborildi = false; throw x; }
      kim.eslab();
      await yukla({ jim: true });
      yorit(e.id);
      yop(true);
      const y = topQarz(e.id);
      bildir('Ustiga qo\'shildi ✓ ' + e.ism + (y ? ' — qarzi ' + D.som(y.qoldiq) + ' so\'m' : ''), [['Ochish', () => tafsilotOyna(e.id)]]);
    }
    const tugma = h('button', { class: 'asosiy', type: 'submit' }, 'Saqlash');
    const keyingi = !q && eskiRejim ? h('button', { class: 'ikkinchi', type: 'button', title: 'Ctrl+Enter' }, 'Saqlash va keyingisi') : null;
    const tq = tasdiqQatlam(null, [[tugma, HA], ...(keyingi ? [[keyingi, 'Ha, to\'g\'ri — saqlash va keyingisi']] : [])]);
    const holat = h('div', { class: 'kichik yashil', role: 'status' });
    const forma = h('form', { class: 'forma', novalidate: true },
      !q && eskiRejim ? h('div', { class: 'belgi-qator' }, 'Eski qog\'oz daftardan — faqat direktor. Telefon ixtiyoriy, o\'tgan sana bilan.') : null,
      maydon('Ism-familiya *', ism), ogoh,
      h('div', { class: 'ikki' }, h('label', { class: 'maydon' }, h('span', {}, telShart ? 'Telefon *' : 'Telefon (ixtiyoriy)'), h('div', { class: 'tel' }, h('span', {}, '+998'), tel),
        eskimi() || telShart ? null : h('small', { class: 'kichik' }, 'Yozilmasa — bergan xodim javob beradi')),
        maydon(!eskimi() && limitBor() ? 'Filial *' : 'Filial', filial, limitJoy)),
      h('div', { class: 'maydon tellar-qut' }, tellarJoy, telQosh),
      yopilgan ? h('div', { class: 'kichik' }, 'Qarz to\'liq to\'langan — summasi o\'zgartirilmaydi. To\'lov xato bo\'lsa, «Tarix»da o\'sha to\'lovni bekor qiling.')
        : maydon(q ? 'Hozirgi qarzi (so\'m) *' : 'Qancha qarz? (so\'m) *', summa.qut, summa.soz, q ? farq : null),
      h('div', { class: eskimi() ? 'ikki' : '' }, olinganJoy,
        maydon(eskimi() ? 'Qaytarish kuni (bo\'sh — olingan kun, muddati o\'tgan)' : 'Qachon qaytaradi? *', muddat,
          sanaChiplar(muddat, [[3, '+3 kun'], [7, '+7 kun'], [14, '+14 kun'], [30, '+30 kun']]), sanaSoz(muddat))),
      maydon('Nima oldi? (ixtiyoriy)', izoh),
      kim.el,
      joy, tq.quti, holat,
      h('div', { class: 'amallar' }, tugma, keyingi, h('button', { class: 'kulrang', type: 'button', onclick: () => yop() }, 'Yopish')));
    tq.ulan(forma);
    muddat.min = eskimi() ? olingan.value : b;
    // Eski qarz: qaytarish kuni olingan kunga teng bo'lsa (bo'sh qoldirilib avtomatik qo'yilgan) — olingan bilan birga suriladi
    // (code-review 10.12: aks holda olingan sanani tuzatganda server «qaytarish kuni olingandan oldin» deb rad etardi).
    let olOldin = olingan.value;
    olingan.addEventListener('input', () => {
      if (eskimi() && muddat.value && muddat.value === olOldin) muddat.value = olingan.value;
      olOldin = olingan.value;
      muddat.min = eskimi() ? olingan.value : b;
    });
    forma.addEventListener('submit', (e) => { e.preventDefault(); bajar(o, forma, joy, kim, saqla(false)); });
    if (keyingi) {
      keyingi.addEventListener('click', () => bajar(o, forma, joy, kim, saqla(true)));
      forma.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); bajar(o, forma, joy, kim, saqla(true)); } });
    }
    const o = oyna(q ? 'Qarzni tahrirlash' : eskiRejim ? 'Eski daftardan qarz' : 'Yangi qarz', () => forma);
  }

  // QR — mijoz skaner qiladi (bot: /start d<kod>). yangi — qarz hozir yozildi.
  function qrOyna(id, havola, yangi) {
    const joy = h('div', { class: 'qr' }, 'QR chizilmoqda…');
    const chiz = qrChiz || (async (matn) => {
      const { default: qrcode } = await import('../vendor/qrcode.mjs');
      const q = qrcode(0, 'M'); q.addData(matn); q.make();
      const n = q.getModuleCount(), chet = 4, NS = 'http://www.w3.org/2000/svg';
      const svg = doc.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + (n + chet * 2) + ' ' + (n + chet * 2));
      svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Mijoz uchun QR kod');
      const fon = doc.createElementNS(NS, 'rect'); fon.setAttribute('width', '100%'); fon.setAttribute('height', '100%'); fon.setAttribute('fill', '#fff'); svg.append(fon);
      let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + chet) + ' ' + (r + chet) + 'h1v1h-1z';
      const p = doc.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', '#000'); svg.append(p);
      return svg;
    });
    Promise.resolve().then(() => chiz(havola)).then((svg) => joy.replaceChildren(svg), () => { joy.textContent = 'QR chizilmadi.'; });
    oyna(yangi ? 'Qarz yozildi ✓' : 'Mijoz uchun QR', () => [
      h('div', { class: 'kichik' }, 'Mijozga ayting: «Telefoningiz kamerasi bilan shu QR\'ni skaner qiling, Telegram ochiladi — Start va «Raqamni yuborish»ni bosing». Shunda qarz, to\'lov va eslatmalar unga keladi. Xohlamasa — shart emas.'),
      joy,
      h('div', { class: 'kichik' }, 'QR 30 daqiqa amal qiladi. Keyin kerak bo\'lsa — qarzni ochib «QR ko\'rsatish».'),
      h('div', { class: 'amallar' }, h('button', { class: 'asosiy', type: 'button', onclick: () => tafsilotOyna(id) }, 'Tayyor'))]);
  }
  async function qrYangi(q, o, joy) {
    try {
      const r = await sor('daftar_qr', { id: q.id });
      if (ochiqmi(o)) qrOyna(q.id, r.havola, false);
    } catch (e) { if (e instanceof KalitXato) kalitOyna(e.message); else xatoKorsat(joy, e.message); }
  }

  const emojisiz = (m) => m.replace(/^\S+ /, '');   // «📞 Ko'tarmadi» → «Ko'tarmadi»
  // Telefon qatori (tafsilot): bosilsa — nusxa olinadi.
  const telJuft = (nom, tel) => h('div', { class: 'juft' }, h('span', {}, nom), h('button', { class: 'havola', type: 'button', title: 'Nusxa olish',
    onclick: () => { const m = D.telKor(tel); Promise.resolve(win.navigator.clipboard && win.navigator.clipboard.writeText(m)).then(() => bildir('Raqam nusxa olindi: ' + m), () => bildir(m)); } },
    D.telKor(tel), ' — nusxa olish'));

  // Keyinroq qo'shimcha telefon (15.12): faqat qo'shadi, tarixga yoziladi; o'chirish/almashtirish — «Tahrirlash»da.
  function telQoshOyna(q) {
    const tel = h('input', { type: 'tel', autocomplete: 'off', autofocus: true, placeholder: '90 123 45 67' });
    const kim = kimTanlov({ sarlavha: 'Kim qo\'shyapti?' });
    const joy = xatoJoy();
    const tugma = h('button', { class: 'asosiy', type: 'submit' }, 'Qo\'shish');
    const forma = h('form', { class: 'forma', novalidate: true },
      h('div', { class: 'kichik' }, q.ism + (q.tel ? ' · asosiy: ' + D.telKor(q.tel) : '')),
      h('label', { class: 'maydon' }, h('span', {}, q.tel ? 'Qo\'shimcha telefon *' : 'Telefon raqami *'), h('div', { class: 'tel' }, h('span', {}, '+998'), tel),
        h('small', { class: 'kichik' }, q.tel ? 'Masalan, mijozning yangi raqami yoki qarindoshining raqami. Qidiruvda bu raqam bilan ham topiladi.' : 'Mijozning o\'z raqami — qo\'ng\'iroq va eslatma uchun.')),
      kim.el, joy,
      h('div', { class: 'amallar' }, tugma, h('button', { class: 'kulrang', type: 'button', onclick: () => tafsilotOyna(q.id) }, 'Orqaga')));
    forma.addEventListener('submit', (e) => {
      e.preventDefault();
      bajar(o, forma, joy, kim, async () => {
        tel.removeAttribute('aria-invalid');
        if (tel.value.replace(/\D/g, '').length < 9) { tel.setAttribute('aria-invalid', 'true'); tel.focus(); throw new Error('Telefon — 9 raqam (masalan 90 123 45 67)'); }
        const r = pinTekshir(await sor('daftar_tel_qosh', { id: q.id, tel: tel.value.trim(), ...kim.qiymat() }));
        kim.eslab();
        await yukla({ jim: true });
        bildir('Telefon qo\'shildi ✓ ' + D.telKor(r && r.tel ? r.tel : '+998' + tel.value.replace(/\D/g, '').slice(-9)));
        if (ochiqmi(o)) tafsilotOyna(q.id);
      });
    });
    const o = oyna('Telefon qo\'shish', () => forma);
  }

  function tafsilotOyna(id) {
    let o;
    const joy = xatoJoy();
    const ichi = () => {
      const q = topQarz(id);
      if (!q) return h('div', { class: 'bosh' }, 'Qarz topilmadi.');
      const fn = filialNom();
      const ochiq = !q.bekor && D.OCHIQ.has(q.holat);
      const juft = (k, v) => (v ? h('div', { class: 'juft' }, h('span', {}, k), h('span', {}, v)) : null);
      const tez = (tur) => h('button', { class: 'ikkilamchi', type: 'button', onclick: () => izohOyna(q, tur) }, tur === 'izoh' ? 'Izoh yozish' : emojisiz(D.IZOH_TUR[tur]));
      const boshqa = q.tel ? S.qarzlar.filter((x) => x.id !== q.id && x.tel === q.tel && D.OCHIQ.has(x.holat)) : [];
      const oxirgi = D.harakatlar(q).find((e) => e.keyin != null);
      return h('div', { class: 'mijoz-sahifa' },
        h('section', { class: 'quti hisob h-' + q.holat }, h('div', { class: 'hisob-bosh' }, h('small', {}, 'Qarzi'), h('div', { class: 'katta-son' }, D.som(q.qoldiq) + ' so\'m'),
          h('div', { class: 'hl' }, q.holat === 'otgan' ? 'Qaytarish muddati ' + -q.kun + ' kun o\'tgan' : ochiq && q.muddat ? 'Qaytaradi: ' + D.kunSoz(q.muddat, bugun()) : D.holatKor(q)))),
        joy,
        ochiq ? h('div', { class: 'ikki-amal' }, tugma('asosiy', 'To\'lov olish', 'pul', () => tolovOyna(q)), tugma('ikkilamchi', 'Ustiga qo\'shish', 'qosh', () => qoshOyna(q))) : null,
        h('button', { class: 'quti tarix-tugma', type: 'button', onclick: () => tarixOyna(id) }, ikon('vaqt'), h('span', {}, h('b', {}, 'Tarix'),
          oxirgi ? h('small', {}, 'Oxirgisi: ' + vaqtKor(oxirgi.kun).toLowerCase() + ' ' + D.som(oxirgi.summa) + (oxirgi.tur === 'tolov' ? ' to\'ladi' : oxirgi.tur === 'qoshimcha' ? ' qo\'shildi' : ' qarz berildi')) : null), ikon('ong')),
        ...boshqa.map((x) => h('button', { class: 'xabar ogoh yana-qarz', type: 'button', onclick: () => tafsilotOyna(x.id) }, 'Shu raqamda yana bir qarz bor: ' + x.ism + ' — ' + D.som(x.qoldiq) + ' so\'m. Ochish')),
        ochiq && !q.tel ? tugma('ikkilamchi', 'Telefon raqamini yozish', 'tel', () => telQoshOyna(q)) : null,
        ochiq ? h('div', { class: 'natija' }, h('div', { class: 'yorliq' }, 'Qo\'ng\'iroq natijasi'), h('div', { class: 'teng tez', role: 'group', 'aria-label': 'Qo\'ng\'iroq natijasi' }, tez('kotarmadi'), tez('vada'), tez('pulsiz'), tez('izoh'))) : null,
        h('details', { class: 'quti batafsil' }, h('summary', {}, 'Batafsil'), h('div', { class: 'juftlar' },
          juft('Birinchi olgan', D.kunSoz(q.olingan, bugun()) + (q.eski ? ' (qog\'oz daftardan)' : '')), juft('Kim bergan', kimNom(q.xodimId, q.kompyuter)), juft('Nima oldi', q.izoh), juft('Filial', fn[q.filialId]),
          ...(q.tellar || []).map((t, i) => telJuft(q.tellar.length > 1 ? 'Qo\'shimcha tel. ' + (i + 1) : 'Qo\'shimcha tel.', t)),
          juft('Undirgan xodimga foiz', q.foiz ? q.foiz + '%' : ''), juft('Telegram', q.ulangan ? 'mijoz ulangan ✓' : q.tel ? 'ulanmagan' : ''),
          q.bekor ? juft('Bekor qildi', [kimNom(q.bekorXodimId), q.bekorSabab].filter(Boolean).join(' — ')) : null)),
        // Audit 11.12 №4: tahrir va bekor — eng pastda, asosiy amallardan alohida. Qo'shimcha telefon (15.12) — istalgan xodim, PIN bilan.
        !q.bekor ? h('div', { class: 'xavf-joy' },
          h('button', { class: 'havola', type: 'button', onclick: () => qarzOyna(q) }, 'Tahrirlash'),
          q.tel && (q.tellar || []).length < 3 ? h('button', { class: 'havola', type: 'button', onclick: () => telQoshOyna(q) }, 'Telefon qo\'shish') : null,
          ochiq && q.tel && !q.ulangan ? h('button', { class: 'havola', type: 'button', onclick: () => qrYangi(q, o, joy) }, 'QR ko\'rsatish') : null,
          h('button', { class: 'havola qizil', type: 'button', onclick: () => bekorOyna('qarz', q, q) }, 'Qarzni bekor qilish')) : null);
    };
    o = oyna((topQarz(id) || {}).ism || 'Qarz', ichi, { yangila: () => true, sahifa: true, ozi: () => tafsilotOyna(id), tepaQosh: () => {
      const q = topQarz(id);
      if (!q || !q.tel) return [h('span', { class: 'kichik' }, 'telefoni yo\'q' + (q && !q.eski ? ', ' + telsizMatn(q) : ''))];
      const m = D.telKor(q.tel).replace('+998 ', '');
      return [h('button', { class: 'havola sahifa-tel', type: 'button', title: 'Raqamdan nusxa olish',
        onclick: () => { Promise.resolve(win.navigator.clipboard && win.navigator.clipboard.writeText(D.telKor(q.tel))).then(() => bildir('Raqam nusxa olindi: ' + m), () => bildir(m)); } }, m)];
    } });
  }

  // «Tarix» (22.12, egasi: «ustiga qo'shilgan, ayrilgan yozilib boradi, tarixni bosganda ko'rinishi kerak»): har harakat va undan keyingi qarz.
  function tarixOyna(id) {
    const ichi = () => {
      const q = topQarz(id);
      if (!q) return h('div', { class: 'bosh' }, 'Qarz topilmadi.');
      const nomi = (e) => (e.tur === 'olingan' ? 'Birinchi qarz' : e.tur === 'qoshimcha' ? 'Ustiga qo\'shildi' : e.tur === 'tolov' ? 'To\'ladi' + (e.usul ? ', ' + USUL[e.usul].toLowerCase() : '') : e.tur === 'bekor' ? 'Qarz bekor qilindi'
        : e.izohTur !== 'izoh' ? emojisiz(D.IZOH_TUR[e.izohTur]) + (e.vada ? ': ' + D.kunSoz(e.vada, bugun()) : '') : /^(Tahrirlandi|Telefon qo'shildi|Qo'shimcha telefon qo'shildi): /.test(e.matn || '') ? e.matn : 'Izoh: ' + e.matn);
      return [hisobQuti('Hozirgi qarzi', q.qoldiq, [['Jami olgan', q.summa], ['Jami to\'lagan', q.tolangan, 'yashil']]),
        h('div', { class: 'quti berilgan' }, D.harakatlar(q).map((e) => {
          const pul = ['olingan', 'qoshimcha', 'tolov'].includes(e.tur);
          const kim = kimNom(e.xodimId, e.tur === 'olingan' ? q.kompyuter : ' ').trim();
          const bekorMumkin = !e.bekor && (e.tur === 'tolov' || (!q.bekor && e.tur === 'qoshimcha'));
          return h('div', { class: 'b-qator t-qator' + (e.bekor ? ' bekor' : '') + (pul ? '' : ' izohli') },
            h(pul ? 'b' : 'span', { class: 'b-ism' }, nomi(e) + (pul && e.matn ? ': ' + e.matn : '')), h('b', { class: 'b-pul' + (e.tur === 'tolov' ? ' yashil' : '') }, pul ? (e.tur === 'tolov' ? '−' : '+') + D.som(e.summa) : ''),
            h('span', { class: 'b-kim' }, vaqtKor(e.kun, e.ts) + (kim ? ', ' + kim + (e.tur === 'tolov' ? ' qabul qildi' : e.tur === 'olingan' || e.tur === 'qoshimcha' ? ' berdi' : '') : '') + (e.tur === 'olingan' && q.eski ? ' (eski daftardan)' : '')),
            h('span', { class: 'b-jami' }, e.keyin != null ? 'qarzi ' + D.som(e.keyin) + ' bo\'ldi' : ''),
            e.bekor ? h('span', { class: 'b-izoh' }, 'Bekor qilingan' + (e.bekorSabab ? ': ' + e.bekorSabab : '')) : !pul && e.izohTur !== 'izoh' && e.matn ? h('span', { class: 'b-izoh' }, e.matn)
              : e.foizSumma ? h('span', { class: 'b-izoh' }, 'Xodimga foiz: ' + D.som(e.foizSumma)) : null,
            bekorMumkin ? h('button', { class: 'havola t-bekor', type: 'button', onclick: () => bekorOyna(e.tur, e, q) }, 'Bekor qilish') : null);
        }))];
    };
    oyna('Tarix', ichi, { yangila: () => true, sahifa: true, ozi: () => tarixOyna(id), orqa: () => tafsilotOyna(id), tepaQosh: () => [h('span', { class: 'sahifa-tel' }, (topQarz(id) || {}).ism || '')] });
  }

  // «To'lov olish» bosh ekrandan: avval mijoz topiladi, keyin summa.
  function tolovTanla(matn0 = '') {
    const joy = h('div', { class: 'quti royxat tanla' });
    const i = h('input', { class: 'qidiruv', type: 'search', autofocus: true, value: matn0, placeholder: 'Ism yoki telefonning oxirgi 4 raqami', 'aria-label': 'Kim to\'layapti?' });
    const topildi = () => { const ochiq = D.boLim(S.qarzlar, 'ochiq'); return i.value.trim() ? D.qidir(ochiq, i.value) : D.qongiroqlar(S.qarzlar, bugun()).map((x) => x.q); };
    const tanla = (q) => { o.ozi = () => tolovTanla(i.value); tolovOyna(q); };
    const chizR = () => { const r = topildi();
      joy.replaceChildren(...(r.length ? r.slice(0, 30).map((q) => h('button', { class: 'b-qator qator h-' + q.holat, type: 'button', onclick: () => tanla(q) }, h('b', { class: 'b-ism' }, q.ism), h('b', { class: 'b-pul' }, D.som(q.qoldiq)),
        h('span', { class: 'b-kim hl' }, D.holatKor(q)), h('span', { class: 'b-jami' }, q.tel ? D.telKor(q.tel).replace('+998 ', '') : telsizMatn(q)))) : [boshMatn(i.value.trim() ? 'Topilmadi.' : 'Mijozni qidiring.', 'Ismini yoki telefonining oxirgi 4 raqamini yozing.')]),
      ...(r.length > 30 ? [h('div', { class: 'jami' }, 'Yana ' + (r.length - 30) + ' ta bor — aniqroq yozing')] : [])); };
    i.addEventListener('input', chizR);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const r = topildi(); if (i.value.trim() && r.length === 1) tanla(r[0]); } });
    chizR();
    const o = oyna('Kim to\'layapti?', () => [i, joy], { orqa: null });   // orqa: null — bosh ekranga (to'lov oynasidan qaytganda aylanib qolmasin)
  }
  // Naqd yoki karta — oldindan tanlanmaydi: bilmasdan «naqd» bo'lib ketmasin.
  function usulTanlov() {
    let v = '';
    const t = (id) => h('button', { class: 'ikkilamchi', type: 'button', 'aria-pressed': 'false', onclick: () => { v = id; chizT(); el.dispatchEvent(new win.Event('change')); } }, USUL[id]);
    const tugmalar = [['naqd', t('naqd')], ['karta', t('karta')]];
    const el = h('div', { class: 'ikki-amal usul-tanlov', role: 'group', 'aria-label': 'Qanday to\'ladi?' }, tugmalar.map((x) => x[1]));
    const chizT = () => tugmalar.forEach(([id, x]) => { x.classList.toggle('faol', id === v); x.setAttribute('aria-pressed', String(id === v)); x.textContent = (id === v ? '✓ ' : '') + USUL[id]; });
    return { el: h('div', { class: 'maydon' }, h('span', {}, 'Qanday to\'ladi? *'), el), qiymat() { if (!v) { tugmalar[0][1].focus(); throw new Error('Naqd yoki kartani tanlang'); } return v; } };
  }

  function tolovOyna(q) {
    // Audit 11.12 №2: summa oldindan to'ldirilmaydi (shoshilgan xodim qisman to'lovni to'liq deb yozmasin) — «Hammasi» tugmasi bor.
    const summa = summaInput(null);
    summa.setAttribute('autofocus', '');
    const kun = h('input', { type: 'date', max: bugun(), min: q.olingan, value: bugun() });
    const muddat = h('input', { type: 'date', min: bugun(), value: '' });
    const muddatJoy = maydon('Qolganini qachon to\'laydi?', muddat, sanaChiplar(muddat, [[3, '+3 kun'], [7, '+7 kun'], [14, '+14 kun']]), sanaSoz(muddat));
    const foizMatn = h('div', { class: 'kichik yashil' });
    const qisman = () => { const s = D.somOqi(summa.value); return !!(s && s < q.qoldiq); };
    const yangila = () => {
      const s = D.somOqi(summa.value);
      muddatJoy.classList.toggle('yashirin', !qisman());
      if (qisman()) muddatJoy.querySelector('span').textContent = 'Qolgan ' + D.som(q.qoldiq - s) + ' so\'mni qachon beradi?';
      foizMatn.textContent = q.foiz && s ? 'Undirgan xodimga foiz ' + q.foiz + '%: to\'lovni qabul qilgan xodimga ' + D.som(Math.round(s * q.foiz / 100)) + ' so\'m' : '';
    };
    summa.addEventListener('input', yangila);
    const izoh = h('input', { type: 'text', maxlength: 200, autocomplete: 'off' });
    const kim = kimTanlov({ sarlavha: 'Kim qabul qildi?' });
    const usul = usulTanlov();
    const joy = xatoJoy();
    const tugma = h('button', { class: 'asosiy', type: 'submit' }, 'Saqlash');
    const tq = tasdiqQatlam(null, [[tugma, HA]]);
    const forma = h('form', { class: 'forma', novalidate: true },
      h('div', { class: 'kichik' }, h('b', {}, q.ism), ' — qarzi ' + D.som(q.qoldiq) + ' so\'m. Bu pul kassaga qo\'shilmaydi — direktorga alohida topshiriladi.'),
      maydon('Qancha pul berdi? (so\'m) *', summa.qut, summa.soz, h('div', { class: 'chiplar' }, h('button', { class: 'chip', type: 'button', onclick: () => { summa.value = D.som(q.qoldiq); summa.dispatchEvent(new win.Event('input')); } }, 'Hammasi: ' + D.som(q.qoldiq)))),
      foizMatn, usul.el, muddatJoy,
      maydon('To\'lov kuni', kun),
      maydon('Izoh (ixtiyoriy)', izoh), kim.el, joy, tq.quti,
      h('div', { class: 'amallar' }, tugma, h('button', { class: 'kulrang', type: 'button', onclick: () => yop() }, 'Yopish')));
    tq.ulan(forma);
    yangila();
    const yubor = yuboruvchi('daftar_tolov');
    forma.addEventListener('submit', (e) => {
      e.preventDefault();
      bajar(o, forma, joy, kim, async () => {
        const s = D.somOqi(summa.value);
        if (!s) throw new Error('Summani yozing');
        if (s > q.qoldiq) throw new Error('To\'lov qoldiqdan (' + D.som(q.qoldiq) + ') ko\'p');
        const u = usul.qiymat();
        const k = kim.qiymat();
        const qoldi = q.qoldiq - s;
        if (tq.kerak([['Mijoz', q.ism], ['To\'lov', somKor(s)], ['Turi', USUL[u]], ['Qoldiq bo\'ladi', qoldi ? D.som(qoldi) + ' so\'m' : '0 — qarz yopiladi'],
          qoldi && qisman() && muddat.value ? ['Qolganini', sanaNom(muddat.value)] : null, ['Qabul qildi', xodimNom()[k.xodimId] || '']], kattaOgoh(s))) return;
        await yubor({ qarzId: q.id, summa: s, usul: u, kun: kun.value, muddat: qisman() ? muddat.value : '', izoh: izoh.value.trim() }, k);
        kim.eslab();
        await yukla({ jim: true });
        if (ochiqmi(o)) tafsilotOyna(q.id);
      });
    });
    const o = oyna('To\'lov olish', () => forma);
  }

  // Ustiga qo'shish — 15.12 dan istalgan xodim, o'z PIN'i bilan (egasi: eski daftar qarzlari direktor nomida — xodimlar ham qo'shsin).
  // Kim qo'shgani tarixda ko'rinadi.
  function qoshOyna(q) {
    const summa = summaInput(null);
    const izoh = h('input', { type: 'text', maxlength: 200, autocomplete: 'off', placeholder: 'Masalan: Kardiomagnil' });
    const filial = filialTanlov(ol(K.filial) || q.filialId);   // 24.12: dori qaysi filialdan berildi — limit va kassa hisobi shunga
    const limitJoy = h('div', { class: 'kichik', 'aria-live': 'polite' });
    const limitYangila = () => { limitJoy.textContent = limitMatn(filial.value || q.filialId); };
    filial.addEventListener('change', limitYangila);
    limitYangila();
    const muddat = h('input', { type: 'date', min: bugun(), value: '' });
    const kim = kimTanlov({ sarlavha: 'Kim qo\'shyapti?' });
    const joy = xatoJoy();
    const tugma = h('button', { class: 'asosiy', type: 'submit' }, 'Qo\'shish');
    const tq = tasdiqQatlam(null, [[tugma, 'Ha, to\'g\'ri — qo\'shish']]);
    const forma = h('form', { class: 'forma', novalidate: true },
      h('div', { class: 'kichik' }, q.ism + ' — hozirgi qoldiq ' + D.som(q.qoldiq) + ' so\'m. Qo\'shgan xodimning ismi tarixda yoziladi.'),
      maydon('Qancha qo\'shiladi? (so\'m) *', summa.qut, summa.soz), maydon('Nima oldi? (ixtiyoriy)', izoh),
      maydon(limitBor() ? 'Qaysi filialdan? *' : 'Qaysi filialdan?', filial, limitJoy),
      maydon('Yangi qaytarish kuni (ixtiyoriy)', muddat, sanaChiplar(muddat, [[3, '+3 kun'], [7, '+7 kun'], [14, '+14 kun'], [30, '+30 kun']]), sanaSoz(muddat)),
      kim.el, joy, tq.quti, h('div', { class: 'amallar' }, tugma, h('button', { class: 'kulrang', type: 'button', onclick: () => yop() }, 'Yopish')));
    tq.ulan(forma);
    const yubor = yuboruvchi('daftar_qosh');
    forma.addEventListener('submit', (e) => {
      e.preventDefault();
      bajar(o, forma, joy, kim, async () => {
        const s = D.somOqi(summa.value);
        if (!s) throw new Error('Summani yozing');
        if (limitBor() && !filial.value && !q.filialId) { filial.focus(); throw new Error('Filialni tanlang'); }
        const k = kim.qiymat();
        if (tq.kerak([['Mijoz', q.ism], ['Qo\'shiladi', somKor(s)], ['Yangi qoldiq', D.som(q.qoldiq + s) + ' so\'m'],
          muddat.value ? ['Qaytaradi', sanaNom(muddat.value)] : null, ['Qo\'shdi', xodimNom()[k.xodimId] || '']],
          ogohlar(kattaOgoh(s), limitOgoh(filial.value || q.filialId, s)))) return;
        await yubor({ qarzId: q.id, summa: s, filialId: filial.value, izoh: izoh.value.trim(), muddat: muddat.value || '' }, k);
        yoz(K.filial, filial.value || ol(K.filial) || '');
        kim.eslab();
        await yukla({ jim: true });
        if (ochiqmi(o)) tafsilotOyna(q.id);
      });
    });
    const o = oyna('Ustiga qo\'shish', () => forma);
  }

  // Murojaat izohi: ko'tarmadi, pulsiz keldi, erkin izoh — PIN'siz (faqat kim yozgani); va'da qaytarish kunini suradi — PIN bilan (22.12).
  function izohOyna(q, tur) {
    const b = bugun();
    const vada = tur === 'vada' ? h('input', { type: 'date', min: b, max: D.kunQosh(b, 120), value: D.kunQosh(b, 1) }) : null;
    const matn = h('input', { type: 'text', maxlength: 300, autocomplete: 'off', autofocus: tur === 'izoh', placeholder: tur === 'izoh' ? 'Masalan: oyligi 15-da, o\'shanda olib keladi' : '' });
    const kim = kimTanlov({ pin: tur === 'vada', sarlavha: 'Kim yozyapti?' });
    const joy = xatoJoy();
    const tugma = h('button', { class: 'asosiy', type: 'submit' }, 'Yozish');
    const forma = h('form', { class: 'forma', novalidate: true },
      h('div', { class: 'kichik' }, q.ism + (q.tel ? ' · ' + D.telKor(q.tel) : '')),
      vada ? maydon('Qaysi kuni olib keladi? (yangi qaytarish kuni bo\'ladi)', vada,
        sanaChiplar(vada, [[1, 'Ertaga'], [2, 'Indinga'], [3, '+3 kun'], [7, '+7 kun']]), sanaSoz(vada)) : null,
      maydon(tur === 'izoh' ? 'Izoh *' : 'Izoh (ixtiyoriy)', matn), kim.el, joy,
      h('div', { class: 'amallar' }, tugma, h('button', { class: 'kulrang', type: 'button', onclick: () => yop() }, 'Yopish')));
    const yubor = yuboruvchi('daftar_izoh');
    forma.addEventListener('submit', (e) => {
      e.preventDefault();
      bajar(o, forma, joy, kim, async () => {
        if (tur === 'izoh' && !matn.value.trim()) throw new Error('Izohni yozing');
        if (vada && !vada.value) throw new Error('Qaysi kuni olib kelishini tanlang');
        await yubor({ qarzId: q.id, tur, matn: matn.value.trim(), vada: vada ? vada.value : '' }, kim.qiymat());
        kim.eslab();
        await yukla({ jim: true });
        if (ochiqmi(o)) tafsilotOyna(q.id);
      });
    });
    const o = oyna(D.IZOH_TUR[tur], () => forma);
  }

  // Undirsa foiz — faqat direktor (PIN bilan).
  // Bekor qilish: qarz, to'lov yoki qo'shimcha. 15.12 dan istalgan xodim (PIN bilan) 1 kun ichida, keyin — faqat direktor. Sabab majburiy.
  function bekorOyna(nima, obj, q) {
    const sabab = h('input', { type: 'text', maxlength: 200, autocomplete: 'off', autofocus: true, placeholder: 'Masalan: xato yozilgan / kechirildi' });
    const kim = kimTanlov({ sarlavha: 'Kim bekor qilyapti?' });
    const joy = xatoJoy();
    const tugma = h('button', { class: 'xavfli', type: 'submit' }, 'Bekor qilish');
    const yol = { qarz: 'daftar_bekor', tolov: 'daftar_tolov_bekor', qoshimcha: 'daftar_qosh_bekor' }[nima];
    const matn = nima === 'qarz' ? q.ism + ' — ' + D.som(q.summa) + ' so\'m. Qarz o\'chirilmaydi, «Yopilgan» bo\'limida «bekor qilingan» bo\'lib qoladi.'
        + (q.tolangan > 0 ? ' To\'langan ' + D.som(q.tolangan) + ' so\'m daftarda (va xodim foizida) qoladi — to\'lov ham xato bo\'lsa, avval uni tarixdan bekor qiling.' : '')
      : (nima === 'tolov' ? 'To\'lov' : 'Ustiga qo\'shilgan') + ': ' + D.sanaKor(obj.kun) + ', ' + D.som(obj.summa) + ' so\'m.';
    const forma = h('form', { class: 'forma', novalidate: true },
      h('div', { class: 'kichik' }, matn, ' Yozilganiga 1 kun bo\'lmagan bo\'lsa — istalgan xodim bekor qila oladi, keyin — faqat direktor.'),
      maydon('Sababi *', sabab), kim.el, joy, h('div', { class: 'amallar' }, tugma));
    forma.addEventListener('submit', (e) => {
      e.preventDefault();
      bajar(o, forma, joy, kim, async () => {
        if (sabab.value.trim().length < 3) throw new Error('Sababini yozing');
        pinTekshir(await sor(yol, { id: obj.id, sabab: sabab.value.trim(), ...kim.qiymat() }));
        kim.eslab();
        await yukla({ jim: true });
        if (!ochiqmi(o)) return;
        if (nima === 'qarz') yop(true); else tarixOyna(q.id);
      });
    });
    const o = oyna(nima === 'qarz' ? 'Qarzni bekor qilish' : nima === 'tolov' ? 'To\'lovni bekor qilish' : 'Qo\'shimchani bekor qilish', () => forma);
  }

  // ——— Pul topshirish cheki (12.12) ———
  // Direktor Mini App'da yuboradi → shu kompyuter (Sozlamalar → «Kassa cheki» yoqilgan bo'lsa) har 30 soniyada so'raydi va
  // Windows'dagi asosiy printerga chiqaradi. .exe Edge'ni «--kiosk-printing» bilan ochadi — chop etish oynasi chiqmaydi
  // (eski .exe'da oyna chiqadi — «Chop etish»ni bosish kifoya). Chek oyna yoki daftar ochiq bo'lsa ham chiqadi.
  // 12.12 kech: Edge --app oynasida «--kiosk-printing» ishlamadi → avval QarzDaftar.exe (1.5) ga beriladi: u fonda ishlaydi va
  // chekni Windows printeriga oynasiz yuboradi. .exe yo'q bo'lsa (eski .exe) — eskicha, brauzer orqali.
  // Qaytaradi: 'exe' | 'brauzer'. .exe javob berib xato qilsa (printer) yoki javob bermasa — xato (chek takror chiqib ketmasin).
  async function chekChop(m) {
    if (exeSor) {
      const ctrl = typeof win.AbortController === 'function' ? new win.AbortController() : null;
      const t = ctrl ? win.setTimeout(() => ctrl.abort(), 10000) : null;
      let r = null;
      try {
        r = await exeSor(EXE + '/chop', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(chekMatn(m)), signal: ctrl && ctrl.signal });
      } catch (e) {
        if (e && e.name === 'AbortError') throw new Error('Kompyuterdagi Qarz daftar dasturi javob bermadi — chek chiqqanini tekshiring');
        r = null;   // .exe ishlamayapti — brauzer orqali
      } finally { if (t) win.clearTimeout(t); }
      if (r) {
        if (r.ok) { S.chekUsul = 'exe'; S.chekOynaChiqdi = false; return 'exe'; }
        const j = await r.json().catch(() => ({}));
        throw new Error((j && j.xato) || ('Kompyuterdagi dastur: ' + r.status));
      }
    }
    S.chekUsul = 'brauzer';
    const quti = h('div', { class: 'chek-chop', 'aria-hidden': 'true' }, chekEl(doc, m));
    doc.querySelectorAll('.chek-chop').forEach((e) => e.remove());
    doc.body.append(quti);
    const t0 = Date.now();
    try { win.print(); } finally { win.setTimeout(() => quti.remove(), 1000); }
    // 12.12 aptekada sinov: oyna exe'siz ochilsa «Печать» oynasi chiqadi va print() u yopilguncha kutadi. So'ramasdan chiqqanda
    // bir zumda qaytadi — 4 soniyadan uzoq bo'lsa, oyna chiqqan: kassirga qanday tuzatishni aytamiz.
    if (Date.now() - t0 > 4000) {
      S.chekOynaChiqdi = true;
      bildir('Chop etish oynasi chiqdi. Chek o\'zi chiqishi uchun yangi QarzDaftar.exe (1.6) ni o\'rnating va u bilan oching (Sozlamalar → Kassa cheki).');
    }
    return 'brauzer';
  }

  // Sozlamalarda: .exe ulanganmi (birinchi so'rovda Edge «mahalliy qurilmalarga ruxsat» so'rashi mumkin — «Разрешить»).
  async function exeHolat() {
    if (!exeSor) return null;
    // Audit 12.12: Edge ruxsat so'rab turgan bo'lsa ham cheksiz kutilmaydi.
    const ctrl = typeof win.AbortController === 'function' ? new win.AbortController() : null;
    const t = ctrl ? win.setTimeout(() => ctrl.abort(), 10000) : null;
    try {
      const r = await exeSor(EXE + '/holat', { method: 'GET', signal: ctrl && ctrl.signal });
      return r.ok ? await r.json() : null;
    } catch { return null; } finally { if (t) win.clearTimeout(t); }
  }

  // 16.12 (egasi: «chek 20–30 soniyada chiqyapti»): avval har 30 soniyada so'ralardi. Endi so'rov serverda 25 soniyagacha
  // kutib turadi va chek yuborilishi bilan qaytadi; javobdan keyin darhol yana so'raladi (bitta zanjir). Xato bo'lsa — 10 s dan
  // keyin; server kutmagan bo'lsa (eski Edge, kutdi yo'q) — eskicha 30 s. So'rov 45 s da javob bermasa uziladi.
  let chekKeyingi = null, chekCtrl = null, chekToxtadi = false;
  const chekRejala = (ms) => { if (chekKeyingi) win.clearTimeout(chekKeyingi); chekKeyingi = win.setTimeout(() => { chekKeyingi = null; chekTekshir(); }, ms); };
  async function chekTekshir() {
    const fil = ol(K.chek);
    if (chekToxtadi || !fil || !ol(K.kalit) || S.kalitBuzuq || S.chekBand) return;
    if (chekKeyingi) { win.clearTimeout(chekKeyingi); chekKeyingi = null; }
    S.chekBand = true;
    let keyingi = null;
    const ctrl = typeof win.AbortController === 'function' ? new win.AbortController() : null;
    chekCtrl = ctrl;
    const uzish = ctrl ? win.setTimeout(() => ctrl.abort(), (CHEK_KUT + 20) * 1000) : null;
    try {
      const r = await sor('daftar_chek', { filialId: fil, kut: CHEK_KUT }, { signal: ctrl && ctrl.signal });
      if (uzish) win.clearTimeout(uzish);
      S.chekXato = '';
      if (r && r.kutdi) keyingi = 300;
      if (r && r.chek) {
        // 12.12 audit: chop etishdan oldin — kupyuralar yig'indisi jamiga teng bo'lmasa (buzilgan ma'lumot) chiqarilmaydi;
        // tasdiq yuborilmaydi → Mini App'da «Chiqmagan bo'lishi mumkin».
        const kup = Array.isArray(r.chek.kupyuralar) ? r.chek.kupyuralar : [];
        const yig = kup.reduce((a, k) => a + (Number(k.n) || 0) * (Number(k.s) || 0), 0);
        if (!kup.length || !(yig > 0) || yig !== Number(r.chek.jami)) throw new Error('Chek ma\'lumoti buzilgan — chiqarilmadi');
        await chekChop(r.chek);
        S.chekOxirgi = { jami: yig, vaqt: soat() };
        // Printerga yuborildi — serverga tasdiq (Mini App'da «✓ Chiqdi»). Tasdiq yo'qolsa chek qayta chiqarilmaydi.
        await sor('daftar_chek_chiqdi', { id: r.chek.id }).catch((e) => { S.chekXato = 'Chek chiqdi, lekin serverga yetmadi: ' + ((e && e.message) || ''); });
        // Navbatda yana chek bo'lsa — kutmasdan.
        keyingi = 300;
      }
    } catch (e) {
      S.chekXato = (e && e.message) || 'Chek olinmadi';
      keyingi = 10000;
    } finally { S.chekBand = false; chekCtrl = null; if (uzish) win.clearTimeout(uzish); }
    if (keyingi !== null && ol(K.chek) && !chekToxtadi) chekRejala(keyingi);
  }

  function sozlamaOyna() {
    const nom = h('input', { type: 'text', maxlength: 40, value: ol(K.kompyuter), placeholder: 'Masalan: Osnovnoy kassa' });
    // Filial so'ralmaydi — hammasi bitta joydan topshiriladi; ichki qiymat asosiy filial (ro'yxatda birinchi).
    const asosiyFil = (((S.malumot && S.malumot.filiallar) || [])[0] || {}).id || ol(K.chek) || 'osnovnoy';
    const chekFil = h('select', { 'aria-label': 'Kassa cheki' },
      h('option', { value: '' }, 'Chiqarmaydi'), h('option', { value: ol(K.chek) || asosiyFil }, 'Chiqaradi'));
    chekFil.value = ol(K.chek);
    chekFil.addEventListener('change', () => { yoz(K.chek, chekFil.value); S.chekXato = ''; if (chekFil.value) chekTekshir(); });
    const chekHolat = !ol(K.chek) ? '' : S.chekOynaChiqdi ? 'Chop etish oynasi chiqyapti — yangi QarzDaftar.exe (1.6) kerak (pastda).'
      : S.chekXato ? 'Xato: ' + S.chekXato
      : S.chekOxirgi ? 'Oxirgi chek: ' + D.som(S.chekOxirgi.jami) + ' — ' + new Date(S.chekOxirgi.vaqt).toLocaleTimeString('uz', { hour: '2-digit', minute: '2-digit' })
        : 'Yoqilgan ✓ — Mini App\'dan yuborilgan chek bir necha soniyada chiqadi.';
    const exeQator = h('div', { class: 'kichik', 'aria-live': 'polite' }, ol(K.chek) ? 'Kompyuterdagi dastur tekshirilmoqda…' : '');
    const exeHavola = new URL('QarzDaftar.exe', win.location.href).href;   // oldindan — oyna yopilgach ham ishlatiladi
    const exeYoq = 'QarzDaftar.exe (1.6) ishlamayapti — chek chiqqanda «Печать» oynasi chiqadi. Yangi .exe: ' + exeHavola;
    const versiyaQator = h('div', { class: 'kichik', 'aria-live': 'polite' }, 'QarzDaftar.exe: tekshirilmoqda…');
    // 1.6 dan boshlab .exe o'zi yangilanadi; undan eskisini bir marta qo'lda almashtirish kerak.
    const ozIYangilanadi = (v) => { const [a, b] = String(v || '0').split('.').map(Number); return a > 1 || (a === 1 && b >= 6); };
    const versiyaKorsat = (x) => { versiyaQator.textContent = x ? 'QarzDaftar.exe: ' + (x.versiya || '?') + ' ✓ (belgisi soat yonida)'
        + (ozIYangilanadi(x.versiya) ? ' — o\'zi yangilanadi.' : ' — eski, o\'zi yangilanmaydi. Bir marta yangisini o\'rnating: ' + exeHavola)
      : 'QarzDaftar.exe: topilmadi yoki eski (1.4 yoki undan oldingi). Yangisi: ' + exeHavola; };
    const exeKorsat = (x) => {
      versiyaKorsat(x);
      if (!ol(K.chek)) return;   // «Kassa cheki» o'chiq — chek qatori bo'sh qoladi
      exeQator.textContent = x ? 'QarzDaftar.exe ' + (x.versiya || '') + ' ulangan ✓ — chek oynasiz chiqadi' + (x.printer ? ' (printer: ' + x.printer + ')' : '') + '.' : exeYoq;
      exeQator.classList.toggle('xato-matn', !x);
    };
    if (!exeSor) exeKorsat(null); else exeHolat().then(exeKorsat);
    const N = win.Notification;
    const holat = !N ? 'Bu oynada bildirishnoma yo\'q.' : N.permission === 'granted' ? 'Yoqilgan ✓ — har kuni birinchi ochilganda eslatadi.' : N.permission === 'denied' ? 'O\'chirilgan (oyna sozlamalaridan yoqiladi).' : '';
    oyna('Sozlamalar', () => [
      maydon('Bu kompyuter nomi', nom, h('div', { class: 'kichik' }, 'Qaysi kompyuterdan yozilgani daftarda ko\'rinadi.')),
      h('div', { class: 'amallar' }, h('button', { class: 'asosiy', type: 'button', onclick: () => { yoz(K.kompyuter, nom.value.trim()); yop(); } }, 'Saqlash')),
      h('h3', {}, 'Eslatma'),
      h('div', { class: 'kichik' }, holat),
      N && N.permission === 'default' ? h('button', { class: 'ikkinchi', type: 'button', onclick: () => N.requestPermission().then(() => { yop(); eslat(); }) }, 'Bildirishnomani yoqish') : null,
      h('h3', {}, 'Kassa cheki (pul topshirish)'),
      h('div', { class: 'kichik' }, 'Direktor Telegram → Apteka ilovasi → Pul → «Pul topshirish cheki» dan yuborsa — chek shu kompyuterning asosiy (Windows) printeridan chiqadi.'),
      maydon('Bu kompyuter', chekFil, chekHolat ? h('div', { class: 'kichik' + (S.chekXato || S.chekOynaChiqdi ? ' xato-matn' : '') }, chekHolat) : null),
      exeQator,
      h('button', { class: 'ikkinchi', type: 'button', onclick: () => chekChop({ tashkilot: 'Sinov cheki', hisob: '00000000000000000000', bank: 'Printer sinovi',
        kupyuralar: [{ n: 100000, s: 1 }, { n: 5000, s: 2 }], belgi: 'Namuna — haqiqiy chek emas' })
        .then((u) => { if (u === 'exe') bildir('Sinov cheki printerga yuborildi ✓'); })
        .catch((e) => bildir('Chek chiqmadi: ' + ((e && e.message) || ''))) }, 'Sinov chekini chiqarish'),
      h('h3', {}, 'Eski qog\'oz daftar'),
      h('div', { class: 'kichik' }, 'Faqat direktor: qog\'oz daftardagi eski qarzlarni kiritish (telefonsiz, o\'tgan sana bilan). Direktor PIN\'i so\'raladi.'),
      h('button', { class: 'ikkinchi', type: 'button', onclick: () => qarzOyna(null, { eski: true }) }, 'Eski qarz kiritish'),
      h('h3', {}, 'PIN kod'),
      h('div', { class: 'kichik' }, 'Har xodim PIN kodini Telegram → Apteka ilovasi → «Qarz» bo\'limida qo\'yadi va o\'zgartiradi. Unutsa — direktor o\'sha yerda tozalaydi.'),
      h('h3', {}, 'Kalit'),
      h('div', { class: 'kichik' }, 'Direktor yangi kalit olsa — shu yerga qo\'yiladi.'),
      h('button', { class: 'ikkinchi', type: 'button', onclick: () => kalitOyna('') }, 'Kalitni almashtirish'),
      // 12.12 (egasi: «versiyani qayerdan ko'rsam bo'ladi»): sahifa va .exe versiyasi.
      h('h3', {}, 'Versiya'),
      h('div', { class: 'kichik' }, 'Qarz daftar sahifasi: ' + VERSIYA + ' (o\'zi yangilanadi).'),
      versiyaQator]);
  }

  function kalitOyna(xabar) {
    const kalit = h('input', { type: 'password', autocomplete: 'off', autofocus: true, placeholder: 'Kalitni shu yerga qo\'ying', spellcheck: 'false' });
    const joy = xatoJoy();
    const tugma = h('button', { class: 'asosiy', type: 'submit' }, 'Saqlash');
    const forma = h('form', { class: 'forma', novalidate: true },
      h('div', { class: 'kichik' }, 'Telegram → Apteka ilovasi → Sozlamalar → «Aptekadagi kompyuter» → «Qarz daftar kaliti olish» (faqat direktor). Kalitni nusxa olib, shu yerga qo\'ying.'),
      maydon('Kalit', kalit), joy, h('div', { class: 'amallar' }, tugma));
    forma.addEventListener('submit', (e) => {
      e.preventDefault();
      bajar(o, forma, joy, null, async () => {
        const v = kalit.value.trim();
        if (!/^[0-9a-f]{64}$/.test(v)) throw new Error('Kalit 64 belgili bo\'ladi — to\'liq nusxa oling');
        const eski = ol(K.kalit), eskiBuzuq = S.kalitBuzuq;
        yoz(K.kalit, v);
        try { await sor('daftar_royxat'); } catch (er) { yoz(K.kalit, eski); S.kalitBuzuq = eskiBuzuq; throw er instanceof KalitXato ? new Error(er.message) : er; }
        S.kalitBuzuq = false;
        o.band = false;
        yop();
        await yukla();
      });
    });
    const o = oyna('Qarz daftar kaliti', () => forma);
    if (xabar && ol(K.kalit)) xatoKorsat(joy, xabar);
    chiz();
  }

  function excel() {
    const fayl = D.csv(korinadigan(), filialNom(), xodimNom());
    const url = win.URL.createObjectURL(new win.Blob([fayl], { type: 'text/csv;charset=utf-8' }));
    const a = h('a', { href: url, download: 'qarz-daftar-' + bugun() + '.csv' });
    doc.body.append(a); a.click(); a.remove();
    win.setTimeout(() => { try { win.URL.revokeObjectURL(url); } catch { /* */ } }, 10000);
  }

  doc.addEventListener('keydown', (e) => {
    // Esc — doim bir qadam orqaga: oyna → mijoz sahifasi → ro'yxat; ro'yxatda — qidiruv tozalanadi, keyin «Bugun qo'ng'iroq».
    if (e.key === 'Escape') {
      if (S.oyna) { e.preventDefault(); yop(); }
      else if (S.qidiruv || S.bolim !== 'bugun') { e.preventDefault(); if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur(); if (S.qidiruv) { S.qidiruv = ''; chiz(); } else bolimga(S.bolim !== 'boshqa' && BOSHQA.includes(S.bolim) ? 'boshqa' : 'bugun'); }
    }
    if (e.key === 'F5') { e.preventDefault(); yukla(); }
    // Audit 11.12 №6: kassada tez — F2 yangi qarz, Ctrl+K qidiruv (kirill tartibda ham: e.code).
    if (e.key === 'F2' && !S.oyna && ol(K.kalit)) { e.preventDefault(); qarzOyna(null); }
    if (e.key === 'F4' && !e.altKey && !e.ctrlKey && !S.oyna && ol(K.kalit)) { e.preventDefault(); tolovTanla(); }
    if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || /^[kл]$/i.test(e.key)) && !S.oyna) {
      e.preventDefault();
      const q = ildiz.querySelector('.qidiruv');
      if (q) { q.focus(); q.select(); }
    }
  });
  // Oyna ochiq bo'lsa (forma to'ldirilmoqda) — fokusda yangilanmaydi (audit 10.12 №1: yozilganlar yo'qolardi).
  win.addEventListener('focus', () => { if (!S.oyna && soat() - S.yangilandi > 30000) yukla({ jim: true }); });
  const takror = win.setInterval(() => { if (!doc.hidden && !S.oyna) yukla({ jim: true }); }, 60000);
  // Chek — oyna yashirin (kichraytirilgan) bo'lsa ham so'raladi: kassir daftarni ochmasa ham chek chiqsin.
  const chekTakror = win.setInterval(() => { chekTekshir(); }, CHEK_DAVR);
  const chekBirinchi = win.setTimeout(() => { chekTekshir(); }, 3000);

  chiz();
  if (ol(K.kalit)) yukla(); else kalitOyna('');
  return { S, yukla, chekTekshir, toxtat: () => { chekToxtadi = true; win.clearInterval(takror); win.clearInterval(chekTakror); win.clearTimeout(chekBirinchi); if (chekKeyingi) win.clearTimeout(chekKeyingi); if (chekCtrl) chekCtrl.abort(); } };
}

if (typeof window !== 'undefined' && !window.__DAFTAR_SINOV) {
  ishgaTushir();
  // Oflayn qobiq (sw.js): sayt ochilmay qolsa ham oyna keshdan ochiladi (audit 10.12 №7).
  if (navigator.serviceWorker && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { /* bo'lmasa — oddiy */ });
}
