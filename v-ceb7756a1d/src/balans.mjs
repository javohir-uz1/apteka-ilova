// Filiallar balansi (02.12; egasi: «filial shuncha dori olib ketdi — ro'yxati bilan, shuncha pul topshirdi — balans beryaptimi?»;
// tanlagan «B — to'liq» variant; dori faqat Osnovnoy'dan keladi; topshirilgan pul = Osnovnoy'ga keltirilgan naqd + karta).
// Server: 20261202040000_filial_balans (ilova.filial_balans, filial_balans_hujjatlar). Faqat direktor, faqat serverda.
// Har filial kartasi: Osnovnoy'dan kelgan dori (ro'yxati ›), qaytgan/ketgan, Oson bo'yicha sotgan, topshirgan pul → PUL FARQI;
// qoldiq surati bor bo'lsa — qoldiq o'sishi va DORI FARQI. Ma'lumot boshlanishidan oldingi davr — ogohlantirish.
import * as H from './hisob.mjs';
import { h, pills, sheet, yordam } from './ui.mjs';

const BB = () => ({ davr: 'hafta', j: null, kalit: '', vaqt: 0, yuklanmoqda: null, xato: null, xatoKalit: '' });
const B = BB();
export function balansUnut() { Object.assign(B, BB()); }
const DAVRLAR = [['hafta', '7 kun'], ['oy', 'Bu oy'], ['otgan', 'O\'tgan oy'], ['30', '30 kun']];
const som = (n) => H.som(Math.round(Number(n) || 0));
const kunMatn = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(8, 10) + '.' + d.slice(5, 7) : '');
// Pul farqi chegarasi (server haftalik ogohlantirishi bilan bir xil): 500 000 so'm yoki Oson sotuvining 3% i — kattasi.
export const farqChegara = (oson) => Math.max(500000, (Number(oson) || 0) * 0.03);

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

// Bitta filial uchun hisob (sof — test): oson, topshirdi, pulFarq, daraja ('kam' | 'ogoh' | 'mos'), qoldiq o'sishi, dori farqi.
export function filialHisob(f) {
  const n = (x) => Number(x) || 0;
  const oson = n(f.oson && f.oson.naqd) + n(f.oson && f.oson.karta);
  const topshirdi = n(f.topshirdi && f.topshirdi.naqd) + n(f.topshirdi && f.topshirdi.karta);
  const pulFarq = oson - topshirdi;
  const cheg = farqChegara(oson);
  const daraja = !oson && !topshirdi ? 'yoq' : pulFarq > cheg ? 'kam' : Math.abs(pulFarq) > cheg ? 'ogoh' : 'mos';
  const osish = f.boshi && f.oxiri && f.boshi.kun < f.oxiri.kun ? n(f.oxiri.summa) - n(f.boshi.summa) : null;
  const doriFarq = f.doriFarq == null ? null : n(f.doriFarq);
  return { oson, topshirdi, pulFarq, cheg, daraja, osish, doriFarq };
}

const qator = (chap, ong, izoh, cls) => h('div', { class: 'fb-q' + (cls ? ' ' + cls : '') },
  h('div', { class: 'fb-q-b' }, h('span', {}, chap), h('b', {}, ong)), izoh ? h('div', { class: 'fb-q-iz' }, izoh) : null);

function filialKarta(ctx, f, dan, gacha) {
  const x = filialHisob(f);
  const keldi = f.keldi || {}, ketdi = f.ketdi || {}, tp = f.topshirdi || {}, os = f.oson || {}, sv = f.savdo || {};
  const farqMatn = x.daraja === 'yoq' ? 'Bu davrda savdo yo\'q'
    : x.pulFarq > 0 ? som(x.pulFarq) + ' kam topshirilgan' : x.pulFarq < 0 ? som(-x.pulFarq) + ' ortiq topshirilgan' : 'Teng';
  const ochiqIz = Number(os.ochiq) > 0 ? 'Oson\'da ' + os.ochiq + ' ta smena hali ochiq — uning savdosi yopilgan kunga yoziladi' : null;
  return h('div', { class: 'fb-karta' },
    h('div', { class: 'fb-bosh' }, h('h3', {}, f.nom), h('span', { class: 'fb-holat ' + x.daraja }, { kam: '⚠ Pul kam', ogoh: 'Farq bor', mos: '✓ Mos', yoq: '—' }[x.daraja])),
    h('div', { class: 'fb-guruh' },
      h('button', { type: 'button', class: 'fb-q fb-ochar', 'aria-label': 'Osnovnoy\'dan kelgan dorilar ro\'yxati', onclick: () => hujjatlarSheet(ctx, f, dan, gacha) },
        h('div', { class: 'fb-q-b' }, h('span', {}, 'Osnovnoy\'dan kelgan dori'), h('b', {}, som(keldi.summa) + ' ›')),
        h('div', { class: 'fb-q-iz' }, (Number(keldi.hujjat) || 0) + ' ta hujjat · sotuv narxida (kirim narxida ' + som(keldi.kirim) + ')'
          + (Number(keldi.narxsiz) ? ' · ' + keldi.narxsiz + ' qatorda narx topilmadi' : ''))),
      Number(ketdi.summa) ? qator('Qaytarilgan / boshqa joyga ketgan', '− ' + som(ketdi.summa), (Number(ketdi.hujjat) || 0) + ' ta hujjat') : null),
    h('div', { class: 'fb-guruh' },
      qator('Oson bo\'yicha sotgan', som(x.oson), 'naqd ' + som(os.naqd) + ' · karta ' + som(os.karta)),
      qator('Topshirgan pul', som(x.topshirdi), 'naqd (Osnovnoy\'ga keltirilgan) ' + som(tp.naqd) + ' · karta ' + som(tp.karta)),
      h('div', { class: 'fb-farq ' + x.daraja, role: 'status' }, h('span', {}, 'Pul farqi'), h('b', {}, farqMatn)),
      // Audit: «topshirgan» — kiritilgan / qabul qilingan savdodan: kiritilmagan kun va qabul kutilayotgan naqd ham «kam» bo'lib
      // chiqadi — sabablari alohida aytiladi.
      sv.kiritilmagan ? h('div', { class: 'msg warn fb-sabab' }, sv.kiritilmagan + ' kunda Oson\'da savdo bor, lekin bizda savdo kiritilmagan'
        + (sv.oxirgi ? ' (oxirgi kiritilgani — ' + kunMatn(sv.oxirgi) + ')' : '') + '. Daftar → o\'sha kun → «+ Savdo kiritish».') : null,
      Number(sv.kutilmoqda) ? h('div', { class: 'muted fb-iz' }, 'Yana ' + som(sv.kutilmoqda) + ' naqd — qabul qilinishi kutilmoqda (topshirilganga hali kirmagan).') : null,
      x.daraja === 'kam' && !sv.kiritilmagan ? h('div', { class: 'muted fb-iz' }, 'Kunma-kun solishtirish — Pul → «Kassa ↔ Oson».') : null,
      ochiqIz ? h('div', { class: 'muted fb-iz' }, ochiqIz) : null),
    h('div', { class: 'fb-guruh' },
      f.boshi || f.oxiri ? qator('Filial qoldig\'i (sotuv narxida)', f.oxiri ? som(f.oxiri.summa) : '—',
        (f.boshi ? kunMatn(f.boshi.kun) + ': ' + som(f.boshi.summa) : 'davr boshidagi surat yo\'q') + (f.oxiri ? ' → ' + kunMatn(f.oxiri.kun) : '')
          + (x.osish != null ? ' · ' + (x.osish >= 0 ? 'o\'sdi ' : 'kamaydi ') + som(Math.abs(x.osish)) : '')) : null,
      x.doriFarq != null ? h('div', { class: 'fb-farq ' + (x.doriFarq > farqChegara(keldi.summa) ? 'kam' : 'mos') },
        h('span', {}, 'Dori farqi'), h('b', {}, x.doriFarq > 0 ? som(x.doriFarq) + ' dori hisobsiz' : x.doriFarq < 0 ? som(-x.doriFarq) + ' ortiq' : 'Teng'))
        : h('div', { class: 'muted fb-iz' }, 'Dori farqi — davr boshi va oxirida filial qoldig\'i surati bo\'lganda hisoblanadi (surat har kuni olinadi).')));
}

function hujjatlarSheet(ctx, f, dan, gacha) {
  sheet(f.nom + ' — dorilar', (box) => {
    const joy = h('div', { class: 'fb-hujjatlar', 'aria-live': 'polite' }, h('div', { class: 'muted' }, 'Yuklanmoqda…'));
    box.append(h('p', { class: 'muted', style: 'margin:0' }, kunMatn(dan) + '–' + kunMatn(gacha) + ' · narx — hujjat ko\'rilgan paytdagi Oson sotuv narxi (1 quti)'), joy);
    Promise.resolve().then(() => ctx.oqi('filialBalansHujjatlar', f.id, dan, gacha)).then((list) => {
      joy.textContent = '';
      if (!Array.isArray(list) || !list.length) { joy.append(h('div', { class: 'muted' }, 'Bu davrda hujjat yo\'q.')); return; }
      list.forEach((d) => joy.append(h('details', { class: 'fb-hujjat' + (d.yonalish === 'ketdi' ? ' ketdi' : '') },
        h('summary', {}, h('span', { class: 'fb-h-s' }, (d.yonalish === 'ketdi' ? '↩ ' : '') + kunMatn(d.sana) + (d.raqam != null ? ' · №' + d.raqam : '')
          + (d.yonalish === 'ketdi' ? ' · ' + ({ chiqarish: 'hisobdan chiqarildi', qaytarish: 'firmaga qaytarildi' }[d.tur] || 'ketdi') : '')),
        h('b', {}, (d.yonalish === 'ketdi' ? '− ' : '') + som(d.summa))),
        h('div', { class: 'fb-h-ich' },
          d.boshqa ? h('div', { class: 'muted' }, (d.yonalish === 'ketdi' ? 'Qayerga: ' : 'Qayerdan: '), h('span', { 'data-asl': '' }, d.boshqa)) : null,
          ...(Array.isArray(d.qatorlar) ? d.qatorlar : []).map((q) => h('div', { class: 'fb-h-q' },
            h('span', { 'data-asl': '' }, q.n), h('span', { class: 'fb-h-son' }, String(Number(q.s) || 0).replace('.', ',') + ' × ' + (q.narx ? som(q.narx) : 'narx yo\'q')))),
          h('div', { class: 'fb-h-q fb-h-jami' }, h('span', {}, 'Jami'), h('b', {}, som(d.summa)))))));
    }, (e) => { joy.textContent = ''; joy.append(h('div', { class: 'msg warn' }, 'Yuklab bo\'lmadi: ' + ((e && e.message) || 'internet'))); });
  }, { fokus: false });
}

export function balansView(m, ctx) {
  const chiz = () => ctx.rerender();
  if (!ctx.server) { m.append(h('div', { class: 'card muted' }, 'Filiallar balansi faqat Telegram ilovasida (serverda) ishlaydi.')); return; }
  yukla(ctx, chiz);
  const [dan, gacha] = davrKunlar(B.davr), kalit = dan + '|' + gacha;
  m.append(h('div', { class: 'muted' }, 'Har filial: Osnovnoy\'dan qancha dori oldi, Oson bo\'yicha qancha sotdi va qancha pul topshirdi.'));
  m.append(pills(DAVRLAR, B.davr, (v) => { B.davr = v; yukla(ctx, chiz, true); chiz(); }, 'Davr'));
  if (!B.j || B.kalit !== kalit) {
    m.append(B.xatoKalit === kalit ? h('div', { class: 'card' }, h('div', { class: 'muted' }, B.xato),
      h('button', { class: 's', onclick: () => { B.xatoKalit = ''; yukla(ctx, chiz, true); chiz(); } }, 'Qayta urinish'))
      : h('div', { class: 'card muted', role: 'status' }, 'Hisoblanmoqda…'));
    return;
  }
  const j = B.j;
  m.append(h('div', { class: 'fb-davr' }, h('b', {}, kunMatn(j.dan) + ' – ' + kunMatn(j.gacha)),
    h('button', { type: 'button', class: 's', onclick: () => { yukla(ctx, chiz, true); chiz(); } }, B.yuklanmoqda ? 'Yangilanmoqda…' : 'Yangilash')));
  const ogoh = [];
  if (j.osonBoshi && j.dan < j.osonBoshi) ogoh.push('Oson kassasi ' + kunMatn(j.osonBoshi) + ' dan beri o\'qiladi — undan oldingi sotuv hisobga kirmagan.');
  if (j.hujjatBoshi && j.dan < j.hujjatBoshi) ogoh.push('Ko\'chirish hujjatlari ' + kunMatn(j.hujjatBoshi) + ' dan beri saqlangan.');
  if (ogoh.length) m.append(h('div', { class: 'msg warn fb-davr-ogoh' }, ogoh.join(' ')));
  if (!j.filiallar.length) { m.append(h('div', { class: 'card muted' }, 'Asosiy filialdan boshqa filial yo\'q.')); return; }
  j.filiallar.forEach((f) => m.append(filialKarta(ctx, f, j.dan, j.gacha)));
  m.append(yordam('«Kelgan dori» — Oson\'dagi ko\'chirish hujjatlari (faollashtirilgan), hujjat ko\'rilgan paytdagi Oson sotuv narxida. '
    + '«Oson bo\'yicha sotgan» — shu kunlarda yopilgan Oson kassa smenalari (naqd + karta). «Topshirgan pul» — filial savdosidan Osnovnoy\'ga '
    + 'qabul qilingan naqd va karta (bankka). Pul farqi 500 000 so\'m yoki sotuvning 3% idan katta bo\'lsa — «⚠ Pul kam»; har dushanba o\'tgan hafta '
    + 'bo\'yicha shunday farq bo\'lsa Telegram\'ga xabar keladi. «Dori farqi» = kelgan − ketgan − qoldiq o\'sishi − sotilgan: musbat bo\'lsa — '
    + 'dori sotuvsiz kamaygan (yo\'qolgan, hisobsiz sotilgan yoki narxi boshqa). Filial qoldig\'i surati har kuni avtomatik olinadi.'));
}
