// Oson bo'yicha hisobdan chiqarilganlar (02.12 kech; egasi: «hisobdan chiqarilgan dorilarni aniqlay olamizmi — qancha, qachon»).
// Server: 20261202060000_chiqarish_oson (ilova.chiqarish_oson) — Oson «Списание» hujjatlarining narxli arxivi. Faqat direktor, serverda.
// Ko'rinish (Filiallar balansi «A» uslubida): oy yorliqlari, bitta katta jami (mln), filiallar bo'yicha, shubhali (son xato
// kiritilganga o'xshash) va faollashtirilmagan hujjatlar alohida — jamiga kirmaydi, hujjatlar ro'yxati (bosilsa — dorilar).
import * as H from './hisob.mjs';
import { h, kartaSarlavha, pills, yordam } from './ui.mjs';
import { mln } from './balans.mjs';

const OYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const kunMatn = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(8, 10) + '.' + d.slice(5, 7) : '');
const n = (x) => Number(x) || 0;
const soniMatn = (x) => String(Math.round(n(x) * 10) / 10).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// Oxirgi 3 oy: [kalit 'YYYY-MM', nomi, dan, gacha] — eng yangisi oxirida.
export function oylar(bugun = H.kunKey(Date.now())) {
  const r = [];
  let boshi = bugun.slice(0, 8) + '01';
  for (let i = 0; i < 3; i++) {
    const oxiri = i === 0 ? bugun : H.kunQosh(H.kunQosh(boshi, 40).slice(0, 8) + '01', -1);
    r.unshift([boshi.slice(0, 7), OYLAR[Number(boshi.slice(5, 7)) - 1], boshi, oxiri]);
    boshi = H.kunQosh(boshi, -1).slice(0, 8) + '01';
  }
  return r;
}

// Hujjatlardan jamlar (sof — test): faqat faollashtirilgan; shubhali qatorlar — alohida.
export function jamla(hujjatlar) {
  const faol = (hujjatlar || []).filter((d) => d && d.faol);
  const j = { summa: 0, kirim: 0, soni: 0, hujjat: faol.length, narxsiz: 0, filiallar: [], shubhali: [], qoralama: (hujjatlar || []).filter((d) => d && !d.faol) };
  const fm = new Map();
  faol.forEach((d) => {
    const qs = Array.isArray(d.qatorlar) ? d.qatorlar : [];
    qs.forEach((q) => { if (q.shubhali) j.shubhali.push({ d, q }); else j.soni += n(q.s); });
    if (qs.length && qs.every((q) => q.shubhali)) { j.hujjat -= 1; return; }   // butunlay shubhali hujjat — sanalmaydi
    j.summa += n(d.summa); j.kirim += n(d.kirim); j.narxsiz += n(d.narxsiz);
    // Audit: filial id bo'yicha (nomi bir xil ikki filial qo'shilib ketmasin; bog'lanmagan — Oson nomi bilan).
    const kal = d.filialId || 'nom:' + (d.filial || '—');
    const f = fm.get(kal) || { nom: d.filial || '—', summa: 0, hujjat: 0 };
    f.summa += n(d.summa); f.hujjat += 1; fm.set(kal, f);
  });
  j.filiallar = [...fm.values()].sort((a, b) => b.summa - a.summa);
  return j;
}

const OB = () => ({ oy: null, j: null, kalit: '', vaqt: 0, yuklanmoqda: null, xato: null, xatoKalit: '' });
const O = OB();
export function chiqarishOsonUnut() { Object.assign(O, OB()); }

function yukla(ctx, chiz, oy, majbur = false) {
  const kalit = oy[2] + '|' + oy[3];
  if (O.yuklanmoqda) return;
  if (!majbur && ((O.kalit === kalit && O.j) || O.xatoKalit === kalit) && Date.now() - O.vaqt < 60000) return;
  O.yuklanmoqda = Promise.resolve().then(() => ctx.oqi('chiqarishOson', oy[2], oy[3]))
    .then((j) => { if (!j || !Array.isArray(j.hujjatlar)) throw new Error('Server javobi tushunarsiz'); O.j = j; O.kalit = kalit; O.xato = null; O.xatoKalit = ''; })
    .catch((e) => { O.xato = (e && e.message) || 'Ma\'lumot olinmadi'; O.xatoKalit = kalit; })
    .finally(() => { O.vaqt = Date.now(); O.yuklanmoqda = null; chiz(); });
}

function hujjatEl(d) {
  const q = Array.isArray(d.qatorlar) ? d.qatorlar : [];
  const dona = q.reduce((a, x) => a + n(x.s), 0);
  return h('details', { class: 'co-hujjat' + (d.faol ? '' : ' qoralama') },
    h('summary', {},
      h('span', { class: 'co-h-s' }, h('b', {}, kunMatn(d.sana) + (d.raqam != null ? ' · №' + d.raqam : '')),
        h('span', { class: 'muted' }, (d.filial || '—') + ' · ' + q.length + ' xil, ' + soniMatn(dona) + ' dona'
          + (d.faol ? '' : ' · faollashtirilmagan') + (n(d.shubhali) ? ' · ⚠ shubhali' : '') + (n(d.narxsiz) ? ' · ' + d.narxsiz + ' tasi narxsiz' : ''))),
      h('b', {}, d.faol && (n(d.summa) || !n(d.shubhali)) ? mln(d.summa) : '—')),
    h('div', { class: 'co-h-ich' },
      d.tarkibYoq || !q.length ? h('div', { class: 'muted' }, 'Hujjat tarkibi Oson\'dan o\'qilmagan.') : '',
      ...q.map((x) => h('div', { class: 'co-q' + (x.shubhali ? ' shubhali' : '') },
        h('span', { 'data-asl': '' }, (x.shubhali ? '⚠ ' : '') + (x.n || '?')),
        h('span', { class: 'co-q-son' }, soniMatn(x.s) + ' × ' + (x.narx ? H.som(x.narx) : 'narx yo\'q')))),
      d.faol ? h('div', { class: 'co-q co-jami' }, h('span', {}, 'Jami'), h('b', {}, H.som(n(d.summa)))) : '',
      d.faol ? h('div', { class: 'co-q muted' }, h('span', {}, 'Kirim narxida'), h('span', {}, H.som(n(d.kirim)))) : ''));
}

export function chiqarishOsonView(m, ctx) {
  const chiz = () => ctx.rerender();
  const OY = oylar();
  if (!O.oy || !OY.some((o) => o[0] === O.oy)) O.oy = OY[Number(H.kunKey(Date.now()).slice(8, 10)) <= 5 ? 1 : 2][0];
  const oy = OY.find((o) => o[0] === O.oy);
  yukla(ctx, chiz, oy);
  m.append(h('div', { class: 'muted' }, 'Oson\'da qilingan «Списание» hujjatlari: qachon, qaysi filialda, qaysi dori va qancha summaga.'),
    pills(OY.map((o) => [o[0], o[1]]), O.oy, (v) => { O.oy = v; chiz(); }, 'Oy'));
  const kalit = oy[2] + '|' + oy[3];
  if (!O.j || O.kalit !== kalit) {
    m.append(O.xatoKalit === kalit ? h('div', { class: 'card' }, h('div', { class: 'muted' }, O.xato),
      h('button', { class: 's', onclick: () => { O.xatoKalit = ''; yukla(ctx, chiz, oy, true); chiz(); } }, 'Qayta urinish'))
      : h('div', { class: 'card muted', role: 'status' }, 'Yuklanmoqda…'));
    return;
  }
  const j = O.j, x = jamla(j.hujjatlar);
  if (j.boshi && j.dan < j.boshi) m.append(h('div', { class: 'msg warn co-ogoh' }, 'Oson hujjatlari ' + kunMatn(j.boshi) + ' dan beri saqlanadi — undan oldingisi bu yerda yo\'q.'));
  m.append(h('div', { class: 'card co-jami-k' },
    h('span', { class: 'muted' }, oy[1] + ' oyida hisobdan chiqarilgan'),
    h('b', { class: 'co-katta' }, x.hujjat ? mln(x.summa) : '0'),
    h('span', { class: 'muted' }, x.hujjat ? x.hujjat + ' ta hujjat · ' + soniMatn(x.soni) + ' dona · kirim narxida ' + mln(x.kirim)
      : j.hujjatlar.length ? 'Jamiga kiradigan hujjat yo\'q — pastdagi ogohlantirishga qarang' : 'Bu oyda Oson\'da hisobdan chiqarish yo\'q'),
    x.narxsiz ? h('span', { class: 'co-narxsiz' }, x.narxsiz + ' ta dorining narxi topilmadi — jamiga 0 bo\'lib kirdi') : ''));
  if (x.filiallar.length > 1) {
    const k = h('section', { class: 'card list' }, kartaSarlavha('Filiallar bo\'yicha'));
    x.filiallar.forEach((f) => k.append(h('div', { class: 'line' }, h('span', {}, f.nom + ' · ' + f.hujjat + ' ta'), h('b', {}, mln(f.summa)))));
    m.append(k);
  }
  if (x.shubhali.length) {
    m.append(h('div', { class: 'msg warn co-shubhali' },
      h('b', {}, '⚠ Son xato kiritilganga o\'xshaydi — jamiga kiritilmadi. Oson\'da tekshiring:'),
      ...x.shubhali.map(({ d, q }) => h('div', {}, '№' + (d.raqam != null ? d.raqam : '?') + ' · ' + kunMatn(d.sana) + ' · ' + (d.filial || '—') + ' — ',
        h('span', { 'data-asl': '' }, q.n || '?'), ' — ' + soniMatn(q.s) + ' dona' + (q.narx ? ' (' + mln(n(q.s) * n(q.narx)) + ')' : '')))));
  }
  if (x.qoralama.length) {
    m.append(h('div', { class: 'msg info co-qoralama' }, 'Oson\'da faollashtirilmagan (jamiga kirmaydi): '
      + x.qoralama.map((d) => '№' + (d.raqam != null ? d.raqam : '?') + ' ' + kunMatn(d.sana) + ' (' + (d.filial || '—') + ')').join(', ') + '.'));
  }
  if (j.hujjatlar.length) {
    const r = h('section', { class: 'card co-royxat' }, kartaSarlavha('Hujjatlar (' + j.hujjatlar.length + ')'));
    j.hujjatlar.forEach((d) => r.append(hujjatEl(d)));
    m.append(r);
  }
  m.append(yordam('Summa — taxminiy: Oson\'dagi sotuv narxi (kirim narxi alohida), hujjat birinchi ko\'rilgan paytdagi narx. '
    + 'Bitta dori 500 donadan ko\'p yoki 50 mln so\'mdan qimmat bo\'lsa — «shubhali», jamiga kirmaydi. Faollashtirilmagan (qoralama) hujjat ham jamiga kirmaydi. '
    + 'Oson chiqarish sababini bermaydi — sababi bilan yozish «Ilovada yozilgan» bo\'limida. Hujjatlar bizda 3 yil saqlanadi.'));
}
