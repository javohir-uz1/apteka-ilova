// Qarz daftar (10.12): hisob-kitob — ekran (daftar.mjs) va testlar uchun. DOM'siz.
// Sana — 'YYYY-MM-DD' matn (server Toshkent kuni bo'yicha beradi: royxat.bugun).

export const kunSon = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null;
};
export const kunMatn = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
export const kunQosh = (s, d) => kunMatn(kunSon(s) + d);

// 1250000 → «1 250 000»
export const som = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
// «1 250 000», «1.250.000 so'm» → 1250000; noto'g'ri → null
export const somOqi = (s) => {
  const t = String(s == null ? '' : s).replace(/so'?m|сўм|сум/gi, '').replace(/[\s.,'’]/g, '');
  return /^\d{1,12}$/.test(t) && Number(t) > 0 ? Number(t) : null;
};
// 1850000 → «bir million sakkiz yuz ellik ming so'm» (audit 11.12: summada ortiqcha/kam nol ko'zga tashlansin). 0/xato → ''.
const BIR = ['', 'bir', 'ikki', 'uch', 'to\'rt', 'besh', 'olti', 'yetti', 'sakkiz', 'to\'qqiz'];
const ON = ['', 'o\'n', 'yigirma', 'o\'ttiz', 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', 'to\'qson'];
const uchXona = (n) => [Math.floor(n / 100) ? BIR[Math.floor(n / 100)] + ' yuz' : '', ON[Math.floor(n % 100 / 10)], BIR[n % 10]].filter(Boolean).join(' ');
export const somSoz = (n) => {
  n = Math.round(Number(n) || 0);
  if (n <= 0 || n >= 1e12) return '';
  return [[1e9, 'milliard'], [1e6, 'million'], [1e3, 'ming'], [1, '']].map(([b, nom]) => {
    const x = Math.floor(n / b) % 1000;
    return x ? (uchXona(x) + (nom ? ' ' + nom : '')) : '';
  }).filter(Boolean).join(' ') + ' so\'m';
};
// '+998901234567' → '+998 90 123 45 67'
export const telKor = (t) => {
  const m = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(t || '');
  return m ? '+998 ' + m[1] + ' ' + m[2] + ' ' + m[3] + ' ' + m[4] : (t || '');
};
// '2026-12-18' → 'juma' (tekshirish oynasida — mijozga kun nomi bilan aytiladi)
const HAFTA = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
export const kunNom = (s) => { const n = kunSon(s); return n == null ? '' : HAFTA[new Date(n * 86400000).getUTCDay()]; };
// '2026-12-10' → '10.12.2026'
export const sanaKor = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; };

// Har qarzga hisoblangan maydonlar: tolangan (bekor qilinmagan to'lovlar), qoldiq, holat:
// 'bekor' | 'yopildi' | 'otgan' | 'bugun' | 'hafta' | 'keyin' | 'muddatsiz'; kun — muddatgacha (manfiy — o'tgan).
export function qarzHolat(q, bugun) {
  const tolangan = (q.tolovlar || []).filter((t) => !t.bekor).reduce((a, t) => a + (Number(t.summa) || 0), 0);
  const qoldiq = Math.max(0, (Number(q.summa) || 0) - tolangan);
  const b = kunSon(bugun), m = kunSon(q.muddat);
  const kun = m == null || b == null ? null : m - b;
  let holat;
  if (q.bekor) holat = 'bekor';
  else if (qoldiq <= 0) holat = 'yopildi';
  else if (kun == null) holat = 'muddatsiz';
  else if (kun < 0) holat = 'otgan';
  else if (kun === 0) holat = 'bugun';
  else if (kun <= 7) holat = 'hafta';
  else holat = 'keyin';
  return { ...q, tolangan, qoldiq, kun, holat };
}

export const OCHIQ = new Set(['otgan', 'bugun', 'hafta', 'keyin', 'muddatsiz']);

export function holatMatn(q) {
  if (q.holat === 'bekor') return 'bekor qilingan';
  if (q.holat === 'yopildi') return 'to\'langan';
  if (q.holat === 'muddatsiz') return 'muddat yozilmagan';
  if (q.holat === 'otgan') return -q.kun + ' kun o\'tdi';
  if (q.holat === 'bugun') return 'bugun';
  return q.kun === 1 ? 'ertaga' : q.kun + ' kundan keyin';
}

// Ro'yxat bo'limlari: otgan — muddati o'tgan; hafta — bugundan 7 kungacha; ochiq — hamma to'lanmagan; yopiq — to'langan va bekor.
export function boLim(qarzlar, tur) {
  const r = qarzlar.filter((q) => (tur === 'otgan' ? q.holat === 'otgan'
    : tur === 'hafta' ? q.holat === 'bugun' || q.holat === 'hafta'
      : tur === 'yopiq' ? !OCHIQ.has(q.holat) : OCHIQ.has(q.holat)));
  const tartib = { otgan: 0, bugun: 1, hafta: 2, keyin: 3, muddatsiz: 4, yopildi: 5, bekor: 6 };
  return r.sort((a, b) => (tur === 'yopiq'
    ? (b.ts || 0) - (a.ts || 0)
    : tartib[a.holat] - tartib[b.holat] || (a.kun ?? 1e9) - (b.kun ?? 1e9) || a.ism.localeCompare(b.ism)));
}

// Solishtirish uchun «skelet» (audit 10.12 №3): kirill → lotin, tutuq belgisi tushadi, q≈k, h≈x (sh/ch dan tashqari) —
// eski daftardagi «Тойир ака» lotincha «toyir» yoki «Hamid» → «Хамид» bilan topilsin; ye≈e («Yelena» → «Елена», «Aliyev» → «Алиев»).
const KL = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'k', ғ: 'g', ҳ: 'x' };
export const skelet = (s) => String(s == null ? '' : s).toLowerCase()
  .replace(/[а-яёўқғҳ]/g, (c) => (KL[c] != null ? KL[c] : c))
  .replace(/['’‘ʻʼ`]/g, '').replace(/q/g, 'k').replace(/(^|[^sc])h/g, '$1x').replace(/ye/g, 'e').replace(/\s+/g, ' ').trim();

// Qidiruv: ism yoki izoh (kirill/lotin farqsiz — skelet) yoki telefon raqamlari.
export function qidir(qarzlar, matn) {
  const s = skelet(matn);
  if (!s) return qarzlar;
  const raqam = s.replace(/\D/g, '');
  return qarzlar.filter((q) => skelet(q.ism).includes(s)
    || (raqam.length >= 3 && (q.tel || '').replace(/\D/g, '').includes(raqam))
    || skelet(q.izoh).includes(s));
}

export function xulosa(qarzlar, bugun) {
  const oy = (bugun || '').slice(0, 7);
  let jami = 0, otganSoni = 0, otganSumma = 0, bugunSoni = 0, oyUndirildi = 0, ochiqSoni = 0;
  for (const q of qarzlar) {
    if (OCHIQ.has(q.holat)) { jami += q.qoldiq; ochiqSoni++; }
    if (q.holat === 'otgan') { otganSoni++; otganSumma += q.qoldiq; }
    if (q.holat === 'bugun') bugunSoni++;
    for (const t of q.tolovlar || []) if (!t.bekor && (t.kun || '').slice(0, 7) === oy) oyUndirildi += Number(t.summa) || 0;
  }
  return { jami, ochiqSoni, otganSoni, otganSumma, bugunSoni, oyUndirildi };
}

// Yangi qarz yozilayotganda: shu mijozning (telefon yoki aynan shu ism) muddati o'tgan qarzi.
export function otganBormi(qarzlar, ism, tel) {
  const i = skelet(ism);
  const t = String(tel || '').replace(/\D/g, '').slice(-9);
  return qarzlar.filter((q) => q.holat === 'otgan'
    && ((t.length === 9 && (q.tel || '').replace(/\D/g, '').slice(-9) === t) || (i.length >= 3 && skelet(q.ism) === i)));
}

// Excel (CSV, ; ajratgich, UTF-8 BOM — Excel kirillni to'g'ri ochadi). Formula bilan boshlanadigan matn ' bilan (CSV injection).
const csvX = (v) => {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = '\'' + s;
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function csv(qarzlar, filialNom = {}, xodimNom = {}) {
  const sar = ['Ism-familiya', 'Telefon', 'Filial', 'Olingan', 'Qaytarish', 'Qarz', "To'langan", 'Qoldiq', 'Holat', 'Izoh', 'Yozgan'];
  const q = qarzlar.map((x) => [x.ism, telKor(x.tel).replace(/^\+/, ''), filialNom[x.filialId] || '', sanaKor(x.olingan), sanaKor(x.muddat), x.summa, x.tolangan, x.qoldiq,
    holatMatn(x), x.izoh || '', xodimNom[x.xodimId] || x.kompyuter || '']);
  return '﻿' + [sar, ...q].map((r) => r.map(csvX).join(';')).join('\r\n') + '\r\n';
}

// ——— 10.12 (egasi qarorlari): izohlar, tarix, foiz ———
// Vaqt (ms) → Toshkent kuni 'YYYY-MM-DD'.
export const kunTs = (ts) => (ts ? new Date(Number(ts) + 5 * 3600000).toISOString().slice(0, 10) : '');

export const IZOH_TUR = { kotarmadi: '📞 Ko\'tarmadi', vada: '🤝 Va\'da berdi', pulsiz: '🚶 Keldi, pulsiz', izoh: '✍ Izoh' };

// Oxirgi murojaat (ro'yxatda ism tagida ko'rinadi).
export const oxirgiIzoh = (q) => ((q && q.izohlar) || []).at(-1) || null;
export function izohMatn(i, bugun) {
  if (!i) return '';
  const kun = kunTs(i.ts);
  const qachon = kun === bugun ? 'bugun' : kun === kunQosh(bugun, -1) ? 'kecha' : sanaKor(kun).slice(0, 5);
  return (IZOH_TUR[i.tur] || '') + (i.tur === 'vada' && i.vada ? ': ' + sanaKor(i.vada).slice(0, 5) : '') + (i.matn ? ' — ' + i.matn : '') + ' · ' + qachon;
}

// Qarz tarixi — yangisi tepada: olingan, to'lovlar, qo'shimchalar, izohlar, bekor.
export function tarix(q) {
  const r = [{ tur: 'olingan', ts: q.ts || 0, kun: q.olingan, summa: q.asl != null ? q.asl : q.summa, xodimId: q.xodimId, matn: q.izoh || '' }];
  for (const t of q.tolovlar || []) r.push({ tur: 'tolov', id: t.id, ts: t.ts || 0, kun: t.kun, summa: t.summa, xodimId: t.xodimId, matn: t.izoh || '', foizSumma: t.foizSumma || 0, bekor: t.bekor || null, bekorSabab: t.bekorSabab || '' });
  for (const k of q.qoshimchalar || []) r.push({ tur: 'qoshimcha', id: k.id, ts: k.ts || 0, kun: k.kun || kunTs(k.ts), summa: k.summa, xodimId: k.xodimId, matn: k.izoh || '', bekor: k.bekor || null, bekorSabab: k.bekorSabab || '' });
  for (const i of q.izohlar || []) r.push({ tur: 'izoh', izohTur: i.tur, id: i.id, ts: i.ts || 0, kun: kunTs(i.ts), vada: i.vada || '', xodimId: i.xodimId, matn: i.matn || '' });
  if (q.bekor) r.push({ tur: 'bekor', ts: q.bekor, kun: kunTs(q.bekor), xodimId: q.bekorXodimId, matn: q.bekorSabab || '' });
  return r.sort((a, b) => b.ts - a.ts);
}

// Undirilgan qarzdan foiz: xodim (yoki hamma — xodimId null) bo'yicha oylar. Bekor qilingan to'lov va qarz — hisobga kirmaydi.
export function foizlar(qarzlar, xodimId = null) {
  const oylar = new Map();
  const tolovlar = [];
  for (const q of qarzlar || []) {
    for (const t of q.tolovlar || []) {
      if (t.bekor || (xodimId && t.xodimId !== xodimId)) continue;
      const oy = (t.kun || '').slice(0, 7);
      const k = (xodimId ? '' : t.xodimId + '|') + oy;
      const o = oylar.get(k) || { oy, xodimId: t.xodimId, undirildi: 0, foiz: 0, soni: 0 };
      o.undirildi += Number(t.summa) || 0;
      o.foiz += Number(t.foizSumma) || 0;
      o.soni += 1;
      oylar.set(k, o);
      if (t.foizSumma) tolovlar.push({ ...t, ism: q.ism, qarzId: q.id });
    }
  }
  return { oylar: [...oylar.values()].sort((a, b) => b.oy.localeCompare(a.oy)), tolovlar: tolovlar.sort((a, b) => (b.ts || 0) - (a.ts || 0)) };
}
export const OY_NOM = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const oyMatn = (oy) => { const m = /^(\d{4})-(\d{2})$/.exec(oy || ''); return m ? OY_NOM[+m[2] - 1] + ' ' + m[1] : oy; };

// Shu telefonli ochiq qarzlar (yangi qarz yozilayotganda — «ustiga qo'shing» taklifi).
// Shu raqamli qarzlardan biri botga ulanganmi (yangi qarz yozilsa — mijozga darhol xabar boradi).
export function telUlangan(qarzlar, tel) {
  const t = String(tel || '').replace(/\D/g, '').slice(-9);
  if (t.length !== 9) return null;
  return (qarzlar || []).find((q) => q.ulangan && (q.tel || '').replace(/\D/g, '').slice(-9) === t) || null;
}

export function telOchiq(qarzlar, tel) {
  const t = String(tel || '').replace(/\D/g, '').slice(-9);
  if (t.length !== 9) return [];
  return qarzlar.filter((q) => OCHIQ.has(q.holat) && (q.tel || '').replace(/\D/g, '').slice(-9) === t);
}

// Filial qarz limiti (11.12): filialning ochiq qarzlari jami — eski qog'oz daftar qarzlari va bekor qilinganlar kirmaydi (= SQL daftar_filial_ochiq).
// istisno — tahrirlanayotgan qarz id.
export const filialOchiq = (qarzlar, filialId, istisno = null) => (qarzlar || [])
  .filter((q) => q.filialId === filialId && !q.eski && !q.bekor && q.id !== istisno)
  .reduce((a, q) => a + (Number(q.qoldiq) || 0), 0);
