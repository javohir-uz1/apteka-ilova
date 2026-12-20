// Reimbursatsiya: punktlar botga yuborgan ro'yxatlar (matn, rasm, QR kodli rasm). Direktor va Osnovnoy xodimlari.
// Ma'lumot 7 kundan keyin serverda o'chadi. JSHSHIR va kodlar telefonga niqoblangan holda keladi (audit 10.11); to'liq — faqat
// kengaytma (serverdan o'zi oladi) va direktorning punkt Excel'ida.
import * as H from './hisob.mjs';
import { BOT_USERNAME } from './config.mjs';
import { guruhXato, h, input, kartaSarlavha, kunNomi, matnMaydon, nusxaOl, ochiladi, pills, sana, sheet, tasdiqlash, vaqt, xatoJoyla, yordam, qaytaOchOldin } from './ui.mjs';
import { qrOqi } from './qr.mjs';
import { raqamMaydon } from './punkt.mjs';
import { qoldiqMatn } from './oson-qoldiq.mjs';
import { KIRILL, kirill } from './kirill.mjs';
const yozuvMatni = (m) => (document.documentElement.classList.contains(KIRILL) ? kirill(m) : m);
import { qrNiqob, rasmKorilganmi, rasmQrXabari, royxatXabari } from './xabar.mjs';
import { yuklashTugmalari } from './yuklash.mjs';
import { bolimlar, kvadrat } from './qobiq.mjs';
import { ikon } from './ikon.mjs';
import { botOyna, botQatorlari } from './bemor-bot.mjs';

// Ro'yxat serverdan olinadi va ekranda turadi; yangisi kelguncha eskisi ko'rinadi (sahifa tepaga sakramaydi).
const BOSH = () => ({ punktlar: [], xabarlar: [], bemorlar: [] });
let R = null;            // serverdan: { punktlar, xabarlar, bemorlar }
let yuklanmoqda = false;
let yana = false;        // yuklash paytida yana yangilash so'raldi
let yuklashXato = null;  // oxirgi yuklash xatosi (ko'rsatiladi)
let yuklandi = 0;        // oxirgi muvaffaqiyatli yuklash vaqti
const ESKIRISH = 30e3;   // ekran 30 soniyadan keyin qayta chizilsa — fonda yangilanadi
// Shu telefonda QR'dan qo'shilgan yoki "Ko'rib chiqildi" qilingan rasmlar: R fonda yangilanguncha ham ular ko'rilgan (audit M1).
const korilganRasm = new Set();

export const retseptRuxsat = (S, x) => x.rol === 'direktor' || x.daraja === 2 || !!(S.filiallar.find((f) => f.id === x.filialId) || {}).asosiy || x.filialId === 'osnovnoy';
let ekran = null;       // null — bosh; { punktId, kun } — punkt ichi; 'bosqich' | 'mijoz' | 'partiya' | 'hisobot' | 'punktlar' | 'ruxsat'
let ichki = 'bemorlar';
// Retseptning ichki sahifasi ochiqmi (punkt, mijozlar, partiyalar…) — xodim panelidagi qaytish tugmasi uchun (05.11).
export const retseptIchida = () => ekran !== null;  // punkt ichida: 'bemorlar' | 'orash' | 'oson'
let mijozOyna = null;     // audit 08.12: ochiq mijoz oynasi { id, box, close, ctx, qoy } — jonli yangilanishda ichi yangidan chiziladi
// 11.12 (egasi tanlagan «B — Bosqichlar», docs/maket/retsept-v2-variantlar.html): bosqich ekrani — hamma punktning shu bosqichdagi
// bemorlari bitta ro'yxatda. bosqichKor — shu safar ko'rsatilgan bo'limlar (punkt|kun, 'mijoz'): ishi tugasa ham ekrandan
// yo'qolmaydi (belgini qaytarish mumkin bo'lsin); bosh ekranga qaytganda yoki bosqich almashganda tozalanadi.
let bosqich = 'orash';     // 'kompyuter' | 'orash' | 'oson'
const bosqichKor = new Set();
const orashBand = new Set();   // «O'raldi» bosilib, serverdagi tanlov tekshirilayotgan bemorlar — shu payt yana bosilsa e'tiborsiz
let qaytish = null;      // audit 08.12: bosqich ekranidan ochilgan punktdan «‹» — o'sha bosqichga qaytadi
let mijozBolim = 'bemorlar';   // 02.12: aptekadagi mijozlar — 'bemorlar' (har mijoz) | 'umumiy' (Oson jadvali); kirganda — bemorlar
const MIJOZ_NOM = 'Aptekadagi mijozlar';

// Kim berdi (30.10): kengaytma kompyuteri nomi (Javohir, Dada, Xodim) yoki ilovada qo'lda belgilagan xodim.
export const berdiMatn = (z) => (z.holat !== 'berildi' && z.holat !== 'olindi' ? '' : z.berdi ? z.berdi : z.qolda ? 'Qo\'lda · ' + z.qolda : '');
// «Berdi:» / «Qo'lda ·» — yozuvga qarab (Кирилл), nom — o'z yozuvida (data-asl).
const berdiQism = (z) => (z.berdi ? [h('span', { 'data-asl': '' }, z.berdi)] : ['Qo\'lda · ', h('span', { 'data-asl': '' }, z.qolda)]);
const berdiBelgi = (tag, z) => (berdiMatn(z) ? h(tag, { class: 'kim-berdi' }, 'Berdi: ', ...berdiQism(z)) : null);
const HOLAT = { navbat: ['Navbatda', 'var(--muted)'], berildi: ['Berildi ✓', 'var(--accent)'], ochilmadi: ['Ochilmadi', 'var(--warn)'], olindi: ['Olib ketildi', 'var(--info)'] };
// Audit 10.11: server JSHSHIRni niqoblab beradi (jshshir_niqob: 1-raqam va oxirgi 3); bu yerda ham faqat shular — 2–7-raqamlar
// (tug'ilgan sana) hech qachon ko'rinmaydi (avval birinchi 4 raqam ko'rinardi).
export const maskJ = (j) => (j ? String(j)[0] + '•'.repeat(10) + String(j).slice(-3) : 'JSHSHIR yo\'q');
// Kod ekranda: boshi 3 raqam (server kodlar_niqob ham shuni beradi).
const kodNiqob = (k) => String(k).slice(0, 3) + '-•••';
const kodlari = (z) => (Array.isArray(z.kodlar) ? z.kodlar : []);
// Aptekadagi kompyuter QR orqali bergan bemor (C4) — serverdagi aniq belgi (20261110170000_audit_retsept: kompyuter_qr_bemor yozgan).
// 04.11 dan QR bemorda JSHSHIR va kod ham bo'lishi mumkin — «JSHSHIR va kod yo'q» belgisidan tanib bo'lmaydi.
export const qrBemor = (z) => z.qr === true;
// 03.11: ro'yxatda yozilgan ism (z.yozilgan) DMED'dagi ism-sharifga (z.ism) o'xshaydimi — birorta so'z (3+ harf) boshi mos kelsa
// ha («Jamol» ↔ «Xudayberganov Jamol …», «Ilxom» ↔ «Ilxomboy»). Mos emas — boshqa odamga berilgan yoki ism xato yozilgan: ⚠.
export const ismMos = (yozilgan, dmed) => {
  const s = (t) => H.qidiruvKalit(t).split(' ').filter((w) => w.length >= 3);
  const a = s(yozilgan), b = s(dmed);
  return !a.length || !b.length || a.some((w) => b.some((v) => v.startsWith(w) || w.startsWith(v)));
};
const ismOgoh = (z) => !!z.yozilgan && !ismMos(z.yozilgan, z.ism);
const bemorQatori = (z) => (qrBemor(z) ? 'QR retsept · kompyuterda berilgan'
  : maskJ(z.jshshir) + ' · ' + (kodlari(z).length ? kodlari(z).length + ' ta kod' : 'kod yo\'q'));

// Aptekadagi mijozlar — serverdagi ichki "punkt": punktlar ro'yxatidan ajratiladi (qog'ozdan kiritish, havola, qadoqlash — faqat
// haqiqiy punktlar), bemorlari esa alohida bo'limda (foydalanuvchi: "punktlar bilan aralashib ketmasin").
function ajrat(r) {
  const ichki = (r.punktlar || []).find((p) => p.ichki);
  r.ichki = ichki ? ichki.id : null;
  r.punktlar = (r.punktlar || []).filter((p) => !p.ichki);
  return r;
}
const mijozmi = (z) => !!R && !!R.ichki && z.punktId === R.ichki;
// Belgilar (O'raldi, Oson) — fonda: tugmalar bloklanmaydi, ekran o'zi optimistik yangilanadi (app.mjs amalFon). Eski ctx — amal.
const fon = (ctx) => ctx.amalFon || ctx.amal;

// Promise qaytaradi: ro'yxat (R) yangilangach (shu yoki navbatdagi «yana» yuklashidan keyin) bajariladi — xatoda ham.
let yukKut = [];
function yukla(ctx) {
  const tayyor = new Promise((res) => yukKut.push(res));
  if (yuklanmoqda) { yana = true; return tayyor; }
  yuklanmoqda = true;
  if (!R) yuklashXato = null;
  const boshlandi = Date.now();
  ctx.oqi('retseptlar').then((r) => {
    // Audit 10.11 (saboq 24): belgi (O'raldi/Oson) serverga yetgandan OLDIN boshlangan to'liq ro'yxat — eski: tashlanadi, qayta olinadi.
    if (boshlandi < mahalliyVaqt) { yana = true; return; }
    const yangiR = ajrat(r || BOSH());
    // Javobi hali kelmagan belgilar — ekrandagi (optimistik) yozuv qoladi, aks holda ✓ yo'qolib tugma qaytib chiqardi.
    if (R && kutilmoqda.size && Array.isArray(yangiR.bemorlar)) {
      const eskiB = new Map((R.bemorlar || []).map((z) => [z.id, z]));
      yangiR.bemorlar = yangiR.bemorlar.map((z) => (kutilmoqda.has(z.id) && eskiB.get(z.id)) || z);
    }
    R = yangiR; yuklashXato = null; yuklandi = Date.now();
  },
    (e) => { yuklashXato = (e && e.message) || 'Ro\'yxat ochilmadi'; yuklandi = Date.now(); })
    .finally(() => {
      yuklanmoqda = false;
      if (yana) { yana = false; yukla(ctx); } else { const k = yukKut; yukKut = []; k.forEach((f) => f()); }
      ctx.rerender();
    });
  return tayyor;
}

// Bosh ekranda, punktning «Bemorlar» yorlig'ida va «Kompyuter» bosqichida ro'yxat eskirsa to'liq qayta olinadi; O'rash/Oson'da —
// faqat jonli belgilar (yangi berilgan bemor kelsa — qadoqQosh to'liq ro'yxatni o'zi so'raydi).
const toliqYuklash = () => !ekran || (ekran === 'bosqich' && bosqich === 'kompyuter') || (typeof ekran === 'object' && ichki === 'bemorlar');

// Ro'yxat yuklangani (R) — bo'lmasa yuklash/xato kartasi va false. Amaldan keyin ro'yxat fonda qayta olinadi; ekranda eskisi turadi.
function tayyorla(m, ctx) {
  const yangila = () => { yukla(ctx); ctx.rerender(); };
  const qil = (...a) => ctx.amal(...a).then((r) => { if (r !== null) yukla(ctx); return r; });
  const qilX = (joyla, ...a) => ctx.amalX(joyla, ...a).then((r) => { if (r !== null) yukla(ctx); return r; });
  // Qadoqlash ekranida eskirish bo'yicha to'liq qayta yuklanmaydi — u yerda har 5 s yengil jonli so'rov ishlaydi.
  if (!yuklanmoqda && (!R && !yuklashXato || (toliqYuklash() && Date.now() - yuklandi > ESKIRISH))) yukla(ctx);
  if (!R) {
    if (yuklashXato && !yuklanmoqda) {
      m.append(h('div', { class: 'card warn', role: 'alert' }, kartaSarlavha('Ro\'yxat ochilmadi'), h('div', {}, yuklashXato),
        h('div', {}, 'Internetni tekshiring va qayta urinib ko\'ring.'),
        h('button', { class: 'p', style: 'align-self:flex-start', onclick: yangila }, 'Qayta urinish')));
    } else m.append(h('div', { class: 'card muted', 'aria-live': 'polite' }, 'Ro\'yxat yuklanmoqda…'));
    return null;
  }
  return { yangila, qil, qilX };
}

// Direktor → Bo'limlar → Punktlar: punktlar ro'yxati, qo'shish va bot havolasi (alohida sahifa — topish oson bo'lsin).
export function punktlarView(m, ctx) {
  const t = tayyorla(m, ctx);
  if (!t) return;
  punktlarKarta(m, ctx, t.qil, t.qilX, false);
  m.append(yordam('Punkt qo\'shing va "Havola" ni bosing — havolani punktga Telegram\'da yuboring. Punkt bosganda botga ulanadi va retsept ro\'yxatini '
    + 'shu botga yuboradi. Kelgan ro\'yxatlar — Bo\'limlar → Retseptlar.'));
}

// Retseptlar (30.10, foydalanuvchi A va B maketlarini tanladi — docs/maket/retsept-variantlar.html; avval 5 yorliq va davr tanlovlari edi):
// bosh ekranda «Bajarish kerak» (ko'rilmagan rasm, xatoli bemor, o'rash, Oson) va punkt ro'yxatlari — har to'plam (punkt + kun) bitta
// karta, 4 bosqich: Ro'yxat keldi → DMED'da berildi → O'raldi → Oson; kartada faqat keyingi qadam tugmasi. Karta bosilsa — shu to'plam
// ichida 3 yorliq: Bemorlar | O'rash | Oson. Aptekadagi mijozlar — alohida karta va sahifa. Partiyalar, Hisobot, Punktlar — pastda.
const berilganmi = (z) => z.holat === 'berildi' || z.holat === 'olindi';
// Oson'dan chiqariladigan dorilar: berilgan va reimbursatsiya dorisi (oddiy retsept emas).
const chiqarDori = (d) => !d.berilmadi && !d.oddiy;
// Faqat oddiy retsept dorisi (yoki «berilmadi») berilgan bemor — Oson'dan chiqarilmaydi: to'plam sanog'iga, tugmaga, jadvalga kirmaydi
// (server oson_toplam ham sanamaydi — ilova.faqat_oddiy, 20261110170000_audit_retsept).
export const faqatOddiy = (z) => Array.isArray(z.dorilar) && z.dorilar.length > 0 && !z.dorilar.some(chiqarDori);
// Oson'dan chiqarilishi kerak, lekin hali chiqarilmagan.
const osonKerak = (z) => berilganmi(z) && !z.oson && !faqatOddiy(z);
// Reimbursatsiya retsepti 7 kun amal qiladi, server ro'yxatni 7 kundan keyin o'chiradi (dmed_ism.sql: vaqt > now() - 7 days).
// Navbatdagi bemor 5+ kunlik bo'lsa — kartada «N kun qoldi» va «Bajarish kerak»da qator. bugun — test uchun.
export const MUDDAT = 7;
export const kunFarq = (kun, bugun = H.kunKey(Date.now())) => Math.round((Date.parse(bugun) - Date.parse(kun)) / 864e5);
export const qolganKun = (kun, bugun) => MUDDAT - kunFarq(kun, bugun);
export const muddatMatn = (q) => (q > 1 ? q + ' kun qoldi' : q === 1 ? '1 kun qoldi — ertaga o\'chadi' : 'Bugun oxirgi kun — ro\'yxat o\'chadi');
const kunQisqa = (k) => k.slice(8, 10) + '.' + k.slice(5, 7);
const kunNom = (k) => (k === H.kunKey(Date.now()) ? 'bugun' : k === H.kunKey(Date.now() - 864e5) ? 'kecha' : kunQisqa(k));

// To'plamlar (punkt + Toshkent kuni) va har birining bosqichi — sof funksiya (tests/miniapp-retsept-ui.test.mjs).
// qadam: 2 — DMED'da berilmoqda (navbatda bemor bor), 3 — o'rash, 4 — Oson, 5 — hammasi bajarildi. Aptekadagi mijozlar kirmaydi.
// oddiy — faqat oddiy retsept dorisi berilganlar (Oson'ga kirmaydi); qoldi — navbatda bemor bor va 5+ kunlik: necha kun qoldi (aks holda null).
export function toplamlar(r, korilgan = new Set(), bugun = H.kunKey(Date.now())) {
  const g = new Map();
  const ol = (punktId, ts) => {
    const kun = H.kunKey(ts), k = punktId + '|' + kun;
    if (!g.has(k)) g.set(k, { punktId, kun, bemorlar: [], xabarlar: [] });
    return g.get(k);
  };
  (r.xabarlar || []).filter((z) => !r.ichki || z.punktId !== r.ichki).forEach((z) => ol(z.punktId, z.ts).xabarlar.push(z));
  (r.bemorlar || []).filter((z) => !r.ichki || z.punktId !== r.ichki).forEach((z) => ol(z.punktId, z.ts).bemorlar.push(z));
  return [...g.values()].map((t) => {
    const b = t.bemorlar, c = (hl) => b.filter((z) => z.holat === hl).length;
    const s = { ...t, jami: b.length, berilgan: b.filter(berilganmi).length, navbat: c('navbat'), ochilmadi: c('ochilmadi'),
      xatoli: b.filter((z) => z.holat === 'navbat' && z.xato && z.xato.length).length,
      oralmagan: b.filter((z) => z.holat === 'berildi' && !z.oraldi).length,
      osonsiz: b.filter(osonKerak).length, oddiy: b.filter((z) => berilganmi(z) && faqatOddiy(z)).length,
      rasm: t.xabarlar.filter((z) => z.tur === 'rasm' && !rasmKorilganmi(z, korilgan)).length,
      vaqt: Math.min(...[...b, ...t.xabarlar].map((z) => z.ts)) };
    s.qoldi = s.navbat && kunFarq(t.kun, bugun) >= MUDDAT - 2 ? Math.max(0, qolganKun(t.kun, bugun)) : null;
    s.qadam = s.navbat ? 2 : s.oralmagan ? 3 : s.osonsiz ? 4 : 5;
    s.tugadi = s.qadam === 5 && !s.rasm;
    return s;
  }).sort((a, b) => (a.kun < b.kun ? 1 : a.kun > b.kun ? -1 : 0));
}
// To'plamning keyingi ishi: [yorliq, tugma matni] yoki null. Oson — hamma bemor berilgandan keyin (punktlar Oson'dan bir yo'la chiqariladi).
export function keyingiIsh(t) {
  if (t.rasm) return ['bemorlar', 'Rasmlarni ko\'rish — ' + t.rasm];
  if (t.xatoli) return ['bemorlar', 'Xatoni tuzatish — ' + t.xatoli + ' bemor'];
  if (t.oralmagan) return ['orash', 'O\'rash — ' + t.oralmagan + ' bemor'];
  if (t.osonsiz && !t.navbat) return ['oson', 'Oson jadvali — ' + t.osonsiz + ' bemor'];
  return null;
}
// «Bajarish kerak»: rasm va xato — alohida; o'rash yoki (o'ralgach) Oson — to'plamga bittasi; mijozlar Oson'i — bitta qator.
// 7 kunlik muddat yaqin (navbatda bemor qolgan, 5+ kun) — eng birinchi: ro'yxat jim o'chib ketmasin.
export function retseptIshlar(ts, mijozQolgan) {
  const r = [];
  ts.filter((t) => !t.tugadi).forEach((t) => {
    if (t.qoldi != null) r.push({ tur: 'muddat', t, n: t.navbat });
    if (t.rasm) r.push({ tur: 'rasm', t, n: t.rasm });
    if (t.xatoli) r.push({ tur: 'xato', t, n: t.xatoli });
    if (t.oralmagan) r.push({ tur: 'orash', t, n: t.oralmagan });
    else if (t.osonsiz && !t.navbat) r.push({ tur: 'oson', t, n: t.osonsiz });
  });
  if (mijozQolgan) r.push({ tur: 'mijoz', n: mijozQolgan });
  return r;
}

const orqaTugma = (ctx) => h('button', { class: 'link', onclick: () => { retseptOrqaga(); ctx.rerender(true); } }, '‹ Retseptlar');
const jonliBelgi = () => h('div', { id: 'qadoq-jonli', class: 'muted', style: 'display:flex;align-items:center;gap:6px' },
  h('span', { style: 'width:8px;height:8px;border-radius:4px;background:var(--accent);flex:none', 'aria-hidden': 'true' }),
  h('span', { 'aria-live': 'off' }, toliqYuklash() ? 'Jonli · har 30 soniyada yangilanadi' + (yuklandi ? ' · ' + vaqt(yuklandi) : '')
    : 'Jonli · har 5 soniyada yangilanadi' + (jonliVaqt ? ' · ' + vaqt(jonliVaqt) : '')),
  h('span', { 'aria-live': 'polite' }, yuklanmoqda ? ' · Yangilanmoqda…' : ''));

// Pastdagi menyudan «Retsept» bosilsa — bosh ekranga (punkt ichida qolib ketmasin).
export function retseptBosh() { ekran = null; qaytish = null; bosqichKor.clear(); }
// Audit 11.12: Telegram/telefon «Orqaga» — sahifadagi «‹» bilan bir xil (punkt bosqich ekranidan ochilgan bo'lsa — o'sha ekranga).
export function retseptOrqaga() { ekran = qaytish; qaytish = null; if (!ekran) bosqichKor.clear(); }
// Eski nom (testlar, ichki havolalar): 11.12 dan «Barcha punktlar va hisobotlar» ekrani yo'q — hammasi bosh ekranda.
export const retseptRoyxatlar = retseptBosh;
// Bosqich ekrani to'g'ridan (testlar uchun ham): 'kompyuter' | 'orash' | 'oson'.
export function retseptBosqich(b) { ekran = 'bosqich'; bosqich = b; qaytish = null; bosqichKor.clear(); }

export function retseptView(m, ctx) {
  const t = tayyorla(m, ctx);
  if (!t) return;
  const punktNom = (id) => (id && id === R.ichki ? MIJOZ_NOM : (R.punktlar.find((p) => p.id === id) || {}).nom || 'Punkt');
  const ochTo = (e, ich) => { qaytish = ekran === 'bosqich' ? 'bosqich' : null; ekran = e; if (e === 'mijoz') mijozBolim = 'bemorlar'; else if (ich) ichki = ich; ctx.rerender(true); };
  if (ekran === 'partiya' || ekran === 'hisobot' || ekran === 'punktlar' || ekran === 'ruxsat') {
    m.append(orqaTugma(ctx), h('h2', { class: 'bolim-s' }, { partiya: 'Partiyalar', hisobot: 'Berilgan dorilar', punktlar: 'Punktlar', ruxsat: 'Berish dorilari' }[ekran]));
    if (ekran === 'partiya') return partiyaView(m, ctx);
    if (ekran === 'hisobot') return hisobotView(m, ctx);
    if (ekran === 'ruxsat') return ruxsatView(m, ctx);
    return punktlarKarta(m, ctx, t.qil, t.qilX, false);
  }
  if (yuklashXato) m.append(h('div', { class: 'msg warn', role: 'status' }, 'Ro\'yxat yangilanmadi: ' + yuklashXato + '. Ko\'rinib turgani — eski nusxa.'));
  if (ekran === 'mijoz') return mijozView(m, ctx);
  const ts = toplamlar(R, korilganRasm);
  if (ekran === 'bosqich') return bosqichView(m, ctx, ts, punktNom, t, ochTo);
  if (ekran) {
    const tp = ts.find((x) => x.punktId === ekran.punktId && x.kun === ekran.kun);
    if (tp) return punktView(m, ctx, tp, punktNom(tp.punktId), t);
    ekran = null;   // to'plam endi yo'q (7 kun o'tdi)
    if (qaytish === 'bosqich') { ekran = 'bosqich'; qaytish = null; return bosqichView(m, ctx, ts, punktNom, t, ochTo); }
  }
  boshView(m, ctx, ts, punktNom, t, ochTo);
}

// Ishlar muhimligi: muddat → xato → rasm → o'rash → Oson → mijozlar (08.12; bosh ekrandagi «Diqqat» shu tartibda).
const ISH_TARTIB = { muddat: 0, xato: 1, rasm: 2, orash: 3, oson: 4, mijoz: 5 };
export const ishTartibla = (ishlar) => ishlar.map((x, i) => [x, i]).sort((a, b) => (ISH_TARTIB[a[0].tur] - ISH_TARTIB[b[0].tur]) || (a[1] - b[1])).map(([x]) => x);

// 11.12 (egasi tanlagan «B — Bosqichlar»): bosqichlar bo'yicha to'plamlar (sof — test). kompyuter — DMED'da navbatda bemor yoki
// ko'rilmagan rasm bor; orash — berilgan, o'ralmagan bemor bor; oson — o'rash tugagan, Oson'dan chiqarilmagani bor (navbatda bemor
// qolgan bo'lsa ham — Oson bo'limida ogohlantirish bilan). son — plitka va yorliqdagi bemorlar soni (Oson'ga aptekadagi mijozlar ham).
export function bosqichToplamlar(ts, mijozQolgan = 0) {
  // Audit 11.12: Oson — hamma bemor berilgandan keyin (keyingiIsh/retseptIshlar qoidasi); kompyuter sanog'iga ko'rilmagan rasm ham kiradi.
  const kompyuter = ts.filter((t) => t.navbat || t.rasm), orash = ts.filter((t) => t.oralmagan), oson = ts.filter((t) => t.osonsiz && !t.oralmagan && !t.navbat);
  const yig = (xs, k) => xs.reduce((a, t) => a + t[k], 0);
  return { kompyuter, orash, oson, son: { kompyuter: yig(kompyuter, 'navbat') + yig(kompyuter, 'rasm'), orash: yig(orash, 'oralmagan'), oson: yig(oson, 'osonsiz') + mijozQolgan } };
}
const kunKatta = (k) => kunNom(k).replace(/^./, (c) => c.toUpperCase());
// Yangi kun tepada, bir kunda — punkt nomi bo'yicha.
const tartibla = (xs, punktNom) => xs.slice().sort((a, b) => (a.kun < b.kun ? 1 : a.kun > b.kun ? -1 : punktNom(a.punktId).localeCompare(punktNom(b.punktId))));

// Punkt qatoridagi 4 nuqta: keldi · berildi · o'raldi · Oson (yashil — bajarilgan, sariq — hozirgi, kulrang — hali emas).
const QADAM_NOM = { 2: 'kompyuterda berilmoqda', 3: 'o\'rash', 4: 'Oson\'dan chiqarish', 5: 'tugadi' };
function nuqtalar(t) {
  const qd = (n) => (t.qadam === n ? 'hoz' : t.qadam > n && t.berilgan ? 'bor' : 'yoq');
  return h('span', { class: 'rs-nuqta', role: 'img', 'aria-label': 'Bosqich: ' + (!t.jami ? 'bemorlar ajratilmagan' : t.qadam === 5 && !t.berilgan ? 'hech biriga berilmadi' : QADAM_NOM[t.qadam]) },
    ...['bor', qd(2), qd(3), qd(4)].map((c) => h('i', { class: c })));
}
// To'plam qatori izohi: «Bugun · 15 bemor · o'rash 4».
function toplamIzoh(t) {
  if (!t.jami) return kunKatta(t.kun) + ' · ' + (t.tugadi ? 'faqat rasm yoki xabar keldi' : 'xabar keldi — bemorlarni ajrating');
  const hozir = t.qadam === 2 ? 'kompyuterda ' + t.navbat : t.qadam === 3 ? 'o\'rash ' + t.oralmagan : t.qadam === 4 ? 'Oson ' + t.osonsiz
    : t.berilgan ? 'tugadi' : 'hech biriga berilmadi';
  return kunKatta(t.kun) + ' · ' + t.jami + ' bemor · ' + hozir;
}
// Bosilsa — punkt ichi, «Bemorlar» yorlig'i (to'liq ro'yxat); bosqichga — tepadagi plitkalar yoki punkt ichidagi yorliqlar. Muddat yaqin — sariq izoh.
function toplamQator(t, nom, ochTo) {
  return h('button', { type: 'button', class: 'yq rs-q' + (t.tugadi ? ' tugagan' : '') + (t.qoldi != null ? ' diqqat' : ''), onclick: () => ochTo({ punktId: t.punktId, kun: t.kun }, 'bemorlar') },
    kvadrat('punkt', t.tugadi ? 'kul' : 'yashil'),
    h('span', { class: 'yq-m' }, h('b', { 'data-asl': '' }, nom), h('span', { class: 'muted' }, toplamIzoh(t) + (t.qoldi != null ? ' · ' + muddatMatn(t.qoldi) : ''))),
    nuqtalar(t), h('span', { class: 'yq-o' }, ikon('oldinga')));
}
// Aptekadagi mijozlar qatori: 2 nuqta — berildi · Oson.
function mijozBoshQator(mj, jami, ochTo) {
  const qolgan = mj.qolgan.length;
  return h('button', { type: 'button', class: 'yq rs-q' + (qolgan ? '' : ' tugagan'), onclick: () => ochTo('mijoz') },
    kvadrat('mijoz', qolgan ? 'kok' : 'kul'),
    h('span', { class: 'yq-m' }, h('b', {}, MIJOZ_NOM), h('span', { class: 'muted' }, jami + ' mijoz · ' + (qolgan ? 'Oson ' + qolgan : 'hammasi Oson\'dan chiqarilgan'))),
    h('span', { class: 'rs-nuqta', role: 'img', 'aria-label': 'Bosqich: ' + (qolgan ? 'Oson\'dan chiqarish' : 'tugadi') }, h('i', { class: 'bor' }), h('i', { class: qolgan ? 'hoz' : 'bor' })),
    h('span', { class: 'yq-o' }, ikon('oldinga')));
}
// «Diqqat»: muddat tugayapti, xato, ko'rilmagan rasm — bosilsa punktning Bemorlar yorlig'i.
const DIQQAT = {
  muddat: ['soat', 'qizil', (x) => muddatMatn(x.t.qoldi) + ' · ' + x.n + ' bemor navbatda'],
  xato: ['ogoh', 'qizil', (x) => x.n + ' bemorda xato — ro\'yxatdagi yozuvni tuzating'],
  rasm: ['xabar', 'sariq', (x) => x.n + ' ta rasm ko\'rilmagan — bemorlarni ajrating'] };
// Bosqich plitkalari: Kompyuterda · O'rash · Oson. Hozirgi qo'l ishi (o'rash, keyin Oson) ramka bilan.
function plitkalar(son, ochB) {
  const hoz = son.orash ? 'orash' : son.oson ? 'oson' : son.kompyuter ? 'kompyuter' : null;
  return h('div', { class: 'rs-plit' }, ...[['kompyuter', 'Kompyuterda', 'soat', 'kul'], ['orash', 'O\'rash', 'dori', 'sariq'], ['oson', 'Oson', 'kassa', 'kok']]
    .map(([k, l, ik, rang]) => h('button', { type: 'button', class: 'rs-p' + (k === hoz ? ' hoz' : '') + (son[k] ? '' : ' bosh'), onclick: () => ochB(k) },
      kvadrat(ik, rang), h('b', {}, String(son[k])), h('span', {}, l))));
}

// Bosh ekran: plitkalar, «Diqqat», punkt ro'yxatlari (nuqtalar bilan), tugaganlar (yig'ilgan) va «Boshqa».
function boshView(m, ctx, ts, punktNom, t, ochTo) {
  jonliBoshla(ctx);
  const mj = mijozOsonJami(R.bemorlar, R.ichki);
  const mijozlar = R.bemorlar.filter((z) => mijozmi(z) && berilganmi(z));
  const bt = bosqichToplamlar(ts, mj.qolgan.length);
  const ochB = (b) => { bosqich = b; bosqichKor.clear(); ochTo('bosqich'); };
  // Sarlavha va sana — ilovaning tepa paneli («Retseptlar · Juma, 11-dekabr»); bu yerda faqat jonli belgi va «+ Kiritish».
  m.append(h('div', { class: 'rs-bosh' }, jonliBelgi(),
    R.punktlar.length ? h('button', { type: 'button', class: 's rs-kirit', 'aria-label': 'Qog\'ozdan kiritish (punkt o\'zi olib keldi)', onclick: () => qogozSheet(ctx, t.qilX) }, '+ Kiritish') : null));
  m.append(plitkalar(bt.son, ochB));
  const diqqat = ishTartibla(retseptIshlar(ts, 0).filter((x) => DIQQAT[x.tur]));
  m.append(...bolimlar([{ nom: 'Diqqat', qatorlar: diqqat.map((x) => {
    const [ik, rang, izoh] = DIQQAT[x.tur];
    return { ikon: ik, rang, diqqat: true, l: h('span', {}, asl(punktNom(x.t.punktId)), ' · ' + kunNom(x.t.kun)), izoh: izoh(x),
      onclick: () => ochTo({ punktId: x.t.punktId, kun: x.t.kun }, 'bemorlar') };
  }) }]));
  const ochiq = tartibla(ts.filter((x) => !x.tugadi), punktNom), tugagan = tartibla(ts.filter((x) => x.tugadi), punktNom);
  const mijozOchiq = mj.qolgan.length > 0;
  const qatorlar = [...ochiq.map((x) => toplamQator(x, punktNom(x.punktId), ochTo)), mijozOchiq ? mijozBoshQator(mj, mijozlar.length, ochTo) : null].filter(Boolean);
  m.append(h('section', { class: 'yb', 'aria-label': 'Punkt ro\'yxatlari' }, h('div', { class: 'rs-s' }, h('h2', { class: 'yb-s' }, 'Punkt ro\'yxatlari'),
    h('button', { type: 'button', class: 'link rs-yangila', onclick: t.yangila }, 'Yangilash')),
    qatorlar.length ? h('div', { class: 'card yb-r rs-royxat' }, ...qatorlar)
      : h('div', { class: 'card muted' }, ts.length ? '✓ Hamma ro\'yxat tugagan — pastda «Tugagan».' : 'So\'nggi 7 kunda punktlardan ro\'yxat kelmagan.'),
    qatorlar.length ? h('p', { class: 'muted rs-izoh' }, 'Nuqtalar: keldi · berildi · o\'raldi · Oson') : null));
  const tugQator = [...tugagan.map((x) => toplamQator(x, punktNom(x.punktId), ochTo)), !mijozOchiq && mijozlar.length ? mijozBoshQator(mj, mijozlar.length, ochTo) : null].filter(Boolean);
  if (tugQator.length) m.append(ochiladi('Tugagan · ' + tugQator.length, h('div', { class: 'rs-royxat' }, ...tugQator), { k: 'rs-tugagan', cls: 'karta rs-tug' }));
  const dir = ctx.x.rol === 'direktor';
  m.append(...bolimlar([{ nom: 'Boshqa', qatorlar: [
    { ikon: 'inventar', rang: 'binafsha', l: 'Partiyalar', izoh: 'Seriya va muddatlar', onclick: () => ochTo('partiya') },
    { ikon: 'diagramma', rang: 'sariq', l: 'Berilgan dorilar', izoh: 'Hisobot va Excel', onclick: () => ochTo('hisobot') },
    dir ? { ikon: 'punkt', rang: 'yashil', l: 'Punktlar', izoh: 'Qo\'shish, botga havola', onclick: () => ochTo('punktlar') } : null,
    dir ? { ikon: 'dori', rang: 'kok', l: 'Berish dorilari', izoh: 'Modda uchun qaysi dorilar', onclick: () => ochTo('ruxsat') } : null] }]));
  m.append(yordam('Punkt botga ro\'yxatni matn, rasm yoki QR kodli rasm qilib yuboradi. Kompyuter DMED\'da beradi, keyin o\'raysiz va Oson Apteka\'dan '
    + 'chiqarasiz. Tepadagi plitkani bossangiz — hamma punktning shu bosqichdagi bemorlari bitta ro\'yxatda. Hamma ma\'lumot 7 kundan keyin o\'chadi.'));
}

// Bosqich ekrani: tepada «Kompyuter · O'rash · Oson», ostida hamma punkt (va Oson'da — aptekadagi mijozlar) bo'limlari.
function bosqichView(m, ctx, ts, punktNom, t, ochTo) {
  jonliBoshla(ctx);
  const mj = mijozOsonJami(R.bemorlar, R.ichki);
  const bt = bosqichToplamlar(ts, mj.qolgan.length);
  if (!['kompyuter', 'orash', 'oson'].includes(bosqich)) bosqich = 'orash';
  const almash = (v) => { bosqich = v; bosqichKor.clear(); ctx.rerender(); };
  m.append(orqaTugma(ctx));
  m.append(h('div', { class: 'rs-seg' }, pills([['kompyuter', 'Kompyuter · ' + bt.son.kompyuter], ['orash', 'O\'rash · ' + bt.son.orash], ['oson', 'Oson · ' + bt.son.oson]],
    bosqich, almash, 'Bosqich')));
  m.append(jonliBelgi());
  const kalit = (x) => x.punktId + '|' + x.kun;
  // Shu safar ko'ringan bo'lim ishi tugasa ham turadi (belgini qaytarish mumkin); 7 kun o'tib o'chgani — yo'q.
  const kor = (xs) => { xs.forEach((x) => bosqichKor.add(kalit(x))); return tartibla(ts.filter((x) => bosqichKor.has(kalit(x))), punktNom); };
  const sar = (tp, izoh, ich) => bolimSar([asl(punktNom(tp.punktId)), ' · ' + kunNom(tp.kun)], izoh, () => ochTo({ punktId: tp.punktId, kun: tp.kun }, ich));
  if (bosqich === 'kompyuter') {
    const xs = tartibla(bt.kompyuter, punktNom);
    if (!xs.length) m.append(h('div', { class: 'card muted' }, '✓ Kompyuterda kutayotgan bemor yo\'q. Punkt ro\'yxat yuborsa — shu yerda chiqadi.'));
    xs.forEach((tp) => {
      const nav = tp.bemorlar.filter((z) => z.holat === 'navbat').sort((a, c) => a.n - c.n);
      m.append(sar(tp, nav.length ? nav.length + ' navbatda' : null, 'bemorlar'));
      if (tp.qoldi != null) m.append(h('span', { class: 'toplam-ogoh', role: 'note' }, '⏳ ' + muddatMatn(tp.qoldi) + ' — navbatdagilarni tezroq bering'));
      if (tp.rasm) m.append(h('button', { type: 'button', class: 's rs-rasm', onclick: () => ochTo({ punktId: tp.punktId, kun: tp.kun }, 'bemorlar') }, tp.rasm + ' ta rasm ko\'rilmagan — ochish'));
      if (nav.length) m.append(h('div', { class: 'card list' }, ...nav.map((z) => bemorQatorEl(z, ctx, t.qil, t.qilX))));
    });
    if (xs.length) m.append(h('p', { class: 'muted' }, 'Bemorlarni aptekadagi kompyuter DMED\'da beradi — berilgani o\'zi «O\'rash»ga o\'tadi.'));
    return;
  }
  if (bosqich === 'orash') {
    const xs = kor(bt.orash);
    if (!xs.length) {
      m.append(h('div', { class: 'card ok-tayyor' }, h('b', {}, '✓ O\'raladigan bemor yo\'q'),
        h('span', { class: 'muted' }, bt.son.kompyuter ? 'Kompyuterda ' + bt.son.kompyuter + ' bemor navbatda — berilgach shu yerda chiqadi.' : 'Kompyuter DMED\'da berganda shu yerda chiqadi.'),
        bt.son.oson ? h('button', { type: 'button', class: 'p', onclick: () => almash('oson') }, 'Oson\'dan chiqarishga o\'tish →') : null));
      return;
    }
    xs.forEach((tp) => {
      const b = tp.bemorlar.filter(berilganmi);
      m.append(sar(tp, b.filter((z) => z.oraldi).length + ' / ' + b.filter((z) => z.oraldi || z.holat === 'berildi').length, 'orash'));   // o'ralmay olib ketilgan sanalmaydi
      orashRoyxat(m, ctx, tp, t, null, true);   // bosqich ekranida har bo'limda uzun izoh takrorlanmaydi
    });
    if (bt.son.oson && !bt.son.orash) m.append(h('button', { type: 'button', class: 'p ok-tugma', onclick: () => almash('oson') }, 'Hammasi o\'ralgan — Oson\'dan chiqarishga o\'tish →'));
    return;
  }
  const xs = kor(bt.oson);
  if (mj.qolgan.length) bosqichKor.add('mijoz');
  if (!xs.length && !bosqichKor.has('mijoz')) {
    m.append(h('div', { class: 'card ok-tayyor' }, h('b', {}, '✓ Oson\'dan chiqariladigan narsa yo\'q'),
      h('span', { class: 'muted' }, bt.son.orash ? bt.son.orash + ' bemor hali o\'ralmagan — o\'ralgach shu yerda chiqadi.' : 'Punktlar dorisi o\'ralgach shu yerda chiqadi.')));
    return;
  }
  xs.forEach((tp) => { m.append(sar(tp, tp.osonsiz ? tp.osonsiz + ' bemor' : '✓', 'oson')); osonPunkt(m, ctx, tp, punktNom(tp.punktId), true); });
  if (bosqichKor.has('mijoz')) {
    m.append(bolimSar(MIJOZ_NOM, mj.qolgan.length ? mj.qolgan.length + ' mijoz' : '✓', () => ochTo('mijoz')));
    mijozUmumiy(m, ctx, mj, (zlar, v, amal) => qoyOson(ctx, zlar, v, amal));
  }
}
// Bosqich ekranidagi bo'lim sarlavhasi — bosilsa punkt (yoki mijozlar) sahifasi.
const bolimSar = (nom, izoh, onclick) => h('button', { type: 'button', class: 'rs-sar', onclick },
  h('b', {}, nom), izoh ? h('span', { class: 'rs-sar-iz' }, izoh) : null, h('span', { class: 'yq-o' }, ikon('oldinga')));

function punktView(m, ctx, tp, nom, t) {
  jonliBoshla(ctx);
  if (!['bemorlar', 'orash', 'oson'].includes(ichki)) ichki = 'bemorlar';
  m.append(orqaTugma(ctx));
  m.append(h('div', { class: 'punkt-bosh' }, h('h2', { class: 'bolim-s', 'data-asl': '' }, nom + ' · ' + kunQisqa(tp.kun)),
    h('div', { class: 'muted' }, tp.jami + ' bemor · ro\'yxat ' + vaqt(tp.vaqt) + ' da keldi')));
  m.append(pills([['bemorlar', 'Bemorlar'], ['orash', 'O\'rash' + (tp.oralmagan ? ' · ' + tp.oralmagan + ' qoldi' : '')], ['oson', 'Oson' + (tp.osonsiz ? ' · ' + tp.osonsiz + ' qoldi' : '')]],
    ichki, (v) => { ichki = v; ctx.rerender(); }, 'Bo\'lim'));
  m.append(jonliBelgi());
  if (ichki === 'orash') orashRoyxat(m, ctx, tp, t, () => { ichki = 'oson'; ctx.rerender(); });
  else if (ichki === 'oson') osonPunkt(m, ctx, tp, nom, false, () => { ichki = 'orash'; ctx.rerender(); });
  else m.append(bemorlarKarta(tp, ctx, t.qil, t.qilX));
  const amallar = amallarRoyxati(tp, nom, ctx, t.qil);
  m.append(h('div', { class: 'grid2' }, h('button', { class: 's', onclick: t.yangila }, 'Yangilash'),
    amallar.length ? h('button', { class: 's', onclick: () => sheet(nom + ' · ' + kunQisqa(tp.kun), (box, close) => box.append(
      ...amallar.flatMap(([l, f, izoh]) => [h('button', { onclick: () => { close(); f(); } }, l),
        izoh ? h('div', { class: 'muted', style: 'font-size:13px;margin:-4px 0 4px' }, izoh) : null].filter(Boolean)))) }, 'Boshqa amallar') : null));
}

// «Punktga xabar: tayyor» matni — server punktga_xabar bilan bir xil (tasdiq oynasida aynan nima borishi ko'rinsin).
export function punktXabarMatni(bemorlar, kun, apteka = '') {
  const jami = bemorlar.length, tayyor = bemorlar.filter(berilganmi).length, olindi = bemorlar.filter((z) => z.holat === 'olindi').length;
  const ochilmagan = bemorlar.filter((z) => z.holat === 'ochilmadi').sort((a, b) => a.n - b.n)
    .map((z) => z.n + ') ' + (z.ism || 'ismsiz') + ' — ' + (z.sabab || ''));
  return (apteka ? apteka + '\n' : '') + kunQisqa(kun) + ' ro\'yxat: ' + jami + ' tadan ' + tayyor + ' tasi tayyor'
    + (olindi ? ' (' + olindi + ' tasi olib ketildi)' : '') + (tayyor > olindi ? '.\n✅ Tayyor — olib ketishingiz mumkin.' : '.')
    + (ochilmagan.length ? '\nOchilmadi:\n' + ochilmagan.join('\n') : '');
}
// Shu telefonda yuborilgan «tayyor» xabarlar (punkt|kun → vaqt): qayta bosilsa — ogohlantiriladi (har bosish yangi xabar).
const xabarYuborilgan = new Map();

// Kam ishlatiladigan amallar — «Boshqa amallar» oynasida.
function amallarRoyxati(tp, nom, ctx, qil) {
  const b = tp.bemorlar;
  const xk = tp.punktId + '|' + tp.kun;
  // Audit 10.11: «tayyor» xabari — matnni ko'rsatib tasdiq; shu telefondan oldin yuborilgan bo'lsa — aytiladi.
  const xabarYubor = async () => {
    const oldin = xabarYuborilgan.get(xk);
    // Telegram tasdiq oynasi 250 belgidan keyin kesadi — avval savol, keyin xabar matni.
    const ha = await tasdiqlash((oldin ? 'Bu xabar ' + vaqt(oldin) + ' da yuborilgan edi — yana yuborilsa, punktga ikkinchi xabar boradi. ' : '')
      + nom + ' punktiga yuborilsinmi?\n\n' + punktXabarMatni(b, tp.kun));
    if (!ha) return;
    const r = await qil('punktgaXabar', tp.punktId, tp.kun);
    if (r) { xabarYuborilgan.set(xk, Date.now()); ctx.toast('Punktga yuborildi ✓'); }
  };
  return [
    tp.navbat ? ['Hammasi berildi (qog\'ozda berilgan)', () => tasdiqlash('Navbatdagi (xatosiz) hamma bemorlar "Berildi" bo\'lsinmi? Diqqat: aptekadagi kompyuter ularni endi DMED\'da OCHMAYDI va dorilari yozilmaydi — faqat dori DMED\'siz (qog\'ozda) berilgan bo\'lsa bosing.').then((ha) => ha && qil('bemorlarHammasi', tp.punktId, tp.kun, 'berildi'))] : null,
    b.some((z) => z.holat === 'berildi') ? ['Hammasini punkt olib ketdi', () => tasdiqlash('Berilganlarning hammasini punkt olib ketdimi?').then((ha) => ha && qil('bemorlarHammasi', tp.punktId, tp.kun, 'olindi'))] : null,
    b.length ? ['Punktga xabar: «tayyor»', xabarYubor] : null,
    // 28.10: direktorga shu punkt + kunning to'liq ro'yxati (JSHSHIR, kod, MNN, doza, soni, berilmadi/chiqmadi, izoh) — Telegram'ga.
    // Audit 10.11: fayl chatda muddatsiz qoladi — izoh.
    ctx.x.rol === 'direktor' && b.length ? ['Excel (to\'liq) — Telegram\'ga', () => ctx.amal('punktRoyxatExcel', tp.punktId, tp.kun)
      .then((r) => r && ctx.toast('Excel Telegram\'ga yuborildi ✓ — olib ketilgach chatdan o\'chiring')),
    'Faylda to\'liq JSHSHIR va kodlar bor. Fayl chatda qoladi — punkt olib ketgach uni chatdan o\'chiring.'] : null
    // 10.11: «Kengaytma uchun nusxa» olib tashlandi — kengaytma ro'yxatni serverdan o'zi oladi (0.6.0), telefon to'liq JSHSHIR olmaydi.
  ].filter(Boolean);
}

function bemorlarKarta(tp, ctx, qil, qilX) {
  const b = tp.bemorlar;
  const c = (hl) => b.filter((z) => z.holat === hl).length;
  const card = h('div', { class: 'card list' },
    // Dizayn A (29.10): jarayon chizig'i (yashil — berildi/olib ketildi, qizil — chiqmadi) va holat belgilari.
    h('div', { class: 'jarayon', role: 'img', 'aria-label': (c('berildi') + c('olindi')) + ' ta berildi, ' + c('ochilmadi') + ' ta chiqmadi, ' + c('navbat') + ' ta navbatda' },
      h('i', { style: 'width:' + (b.length ? (c('berildi') + c('olindi')) / b.length * 100 : 0) + '%;background:var(--kirim)' }),
      h('i', { style: 'width:' + (b.length ? c('ochilmadi') / b.length * 100 : 0) + '%;background:var(--chiqim)' })),
    h('div', { class: 'belgilar' },
      c('berildi') ? h('span', { class: 'belgi ok' }, c('berildi') + ' berildi') : null,
      c('olindi') ? h('span', { class: 'belgi ok' }, c('olindi') + ' olib ketildi') : null,
      c('ochilmadi') ? h('span', { class: 'belgi yoq' }, c('ochilmadi') + ' chiqmadi') : null,
      c('navbat') ? h('span', { class: 'belgi nav' }, c('navbat') + ' navbatda') : null,
      tp.xatoli ? h('span', { class: 'belgi ogoh' }, tp.xatoli + ' tasida xato') : null,
      // Kim nechta berdi (kompyuter / qo'lda) — faqat berilganlar bo'lsa.
      ...[...b.reduce((mp, z) => { const k = berdiMatn(z); if (k) mp.set(k, { z, n: (mp.has(k) ? mp.get(k).n : 0) + 1 }); return mp; }, new Map()).values()]
        .map(({ z, n }) => h('span', { class: 'belgi kim' }, ...berdiQism(z), ': ' + n))));

  // Rasmlar: ko'rilmaganlari ajralib turadi.
  tp.xabarlar.filter((z) => z.tur === 'rasm').forEach((z) => {
    const kor = rasmKorilganmi(z, korilganRasm);
    card.append(h('div', { class: 'item' },
      h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', {}, 'Rasm · ' + vaqt(z.ts) + (z.matn ? ' · izoh bor' : '')),
        h('span', { style: 'color:' + (kor ? 'var(--accent)' : 'var(--warn)') + ';font-weight:600' }, kor ? 'Ko\'rildi ✓' : 'Ko\'rilmagan')),
      z.qr ? h('div', { class: 'muted', style: 'word-break:break-all' }, 'QR: ' + qrNiqob(z.qr).slice(0, 160)) : null,
      h('button', { class: kor ? 's' : 'p s', style: 'align-self:flex-start', onclick: () => rasmSheet(z, ctx, qil, qilX) }, kor ? 'Rasmni ko\'rish' : 'Ochish')));
  });

  if (!b.length && !tp.xabarlar.some((z) => z.tur === 'rasm')) card.append(h('div', { class: 'muted' }, 'Xabar keldi, lekin bemor topilmadi.'));
  b.slice().sort((a, z) => a.n - z.n).forEach((z) => card.append(bemorQatorEl(z, ctx, qil, qilX)));
  return card;
}
// Bemor qatori (punktning «Bemorlar» yorlig'i va «Kompyuter» bosqichi): ism, holat, JSHSHIR/kod niqobi, kim berdi, xato. Bosilsa — bemor oynasi.
function bemorQatorEl(z, ctx, qil, qilX) {
  const [l, col] = HOLAT[z.holat] || [z.holat, 'var(--muted)'];
  return h('button', { class: 'item', style: 'text-align:left;background:none;border-radius:0;padding:10px 0;height:auto;display:flex;flex-direction:column;align-items:stretch;gap:2px;font-weight:400',
      onclick: () => bemorSheet(z, ctx, qil, qilX) },
      h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', { style: 'font-weight:600', 'data-asl': '' }, z.n + ') ' + (z.ism || 'Ismsiz')), h('span', { style: 'color:' + col + ';white-space:nowrap;font-weight:600' }, l)),
      h('span', { class: 'muted' }, bemorQatori(z) + (z.sabab ? ' · ' + z.sabab : '')),
      berdiBelgi('span', z),
      ismOgoh(z) ? h('span', { style: 'color:var(--warn);font-size:13px;font-weight:600' }, '⚠ Ism mos emas — ro\'yxatda: ', h('span', { 'data-asl': '' }, z.yozilgan)) : null,
      z.xato && z.xato.length ? h('span', { style: 'color:var(--warn);font-size:13px;font-weight:600' }, 'Xato: ' + z.xato.join(', ')) : null);
}

// Qadoqlash: berilgan bemorlar — har biriga berilgan dorilar; qog'ozga o'ragach "O'raldi ✓". Belgi serverda saqlanadi.
// Bir necha xodim birga o'raydi: ekran ochiq turganda har 5 soniyada belgilar (qadoq_holat — yengil, JSHSHIR va kodlarsiz)
// olinadi — boshqa xodim qo'ygan belgi kim qo'ygani bilan shu telefonda ham chiqadi. Tartib raqam bo'yicha, belgi qo'yilganda qatorlar sakramaydi.
// Dori nomi — ta'sir etuvchi modda va doza ("Asetilsalitsil kislotasi 150 mg"; foydalanuvchi: "Trombopol emas"). Kengaytma xpn'da
// shuni yuboradi; xpn bo'lmasa — "Modda nomi yo'q" (savdo nomi emas). Savdo nomi (bergan dorimiz) hech qayerda ko'rsatilmaydi.
const doriNomi = (d) => (d.xpn && String(d.xpn).trim().length > 1 ? String(d.xpn).trim() : 'Modda nomi yo\'q');
// Audit 11.11: kasr soni (sirop 1,5) — vergul bilan, 3 xonagacha (float shovqinisiz).
const sonDona = (n) => String(Math.round(Number(n) * 1000) / 1000).replace('.', ',');
const doriMatni = (d) => doriNomi(d) + (d.berilmadi ? ' — berilmadi' : d.soni != null ? ' — ' + sonDona(d.soni) + ' dona' : '')
  // 10.11: reimbursatsiya partiyalarida yo'q modda — oddiy retsept (kassa orqali sotiladi), Oson'dan chiqarishga qo'shilmaydi.
  + (d.oddiy && !d.berilmadi ? ' · oddiy retsept — Oson\'dan chiqarilmaydi' : '');
const JONLI = 5e3;
let jonli = null;          // setInterval
let jonliCtx = null;
let jonliBand = false;
let jonliVaqt = 0;         // oxirgi muvaffaqiyatli yangilanish
let kechikkan = false;     // o'zgarish bor, lekin foydalanuvchi aylantirayotgan edi — keyingi navbatda chiziladi
const kutilmoqda = new Set();   // shu telefonda bosilgan, server javobi kelmagan bemorlar — jonli yangilanish ularga tegmaydi
let mahalliyVaqt = 0;           // oxirgi o'z belgimiz serverga yetgan payt: undan oldin boshlangan so'rov javobi e'tiborsiz
let aylanish = 0;               // foydalanuvchi sahifani aylantirgan/tekkan payt — shu payt qayta chizilmaydi
if (typeof window !== 'undefined') ['scroll', 'touchstart', 'touchmove'].forEach((t) => window.addEventListener(t, () => { aylanish = Date.now(); faol = Date.now(); }, { passive: true }));
// Audit 06.11: ekran ochiq qolib, hech kim tegmasa — 5 daqiqadan keyin jonli so'rovlar to'xtaydi (har 5 s so'rov Supabase bepul
// chegarasini — oyiga 500 ming — tugatib qo'ymasin); tegilishi bilan (bosish, aylantirish, yozish) yana boshlanadi.
const JIM = 5 * 60e3;
let faol = Date.now();
if (typeof window !== 'undefined') ['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, () => { faol = Date.now(); }, { passive: true }));

function jonliYangila() {
  if (!jonliCtx || jonliBand || yuklanmoqda) return;
  jonliBand = true;
  const boshlandi = Date.now();
  jonliCtx.oqi('qadoqHolat').then((list) => {
    if (boshlandi < mahalliyVaqt) return;
    jonliVaqt = Date.now();
    if (qadoqQosh(list)) { if (Date.now() - aylanish > 1200) jonliCtx.rerender(); else kechikkan = true; }
  }, () => {})
    .finally(() => { jonliBand = false; });
}
function jonliBoshla(ctx) {
  jonliCtx = ctx;
  faol = Date.now();
  if (jonli) return;
  jonli = setInterval(() => {
    // Qadoqlash ekrani yopilgan — to'xtaymiz; ilova fonda — so'rov yubormaymiz.
    if (!document.getElementById('qadoq-jonli')) { clearInterval(jonli); jonli = null; return; }
    if (document.hidden) return;
    if (Date.now() - faol > JIM) return;   // hech kim ishlatmayapti
    if (kechikkan && Date.now() - aylanish > 1200) { kechikkan = false; jonliCtx.rerender(); }
    // Bosh ekran va «Bemorlar» — yangi ro'yxat va navbatdagi bemorlar ham kerak: 30 s da bir marta to'liq ro'yxat (yengil so'rov
    // ularni bermaydi); foydalanuvchi aylantirayotgan paytda emas. O'rash, Oson, mijozlar — har 5 s yengil belgilar.
    if (toliqYuklash()) { if (!yuklanmoqda && Date.now() - yuklandi > ESKIRISH && Date.now() - aylanish > 1200) yukla(jonliCtx); return; }
    jonliYangila();
  }, JONLI);
}
// Kelgan belgilarni ro'yxatga qo'shish. Yangi berilgan yoki navbatga qaytarilgan bemor bo'lsa — to'liq ro'yxat qayta olinadi.
function qadoqQosh(list) {
  if (!R || !Array.isArray(list)) return false;
  const byId = new Map(R.bemorlar.map((z) => [z.id, z]));
  const ids = new Set(list.map((y) => y.id));
  let ozgardi = false;
  list.forEach((y) => {
    const z = byId.get(y.id);
    if (!z || kutilmoqda.has(y.id)) return;
    ['holat', 'oraldi', 'oraldiKim', 'oson', 'osonKim', 'berdi', 'qolda'].forEach((k) => { if (z[k] !== y[k]) { if (y[k] == null) delete z[k]; else z[k] = y[k]; ozgardi = true; } });
    if (JSON.stringify(z.dorilar || null) !== JSON.stringify(y.dorilar || null)) { z.dorilar = y.dorilar; ozgardi = true; }
    // 02.12: aslida berilgan dori — boshqa telefonda tanlangani ham.
    if (JSON.stringify(z.aslida || null) !== JSON.stringify(y.aslida || null)) { if (y.aslida == null) delete z.aslida; else z.aslida = y.aslida; ozgardi = true; }
  });
  if (list.some((y) => !byId.has(y.id)) || R.bemorlar.some((z) => (z.holat === 'berildi' || z.holat === 'olindi') && !ids.has(z.id))) yukla(jonliCtx);
  return ozgardi;
}

// Partiyalar (26.10): kompyuterlardagi kengaytma ro'yxati serverda sinxron — shu yerda faqat ko'rish (tahrirlash — kompyuterda,
// kengaytmaning "Partiyalar" sahifasida). Muddati o'tgan va 30 kun ichida tugaydigani yuqorida, ajratilgan.
let PART = null, partXato = null, partYuklanmoqda = false, partVaqt = 0;
// 07.11 (20261107180000_narx_kassa_partiya): har partiya — Oson'dagi dori, qoldiq, bir donasi qimmatroq analog, ogohlantirish.
let NAZ = null, nazXato = null, narxBand = false;
export function partiyaUnut() { PART = null; partXato = null; partYuklanmoqda = false; partVaqt = 0; NAZ = null; nazXato = null; narxBand = false; }
const muddatKun = (s) => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(s || '').trim());
  if (!m) return null;
  const t = Date.UTC(+m[3], +m[2] - 1, +m[1]), dt = new Date(t);
  if (dt.getUTCDate() !== +m[1] || dt.getUTCMonth() !== +m[2] - 1) return null;   // 31.02 — sana noto'g'ri
  return Math.floor((t - Date.parse(H.kunKey(Date.now()))) / 864e5);
};
function partiyaOson(ctx, z, direktor) {
  if (!z) return [];
  const el = [];
  const mos = z.mos.slice(0, 3);
  if (mos.length) {
    // Bir nomli generiklar (Navbahor, Radiks…) — ishlab chiqaruvchisi bilan ajraladi.
    el.push(h('div', { class: 'muted', style: 'font-size:13px' }, 'Oson\'da: ', ...mos.map((d, i) => h('span', {}, i ? '; ' : '', h('span', { 'data-asl': '' }, d.nom),
      z.mos.length > 1 && d.ishlab ? h('span', { 'data-asl': '' }, ' (' + String(d.ishlab).split(',')[0].replace(/\s*\(.*$/, '') + ')') : null,
      ' · ' + (Number(d.soni) > 0 ? qoldiqMatn(d.soni, d.dona) : 'qoldiq yo\'q') + (d.narx ? ' · ' + H.som(d.narx) : ''))),
    z.mos.length > 3 ? ' va yana ' + (z.mos.length - 3) + ' ta' : ''));
  }
  if (z.ogoh.includes('topilmadi')) el.push(h('div', { class: 'oson-otgan' }, 'Oson\'da bu nom topilmadi — Oson\'dagi nomi boshqacha bo\'lishi mumkin. Dori yo\'q bo\'lsa — partiyani kompyuterda to\'xtating.'));
  if (z.ogoh.includes('qoldiqsiz')) el.push(h('div', { class: 'oson-otgan' }, 'Oson\'da qoldiq yo\'q — berib bo\'lmaydi: boshqa partiyani faollashtiring yoki buni to\'xtating.'));
  if (z.ogoh.includes('narxsiz')) el.push(h('div', { class: 'muted', style: 'font-size:13px' }, 'Narx yozilmagan — bir modda va dozada bir nechta faol partiya bo\'lsa, kompyuter qaysi birini berishni so\'raydi.'));
  if (direktor) el.push(h('button', { class: 'link', onclick: () => partiyaNarxOyna(ctx, z) }, z.narx != null ? 'Narxni o\'zgartirish' : 'Narx yozish'));
  return el;
}
// Guruh (modda + doza) oxirida: faol partiyalar o'rniga bizda bor, bir donasi qimmatroq dorilar.
function qimmatroq(zs) {
  const bor = new Map();
  let ehtiyot = false;
  zs.forEach((z) => { if (z.ehtiyot) ehtiyot = true; z.analoglar.forEach((a) => { if (!bor.has(a.g)) bor.set(a.g, a); }); });
  if (ehtiyot && !bor.size) return [h('div', { class: 'muted', style: 'font-size:13px;margin-top:6px' }, 'Bu moddada brend almashtirish tavsiya etilmaydi — qimmatroq analog taklif qilinmaydi.')];
  if (!bor.size) return [];
  const rows = [...bor.values()].sort((a, b) => (b.dn || 0) - (a.dn || 0));
  return [h('div', { class: 'nz-qimmat' }, h('b', {}, 'Bizda qimmatroq (shu modda, shakl, doza):'),
    ...rows.map((a) => h('div', { class: 'line', style: 'padding:4px 0' }, h('span', {}, h('span', { 'data-asl': '' }, a.nom),
      h('span', { class: 'muted' }, ' · ' + qoldiqMatn(a.soni, a.dona) + ' · ' + H.som(a.narx))),
      h('b', { style: 'white-space:nowrap' }, H.som(a.dn) + '/dona' + (a.foiz != null ? ' (+' + a.foiz + '%)' : '')))),
    rows.some((a) => a.foiz == null) ? h('div', { class: 'muted', style: 'font-size:13px' }, 'Partiya dorisi Oson\'da topilmadi — narxi bilan solishtirilmadi, bizdagi shu modda va dozadagi dorilar.') : null)];
}
function partiyaNarxOyna(ctx, z) {
  sheet('Partiya narxi', (box, close) => {
    // 1 dona (tabletka) narxi — Qimmat dori rejimi har xil qadoqli partiyalarni shu bo'yicha solishtiradi (tekshiruv 07.11).
    const f = input('1 dona (tabletka) narxi, so\'m', { placeholder: z.taklif ? H.som(z.taklif) : '600', enterkeyhint: 'done' });
    f.qiymat(z.narx != null ? String(z.narx) : z.taklif != null ? String(Math.round(z.taklif)) : '');
    f.i.defaultValue = f.i.value;   // oldindan qo'yilgan qiymat — yopishda «yozganlaringiz o'chadi» deb so'ralmasin
    let band = false;
    // v === null — faqat «Narxni o'chirish»; bo'sh yoki noto'g'ri yozuv — xato (narx o'chib ketmasin).
    const saqla = async (v) => {
      if (band) return;
      const n = v == null ? null : H.pul(v);
      if (v != null && !(n > 0)) { f.xato('Narxni yozing — masalan: 600'); return; }
      // Ortiqcha nol yoki quti narxi yozilsa (Oson'dagi 1 dona narxidan 3 baravar farq) — so'raladi.
      if (n != null && z.taklif > 0 && (n > 3 * z.taklif || n < z.taklif / 3)
        && !(await tasdiqlash(H.som(n) + ' — Oson\'dagi 1 dona narxidan (' + H.som(z.taklif) + ') ancha farq qiladi. Quti emas, 1 dona narxini yozing. Shu narx to\'g\'rimi?'))) return;
      band = true;
      try {
        const r = await ctx.amalFon('partiyaNarx', z.id, n == null ? null : String(n));
        if (r != null) { ctx.toast(n == null ? 'Narx o\'chirildi' : 'Saqlandi ✓ — kompyuterlar bir necha daqiqada oladi'); partVaqt = 0; close(); ctx.rerender(); }
      } finally { band = false; }
    };
    box.append(h('b', { 'data-asl': '' }, z.savdoNomi || ''), h('div', { class: 'muted' }, (z.xpn || '') + ' · ' + (z.doza || '')),
      z.taklif != null ? h('div', { class: 'muted', style: 'margin:8px 0' }, 'Oson bo\'yicha 1 dona: ' + H.som(z.taklif)) : null,
      f.el, h('button', { class: 'p', onclick: () => saqla(f.i.value) }, 'Saqlash'),
      z.narx != null ? h('button', { class: 'link', onclick: () => saqla(null) }, 'Narxni o\'chirish') : null,
      h('div', { class: 'muted', style: 'font-size:13px;margin-top:8px' }, 'Qimmat dori rejimi: bir modda va dozada bir nechta faol partiya bo\'lsa — kompyuter 1 dona narxi balandini beradi. Hamma partiyaga 1 dona narxini yozing.'));
    f.i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saqla(f.i.value); } });
  }, { fokus: false });
}
function partiyaView(m, ctx) {
  // Audit 07.11: xatodan keyin 1 daqiqa kutiladi («Qayta urinish» — darhol); aks holda chizish → so'rov → xato → chizish to'xtovsiz.
  if (!partYuklanmoqda && ((!PART && !partXato) || Date.now() - partVaqt > 60000)) {
    partYuklanmoqda = true;
    Promise.all([
      ctx.oqi('partiyalar').then((r) => { PART = Array.isArray(r) ? r : []; partXato = null; }, (e) => { partXato = (e && e.message) || 'Ochilmadi'; }),
      ctx.server ? ctx.oqi('partiyaNazorat').then((r) => { NAZ = r && Array.isArray(r.partiyalar) ? r : null; nazXato = NAZ ? null : 'Server javobi tushunarsiz'; },
        (e) => { nazXato = (e && e.message) || 'Olinmadi'; }) : null])
      .finally(() => { partYuklanmoqda = false; partVaqt = Date.now(); ctx.rerender(); });
  }
  m.append(yordam('Partiyalar aptekadagi kompyuterda kiritiladi (kengaytma → "Partiyalar") va hamma kompyuterda bir xil bo\'ladi. Bu yerda — ko\'rish: qaysi dori qaysi seriya bilan yoziladi, muddati qachon tugaydi, Oson\'da bormi va bizda qimmatroq analogi bormi. Direktor partiya narxini shu yerda yozishi mumkin.'));
  const qayta = () => { partVaqt = 0; PART = PART || null; partXato = null; ctx.rerender(); };
  if (partXato) m.append(h('div', { class: 'msg warn', role: 'status' }, 'Partiyalar ochilmadi: ' + partXato + ' ', h('button', { class: 's', onclick: qayta }, 'Qayta urinish')));
  if (!PART) { m.append(h('div', { class: 'card muted' }, partXato ? 'Ochilmadi.' : 'Yuklanmoqda…')); return; }
  m.append(h('button', { class: 's', style: 'align-self:flex-start', onclick: qayta }, partYuklanmoqda ? 'Yangilanmoqda…' : 'Yangilash'));
  if (!PART.length) { m.append(h('div', { class: 'card muted' }, 'Hali partiya yo\'q. Aptekadagi kompyuterda kengaytmaning "Partiyalar" sahifasida kiriting — server kaliti kiritilgan bo\'lsa, shu yerda bir daqiqada paydo bo\'ladi.')); return; }
  const list = PART.map((p) => ({ p, kun: muddatKun(p.yaroqlilik) }));
  const otgan = list.filter((x) => x.p.faol !== false && x.kun != null && x.kun < 0);
  const yaqin = list.filter((x) => x.p.faol !== false && x.kun != null && x.kun >= 0 && x.kun <= 30);
  m.append(h('div', { class: 'card hero' }, h('div', { class: 'line', style: 'border:0' }, h('span', { class: 'muted' }, 'Faol partiyalar'),
    h('b', { class: 'big' }, String(list.filter((x) => x.p.faol !== false && !(x.kun != null && x.kun < 0)).length))),
    h('div', { class: 'muted' }, (otgan.length ? otgan.length + ' tasining muddati o\'tgan (ishlatilmaydi) · ' : '') + (yaqin.length ? yaqin.length + ' tasi 30 kunda tugaydi' : 'Muddati yaqin partiya yo\'q'))));
  const nz = new Map(((NAZ && NAZ.partiyalar) || []).map((z) => [z.id, z]));
  const direktor = ctx.x && ctx.x.rol === 'direktor';
  if (nazXato) m.append(h('div', { class: 'msg info' }, 'Oson qoldig\'i bilan solishtirib bo\'lmadi: ' + nazXato));
  if (NAZ) {
    const faol = NAZ.partiyalar.filter((z) => z.faol);
    const yoq = faol.filter((z) => z.ogoh.includes('topilmadi') || z.ogoh.includes('qoldiqsiz')).length;
    const narxsiz = faol.filter((z) => z.ogoh.includes('narxsiz')).length;
    const yoziladi = faol.filter((z) => z.narx == null && z.taklif != null).length;
    const qimmat = faol.filter((z) => z.analoglar.length && z.analoglar.some((a) => a.foiz != null)).length;
    m.append(h('div', { class: 'card' }, kartaSarlavha('Oson qoldig\'i bilan'),
      h('div', { class: yoq ? 'oson-otgan' : 'muted' }, yoq ? '⚠️ ' + yoq + ' ta faol partiya dorisi Oson\'da yo\'q yoki tugagan — pastda qizil yozuv bilan' : '✓ Faol partiyalar dorisi Oson\'da bor'),
      narxsiz ? h('div', { class: 'muted' }, narxsiz + ' ta partiyada narx yo\'q, bir modda va dozada bir nechta faol partiya — Qimmat dori rejimi har safar so\'raydi') : null,
      qimmat ? h('div', { class: 'muted' }, qimmat + ' ta partiya o\'rniga bizda bir donasi qimmatroq dori bor — pastda «Bizda qimmatroq»') : null,
      direktor && yoziladi ? h('button', { class: 's', disabled: narxBand ? '' : null, onclick: async () => {
        if (narxBand || !(await tasdiqlash(yoziladi + ' ta partiyaga Oson\'dagi 1 dona narxi yozilsinmi? Kompyuterlar bir necha daqiqada oladi.'))) return;
        narxBand = true; ctx.rerender();
        try {
          const r = await ctx.amalFon('partiyaNarxOson');
          // Audit 07.11: tarmoq qayta yuborsa server «takror» qaytaradi (son emas).
          if (r && r.takror) ctx.toast('Avvalgi urinishda saqlangan ✓');
          else if (typeof r === 'number') ctx.toast(r + ' ta partiyaga narx yozildi ✓');
          if (r != null) partVaqt = 0;
        } finally { narxBand = false; ctx.rerender(); }
      } }, narxBand ? 'Yozilmoqda…' : 'Narxi yo\'qlarga Oson narxini yozish — 1 dona (' + yoziladi + ' ta)') : null));
  }
  const holat = (x) => x.p.faol === false ? ['To\'xtatilgan', 'var(--muted)']
    : x.kun == null ? ['Sana noto\'g\'ri', 'var(--warn)'] : x.kun < 0 ? ['Muddati o\'tgan', 'var(--err, #B42318)']
      : x.kun <= 30 ? [x.kun === 0 ? 'Bugun tugaydi' : x.kun + ' kunda tugaydi', 'var(--warn)'] : ['Faol', 'var(--accent)'];
  const tartib = (x) => (x.p.faol === false ? 4 : x.kun != null && x.kun < 0 ? 0 : x.kun != null && x.kun <= 30 ? 1 : 2);
  // XPN + doza bo'yicha guruh: bitta moddaga bir nechta partiya bo'lsa (Trombopol va Kardiomagnil) — birga ko'rinadi.
  const guruh = new Map();
  list.sort((a, b) => tartib(a) - tartib(b) || String(a.p.xpn).localeCompare(String(b.p.xpn))).forEach((x) => {
    const k = String(x.p.xpn || '').trim() + ' ' + String(x.p.doza || '').trim();
    if (!guruh.has(k)) guruh.set(k, []);
    guruh.get(k).push(x);
  });
  guruh.forEach((xs, k) => {
    m.append(h('div', { class: 'card list' }, kartaSarlavha(k), ...xs.map((x) => {
      const [matn, rang] = holat(x);
      return h('div', { class: 'item', style: x.p.faol === false ? 'background:var(--fill)' : '' },
        h('div', { class: 'line', style: 'border:0;padding:0' }, h('b', {}, x.p.savdoNomi || '—'), h('span', { style: 'color:' + rang + ';font-weight:600;white-space:nowrap' }, matn)),
        h('div', { class: 'muted' }, 'Seriya ' + (x.p.seriya || '—') + ' · ' + (x.p.ishlabChiqarilgan || '?') + ' – ' + (x.p.yaroqlilik || '?') + (x.p.narx ? ' · narx (1 dona): ' + x.p.narx + ' so\'m' : '')),
        ...partiyaOson(ctx, nz.get(x.p.id), direktor));
    }), ...qimmatroq(xs.map((x) => nz.get(x.p.id)).filter((z) => z && z.faol))));
  });
  if (NAZ) m.append(h('div', { class: 'muted' }, 'Oson\'dagi dori — partiya savdo nomining birinchi so\'zi va dozasi bo\'yicha topiladi. «Bizda qimmatroq» — shu modda, shakl va dozada bir donasi kamida 5% qimmat, qoldig\'i bor dori. Reimbursatsiyada berish uchun u DMED «Торговое название» ro\'yxatida chiqishi va kompyuterda partiya qilib kiritilishi kerak.'));
}

// Berilgan dorilar hisoboti (27.10): davr bo'yicha qaysi modda qancha berildi — jami va punktlar kesimida, Excel Telegram'ga.
// Ma'lumot serverda alohida saqlanadi (bemor ma'lumotisiz), 7 kundan keyin ham qoladi. Savdo nomi ko'rsatilmaydi.
let HIS = { kalit: '', list: null, xato: null, yuklanmoqda: false, davr: 'oy', vaqt: 0 };
function hisobotDavr(davr) {
  const bugun = H.kunKey(Date.now()), oy = bugun.slice(0, 7);
  if (davr === 'bugun') return [bugun, bugun, 'Bugun'];
  if (davr === 'hafta') return [H.kunQosh(bugun, -6), bugun, '7 kun'];
  if (davr === 'otgan') { const o = H.oyQosh(oy, -1); return [o + '-01', H.oyOxirgiKun(o), 'O\'tgan oy']; }
  return [oy + '-01', bugun, 'Shu oy'];
}
function hisobotView(m, ctx) {
  const [dan, gacha] = hisobotDavr(HIS.davr), kalit = dan + ':' + gacha;
  if ((HIS.kalit !== kalit || Date.now() - HIS.vaqt > 60000) && !HIS.yuklanmoqda) {
    HIS = { ...HIS, kalit, list: HIS.kalit === kalit ? HIS.list : null, xato: null, yuklanmoqda: true, vaqt: Date.now() };
    ctx.oqi('dorilarHisobot', dan, gacha).then((r) => { if (HIS.kalit === kalit) HIS.list = Array.isArray(r) ? r : []; },
      (e) => { if (HIS.kalit === kalit) HIS.xato = (e && e.message) || 'Ochilmadi'; })
      .finally(() => { HIS.yuklanmoqda = false; ctx.rerender(); });
  }
  m.append(yordam('Berilgan dorilar: qaysi ta\'sir etuvchi modda (doza bilan) qancha berilgani — jami va har punkt alohida. Ma\'lumot bemor ismi va kodlarisiz saqlanadi, 7 kundan keyin ham qoladi.'));
  m.append(pills([['bugun', 'Bugun'], ['hafta', '7 kun'], ['oy', 'Shu oy'], ['otgan', 'O\'tgan oy']], HIS.davr, (v) => { HIS.davr = v; ctx.rerender(); }, 'Davr'));
  m.append(h('div', { class: 'muted' }, sana(dan + 'T12:00:00+05:00') + (dan !== gacha ? ' — ' + sana(gacha + 'T12:00:00+05:00') : '')));
  if (HIS.xato) { m.append(h('div', { class: 'msg warn', role: 'status' }, 'Hisobot ochilmadi: ' + HIS.xato + ' ', h('button', { class: 's', onclick: () => { HIS.kalit = ''; ctx.rerender(); } }, 'Qayta urinish'))); return; }
  // Audit 07.11: davr almashtirilganda eski davr so'rovi hali kelmagan bo'lsa — eski ro'yxat yangi davr ostida ko'rinmasin.
  if (!HIS.list || HIS.kalit !== kalit) { m.append(h('div', { class: 'card muted' }, 'Yuklanmoqda…')); return; }
  if (!HIS.list.length) { m.append(h('div', { class: 'card muted' }, 'Bu davrda berilgan dori yo\'q.')); return; }
  // Server har punkt + XPN matni bo'yicha beradi — rus va o'zbek nomi (H.xpnGuruh) bu yerda bitta qatorga qo'shiladi (03.11).
  const qosh = (map, r) => {
    const nom = doriNomi(r), k = H.xpnGuruh(nom), j = map.get(k) || { nom, soni: 0, bemor: 0 };
    j.nom = H.xpnAfzal(j.nom, nom); j.soni += Number(r.soni) || 0; j.bemor += Number(r.bemor) || 0; map.set(k, j);
  };
  const jami = new Map();
  HIS.list.forEach((r) => qosh(jami, r));
  const qatorlar = [...jami.values()].sort((a, b) => b.soni - a.soni);
  m.append(h('div', { class: 'card list' }, kartaSarlavha('Jami · ' + qatorlar.length + ' xil dori'),
    ...qatorlar.map((j) => h('div', { class: 'line' }, h('span', { 'data-asl': '' }, j.nom), h('b', { style: 'white-space:nowrap' }, sonDona(j.soni) + ' dona')))));
  const punktlar = new Map();
  HIS.list.forEach((r) => { const k = r.ichki ? MIJOZ_NOM : r.punkt; if (!punktlar.has(k)) punktlar.set(k, new Map()); qosh(punktlar.get(k), r); });
  punktlar.forEach((map, nom) => { const rows = [...map.values()].sort((a, b) => b.soni - a.soni);
    m.append(ochiladi(nom, rows.map((r) => h('div', { class: 'line' }, h('span', { 'data-asl': '' }, r.nom), h('b', { style: 'white-space:nowrap' }, sonDona(r.soni) + ' dona'))),
      { k: 'hisobot-' + nom, cls: 'karta list', izoh: sonDona(rows.reduce((a, r) => a + Number(r.soni), 0)) + ' dona' })); });
  // 07.11 tun: Telegram 8.0+ — to'g'ridan telefonga (bemor ma'lumoti yo'q hisobot); eski Telegram — avvalgidek bot orqali.
  m.append(...yuklashTugmalari(ctx, { tur: 'dorilar_excel', args: [dan, gacha], botga: () => ctx.amal('dorilarExcel', dan, gacha) }));
}

// Belgi darhol ko'rinadi; server javobidan keyin hamma telefonda. Kimdir oldinroq o'ragan bo'lsa — uning belgisi qoladi.
function oraldiBelgila(ctx, z, v) {
  const eski = { oraldi: z.oraldi, oraldiKim: z.oraldiKim };
  kutilmoqda.add(z.id);
  if (v) { z.oraldi = z.oraldi || Date.now(); z.oraldiKim = z.oraldiKim || ctx.x.ism; } else { delete z.oraldi; delete z.oraldiKim; }
  ctx.rerender();
  // Audit 10.11: fonda (amalFon) — umumiy «band» qulfi yo'q: 20 bemorni ketma-ket o'raganda keyingi bosish rad etilmaydi.
  fon(ctx)('bemorOraldi', z.id, v).then((r) => {
    kutilmoqda.delete(z.id);
    mahalliyVaqt = Date.now();
    if (r === null) { Object.assign(z, eski); if (!eski.oraldi) { delete z.oraldi; delete z.oraldiKim; } ctx.rerender(); yukla(ctx); }
    jonliYangila();
  });
}
// 08.12 (egasi tanlagan «C + A»): har modda uchun dori OLDINDAN tanlangan (oxirgi tanlov / direktor ro'yxati / saqlangani). Hamma dori
// tayyor bo'lsa — bitta bosishda saqlanadi (aslida + O'raldi), aks holda «Qaysi dori berildi?» oynasi. Natija: O'raldi qatorlari (sof — test).
export function orashTayyor(z, tanlov) {
  const qs = aslidaBoshlangich(z, tanlov);
  // DMED soni o'zgargan (eskirgan) qator o'z-o'zidan saqlanmaydi — oyna ochilib, xodim sonni ko'zdan kechiradi.
  const tayyor = qs.every((q) => q.dori && !q.eskirgan && q.soni > 0 && q.soni < 1e6 && (q.birlik !== 'dona' || Number.isInteger(q.soni)));
  return { qs, tayyor, saqlangan: qs.length > 0 && qs.every((q) => q.saqlangan) };
}
const aslidaQatorlar = (qs) => qs.map((q) => ({ mnn: q.mnn, mnnNom: q.mnnNom, dmed: q.dmed, ...(q.dori.g ? { g: q.dori.g } : { yoq: true }),
  nom: q.dori.nom, ...(q.dori.ishlab ? { ishlab: q.dori.ishlab } : {}), ...(q.dori.dona ? { dona: q.dori.dona } : {}),
  soni: Math.round(q.soni * 1000) / 1000, birlik: q.birlik }));
// 11.12 (egasi: «bitta bemor turadi, o'radimni bossa keyingiga o'tadi — umumiy ro'yxat uchun boshqa bo'limga o'tish kerak»; tanlagan
// «B»): hamma bemor bitta ro'yxatda, har biri ostida dorisi; chapdagi doirachani bosish — «O'raldi». Dori tayyor bo'lsa darhol saqlanadi,
// bo'lmasa oyna ochiladi; o'ralganni bosish — belgini olib tashlash (tasdiq bilan). Qator o'z joyida qoladi (sakramaydi).
function orashBos(ctx, z0) {
  if (orashBand.has(z0.id)) return;
  if (z0.oraldi) {
    return tasdiqlash('"O\'raldi" belgisi olib tashlansinmi?' + (z0.oraldiKim ? ' (' + z0.oraldiKim + ' qo\'ygan)' : ''))
      .then((ha) => { const z = (R && R.bemorlar.find((x) => x.id === z0.id)) || z0; if (ha && z.oraldi) oraldiBelgila(ctx, z, false); });
  }
  const oson = osonDori(z0), qulf = aslidaQulf(z0, ctx);
  const { qs, tayyor, saqlangan } = orashTayyor(z0, R && R.tanlov);
  if (!oson || qulf || saqlangan) { oraldiBelgila(ctx, z0, true); oraldiToast(ctx, z0); return; }
  if (!tayyor) return aslidaOyna(ctx, z0, { oraldi: true, tugma: 'O\'radim' });
  orashBand.add(z0.id);
  ctx.rerender();
  // Audit 08.12: oxirgi tanlovlar serverdan yangidan (boshqa xodim almashtirgan yoki direktor ro'yxatni o'zgartirgan bo'lishi mumkin).
  // Ekranda ko'ringanidan farq qilsa — saqlanmaydi, «Qaysi dori berildi?» oynasi ochiladi.
  Promise.resolve().then(() => ctx.oqi('aslidaTakliflar')).then((t) => (Array.isArray(t) ? t : null), () => null).then((t) => {
    orashBand.delete(z0.id);
    if (t && R) R.tanlov = t;
    // Kutish paytida ro'yxat to'liq qayta yuklangan bo'lishi mumkin — yangi obyekt ustida ishlaymiz.
    const z = (R && R.bemorlar.find((x) => x.id === z0.id)) || z0;
    if (z.oraldi) return ctx.rerender();   // boshqa telefonda o'ralib bo'lgan — ustidan yozilmaydi
    const yangi = t ? orashTayyor(z, t) : orashTayyor(z, R && R.tanlov);
    const farq = !yangi.tayyor || yangi.qs.length !== qs.length || yangi.qs.some((q, i) => q.mnn !== qs[i].mnn
      || q.dori.g !== qs[i].dori.g || q.dori.nom !== qs[i].dori.nom || q.soni !== qs[i].soni || q.birlik !== qs[i].birlik);
    if (farq) { ctx.rerender(); return aslidaOyna(ctx, z, { oraldi: true, tugma: 'O\'radim' }); }
    aslidaSaqla(ctx, z, aslidaQatorlar(yangi.qs), true);
  });
}
// 16.12 (egasi tanlagan «O'rash A»): egizak dozalar — bitta punktda bir modda ikki (va ko'p) dozada bo'lsa, eng kichigi to'liq ko'k
// belgi, kattasi ko'k hoshiyali (qizil — faqat xato uchun). Modda — MNN kaliti doza raqamigacha. Natija: q → '' | 'kichik' | 'katta'.
export function egizakXarita(qlar) {
  const m = new Map();
  (qlar || []).forEach((q) => {
    const md = moddaSozi(q.mnn).toLowerCase(), d = dozalar(q.mnnNom)[0];
    if (!md || !d) return;
    if (!m.has(md)) m.set(md, new Set());
    m.get(md).add(d.b + ':' + d.n);
  });
  return (q) => {
    const s = m.get(moddaSozi(q.mnn).toLowerCase()), d = dozalar(q.mnnNom)[0];
    if (!s || !d) return '';
    const bir = [...s].filter((x) => x.startsWith(d.b + ':')).map((x) => Number(x.slice(d.b.length + 1)));
    if (bir.length < 2) return '';
    return d.n === Math.min(...bir) ? 'kichik' : 'katta';
  };
}
// Doza belgisi (MNN dozasi: «75 mg»); egizak bo'lsa — rang qoidasi bilan.
// 16.12: berilgan dori nomida doza bo'lsa — o'sha (bemorga aynan nima ketgani), bo'lmasa MNN dozasi; rang — MNN bo'yicha.
const dozaBelgi = (q, egz) => {
  const d = dozalar(q.mnnNom)[0], bor = q.dori ? [...new Set(dozalar(String(q.dori.nom).split(' · ')[0]).map((x) => x.k))] : [];
  if (!d && !bor.length) return null;
  const e = egz ? egz(q) : '';
  return h('span', { class: 'ob-doza' + (e ? ' ' + e : ''), title: e ? 'Egizak doza — ' + (e === 'kichik' ? 'kichigi' : 'kattasi') : null }, bor.length ? bor.join(' / ') : d.k);
};
// O'rashdagi son (16.12): berilgan dona va javondan nechta quti — «60 dona · 3 quti»; chala quti — «30 dona · sanab».
// Saqlangan son quti bo'lsa — «2 quti (60 dona)». Qutidagi dona noma'lum — faqat son.
export function orashSon(q) {
  const dona = Number(q.dori && q.dori.dona) || 0;
  if (q.dori && q.soni > 0 && q.birlik === 'quti') return sonDona(q.soni) + ' quti' + (dona ? ' (' + sonGuruh(q.soni * dona) + ' dona)' : '');
  const n = q.dori && q.soni > 0 ? q.soni : q.dmed;
  const s = sonGuruh(n) + ' dona';
  if (!q.dori || !dona) return s;
  return n % dona === 0 ? s + ' · ' + sonDona(n / dona) + ' quti' : s + ' · sanab';
}
// «O'raldi» belgisi qo'yilgach — 10 soniya «Bekor qilish» (16.12, egasi tanlagan «O'rash A»). Ism — data-asl (kirillga o'tmaydi).
function oraldiToast(ctx, z0) {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.toast').forEach((e) => e.remove());
  let t = null;
  const el = h('div', { class: 'toast toast-amal', role: 'status' },
    h('span', {}, (z0.n ? z0.n + '. ' : ''), h('span', { 'data-asl': '' }, z0.ism || 'Bemor'), ' — o\'raldi'),
    h('button', { type: 'button', class: 'toast-tugma', onclick: () => {
      clearTimeout(t); el.remove();
      const z = (R && R.bemorlar.find((x) => x.id === z0.id)) || z0;
      if (z.oraldi) oraldiBelgila(ctx, z, false);
    } }, 'Bekor qilish'));
  // Fokus yoki barmoq/sichqoncha ustida turganda yopilmaydi (WCAG 2.2.1); ketgach yana 10 soniya.
  const vaqtQoy = () => { clearTimeout(t); t = setTimeout(() => el.remove(), 10000); };
  ['focusin', 'pointerenter'].forEach((ev) => el.addEventListener(ev, () => clearTimeout(t)));
  ['focusout', 'pointerleave'].forEach((ev) => el.addEventListener(ev, vaqtQoy));
  document.body.append(el);
  vaqtQoy();
}
// Bitta qator (16.12, «O'rash A»): chapda — bemor raqami, ismi va dorilari (Oson'dagi quti nomi, doza belgisi, soni, ✎); o'ngda —
// katta «O'radim» tugmasi. Qatorning chap qismi bosilsa — dorini almashtirish oynasi (Oson'dan chiqarilgan bo'lsa — bemor oynasi).
// Dori tanlanmagan bemorda o'ng tugma — qizil «Dori tanlash» (bosilsa o'sha oyna). O'ralgan bemor — ixcham (dorilarsiz) qator.
function orashQator(z, ctx, t, egz) {
  const qulf = aslidaQulf(z, ctx), oson = osonDori(z);
  const qs = oson ? orashTayyor(z, R && R.tanlov).qs : [];
  const dorilar = Array.isArray(z.dorilar) ? z.dorilar : [];
  const band = orashBand.has(z.id), olindi = !z.oraldi && z.holat === 'olindi';
  const tanla = !z.oraldi && !olindi && oson && !qulf && qs.some((q) => !q.dori);
  // Ekran o'quvchi: yorliq — tugma yozuvi + bemor ismi (aria-labelledby — ism kirillga o'tmaydi), holat — aria-pressed;
  // data-k — qayta chizilgach fokus shu tugmaga qaytadi; saqlanayotganda aria-disabled (fokus yo'qolmasin).
  const chk = h('button', { type: 'button', class: 'ob-chk' + (tanla ? ' tanla' : ''), 'data-k': 'ob-chk-' + z.id, 'aria-pressed': String(!!z.oraldi),
    'aria-disabled': band ? 'true' : null, 'aria-busy': band ? 'true' : null,
    'aria-labelledby': 'ob-l-' + z.id + ' ob-ism-' + z.id, onclick: () => orashBos(ctx, z) },
  h('span', { class: 'ob-d', 'aria-hidden': 'true' }, z.oraldi ? ikon('check') : null),
  h('span', { class: 'ob-chk-t', id: 'ob-l-' + z.id }, tanla ? 'Dori tanlash' : z.oraldi ? 'O\'raldi' : 'O\'radim'));
  // O'ralgan bemorda — faqat dorisi yozilmagan yoki DMED soni o'zgargan qatorlar (qolgani yashirin).
  const qatorlar = qs.filter((q) => !z.oraldi || !q.saqlangan || q.eskirgan).map((q) => h('span', { class: 'ob-dori' },
    q.dori ? h('span', { class: 'ob-asl' + (q.eskirgan ? ' ogoh' : q.saqlangan ? '' : ' taklif') }, h('span', { 'data-asl': '' }, qisqaNom(q.dori.nom, false)), ' ', dozaBelgi(q, egz),
      q.dori.yoq ? h('span', { class: 'ob-yoq-iz' }, ' · Oson\'da yo\'q') : null)
      : h('span', { class: 'ob-asl yoq' }, h('span', { 'data-asl': '' }, q.mnnNom), ' — dori tanlanmagan'),
    h('span', { class: 'ob-son' }, orashSon(q), q.dori && !qulf ? h('span', { class: 'ob-ed', 'aria-hidden': 'true' }, ' ✎') : null),
    q.eskirgan ? h('span', { class: 'ob-ogoh' }, 'DMED soni o\'zgardi — sonini tekshiring') : null));
  const tana = h('button', { type: 'button', class: 'ob-m', 'data-k': 'ob-m-' + z.id, onclick: () => (oson && !qulf ? aslidaOyna(ctx, z, { oraldi: false, tugma: 'Saqlash' }) : bemorSheet(z, ctx, t.qil, t.qilX)) },
    h('span', { class: 'ob-ism' }, z.n ? h('span', { class: 'ob-n' }, String(z.n)) : null, h('b', { 'data-asl': '', id: 'ob-ism-' + z.id }, z.ism || 'Ismsiz')),
    ...qatorlar,
    ...(z.oraldi ? [] : dorilar.filter((d) => !chiqarDori(d)).map((d) => h('span', { class: 'ob-boshqa', 'data-asl': '' }, doriMatni(d)))),
    !dorilar.length ? h('span', { class: 'ob-boshqa' }, 'Dorilar ro\'yxati kelmagan (kengaytma eski yoki qo\'lda belgilangan)') : null,
    qulf && oson && !z.oraldi ? h('span', { class: 'ob-boshqa' }, QULF_MATN) : null,
    band ? h('span', { class: 'ob-kim' }, 'Saqlanmoqda…')
      : z.oraldi ? h('span', { class: 'ob-kim' }, '✓ ', z.oraldiKim ? asl(z.oraldiKim) : 'O\'raldi', ' · ' + vaqt(z.oraldi))
        : olindi ? h('span', { class: 'ob-kim info' }, 'Olib ketildi (o\'ralmagan)') : null);
  return h('div', { class: 'ob-q' + (z.oraldi ? ' tayyor' : '') + (olindi ? ' olindi' : '') + (tanla ? ' tanla' : '') }, tana, chk);
}
// Punkt uchun dori tanlash kerak bo'lgan bemorlar (16.12): Oson'dan chiqarilmagan (yoki direktor), dorisi berilgan; o'ralmagani —
// hamma moddasi, o'ralgani — faqat dorisi saqlanmagan moddasi. Natija: Map(mnn → { mnn, mnnNom, bemor: [z], dori: Map(nom → soni), yoq }).
export const doriKalit = (d) => (d ? (d.g ? 'g:' + d.g : 'y:' + d.nom) : '');
export function punktModdalar(bemorlar, ctx) {
  const m = new Map();
  // Oson'dan chiqarilgan bemor (direktor uchun ham) — umumiy tanlovga kirmaydi (chiqarilgani bilan farq qilmasin).
  (bemorlar || []).filter((z) => berilganmi(z) && !z.oson && !aslidaQulf(z, ctx) && osonDori(z)).forEach((z) => {
    orashTayyor(z, R && R.tanlov).qs.forEach((q) => {
      if (z.oraldi && q.saqlangan) return;
      let e = m.get(q.mnn);
      if (!e) m.set(q.mnn, e = { mnn: q.mnn, mnnNom: q.mnnNom, bemor: [], dori: new Map(), yoq: 0, q });
      e.bemor.push(z);
      if (q.dori) {
        const k = doriKalit(q.dori), x = e.dori.get(k);
        if (x) x.n += 1; else e.dori.set(k, { n: 1, dori: q.dori });
      } else e.yoq += 1;
    });
  });
  return m;
}
// «Beriladigan dorilar» oynasi (16.12, «O'rash A»): punktdagi har modda uchun qaysi dori berilishi — bir marta tanlanadi va
// o'ralmagan bemorlarga yoziladi (soni har bemorning DMED soni bo'yicha). Bitta bemorga boshqa dori — o'sha bemorning qatorida.
function punktDoriOyna(ctx, tp) {
  sheet('Beriladigan dorilar', (box, close) => {
    const m = punktModdalar(tp.bemorlar, ctx);
    const egz = egizakXarita([...m.values()]);
    box.append(h('p', { class: 'muted', style: 'margin:0' }, 'Har modda uchun bir marta tanlang — o\'ralmagan bemorlarga o\'zi yoziladi. Bitta bemorga boshqa dori berilsa — ro\'yxatda o\'sha bemorning dorisini bosing.'));
    if (!m.size) { box.append(h('div', { class: 'card muted' }, '✓ Hamma bemorning dorisi yozilgan.')); return; }
    box.append(h('div', { class: 'card list pd-royxat' }, ...[...m.values()].sort((a, b) => a.mnn.localeCompare(b.mnn, 'en', { numeric: true })).map((e) => {
      const turlar = [...e.dori.entries()].sort((a, b) => b[1].n - a[1].n);
      const holat = e.yoq ? h('span', { class: 'pd-yoq' }, e.yoq === e.bemor.length ? 'Tanlanmagan' : e.yoq + ' bemorda tanlanmagan')
        : h('span', { class: 'pd-dori' }, h('span', { 'data-asl': '' }, qisqaNom(turlar[0][1].dori.nom)), turlar.length > 1 ? ' (+' + (turlar.length - 1) + ' xil)' : '');
      return h('div', { class: 'pd-q' + (e.yoq ? ' yoq' : '') },
        h('div', { class: 'pd-m' }, h('div', { class: 'pd-mnn' }, h('b', { 'data-asl': '' }, moddaSozi(e.mnnNom) || e.mnnNom), ' ', dozaBelgi(e, egz)),
          h('div', { class: 'muted' }, e.bemor.length + ' bemor'), holat),
        h('button', { type: 'button', class: e.yoq ? 'p pd-tugma' : 's pd-tugma', onclick: () => {
          close();
          // Oyna ko'pchilikdagi dori bilan ochiladi (birinchi bemorning alohida dorisi bilan emas); hech kimda bo'lmasa — bo'sh.
          aslidaOyna(ctx, e.bemor[0], { mnn: e.mnn, hammaga: e.bemor, eski: turlar.length ? turlar[0][0] : null,
            bosh: turlar.length ? turlar[0][1].dori : null, tugma: e.bemor.length + ' bemorga yozish' });
        } }, e.yoq ? 'Tanlash' : 'O\'zgartirish'));
    })));
  });
}
// To'plamning o'rash ro'yxati (punkt ichida ham, «O'rash» bosqichida ham). osongaOt — hammasi o'ralgach Oson'ga o'tish (punkt ichida).
// 16.12 («O'rash A»): tepada — nechta o'ralgani (chiziq), «Dorilar» kartasi (punkt uchun bir marta tanlash), keyin bemorlar.
function orashRoyxat(m, ctx, tp, t, osongaOt, ixcham = false) {
  const b = tp.bemorlar.filter(berilganmi).sort((a, c) => a.n - c.n);
  if (!b.length) { m.append(h('div', { class: 'card muted' }, 'Hali dori berilmagan. Kompyuter DMED\'da berganda shu yerda chiqadi.')); return; }
  const oralgan = b.filter((z) => z.oraldi).length;
  const jami = b.filter((z) => z.oraldi || z.holat === 'berildi').length;   // o'ralmay olib ketilgan sanalmaydi
  const oralmaganlar = b.filter((z) => z.holat === 'berildi' && !z.oraldi);
  const egz = egizakXarita(b.flatMap((z) => aslidaMnnlar(z)));
  if (oralmaganlar.length) {
    const foiz = jami ? Math.round(oralgan / jami * 100) : 0;
    m.append(h('div', { class: 'card ob-jarayon', role: 'status' },
      h('div', { class: 'ob-j-q' }, h('b', {}, oralgan + ' / ' + jami + ' o\'ralgan'), h('span', { class: 'muted' }, oralmaganlar.length + ' qoldi')),
      h('div', { class: 'ob-bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + foiz + '%' }))));
  }
  // «Dorilar» kartasi: o'ralmagan bor yoki o'ralganlardan birida dori yozilmagan bo'lsa.
  {
    const md = punktModdalar(tp.bemorlar, ctx);
    const yoq = [...md.values()].filter((e) => e.yoq).length;
    if (md.size && (oralmaganlar.length || yoq)) {
      m.append(h('button', { type: 'button', class: 'card ob-dorilar' + (yoq ? ' yoq' : ''), onclick: () => punktDoriOyna(ctx, tp) },
        h('span', { class: 'ob-dorilar-m' }, h('b', {}, 'Dorilar: '), md.size + ' ta modda',
          yoq ? h('span', { class: 'ob-dorilar-yoq' }, ' · ' + yoq + ' tasi tanlanmagan') : ' · hammasi tanlangan ✓'),
        h('span', { class: 'ob-dorilar-t' }, yoq ? 'Tanlash ›' : '✎ O\'zgartirish')));
    }
  }
  // 16.12: o'ralgan bemor — ixcham qator (dorilarsiz), joyida qoladi (28.10 qoidasi: qator sakramaydi).
  m.append(h('div', { class: 'card list ob-royxat' }, ...b.map((z) => orashQator(z, ctx, t, egz))));
  if (!oralmaganlar.length) {
    m.append(h('div', { class: 'card ok-tayyor' }, h('b', {}, '✓ Hammasi o\'ralgan — ' + oralgan + ' bemor'),
      h('span', { class: 'muted' }, 'Endi dorilarni Oson Apteka\'dan bir yo\'la chiqaring.'),
      tp.osonsiz && osongaOt ? h('button', { type: 'button', class: 'p', onclick: osongaOt }, 'Oson\'dan chiqarishga o\'tish →') : null));
    return;
  }
  // 07.12 (egasi: «ismni qo'lda yozardim — A4 ga chiqarib ber, qaychida kesib paket ichiga solaman»): o'ralmaganlar.
  // 10.12: ism ostida berilgan dorilar (MNN) va soni — server bazadan oladi, ilova faqat id yuboradi.
  const tugma = h('button', { type: 'button', class: 's orash-yorliq', onclick: () => {
    tugma.disabled = true;
    Promise.resolve(ctx.amal('ismYorliq', oralmaganlar.map((z) => z.id)))
      .then((r) => { if (r) ctx.toast('✂️ ' + ((r && r.soni) || oralmaganlar.length) + ' ta yorliq Telegram\'ingizga yuborildi — kompyuterda oching va Ctrl+P'); })
      .finally(() => { tugma.disabled = false; });
  } }, '✂️ Ism yorliqlari (A4) — ' + oralmaganlar.length + ' ta');
  m.append(h('div', { class: 'orash-yorliq-q' }, tugma, ixcham ? null :
    h('div', { class: 'muted' }, 'Fayl botdan Telegram\'ingizga keladi — kompyuterda ochib chop eting va kesing (A4 da 30 ta).')));
}

// Oson Apteka: berilgan reimbursatsiya dorisini Oson Apteka dasturidan chiqarib, shu yerda belgilaysiz. Savdo nomi ko'rsatilmaydi —
// faqat ta'sir etuvchi modda va doza, soni, bemor (foydalanuvchi 26.10). Punktlar — to'plam (punkt + kun) bo'yicha jami jadval va bitta
// tugma (oson_toplam: belgilanmaganlarga); aptekadagi mijozlar — har biri alohida (bemor_oson). Belgi serverda — hamma telefonda
// jonli (har 5 s, qadoq_holat), kim va qachon chiqargani bilan.
// Dorilar jami: [[modda va doza, soni]] — alifbo bo'yicha. Rus va o'zbek nomi bitta qatorda (H.xpnGuruh, 03.11: avval
// «Метформин 500 mg» va «Metformin 500 mg» ikki qator bo'lib, son bo'linib ko'rinardi).
// 02.12: jadval aslida berilgan dori bilan (egasi tanlagan «b» varianti) — har MNN ostida aslida berilgan Oson dorilari va qutisi,
// hali kiritilmaganlari (yoki DMED soni o'zgargani) «dori kiritilmagan — N dona». Natija: [{ mnn, nom, soni, mahsulot: [{ nom, ishlab,
// yoq, son }], aniq }]. Tartib — lotin kalit bo'yicha (kirill nomi lotinchadan oldin chiqib, «Метформин 1000» «Metformin 500» dan
// uzoqda turardi).
export function osonJadval(bemorlar) {
  const j = new Map();
  (bemorlar || []).forEach((z) => {
    aslidaHolat(z).forEach(({ q, a }) => {
      let e = j.get(q.mnn);
      if (!e) j.set(q.mnn, e = { mnn: q.mnn, nom: q.mnnNom, soni: 0, mahsulot: new Map(), aniq: 0 });
      e.nom = H.xpnAfzal(e.nom, q.mnnNom);
      e.soni += q.dmed;
      if (!a) { e.aniq += q.dmed; return; }
      const k = a.g ? 'g:' + a.g : 'y:' + String(a.nom).toLowerCase();
      let p = e.mahsulot.get(k);
      if (!p) e.mahsulot.set(k, p = { nom: a.nom, ishlab: a.ishlab || '', yoq: !!a.yoq, dona: Number(a.dona) || 0, q: 0, d: 0 });
      if (a.birlik === 'quti') p.q += Number(a.soni) || 0; else p.d += Number(a.soni) || 0;
    });
  });
  return [...j.values()].sort((a, b) => a.mnn.localeCompare(b.mnn, 'en', { numeric: true })).map((e) => ({
    mnn: e.mnn, nom: e.nom, soni: Math.round(e.soni * 1000) / 1000, aniq: Math.round(e.aniq * 1000) / 1000,
    mahsulot: [...e.mahsulot.values()].sort((a, b) => String(a.nom).localeCompare(String(b.nom))).map((p) => ({ nom: p.nom, ishlab: p.ishlab, yoq: p.yoq, son: mahsulotSon(p) }))
  }));
}
// Bir dorining jami: qutidagi dona ma'lum bo'lsa — hammasi dona'ga, so'ng «N quti M dona»; aks holda «N quti M dona» alohida.
function mahsulotSon(p) {
  let q = p.q, d = p.d;
  if (p.dona > 0) {
    const jami = Math.round((q * p.dona + d) * 1000) / 1000;
    q = Math.floor(jami / p.dona + 1e-9);
    d = Math.round((jami - q * p.dona) * 1000) / 1000;
  }
  return [q ? sonDona(q) + ' quti' : '', d ? sonDona(d) + ' dona' : ''].filter(Boolean).join(' ') || '0';
}
// Audit 1: zavod — « · » bilan (ichma-ich qavs emas).
const mahsulotNomi = (p) => p.nom + (p.ishlab ? ' · ' + p.ishlab : '');
// 16.12 (egasi, telefonda: «tartibli ro'yxat qilib ber — dori nomi va dozasi yozilsa bo'ldi»): ekranda Oson nomining boshi (savdo
// nomi) va dozasi — «Кардиомагнил таб. п/о 75мг №100 · Stada…» → «Кардиомагнил 75 mg». Shakl so'zi (таб., капс., р-р…), №, birinchi
// raqam yoki «·» dan keyingisi tashlanadi, zavod ko'rsatilmaydi. Doza topilmasa — nom o'zgarmaydi. Nusxa matnida — to'liq nom.
const SHAKL_RE = /^(таб|табл|капс|кап\.|капли|р-р|раств|амп|сусп|пор|мазь|крем|гел|сироп|спрей|супп|свеч|драже|гран|лиоф|конц|эмул|аэроз|инъек|д\/|для|п\/о|шприц|флак|tab|caps|sol|inj|amp)/i;
export function qisqaNom(nom, doza = true) {
  const t = String(nom || '').split(' · ')[0].trim();
  const dz = [...new Set(dozalar(t).map((d) => d.k))];
  if (!dz.length) return t;
  const soz = [];
  for (const w of t.split(/\s+/)) {
    if (!w || w.startsWith('№') || /^\d/.test(w) || (soz.length && SHAKL_RE.test(w))) break;
    soz.push(w);
  }
  const bosh = soz.join(' ').replace(/[®™,.;:]+$/g, '').replace(/[®™]/g, '').trim() || t;
  return doza ? bosh + ' ' + dz.join(' / ') : bosh;
}
const mahsulotEl = (p) => h('span', { 'data-asl': '' }, qisqaNom(p.nom));
const KIRITILMAGAN = 'dori kiritilmagan';
// Ekranda katta son guruhlab: 1740 → «1 740» (bo'linmas bo'shliq; nusxa matni o'zgarmaydi — u sonDona bilan).
const sonGuruh = (n) => { const [b, k] = sonDona(n).split(','); return b.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (k ? ',' + k : ''); };
// Jadval (ekran; egasi tanlagan «Jadval A», 02.12): har MNN — oq karta: MNN va «DMED: N dona»; ostida berilgan dorilar (urg'u chizig'i,
// quti qalin) va kiritilmagani (sariq chiziq, «dori kiritilmagan — N dona»).
function jadvalKartalar(jadval) {
  return jadval.map((e) => h('div', { class: 'oj-karta' },
    h('div', { class: 'oj-bosh' }, h('b', { 'data-asl': '' }, e.nom), h('span', { class: 'oj-dmed' }, 'DMED: ' + sonGuruh(e.soni) + ' dona')),
    ...e.mahsulot.map((p) => h('div', { class: 'oj-q' }, h('span', { class: 'oj-nom' }, mahsulotEl(p),
      p.yoq ? h('span', { class: 'aslida-yoq' }, ' · Oson\'da yo\'q') : null), h('b', { class: 'oj-son' }, p.son))),
    e.aniq ? h('div', { class: 'oj-q kiritilmagan' }, h('span', { class: 'oj-nom' }, KIRITILMAGAN), h('span', { class: 'oj-son' }, sonGuruh(e.aniq) + ' dona')) : null));
}
// Jadval tepasida: nechta bemorda (mijozda) qaysi dori berilgani hali kiritilmagan (DMED soni o'zgargani ham).
function kiritilmaganBanner(list, soz) {
  const n = (list || []).filter((z) => osonDori(z) && !aslidaToliq(z)).length;
  return n ? h('div', { class: 'oj-banner', role: 'status' }, n + ' ta ' + soz + 'da qaysi dori berilgani kiritilmagan') : null;
}
// Nusxa matni — ekrandagi tuzilish bilan bir xil; MNN qatorida — DMED donasi.
export function jadvalNusxa(jadval) {
  return jadval.map((e) => [e.nom + ' — ' + sonDona(e.soni) + ' dona (DMED)',
    ...e.mahsulot.map((p) => '  → ' + mahsulotNomi(p) + (p.yoq ? ' · Oson\'da yo\'q' : '') + ' — ' + p.son),
    ...(e.aniq ? ['  → ' + KIRITILMAGAN + ' — ' + sonDona(e.aniq) + ' dona'] : [])].join('\n')).join('\n');
}

// ---- Aslida berilgan dori (02.12; egasi: "DMED'ga savdo nomi ketadi, bemorga boshqa dori beriladi — Oson uchun aslida nima
// berilgani kerak"). O'rashda («O'raldi») va aptekadagi mijozga — bemorning har MNN qatori uchun Oson'dagi dori va soni.
// Oxirgi tanlov (server, MNN bo'yicha, hamma xodim uchun) — keyingi bemorda tayyor turadi («oldingi bemordagidek»); bitta «O'radim».
// Bemorning Oson'dan chiqariladigan dorilari MNN bo'yicha (bitta MNN — bitta dori): [{ mnn, mnnNom, dmed }].
export function aslidaMnnlar(z) {
  const j = new Map();
  (Array.isArray(z && z.dorilar) ? z.dorilar : []).filter(chiqarDori).forEach((d) => {
    const nom = doriNomi(d), k = H.xpnGuruh(nom).slice(0, 200) || nom.slice(0, 200), e = j.get(k);
    // qism — nechta DMED qatoridan (kod/retseptdan) jamlandi (19.12: bemor botida «ikki retsept — necha oyga?» ogohlantirishi).
    j.set(k, { mnn: k, mnnNom: H.xpnAfzal(e && e.mnnNom, nom).slice(0, 200), dmed: Math.round(((e ? e.dmed : 0) + (Number(d.soni) || 0)) * 1000) / 1000,
      qism: (e ? e.qism : 0) + 1 });
  });
  return [...j.values()].sort((a, b) => a.mnn.localeCompare(b.mnn, 'en', { numeric: true }));
}
// Har MNN: hozirgi dori (q), amaldagi yozuv (a — DMED soni o'zgarmagan bo'lsa) va eskirgan yozuv (DMED soni o'zgargan — qayta kiritish
// kerak; audit 1). Bemorning hozirgi dorilarida yo'q MNN yozuvi ko'rinmaydi.
export function aslidaHolat(z) {
  const asl = new Map((Array.isArray(z && z.aslida) ? z.aslida : []).map((a) => [a.mnn, a]));
  return aslidaMnnlar(z).map((q) => {
    const x = asl.get(q.mnn);
    const eski = !!x && x.dmed != null && Math.abs(Number(x.dmed) - q.dmed) > 1e-9;
    return { q, a: x && !eski ? x : null, eski: eski ? x : null };
  });
}
// Son avtomatik: DMED donasi ÷ qutidagi dona — butun chiqsa quti, aks holda dona (Oson kabi; dona — butun son). birlik berilsa — o'sha.
export function avtoSon(dmed, dona, birlik) {
  const n = Number(dmed) || 0, d = Number(dona) || 0;
  if (birlik === 'dona') return { soni: n ? Math.ceil(n - 1e-9) : null, birlik: 'dona' };
  if (birlik === 'quti') return { soni: d > 0 && n > 0 ? Math.round(n / d * 1000) / 1000 : null, birlik: 'quti' };
  if (d > 0 && n > 0 && n % d === 0) return { soni: n / d, birlik: 'quti' };
  return { soni: n ? Math.ceil(n - 1e-9) : null, birlik: 'dona' };
}
// Birlik almashganda (audit 1): xodim sonni o'zi yozgan bo'lsa — o'sha son qutidagi dona bilan aylantiriladi (dona noma'lum — son
// qoladi); yozmagan bo'lsa — DMED bo'yicha avtomatik.
export function birlikAlmash(q, birlik) {
  if (!q.qoldaSon || !(q.soni > 0)) return avtoSon(q.dmed, q.dori && q.dori.dona, birlik);
  const d = Number(q.dori && q.dori.dona) || 0;
  if (!d) return { soni: q.soni, birlik };
  return birlik === 'dona' ? { soni: Math.round(q.soni * d), birlik } : { soni: Math.round(q.soni / d * 1000) / 1000, birlik };
}
// Doza (audit 1): MNN dozasi tanlangan dori nomidagi dozalardan birortasiga teng bo'lmasa — ogohlantirish (bloklanmaydi).
const DOZA_RE = /(\d+(?:[.,]\d+)?)\s*(mkg|мкг|mcg|mg|мг|me|ме|iu|g|г|%)(?![a-zа-яё])/gi;
const DOZA_B = { mkg: 'mkg', мкг: 'mkg', mcg: 'mkg', mg: 'mg', мг: 'mg', me: 'ME', ме: 'ME', iu: 'ME', g: 'g', г: 'g', '%': '%' };
const dozalar = (t) => [...String(t || '').matchAll(DOZA_RE)].map((m) => {
  const n = Number(m[1].replace(',', '.')), b = DOZA_B[m[2].toLowerCase()];
  return b === 'g' ? { n: n * 1000, b: 'mg', k: sonDona(n) + ' g' } : { n, b, k: sonDona(n) + ' ' + b };
});
export function dozaFarq(mnnNom, nom) {
  const [k] = dozalar(mnnNom), bor = dozalar(nom);
  if (!k || !bor.length || bor.some((x) => x.b === k.b && Math.abs(x.n - k.n) < 1e-9)) return null;
  return { bor: bor[0].k, kerak: k.k };
}
// Qidiruvga oldindan: modda nomi dozasiz («Ацетилсалициловая кислота 75 mg» → «Ацетилсалициловая кислота»).
export const moddaSozi = (mnnNom) => String(mnnNom || '').replace(/\s*\d.*$/, '').trim();
// MNN dozasining raqami («Эналаприл 10 mg» → «10»), yo'q bo'lsa ''.
export const mnnDoza = (mnnNom) => {
  const d = String(mnnNom || '').slice(moddaSozi(mnnNom).length).match(/\d+(?:[.,]\d+)?/);
  return d ? d[0] : '';
};
// Oyna ochilganda o'zi qidiradigan so'z (02.12, egasi: «10mg bo'lsa faqat 10lar chiqsin»): modda + MNN dozasining raqami
// («Эналаприл 10 mg» → «Эналаприл 10»); server so'rovdagi raqamni doza deb oladi va faqat shu dozali dorilarni qaytaradi.
export const boshSozi = (mnnNom) => {
  const m = moddaSozi(mnnNom), d = mnnDoza(mnnNom);
  return m && d ? m + ' ' + d : m;
};
// Serverga ketadigan so'z (02.12, egasi: «MNN'da 10mg bo'lsa tanlashda faqat 10 lar chiqsin»): xodim dozasiz yozsa («энап») —
// MNN dozasi qo'shiladi («энап 10»); o'zi raqam yozsa (boshqa doza) yoki shtrix-kod — o'zgarmaydi. Bo'sh — boshSozi.
export function qidiruvSozi(yozdi, mnnNom) {
  const t = String(yozdi || '').trim(), d = mnnDoza(mnnNom);
  if (t.length < 2) return boshSozi(mnnNom);
  return !d || /\d/.test(t) ? t : t + ' ' + d;
}
const osonDori = (z) => aslidaMnnlar(z).length > 0;
// Bemorning hamma MNN qatori kiritilganmi (DMED soni o'zgargani — kiritilmagan hisoblanadi).
export const aslidaToliq = (z) => aslidaHolat(z).every((x) => x.a);
const aslidaEskirgan = (z) => aslidaHolat(z).some((x) => x.eski);
// Oson'dan chiqarilgan bemor — dorini faqat direktor o'zgartiradi (server ham rad etadi; audit 1: xodimga tugma chiqmaydi).
const aslidaQulf = (z, ctx) => !!z.oson && !direktormi(ctx);
const QULF_MATN = 'Oson\'dan chiqarilgan — berilgan dorini faqat direktor o\'zgartiradi';
// Forma qatorlari: saqlangani → o'sha; bo'lmasa oxirgi tanlov (taklif: «oldingi bemordagidek»), soni avtomatik; bo'lmasa — qidirish kerak.
// DMED soni o'zgargan yozuv — dori o'sha, son yangidan (eskirgan: true).
// 02.12: direktor MNN uchun dorilar belgilagan bo'lsa (tanlov elementidagi 'ruxsat') — taklif faqat shulardan: oxirgi tanlov ro'yxatda
// bo'lsa — u, ro'yxatda bitta dori bo'lsa — o'sha (yagona: true). Natija: { rx: [..] | null, t: dori | null, yagona }.
export function aslidaTaklif(mnn, tanlov) {
  const el = (Array.isArray(tanlov) ? tanlov : []).find((x) => x && x.mnn === mnn) || null;
  const rx = el && Array.isArray(el.ruxsat) && el.ruxsat.length ? el.ruxsat.filter((d) => d && d.g) : null;
  const t = el && el.g ? el : null;
  if (!rx) return { rx: null, t, yagona: false };
  if (t && rx.some((d) => d.g === t.g)) return { rx, t: { ...rx.find((d) => d.g === t.g), ...t }, yagona: false };
  return rx.length === 1 ? { rx, t: rx[0], yagona: true } : { rx, t: null, yagona: false };
}
export function aslidaBoshlangich(z, tanlov) {
  return aslidaHolat(z).map(({ q, a, eski }) => {
    const dori = (x) => ({ g: x.g || null, nom: x.nom, ishlab: x.ishlab || '', dona: x.dona || null, yoq: !!x.yoq,
      ...(x.soni != null && x.g && !x.birlik ? { qoldiq: Number(x.soni) || 0 } : {}) });
    const { rx, t, yagona } = aslidaTaklif(q.mnn, tanlov);
    const asos = { ...q, ruxsat: rx };
    if (a) return { ...asos, dori: dori(a), soni: Number(a.soni), birlik: a.birlik, taklif: false, saqlangan: true };
    if (eski) return { ...asos, dori: dori(eski), ...avtoSon(q.dmed, eski.dona), taklif: false, eskirgan: true };
    if (t) return { ...asos, dori: dori(t), ...avtoSon(q.dmed, t.dona), taklif: true, yagona };
    return { ...asos, dori: null, soni: null, birlik: 'dona', taklif: false };
  });
}
/// Bir nechta qism « · » bilan (bo'sh qismlarsiz).
const nuqtali = (xs) => xs.filter(Boolean).flatMap((x, n) => (n ? [' · ', x] : [x]));
// Oyna sarlavhasi (egasi tanlagan «Forma A», 02.12): tepada kichik kulrang — punkt (yoki «Aptekadagi mijozlar»), bemor raqami va ismi
// (nomlar data-asl), ostida «Qaysi dori berildi?».
function aslidaSarlavha(z) {
  const ichki = !!(R && z.punktId && z.punktId === R.ichki);
  const pn = ichki ? MIJOZ_NOM : asl((((R && R.punktlar) || []).find((p) => p.id === z.punktId) || {}).nom || 'Punkt');
  return [h('span', { class: 'aslida-sar-k' }, ...nuqtali([pn, !ichki && z.n ? z.n + '-bemor' : null,
    h('span', { class: 'aslida-ism', 'data-asl': '' }, z.ism || (ichki ? 'Mijoz' : 'Bemor'))])),
  h('span', { class: 'aslida-sar-t' }, 'Qaysi dori berildi?')];
}
// Forma (oyna): hamma MNN birdaniga, tayyor tanlov bilan; bitta tugma. o: { oraldi, tugma }.
// Ko'rinish — «Forma A»: har MNN oq karta (MNN · DMED soni), tanlangan dori yashil plashkada («Boshqa» — qidiruv), son − / + va
// quti | dona; oldingi tanlovi yo'q dori — sariq hoshiya va qidiruv; pastda yopishgan bitta katta tugma.
// 16.12 («O'rash A»): o.mnn + o.hammaga — punkt uchun bir marta: faqat shu modda, son yo'q (har bemorga o'z DMED soni bo'yicha),
// tugma bosilsa — ro'yxatdagi hamma bemorga yoziladi (o'ralganlik belgisi o'zgarmaydi).
function aslidaOyna(ctx, z, o) {
  const qs = aslidaBoshlangich(z, R && R.tanlov).filter((q) => !o.mnn || q.mnn === o.mnn);
  if (!qs.length) return;
  const hammaga = Array.isArray(o.hammaga) ? o.hammaga : null;
  if (hammaga && qs[0]) {
    const q = qs[0], b = o.bosh;
    // Direktor ro'yxati bo'lsa — undan tashqaridagi dori bilan boshlanmaydi.
    const ruxsatda = !b || !q.ruxsat || (b.g && q.ruxsat.some((r) => String(r.g) === String(b.g)));
    Object.assign(q, { dori: b && ruxsatda ? { ...b } : null, taklif: false, yagona: false, saqlangan: false, eskirgan: false, qidir: false, tegildi: true });
  }
  const sarlavha = hammaga ? [h('span', { class: 'aslida-sar-k' }, ...nuqtali([asl((((R && R.punktlar) || []).find((p) => p.id === z.punktId) || {}).nom || 'Punkt'),
    hammaga.length + ' bemor'])), h('span', { class: 'aslida-sar-t' }, 'Qaysi dori beriladi?')] : aslidaSarlavha(z);
  sheet(sarlavha, (box, close) => {
    box.classList.add('aslida-oyna');
    const qEl = new Map();
    const xatoEl = new Map();
    const chizQ = (q) => { const yangi = qatorEl(q); const eski = qEl.get(q.mnn); qEl.set(q.mnn, yangi); if (eski) eski.replaceWith(yangi); return yangi; };
    const tanla = (q, dori) => { q.dori = dori; q.taklif = false; q.qidir = false; q.tegildi = true; q.qoldaSon = false; q.eskirgan = false; Object.assign(q, avtoSon(q.dmed, dori.dona)); chizQ(q); };
    // 02.12 (egasi): direktor MNN uchun dorilar belgilagan bo'lsa — qidiruv yo'q, faqat shu dorilar tugma bo'lib; direktorga — «Ro'yxatni
    // o'zgartirish» (saqlansa shu oynada yangilanadi).
    function ruxsatEl(q) {
      const dir = direktormi(ctx);
      return h('div', { class: 'aslida-qidiruv rx-tanlov', role: 'group', 'aria-label': q.mnnNom + ' — dorini tanlang' },
        h('div', { class: 'aslida-qlabel' }, 'Direktor belgilagan dorilardan tanlang'),
        ...q.ruxsat.map((d) => h('button', { type: 'button', class: 'rx-variant',
          onclick: () => tanla(q, { g: d.g, nom: d.nom, ishlab: d.ishlab || '', dona: d.dona || null, yoq: false, qoldiq: Number(d.soni) || 0 }) },
          h('span', {}, h('span', { class: 'rx-nom', 'data-asl': '' }, d.nom),
            h('span', { class: 'rx-iz' }, ...nuqtali([d.ishlab ? asl(d.ishlab) : null, 'bizda ' + sonDona(d.soni || 0) + ' quti', d.dona ? 'qutida ' + d.dona + ' dona' : null]))),
          h('span', { 'aria-hidden': 'true' }, '›'))),
        dir ? h('button', { type: 'button', class: 'link rx-bosh-sozla', onclick: () => ruxsatOyna(ctx, { mnn: q.mnn, mnnNom: q.mnnNom }, (t) => {
          const { rx } = aslidaTaklif(q.mnn, t);
          q.ruxsat = rx;
          if (!rx) q.qidir = true;
          chizQ(q);
        }) }, 'Ro\'yxatni o\'zgartirish') : h('div', { class: 'muted' }, 'Boshqa dori kerak bo\'lsa — direktor ro\'yxatga qo\'shadi.'),
        q.dori ? h('button', { type: 'button', class: 'link', onclick: () => { q.qidir = false; chizQ(q); } }, 'Bekor — oldingi tanlov') : null);
    }
    function qidiruvEl(q) {
      if (q.ruxsat && q.ruxsat.length) return ruxsatEl(q);
      const nat = h('div', { class: 'aslida-natija', 'aria-live': 'polite' });
      let avlod = 0, taymer = null;
      // 02.12 (egasi: «oldin yozilganini o'chirish kerak ekan»): maydon bo'sh ochiladi — xodim darhol o'zinikini yozadi; bo'sh
      // (yoki 1 harf) turganda natijalar modda + doza bo'yicha (boshSozi) ko'rinib turadi.
      const i = h('input', { type: 'search', class: 'aslida-qidir', autocomplete: 'off', placeholder: 'Nomi yoki shtrix-kod' });
      i.value = q.soz || '';
      const qidir = () => {
        const yozdi = String(i.value).trim(), soz = qidiruvSozi(yozdi, q.mnnNom), a = ++avlod;
        // MNN dozasi o'zi qo'shilganmi (xodim raqam yozmagan) — izoh va «topilmadi» matni uchun.
        const dozaK = mnnDoza(q.mnnNom) && !/\d/.test(yozdi) ? ((dozalar(q.mnnNom)[0] || {}).k || mnnDoza(q.mnnNom)) : '';
        q.soz = i.value;
        if (soz.length < 2) { nat.textContent = ''; return; }
        nat.textContent = 'Qidirilmoqda…';
        Promise.resolve().then(() => ctx.oqi('aslidaQidir', soz)).then((r) => {
          if (a !== avlod) return;
          const list = Array.isArray(r) ? r : [];
          nat.textContent = '';
          if (dozaK && list.length) nat.append(h('div', { class: 'muted aslida-doza-iz' }, 'Faqat ' + dozaK + ' (DMED dozasi). Boshqa doza berilgan bo\'lsa — raqamini ham yozing.'));
          if (!list.length) nat.append(h('div', { class: 'muted' }, dozaK
            ? dozaK + ' dozali dori topilmadi. Boshqa doza berilgan bo\'lsa — raqamini ham yozing (masalan: ' + (moddaSozi(q.mnnNom).split(' ')[0] || 'nomi') + (mnnDoza(q.mnnNom) === '5' ? ' 10' : ' 5') + ') yoki pastdagi «Oson\'da yo\'q»ni bosing.'
            : 'Topilmadi. Boshqacha yozing yoki pastdagi «Oson\'da yo\'q»ni bosing.'));
          // Oson qoldig'i (quti) tanlangan dori plashkasida «bizda N quti» bo'lib ko'rinadi — serverga yuborilmaydi.
          list.slice(0, 12).forEach((d) => nat.append(h('button', { type: 'button', class: 'aslida-variant',
            onclick: () => tanla(q, { g: d.g, nom: d.nom, ishlab: d.ishlab || '', dona: d.dona || null, b: d.b || null, yoq: false, qoldiq: Number(d.soni) || 0 }) },
          h('span', { class: 'aslida-v-nom', 'data-asl': '' }, d.nom),
          h('span', { class: 'aslida-v-iz' }, ...nuqtali([d.ishlab ? asl(d.ishlab) : null, 'bizda ' + sonDona(d.soni || 0) + ' quti',
            d.dona ? 'qutida ' + d.dona + ' dona' : null, d.mnn ? 'modda bo\'yicha' : null])))));
        }, (e) => { if (a === avlod) nat.textContent = 'Qidirib bo\'lmadi: ' + ((e && e.message) || 'internet'); });
      };
      i.addEventListener('input', () => { q.tegildi = true; clearTimeout(taymer); taymer = setTimeout(qidir, 350); });
      qidir();
      const yoqNom = h('input', { type: 'text', class: 'aslida-qidir', autocomplete: 'off', 'aria-label': 'Berilgan dori nomi', placeholder: 'Masalan: Эналаприл 10 мг · Синтез' });
      const yoqQism = h('div', { class: 'aslida-yoq-forma', hidden: true }, yoqNom,
        h('button', { type: 'button', class: 's', onclick: () => {
          const nom = String(yoqNom.value).replace(/\s+/g, ' ').trim();
          if (nom.length < 2) { xatoEl.get(q.mnn).textContent = 'Berilgan dori nomini yozing'; yoqNom.focus(); return; }
          tanla(q, { g: null, nom, ishlab: '', dona: null, yoq: true });
        } }, 'Tayyor'));
      return h('div', { class: 'aslida-qidiruv' },
        h('label', { class: 'aslida-qlabel' }, q.dori ? 'Boshqa dorini tanlang' : 'Dorini tanlang', i), nat,
        h('button', { type: 'button', class: 'link', onclick: () => { yoqQism.hidden = false; yoqNom.focus(); } }, 'Oson\'da yo\'q — nomini yozaman'), yoqQism,
        direktormi(ctx) ? h('button', { type: 'button', class: 'link rx-bosh-sozla', onclick: () => ruxsatOyna(ctx, { mnn: q.mnn, mnnNom: q.mnnNom }, (t) => {
          q.ruxsat = aslidaTaklif(q.mnn, t).rx;
          chizQ(q);
        }) }, 'Bu modda uchun dorilar ro\'yxatini tuzish') : null,
        q.dori ? h('button', { type: 'button', class: 'link', onclick: () => { q.qidir = false; chizQ(q); } }, 'Bekor — oldingi tanlov') : null);
    }
    // Punkt rejimi: tanlangan dori plashkasi va «Boshqa»; son har bemorda o'zi (DMED soni ÷ qutidagi dona).
    function qatorHammaga(q, el, xato) {
      const iz = nuqtali([q.dori.ishlab ? asl(q.dori.ishlab) : null, q.dori.qoldiq != null ? 'bizda ' + sonDona(q.dori.qoldiq) + ' quti' : null,
        q.dori.dona ? 'qutida ' + q.dori.dona + ' dona' : null, q.dori.yoq ? h('span', { class: 'aslida-yoq' }, 'Oson\'da yo\'q') : null]);
      el.append(h('div', { class: 'aslida-tanlov' },
        h('span', { class: 'aslida-ok', 'aria-hidden': 'true' }, '✓'),
        h('div', { class: 'aslida-tanlov-m' }, h('div', { class: 'aslida-tanlov-nom', 'data-asl': '' }, q.dori.nom), iz.length ? h('div', { class: 'aslida-tanlov-iz' }, ...iz) : null),
        h('button', { type: 'button', class: 'aslida-boshqa', 'aria-label': q.mnnNom + ' — boshqa dori', onclick: () => { q.qidir = true; q.tegildi = true; const i = chizQ(q).querySelector('input'); if (i) i.focus(); } }, 'Boshqa')),
      h('div', { class: 'muted' }, 'Soni har bemorga o\'zi: butun quti bo\'lsa — quti, aks holda dona.'), xato);
      return el;
    }
    function qatorEl(q) {
      const xato = h('div', { class: 'err', role: 'alert' });
      xatoEl.set(q.mnn, xato);
      const el = h('div', { class: 'aslida-q' + (q.dori ? '' : ' tanlanmagan') },
        h('div', { class: 'aslida-mnn' }, h('b', { 'data-asl': '' }, q.mnnNom), h('span', { class: 'aslida-dmed' }, hammaga ? hammaga.length + ' bemor' : 'DMED: ' + sonGuruh(q.dmed) + ' dona')));
      if (!q.dori || q.qidir) { el.append(qidiruvEl(q), xato); return el; }
      if (hammaga) return qatorHammaga(q, el, xato);
      const son = h('input', { type: 'text', inputmode: 'decimal', class: 'aslida-son-i', autocomplete: 'off', 'aria-label': q.mnnNom + ' — soni',
        value: q.soni == null ? '' : sonDona(q.soni) });
      // − / + — hozirgi birlikda bittaga (quti yoki dona); 0 va manfiyga tushmaydi. Qo'lda yozilgan son kabi (birlik almashsa aylantiriladi).
      // − chegarada disabled emas, aria-disabled (fokus tugmada qoladi), bosish e'tiborsiz.
      const kamYoq = () => !(q.soni > 1);
      const kam = h('button', { type: 'button', class: 'aslida-qadam', 'aria-label': q.mnnNom + ' — kamaytirish', 'aria-disabled': kamYoq() ? 'true' : 'false' }, '−');
      const kop = h('button', { type: 'button', class: 'aslida-qadam', 'aria-label': q.mnnNom + ' — ko\'paytirish' }, '+');
      const sonQoy = (v) => { q.soni = v; q.qoldaSon = true; q.tegildi = true; xato.textContent = ''; kam.setAttribute('aria-disabled', kamYoq() ? 'true' : 'false'); };
      son.addEventListener('input', () => {
        const v = Number(String(son.value).replace(',', '.').trim());
        sonQoy(son.value.trim() && Number.isFinite(v) ? v : null);
      });
      const qadam = (d) => {
        const v = Math.round(((q.soni > 0 ? q.soni : 0) + d) * 1000) / 1000;
        if (!(v > 0 && v < 1e6)) return;
        son.value = sonDona(v); sonQoy(v);
      };
      kam.addEventListener('click', () => { if (!kamYoq()) qadam(-1); });
      kop.addEventListener('click', () => qadam(1));
      const birlik = (b, l) => h('button', { type: 'button', class: 'aslida-birlik', 'aria-pressed': q.birlik === b ? 'true' : 'false',
        onclick: () => { if (q.birlik === b) return; q.tegildi = true; Object.assign(q, birlikAlmash(q, b)); chizQ(q); } }, l);
      const doza = q.dori.yoq ? null : dozaFarq(q.mnnNom, q.dori.nom);
      const iz = nuqtali([q.dori.ishlab ? asl(q.dori.ishlab) : null, q.dori.qoldiq != null ? 'bizda ' + sonDona(q.dori.qoldiq) + ' quti' : null,
        q.dori.dona ? 'qutida ' + q.dori.dona + ' dona' : null, q.dori.yoq ? h('span', { class: 'aslida-yoq' }, 'Oson\'da yo\'q') : null]);
      el.append(...[
        h('div', { class: 'aslida-tanlov' + (q.taklif ? ' taklif' : '') },
          h('span', { class: 'aslida-ok', 'aria-hidden': 'true' }, '✓'),
          h('div', { class: 'aslida-tanlov-m' }, h('div', { class: 'aslida-tanlov-nom', 'data-asl': '' }, q.dori.nom),
            iz.length ? h('div', { class: 'aslida-tanlov-iz' }, ...iz) : null,
            q.taklif ? h('div', { class: 'aslida-taklif-iz' }, q.yagona ? 'direktor belgilagan yagona dori' : 'oldingi bemordagidek') : null),
          h('button', { type: 'button', class: 'aslida-boshqa', 'aria-label': q.mnnNom + ' — boshqa dori', onclick: () => { q.qidir = true; q.tegildi = true; const i = chizQ(q).querySelector('input'); if (i) i.focus(); } }, 'Boshqa')),
        doza ? h('div', { class: 'aslida-ogoh', role: 'note' }, 'Doza boshqa: ' + doza.bor + ', kerak ' + doza.kerak) : null,
        q.eskirgan ? h('div', { class: 'aslida-ogoh', role: 'note' }, 'DMED soni o\'zgardi — sonini tekshiring') : null,
        h('div', { class: 'aslida-son' }, h('div', { class: 'aslida-stepper' }, kam, son, kop),
          h('div', { class: 'aslida-seg', role: 'group', 'aria-label': 'Birlik' }, birlik('quti', 'quti'), birlik('dona', 'dona'))),
        xato].filter(Boolean));
      return el;
    }
    // 16.12: yo'riqnoma holatga mos (avval «oldingi bemordagi dori tayyor» va «birinchi marta — tanlang» birga chiqardi).
    box.append(h('p', { class: 'muted aslida-yoriq' }, hammaga ? 'Tanlangan dori shu punktdagi ' + hammaga.length + ' bemorga yoziladi.'
      : qs.every((q) => q.dori) ? 'Dori oldingi bemordagidek tanlangan. To\'g\'ri bo\'lsa — pastdagi tugmani bosing.' : 'Qaysi dori berilganini tanlang.'), ...qs.map((q) => chizQ(q)));
    // Audit 1: oxirgi tanlovlar serverdan yangidan (boshqa xodim hozirgina tanlagani) — tegilmagan, saqlanmagan qatorlarga.
    Promise.resolve().then(() => ctx.oqi('aslidaTakliflar')).then((t) => {
      if (!Array.isArray(t) || !box.isConnected) return;
      if (R) R.tanlov = t;
      qs.forEach((q) => {
        // 02.12: direktor ro'yxati yangilangan bo'lishi mumkin — tegilmagan qatorda ro'yxat ham, taklif ham yangidan.
        const { rx, t: x, yagona } = aslidaTaklif(q.mnn, t);
        const rxOzg = JSON.stringify(q.ruxsat || null) !== JSON.stringify(rx);
        if (q.saqlangan || q.eskirgan || q.tegildi) { if (rxOzg) { q.ruxsat = rx; if (q.qidir || !q.dori) chizQ(q); } return; }
        q.ruxsat = rx;
        if (!x || (q.dori && q.dori.g === x.g && !!q.yagona === yagona)) { if (rxOzg) { if (!x && q.taklif) { q.dori = null; q.taklif = false; } chizQ(q); } return; }
        q.dori = { g: x.g, nom: x.nom, ishlab: x.ishlab || '', dona: x.dona || null, yoq: false, ...(x.soni != null ? { qoldiq: Number(x.soni) || 0 } : {}) };
        q.taklif = true; q.yagona = yagona; q.qidir = false;
        Object.assign(q, avtoSon(q.dmed, x.dona));
        chizQ(q);
      });
    }, () => {});
    const yubor = (keyin) => {
      let birinchi = null;
      qs.forEach((q) => {
        const x = xatoEl.get(q.mnn);
        const m = !q.dori || q.qidir ? 'Qaysi dori berilganini tanlang' : hammaga ? '' : !(q.soni > 0 && q.soni < 1e6) ? 'Sonini yozing'
          : q.birlik === 'dona' && !Number.isInteger(q.soni) ? 'Dona — butun son bo\'lsin' : '';
        x.textContent = m;
        if (m && !birinchi) birinchi = qEl.get(q.mnn);
      });
      if (birinchi) { birinchi.scrollIntoView({ block: 'center' }); const f = birinchi.querySelector('input'); if (f) f.focus(); return; }
      if (hammaga) { close(); hammagaYoz(ctx, hammaga, qs[0], o.eski); return; }
      const qatorlar = qs.map((q) => ({ mnn: q.mnn, mnnNom: q.mnnNom, dmed: q.dmed, ...(q.dori.g ? { g: q.dori.g } : { yoq: true }),
        nom: q.dori.nom, ...(q.dori.ishlab ? { ishlab: q.dori.ishlab } : {}), ...(q.dori.dona ? { dona: q.dori.dona } : {}),
        soni: Math.round(q.soni * 1000) / 1000, birlik: q.birlik }));
      close();
      aslidaSaqla(ctx, z, qatorlar, o.oraldi);
      // 19.12: «Saqlash va QR» (yoki botga ulash oynasidan kelingan) — saqlangan nomlar bilan bemor boti oynasi.
      const k = typeof keyin === 'function' ? keyin : o.keyin;
      if (typeof k === 'function') k();
    };
    // Pastda yopishgan panel — bitta katta tugma (yopish — sarlavhadagi ×). 19.12: bitta bemor, dori berilgan — panel ustida havola
    // «📱 … va QR» (bemor boti: dori ichish eslatmalari); asosiy tugma bitta qoladi.
    const qrBilan = !hammaga && !o.keyin && berilganmi(z);
    if (qrBilan) box.append(h('button', { type: 'button', class: 'link bb-saqla-qr', onclick: () => yubor(() => botgaUla(ctx, z)) },
      o.oraldi ? '📱 O\'radim va botga ulash (QR)' : '📱 Saqlash va botga ulash (QR)'));
    box.append(h('div', { class: 'aslida-pastki' }, h('button', { type: 'button', class: 'p aslida-tasdiq', onclick: () => yubor() }, o.tugma)));
  }, { fokus: false });
}
// 16.12: punkt uchun tanlangan dori — ro'yxatdagi har bemorga (shu moddasi bo'lsa, Oson'dan chiqarilmagan bo'lsa) o'z soni bilan.
// Bitta bemorga alohida saqlangan boshqa dori (eski umumiy tanlovdan farqli) — tegilmaydi.
function hammagaYoz(ctx, bemorlar, q, eskiKalit) {
  let n = 0, qoldi = 0;
  bemorlar.forEach((p0) => {
    const p = (R && R.bemorlar.find((x) => x.id === p0.id)) || p0;
    if (p.oson || aslidaQulf(p, ctx)) return;
    const pq = aslidaBoshlangich(p, R && R.tanlov).find((x) => x.mnn === q.mnn);
    if (!pq) return;
    const k = doriKalit(pq.dori);
    if (pq.saqlangan && pq.dori && !pq.eskirgan && k !== eskiKalit && k !== doriKalit(q.dori)) { qoldi += 1; return; }
    if (pq.saqlangan && pq.dori && !pq.eskirgan && k === doriKalit(q.dori)) return;   // o'zgarmaydi
    const s = avtoSon(pq.dmed, q.dori.dona);
    if (!(s.soni > 0)) return;
    n += 1;
    aslidaSaqla(ctx, p, [{ mnn: pq.mnn, mnnNom: pq.mnnNom, dmed: pq.dmed, ...(q.dori.g ? { g: q.dori.g } : { yoq: true }), nom: q.dori.nom,
      ...(q.dori.ishlab ? { ishlab: q.dori.ishlab } : {}), ...(q.dori.dona ? { dona: q.dori.dona } : {}), soni: s.soni, birlik: s.birlik }], false);
  });
  if (n || qoldi) ctx.toast((n ? n + ' bemorga yozildi ✓' : 'O\'zgarish yo\'q') + (qoldi ? ' · ' + qoldi + ' bemorda alohida dori qoldi' : ''));
}
// Optimistik: ekranda darhol (O'raldi belgisi ham), server javobidan keyin — server yozgani; xato bo'lsa — eski holat.
function aslidaSaqla(ctx, z, qatorlar, oraldi) {
  const eski = { aslida: z.aslida, oraldi: z.oraldi, oraldiKim: z.oraldiKim, tanlov: R && R.tanlov };
  const t = Date.now();
  const yangi = new Map((z.aslida || []).map((a) => [a.mnn, a]));
  qatorlar.forEach((q) => yangi.set(q.mnn, { ...q, kim: ctx.x.ism, vaqt: t }));
  z.aslida = [...yangi.values()];
  if (R) {
    // Audit 1: «Oson'da yo'q» nomi — tanlovga kirmaydi (faqat shu bemorda).
    // 02.12: element MNN'ning ruxsat ro'yxatini ham saqlaydi — u qoladi.
    const osonli = qatorlar.filter((q) => q.g), ozg = new Set(osonli.map((q) => q.mnn));
    const bor = new Map((R.tanlov || []).map((x) => [x.mnn, x]));
    R.tanlov = [...(R.tanlov || []).filter((x) => !ozg.has(x.mnn)),
      ...osonli.map(({ mnn, g, nom, ishlab, dona }) => JSON.parse(JSON.stringify({ mnn, g, nom, ishlab, dona,
        mnnNom: (bor.get(mnn) || {}).mnnNom, ruxsat: (bor.get(mnn) || {}).ruxsat })))];
  }
  const yangiOraldi = oraldi && !z.oraldi;
  if (yangiOraldi) { z.oraldi = t; z.oraldiKim = ctx.x.ism; }
  kutilmoqda.add(z.id);
  ctx.rerender();
  if (yangiOraldi) oraldiToast(ctx, z);
  fon(ctx)('aslidaYoz', z.id, qatorlar, !!oraldi).then((r) => {
    kutilmoqda.delete(z.id);
    mahalliyVaqt = Date.now();
    if (r === null) {
      ['aslida', 'oraldi', 'oraldiKim'].forEach((k) => { if (eski[k] == null) delete z[k]; else z[k] = eski[k]; });
      if (R) R.tanlov = eski.tanlov;
      ctx.rerender(); yukla(ctx);
    } else if (r && Array.isArray(r.aslida)) { z.aslida = r.aslida; ctx.rerender(); }
    jonliYangila();
  });
}

// ---- Direktor: MNN uchun ruxsat etilgan dorilar (02.12, egasi: «Эналаприл 5 mg ga 2 ta dori kiritaman — Эналозид Моно yoki
// Эналаприл Синтез; berilayotganda yoki o'ralayotganda faqat shular ko'rinsin»). Server ilova.aslida_ruxsat_yoz — ro'yxatni butunlay
// almashtiradi (bo'sh — o'chadi). m0: { mnn, mnnNom }; keyin(tanlovlar) — saqlangach (o'rash oynasi o'zini yangilaydi).
export const RUXSAT_MAX = 10;
function ruxsatOyna(ctx, m0, keyin) {
  const el = ((R && R.tanlov) || []).find((x) => x && x.mnn === m0.mnn);
  const tanlangan = ((el && el.ruxsat) || []).map((d) => ({ ...d }));
  let band = false;
  sheet('Berish uchun dorilar', (box, close) => {
    box.classList.add('rx-oyna');
    const royEl = h('div', { class: 'rx-karta' });
    const nat = h('div', { class: 'aslida-natija', 'aria-live': 'polite' });
    let list = [], avlod = 0, taymer = null;
    const chizRoy = () => {
      royEl.textContent = '';
      royEl.append(h('div', { class: 'rx-bosh' }, h('b', { 'data-asl': '' }, m0.mnnNom), h('span', { class: 'muted' }, tanlangan.length + ' ta')));
      if (!tanlangan.length) royEl.append(h('div', { class: 'muted' }, 'Ro\'yxat bo\'sh — o\'rashda oddiy qidiruv chiqadi. Pastdan dori qo\'shing.'));
      tanlangan.forEach((d, n) => royEl.append(h('div', { class: 'rx-dori' },
        h('span', {}, h('span', { 'data-asl': '' }, d.nom), d.ishlab ? h('span', { class: 'muted' }, ' · ', asl(d.ishlab)) : null),
        h('button', { type: 'button', class: 'rx-ol', 'aria-label': d.nom + ' — ro\'yxatdan olib tashlash', onclick: () => { tanlangan.splice(n, 1); chizRoy(); chizNat(); } }, '×'))));
    };
    const chizNat = () => {
      nat.textContent = '';
      if (!list.length) return;
      list.slice(0, 12).forEach((d) => {
        const bor = tanlangan.some((x) => x.g === d.g), toldi = tanlangan.length >= RUXSAT_MAX;
        nat.append(h('button', { type: 'button', class: 'aslida-variant', disabled: bor || toldi ? true : null,
          onclick: () => { if (bor || toldi) return; tanlangan.push({ g: d.g, nom: d.nom, ishlab: d.ishlab || '', dona: d.dona || null, soni: Number(d.soni) || 0 }); chizRoy(); chizNat(); } },
        h('span', { class: 'aslida-v-nom', 'data-asl': '' }, (bor ? '✓ ' : '+ ') + d.nom),
        h('span', { class: 'aslida-v-iz' }, ...nuqtali([d.ishlab ? asl(d.ishlab) : null, 'bizda ' + sonDona(d.soni || 0) + ' quti']))));
      });
    };
    const i = h('input', { type: 'search', class: 'aslida-qidir', autocomplete: 'off', placeholder: 'Nomi yoki shtrix-kod' });
    const qidir = () => {
      const soz = qidiruvSozi(String(i.value).trim(), m0.mnnNom), a = ++avlod;
      if (soz.length < 2) { list = []; chizNat(); return; }
      nat.textContent = 'Qidirilmoqda…';
      Promise.resolve().then(() => ctx.oqi('aslidaQidir', soz)).then((r) => {
        if (a !== avlod) return;
        list = Array.isArray(r) ? r : [];
        chizNat();
        if (!list.length) nat.append(h('div', { class: 'muted' }, 'Topilmadi. Boshqacha yozing.'));
      }, (e) => { if (a === avlod) nat.textContent = 'Qidirib bo\'lmadi: ' + ((e && e.message) || 'internet'); });
    };
    i.addEventListener('input', () => { clearTimeout(taymer); taymer = setTimeout(qidir, 350); });
    const xato = h('div', { class: 'err', role: 'alert' });
    const saqla = h('button', { type: 'button', class: 'p', onclick: () => {
      if (band) return;
      band = true; saqla.disabled = true; xato.textContent = '';
      Promise.resolve(ctx.amal('aslidaRuxsat', m0.mnn, m0.mnnNom, tanlangan)).then((r) => {
        band = false; saqla.disabled = false;
        if (r == null) return;
        if (Array.isArray(r) && R) R.tanlov = r;
        ctx.toast(tanlangan.length ? 'Ro\'yxat saqlandi ✓' : 'Ro\'yxat o\'chirildi ✓');
        close();
        if (keyin) keyin((R && R.tanlov) || []);
        else ctx.rerender();
      }, (e) => { band = false; saqla.disabled = false; xato.textContent = (e && e.message) || 'Saqlab bo\'lmadi'; });
    } }, 'Saqlash');
    chizRoy();
    box.append(h('p', { class: 'muted', style: 'margin:0' }, 'O\'rashda va aptekadagi mijozga berishda bu modda uchun faqat shu dorilar ko\'rinadi.'),
      royEl, h('label', { class: 'aslida-qlabel' }, 'Dori qo\'shish (' + RUXSAT_MAX + ' tagacha)', i), nat, xato, saqla);
    qidir();
  }, { fokus: false, band: () => band });
}

// Direktor ekrani: «Berish dorilari» — so'nggi 7 kundagi bemorlar moddalari va ro'yxati bor moddalar; har biri — karta, bosilsa ruxsatOyna.
function ruxsatView(m, ctx) {
  if (!direktormi(ctx)) { m.append(h('div', { class: 'card muted' }, 'Faqat direktor uchun.')); return; }
  const jm = new Map();
  (R.bemorlar || []).forEach((z) => aslidaMnnlar(z).forEach((q) => { if (!jm.has(q.mnn)) jm.set(q.mnn, q.mnnNom); }));
  (R.tanlov || []).forEach((t) => { if (t && t.ruxsat && t.ruxsat.length && !jm.has(t.mnn)) jm.set(t.mnn, t.mnnNom || t.mnn); });
  m.append(h('p', { class: 'muted' }, 'Modda uchun dorilarni belgilasangiz, o\'rashda va aptekadagi mijozga berishda faqat shu dorilar ko\'rinadi. Belgilanmagan moddada — oddiy qidiruv.'));
  if (!jm.size) { m.append(h('div', { class: 'card muted' }, 'So\'nggi 7 kunda Oson\'dan chiqariladigan dori berilmagan.')); return; }
  const qatorlar = [...jm.entries()].map(([mnn, mnnNom]) => ({ mnn, mnnNom, rx: aslidaTaklif(mnn, R.tanlov).rx || [] }))
    .sort((a, b) => (b.rx.length ? 1 : 0) - (a.rx.length ? 1 : 0) || a.mnnNom.localeCompare(b.mnnNom));
  m.append(h('div', { class: 'mb-royxat' }, ...qatorlar.map((x) => h('div', { class: 'rx-karta' },
    h('div', { class: 'rx-bosh' }, h('b', { 'data-asl': '' }, x.mnnNom), h('span', { class: 'muted' }, x.rx.length ? x.rx.length + ' ta dori' : 'belgilanmagan')),
    ...x.rx.map((d) => h('div', { class: 'rx-dori' }, h('span', {}, h('span', { 'data-asl': '' }, d.nom), d.ishlab ? h('span', { class: 'muted' }, ' · ', asl(d.ishlab)) : null))),
    h('button', { type: 'button', class: x.rx.length ? 's' : 'p s', onclick: () => ruxsatOyna(ctx, x, null) }, x.rx.length ? 'O\'zgartirish' : 'Dorilarni belgilash')))));
}

// 30.10 (foydalanuvchi: "aptekadagi mijozlarning Oson'dan chiqarilmaganini umumiy hisoblash — atsetilsalitsildan nechta…; chiqarilganlari
// hisoblanib ketmasin, punktlar qo'shilmasin"): faqat ichki punkt (aptekadagi mijozlar), berilgan va hali Oson belgisi yo'qlar,
// «berilmadi» dorisiz; davr tanlovidan qat'i nazar — yuklangan hamma kunlar (server 7 kun beradi).
export function mijozOsonJami(bemorlar, ichki) {
  // 10.11: faqat oddiy retsept dorisi berilgan mijoz — Oson'dan chiqarilmaydi (ro'yxatga ham, belgiga ham kirmaydi).
  const qolgan = ichki ? (bemorlar || []).filter((z) => z.punktId === ichki && (z.holat === 'berildi' || z.holat === 'olindi') && !z.oson && !faqatOddiy(z)) : [];
  const J = osonJadval(qolgan);   // 02.12: jadval — berilgan dorilar bilan; jami — eski ko'rinish [[nom, soni]]
  return { qolgan, dorisiz: qolgan.filter((z) => !(Array.isArray(z.dorilar) && z.dorilar.length)).length, jadval: J, jami: J.map((e) => [e.nom, e.soni]) };
}
// «Hammasi Oson'dan chiqarildi» — tasdiq oynasida aynan belgilanadigan mijozlar jadvali (Oson'dan chiqarilgan miqdor bilan solishtirish
// uchun). Oyna ochilgan paytdagi ro'yxat yuboriladi; server faqat shularni va faqat hammasi hali belgilanmagan bo'lsa belgilaydi
// (oson_mijozlar) — aks holda hech narsa o'zgarmaydi. Dorilari kelmagan mijozlar kirmaydi (ular alohida).
function osonMijozlarSheet(ctx, mj, oraliq, qoy) {
  const list = mj.qolgan.filter((z) => Array.isArray(z.dorilar) && z.dorilar.length);
  const jami = osonJadval(list), idlar = list.map((z) => z.id);
  sheet('Oson\'dan chiqarildimi?', (box, close) => {
    box.append(
      h('p', { class: 'muted', style: 'margin:0' }, MIJOZ_NOM + ' · ' + list.length + ' mijoz · ' + oraliq + '. Oson Apteka\'dan aynan shu miqdor chiqarilganini tekshiring:'),
      kiritilmaganBanner(list, 'mijoz'),
      h('div', { class: 'oj' }, ...jadvalKartalar(jami)),
      mj.dorisiz ? h('div', { class: 'msg warn' }, mj.dorisiz + ' mijozning dorilari ro\'yxati yo\'q — ular belgilanmaydi') : null,
      h('button', { class: 'p', onclick: () => {
        close();
        qoy(list, true, () => fon(ctx)('osonMijozlar', idlar).then((r) => { if (r !== null) ctx.toast(list.length + ' mijoz Oson\'dan chiqarildi ✓'); return r; }));
      } }, 'Ha, chiqardim — ' + list.length + ' mijoz'),
      h('button', { class: 's', onclick: close }, 'Yo\'q, bekor'));
  }, { fokus: false });
}
// Belgi darhol ko'rinadi (optimistik); server javobidan keyin hamma telefonda. Xato bo'lsa — eski holat qaytadi.
function qoyOson(ctx, zlar, v, amal) {
  const eski = zlar.map((z) => [z, z.oson, z.osonKim]);
  const t = Date.now();
  zlar.forEach((z) => { kutilmoqda.add(z.id); if (v) { z.oson = z.oson || t; z.osonKim = z.osonKim || ctx.x.ism; } else { delete z.oson; delete z.osonKim; } });
  ctx.rerender();
  amal().then((r) => {
    zlar.forEach((z) => kutilmoqda.delete(z.id));
    mahalliyVaqt = Date.now();
    if (r === null) { eski.forEach(([z, o, k]) => { if (o) { z.oson = o; z.osonKim = k; } else { delete z.oson; delete z.osonKim; } }); ctx.rerender(); yukla(ctx); }
    jonliYangila();
  });
}
const osonBelgiMatni = (zlar) => {
  const oxirgi = zlar.slice().sort((a, b) => b.oson - a.oson)[0];
  return '✓ Oson\'dan chiqarildi · ' + (oxirgi.osonKim ? oxirgi.osonKim + ' · ' : '') + vaqt(oxirgi.oson);
};

// 16.12 (egasi tanlagan «Oson A»): Oson'ga kiritilgan qatorlar shu telefonda belgilanadi (punkt + kun bo'yicha). Kalitda soni ham bor —
// keyin bemorning dorisi o'zgarib son o'zgarsa, belgi o'zi tushadi. localStorage yo'q bo'lsa — xotirada.
const osonBelgiX = new Map();
const osonBelgiK = (tp) => 'osonBelgi:' + tp.punktId + '|' + tp.kun;
function osonBelgiOl(tp) {
  try { const v = JSON.parse(localStorage.getItem(osonBelgiK(tp)) || '[]'); return new Set(Array.isArray(v) ? v : []); }
  catch (e) { return new Set(osonBelgiX.get(osonBelgiK(tp)) || []); }
}
function osonBelgiYoz(tp, s) {
  const a = [...s].slice(-300);
  osonBelgiX.set(osonBelgiK(tp), a);
  try { if (a.length) localStorage.setItem(osonBelgiK(tp), JSON.stringify(a)); else localStorage.removeItem(osonBelgiK(tp)); } catch (e) { /* xotirada qoladi */ }
}
// «3 quti 60 dona» → ['3 quti', '+ 60 dona'] (ekranda ikki qator, bir xil kattalikda).
export const sonQismlar = (son) => {
  const q = String(son).match(/([\d.,\s]+) quti/), d = String(son).match(/([\d.,\s]+) dona/);
  return [q ? q[1].trim() + ' quti' : null, d ? (q ? '+ ' : '') + d[1].trim() + ' dona' : null].filter(Boolean);
};
// Bitta Oson dorisini qaysi bemorlarga, nechtadan berilgani (› oynasi uchun).
export function osonKimlar(bemorlar, mnn, p) {
  return (bemorlar || []).flatMap((z) => aslidaHolat(z).filter(({ q, a }) => q.mnn === mnn && a && String(a.nom) === p.nom && (a.ishlab || '') === p.ishlab)
    .map(({ a }) => ({ z, son: sonDona(Number(a.soni) || 0) + ' ' + (a.birlik === 'quti' ? 'quti' : 'dona') })));
}
// Punkt to'plami: Oson'dan bir yo'la (oson_toplam: hali belgilanmaganlarga, ekranda ko'ringan soni bilan).
// 16.12 («Oson A»): har Oson dorisi — bitta qator (nomi, zavodi, nechta bemor, «3 quti + 60 dona»); qatorni bosish — «Oson'ga kiritdim»
// belgisi, › — qaysi bemorlarga. Dorisi yozilmagan modda (o'ralmagan yoki tanlanmagan) — qizil
// qator («O'rashga»; O'rash bo'limi yo'q joyda — punkt dori oynasi). Asosiy tugma hamma qator belgilanmaguncha va yozilmagan dori qolguncha ishlamaydi (sababi tugmada); bosilsa — oxirgi tekshiruv oynasi.
function osonPunkt(m, ctx, tp, nom, bolim = false, orashgaOt = null) {
  const bem = tp.bemorlar.filter(berilganmi);
  if (!bem.length) { m.append(h('div', { class: 'card muted' }, 'Hali dori berilmagan — Oson\'dan chiqaradigan narsa yo\'q.')); return; }
  if (tp.navbat) m.append(h('div', { class: 'msg warn', role: 'status' }, 'Hali ' + tp.navbat + ' bemor navbatda. Punkt dorilarini Oson\'dan hammasi berilgandan keyin bir yo\'la chiqargan qulay.'));
  const qoy = (zlar, v, amal) => qoyOson(ctx, zlar, v, amal);
  // Audit 10.11: faqat oddiy retsept dorisi berilganlar Oson'dan chiqarilmaydi — «yangi» ga kirmaydi (server oson_toplam ham sanamaydi).
  const yangi = bem.filter(osonKerak), belgili = bem.filter((z) => z.oson), oddiy = bem.filter((z) => !z.oson && faqatOddiy(z));
  const jadvalda = yangi.length ? yangi : bem;
  const jami = osonJadval(jadvalda);
  const sar = nom + ' · ' + kunQisqa(tp.kun);
  const nusxa = sar + ' · ' + (yangi.length || bem.length) + ' bemor\n' + jadvalNusxa(jami);
  const nusxaTugma = h('button', { class: 'oj-ikkinchi', onclick: () => nusxaOl(nusxa, ctx.toast, 'Jadval nusxalandi ✓') }, 'Nusxalash');
  const royxat = ochiladi('Bemorlar ro\'yxati (' + bem.length + ')', bem.slice().sort((a, c) => a.n - c.n).map((z) => h('div', { class: 'item', style: z.oson ? 'background:var(--fill)' : '' },
    h('div', { class: 'line', style: 'border:0;padding:0' }, h('b', { 'data-asl': '' }, z.n + ') ' + (z.ism || 'Ismsiz')), z.oson ? h('span', { style: 'color:var(--accent)' }, '✓') : null),
    ...(Array.isArray(z.dorilar) ? z.dorilar : []).map((d) => h('div', { style: 'padding-left:12px', 'data-asl': '' }, '• ' + doriMatni(d))))),
  { k: 'oson-' + tp.punktId + tp.kun, cls: 'karta list' });
  const wrap = h('div', { class: 'oj', id: bolim ? null : 'punkt-oson-jadval' });
  m.append(wrap);
  // Hammasi chiqarilgan (yoki chiqariladigan dori yo'q) — holat, ma'lumot uchun jadval, «Belgini olib tashlash».
  if (!yangi.length) {
    if (osonBelgiOl(tp).size) osonBelgiYoz(tp, new Set());   // boshqa telefonda chiqarilgan — shu telefondagi belgilar eskirdi
    wrap.append(h('div', { class: 'card list' },
      h('div', { class: 'line', style: 'border:0;padding:0' }, kartaSarlavha('Oson Apteka\'dan chiqarish'), h('span', { class: 'muted' }, bem.length + ' bemor')),
      oddiy.length ? h('span', { class: 'muted' }, oddiy.length + ' bemorga faqat oddiy retsept dorisi berilgan — Oson\'dan chiqarilmaydi') : null,
      h('span', { style: 'color:var(--accent);font-weight:600' }, belgili.length ? osonBelgiMatni(belgili) : '✓ Oson\'dan chiqariladigan dori yo\'q')),
    ...(belgili.length && jami.length ? jadvalKartalar(jami) : []),
    h('div', { class: 'oj-amallar' }, nusxaTugma, belgili.length ? h('button', { class: 'oj-ikkinchi', onclick: () => tasdiqlash(sar + ' — "Oson\'dan chiqarildi" belgisi hamma bemordan olib tashlansinmi?')
      .then((ha) => ha && qoy(belgili, false, () => fon(ctx)('osonToplam', tp.punktId, tp.kun, false, belgili.length))) }, 'Belgini olib tashlash') : null),
    royxat);
    return;
  }
  // Belgi kaliti: modda, dori, soni va qaysi bemorlar — kech kelgan bemor yoki o'zgargan son eski belgini ishlatmaydi.
  const qatorlar = jami.flatMap((e) => e.mahsulot.map((p) => ({ e, p,
    k: e.mnn + '|' + p.nom + '|' + p.ishlab + '|' + p.son + '|' + osonKimlar(jadvalda, e.mnn, p).map((x) => x.z.id).sort().join(',') })));
  const tanlanmagan = jami.filter((e) => e.aniq > 0);
  const kalitlar = new Set(qatorlar.map((x) => x.k));
  const belgi = new Set([...osonBelgiOl(tp)].filter((k) => kalitlar.has(k)));
  const n = qatorlar.length, k = qatorlar.filter((x) => belgi.has(x.k)).length;
  const tayyor = k === n && !tanlanmagan.length;   // dorilar ro'yxati kelmagan (n = 0) — tasdiqlash mumkin
  const oralmagan = yangi.filter((z) => z.holat === 'berildi' && !z.oraldi).length;
  const almash = (x, v) => {
    const s = osonBelgiOl(tp);
    if (v) s.add(x.k); else s.delete(x.k);
    osonBelgiYoz(tp, s);
    ctx.rerender();
  };
  const foiz = n ? Math.round(k / n * 100) : 0;
  wrap.append(h('div', { class: 'card list oo-bosh' },
    h('div', { class: 'line oo-sar' }, kartaSarlavha('Oson Apteka\'dan chiqarish'), h('span', { class: 'muted' }, yangi.length + ' bemor')),
    h('ol', { class: 'oo-qadam' }, h('li', {}, 'Oson\'da yangi hujjat oching'), h('li', {}, 'Qatorni kiriting (chala quti — donada)'), h('li', {}, 'Shu yerda qatorni bosib belgilang')),
    h('div', { class: 'ob-j-q', role: 'status' }, h('b', {}, k + ' / ' + n + ' kiritildi'), tanlanmagan.length ? h('span', { class: 'oo-yoq-iz' }, tanlanmagan.length + ' ta dori yozilmagan') : null),
    h('div', { class: 'ob-bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + foiz + '%' })),
    belgili.length ? h('span', { class: 'muted' }, belgili.length + ' bemor avval chiqarilgan — ro\'yxatda faqat yangi ' + yangi.length + ' bemor') : null,
    oddiy.length ? h('span', { class: 'muted' }, oddiy.length + ' bemorga faqat oddiy retsept dorisi berilgan — Oson\'dan chiqarilmaydi') : null));
  if (oralmagan) wrap.append(h('div', { class: 'msg warn', role: 'status' }, 'Hali ' + oralmagan + ' bemor o\'ralmagan. O\'rashda dori almashsa, sonlar ham o\'zgaradi — avval o\'rashni tugatgan ma\'qul.'));
  const kimlarOyna = (x) => sheet(mahsulotEl(x.p), (box, close) => {
    const kim = osonKimlar(jadvalda, x.e.mnn, x.p).sort((a, b) => (a.z.n || 0) - (b.z.n || 0));
    const bor = osonBelgiOl(tp).has(x.k);
    box.append(h('p', { class: 'muted oo-p' }, ...nuqtali([x.p.ishlab ? asl(x.p.ishlab) : null, 'Oson\'ga: ' + x.p.son])),
      h('div', { class: 'card list' }, ...kim.map(({ z, son }) => h('div', { class: 'line' }, h('span', {}, (z.n ? z.n + '. ' : ''), h('span', { 'data-asl': '' }, z.ism || 'Bemor')), h('b', {}, son)))),
      h('button', { type: 'button', class: bor ? 's' : 'p', onclick: () => { close(); almash(x, !bor); } }, bor ? 'Belgini olib tashlash' : '✓ Oson\'ga kiritdim'));
  });
  if (!n && !tanlanmagan.length) wrap.append(h('div', { class: 'card muted' }, 'Dorilar ro\'yxati kelmagan — Oson\'dan qo\'lda chiqaring, keyin pastdagi tugmani bosing.'));
  else wrap.append(h('div', { class: 'card list oo-royxat' },
    ...tanlanmagan.map((e) => h('div', { class: 'oo-q yoq' },
      h('span', { class: 'oo-un', 'aria-hidden': 'true' }, '!'),
      h('span', { class: 'oo-m' }, h('b', { 'data-asl': '' }, e.nom), h('span', { class: 'oo-iz' }, 'dori yozilmagan · ' + sonGuruh(e.aniq) + ' dona')),
      h('button', { type: 'button', class: 'oo-tanla', onclick: () => (orashgaOt ? orashgaOt() : punktDoriOyna(ctx, tp)) }, orashgaOt ? 'O\'rashga' : 'Tanlash'))),
    ...qatorlar.map((x, i) => {
      const b = belgi.has(x.k);
      return h('div', { class: 'oo-q' + (b ? ' tayyor' : '') },
        h('button', { type: 'button', class: 'oo-bel', 'aria-pressed': String(b), 'data-k': 'oo-' + x.k, onclick: () => almash(x, !b) },
          h('span', { class: 'oo-ck', 'aria-hidden': 'true' }, b ? ikon('check') : null),
          h('span', { class: 'oo-m' }, h('span', { class: 'oo-nom', 'data-asl': '', id: 'oo-n-' + tp.punktId + '-' + i }, qisqaNom(x.p.nom)),
            h('span', { class: 'oo-iz' }, ...nuqtali([osonKimlar(jadvalda, x.e.mnn, x.p).length + ' bemor', x.p.yoq ? 'Oson\'da yo\'q' : null]))),
          h('span', { class: 'oo-son' }, ...sonQismlar(x.p.son).map((s) => h('span', {}, s)))),
        h('button', { type: 'button', class: 'oo-kim', id: 'oo-k-' + tp.punktId + '-' + i, 'aria-labelledby': 'oo-k-' + tp.punktId + '-' + i + ' oo-n-' + tp.punktId + '-' + i, onclick: () => kimlarOyna(x) },
          h('span', { class: 'yashirin' }, 'Qaysi bemorlarga: '), h('span', { 'aria-hidden': 'true' }, '›')));
    })));
  const sabab = tanlanmagan.length ? tanlanmagan.length + ' ta dori yozilmagan — avval O\'rashni tugating' : (n - k) + ' ta qoldi — hammasini belgilang';
  const tekshir = () => sheet('Oson\'dan chiqarildimi?', (box, close) => {
    const chala = qatorlar.filter((x) => sonQismlar(x.p.son).length > 1);
    box.append(n ? h('p', { class: 'oo-p' }, 'Oson\'dagi hujjatda ', h('b', {}, n + ' ta qator'), ' bo\'lishi kerak.') : null,
      chala.length ? h('div', { class: 'card list' }, h('span', { class: 'muted' }, 'Chala qutilar — donasini tekshiring:'),
        ...chala.map((x) => h('div', { class: 'line' }, mahsulotEl(x.p), h('b', {}, x.p.son)))) : null,
      h('p', { class: 'muted', style: 'margin:0' }, 'Tasdiqlasangiz, ' + yangi.length + ' bemor «Oson\'dan chiqarildi» deb belgilanadi (hamma telefonda ko\'rinadi).'),
      h('button', { type: 'button', class: 'p', onclick: () => {
        close();
        // Belgilar — faqat server yozgach tozalanadi (xato bo'lsa — qoladi, qayta belgilash shart emas).
        qoy(yangi, true, () => fon(ctx)('osonToplam', tp.punktId, tp.kun, true, yangi.length).then((r) => { if (r !== null) osonBelgiYoz(tp, new Set()); return r; }));
      } }, n ? 'Ha, ' + n + ' qatorni kiritdim' : 'Ha, chiqardim'),
      h('button', { type: 'button', class: 's', onclick: close }, 'Yo\'q, qaytish'));
  });
  wrap.append(h('div', { class: 'oj-amallar' },
    h('button', { class: 'p oj-asosiy' + (tayyor ? '' : ' oo-yopiq'), 'aria-disabled': tayyor ? null : 'true',
      onclick: () => (tayyor ? tekshir() : ctx.toast(sabab)) }, tayyor ? 'Oson\'dan chiqardim — ' + yangi.length + ' bemor' : sabab),
    nusxaTugma), royxat);
}

// Aptekadagi mijozlar (o'z retsepti bilan kelgan, kengaytma bergan). Server 7 kun beradi.
// 02.12 (egasi): «kirganda birinchi bemorlar ro'yxati va dorilari bo'lsin; tepada 2 ta bo'lim — bemorlar ro'yxati va umumiy ro'yxat;
// bemorlar ro'yxatini tartibli qil». Bo'limlar: «Bemorlar» — kun bo'yicha guruhlangan kartalar (eng yangisi tepada); «Umumiy ro'yxat» —
// Oson'dan chiqarilmaganlar jadvali va «Hammasi Oson'dan chiqarildi».
function mijozView(m, ctx) {
  jonliBoshla(ctx);
  m.append(orqaTugma(ctx), h('h2', { class: 'bolim-s' }, MIJOZ_NOM));
  m.append(jonliBelgi());
  const qoy = (zlar, v, amal) => qoyOson(ctx, zlar, v, amal);
  const hammasi = R.bemorlar.filter((z) => mijozmi(z) && berilganmi(z));
  if (!hammasi.length) { m.append(h('div', { class: 'card muted' }, 'So\'nggi 7 kunda aptekadagi mijozga dori berilmagan.')); return; }
  const mj = mijozOsonJami(R.bemorlar, R.ichki);
  m.append(h('div', { class: 'mijoz-bolim' }, pills([['bemorlar', 'Bemorlar · ' + hammasi.length], ['umumiy', 'Umumiy ro\'yxat' + (mj.qolgan.length ? ' · ' + mj.qolgan.length : '')]],
    mijozBolim, (v) => { mijozBolim = v; ctx.rerender(); }, 'Bo\'lim')));
  if (mijozBolim === 'umumiy') return mijozUmumiy(m, ctx, mj, qoy);
  // 08.12 (egasi tanlagan «B — ixcham ro'yxat»): har mijoz — bitta qator (ism, nechta dori, vaqt, holat); bosilsa pastdan oyna —
  // dorilari va tugmalari. «Hammasi / Chiqarilmagan» tanlagichi olib tashlandi. Tartib — vaqt bo'yicha (eng yangisi tepada):
  // 28.10 (egasi: «chiqarildi bossa ro'yxat yo'qolib qolmasin, joyida tursin») — chiqarilgan qator o'z joyida «✓ Chiqarildi» bo'ladi.
  const kutadi = (z) => !z.oson && !faqatOddiy(z);
  const kunlar = new Map();
  hammasi.slice().sort((a, c) => c.ts - a.ts)
    .forEach((z) => { const k = H.kunKey(z.ts); if (!kunlar.has(k)) kunlar.set(k, []); kunlar.get(k).push(z); });
  mijozOynaYangila();
  kunlar.forEach((zlar, k) => {
    const qolgan = zlar.filter(kutadi).length;
    m.append(h('div', { class: 'mb-kun' }, h('h3', {}, kunNom(k).replace(/^./, (c) => c.toUpperCase())),
      h('span', { class: 'muted' }, zlar.length + ' mijoz' + (qolgan ? ' · ' + qolgan + ' tasi chiqarilmagan' : ''))));
    m.append(h('div', { class: 'card list mq-royxat' }, ...zlar.map((z) => mijozQator(z, ctx, qoy))));
  });
}

// Ixcham qator holati (sof — test): [rang, matn].
export function mijozHolati(z) {
  if (z.oson) return ['ok', '✓ Chiqarildi'];
  if (faqatOddiy(z)) return ['', 'Oddiy retsept'];
  if (osonDori(z) && aslidaEskirgan(z)) return ['warn', 'DMED soni o\'zgardi'];
  if (osonDori(z) && !aslidaToliq(z)) return ['warn', 'Dori kiritilmagan'];
  return ['warn', 'Chiqarilmagan'];
}
// Ixcham qator: chapda ism va «2 dori · 17:10», o'ngda holat. Bosilsa — mijozSheet.
function mijozQator(z, ctx, qoy) {
  const [cls, matn] = mijozHolati(z);
  const n = Array.isArray(z.dorilar) ? z.dorilar.length : 0;
  const iz = [n ? n + ' dori' : 'dorilar kelmagan', vaqt(z.ts)].join(' · ');
  // Audit 08.12: data-k — oyna yopilganda fokus shu qatorga qaytadi (holat matni o'zgarsa ham); yashirin vergullar — ekran o'quvchi
  // «Ism, 2 dori · 17:10, Chiqarilmagan» deb o'qisin (aria-label emas: ism kirillga o'tmasin).
  return h('button', { type: 'button', class: 'mq' + (cls === 'warn' ? '' : ' tayyor'), 'data-k': 'mq-' + z.id, onclick: () => mijozSheet(z, ctx, qoy) },
    h('span', { class: 'mq-m' }, h('b', { class: 'mq-ism', 'data-asl': '' }, z.ism || 'Mijoz'), h('span', { class: 'yashirin' }, ', '),
      h('span', { class: 'mq-iz' }, iz)),
    h('span', { class: 'yashirin' }, ', '), h('span', { class: 'mq-holat' + (cls ? ' ' + cls : '') }, matn),
    h('span', { class: 'mq-ok', 'aria-hidden': 'true' }, '›'));
}
// Oyna ichi: amal bajarilgach oyna yopiladi — ro'yxatda yangi holat ko'rinadi. Audit 08.12: avval amal (ro'yxat qayta chiziladi),
// keyin yopish — fokus yangi chizilgan qatorga (data-k) qaytadi.
function mijozOynaIchi(o, z) {
  const kar = mijozBemorKarta(z, o.ctx, (zlar, v, amal) => { o.qoy(zlar, v, amal); o.close(); }, o.close);
  kar.dataset.izoh = JSON.stringify([z.oson || 0, z.osonKim || '', z.aslida || null, z.holat, z.dorilar || null, z.berdi || '']);
  return kar;
}
function mijozSheet(z, ctx, qoy) {
  sheet([asl(z.ism || 'Mijoz'), ' · ' + vaqt(z.ts)], (box, close) => {
    box.classList.add('mq-oyna');
    const o = { id: z.id, box, close, ctx, qoy };
    mijozOyna = o;
    box.append(mijozOynaIchi(o, z));
  });
}
// Audit 08.12: oyna ochiq turganda ro'yxat yangilansa (boshqa telefon chiqardi, to'liq qayta yuklandi) — oyna ichi yangi ma'lumot bilan
// qayta chiziladi (eski obyekt ustida amal bajarilmasin); mijoz ro'yxatdan chiqib ketgan bo'lsa — oyna yopiladi.
function mijozOynaYangila() {
  const o = mijozOyna;
  if (!o) return;
  if (!o.box.isConnected) { mijozOyna = null; return; }
  const z = R && R.bemorlar.find((x) => x.id === o.id && mijozmi(x) && berilganmi(x));
  if (!z) { mijozOyna = null; o.close(); return; }
  const eski = o.box.querySelector('.mb-karta');
  const yangi = mijozOynaIchi(o, z);
  if (eski && eski.dataset.izoh === yangi.dataset.izoh) return;   // o'zgarmagan — fokus va aylantirish joyida qolsin
  if (eski) eski.replaceWith(yangi); else o.box.append(yangi);
}

// Umumiy ro'yxat: Oson'dan chiqarilmaganlar jami («Jadval A»): sarlavha kartasi, kiritilmaganlar banneri, har MNN — oq karta, tugmalar.
function mijozUmumiy(m, ctx, mj, qoy) {
  if (!mj.qolgan.length) { m.append(h('div', { class: 'card', style: 'color:var(--kirim);font-weight:600' }, '✓ Hammasi Oson\'dan chiqarilgan')); return; }
  const kunlar = [...new Set(mj.qolgan.map((z) => H.kunKey(z.ts)))].sort();
  const oraliq = kunlar.length > 1 ? kunQisqa(kunlar[0]) + '–' + kunQisqa(kunlar[kunlar.length - 1]) : kunQisqa(kunlar[0]);
  const nusxa = MIJOZ_NOM + ' · Oson\'dan chiqarilmagan · ' + mj.qolgan.length + ' mijoz (' + oraliq + ')\n' + jadvalNusxa(mj.jadval);
  m.append(h('div', { class: 'oj', id: 'mijoz-oson-jami' },
    h('div', { class: 'card list' },
      h('div', { class: 'line', style: 'border:0;padding:0' }, kartaSarlavha('Oson\'dan chiqarilmagan'), h('span', { class: 'muted' }, mj.qolgan.length + ' mijoz')),
      h('span', { class: 'muted' }, oraliq + ' · Oson\'dan chiqarilganlar va punktlar kirmaydi')),
    kiritilmaganBanner(mj.qolgan, 'mijoz'),
    ...(mj.jami.length ? jadvalKartalar(mj.jadval)
      : [h('div', { class: 'card muted' }, 'Dorilar ro\'yxati kelmagan')]),
    mj.dorisiz ? h('div', { class: 'msg warn' }, mj.dorisiz + ' mijozning dorilari ro\'yxati kelmagan — jadvalga kirmadi, ularni «Bemorlar» bo\'limida alohida belgilang') : null,
    h('div', { class: 'oj-amallar' },
      mj.jami.length ? h('button', { class: 'p oj-asosiy', onclick: () => osonMijozlarSheet(ctx, mj, oraliq, qoy) }, 'Hammasi Oson\'dan chiqarildi') : null,
      h('button', { class: 'oj-ikkinchi', onclick: () => nusxaOl(nusxa, ctx.toast, 'Jadval nusxalandi ✓') }, 'Nusxalash'))));
  m.append(h('p', { class: 'muted' }, 'Oson Apteka dasturidan chiqargach shu yerda belgilang — belgi hamma telefonda ko\'rinadi.'));
}

// Bitta mijoz kartasi (02.12, «tartibli»): tepada ism va vaqt, holat belgisi; har modda — DMED nomi va soni, ostida aslida berilgan
// dori («→ Энап … — 2 quti»); pastda bitta asosiy tugma (keyingi ish) va kichik havolalar.
function mijozBemorKarta(z, ctx, qoy, yop) {
  const mnnlar = aslidaHolat(z), kerak = osonDori(z), toliq = aslidaToliq(z), qulf = aslidaQulf(z, ctx), oddiy = faqatOddiy(z);
  const holat = z.oson ? ['ok', osonBelgiMatni([z])] : oddiy ? ['', 'Oddiy retsept — Oson\'dan chiqarilmaydi']
    : kerak && !toliq ? ['warn', 'Qaysi dori berilgani kiritilmagan'] : ['info', 'Oson\'dan chiqarilmagan'];
  const dorilar = Array.isArray(z.dorilar) ? z.dorilar : [];
  const boshqa = dorilar.filter((d) => !chiqarDori(d));   // berilmagan / oddiy retsept dorilari — qisqa qator
  const oyna = () => { if (yop) yop(); aslidaOyna(ctx, z, { oraldi: false, tugma: 'Saqlash' }); };
  const chiqardim = () => tasdiqlash((z.ism || 'Mijoz') + ' — dorilar Oson Apteka\'dan chiqarildimi?')
    .then((ha) => ha && qoy([z], true, () => fon(ctx)('bemorOson', z.id, true)));
  const kiritsin = kerak && !qulf && !toliq;
  const asosiy = z.oson || oddiy ? null
    : kiritsin ? h('button', { type: 'button', class: 'p aslida-berildi', onclick: oyna }, 'Qaysi dori berildi?')
      : h('button', { type: 'button', class: 'p', onclick: chiqardim }, 'Oson\'dan chiqardim');
  const havolalar = [
    kerak && !qulf && toliq ? h('button', { type: 'button', class: 'link aslida-ozgart', onclick: oyna }, 'Berilgan dorini o\'zgartirish') : null,
    kiritsin && !z.oson && !oddiy ? h('button', { type: 'button', class: 'link', onclick: chiqardim }, 'Oson\'dan chiqardim') : null,
    z.oson ? h('button', { type: 'button', class: 'link', onclick: () => tasdiqlash('"Oson\'dan chiqarildi" belgisi olib tashlansinmi?')
      .then((ha) => ha && qoy([z], false, () => fon(ctx)('bemorOson', z.id, false))) }, 'Belgini olib tashlash') : null,
    kochirTugma(z, ctx, yop)].filter(Boolean);
  return h('div', { class: 'mb-karta' + (z.oson ? ' tayyor' : '') },
    yop ? null : h('div', { class: 'mb-bosh' }, h('b', { class: 'mb-ism', 'data-asl': '' }, z.ism || 'Mijoz'), h('span', { class: 'mb-vaqt' }, vaqt(z.ts))),
    h('span', { class: 'mb-holat' + (holat[0] ? ' ' + holat[0] : '') }, holat[1]),
    dorilar.length ? h('div', { class: 'mb-dorilar' },
      ...mnnlar.map(({ q, a, eski }) => {
        const x = a || eski;
        return h('div', { class: 'mb-dori' },
          h('div', { class: 'mb-mnn' }, h('span', { 'data-asl': '' }, q.mnnNom), h('span', { class: 'mb-son' }, sonGuruh(q.dmed) + ' dona')),
          x ? h('div', { class: 'aslida-bel mb-asl' + (eski ? ' aslida-eski' : '') }, '→ ', mahsulotEl(x),
            ' — ' + sonDona(x.soni) + ' ' + (x.birlik === 'quti' ? 'quti' : 'dona'), x.yoq ? ' · Oson\'da yo\'q' : '',
            eski ? ' · DMED soni o\'zgardi — qayta kiriting' : '') : null);
      }),
      ...boshqa.map((d) => h('div', { class: 'mb-dori mb-boshqa', 'data-asl': '' }, doriMatni(d))))
      : h('div', { class: 'muted' }, 'Dorilar ro\'yxati kelmagan'),
    kerak && qulf && !toliq ? h('div', { class: 'muted aslida-izoh', role: 'note' }, QULF_MATN) : null,
    berdiBelgi('div', z),
    asosiy || havolalar.length ? h('div', { class: 'mb-amallar' }, asosiy, ...havolalar) : null);
}


// Bemor oynasidagi holat tugmalari (audit 10.11) — sof funksiya (tests/miniapp-audit-retsept.test.mjs). Qoidalar server bemor_holat
// bilan bir xil (20261028160000_pul_audit): olib ketildi — faqat berilgandan; DMED'da kodi berilgan bemor qaytmaydi; o'ralgan yoki Oson'dan
// chiqarilganni faqat direktor qaytaradi. Natija: { berildi, olindi, navbat, ochilmadi } — null (tugma yo'q) yoki { tasdiq: matn | null };
// izoh — nega qaytarish tugmasi yo'q.
export function bemorAmallari(z, direktor) {
  const ber = berilganmi(z), qr = qrBemor(z);
  let izoh = null, qaytar = true;
  if (ber && z.dmedKod) { qaytar = false; izoh = 'Kodi DMED\'da berilgan — navbatga qaytarib bo\'lmaydi. Berilmagan kodi bo\'lsa — aptekadagi kompyuterda «Qayta urinish» bilan bering.'; }
  else if (ber && (z.oraldi || z.oson) && !direktor) {
    qaytar = false;
    izoh = (z.oson ? 'Oson\'dan chiqarilgan' : 'O\'ralgan') + ' — navbatga yoki «Ochilmadi»ga qaytarishni faqat direktor qiladi.';
  }
  // Berilgan bemor qaytsa server dorilar, O'raldi va Oson belgisini o'chiradi, partiya sarfini bekor qiladi — oqibati aytiladi.
  const yoqoladi = (nima) => (ber ? nima + '\n\nDiqqat: shu bemorning dorilar ro\'yxati, «O\'raldi» va «Oson» belgisi o\'chadi.'
    + (z.berdi ? ' Uni kompyuter (' + z.berdi + ') bergan — dori haqiqatan berilmagan bo\'lsagina bosing.' : '') : null);
  return {
    berildi: z.holat === 'berildi' ? null : { tasdiq: z.holat === 'navbat' ? '«Berildi» deb belgilansinmi?\n\nDiqqat: aptekadagi kompyuter bu bemorni endi DMED\'da OCHMAYDI '
      + 'va dorilari yozilmaydi. Faqat dori DMED\'siz (qog\'ozda) berilgan bo\'lsa bosing.' : null },
    olindi: z.holat === 'berildi' ? { tasdiq: null } : null,
    navbat: z.holat === 'navbat' || qr || !qaytar ? null : { tasdiq: yoqoladi('Navbatga qaytarilsinmi? Kompyuter uni DMED\'da yana ochadi.') },
    ochilmadi: qr || !qaytar ? null : { tasdiq: yoqoladi('«Ochilmadi» deb belgilansinmi?') },
    izoh
  };
}

function bemorSheet(z, ctx, qil, qilX) {
  sheet(z.n + ') ' + (z.ism || 'Ismsiz'), (box, close) => {
    const sb = input('Ochilmadi — sababi', { inputmode: 'text', placeholder: 'Masalan: retsept topilmadi, muddati o\'tgan' });
    const qilYop = (...a) => qil(...a).then((ok) => ok && close());
    const dorilar = Array.isArray(z.dorilar) ? z.dorilar : [];
    const a = bemorAmallari(z, ctx.x && ctx.x.rol === 'direktor');
    // Tasdiq kerak bo'lsa — avval so'raladi (oqibati bilan).
    const sora = (x, f) => () => (x.tasdiq ? tasdiqlash(x.tasdiq) : Promise.resolve(true)).then((ha) => ha && f());
    const kodMatn = kodlari(z).length ? kodlari(z).map(kodNiqob).join(', ') : 'kod yo\'q';
    box.append(h('div', { class: 'muted' }, qrBemor(z) ? 'QR retsept · aptekadagi kompyuter bergan' + (z.jshshir ? ' · ' + maskJ(z.jshshir) + ' · ' + kodMatn : '')
      : maskJ(z.jshshir) + ' · ' + kodMatn),
      // 03.11: sarlavhada DMED'dagi ism-sharif (server 'ism'); ro'yxatda boshqacha yozilgan bo'lsa — shu yerda.
      z.yozilgan ? h('div', { class: ismOgoh(z) ? 'msg warn' : 'muted' }, ismOgoh(z) ? '⚠ Ro\'yxatda boshqa ism yozilgan: ' : 'Ro\'yxatda yozilgan: ',
        h('span', { 'data-asl': '' }, z.yozilgan), ismOgoh(z) ? ' — DMED\'dagi ism bilan mos emas. To\'g\'ri bemorga berilganini tekshiring.' : '') : null,
      dorilar.length ? h('div', {}, ...dorilar.map((d) => h('div', { 'data-asl': '' }, '• ' + doriMatni(d)))) : null,
      berdiBelgi('div', z),
      // 11.11: boshqa ro'yxatdan ko'chirilgan bo'lsa — qayerdan va qachon (server bemor json: kochirildi { dan, danId, vaqt }).
      // Manba ichki ro'yxat bo'lsa — «Aptekadagi mijozlar» (ilova so'zi, kirillga o'tadi); punkt nomi — data-asl.
      z.kochirildi && (z.kochirildi.dan || z.kochirildi.danId) ? h('div', { class: 'muted kochirildi' }, royxatEl(z.kochirildi.danId, z.kochirildi.dan), ' ro\'yxatidan ko\'chirilgan'
        + (z.kochirildi.vaqt ? ' · ' + sana(z.kochirildi.vaqt) + ' ' + vaqt(z.kochirildi.vaqt) : '')) : null,
      z.xato && z.xato.length ? h('div', { class: 'msg warn' }, z.xato.join(', ') + ' — punktdan to\'g\'risini so\'rang') : null,
      // Audit 10.11: navbatdagi bemorda «Berildi» — asosiy emas va tasdiq bilan (adashib bosilsa kompyuter uni DMED'da ochmaydi).
      h('div', { class: 'row', style: 'flex-wrap:wrap' },
        a.olindi ? h('button', { class: 'p s', onclick: sora(a.olindi, () => qilYop('bemorHolat', z.id, 'olindi', '')) }, 'Olib ketildi') : null,
        a.berildi ? h('button', { class: 's', onclick: sora(a.berildi, () => qilYop('bemorHolat', z.id, 'berildi', '')) },
          z.holat === 'navbat' ? 'Berildi (qog\'ozda)' : 'Berildi') : null,
        a.navbat ? h('button', { class: 's', onclick: sora(a.navbat, () => qilYop('bemorHolat', z.id, 'navbat', '')) }, 'Navbatga qaytarish') : null),
      a.izoh ? h('div', { class: 'muted', role: 'note' }, a.izoh) : null,
      a.ochilmadi ? sb.el : null,
      a.ochilmadi ? h('button', { onclick: () => {
        if (String(sb.i.value).trim().length < 2) { sb.xato('Sababini yozing'); sb.i.focus(); return; }
        sora(a.ochilmadi, () => qilX(xatoJoyla([[sb, /sabab/i]]), 'bemorHolat', z.id, 'ochilmadi', sb.i.value).then((ok) => ok && close()))();
      } }, 'Ochilmadi deb belgilash') : null,
      kochirTugma(z, ctx, close),
      // 19.12: bemor boti — dori berilgan bemor (Oson'dan chiqariladigan dorisi bor) telefoni bilan QR'ni skanerlaydi.
      berilganmi(z) && osonDori(z) ? h('button', { type: 'button', class: 's bb-ulash', onclick: () => { close(); botgaUla(ctx, z); } }, '📱 Botga ulash (QR)') : null);
  }, { fokus: false });
}

// 19.12: bemor boti oynasi. Aslida berilgan dori kiritilmagan qatorda — «Qaysi dori berildi?» (saqlangach shu oynaga qaytadi).
function botgaUla(ctx, z) {
  const ochAslida = osonDori(z) && !aslidaQulf(z, ctx)
    ? () => aslidaOyna(ctx, z, { oraldi: false, tugma: 'Saqlash va davom etish', keyin: () => botgaUla(ctx, z) }) : null;
  botOyna(ctx, [asl(z.ism || 'Bemor'), ' — dori eslatmasi'], z.id, botQatorlari(aslidaHolat(z)), ochAslida);
}

// ---- Boshqa ro'yxatga ko'chirish (11.11; maket E «Xatoni o'zingiz tuzatasiz»; R1 ko'rigi) ----
// Punkt ro'yxati bilan ishlayotganda o'rtada kelgan aptekadagi mijozning QR retsepti punktga yozilib qolsa — to'g'ri ro'yxatga
// o'tkaziladi (server bemor_kochir: har o'zgarish jurnalga yoziladi). Faqat QR / kengaytma bergan bemor (qrBemor — server
// sorov_kalit) va holati «berildi»; punkt ro'yxatidan kelgan, navbat, ochilmadi, olib ketilgan — yo'q. O'ralgan yoki Oson'dan
// chiqarilgan bemorni faqat direktor ko'chiradi (oynada ogohlantirish bilan).
export const kochirsaBoladi = (z, direktor = false) => !!z && qrBemor(z) && z.holat === 'berildi' && (direktor || !(z.oraldi || z.oson));
// Variantlar (sof funksiya — test): avval «Aptekadagi mijozlar» (ichki punkt), keyin faol punktlar alifbo bo'yicha (tartib doim bir xil —
// adashib bosish kamroq), har birida shu kundagi bemorlari soni; hozirgi ro'yxat chiqmaydi. r — ajrat() dan o'tgan R.
export function kochirVariantlar(r, z) {
  if (!r || !z) return [];
  const kun = H.kunKey(z.ts);
  const soni = (pid) => (r.bemorlar || []).filter((b) => b.punktId === pid && H.kunKey(b.ts) === kun).length;
  const out = [];
  if (r.ichki && r.ichki !== z.punktId) out.push({ id: r.ichki, nom: MIJOZ_NOM, izoh: 'punkt ro\'yxatiga kirmaydi', ichki: true });
  (r.punktlar || []).filter((p) => p.id !== z.punktId && p.faol !== false)
    .map((p) => ({ id: p.id, nom: p.nom || 'Punkt', n: soni(p.id) }))
    .sort((a, b) => String(a.nom).localeCompare(String(b.nom)))
    .forEach((p) => out.push({ id: p.id, nom: p.nom, izoh: (p.n ? p.n + ' bemor' : 'ro\'yxat yo\'q') + ' · ' + kunNom(kun) }));
  return out;
}
const asl = (t) => h('span', { 'data-asl': '' }, t);
// Ro'yxat nomi ekranda: «Aptekadagi mijozlar» — ilova so'zi (kirillga o'tadi), punkt nomi — asl holicha (data-asl).
const royxatEl = (pid, nom) => (R && pid && pid === R.ichki ? MIJOZ_NOM : asl(nom || ((R && R.punktlar.find((p) => p.id === pid)) || {}).nom || 'Punkt'));
const direktormi = (ctx) => !!(ctx.x && ctx.x.rol === 'direktor');

// Tugma (bemor oynasi va aptekadagi mijozlar qatori). yopOldin — chaqirgan oyna (bemor oynasi) avval yopiladi.
function kochirTugma(z, ctx, yopOldin) {
  if (!kochirsaBoladi(z, direktormi(ctx)) || !ctx.amalX || !R) return null;
  return h('button', { type: 'button', class: 's kochir-tugma', onclick: () => { if (yopOldin) yopOldin(); kochirOyna(z, ctx); } }, 'Boshqa ro\'yxatga ko\'chirish');
}

function kochirOyna(z0, ctx) {
  const ism = z0.ism || 'Ismsiz';
  let z = z0, band = false, tanlangan = null, vs = [];
  sheet([asl(ism), ' — qaysi ro\'yxatga o\'tkazilsin?'], (box, close) => {
    const hozir = h('div', { class: 'muted' });
    const guruh = h('div', { class: 'kochir-royxat', role: 'radiogroup', 'aria-label': 'Qaysi ro\'yxatga' });
    const gx = guruhXato(guruh);
    const ogoh = h('div', { class: 'kochir-ogoh', 'aria-live': 'polite' });
    const boshqaYoq = h('div', { class: 'muted' }, 'Ko\'chiradigan boshqa ro\'yxat yo\'q.');
    const sabab = input('Sabab (ixtiyoriy)', { inputmode: 'text', maxlength: '200', placeholder: 'Masalan: aptekadagi mijoz edi' });
    const tugma = h('button', { type: 'button', class: 'p kochir-ok' }, 'Ko\'chirish');
    const tanlanganV = () => vs.find((x) => x.id === tanlangan) || null;
    // O'ralgan / Oson'dan chiqarilgan (bunday bemorni faqat direktor ko'chiradi), punkt Excel'ida yuborilgan — tasdiqdan OLDIN oynada.
    // Excel belgisi: bemor json'dagi 'excel' (yuborilgan vaqt); server bermasa — ogohlantirish faqat ko'chirgandan keyin (excelEdi).
    const ogohChiz = () => {
      const v = tanlanganV(), qism = [];
      if (z.excel) qism.push(h('div', { class: 'msg warn' }, 'Bu bemor ', royxatEl(z.punktId), ' Excel\'ida yuborilgan edi — ko\'chirgach punktga ayting.'));
      if (z.oraldi) qism.push(h('div', { class: 'msg warn' }, 'Bu bemor o\'ralgan — paketni ', v ? royxatEl(v.id, v.nom) : 'yangi ro\'yxat', ' qutisiga o\'tkazing.'));
      if (z.oson) qism.push(h('div', { class: 'msg warn' }, 'Oson\'dan chiqarilgan edi — Oson\'dagi to\'plamni tekshiring.'));
      ogoh.replaceChildren(...qism);
    };
    const chiz = () => {
      hozir.replaceChildren('Hozir: ', royxatEl(z.punktId), ' · ' + kunNom(H.kunKey(z.ts)));
      guruh.replaceChildren(...vs.map((v) => {
        const on = tanlangan === v.id;
        return h('button', { type: 'button', class: 'kochir-v', role: 'radio', 'aria-checked': String(on), disabled: band ? '' : null,
          onclick: () => { if (band) return; tanlangan = v.id; gx.xato(''); chiz(); const b = guruh.querySelector('[aria-checked="true"]'); if (b) b.focus({ preventScroll: true }); } },
        h('span', { class: 'kochir-v-s' }, h('span', { class: 'kochir-belgi', 'aria-hidden': 'true' }, on ? '✓' : ''), h('b', {}, v.ichki ? v.nom : asl(v.nom))),
        h('small', {}, v.izoh));
      }));
      guruh.hidden = !vs.length; boshqaYoq.hidden = !!vs.length; tugma.hidden = !vs.length;
      ogohChiz();
    };
    // Variantlar hozirgi R dan; tanlangan ro'yxat hali variantlarda bo'lsa — tanlov qoladi.
    const qur = () => { vs = kochirVariantlar(R, z); if (!tanlanganV()) tanlangan = null; };
    qur(); chiz();
    const ok = async () => {
      if (band) return;
      if (!tanlangan) { gx.xato('Qaysi ro\'yxatga — tanlang'); gx.i.focus(); return; }
      const v = tanlanganV(), korgan = z.punktId;
      band = true; tugma.disabled = true; tugma.textContent = 'Ko\'chirilmoqda…'; chiz();
      let r = null;
      try {
        // 4-argument — foydalanuvchi ko'rgan ro'yxat: shu orada boshqa joyda ko'chirilgan bo'lsa server «Ro'yxat o'zgargan» deydi.
        r = await ctx.amalX(xatoJoyla([[sabab, /sabab/i], [gx]]), 'bemorKochir', z.id, tanlangan, String(sabab.i.value).trim(), korgan);
      } catch (e) { r = null; }
      if (r === null || r === undefined || r === false) {
        // Saboq 25: xato — ro'yxat qayta olinadi, variantlar qayta quriladi; yozilgan sabab va (hali to'g'ri bo'lsa) tanlov qoladi.
        await yukla(ctx);
        band = false;
        if (!box.isConnected) return;
        const yangiZ = R && R.bemorlar.find((y) => y.id === z.id);
        if (yangiZ) z = yangiZ;
        qur();
        tugma.disabled = false; tugma.textContent = 'Ko\'chirish';
        chiz();
        // Qayta chizishda fokus yo'qolmasin — tanlangan variantga (yo'q bo'lsa — birinchisiga).
        const f = guruh.querySelector('[aria-checked="true"]') || guruh.querySelector('button');
        if (f && !box.contains(document.activeElement)) f.focus({ preventScroll: true });
        return;
      }
      band = false;
      // Saboq 24: ko'chirish serverga yetdi — undan oldin boshlangan to'liq ro'yxat javobi tashlanadi (yukla), ekranda darhol yangi joy.
      mahalliyVaqt = Date.now();
      const yangi = (r && r.punktId) || tanlangan, eski = (r && r.eskiPunktId) || korgan;
      z.punktId = yangi; if (z !== z0) z0.punktId = yangi;
      close();
      const nomEl = () => royxatEl(yangi, v && yangi === v.id ? v.nom : r && r.punktNom);
      const eslat = [];
      if (r && r.oraldiEdi) eslat.push(['Paketni ', nomEl(), ' qutisiga o\'tkazing.']);
      if (r && r.osonEdi) eslat.push(['Oson\'dan chiqarilgan edi — Oson\'dagi to\'plamni tekshiring.']);
      if (r && r.excelEdi) eslat.push(['Bu bemor ', royxatEl(eski), ' Excel\'ida yuborilgan edi — punktga ayting.']);
      // Kengaytma chop etish ro'yxatini serverdan keyingi yangilanishda oladi — har ko'chirishda eslatiladi.
      const izoh = [h('br'), 'Kompyuterdagi chop etish ro\'yxati keyingi yangilanishda o\'zgaradi.'];
      // Ogohlantirish bo'lsa — «✓» siz (qizil xabarda «✓» chalg'itadi).
      if (eslat.length) ctx.toast([asl(ism), ' → ', nomEl(), ' ko\'chirildi. ', ...eslat.flatMap((q, i) => (i ? [' ', ...q] : q)), ...izoh], 'xato');
      else ctx.toast([asl(ism), ' → ', nomEl(), ' ko\'chirildi ✓', ...izoh]);
      yukla(ctx);
      ctx.rerender();
    };
    tugma.addEventListener('click', ok);
    box.append(hozir, guruh, boshqaYoq, gx.el, ogoh, sabab.el, tugma);
  }, { fokus: false, band: () => band });
}

// Rasm: serverdan olinadi, QR kod(lar) shu telefonda (Web Worker'da) o'qiladi.
// Ko'rilmagan rasm: QR ichida JSHSHIR va kod bo'lsa — ro'yxatga o'zi qo'shiladi. Qidiruv bosqichli (qr.mjs 'bosqich'): bitta
// retseptli rasmda 5 bo'lakdan keyin to'xtaydi; rasmda yana retsept bo'lsa — "Yana QR qidirish" (topilgani qo'lda maydonga tushadi,
// xodim tekshirib qo'shadi — rasm endi ko'rib chiqilgan, server QR'dan qayta qo'shmaydi).
// Ko'rib chiqilgan rasm (audit M1): QR faqat ko'rsatiladi, bemorlar qayta qo'shilmaydi; birinchi topilgan QR'da to'xtaydi.
function rasmSheet(z, ctx, qil, qilX) {
  // To'liq ekran: tepada rasm (kattalashtirish, surish), pastda bemor formasi. Klaviatura o'zi chiqmaydi (fokus: false);
  // ochilganda oyna ko'rinadigan qismga moslashadi — rasm ham, yozilayotgan maydon ham ko'rinib turadi.
  sheet('Rasm · ' + sana(z.ts) + ' ' + vaqt(z.ts), (box, close) => {
    const ac = new AbortController();
    let url = null, kenglik = 100;
    const korilgan = rasmKorilganmi(z, korilganRasm);
    const img = h('img', { alt: 'Punkt yuborgan rasm' });
    const zoom = (d) => { kenglik = Math.max(100, Math.min(300, kenglik + d)); img.style.width = kenglik + '%'; };
    const tugmalar = h('div', { class: 'rasm-tugmalar' },
      h('button', { type: 'button', 'aria-label': 'Rasmni kattalashtirish', onclick: () => zoom(50) }, '+'),
      h('button', { type: 'button', 'aria-label': 'Rasmni kichraytirish', onclick: () => zoom(-50) }, '−'));
    const ko = h('div', { class: 'rasm-ko' }, h('div', { class: 'bosh-holat' }, 'Rasm yuklanmoqda…'));
    const forma = h('div', { class: 'rasm-forma' });
    box.append(ko, forma);
    const qosh = (...k) => forma.append(...k.filter(Boolean));

    const holat = h('div', { class: 'msg info', 'aria-live': 'polite' }, 'Rasm yuklanmoqda…');
    const yanaJoy = h('div', {});

    // Bitta bemor: ism, JSHSHIR va kodlar alohida maydonda (qog'ozdan kiritish bilan bir xil forma).
    const bemor = bemorFormasi(ctx, 'Shu rasmdan qo\'shildi', 'Rasmdagidek', (joyla, qator) =>
      qilX(joyla, 'rasmRoyxat', z.id, false, qator).then((n) => { if (n !== null) korilganRasm.add(z.id); return n; }));

    // Bir nechta bemorni matn bilan (yoki "Yana QR qidirish" topgan QR'lar) — yopiq bo'lim.
    const qolda = matnMaydon('Bir nechta bemor — har biri yangi qatorda', { rows: '4', placeholder: '1) Ism Familiya  JSHSHIR(14 raqam)  123-456' });
    const matnBolim = ochiladi('Bir nechtasini matn bilan qo\'shish', [qolda.el,
      h('button', { onclick: () => {
        if (!qolda.i.value.trim()) { qolda.xato('Ism, JSHSHIR va himoya kodini yozing'); qolda.i.focus(); return; }
        qilX(xatoJoyla([[qolda]]), 'rasmRoyxat', z.id, false, qolda.i.value).then((n) => {
          if (n === null) return;
          korilganRasm.add(z.id);
          qolda.i.value = '';
          ctx.toast(royxatXabari(n));
        });
      } }, 'Ro\'yxatga qo\'shish')], { cls: 'karta' });

    qosh(holat, yanaJoy,
      z.matn ? h('div', { class: 'muted', style: 'white-space:pre-line' }, 'Izoh: ' + qrNiqob(z.matn).slice(0, 500)) : null,
      h('b', { style: 'font-size:17px' }, 'Rasmdan bemor qo\'shish'),
      h('div', { class: 'muted' }, 'Rasmga qarab bittalab yozing. Rasmni +/− bilan kattalashtiring va barmoq bilan suring. Bo\'sh joyga bossangiz — klaviatura yopiladi.'),
      bemor.el, matnBolim,
      korilgan ? null : h('button', { class: 's', onclick: () => qil('rasmRoyxat', z.id, true, z.qr || '').then((ok) => { if (ok !== null) { korilganRasm.add(z.id); close(); } }) }, 'Ko\'rib chiqildi (qo\'shadigan narsa yo\'q)'),
      h('button', { type: 'button', onclick: close }, 'Tayyor — yopish'));

    // Qidiruv holati — faqat bosqich chegaralarida (butun rasm, 2×2, 3×3): ekran o'quvchi har bo'lakda gapirmasin.
    const qidiruv = (i, n) => { if (!ac.signal.aborted && (i === 1 || i === 5) && i < n) holat.textContent = 'QR kod qidirilmoqda… ' + i + '/' + n + ' bo\'lak'; };
    // Rasmda yana retsept bo'lsa: hamma 14 bo'lak. Yangi QR'lar matn maydoniga — xodim tekshirib qo'shadi.
    const yanaTugma = (blob, oldin) => {
      const b = h('button', { class: 's', onclick: async () => {
        b.disabled = true;
        const { qrlar } = await qrOqi(blob, { rejim: 'hammasi', signal: ac.signal, bosqich: qidiruv }).catch(() => ({ qrlar: [] }));
        if (ac.signal.aborted) return;
        const yangi = qrlar.filter((q) => !oldin.includes(q));
        b.remove();
        if (!yangi.length) { holat.textContent = 'Boshqa QR topilmadi.'; return; }
        qolda.i.value += (qolda.i.value && !qolda.i.value.endsWith('\n') ? '\n' : '') + yangi.join('\n');
        qolda.xato('');
        matnBolim.open = true;
        holat.textContent = 'Yana ' + yangi.length + ' ta QR topildi — «Bir nechtasini matn bilan qo\'shish» ga qo\'yildi. Tekshirib, «Ro\'yxatga qo\'shish»ni bosing.';
      } }, 'Yana QR qidirish (rasmda boshqa retsept bo\'lsa)');
      return b;
    };
    ctx.rasmOl(z.id).then(async (blob) => {
      if (ac.signal.aborted) return;
      if (!blob) { ko.replaceChildren(h('div', { class: 'bosh-holat' }, 'Sinov rejimida rasm yo\'q.')); holat.textContent = 'Sinov rejimida rasm yo\'q — formani sinab ko\'rishingiz mumkin.'; return; }
      url = URL.createObjectURL(blob);
      img.src = url;
      ko.replaceChildren(tugmalar, img);
      holat.textContent = 'QR kod qidirilmoqda…';
      const { qrlar, qoldi } = await qrOqi(blob, { rejim: korilgan ? 'birinchi' : 'bosqich', signal: ac.signal, bosqich: qidiruv }).catch(() => ({ qrlar: [], qoldi: false }));
      if (ac.signal.aborted) return;
      if (!qrlar.length) { holat.textContent = 'QR kod topilmadi — rasmga qarab pastdagi formaga yozing.'; return; }
      if (korilgan) {
        holat.textContent = 'Bu rasm avval ko\'rib chiqilgan — bemorlar qayta qo\'shilmaydi. QR ichida: «' + qrNiqob(qrlar.join(' | ')).slice(0, 200) + '»';
        return;
      }
      // Audit 10.11: qo'shish bajarilmasa (boshqa amal saqlanayotgan edi, internet uzildi) — «Qayta qo'shish» tugmasi
      // (QR'lar qayta o'qilmaydi; bir xil so'rov — server ikki marta qo'shmaydi).
      const qoshQR = async () => {
        holat.textContent = qrlar.length + ' ta QR o\'qildi. Ro\'yxatga qo\'shilmoqda…';
        const n = await qil('rasmRoyxat', z.id, true, qrlar.join('\n'));
        if (n !== null) korilganRasm.add(z.id);   // R yangilanguncha qayta ochilsa ham — faqat ko'rsatish
        if (ac.signal.aborted) return;
        holat.textContent = rasmQrXabari(n, qrlar);
        if (n === null) {
          const b = h('button', { type: 'button', class: 's', onclick: () => { b.remove(); qoshQR(); } }, 'QR bemorlarni qayta qo\'shish');
          yanaJoy.append(b);
        } else if (qoldi) yanaJoy.append(yanaTugma(blob, qrlar));
      };
      await qoshQR();
    }, (e) => { if (!ac.signal.aborted) { holat.textContent = e.message; ko.replaceChildren(h('div', { class: 'bosh-holat' }, e.message)); } });
    // Oyna yopilganda: QR o'qish to'xtaydi, rasm xotiradan bo'shaydi.
    return () => { ac.abort(); if (url) URL.revokeObjectURL(url); };
  }, { fokus: false, toliq: true });
}

// Bitta bemor formasi (rasmdan va qog'ozdan kiritish): ism-familiya, JSHSHIR (14 raqam) va 1–5 himoya kodi — har biri alohida
// maydonda, raqamlar faqat raqam klaviaturasida. "Qo'shish va keyingisi" — bemor darhol saqlanadi, forma tozalanadi.
// yubor(joyla, qator) → Promise<soni | null>; serverga "Ism Familiya JSHSHIR kod kod" matni boradi (server ajratadi).
function bemorFormasi(ctx, qoshildiSarlavha, ismIzoh, yubor) {
  const ism = input('Bemorning ism-familiyasi', { inputmode: 'text', autocapitalize: 'words', enterkeyhint: 'next', maxlength: '100', placeholder: ismIzoh });
  const jsh = raqamMaydon('JSHSHIR (14 raqam)', 14, (d) => d, { enterkeyhint: 'next', placeholder: '14 ta raqam' });
  const kodlar = [];
  const kodBox = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
  const yanaKod = h('button', { class: 's', type: 'button', onclick: () => { kodQosh(); kodlar[kodlar.length - 1].i.focus(); } }, '+ Yana himoya kodi');
  const kodQosh = () => {
    const k = raqamMaydon(kodlar.length ? (kodlar.length + 1) + '-himoya kodi' : 'Himoya kodi (6 raqam)', 6, H.kodKorinish, { enterkeyhint: 'done', placeholder: '123-456' });
    k.i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saqla(); } });
    kodlar.push(k);
    kodBox.append(k.el);
    yanaKod.hidden = kodlar.length >= 5;
  };
  kodQosh();
  ism.i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); jsh.i.focus(); } });
  jsh.i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); kodlar[0].i.focus(); } });
  const toza = (f) => { f.i.value = ''; f.i.dispatchEvent(new Event('input')); f.xato(''); };
  const tozala = () => {
    [ism, jsh].forEach(toza);
    kodlar.splice(1).forEach((k) => k.el.remove());
    toza(kodlar[0]);
    yanaKod.hidden = false;
  };
  const qoshildi = [];
  const qoshildiEl = h('div', { class: 'qoshildi', 'aria-live': 'polite' });
  let band = false;
  const saqla = async () => {
    if (band) return;
    const f = { ism: ism.i.value, jshshir: jsh.i.value, kodlar: kodlar.map((k) => k.i.value) };
    const x = H.punktBemorXato(f) || {};
    const juft = [[ism, x.ism], [jsh, x.jshshir], ...kodlar.map((k, i) => [k, x['kod' + i]])];
    juft.forEach(([m, t]) => m.xato(t || ''));
    const birinchi = juft.find(([, t]) => t);
    if (birinchi) { birinchi[0].i.focus(); return; }
    const nom = H.defNom(String(f.ism).replace(/[0-9]/g, ' '));
    const qator = nom + ' ' + H.raqamlar(f.jshshir) + ' ' + f.kodlar.map(H.raqamlar).filter(Boolean).join(' ');
    band = true;
    const n = await yubor(xatoJoyla([[ism, /ism/i], [jsh, /JSHSHIR/i], [kodlar[0], /kod|yozilgan/i]]), qator).finally(() => { band = false; });
    if (n === null) return;
    qoshildi.push(nom);
    qoshildiEl.replaceChildren(h('b', {}, qoshildiSarlavha + ': ' + qoshildi.length + ' ta'),
      ...qoshildi.map((s, i) => h('span', { class: 'muted' }, (i + 1) + ') ' + s)));
    ctx.toast(nom + ' — ro\'yxatga qo\'shildi ✓');
    tozala();
    ism.i.focus();
  };
  const el = h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, ism.el, jsh.el, kodBox, yanaKod,
    h('button', { class: 'p', type: 'button', 'data-klav': 'qoldir', onclick: saqla }, 'Qo\'shish va keyingisi'), qoshildiEl);
  return { el, fokus: () => ism.i.focus() };
}

// Punkt retseptlarni o'zi olib kelsa: punktni tanlab, har bemorni alohida maydonlarga yozasiz (yoki kamera bilan QR'larni).
// Har bemor darhol saqlanadi. Shu kuni shu punktga keyin yana qo'shilganlar ham — bitta ro'yxat (raqamlar davom etadi),
// aptekadagi kompyuterda (kengaytma) ham o'sha punktning bugungi ro'yxatiga tushadi.
function qogozSheet(ctx, qilX) {
  sheet('Qog\'ozdan kiritish', (box) => {
    let punktId = R.punktlar[0].id, soni = 0, boshi = 0, qoshildi = 0;
    const bugun = H.kunKey(Date.now());
    const bugungi = () => R.bemorlar.filter((b) => b.punktId === punktId && H.kunKey(b.ts) === bugun).length;
    const holatEl = h('div', { class: 'msg info', 'aria-live': 'polite' });
    const holatYoz = () => {
      const n = boshi + qoshildi, nom = (R.punktlar.find((p) => p.id === punktId) || {}).nom || 'Punkt';
      holatEl.textContent = n ? 'Bugun «' + nom + '» ro\'yxatida ' + n + ' bemor bor — yangilari shu ro\'yxatga qo\'shiladi (raqamlar davom etadi).'
        : 'Bugun «' + nom + '» ro\'yxati hali bo\'sh. Kiritganlaringiz aptekadagi kompyuterda ham shu punkt ro\'yxatiga tushadi.';
    };
    boshi = bugungi(); holatYoz();
    const bemor = bemorFormasi(ctx, 'Hozir qo\'shildi', 'Qog\'ozdagidek', (joyla, qator) => qilX(joyla, 'punktQolda', punktId, qator)
      .then((n) => { if (n !== null) { qoshildi += Number(n) || 1; holatYoz(); } return n; }));
    // Bir nechta bemor matn bilan yoki kamera bilan o'qilgan QR'lar — yopiq bo'lim.
    const matn = matnMaydon('Bir nechta bemor — har biri yangi qatorda', { rows: '4', placeholder: '1) Ism Familiya  JSHSHIR(14 raqam)  123-456' });
    const qrHolat = h('div', { class: 'muted', 'aria-live': 'polite' });
    const matnBolim = ochiladi('Bir nechtasini matn bilan qo\'shish', [matn.el, h('button', { onclick: () => {
      if (!matn.i.value.trim()) { matn.xato('Ro\'yxatni yozing yoki QR skanerlang'); matn.i.focus(); return; }
      qilX(xatoJoyla([[matn]]), 'punktQolda', punktId, matn.i.value).then((n) => { if (n !== null) { matn.i.value = ''; ctx.toast(royxatXabari(n)); } });
    } }, 'Ro\'yxatga qo\'shish')], { cls: 'karta' });
    const tg = ctx.tg;
    box.append(h('b', {}, 'Qaysi punkt?'), pills(R.punktlar.map((p) => [p.id, p.nom]), punktId, (v) => { punktId = v; boshi = bugungi(); qoshildi = 0; holatYoz(); }, 'Punkt'), holatEl,
      h('b', { style: 'font-size:17px' }, 'Bemorni qo\'shish'), bemor.el,
      tg && tg.showScanQrPopup ? h('button', { onclick: () => {
        tg.showScanQrPopup({ text: yozuvMatni('Retseptdagi QR kodni ko\'rsating (ketma-ket)') }, (data) => {
          if (data) {
            matn.i.value += (matn.i.value && !matn.i.value.endsWith('\n') ? '\n' : '') + data + '\n';
            soni += 1; qrHolat.textContent = soni + ' ta QR o\'qildi — «Bir nechtasini matn bilan qo\'shish» ichida, tekshirib qo\'shing'; matn.xato(''); matnBolim.open = true;
          }
          return false;   // skaner ochiq qoladi — keyingi retsept
        });
      } }, 'QR kodlarni skanerlash (kamera)') : null,
      qrHolat, matnBolim,
      // "Tugatdim" (27.10): punktning bugungi, hali yuborilmagan bemorlari Excel bo'lib direktorga (punkt nomi bilan).
      // Ikkinchi marta olib kelsa — yana kiritib, yana bosiladi: faqat yangilari, alohida fayl.
      // 28.10: DMED'da hali ochilmaganlar bo'lsa — avval so'raladi (Excel'da ular "Navbatda" bo'lib chiqadi).
      h('button', { class: 'p', onclick: async () => {
        const navbatda = R.bemorlar.filter((b) => b.punktId === punktId && H.kunKey(b.ts) === bugun && b.holat === 'navbat').length;
        if (navbatda && !(await tasdiqlash(navbatda + ' ta bemor hali DMED\'da ochilmagan — Excel\'da «Navbatda» deb chiqadi. Baribir yuborilsinmi?'))) return;
        const r = await ctx.amal('punktExcel', punktId);
        if (r && r.soni) ctx.toast(r.raqam + '-ro\'yxat Excel bo\'lib direktorga yuborildi ✓ — ' + r.soni + ' bemor');
      } }, 'Tugatdim — Excel direktorga'),
      h('div', { class: 'muted' }, 'Hammasini kiritib bo\'lgach bosing: punkt nomi bilan Excel fayl botdan direktorga boradi. Keyin yana olib kelishsa — kiritib, yana bosing. '
        + 'Faylda to\'liq JSHSHIR va kodlar bor — u chatda qoladi: punkt olib ketgach chatdan o\'chiring.'));
  }, { fokus: false });
}

// Direktor: punktlar ro'yxati va bot havolasi.
function punktlarKarta(m, ctx, qil, qilX, yopiq = true) {
  const card = h('div', { class: 'card list' }, kartaSarlavha(R.punktlar.length + ' ta punkt'));
  if (!R.punktlar.length) card.append(h('div', { class: 'muted' }, 'Hali punkt yo\'q. Qo\'shing va havolani punktga yuboring — ular botga shu havola orqali ulanadi.'));
  R.punktlar.forEach((p) => card.append(h('div', { class: 'line' }, h('span', {}, p.nom + (p.ulangan ? ' · botda ✓' : ' · ulanmagan')),
    h('button', { class: 's', style: 'flex:none', onclick: () => punktSheet(ctx, p, qil, qilX) }, p.ulangan ? 'Boshqarish' : 'Havola'))));
  card.append(h('button', { class: yopiq ? null : 'p', onclick: () => sheet('Yangi punkt', (box, close) => {
    const nom = input('Punkt nomi', { inputmode: 'text', placeholder: 'Masalan: 3-oilaviy poliklinika' });
    box.append(nom.el, h('button', { class: 'p', onclick: () => {
      if (String(nom.i.value).trim().length < 2) { nom.xato('Punkt nomini yozing'); nom.i.focus(); return; }
      qilX(xatoJoyla([[nom]]), 'punktQosh', nom.i.value).then((ok) => ok && close());
    } }, 'Qo\'shish'));
  }) }, '+ Punkt qo\'shish'));
  if (!yopiq) { m.append(card); return; }
  // Retseptlar sahifasida punktlar boshqaruvi kamdan-kam kerak — yopiq bo'lim (punkt yo'q bo'lsa — ochiq).
  card.firstChild.remove();
  m.append(ochiladi('Punktlar', [...card.childNodes], { k: 'retsept-punktlar', ochiq: !R.punktlar.length, cls: 'karta list',
    izoh: R.punktlar.length + ' ta · ' + R.punktlar.filter((p) => p.ulangan).length + ' tasi botda' }));
}

// Punkt: havola — avval punktdagi odamning telefon raqami (havola faqat shu raqamli Telegram'da ochiladi); ulangan bo'lsa — uzish.
function punktSheet(ctx, p, qil, qilX) {
  sheet(p.nom, (box, close) => {
    const tel = input('Punktdagi odamning telefon raqami (Telegram\'dagi)', { type: 'tel', inputmode: 'tel' });
    box.append(qaytaOchOldin(), h('div', { class: 'msg info' }, (p.ulangan ? 'Punkt botga ulangan ✓. Odam almashsa yoki telefoni o\'zgarsa — yangi havola bering. ' : '')
      + 'Havola faqat shu raqamli Telegram\'da ochiladi — boshqa odamga borib qolsa, u ocha olmaydi.'), tel.el,
    h('button', { class: 'p', onclick: () => {
      if (!H.normTel(tel.i.value)) { tel.xato('Telefon raqami noto\'g\'ri (+998 XX XXX XX XX)'); tel.i.focus(); return; }
      qilX(xatoJoyla([[tel, /telefon|raqam/i]]), 'punktTelefon', p.id, tel.i.value).then((t) => { if (!t) return; close(); havolaSheet(ctx, p, qil, typeof t === 'string' ? t : null); });
    } }, p.ulangan ? 'Yangi havola' : 'Havola yaratish'),
    p.ulangan ? h('button', { class: 's', onclick: () => tasdiqlash(p.nom + ' botdan uzilsinmi? Ular ro\'yxat yubora olmaydi, eski havolalar ishlamaydi. Ro\'yxatlar tarixi qoladi.')
      .then((ha) => ha && qil('punktUzish', p.id).then((r) => { if (r === null) return; close(); ctx.toast(p.nom + ' botdan uzildi'); })) }, 'Botdan uzish') : null);
  });
}

function havolaSheet(ctx, p, qil, telefon = null) {
  qil('punktTaklif', p.id).then((kod) => {
    if (typeof kod !== 'string' || !kod) return;   // havola/kalit matni kelmadi (xato yoki takror)
    const link = 'https://t.me/' + BOT_USERNAME + '?start=p' + kod;
    const tgApp = window.Telegram && window.Telegram.WebApp;
    sheet('Havola: ' + p.nom, (box) => box.append(...[
      h('div', { class: 'msg info' }, 'Havolani punktga yuboring. Ular bosib "Start" ni bosadi — bot ularni ' + p.nom + ' sifatida taniydi. 7 kun amal qiladi, bir marta ishlaydi'
        + (telefon ? ' — faqat ' + telefon + ' raqamli Telegram\'da ochiladi (bot raqamni so\'raydi).' : '.')),
      ctx.server && tgApp && tgApp.openTelegramLink ? h('button', { class: 'p', onclick: () => tgApp.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(link)) }, 'Telegram orqali yuborish') : null,
      h('button', { onclick: () => nusxaOl(link, ctx.toast) }, 'Havoladan nusxa olish'),
      h('div', { class: 'calc', 'data-asl': '', style: 'word-break:break-all;font-size:13px' }, link)].filter(Boolean)));
  });
}

export const retseptSarlavha = () => kunNomi();
