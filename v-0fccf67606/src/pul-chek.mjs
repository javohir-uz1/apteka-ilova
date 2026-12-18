// Pul topshirish cheki (12.12, egasi: «qo'lda yozilganini kassa chekida chiqarishimiz kerak mini app orqali buyruq berib»).
// Direktor kupyuralar sonini yozadi → jami va so'z bilan o'zi hisoblanadi → «Chekni chiqarish» → kompyuterdagi Qarz daftar
// (Sozlamalar → «Kassa cheki») bir necha soniyada (16.12) kassa printeriga chiqaradi. Tashkilot, hisob raqami, bank — sozlama (o'zgartiriladi).
// Hamyonlarga hech narsa yozilmaydi — faqat chek. Server: 20261212020000_pul_chek (pul_cheklar, pul_chek_yubor, …). Faqat serverda.
import { KUPYURALAR, kupyuraHisob, raqam, sonSoz } from '../daftar/chek.mjs';
import { h, input, sheet, yordam } from './ui.mjs';

// 12.12 kech (egasi): bankka asosan shu 5 kupyurada topshiriladi — qolganlari «Boshqa kupyuralar» ostida yashirin.
const ASOSIY = [100000, 50000, 20000, 10000, 5000];
// Filial tanlanmaydi (egasi: «hammasi shu bitta joydan topshiriladi») — chek eng oxirgi ulangan kompyuterga, u bo'lmasa asosiy filialga.
const PP = () => ({ j: null, xato: '', vaqt: 0, yuk: null, sonlar: {}, boshqa: false, taymer: null });
const P = PP();
export function pulChekUnut() { if (P.taymer) clearTimeout(P.taymer); Object.assign(P, PP()); }

function yukla(ctx, majbur = false) {
  if (P.yuk || (!majbur && (P.j || P.xato) && Date.now() - P.vaqt < 30000)) return;
  P.yuk = Promise.resolve().then(() => ctx.oqi('pulCheklar')).then((j) => {
    if (!j || !Array.isArray(j.cheklar)) throw new Error('Server javobi tushunarsiz');
    P.j = j; P.xato = '';
  }).catch((e) => { P.xato = (e && e.message) || 'Ochilmadi'; }).finally(() => { P.vaqt = Date.now(); P.yuk = null; ctx.rerender(); });
}

// Navbatda chek bo'lsa — 3 soniyadan keyin holat qayta so'raladi (chiqdi / chiqmadi ko'rinsin; 16.12: chek endi ~1 s da olinadi).
function kuzat(ctx, m) {
  if (P.taymer || !P.j || !P.j.cheklar.some((c) => c.holat === 'navbatda' || c.holat === 'olinmoqda')) return;
  P.taymer = setTimeout(() => { P.taymer = null; if (m.isConnected) yukla(ctx, true); }, 3000);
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
  const komp = (j.kompyuterlar || []).filter((k) => fils.some((f) => f.id === k.filialId)).sort((a, b) => a.soniya - b.soniya)[0];
  const fil = komp ? komp.filialId : (fils.find((f) => f.asosiy) || fils[0] || {}).id || '';
  const r = j.rekvizit;

  // 1. Kimga (rekvizit)
  m.append(r
    ? h('section', { class: 'card pc-rek', 'aria-label': 'Tashkilot' },
      h('b', { 'data-asl': '' }, r.tashkilot), h('span', { 'data-asl': '' }, 'Р/С: ' + r.hisob), h('span', { 'data-asl': '' }, r.bank),
      h('button', { type: 'button', class: 's', style: 'align-self:flex-start', onclick: () => rekvizitSheet(ctx, r) }, 'O\'zgartirish'))
    : h('section', { class: 'card' }, h('div', { class: 'msg warn' }, 'Avval tashkilot nomi, hisob raqami va bankni yozing — chekning tepasida chiqadi.'),
      h('button', { type: 'button', class: 'p', onclick: () => rekvizitSheet(ctx, null) }, 'Tashkilot va hisobni yozish')));

  // 2. Qaysi kompyuterdan
  const holat = !komp ? ['warn', 'Chek chiqaradigan kompyuter hali ulanmagan. Kassa kompyuteridagi Qarz daftar → Sozlamalar → «Kassa cheki» → «Chiqaradi».']
    : komp.soniya < 120 ? ['ok', '✓ Kompyuter ulangan' + (komp.kompyuter ? ' — ' + komp.kompyuter : '')]
      : ['warn', 'Kompyuter ' + oldin(komp.soniya) + ' ulangan edi — Qarz daftar ochiqmi? Ochiq bo\'lmasa chek chiqmaydi.'];
  m.append(h('div', { class: 'msg ' + holat[0], role: 'status', 'aria-label': 'Kompyuter' }, holat[1]));

  // 3. Kupyuralar
  const jamiEl = h('div', { class: 'big' }), sozEl = h('div', { class: 'muted pc-soz' }), xatoEl = h('div', { class: 'err', 'aria-live': 'polite' });
  const tugma = h('button', { type: 'button', class: 'p' }, 'Chekni chiqarish');
  const qatorSum = {};
  const yangila = () => {
    const x = kupyuraHisob(P.sonlar);
    for (const n of KUPYURALAR) {
      if (!qatorSum[n]) continue;
      const s = String(P.sonlar[n] ?? '').replace(/\s/g, '');
      qatorSum[n].textContent = /^\d{1,6}$/.test(s) && Number(s) ? raqam(n * Number(s)) : '';
    }
    jamiEl.textContent = raqam(x.jami) + ' so\'m';
    sozEl.textContent = x.jami ? '(' + sonSoz(x.jami) + ')' : 'Kupyuralar sonini yozing';
    xatoEl.textContent = x.xato;
    tugma.disabled = !x.jami || !!x.xato || !r || !fil;
    return x;
  };
  // Yashirin kupyurada son yozilgan bo'lsa — ro'yxat ochiq qoladi (son ko'rinmay qolmasin).
  const boshqa = P.boshqa || KUPYURALAR.some((n) => !ASOSIY.includes(n) && String(P.sonlar[n] ?? '').trim());
  const korinadi = KUPYURALAR.filter((n) => boshqa || ASOSIY.includes(n));
  const qatorlar = korinadi.map((n) => {
    const i = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 6, placeholder: '0', value: P.sonlar[n] ?? '',
      'aria-label': raqam(n) + ' so\'mlik — soni' });
    i.addEventListener('input', () => { P.sonlar[n] = i.value; yangila(); });
    qatorSum[n] = h('span', { class: 'pc-sum' });
    return h('label', { class: 'pc-qator' }, h('span', { class: 'pc-nom' }, raqam(n), h('span', { class: 'muted' }, ' ×')), i, qatorSum[n]);
  });
  // 12.12 audit: yuborishdan oldin — tekshirish oynasi (chekda nima chiqishi: har qator, jami, so'z bilan). Xato son (376 o'rniga 3760)
  // shu yerda ko'rinadi; «Tuzatish» — oyna yopiladi, yozilganlar joyida.
  tugma.addEventListener('click', () => {
    const x = yangila();
    if (tugma.disabled) return;
    const sonlar = Object.fromEntries(x.qatorlar.map((q) => [String(q.n), q.s]));
    sheet('Chekni tekshiring', (box, close) => {
      const oxato = h('div', { class: 'err', 'aria-live': 'polite' });
      const chiqar = h('button', { type: 'button', class: 'p', onclick: () => {
        chiqar.disabled = true;
        Promise.resolve(ctx.amalX((msg) => { oxato.textContent = msg; return true; }, 'pulChekYubor', fil, sonlar)).then((res) => {
          if (res == null) return;
          P.sonlar = {}; P.boshqa = false;
          close();
          ctx.toast('Chek yuborildi ✓ Kassa printeridan bir necha soniyada chiqadi');
          yukla(ctx, true);
        }).finally(() => { if (chiqar.isConnected) chiqar.disabled = false; });
      } }, 'Chiqarish');
      box.append(
        h('div', { class: 'pc-tek' }, ...x.qatorlar.map((q) => h('div', { class: 'pc-tek-q' },
          h('span', {}, raqam(q.n) + ' × ' + raqam(q.s)), h('b', {}, raqam(q.summa))))),
        h('div', { class: 'pc-tek-jami' }, h('span', { class: 'muted' }, 'Jami'), h('b', { class: 'big' }, raqam(x.jami) + ' so\'m'),
          h('span', { class: 'muted pc-soz' }, '(' + sonSoz(x.jami) + ')')),
        oxato, chiqar, h('button', { type: 'button', class: 's', onclick: close }, 'Tuzatish'));
    });
  });
  m.append(h('section', { class: 'card', 'aria-label': 'Kupyuralar' }, h('b', {}, 'Kupyuralar soni'), h('div', { class: 'pc-royxat' }, ...qatorlar),
    boshqa ? null : h('button', { type: 'button', class: 'link pc-boshqa', onclick: () => { P.boshqa = true; ctx.rerender(); } }, 'Boshqa kupyuralar')),
    h('section', { class: 'card pc-jami', 'aria-label': 'Jami' }, h('span', { class: 'muted' }, 'Jami'), jamiEl, sozEl, xatoEl, tugma,
      yordam('Chek kompyuterdagi Qarz daftar orqali Windows\'dagi asosiy printerdan (kassa printeri) chiqadi. Kompyuter o\'chiq bo\'lsa — chek 2 soat navbatda turadi, '
        + 'keyin «Chiqmadi» bo\'ladi va «Qayta yuborish» bilan qayta chiqarasiz. Hamyonlarga hech narsa yozilmaydi.', 'Qanday ishlaydi?')));
  yangila();

  // 4. Oxirgi cheklar
  if (j.cheklar.length) {
    // 12.12 audit: «✓ Chiqdi» — faqat kompyuter printerga yuborganini tasdiqlagach; olgan-u tasdiqlamagan — «Chiqmagan bo'lishi mumkin».
    const HOLAT = { navbatda: ['warn', 'Navbatda — kompyuter oladi…'], olinmoqda: ['warn', 'Kompyuter oldi — chiqarilmoqda…'], chiqdi: ['ok', '✓ Chiqdi'],
      tasdiqsiz: ['warn', 'Chiqmagan bo\'lishi mumkin — kompyuter tasdiqlamadi. Printerni tekshiring'], eskirdi: ['warn', 'Chiqmadi — kompyuter o\'chiq edi'], bekor: ['', 'Bekor qilingan'] };
    const amal = (nom, id, matn) => Promise.resolve(ctx.amal(nom, id)).then((res) => { if (res != null) { ctx.toast(matn); yukla(ctx, true); } });
    m.append(h('h2', { class: 'yb-s' }, 'Oxirgi cheklar'), h('section', { class: 'card pc-tarix' }, ...j.cheklar.map((c) => {
      const [cls, matn] = HOLAT[c.holat] || ['', c.holat];
      return h('div', { class: 'pc-chek' },
        h('div', { class: 'pc-chek-bosh' }, h('b', {}, raqam(c.jami) + ' so\'m'), h('span', { class: 'muted' }, vaqtMatn(c.yaratildi))),
        h('div', { class: 'pc-holat ' + cls }, matn + (c.holat === 'chiqdi' ? ' ' + vaqtMatn(c.chiqdi).slice(6) + (c.kompyuter ? ' · ' + c.kompyuter : '') : '')),
        c.holat === 'navbatda' ? h('button', { type: 'button', class: 's', onclick: () => amal('pulChekBekor', c.id, 'Bekor qilindi') }, 'Bekor qilish') : null,
        c.holat === 'chiqdi' || c.holat === 'eskirdi' || c.holat === 'tasdiqsiz' ? h('button', { type: 'button', class: 's', onclick: () => amal('pulChekQayta', c.id, 'Qayta yuborildi ✓') },
          c.holat === 'chiqdi' ? 'Yana chiqarish' : 'Qayta yuborish') : null);
    })));
  }
  kuzat(ctx, m);
}
