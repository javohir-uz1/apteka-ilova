// 21.12: mijoz ilovasi (mijoz.html) — mijoz botidagi «Dorixona» tugmasi. Egasi: «Bo'limli qidiruv va mijoz ilovasini … qur»
// (maket 6-bo'lim, C varianti). Server — Edge /mijoz (api.mjs mijozIlova): boshla, qidir, bolim, dori, bron, royxat, bron_bekor,
// kutish, kutish_h, kutish_bekor. Chat = tekshirilgan Telegram id (mijoz ro'yxatdan o'tishi shart emas).
// 21.12 kech: «💊 Dorilarim» (dorilar, dori_qosh, dori_ozgar, dori_yangila, dori_ochir, vaqt_saqla, odam_faol) — bemor botidagi
// (retsept, QR) va o'zi qo'shgan dorilar, bugungi jadval, eslatma vaqti. Vaqt va sonni mijoz o'zi kiritadi — ilova maslahat bermaydi.
// Qoidalar (bot bilan bir xil): tibbiy maslahat yo'q; «analog» so'zi yo'q; bizda yo'q dori o'rniga dori taklif qilinmaydi (bu botda,
// xavfsizlik matni bilan) — ilova faqat «kelganda xabar beramiz» deydi; nomi o'xshash (aniq emas) dorilarga bron yo'q.
// Ma'lumot DOM'ga faqat textContent bilan (dori va filial nomlari — data-asl: kirillga o'girilmaydi).
import { API_YOLLAR } from './config.mjs';
import { KIRILL, kirill, kirillDom, kirillKuzat } from './kirill.mjs';

const tg = globalThis.Telegram && globalThis.Telegram.WebApp;
const YOLLAR = API_YOLLAR.length ? API_YOLLAR : ['/api'];
const BOLIMLAR = [
  { k: 'buyum', b: '🩹', n: 'Tibbiy buyumlar' }, { k: 'olchagich', b: '🩺', n: 'Bosim, harorat o\'lchagich' }, { k: 'bolalar', b: '👶', n: 'Bolalar uchun' },
  { k: 'gigiyena', b: '🧴', n: 'Gigiyena' }, { k: 'vitamin', b: '🍊', n: 'Vitaminlar' }
];
const BOLIM = Object.fromEntries(BOLIMLAR.map((b) => [b.k, b]));
export const TAXMINIY = '⚠️ Bular nomi o\'xshash dorilar — siz so\'ragan dori bo\'lmasligi mumkin. Aptekaga keling, farmatsevt tekshirib beradi.';
export const TANLASH = 'Qaysi biri sizga mos — farmatsevtdan so\'rang.';

// ---------- Yordamchilar ----------
export const som = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so\'m';
export const narxMatn = (x) => (x.narx > 0 ? (x.narx2 > x.narx ? som(x.narx).replace(' so\'m', '') + ' – ' + som(x.narx2) : som(x.narx)) : '');
const soatMatn = (ms) => { try { return new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const sanaMatn = (ms) => { try { return new Date(ms).toLocaleDateString('en-GB', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit' }).replace('/', '.'); } catch { return ''; } };
const kirmi = () => document.documentElement.classList.contains(KIRILL);
// Yozuv tanlovi — o'z kaliti: xodim ilovasi bilan bir domen (bir xotira), direktor mijoz ilovasini sinasa o'z ilovasi o'zgarmasin.
export const YOZUV_KALIT = 'apteka-mijoz-yozuv';

export function h(tag, attrs = {}, ...bolalar) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [e, f] of Object.entries(v)) el.addEventListener(e, f);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const b of bolalar.flat(Infinity)) if (b != null && b !== false) el.append(b.nodeType ? b : document.createTextNode(String(b)));
  return el;
}
const asl = (matn, tag = 'span', attrs = {}) => h(tag, { ...attrs, 'data-asl': '' }, matn);   // dori / filial nomi — o'girilmaydi

// ---------- Server ----------
export async function sorov(amal, args = [], { fetchFn = globalThis.fetch, initData = tg && tg.initData } = {}) {
  let oxirgi = null;
  for (const y of YOLLAR) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), 15000) : null;
    try {
      const r = await fetchFn(y.replace(/\/+$/, '') + '/mijoz', { method: 'POST', signal: ctl && ctl.signal,
        headers: { 'content-type': 'application/json', 'x-telegram-init-data': initData || '' }, body: JSON.stringify({ amal, args }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j.natija;
      if (r.status === 401) throw Object.assign(new Error('Ilovani Telegram\'dagi dorixona boti orqali oching («Dorixona» tugmasi).'), { qat: true });
      if (r.status < 500) throw Object.assign(new Error(j.xato || 'Bajarilmadi — qayta urinib ko\'ring'), { qat: true });
      oxirgi = new Error(j.xato || 'Server javob bermadi');
    } catch (e) {
      if (e.qat) throw e;
      oxirgi = e;
    } finally { if (t) clearTimeout(t); }
  }
  throw new Error(oxirgi && oxirgi.name !== 'AbortError' && oxirgi.message && !/fetch|network/i.test(oxirgi.message)
    ? oxirgi.message : 'Internet sekin yoki uzilgan — birozdan keyin qayta urinib ko\'ring.');
}

// ---------- Holat ----------
const S = { boshla: null, ekran: 'qidir', tarix: [], soz: '', natija: null, bolim: null, sahifa: 0, bolimR: null, dori: null, royxat: null, xato: null, band: false,
  dorilar: null, qosh: null, tanlangan: null, vaqtF: null };
let root = null;

function xabar(matn) {
  document.querySelectorAll('.xabar').forEach((e) => e.remove());
  const el = h('div', { class: 'xabar', role: 'status' }, matn);
  document.body.append(el);
  if (kirmi()) kirillDom(el);
  setTimeout(() => el.remove(), 4500);
}
const titra = (t = 'light') => { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred(t); } catch { /* yo'q */ } };
async function tasdiq(matn) {
  const m = kirmi() ? kirill(matn) : matn;
  if (tg && typeof tg.showConfirm === 'function' && tg.platform && tg.platform !== 'unknown') return new Promise((ok) => tg.showConfirm(m, ok));
  return globalThis.confirm ? globalThis.confirm(m) : true;
}
async function ishla(fn) {
  if (S.band) return;
  S.band = true; S.xato = null;
  chiz();   // «Bajarilmoqda…» darhol ko'rinsin (sekin internetda tugma bosilganini bilsin)
  try { await fn(); } catch (e) { S.xato = e.message || 'Bajarilmadi'; } finally { S.band = false; chiz(); }
}
function bor(ekran) {
  if (S.ekran !== ekran) S.tarix.push(S.ekran);
  S.ekran = ekran; S.xato = null;
  window.scrollTo({ top: 0 });
}
function orqaga() {
  S.ekran = S.tarix.pop() || 'qidir'; S.xato = null;
  chiz();
}

// ---------- Amallar ----------
const qidir = (soz) => ishla(async () => {
  const s = String(soz || '').trim();
  if (s.length < 2) throw new Error('Dori nomini kamida 2 harf bilan yozing — masalan: Анальгин');
  S.soz = s;
  S.natija = await sorov('qidir', [s.slice(0, 100)]);
  bor('natija');
});
const bolimOch = (k, sahifa = 0) => ishla(async () => {
  S.bolimR = await sorov('bolim', [k, sahifa]);
  S.bolim = k; S.sahifa = sahifa;
  if (S.ekran !== 'bolim') bor('bolim'); else window.scrollTo({ top: 0 });
});
const doriOch = (hx) => ishla(async () => {
  const r = await sorov('dori', [hx]);
  S.dori = r; bor('dori');
});
const royxatOch = () => ishla(async () => { S.royxat = await sorov('royxat'); S.tarix = []; S.ekran = 'royxat'; });
async function bron(x, f) {
  if (!(await tasdiq('«' + x.nom + '» — ' + f.n + ' filialida 3 soatga bron qilaymi?'))) return;
  await ishla(async () => {
    const r = await sorov('bron', [f.f, x.h]);
    titra('medium');
    xabar(r.takror ? 'Bu dori allaqachon bron qilingan — №' + r.raqam + ', ' + soatMatn(r.gacha) + ' gacha.'
      : '✅ Bron qilindi — №' + r.raqam + '. ' + soatMatn(r.gacha) + ' gacha olib keting. Telegram\'ga ham yozdik.');
  });
}
const kutish = (amal, arg) => ishla(async () => {
  const r = await sorov(amal, [arg]);
  titra();
  xabar('🔔 ' + (r.takror ? 'Allaqachon yozib qo\'yilgan' : 'Yozib qo\'ydim') + ': ' + r.nom + '. Kelishi bilan Telegram\'ga xabar beramiz.');
});
async function bronBekor(b) {
  if (!(await tasdiq('Bronni bekor qilaymi? ' + b.nom))) return;
  await ishla(async () => { await sorov('bron_bekor', [b.id]); S.royxat = await sorov('royxat'); xabar('Bron bekor qilindi'); });
}
async function kutishBekor(k) {
  if (!(await tasdiq('Endi kutmaymizmi? ' + k.nom))) return;
  await ishla(async () => { await sorov('kutish_bekor', [k.id]); S.royxat = await sorov('royxat'); xabar('Bekor qilindi'); });
}

// ---------- Dorilarim: amallar ----------
export const MAHALLAR = [['ertalab', '🌅', 'Ertalab'], ['tushlik', '☀️', 'Tushlik'], ['kechqurun', '🌙', 'Kechqurun']];
const VAQT_KALIT = { ertalab: 'ertalab', tushlik: 'tushlik', kechqurun: 'kech' };
export const VAQTLAR = { ertalab: [6, 7, 8, 9, 10], tushlik: [12, 13, 14, 15], kech: [18, 19, 20, 21, 22] };
const KUNLAR = [7, 14, 30, 60, 90];
export const XAVFSIZ = 'Dorini shifokor yoki farmatsevt aytganidek iching. Ilova faqat eslatadi.';
export const donaMatn = (d) => (Number(d) === 0.5 ? '½' : String(Number(d) || 1)) + ' ta';
// Necha kunga yetadi (server bilan bir xil: bemor_ozi_kunlar).
export function kunHisob(soni, dona, mahal, kun) {
  const n = Number(soni), d = Number(dona) || 1, m = (mahal || []).length;
  if (!m) return KUNLAR.includes(Number(kun)) ? Number(kun) : null;
  if (!Number.isInteger(n) || n < 1 || n > 1000) return null;
  return Math.min(365, Math.max(1, Math.floor(n / (d * m))));
}
const kunQosh = (n) => { const t = new Date(Date.now() + 5 * 3600e3); t.setUTCDate(t.getUTCDate() + n - 1); return String(t.getUTCDate()).padStart(2, '0') + '.' + String(t.getUTCMonth() + 1).padStart(2, '0'); };
const isoSana = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.slice(8, 10) + '.' + s.slice(5, 7) : '');
const vaqtMatn = (mahal) => { const v = (S.dorilar && S.dorilar.vaqt) || { ertalab: 8, tushlik: 13, kech: 19 }; return v[VAQT_KALIT[mahal]] + ':00'; };

const dorilarOch = () => ishla(async () => { S.dorilar = await sorov('dorilar'); S.tarix = []; S.ekran = 'dorilar'; });
const dorilarYangila = async () => { S.dorilar = await sorov('dorilar'); };
function qoshOch() {
  S.qosh = { nom: '', h: null, topildi: null, odam: null, yorliq: '', yangiOdam: false, mahal: ['ertalab'], dona: 1, soni: '', kun: 30 };
  bor('qosh'); chiz();
}
const doriTop = () => ishla(async () => {
  const s = String(S.qosh.nom || '').trim();
  if (s.length < 2) throw new Error('Dori nomini kamida 2 harf bilan yozing');
  const r = await sorov('qidir', [s.slice(0, 100)]);
  if (r && r.limit) throw new Error('Juda ko\'p qidirdingiz — ' + (r.kut || 10) + ' daqiqadan keyin qayta urinib ko\'ring.');
  S.qosh.topildi = (r && Array.isArray(r.natija) ? r.natija : []).filter((x) => /^[0-9a-f]{12}$/.test(x.h || '')).slice(0, 6);
});
const qoshSaqla = () => ishla(async () => {
  const q = S.qosh;
  const kunlar = kunHisob(q.soni, q.dona, q.mahal, q.kun);
  if (!q.h && String(q.nom).trim().length < 2) throw new Error('Dori nomini yozing');
  if (q.mahal.length && kunlar == null) throw new Error('Qutida nechta borligini yozing (1–1000)');
  if (q.yangiOdam && String(q.yorliq).trim().length < 2) throw new Error('Kim uchun — ismini yozing (masalan: Onam)');
  const d = { mahal: q.mahal, dona: q.dona, soni: q.mahal.length ? Number(q.soni) : 1 };   // vaqtsiz — kunni o'zi tanlaydi
  if (q.h) d.h = q.h; else d.nom = String(q.nom).trim().slice(0, 120);
  if (!q.mahal.length) d.kun = q.kun;
  if (q.yangiOdam) d.yorliq = String(q.yorliq).trim().slice(0, 30); else if (q.odam) d.odam = q.odam;
  const r = await sorov('dori_qosh', [d]);
  titra('medium');
  xabar('✅ Qo\'shildi: ' + r.nom + '. ' + (q.mahal.length ? 'Ichish vaqtida' : 'Tugashidan oldin') + ' Telegram\'ga eslatamiz.');
  await dorilarYangila();
  S.qosh = null; S.tarix = []; S.ekran = 'dorilar';
});
function ozgarOch(d) {
  const vaqtsiz = !(d.mahal || []).length;   // vaqtsiz dorida soni = 1 — vaqt qo'shilsa qutidagi son so'raladi
  S.tanlangan = { id: d.id, nom: d.nom, mahal: [...(d.mahal || [])], dona: Number(d.dona) || 1, kun: vaqtsiz ? d.kunlar : 30, vaqtsiz, soni: vaqtsiz ? '' : String(Math.round(Number(d.soni)) || '') };
  bor('ozgar'); chiz();
}
const ozgarSaqla = () => ishla(async () => {
  const t = S.tanlangan;
  const d = { mahal: t.mahal, dona: t.dona };
  if (!t.mahal.length) d.kun = t.kun;
  else if (t.vaqtsiz) {
    if (kunHisob(t.soni, t.dona, t.mahal) == null) throw new Error('Qutida nechta borligini yozing (1–1000)');
    d.soni = Number(t.soni);
  }
  await sorov('dori_ozgar', [t.id, d]);
  xabar('✅ Saqlandi');
  await dorilarYangila();
  S.tanlangan = null; S.tarix = []; S.ekran = 'dorilar';
});
function yangilaOch(d) { S.tanlangan = { id: d.id, nom: d.nom, soni: String(Math.round(Number(d.soni)) || ''), mahal: [...(d.mahal || [])], dona: Number(d.dona) || 1, kun: d.kunlar }; bor('yangila'); chiz(); }
const yangilaSaqla = () => ishla(async () => {
  const n = Number(S.tanlangan.soni);
  if (!Number.isInteger(n) || n < 1 || n > 1000) throw new Error('Qutida nechta borligini yozing (1–1000)');
  const r = await sorov('dori_yangila', [S.tanlangan.id, n]);
  titra('medium');
  xabar('🔄 Yangilandi: ' + r.nom + ' — ' + isoSana(r.tugaydi) + ' gacha yetadi.');
  await dorilarYangila();
  S.tanlangan = null; S.tarix = []; S.ekran = 'dorilar';
});
async function doriOchir(d) {
  if (!(await tasdiq('«' + d.nom + '» ro\'yxatdan olib tashlansinmi? Endi eslatma kelmaydi.'))) return;
  await ishla(async () => { await sorov('dori_ochir', [d.id]); await dorilarYangila(); xabar('Olib tashlandi'); });
}
async function odamFaol(o, faol) {
  if (!faol && !(await tasdiq((o.yorliq ? o.yorliq + ' — e' : 'E') + 'slatmalar to\'xtatilsinmi?'))) return;
  await ishla(async () => { await sorov('odam_faol', [o.id, faol]); await dorilarYangila(); xabar(faol ? '▶️ Eslatmalar qayta yoqildi' : '⏸ Eslatmalar to\'xtatildi'); });
}
function vaqtOch() { const v = (S.dorilar && S.dorilar.vaqt) || {}; S.vaqtF = { ertalab: v.ertalab || 8, tushlik: v.tushlik || 13, kech: v.kech || 19 }; bor('vaqt'); chiz(); }
const vaqtSaqla = () => ishla(async () => {
  const v = S.vaqtF;
  await sorov('vaqt_saqla', [v.ertalab, v.tushlik, v.kech]);
  xabar('⏰ Saqlandi: ' + v.ertalab + ':00, ' + v.tushlik + ':00, ' + v.kech + ':00');
  await dorilarYangila();
  S.vaqtF = null; S.tarix = []; S.ekran = 'dorilar';
});

// ---------- Ko'rinishlar ----------
function karta(x, { tax = false } = {}) {
  const f = S.boshla.f || {};
  const fl = x.filiallar || [], borlar = fl.filter((z) => z.bor), yoqlar = fl.filter((z) => !z.bor);
  const el = h('article', { class: 'karta' },
    h('p', { class: 'nom' }, asl(x.nom)),
    narxMatn(x) ? h('p', { class: 'narx' }, narxMatn(x)) : null,
    borlar.length ? h('p', { class: 'joy bor' }, '✅ Bor: ', asl(borlar.map((z) => z.n).join(', '))) : null,
    yoqlar.length ? h('p', { class: 'joy yoq' }, borlar.length ? '▫️ Yo\'q: ' : '❌ Hozir hech bir filialimizda yo\'q', borlar.length ? asl(yoqlar.map((z) => z.n).join(', ')) : null) : null);
  const t = [];
  if (!tax && f.bron !== false) {
    for (const z of borlar.slice(0, 4)) t.push(h('button', { class: 'tugma', type: 'button', on: { click: () => bron(x, z) } }, '📌 Bron qilish — ', asl(z.n)));
  }
  if (!borlar.length && f.kutish !== false && /^[0-9a-f]{12}$/.test(x.h || '')) {
    t.push(h('button', { class: 'tugma ikkinchi', type: 'button', on: { click: () => kutish('kutish_h', x.h) } }, '🔔 Kelganda xabar bering'));
  }
  if (t.length) el.append(h('div', { class: 'tugmalar' }, t));
  return el;
}

function qidirShakl() {
  const inp = h('input', { type: 'search', name: 'soz', value: S.soz, placeholder: 'Dori nomi: Анальгин, Нурофен…', 'aria-label': 'Dori nomi', autocomplete: 'off', enterkeyhint: 'search', maxlength: 100 });
  return h('form', { class: 'qidir', role: 'search', on: { submit: (e) => { e.preventDefault(); inp.blur(); qidir(inp.value); } } },
    inp, h('button', { class: 'tugma', type: 'submit', 'aria-label': 'Qidirish' }, '🔎'));
}

function ekranQidir() {
  const b = S.boshla, sanoq = b.bolimlar || {};
  const bolimlar = BOLIMLAR.filter((x) => Number(sanoq[x.k]) > 0);
  return [
    b.f.qidiruv === false ? h('p', { class: 'ogoh' }, 'Dori qidirish hozir ishlamayapti — aptekaga qo\'ng\'iroq qiling.') : qidirShakl(),
    h('p', { class: 'izoh' }, 'Dori nomini yozing — narxi va qaysi filialimizda borligini ko\'rasiz. Bron qilsangiz — 3 soat saqlab turamiz.'),
    bolimlar.length ? h('h2', {}, 'Bo\'limlar') : null,
    bolimlar.length ? h('div', { class: 'bolimlar' }, bolimlar.map((x) => h('button', { class: 'bolim', type: 'button', on: { click: () => bolimOch(x.k) } },
      h('b', { 'aria-hidden': 'true' }, x.b), h('span', {}, x.n), h('small', {}, sanoq[x.k] + ' xil')))) : null,
    h('p', { class: 'izoh', style: 'margin-top:16px' }, 'Retsept rasmini botga yuboring — farmatsevt narxi va borligini yozadi.')
  ];
}

function ekranNatija() {
  const r = S.natija || {}, f = S.boshla.f || {};
  const kutSoz = f.kutish !== false ? h('button', { class: 'tugma ikkinchi', type: 'button', on: { click: () => kutish('kutish', S.soz) } }, '🔔 Kelganda xabar bering') : null;
  const out = [qidirShakl()];
  if (r.limit) return [...out, h('p', { class: 'ogoh' }, 'Juda ko\'p qidirdingiz — ' + (r.kut || 10) + ' daqiqadan keyin qayta urinib ko\'ring.')];
  if (r.qisqa) return [...out, h('p', { class: 'ogoh' }, 'Dori nomini kamida 2 harf bilan yozing.')];
  if (r.yoq) {
    return [...out, h('article', { class: 'karta' }, h('p', { class: 'nom' }, '“', asl(r.yoq.nom || S.soz), '” hozir bizda yo\'q'),
      h('p', {}, 'Kelishi bilan Telegram\'ga xabar beramiz. Boshqa dori kerak bo\'lsa — farmatsevtdan so\'rang (botga yozsangiz ham bo\'ladi).'),
      kutSoz ? h('div', { class: 'tugmalar' }, kutSoz) : null)];
  }
  const natija = Array.isArray(r.natija) ? r.natija : [];
  if (!natija.length) {
    return [...out, h('article', { class: 'karta' }, h('p', { class: 'nom' }, '“', asl(S.soz), '” topilmadi'),
      h('p', {}, 'Nomini boshqacha yozib ko\'ring (masalan: Анальгин, paratsetamol 500) yoki kelishi bilan xabar beraylik.'),
      kutSoz ? h('div', { class: 'tugmalar' }, kutSoz) : null)];
  }
  const tax = natija.some((x) => x.tax);
  if (tax) out.push(h('p', { class: 'ogoh' }, TAXMINIY));
  else out.push(h('p', { class: 'izoh' }, 'Topildi — ' + natija.length + ' ta.' + (r.vaqt ? ' Ma\'lumot ' + soatMatn(r.vaqt) + ' dagi.' : '')));
  out.push(...natija.map((x) => karta(x, { tax: !!x.tax })));
  return out;
}

function ekranBolim() {
  const r = S.bolimR || {}, b = BOLIM[S.bolim] || { b: '', n: 'Bo\'lim' };
  const rows = Array.isArray(r.qatorlar) ? r.qatorlar : [];
  const out = [h('h2', {}, b.b + ' ' + b.n + (r.jami ? ' — ' + r.jami + ' xil' : ''))];
  if (S.bolim === 'bolalar' || S.bolim === 'vitamin') out.push(h('p', { class: 'ogoh' }, TANLASH));
  if (!rows.length) return [...out, h('p', { class: 'izoh' }, 'Bu bo\'limda hozir hech narsa yo\'q. Dori nomini yozib qidiring.')];
  out.push(h('p', { class: 'izoh' }, 'Hammasi hozir bor. Bosing — narxi va qaysi filialda.'));
  out.push(h('div', { class: 'royxat' }, rows.map((x) => h('button', { class: 'qator', type: 'button', on: { click: () => doriOch(x.h) } },
    h('span', { class: 'm' }, asl(x.nom, 'b'), h('small', {}, narxMatn(x))), h('span', { class: 'o', 'aria-hidden': 'true' }, '›')))));
  const s = Number(r.sahifa) || 0, n = Number(r.sahifalar) || 1;
  if (n > 1) {
    out.push(h('div', { class: 'sahifa' },
      h('button', { class: 'tugma chiziq', type: 'button', disabled: s === 0, on: { click: () => bolimOch(S.bolim, s - 1) } }, '◀️ Oldingi'),
      h('button', { class: 'tugma chiziq', type: 'button', disabled: s + 1 >= n, on: { click: () => bolimOch(S.bolim, s + 1) } }, 'Keyingi ▶️')));
    out.push(h('p', { class: 'izoh', style: 'text-align:center' }, (s + 1) + ' / ' + n));
  }
  return out;
}

function ekranDori() {
  const x = S.dori && Array.isArray(S.dori.natija) ? S.dori.natija[0] : null;
  return x ? [karta(x)] : [h('p', { class: 'izoh' }, 'Dori topilmadi.')];
}

function ekranRoyxat() {
  const r = S.royxat || {}, b = r.bronlar || [], k = r.kutishlar || [];
  if (!b.length && !k.length) {
    return [h('h2', {}, 'Bronlarim'), h('p', { class: 'izoh' }, 'Hozircha bron yo\'q. Dori nomini yozing — narxini va qaysi filialda borligini ko\'rasiz, bron qilish mumkin.'),
      h('button', { class: 'tugma', type: 'button', on: { click: () => { S.tarix = []; S.ekran = 'qidir'; chiz(); } } }, '🔎 Dori qidirish')];
  }
  const out = [];
  if (b.length) {
    out.push(h('h2', {}, '📌 Bronlarim'));
    for (const x of b) {
      out.push(h('article', { class: 'karta' }, h('p', { class: 'nom' }, asl(x.nom)),
        h('p', { class: 'joy' }, '📍 ', asl(x.filial), ' · bron №' + x.raqam),
        h('p', { class: x.holat === 'tayyor' ? 'joy bor' : 'joy' }, x.holat === 'tayyor' ? '✅ Tayyor — olib ketishingiz mumkin' : '⏳ Tayyorlanmoqda'),
        h('p', { class: 'joy' }, '⌛ ' + soatMatn(x.gacha) + ' gacha'),
        h('div', { class: 'tugmalar' }, h('button', { class: 'tugma chiziq', type: 'button', on: { click: () => bronBekor(x) } }, '✖ Bronni bekor qilish'))));
    }
  }
  if (k.length) {
    out.push(h('h2', {}, '🔔 Kelishini kutyapmiz'));
    for (const x of k) {
      out.push(h('article', { class: 'karta' }, h('p', { class: 'nom' }, asl(x.nom)), h('p', { class: 'joy' }, sanaMatn(x.gacha) + ' gacha kutamiz'),
        h('div', { class: 'tugmalar' }, h('button', { class: 'tugma chiziq', type: 'button', on: { click: () => kutishBekor(x) } }, '✖ Kerak emas'))));
    }
  }
  return out;
}

// ---------- Dorilarim: ko'rinishlar ----------
const tanlov = (faol, matn, fn, attrs = {}) => h('button', { class: 'chip', type: 'button', 'aria-pressed': faol ? 'true' : 'false', on: { click: fn }, ...attrs }, matn);
const mahalTanlov = (obj) => h('div', { class: 'chiplar', role: 'group', 'aria-label': 'Qachon ichasiz' }, MAHALLAR.map(([k, b, n]) =>
  tanlov(obj.mahal.includes(k), b + ' ' + n + ' · ' + vaqtMatn(k), () => { obj.mahal = obj.mahal.includes(k) ? obj.mahal.filter((x) => x !== k) : MAHALLAR.map((m) => m[0]).filter((m) => m === k || obj.mahal.includes(m)); chiz(); })));
// Bir martada nechta: ko'pchilik 1 ta ichadi — tanlov yashirin, «Boshqacha» bosilgandagina ½ / 1 / 2 / 3 chiqadi.
const donaTanlov = (obj) => (obj.donaOchiq
  ? [h('p', { class: 'yorliq' }, 'Bir martada nechta ichiladi'), h('div', { class: 'chiplar', role: 'group', 'aria-label': 'Bir martada' }, [0.5, 1, 2, 3].map((d) =>
      tanlov(obj.dona === d, donaMatn(d), () => { obj.dona = d; obj.donaOchiq = false; chiz(); })))]
  : h('div', { class: 'tanlangan dona-qator' }, h('span', {}, 'Bir martada: ' + donaMatn(obj.dona)),
      h('button', { class: 'tugma chiziq kichik', type: 'button', on: { click: () => { obj.donaOchiq = true; chiz(); } } }, 'Boshqacha')));
const kunTanlov = (obj) => h('div', { class: 'chiplar', role: 'group', 'aria-label': 'Necha kunga yetadi' }, KUNLAR.map((k) =>
  tanlov(obj.kun === k, k + ' kun', () => { obj.kun = k; chiz(); })));
const sonInput = (obj, kalit, label) => h('input', { class: 'son', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, value: obj[kalit] || '', 'aria-label': label, placeholder: 'masalan: 30',
  on: { input: (e) => { obj[kalit] = e.target.value.replace(/\D/g, '').slice(0, 4); const el = document.querySelector('[data-hisob]'); if (el) el.textContent = hisobMatn(obj); } } });
function hisobMatn(obj) {
  const n = kunHisob(obj.soni, obj.dona, obj.mahal, obj.kun);
  const m = n == null ? (obj.mahal.length ? 'Qutida nechta borligini yozing.' : '') : '≈ ' + n + ' kunga yetadi (' + kunQosh(n) + ' gacha).';
  return kirmi() ? kirill(m) : m;
}

function doriKarta(d, o) {
  const f = (S.dorilar && S.dorilar.f) || {};
  const ozi = d.manba === 'ozi', qoldi = Number(d.qoldi) || 0;
  const vaqt = (d.mahal || []).length
    ? (d.mahal || []).map((m) => { const x = MAHALLAR.find((y) => y[0] === m); return x ? x[1] + ' ' + vaqtMatn(m) : ''; }).join(' · ') + (d.faqatVaqt ? '' : ' — ' + donaMatn(d.dona) + ' dan')
    : '🔔 Faqat tugashini eslatamiz';
  const t = [];
  if (ozi) {
    t.push(h('button', { class: 'tugma ikkinchi', type: 'button', on: { click: () => yangilaOch(d) } }, '🔄 Yangi quti oldim'));
    if (d.h && f.bron !== false) t.push(h('button', { class: 'tugma ikkinchi', type: 'button', on: { click: () => doriOch(d.h) } }, '📌 Bizdan olish (bron)'));
    t.push(h('div', { class: 'juft' },
      h('button', { class: 'tugma chiziq', type: 'button', on: { click: () => ozgarOch(d) } }, '✏️ O\'zgartirish'),
      h('button', { class: 'tugma chiziq', type: 'button', on: { click: () => doriOchir(d) } }, '✖ Olib tashlash')));
  }
  return h('article', { class: 'karta dori' + (qoldi <= 5 ? ' kam' : '') },
    h('p', { class: 'nom' }, '💊 ', asl(d.nom)),
    h('p', { class: 'joy' }, vaqt),
    d.ovqat ? h('p', { class: 'joy' }, '🍽 ' + d.ovqat) : null,
    h('p', { class: 'joy' + (qoldi <= 5 ? ' ogoh-matn' : '') }, '📅 ' + isoSana(d.tugaydi) + ' gacha yetadi — ' + qoldi + ' kun qoldi'),
    h('p', { class: 'belgi' }, ozi ? '✍️ O\'zim qo\'shdim' : '🏥 Aptekada berilgan (retsept)'),
    t.length ? h('div', { class: 'tugmalar' }, t) : null);
}

function bugunJadval(o) {
  const qatorlar = MAHALLAR.map(([k, b, n]) => {
    const ds = (o.dorilar || []).filter((d) => (d.mahal || []).includes(k));
    return ds.length ? h('div', { class: 'jadval-qator' }, h('b', {}, b + ' ' + n + ' ' + vaqtMatn(k)),
      h('span', {}, ds.map((d, i) => [i ? ', ' : '', asl(d.nom), d.faqatVaqt ? '' : ' — ' + donaMatn(d.dona)]))) : null;
  }).filter(Boolean);
  return qatorlar.length ? h('div', { class: 'jadval' }, h('p', { class: 'jadval-sar' }, 'Bugun'), qatorlar) : null;
}

function ekranDorilar() {
  const r = S.dorilar || {}, f = r.f || {}, odamlar = (r.odamlar || []).filter((o) => (o.dorilar || []).length || !o.faol), e = r.eslatmalar || [];
  const v = r.vaqt || { ertalab: 8, tushlik: 13, kech: 19 };
  const out = [h('h2', {}, '💊 Dorilarim')];
  const qoshT = f.dorilar !== false ? h('button', { class: 'tugma', type: 'button', on: { click: qoshOch } }, '＋ Dori qo\'shish') : null;
  if (!odamlar.length) {
    out.push(h('p', { class: 'izoh' }, 'Doimiy ichadigan dorilaringizni qo\'shing — ichish vaqtida va tugashidan oldin Telegram\'ga eslatamiz.'));
    if (qoshT) out.push(qoshT); else out.push(h('p', { class: 'ogoh' }, '«Dorilarim» hozir ishlamayapti.'));
    out.push(h('p', { class: 'izoh', style: 'margin-top:12px' }, 'Aptekada retsept bo\'yicha dori olsangiz — xodimdan QR so\'rang, dorilar shu yerda o\'zi chiqadi.'));
  } else {
    for (const o of odamlar) {
      out.push(h('h3', { class: 'odam' }, '👤 ', o.yorliq ? asl(o.yorliq) : 'O\'zim'));
      if (!o.faol) {
        out.push(h('div', { class: 'ogoh' }, '⏸ Eslatmalar to\'xtatilgan. ',
          h('button', { class: 'tugma ikkinchi', type: 'button', style: 'margin-top:8px', on: { click: () => odamFaol(o, true) } }, '▶️ Qayta yoqish')));
      }
      const j = o.faol ? bugunJadval(o) : null;
      if (j) out.push(j);
      out.push(...(o.dorilar || []).map((d) => doriKarta(d, o)));
      if (o.faol) out.push(h('button', { class: 'tugma chiziq kichik', type: 'button', on: { click: () => odamFaol(o, false) } }, '⏸ ' + (o.yorliq ? o.yorliq + ' — e' : 'E') + 'slatmalarni to\'xtatish'));
    }
    if (qoshT) out.push(h('div', { style: 'margin-top:16px' }, qoshT));
  }
  out.push(h('article', { class: 'karta' }, h('p', { class: 'nom' }, '⏰ Eslatma vaqti'),
    h('p', { class: 'joy' }, '🌅 Ertalab ' + v.ertalab + ':00 · ☀️ Tushlik ' + v.tushlik + ':00 · 🌙 Kechqurun ' + v.kech + ':00'),
    h('div', { class: 'tugmalar' }, h('button', { class: 'tugma chiziq', type: 'button', on: { click: vaqtOch } }, '✏️ Vaqtni o\'zgartirish'))));
  if (e.length) {
    out.push(h('h2', {}, '🔁 Tugash eslatmalari (botda)'));
    out.push(h('div', { class: 'royxat' }, e.map((x) => h('div', { class: 'qator' },
      h('span', { class: 'm' }, asl(x.nom, 'b'), h('small', {}, 'har ' + x.kun + ' kunda · keyingi: ' + isoSana(x.keyingi)))))));
    out.push(h('p', { class: 'izoh' }, 'Bularni botdagi «⏰ Eslatmalar» tugmasida o\'zgartirasiz.'));
  }
  out.push(h('p', { class: 'izoh', style: 'margin-top:16px' }, XAVFSIZ));
  return out;
}

function ekranQosh() {
  const q = S.qosh;
  if (!q) return [h('p', { class: 'izoh' }, 'Qaytadan oching.')];
  const odamlar = ((S.dorilar && S.dorilar.odamlar) || []);
  const out = [h('h2', {}, '＋ Dori qo\'shish')];
  // 1. Nomi
  out.push(h('label', { class: 'yorliq', for: 'd-nom' }, '1. Dori nomi'));
  if (q.h) {
    out.push(h('div', { class: 'tanlangan' }, h('span', {}, '💊 ', asl(q.nom)),
      h('button', { class: 'tugma chiziq kichik', type: 'button', on: { click: () => { q.h = null; q.topildi = null; chiz(); } } }, '✖ Boshqa')));
  } else {
    const inp = h('input', { id: 'd-nom', type: 'text', value: q.nom, placeholder: 'masalan: Энап 10', maxlength: 100, autocomplete: 'off', on: { input: (e) => { q.nom = e.target.value; } } });
    out.push(h('form', { class: 'qidir', on: { submit: (e) => { e.preventDefault(); inp.blur(); doriTop(); } } }, inp, h('button', { class: 'tugma', type: 'submit', 'aria-label': 'Bizdan topish' }, '🔎')));
    if (Array.isArray(q.topildi)) {
      if (q.topildi.length) {
        out.push(h('p', { class: 'izoh' }, 'Bizdagisini tanlang (tugashida bron qilish oson bo\'ladi) yoki yozganingizcha qoldiring:'));
        out.push(h('div', { class: 'royxat' }, q.topildi.map((x) => h('button', { class: 'qator', type: 'button', on: { click: () => { q.h = x.h; q.nom = x.nom; q.topildi = null; chiz(); } } },
          h('span', { class: 'm' }, asl(x.nom, 'b'), h('small', {}, narxMatn(x))), h('span', { class: 'o', 'aria-hidden': 'true' }, '＋')))));
      } else out.push(h('p', { class: 'izoh' }, 'Bizda topilmadi — yozganingizcha saqlanadi.'));
    } else out.push(h('p', { class: 'izoh' }, '🔎 — bizdan qidirish. Topilmasa ham yozganingizcha saqlanadi.'));
  }
  // 2. Kim uchun
  out.push(h('p', { class: 'yorliq' }, '2. Kim uchun'));
  const kimlar = [{ id: null, n: 'O\'zim' }, ...odamlar.filter((o) => o.yorliq).map((o) => ({ id: o.id, n: o.yorliq }))];
  out.push(h('div', { class: 'chiplar' }, kimlar.map((k) => tanlov(!q.yangiOdam && q.odam === k.id, k.id ? asl(k.n) : k.n, () => { q.odam = k.id; q.yangiOdam = false; chiz(); })),
    odamlar.length < 6 ? tanlov(q.yangiOdam, '＋ Boshqa odam', () => { q.yangiOdam = true; q.odam = null; chiz(); }) : null));
  if (q.yangiOdam) out.push(h('input', { type: 'text', value: q.yorliq, placeholder: 'Ismi: Onam, Dadam, Buvim…', maxlength: 30, 'aria-label': 'Kim uchun', on: { input: (e) => { q.yorliq = e.target.value; } } }));
  // 3. Qachon
  out.push(h('p', { class: 'yorliq' }, '3. Qachon ichasiz'), mahalTanlov(q));
  if (q.mahal.length) {
    out.push(donaTanlov(q));
    out.push(h('p', { class: 'yorliq' }, '4. Qutida (pachkada) nechta bor'), sonInput(q, 'soni', 'Qutida nechta'));
  } else {
    out.push(h('p', { class: 'izoh' }, 'Vaqt tanlanmasa — faqat tugashidan oldin eslatamiz.'));
    out.push(h('p', { class: 'yorliq' }, '4. Necha kunga yetadi'), kunTanlov(q));
  }
  out.push(h('p', { class: 'yaxshi', 'data-hisob': '' }, hisobMatn(q)));
  out.push(h('button', { class: 'tugma', type: 'button', on: { click: qoshSaqla } }, '✅ Saqlash'));
  out.push(h('p', { class: 'izoh', style: 'margin-top:12px' }, XAVFSIZ));
  return out;
}

function ekranOzgar() {
  const t = S.tanlangan;
  if (!t) return [h('p', { class: 'izoh' }, 'Qaytadan oching.')];
  const out = [h('h2', {}, '✏️ ', asl(t.nom)), h('p', { class: 'yorliq' }, 'Qachon ichasiz'), mahalTanlov(t)];
  if (t.mahal.length) {
    out.push(donaTanlov(t));
    if (t.vaqtsiz) out.push(h('p', { class: 'yorliq' }, 'Qutida (pachkada) nechta bor'), sonInput(t, 'soni', 'Qutida nechta'));
  } else out.push(h('p', { class: 'yorliq' }, 'Necha kunga yetadi'), kunTanlov(t));
  out.push(h('p', { class: 'yaxshi', 'data-hisob': '' }, hisobMatn(t)));
  out.push(h('button', { class: 'tugma', type: 'button', on: { click: ozgarSaqla } }, '✅ Saqlash'));
  return out;
}

function ekranYangila() {
  const t = S.tanlangan;
  if (!t) return [h('p', { class: 'izoh' }, 'Qaytadan oching.')];
  return [h('h2', {}, '🔄 ', asl(t.nom)),
    h('p', { class: 'izoh' }, 'Yangi quti oldingizmi? Sanoqni bugundan boshlaymiz.'),
    (t.mahal || []).length ? [h('p', { class: 'yorliq' }, 'Yangi qutida nechta bor'), sonInput(t, 'soni', 'Qutida nechta'), h('p', { class: 'yaxshi', 'data-hisob': '' }, hisobMatn(t))] : null,
    h('button', { class: 'tugma', type: 'button', on: { click: () => { if (!t.mahal.length) t.soni = '1'; yangilaSaqla(); } } }, '✅ Yangiladim')];
}

function ekranVaqt() {
  const v = S.vaqtF;
  if (!v) return [h('p', { class: 'izoh' }, 'Qaytadan oching.')];
  const qator = (k, b, n) => [h('p', { class: 'yorliq' }, b + ' ' + n), h('div', { class: 'chiplar' }, VAQTLAR[k].map((s) => tanlov(v[k] === s, s + ':00', () => { v[k] = s; chiz(); })))];
  return [h('h2', {}, '⏰ Eslatma vaqti'), h('p', { class: 'izoh' }, 'Telegram\'ga shu soatlarda eslatamiz (hamma odamlaringizga).'),
    qator('ertalab', '🌅', 'Ertalab'), qator('tushlik', '☀️', 'Tushlik'), qator('kech', '🌙', 'Kechqurun'),
    h('button', { class: 'tugma', type: 'button', style: 'margin-top:16px', on: { click: vaqtSaqla } }, '✅ Saqlash')];
}

function ekranManzil() {
  const fl = (S.boshla.filiallar || []).filter((f) => f && f.n);
  if (!fl.length) return [h('h2', {}, 'Manzil va telefon'), h('p', { class: 'izoh' }, 'Manzillar tez orada qo\'shiladi.')];
  return [h('h2', {}, '📍 Manzil va telefon'), ...fl.map((f) => {
    const t = [];
    if (f.telefon) t.push(h('a', { class: 'tugma', href: 'tel:' + String(f.telefon).replace(/[^\d+]/g, '') }, '📞 Qo\'ng\'iroq'));
    if (Number.isFinite(f.lat) && Number.isFinite(f.lon)) {
      const url = 'https://yandex.uz/maps/?pt=' + f.lon + ',' + f.lat + '&z=17&l=map';
      t.push(h('button', { class: 'tugma ikkinchi', type: 'button', on: { click: () => (tg && tg.openLink ? tg.openLink(url) : window.open(url, '_blank', 'noopener')) } }, '🗺 Xarita'));
    }
    return h('article', { class: 'filial' }, h('h3', {}, '🏪 ', asl(f.n)),
      f.manzil ? h('p', {}, '📍 ', asl(f.manzil)) : null, f.moljal ? h('p', {}, '🧭 Mo\'ljal: ', asl(f.moljal)) : null,
      f.ish_vaqti ? h('p', {}, '🕘 Ish vaqti: ', asl(f.ish_vaqti)) : null, f.telefon ? h('p', {}, '📞 ', asl(f.telefon)) : null,
      t.length ? h('div', { class: 'tugmalar' }, t) : null);
  })];
}

const EKRAN = { qidir: ekranQidir, natija: ekranNatija, bolim: ekranBolim, dori: ekranDori, royxat: ekranRoyxat, manzil: ekranManzil,
  dorilar: ekranDorilar, qosh: ekranQosh, ozgar: ekranOzgar, yangila: ekranYangila, vaqt: ekranVaqt };
const MENYU = [['qidir', '🔎', 'Qidiruv'], ['dorilar', '💊', 'Dorilarim'], ['royxat', '📌', 'Bronlarim'], ['manzil', '📍', 'Manzil']];
const ICHKI = { natija: 'qidir', bolim: 'qidir', dori: 'qidir', qosh: 'dorilar', ozgar: 'dorilar', yangila: 'dorilar', vaqt: 'dorilar' };

export function chiz() {
  if (!root) return;
  const b = S.boshla;
  root.replaceChildren();
  if (!b) {
    root.append(h('div', { class: 'ilova' }, S.xato ? [h('p', { class: 'xato' }, S.xato), h('button', { class: 'tugma', type: 'button', on: { click: boshla } }, 'Qayta urinish')]
      : h('p', { class: 'yuklanmoqda' }, 'Yuklanmoqda…')));
  } else {
    const ichki = !!ICHKI[S.ekran];
    const tepa = h('header', { class: 'bosh' }, h('h1', {}, asl(b.apteka || 'Dorixona'), h('small', {}, 'Dori qidirish, bron va eslatmalar')),
      h('button', { class: 'yozuv', type: 'button', 'data-asl': '', on: { click: yozuvAlmashtir } }, kirmi() ? 'Lotincha' : 'Кириллча'));
    root.append(h('main', { class: 'ilova' }, tepa,
      ichki && !(tg && tg.BackButton && tg.platform && tg.platform !== 'unknown') ? h('button', { class: 'orqaga', type: 'button', on: { click: orqaga } }, '← Orqaga') : null,
      S.xato ? h('p', { class: 'xato', role: 'alert' }, S.xato) : null,
      S.band ? h('p', { class: 'izoh' }, 'Bajarilmoqda…') : null,
      EKRAN[S.ekran]()));
    const tanlangan = ICHKI[S.ekran] || S.ekran;
    root.append(h('nav', { class: 'menyu', 'aria-label': 'Bo\'limlar' }, h('div', {}, MENYU.map(([k, ik, n]) => h('button', { type: 'button', 'aria-current': tanlangan === k ? 'page' : null,
      on: { click: () => { S.tarix = []; S.xato = null; if (k === 'royxat') royxatOch(); else if (k === 'dorilar') dorilarOch(); else { S.ekran = k; chiz(); } } } }, h('b', { 'aria-hidden': 'true' }, ik), n)))));
    if (tg && tg.BackButton) { try { if (ichki) tg.BackButton.show(); else tg.BackButton.hide(); } catch { /* eski Telegram */ } }
  }
  if (kirmi()) kirillDom(root);
}

function yozuvQo(kir) {
  document.documentElement.classList.toggle(KIRILL, !!kir);
  document.documentElement.lang = kir ? 'uz-Cyrl' : 'uz';
}
function yozuvAlmashtir() {
  const kir = !kirmi();
  try { localStorage.setItem(YOZUV_KALIT, kir ? 'kirill' : 'lotin'); } catch { /* yopiq xotira */ }
  yozuvQo(kir);
  chiz();
}

async function boshla() {
  S.xato = null; chiz();
  try {
    S.boshla = await sorov('boshla');
    let tanlov = null;
    try { tanlov = localStorage.getItem(YOZUV_KALIT); } catch { /* yopiq */ }
    yozuvQo(tanlov ? tanlov === 'kirill' : S.boshla.kirill === true);
  } catch (e) { S.xato = e.message; }
  chiz();
}

export function ishgaTushir(el = document.getElementById('app')) {
  root = el;
  try { tg && tg.ready && tg.ready(); tg && tg.expand && tg.expand(); } catch { /* Telegram'siz */ }
  try { tg && tg.BackButton && tg.BackButton.onClick(orqaga); } catch { /* eski */ }
  kirillKuzat();
  boshla();
}

// Sinov uchun (jsdom): holatga kirish.
export const _S = S;
if (typeof document !== 'undefined' && document.getElementById('app') && !globalThis.MIJOZ_ILOVA_SINOV) ishgaTushir();
