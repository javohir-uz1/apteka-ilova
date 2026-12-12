// Pul topshirish cheki (12.12, egasi: «qo'lda yozilganini kassa chekida chiqarishimiz kerak mini app orqali buyruq berib»).
// Direktor kupyuralar sonini yozadi → jami va so'z bilan o'zi hisoblanadi → «Chekni chiqarish» → kompyuterdagi Qarz daftar
// (Sozlamalar → «Kassa cheki») 30 soniyagacha kassa printeriga chiqaradi. Tashkilot, hisob raqami, bank — sozlama (o'zgartiriladi).
// Hamyonlarga hech narsa yozilmaydi — faqat chek. Server: 20261212020000_pul_chek (pul_cheklar, pul_chek_yubor, …). Faqat serverda.
import { KUPYURALAR, kupyuraHisob, raqam, sonSoz } from '../daftar/chek.mjs';
import { h, input, pills, sheet, yordam } from './ui.mjs';

const PP = () => ({ j: null, xato: '', vaqt: 0, yuk: null, fil: '', sonlar: {}, taymer: null });
const P = PP();
export function pulChekUnut() { if (P.taymer) clearTimeout(P.taymer); Object.assign(P, PP()); }

function yukla(ctx, majbur = false) {
  if (P.yuk || (!majbur && (P.j || P.xato) && Date.now() - P.vaqt < 30000)) return;
  P.yuk = Promise.resolve().then(() => ctx.oqi('pulCheklar')).then((j) => {
    if (!j || !Array.isArray(j.cheklar)) throw new Error('Server javobi tushunarsiz');
    P.j = j; P.xato = '';
  }).catch((e) => { P.xato = (e && e.message) || 'Ochilmadi'; }).finally(() => { P.vaqt = Date.now(); P.yuk = null; ctx.rerender(); });
}

// Navbatda chek bo'lsa — 8 soniyadan keyin holat qayta so'raladi (chiqdi / chiqmadi ko'rinsin).
function kuzat(ctx, m) {
  if (P.taymer || !P.j || !P.j.cheklar.some((c) => c.holat === 'navbatda')) return;
  P.taymer = setTimeout(() => { P.taymer = null; if (m.isConnected) yukla(ctx, true); }, 8000);
}

const vaqtMatn = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const t = new Date(d.getTime() + 5 * 3600000).toISOString();
  return t.slice(8, 10) + '.' + t.slice(5, 7) + ' ' + t.slice(11, 16);
};
const oldin = (s) => (s < 120 ? 'hozir' : s < 3600 ? Math.round(s / 60) + ' daqiqa oldin' : s < 172800 ? Math.round(s / 3600) + ' soat oldin' : Math.round(s / 86400) + ' kun oldin');

function rekvizitSheet(ctx, r) {
  sheet('Tashkilot va hisob', (box, close) => {
    const t = input('Tashkilot', { inputmode: 'text', value: (r && r.tashkilot) || '', maxlength: 80, placeholder: 'Masalan: ИЧП «…»' });
    const hs = input('Hisob raqami (Р/С), 20 raqam', { pul: false, value: (r && r.hisob) || '', maxlength: 24 });
    const b = input('Bank', { inputmode: 'text', value: (r && r.bank) || '', maxlength: 60, placeholder: 'Masalan: Халк Банк' });
    const saqla = h('button', { type: 'button', class: 'p', onclick: () => {
      const v = { tashkilot: t.i.value.trim(), hisob: hs.i.value.replace(/\s/g, ''), bank: b.i.value.trim() };
      if (!v.tashkilot) { t.xato('Tashkilot nomini yozing'); t.i.focus(); return; }
      if (!/^\d{20}$/.test(v.hisob)) { hs.xato('20 ta raqam bo\'lsin'); hs.i.focus(); return; }
      if (!v.bank) { b.xato('Bank nomini yozing'); b.i.focus(); return; }
      saqla.disabled = true;
      Promise.resolve(ctx.amalX((msg) => { hs.xato(msg); return true; }, 'chekRekvizitQoy', v)).then((res) => {
        if (res == null) return;
        if (P.j) P.j.rekvizit = res;
        close(); ctx.toast('Saqlandi ✓'); ctx.rerender();
      }).finally(() => { saqla.disabled = false; });
    } }, 'Saqlash');
    box.append(h('div', { class: 'muted' }, 'Chekning tepasida chiqadi. Keyin istalgan vaqtda o\'zgartirasiz.'), t.el, hs.el, b.el, saqla);
  });
}

export function pulChekView(m, ctx) {
  yukla(ctx);
  const j = P.j;
  if (!j) {
    m.append(h('div', { class: 'card' }, P.xato
      ? [h('div', { class: 'msg warn', role: 'alert' }, P.xato), h('button', { type: 'button', class: 's', onclick: () => yukla(ctx, true) }, 'Qayta urinish')]
      : h('div', { class: 'muted', role: 'status' }, 'Yuklanmoqda…')));
    return;
  }
  const fils = j.filiallar || [];
  if (!fils.some((f) => f.id === P.fil)) P.fil = (fils.find((f) => f.asosiy) || fils[0] || {}).id || '';
  const filNom = Object.fromEntries(fils.map((f) => [f.id, f.nom]));
  const r = j.rekvizit;

  // 1. Kimga (rekvizit)
  m.append(r
    ? h('section', { class: 'card pc-rek', 'aria-label': 'Tashkilot' },
      h('b', { 'data-asl': '' }, r.tashkilot), h('span', { 'data-asl': '' }, 'Р/С: ' + r.hisob), h('span', { 'data-asl': '' }, r.bank),
      h('button', { type: 'button', class: 's', style: 'align-self:flex-start', onclick: () => rekvizitSheet(ctx, r) }, 'O\'zgartirish'))
    : h('section', { class: 'card' }, h('div', { class: 'msg warn' }, 'Avval tashkilot nomi, hisob raqami va bankni yozing — chekning tepasida chiqadi.'),
      h('button', { type: 'button', class: 'p', onclick: () => rekvizitSheet(ctx, null) }, 'Tashkilot va hisobni yozish')));

  // 2. Qaysi kompyuterdan
  const komp = (j.kompyuterlar || []).find((k) => k.filialId === P.fil);
  const holat = !komp ? ['warn', 'Bu filialda chek chiqaradigan kompyuter yo\'q. Kompyuterdagi Qarz daftar → Sozlamalar → «Kassa cheki» dan shu filialni tanlang.']
    : komp.soniya < 120 ? ['ok', '✓ Kompyuter ulangan' + (komp.kompyuter ? ' — ' + komp.kompyuter : '')]
      : ['warn', 'Kompyuter ' + oldin(komp.soniya) + ' ulangan edi — Qarz daftar ochiqmi? Ochiq bo\'lmasa chek chiqmaydi.'];
  m.append(h('section', { class: 'card', 'aria-label': 'Kompyuter' },
    fils.length > 1 ? pills(fils.map((f) => [f.id, f.nom]), P.fil, (v) => { P.fil = v; ctx.rerender(); }, 'Qaysi filial kassasida chiqsin') : null,
    h('div', { class: 'msg ' + holat[0], role: 'status' }, holat[1])));

  // 3. Kupyuralar
  const jamiEl = h('div', { class: 'big' }), sozEl = h('div', { class: 'muted pc-soz' }), xatoEl = h('div', { class: 'err', 'aria-live': 'polite' });
  const tugma = h('button', { type: 'button', class: 'p' }, 'Chekni chiqarish');
  const qatorSum = {};
  const yangila = () => {
    const x = kupyuraHisob(P.sonlar);
    for (const n of KUPYURALAR) {
      const s = String(P.sonlar[n] ?? '').replace(/\s/g, '');
      qatorSum[n].textContent = /^\d{1,6}$/.test(s) && Number(s) ? raqam(n * Number(s)) : '';
    }
    jamiEl.textContent = raqam(x.jami) + ' so\'m';
    sozEl.textContent = x.jami ? '(' + sonSoz(x.jami) + ')' : 'Kupyuralar sonini yozing';
    xatoEl.textContent = x.xato;
    tugma.disabled = !x.jami || !!x.xato || !r || !P.fil;
    return x;
  };
  const qatorlar = KUPYURALAR.map((n) => {
    const i = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 6, placeholder: '0', value: P.sonlar[n] ?? '',
      'aria-label': raqam(n) + ' so\'mlik — soni' });
    i.addEventListener('input', () => { P.sonlar[n] = i.value; yangila(); });
    qatorSum[n] = h('span', { class: 'pc-sum' });
    return h('label', { class: 'pc-qator' }, h('span', { class: 'pc-nom' }, raqam(n), h('span', { class: 'muted' }, ' ×')), i, qatorSum[n]);
  });
  tugma.addEventListener('click', () => {
    const x = yangila();
    if (tugma.disabled) return;
    const sonlar = Object.fromEntries(x.qatorlar.map((q) => [String(q.n), q.s]));
    tugma.disabled = true;
    Promise.resolve(ctx.amalX((msg) => { xatoEl.textContent = msg; return true; }, 'pulChekYubor', P.fil, sonlar)).then((res) => {
      if (res == null) return;
      P.sonlar = {};
      ctx.toast('Chek yuborildi ✓ ' + (filNom[P.fil] || '') + ' kompyuteri 30 soniyagacha chiqaradi');
      yukla(ctx, true);
    }).finally(() => { if (tugma.isConnected) yangila(); });
  });
  m.append(h('section', { class: 'card', 'aria-label': 'Kupyuralar' }, h('b', {}, 'Kupyuralar soni'), h('div', { class: 'pc-royxat' }, ...qatorlar)),
    h('section', { class: 'card pc-jami', 'aria-label': 'Jami' }, h('span', { class: 'muted' }, 'Jami'), jamiEl, sozEl, xatoEl, tugma,
      yordam('Chek kompyuterdagi Qarz daftar orqali Windows\'dagi asosiy printerdan (kassa printeri) chiqadi. Kompyuter o\'chiq bo\'lsa — chek 2 soat navbatda turadi, '
        + 'keyin «Chiqmadi» bo\'ladi va «Qayta yuborish» bilan qayta chiqarasiz. Hamyonlarga hech narsa yozilmaydi.', 'Qanday ishlaydi?')));
  yangila();

  // 4. Oxirgi cheklar
  if (j.cheklar.length) {
    const HOLAT = { navbatda: ['warn', 'Navbatda — kompyuter oladi…'], chiqdi: ['ok', '✓ Chiqdi'], eskirdi: ['warn', 'Chiqmadi — kompyuter o\'chiq edi'], bekor: ['', 'Bekor qilingan'] };
    const amal = (nom, id, matn) => Promise.resolve(ctx.amal(nom, id)).then((res) => { if (res != null) { ctx.toast(matn); yukla(ctx, true); } });
    m.append(h('h2', { class: 'yb-s' }, 'Oxirgi cheklar'), h('section', { class: 'card pc-tarix' }, ...j.cheklar.map((c) => {
      const [cls, matn] = HOLAT[c.holat] || ['', c.holat];
      return h('div', { class: 'pc-chek' },
        h('div', { class: 'pc-chek-bosh' }, h('b', {}, raqam(c.jami) + ' so\'m'), h('span', { class: 'muted' }, (filNom[c.filialId] || '') + ' · ' + vaqtMatn(c.yaratildi))),
        h('div', { class: 'pc-holat ' + cls }, matn + (c.holat === 'chiqdi' ? ' ' + vaqtMatn(c.chiqdi).slice(6) + (c.kompyuter ? ' · ' + c.kompyuter : '') : '')),
        c.holat === 'navbatda' ? h('button', { type: 'button', class: 's', onclick: () => amal('pulChekBekor', c.id, 'Bekor qilindi') }, 'Bekor qilish') : null,
        c.holat === 'chiqdi' || c.holat === 'eskirdi' ? h('button', { type: 'button', class: 's', onclick: () => amal('pulChekQayta', c.id, 'Qayta yuborildi ✓') },
          c.holat === 'chiqdi' ? 'Yana chiqarish' : 'Qayta yuborish') : null);
    })));
  }
  kuzat(ctx, m);
}
