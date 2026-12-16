// Pul topshirish cheki (12.12, egasi: «qo'lda yozilganini kassa chekida chiqarishimiz kerak mini app orqali buyruq berib»).
// Umumiy qism: kupyuralar, jami, summa so'z bilan (o'zbekcha kirill — qo'lda yozilgan varaqdagidek: «Олти миллион уч юз қирқ минг»),
// chek ko'rinishi (DOM). Mini App (pul-chek.mjs) va kompyuterdagi Qarz daftar (daftar.mjs) ishlatadi. Server: 20261212020000_pul_chek.
export const KUPYURALAR = [200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200];

const BIR = ['', 'бир', 'икки', 'уч', 'тўрт', 'беш', 'олти', 'етти', 'саккиз', 'тўққиз'];
const ON = ['', 'ўн', 'йигирма', 'ўттиз', 'қирқ', 'эллик', 'олтмиш', 'етмиш', 'саксон', 'тўқсон'];
const GURUH = ['', 'минг', 'миллион', 'миллиард'];

function uchlik(n) {
  const y = Math.floor(n / 100), o = Math.floor((n % 100) / 10), b = n % 10;
  return [y ? BIR[y] + ' юз' : '', ON[o], BIR[b]].filter(Boolean).join(' ');
}

// 6340000 → «Олти миллион уч юз қирқ минг». 0 → «Нол». Butun so'm, 999 mlrd gacha.
export function sonSoz(son) {
  let n = Math.floor(Math.abs(Number(son) || 0));
  if (!n) return 'Нол';
  const qism = [];
  for (let i = 0; n > 0 && i < GURUH.length; i++, n = Math.floor(n / 1000)) {
    const u = n % 1000;
    if (u) qism.unshift(uchlik(u) + (GURUH[i] ? ' ' + GURUH[i] : ''));
  }
  const m = qism.join(' ');
  return m.charAt(0).toUpperCase() + m.slice(1);
}

// 1500000 → «1 500 000».
export const raqam = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

// Kiritilgan sonlar ({nominal: matn|son}) → {qatorlar: [{n, s, summa}], jami, xato}. Bo'sh — 0.
export function kupyuraHisob(sonlar = {}) {
  const qatorlar = [];
  let jami = 0, xato = '';
  for (const n of KUPYURALAR) {
    const v = String(sonlar[n] ?? '').replace(/\s/g, '');
    if (!v) continue;
    if (!/^\d{1,6}$/.test(v) || Number(v) > 100000) { xato = raqam(n) + ' — soni noto\'g\'ri (0 dan 100 000 gacha butun son)'; continue; }
    const s = Number(v);
    if (!s) continue;
    qatorlar.push({ n, s, summa: n * s });
    jami += n * s;
  }
  return { qatorlar, jami, xato };
}

// Chek matni (12.12 kech) — tayyor qatorlar. Sahifa (chekEl) ham, QarzDaftar.exe (o'zi printerga chiqaradi) ham shuni chizadi —
// ikkalasida yozuv bir xil. m — {tashkilot, hisob, bank, kupyuralar: [{n, s}], jami, belgi?}; belgi — faqat sinov chekida («Namuna»).
export function chekMatn(m) {
  const kup = Array.isArray(m.kupyuralar) ? m.kupyuralar : [];
  const yig = kup.reduce((a, k) => a + (Number(k.n) || 0) * (Number(k.s) || 0), 0);
  const jami = Number(m.jami) || yig;
  return {
    tashkilot: String(m.tashkilot || ''),
    hisob: 'Р/С: ' + String(m.hisob || ''),
    bank: String(m.bank || ''),
    summa: raqam(jami),
    soz: '(' + sonSoz(jami) + ')',
    // [kupyura, soni, summa] — «—» va «=» ni chizuvchi o'z ustuniga qo'yadi (egasi 12.12: «= lar bir tekis bo'lishi kerak»).
    kup: kup.map((k) => [raqam(k.n), raqam(k.s), raqam((Number(k.n) || 0) * (Number(k.s) || 0))]),
    // Pastda — qatorlar yig'indisi qaytadan (egasining varag'idagidek: chiziq va tagida jami). Tepadagi summa bilan solishtiriladi.
    yakun: raqam(yig),
    belgi: m.belgi ? String(m.belgi) : '',
  };
}

// Chek elementi — egasining qo'lda yozilgan varag'idek (12.12 rasm): tashkilot, Р/С, bank (markazda), summa (markazda, katta),
// so'z bilan qavsda, keyin har kupyura «100 000 — 15 = 1 500 000». Sarlavha, sana, imzo yo'q (varaqda yo'q).
// Oxirida — yirtish uchun bo'sh joy (egasi 12.12: «yirtib olganda zarar yetmasligi uchun»): bo'sh joy tagida kichik nuqta bor,
// aks holda printer drayveri bo'sh qismni kesib tashlaydi.
export function chekEl(doc, m) {
  const el = (tag, cls, ...bola) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    for (const b of bola) if (b != null && b !== false) e.append(b);
    return e;
  };
  const t = chekMatn(m);
  return el('div', 'chek',
    // Tashkilot nomi so'zlar orasidan bo'linadi («Шахноза-» / «Динора» bo'lib qolmasin — 40 mm chekda).
    el('div', 'chek-qalin', ...t.tashkilot.split(/\s+/).filter(Boolean).flatMap((s, i) => [i ? ' ' : null, el('span', '', s)])),
    el('div', 'chek-hisob', t.hisob),
    el('div', 'chek-markaz', t.bank),
    el('div', 'chek-summa', t.summa),
    el('div', 'chek-soz', t.soz),
    // Jadval: kupyura (o'ngga) — soni (o'ngga) = summa (o'ngga). «—» va «=» har biri bitta ustunda — hamma qatorda bir chiziqda.
    // Juda uzun summalar (11+ belgi) bo'lsa — kichikroq harf (40 mm ga sig'sin).
    el('div', 'chek-kupyuralar' + (t.kup.some((q) => q[0].length + q[1].length + q[2].length > 22) ? ' tor' : ''),
      ...t.kup.map((q) => el('div', 'chek-kup', el('span', '', q[0]), el('span', 'chek-belgi', '—'), el('span', '', q[1]), el('span', 'chek-belgi', '='), el('span', '', q[2])))),
    el('div', 'chek-chiziq'),
    el('div', 'chek-yakun', t.yakun),
    t.belgi ? el('div', 'chek-kichik', t.belgi) : null,
    el('div', 'chek-oxir', '.'));
}
