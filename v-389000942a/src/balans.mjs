// Filiallar balansi (02.12; egasi: «filial shuncha dori olib ketdi — ro'yxati bilan, shuncha pul topshirdi — balans beryaptimi?»;
// dori faqat Osnovnoy'dan keladi; topshirilgan pul = Osnovnoy'ga keltirilgan naqd + karta).
// 02.12 kech: egasi «judayam tushunarsiz» — sodda «A — hisob-kitob» ko'rinishi tanlandi: oy yorliqlari, summalar «mln» da,
// har filialda ustun bo'lib Olib ketdi → Qaytardi → Sof → Oson'da sotdi → Bizga topshirdi → bitta katta «Topshirmagan».
// Server: 20261202040000_filial_balans (ilova.filial_balans, filial_balans_hujjatlar). Faqat direktor, faqat serverda.
import * as H from './hisob.mjs';
import { h, pills, sheet, yordam } from './ui.mjs';

const OYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const oyNomi = (kun) => OYLAR[Number(String(kun).slice(5, 7)) - 1] || '';
// Oyning birinchi kunlarida joriy oyda ma'lumot kam — o'tgan oy ochiladi.
const boshDavr = (bugun = H.kunKey(Date.now())) => (Number(bugun.slice(8, 10)) <= 5 ? 'otgan' : 'oy');
const BB = () => ({ davr: boshDavr(), j: null, kalit: '', vaqt: 0, yuklanmoqda: null, xato: null, xatoKalit: '' });
const B = BB();
export function balansUnut() { Object.assign(B, BB()); }
const som = (n) => H.som(Math.round(Number(n) || 0));
const kunMatn = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(8, 10) + '.' + d.slice(5, 7) : '');
const n = (x) => Number(x) || 0;
// Qisqa summa: 1 mln va undan katta — «55,8 mln», kichigi — «400 000 so'm».
export function mln(x) {
  const v = Math.round(n(x)), a = Math.abs(v);
  if (a < 1e6) return H.som(v);
  const m = Math.round(a / 1e5) / 10;   // audit: 999 950 000 → «1,0 mlrd» («1000,0 mln» emas)
  if (m >= 1000) return (v < 0 ? '−' : '') + (Math.round(a / 1e8) / 10).toFixed(1).replace('.', ',') + ' mlrd';
  return (v < 0 ? '−' : '') + m.toFixed(1).replace('.', ',') + ' mln';
}
// Pul farqi chegarasi (server haftalik ogohlantirishi bilan bir xil): 500 000 so'm yoki Oson sotuvining 3% i — kattasi.
export const farqChegara = (oson) => Math.max(500000, n(oson) * 0.03);

// Davr → [dan, gacha] (YYYY-MM-DD, Toshkent kuni).
export function davrKunlar(davr, bugun = H.kunKey(Date.now())) {
  if (davr === 'oy') return [bugun.slice(0, 8) + '01', bugun];
  if (davr === 'otgan') {
    const boshi = bugun.slice(0, 8) + '01', oxiri = H.kunQosh(boshi, -1);
    return [oxiri.slice(0, 8) + '01', oxiri];
  }
  return [H.kunQosh(bugun, davr === '30' ? -29 : -6), bugun];
}

function yukla(ctx, chiz, majbur = false) {
  const [dan, gacha] = davrKunlar(B.davr), kalit = dan + '|' + gacha;
  if (B.yuklanmoqda) return;
  if (!majbur && ((B.kalit === kalit && B.j) || B.xatoKalit === kalit) && Date.now() - B.vaqt < 60000) return;
  B.yuklanmoqda = Promise.resolve().then(() => ctx.oqi('filialBalans', dan, gacha))
    .then((j) => { if (!j || !Array.isArray(j.filiallar)) throw new Error('Server javobi tushunarsiz'); B.j = j; B.kalit = kalit; B.xato = null; B.xatoKalit = ''; })
    .catch((e) => { B.xato = (e && e.message) || 'Ma\'lumot olinmadi'; B.xatoKalit = kalit; })
    .finally(() => { B.vaqt = Date.now(); B.yuklanmoqda = null; chiz(); });
}

// Bitta filial uchun hisob (sof — test): olib ketdi, qaytardi, sof, oson, topshirdi, pulFarq, daraja ('kam' | 'ogoh' | 'mos' | 'yoq').
export function filialHisob(f) {
  const keldi = n(f.keldi && f.keldi.summa), ketdi = n(f.ketdi && f.ketdi.summa);
  const oson = n(f.oson && f.oson.naqd) + n(f.oson && f.oson.karta);
  const topshirdi = n(f.topshirdi && f.topshirdi.naqd) + n(f.topshirdi && f.topshirdi.karta);
  const pulFarq = oson - topshirdi;
  const cheg = farqChegara(oson);
  const daraja = !oson && !topshirdi ? 'yoq' : pulFarq > cheg ? 'kam' : -pulFarq > cheg ? 'ogoh' : 'mos';
  return { keldi, ketdi, sof: keldi - ketdi, oson, topshirdi, pulFarq, cheg, daraja };
}

const satr = (nom, qiymat, cls) => h('div', { class: 'fb-s' + (cls ? ' ' + cls : '') }, h('span', {}, nom), h('b', {}, qiymat));

function filialKarta(ctx, f, dan, gacha) {
  const x = filialHisob(f), sv = f.savdo || {};
  const [cls, nom, qiymat] = {
    kam: ['kam', 'Topshirmagan', mln(x.pulFarq)],
    ogoh: ['ogoh', 'Ortiq topshirgan', mln(-x.pulFarq)],
    mos: ['mos', '✓ Hisob to\'g\'ri', x.pulFarq ? 'farq ' + mln(Math.abs(x.pulFarq)) : ''],
    yoq: ['yoq', 'Bu oyda savdo yo\'q', ''],
  }[x.daraja];
  return h('div', { class: 'fb-karta' },
    h('h3', { class: 'fb-nom' }, f.nom),
    h('button', { type: 'button', class: 'fb-s fb-ochar', 'aria-label': 'Olib ketdi ' + mln(x.keldi) + ' — dorilar ro\'yxati', onclick: () => hujjatlarSheet(ctx, f, dan, gacha) },
      h('span', {}, 'Olib ketdi'), h('b', {}, mln(x.keldi) + ' ›')),
    x.ketdi ? satr('Qaytardi', '− ' + mln(x.ketdi)) : null,
    x.ketdi ? satr('Sof olib ketdi', mln(x.sof), 'fb-jami') : null,
    satr('Oson\'da sotdi', mln(x.oson), 'fb-bolak'),
    satr('Bizga topshirdi', mln(x.topshirdi)),
    h('div', { class: 'fb-natija ' + cls, role: 'status' }, h('span', {}, nom), qiymat ? h('b', {}, qiymat) : null),
    sv.kiritilmagan ? h('div', { class: 'fb-izoh ogoh' }, '⚠ ' + sv.kiritilmagan + ' kunlik savdo hali kiritilmagan'
      + (sv.oxirgi ? ' (oxirgisi — ' + kunMatn(sv.oxirgi) + ')' : '') + '. Kiritsangiz, bu raqam kamayadi: Daftar → o\'sha kun → «+ Savdo kiritish».') : null,
    n(sv.kutilmoqda) ? h('div', { class: 'fb-izoh' }, 'Yana ' + mln(sv.kutilmoqda) + ' naqd qabul qilinishi kutilmoqda.') : null);
}

function hujjatlarSheet(ctx, f, dan, gacha) {
  sheet(f.nom + ' — olib ketgan dorilar', (box) => {
    const joy = h('div', { class: 'fb-hujjatlar', 'aria-live': 'polite' }, h('div', { class: 'muted' }, 'Yuklanmoqda…'));
    box.append(h('p', { class: 'muted', style: 'margin:0' }, kunMatn(dan) + '–' + kunMatn(gacha) + ' · narx — Oson sotuv narxi (1 quti)'), joy);
    Promise.resolve().then(() => ctx.oqi('filialBalansHujjatlar', f.id, dan, gacha)).then((list) => {
      joy.textContent = '';
      if (!Array.isArray(list) || !list.length) { joy.append(h('div', { class: 'muted' }, 'Bu davrda hujjat yo\'q.')); return; }
      list.forEach((d) => joy.append(h('details', { class: 'fb-hujjat' + (d.yonalish === 'ketdi' ? ' ketdi' : '') },
        h('summary', {}, h('span', { class: 'fb-h-s' }, (d.yonalish === 'ketdi' ? '↩ ' : '') + kunMatn(d.sana) + (d.raqam != null ? ' · №' + d.raqam : '')
          + (d.yonalish === 'ketdi' ? ' · ' + ({ chiqarish: 'hisobdan chiqarildi', qaytarish: 'firmaga qaytarildi' }[d.tur] || 'qaytardi') : '')),
        h('b', {}, (d.yonalish === 'ketdi' ? '− ' : '') + som(d.summa))),
        h('div', { class: 'fb-h-ich' },
          d.boshqa ? h('div', { class: 'muted' }, (d.yonalish === 'ketdi' ? 'Qayerga: ' : 'Qayerdan: '), h('span', { 'data-asl': '' }, d.boshqa)) : null,
          ...(Array.isArray(d.qatorlar) ? d.qatorlar : []).map((q) => h('div', { class: 'fb-h-q' },
            h('span', { 'data-asl': '' }, q.n), h('span', { class: 'fb-h-son' }, String(n(q.s)).replace('.', ',') + ' × ' + (q.narx ? som(q.narx) : 'narx yo\'q')))),
          h('div', { class: 'fb-h-q fb-h-jami' }, h('span', {}, 'Jami'), h('b', {}, som(d.summa)))))));
    }, (e) => { joy.textContent = ''; joy.append(h('div', { class: 'msg warn' }, 'Yuklab bo\'lmadi: ' + ((e && e.message) || 'internet'))); });
  }, { fokus: false });
}

export function balansView(m, ctx) {
  const chiz = () => ctx.rerender();
  if (!ctx.server) { m.append(h('div', { class: 'card muted' }, 'Filiallar balansi faqat Telegram ilovasida (serverda) ishlaydi.')); return; }
  yukla(ctx, chiz);
  const bugun = H.kunKey(Date.now()), [dan, gacha] = davrKunlar(B.davr), kalit = dan + '|' + gacha;
  m.append(h('div', { class: 'muted' }, 'Filial qancha dori olib ketdi, qanchasini sotdi va bizga qancha pul topshirdi.'));
  m.append(pills([['otgan', oyNomi(davrKunlar('otgan', bugun)[0])], ['oy', oyNomi(bugun)]], B.davr,
    (v) => { B.davr = v; yukla(ctx, chiz, true); chiz(); }, 'Oy'));
  if (!B.j || B.kalit !== kalit) {
    m.append(B.xatoKalit === kalit ? h('div', { class: 'card' }, h('div', { class: 'muted' }, B.xato),
      h('button', { class: 's', onclick: () => { B.xatoKalit = ''; yukla(ctx, chiz, true); chiz(); } }, 'Qayta urinish'))
      : h('div', { class: 'card muted', role: 'status' }, 'Hisoblanmoqda…'));
    return;
  }
  const j = B.j;
  if (j.osonBoshi && j.dan < j.osonBoshi) m.append(h('div', { class: 'msg warn fb-davr-ogoh' },
    'Oson kassasi ' + kunMatn(j.osonBoshi) + ' dan beri o\'qiladi — undan oldingi kunlar hisobga kirmagan.'));
  if (!j.filiallar.length) { m.append(h('div', { class: 'card muted' }, 'Asosiy filialdan boshqa filial yo\'q.')); return; }
  j.filiallar.forEach((f) => m.append(filialKarta(ctx, f, j.dan, j.gacha)));
  m.append(yordam('«Olib ketdi» — Oson\'dagi ko\'chirish hujjatlari (Osnovnoy → filial), Oson sotuv narxida; bosilsa — dorilar ro\'yxati. '
    + '«Qaytardi» — filialdan qaytgan yoki hisobdan chiqarilgan dori. «Oson\'da sotdi» — filial kassasi (naqd + karta). '
    + '«Bizga topshirdi» — Osnovnoy\'ga qabul qilingan naqd va karta. «Topshirmagan» = sotdi − topshirdi; 500 000 so\'mdan '
    + '(yoki sotuvning 3% idan) kichik farq «to\'g\'ri» hisoblanadi. Har dushanba katta farq bo\'lsa Telegram\'ga xabar keladi.'));
}
