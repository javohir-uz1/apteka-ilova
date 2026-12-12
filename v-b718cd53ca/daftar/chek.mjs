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

// Chek elementi — egasining qo'lda yozilgan varag'idek (12.12 rasm): tashkilot, Р/С, bank (markazda), summa (markazda, katta),
// so'z bilan qavsda, keyin har kupyura «100 000 — 15 = 1 500 000». Sarlavha, sana, imzo yo'q (varaqda yo'q).
// m — {tashkilot, hisob, bank, kupyuralar: [{n, s}], jami, belgi?}; belgi — faqat sinov chekida («Namuna»).
export function chekEl(doc, m) {
  const el = (tag, cls, ...bola) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    for (const b of bola) if (b != null && b !== false) e.append(b);
    return e;
  };
  const kup = Array.isArray(m.kupyuralar) ? m.kupyuralar : [];
  const jami = Number(m.jami) || kup.reduce((a, k) => a + (Number(k.n) || 0) * (Number(k.s) || 0), 0);
  return el('div', 'chek',
    // Tashkilot nomi so'zlar orasidan bo'linadi («Шахноза-» / «Динора» bo'lib qolmasin — 40 mm chekda).
    el('div', 'chek-qalin', ...String(m.tashkilot || '').split(/\s+/).filter(Boolean).flatMap((s, i) => [i ? ' ' : null, el('span', '', s)])),
    el('div', 'chek-hisob', 'Р/С: ' + String(m.hisob || '')),
    el('div', 'chek-markaz', String(m.bank || '')),
    el('div', 'chek-summa', raqam(jami)),
    el('div', 'chek-soz', '(' + sonSoz(jami) + ')'),
    el('div', 'chek-kupyuralar', ...kup.map((k) => el('div', 'chek-kup',
      el('span', '', raqam(k.n)), el('span', '', '— ' + raqam(k.s)), el('span', '', '= ' + raqam((Number(k.n) || 0) * (Number(k.s) || 0)))))),
    m.belgi ? el('div', 'chek-kichik', String(m.belgi)) : null);
}
