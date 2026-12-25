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

// Muddati shundan ko'p o'tgan qarz — «Eski qarzlar» bo'limida (22.12): kundalik qo'ng'iroq ro'yxatini to'ldirib yubormasin.
export const ESKI_KUN = 90;
export const telBor = (q) => !!(q.tel || (q.tellar || []).length);

// Ro'yxat bo'limlari: eski — muddati 90 kundan ko'p o'tgan; telsiz — ochiq, telefoni yozilmagan; otgan — muddati o'tgan; hafta — bugundan 7 kungacha; ochiq — hamma to'lanmagan; yopiq — to'langan va bekor.
export function boLim(qarzlar, tur) {
  const r = qarzlar.filter((q) => (tur === 'otgan' ? q.holat === 'otgan'
    : tur === 'eski' ? q.holat === 'otgan' && q.kun < -ESKI_KUN
    : tur === 'telsiz' ? OCHIQ.has(q.holat) && !telBor(q)
    : tur === 'hafta' ? q.holat === 'bugun' || q.holat === 'hafta'
      : tur === 'yopiq' ? !OCHIQ.has(q.holat) : OCHIQ.has(q.holat)));
  const tartib = { otgan: 0, bugun: 1, hafta: 2, keyin: 3, muddatsiz: 4, yopildi: 5, bekor: 6 };
  return r.sort((a, b) => (tur === 'yopiq'
    ? (b.ts || 0) - (a.ts || 0)
    : tartib[a.holat] - tartib[b.holat] || (a.kun ?? 1e9) - (b.kun ?? 1e9) || a.ism.localeCompare(b.ism)));
}

// ——— 22.12 (egasi yangi ko'rinishni tanladi): «Bugun qo'ng'iroq» va «Yangi berilgan» ———
// Dastur o'zi yozgan izoh (tahrir, telefon) — qo'ng'iroq emas.
const OZI = /^(Tahrirlandi: |Qo'shimcha telefon qo'shildi: |Telefon qo'shildi: )/;
export const qongiroqQilingan = (q, bugun) => (q.izohlar || []).some((i) => kunTs(i.ts) === bugun && !OZI.test(i.matn || ''));
// Bugun qo'ng'iroq qilinadiganlar: telefoni bor yoki (24.12) telefonsiz yangi qarz — bergan xodim o'zi undiradi, ro'yxatdan tushib qolmasin; muddati o'tgan (90 kungacha), bugun yoki ertaga. Tartib: yangi kechikkan → bugun → ertaga;
// bugun gaplashilgani — oxirida (qilindi: true). «Va'da» muddatni surgani uchun o'zi ro'yxatdan chiqadi.
export function qongiroqlar(qarzlar, bugun) {
  const orin = (q) => (q.holat === 'otgan' ? 0 : q.holat === 'bugun' ? 1 : 2);
  return qarzlar.filter((q) => (telBor(q) || !q.eski) && ((q.holat === 'otgan' && q.kun >= -ESKI_KUN) || q.holat === 'bugun' || (q.holat === 'hafta' && q.kun === 1)))
    .map((q) => ({ q, qilindi: qongiroqQilingan(q, bugun) }))
    .sort((a, b) => a.qilindi - b.qilindi || orin(a.q) - orin(b.q) || b.q.kun - a.q.kun || b.q.qoldiq - a.q.qoldiq);
}
// «Holati» ustuni: va'da bergan bo'lsa — shuni aytadi.
export function holatKor(q) {
  const v = (q.izohlar || []).some((i) => i.tur === 'vada' && i.vada === q.muddat);
  if (q.holat === 'otgan') return v ? 'Va\'dadan ' + -q.kun + ' kun o\'tdi' : holatMatn(q);
  if (q.holat === 'bugun') return v ? 'Bugun va\'da bergan' : 'Bugun muddati';
  if (q.holat === 'hafta' && q.kun === 1) return v ? 'Ertaga va\'da bergan' : 'Ertaga';
  return holatMatn(q);
}
// Davr boshi: bugun | hafta (dushanbadan) | oy (1-sanadan).
export const davrBoshi = (bugun, davr) => (davr === 'oy' ? bugun.slice(0, 8) + '01'
  : davr === 'hafta' ? kunQosh(bugun, -((new Date(kunSon(bugun) * 86400000).getUTCDay() + 6) % 7)) : bugun);
// Berilganlar: har qarz va har «ustiga qo'shildi» — alohida yozuv (kim berdi — aynan o'sha xodim). Eski qog'oz daftar qarzi (faqat
// ko'chirilgan) va bekor qilinganlar kirmaydi. Yangisi tepada.
export function berilganlar(qarzlar, dan = '') {
  const r = [];
  for (const q of qarzlar) {
    if (q.bekor) continue;
    if (!q.eski) r.push({ q, ts: q.ts || 0, kun: q.olingan || '', summa: Number(q.asl != null ? q.asl : q.summa) || 0, xodimId: q.xodimId, matn: q.izoh || '' });
    for (const k of q.qoshimchalar || []) if (!k.bekor) r.push({ q, ts: k.ts || 0, kun: k.kun || kunTs(k.ts), summa: Number(k.summa) || 0, xodimId: k.xodimId, matn: k.izoh || '', ustiga: true });
  }
  return r.filter((x) => x.kun >= dan).sort((a, b) => b.kun.localeCompare(a.kun) || b.ts - a.ts);
}
// ——— 22.12 (2): «To'lovlar», «Tarix», tartib ———
// To'lovlar (bekor qilinmagan), yangisi tepada: qaysi mijoz, naqd/karta, kim qabul qildi.
export function tolovlar(qarzlar, dan = '') {
  const r = [];
  for (const q of qarzlar) for (const t of q.tolovlar || []) if (!t.bekor) r.push({ q, id: t.id, ts: t.ts || 0, kun: t.kun || '', summa: Number(t.summa) || 0, usul: t.usul || '', xodimId: t.xodimId, matn: t.izoh || '' });
  return r.filter((x) => x.kun >= dan).sort((a, b) => b.kun.localeCompare(a.kun) || b.ts - a.ts);
}
export const usulBoyicha = (r) => r.reduce((a, y) => { a[y.usul || 'yoq'] += y.summa; return a; }, { naqd: 0, karta: 0, yoq: 0 });
// «Tarix»: hamma harakat yangisi tepada; har pul harakatidan keyin mijozning qarzi qancha bo'lgani — keyin.
export function harakatlar(q) {
  const orin = (e) => (e.tur === 'olingan' ? 0 : e.tur === 'bekor' ? 2 : 1);
  let qarz = 0;
  return tarix(q).sort((a, b) => orin(a) - orin(b) || (a.kun || '').localeCompare(b.kun || '') || a.ts - b.ts).map((e) => {
    if (e.bekor || !['olingan', 'qoshimcha', 'tolov'].includes(e.tur)) return e;
    qarz += (e.tur === 'tolov' ? -1 : 1) * (Number(e.summa) || 0);
    return { ...e, keyin: Math.max(0, qarz) };
  }).reverse();
}
// Ro'yxat tartibi: '' — bo'lim tartibi (eng ko'p kechikkan tepada), 'summa' — katta qarz tepada, 'ism' — alifbo.
export const tartibla = (r, tur) => (tur === 'summa' ? [...r].sort((a, b) => b.qoldiq - a.qoldiq) : tur === 'ism' ? [...r].sort((a, b) => skelet(a.ism).localeCompare(skelet(b.ism))) : r);
// Shu ASOSIY telefonli ochiq qarz — yangi qarz shuning ustiga qo'shiladi (egasi 22.12: bitta mijoz — bitta qarz). Qo'shimcha telefon
// hisobga olinmaydi: u qarindoshniki bo'lishi mumkin. Bir nechta bo'lsa — oxirgi yozilgani.
export function telAsosiy(qarzlar, tel) {
  const t = String(tel || '').replace(/\D/g, '').slice(-9);
  if (t.length !== 9) return null;
  return qarzlar.filter((q) => OCHIQ.has(q.holat) && String(q.tel || '').replace(/\D/g, '').slice(-9) === t).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0] || null;
}
// Kunlar bo'yicha guruh (yangisi tepada): [{ kun, summa, r: [...] }].
export function kunBoyicha(yozuvlar) {
  const r = [];
  for (const y of yozuvlar) { let g = r.at(-1); if (!g || g.kun !== y.kun) { g = { kun: y.kun, summa: 0, r: [] }; r.push(g); } g.summa += y.summa; g.r.push(y); }
  return r;
}
// '2026-12-28' → '28-dekabr, dushanba' (boshqa yil — yili bilan)
export const kunSoz = (kun, bugun) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(kun || ''); return m ? +m[3] + '-' + OY_NOM[+m[2] - 1] + (m[1] === (bugun || '').slice(0, 4) || !bugun ? '' : ' ' + m[1]) + ', ' + kunNom(kun) : ''; };
export const qaytgan = (qarzlar, kun) => qarzlar.reduce((a, q) => a + (q.tolovlar || []).reduce((b, t) => b + (!t.bekor && t.kun === kun ? Number(t.summa) || 0 : 0), 0), 0);
// Vaqt 'HH:MM' (Toshkent) — faqat yozuv o'sha kuni kiritilgan bo'lsa (o'tgan sana bilan yozilganda soat chalg'itadi).
export const soatKor = (ts, kun) => (ts && kunTs(ts) === kun ? new Date(Number(ts) + 5 * 3600000).toISOString().slice(11, 16) : '');
export const kunQisqa = (kun, bugun) => (kun === bugun ? 'Bugun' : kun === kunQosh(bugun, -1) ? 'Kecha' : (kun || '').slice(0, 4) === bugun.slice(0, 4) ? sanaKor(kun).slice(0, 5) : sanaKor(kun));

// Solishtirish uchun «skelet» (audit 10.12 №3): kirill → lotin, tutuq belgisi tushadi, q≈k, h≈x (sh/ch dan tashqari) —
// eski daftardagi «Тойир ака» lotincha «toyir» yoki «Hamid» → «Хамид» bilan topilsin; ye≈e («Yelena» → «Елена», «Aliyev» → «Алиев»).
// 15.12: kh≈x («Khamid»), zh≈j; h→x tutuq belgisidan OLDIN («Is'hoq» = «Исҳоқ»); ´ ham tutuq; boshqa tinish belgisi — bo'shliq («Karimova.»).
const KL = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'k', ғ: 'g', ҳ: 'x' };
export const skelet = (s) => String(s == null ? '' : s).toLowerCase()
  .replace(/[а-яёўқғҳ]/g, (c) => (KL[c] != null ? KL[c] : c))
  .replace(/kh/g, 'x').replace(/zh/g, 'j').replace(/q/g, 'k').replace(/(^|[^sc])h/g, '$1x')
  .replace(/['’‘ʻʼ`´ʹ′]/g, '').replace(/[^\p{L}\p{N}\s]+/gu, ' ')
  .replace(/ye/g, 'e').replace(/\s+/g, ' ').trim();

// 15.12 (egasi: «kirill lotin harflarda bemalol izlasa topa olsin»; qidiruv auditi — 1 370 so'rov, topilmagani 255 → 13):
// 1-daraja (yumshoq): o' ≈ u («Жураев» = «Jo'rayev»), dj ≈ j («Джураев»), ts ≈ s, w ≈ v, ikkilangan harf bitta, iy/y ≈ i.
const yumshoq = (sk) => sk.replace(/dj/g, 'j').replace(/sx/g, 'sh').replace(/ts/g, 's').replace(/u/g, 'o').replace(/w/g, 'v')
  .replace(/([a-z])\1+/g, '$1').replace(/iy/g, 'i').replace(/y(?![aeiou])/g, 'i');
// 2-daraja — faqat 1-daraja hech narsa topmasa: ruscha «а» ≈ o'zbekcha «o» («Кадыров» = «Qodirov»), f ≈ v.
// Doim qo'llansa juda ko'p begona ism chiqadi (audit: «al» 4 → 15), shuning uchun zaxira.
const yumshoq2 = (y) => y.replace(/a/g, 'o').replace(/f/g, 'v').replace(/([a-z])\1+/g, '$1');

// Klaviatura tili adashsa («Ali» o'rniga ruscha tartibda «Фдш» yoki aksincha) — butun so'rov ikkinchi tartibda, faqat oddiy qidiruv
// hech narsa topmasa (aks holda «Mam» → «ьфь» → «f» hamma f li ismni chiqarardi).
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const RU = 'йцукенгшщзхъфывапролджэячсмитьбюё';
const tartibAlmash = (t) => {
  const kir = /[а-яё]/.test(t), lot = /[a-z]/.test(t);
  if (kir === lot) return '';
  const [dan, ga] = kir ? [RU, EN] : [EN, RU];
  return [...t].map((c) => { const i = dan.indexOf(c); return i < 0 ? c : ga[i]; }).join('');
};
// Telefon raqamlari — 9 xonali milliy ko'rinishda (998 va 8 boshi tushadi): «+998…», «90 123 45 67», «8 90…» bir xil.
const milliy = (d) => (d.length === 12 && d.startsWith('998') ? d.slice(3) : d.length === 10 && d[0] === '8' ? d.slice(1) : d);
// Har qarz uchun tayyor ko'rinish (har harf bosilganda qayta hisoblanmaydi). tellar — qo'shimcha telefonlar (15.12).
const KESH = new WeakMap();
const tayyor = (q) => {
  let k = KESH.get(q);
  const tl = (q.tellar || []).join(',');
  if (!k || k.a !== q.ism || k.b !== q.izoh || k.c !== q.tel || k.d !== tl) {
    const m = skelet(q.ism) + ' | ' + skelet(q.izoh), y = yumshoq(m);
    k = { a: q.ism, b: q.izoh, c: q.tel, d: tl, m, y, y2: yumshoq2(y),
      tellar: [q.tel, ...(q.tellar || [])].map((t) => milliy(String(t || '').replace(/\D/g, ''))).filter(Boolean) };
    KESH.set(q, k);
  }
  return k;
};
const RQ = /^[+\d()\-.]+$/;
function qidir1(qarzlar, matn) {
  const sozlar = matn.split(/[\s,;]+/).filter(Boolean);
  const raqamSoz = sozlar.filter((x) => RQ.test(x) && /\d/.test(x));
  const shartlar = sozlar.filter((x) => !RQ.test(x)).map(skelet).filter(Boolean).map((sk) => { const y = yumshoq(sk); return [sk, y, yumshoq2(y)]; });
  let raqam = raqamSoz.join('').replace(/\D/g, '');
  if ((raqamSoz[0] || '').startsWith('+') || raqam.length >= 12) raqam = raqam.replace(/^998/, '');
  raqam = milliy(raqam);
  const raqamMatn = raqamSoz.map((x) => x.replace(/\D/g, ''));
  if (!shartlar.length && !raqamSoz.length) return null;   // faqat tinish belgisi — butun ro'yxat
  if (!shartlar.length && raqam.length < 3) return [];
  const tanla = (daraja) => {
    const natija = [];
    for (const q of qarzlar) {
      const k = tayyor(q);
      const tel = raqam.length >= 3 ? k.tellar.find((t) => t.includes(raqam)) : null;
      // Raqam telefonda bo'lmasa — ism/izohda bo'lishi mumkin («Paratsetamol 500», «Энап 5 мг»).
      if (raqamSoz.length && !tel && !raqamMatn.every((t) => k.m.includes(t))) continue;
      const ok = shartlar.every(([sk, y, y2]) => k.m.includes(sk) || k.y.includes(y) || (daraja === 2 && y2.length >= Math.min(3, sk.length) && k.y2.includes(y2)));
      if (ok) natija.push({ q, oxiri: tel && tel.endsWith(raqam) ? 0 : 1 });
    }
    return natija.sort((a, b) => a.oxiri - b.oxiri).map((x) => x.q);
  };
  const r1 = tanla(1);
  return r1.length || !shartlar.length ? r1 : tanla(2);
}

// Qidiruv: har so'z alohida va istalgan tartibda («Dilnoza Karimova» = «Karimova Dilnoza»); so'z ism yoki izohda (kirill/lotin
// farqsiz) yoki — raqam bo'lsa (3+ ta) — asosiy yoki qo'shimcha telefonda: oxirgi 4 raqam, «90 123», «+998…» hammasi topiladi.
// Telefon oxiri mos kelganlar birinchi.
export function qidir(qarzlar, matn) {
  const m = String(matn == null ? '' : matn).toLowerCase();
  if (!m.trim()) return qarzlar;
  const r = qidir1(qarzlar, m);
  if (r === null) return qarzlar;
  const alt = tartibAlmash(m);
  const uz = (t) => skelet(t).replace(/ /g, '').length;
  if (r.length || !alt || uz(alt) < Math.min(3, uz(m))) return r;
  return qidir1(qarzlar, alt) || r;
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
    && ((t.length === 9 && [q.tel, ...(q.tellar || [])].some((x) => String(x || '').replace(/\D/g, '').slice(-9) === t)) || (i.length >= 3 && skelet(q.ism) === i)));
}

// Excel (CSV, ; ajratgich, UTF-8 BOM — Excel kirillni to'g'ri ochadi). Formula bilan boshlanadigan matn ' bilan (CSV injection).
const csvX = (v) => {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = '\'' + s;
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function csv(qarzlar, filialNom = {}, xodimNom = {}) {
  const sar = ['Ism-familiya', 'Telefon', 'Qo\'shimcha telefon', 'Filial', 'Olingan', 'Qaytarish', 'Qarz', "To'langan", 'Qoldiq', 'Holat', 'Izoh', 'Yozgan'];
  const q = qarzlar.map((x) => [x.ism, telKor(x.tel).replace(/^\+/, ''), (x.tellar || []).map((t) => telKor(t).replace(/^\+/, '')).join(', '), filialNom[x.filialId] || '', sanaKor(x.olingan), sanaKor(x.muddat), x.summa, x.tolangan, x.qoldiq,
    holatMatn(x), x.izoh || '', xodimNom[x.xodimId] || x.kompyuter || '']);
  return '﻿' + [sar, ...q].map((r) => r.map(csvX).join(';')).join('\r\n') + '\r\n';
}

// ——— 10.12 (egasi qarorlari): izohlar, tarix, foiz ———
// Vaqt (ms) → Toshkent kuni 'YYYY-MM-DD'.
export const kunTs = (ts) => (ts ? new Date(Number(ts) + 5 * 3600000).toISOString().slice(0, 10) : '');

export const IZOH_TUR = { kotarmadi: '📞 Ko\'tarmadi', vada: '🤝 Va\'da berdi', pulsiz: '🚶 Keldi, pulsiz', izoh: '✍ Izoh' };

// Oxirgi murojaat (ro'yxatda ism tagida ko'rinadi).
export const oxirgiIzoh = (q) => ((q && q.izohlar) || []).filter((i) => !OZI.test(i.matn || '')).at(-1) || null;   // 22.12: tahrir izi — murojaat emas
export function izohMatn(i, bugun) {
  if (!i) return '';
  const kun = kunTs(i.ts);
  const qachon = kun === bugun ? 'bugun' : kun === kunQosh(bugun, -1) ? 'kecha' : sanaKor(kun).slice(0, 5);
  return (IZOH_TUR[i.tur] || '') + (i.tur === 'vada' && i.vada ? ': ' + sanaKor(i.vada).slice(0, 5) : '') + (i.matn ? ' — ' + i.matn : '') + ' · ' + qachon;
}

// Qarz tarixi — yangisi tepada: olingan, to'lovlar, qo'shimchalar, izohlar, bekor.
export function tarix(q) {
  const r = [{ tur: 'olingan', ts: q.ts || 0, kun: q.olingan, summa: q.asl != null ? q.asl : q.summa, xodimId: q.xodimId, matn: q.izoh || '' }];
  for (const t of q.tolovlar || []) r.push({ tur: 'tolov', usul: t.usul || '', id: t.id, ts: t.ts || 0, kun: t.kun, summa: t.summa, xodimId: t.xodimId, matn: t.izoh || '', foizSumma: t.foizSumma || 0, bekor: t.bekor || null, bekorSabab: t.bekorSabab || '' });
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

// Aynan shu ismli ochiq qarzlar (telefonsiz yozilayotganda).
export function ismOchiq(qarzlar, ism) {
  const i = skelet(ism);
  return i.length < 3 ? [] : qarzlar.filter((q) => OCHIQ.has(q.holat) && skelet(q.ism) === i);
}

export function telOchiq(qarzlar, tel) {
  const t = String(tel || '').replace(/\D/g, '').slice(-9);
  if (t.length !== 9) return [];
  // 15.12: qo'shimcha telefonlar ham («raqamini almashtirgan» mijoz eski raqami bilan kelsa ham ko'rinsin).
  return qarzlar.filter((q) => OCHIQ.has(q.holat) && [q.tel, ...(q.tellar || [])].some((x) => String(x || '').replace(/\D/g, '').slice(-9) === t));
}

// Filial qarz limiti (11.12): filialning ochiq qarzlari jami — eski qog'oz daftar qarzlari va bekor qilinganlar kirmaydi (= SQL daftar_filial_ochiq).
// 24.12: ustiga qo'shilgani — qaysi filialda berilgan bo'lsa o'shaniki (eski qarzning ustiga yozilgan yangi qismi ham kiradi; qoldiqdan oshmaydi).
// istisno — tahrirlanayotgan qarz id.
// 25.12: «Hozirgi qarzi»ni tahrirlash — farq oxirgi qo'shilganidan boshlab taqsimlanadi (SQL daftar_tahrir bilan bir xil). To'lovlar o'zgarmaydi.
export function qoldiqTahrir(q, yangi) {
  let d = yangi - q.qoldiq;
  const qosh = (q.qoshimchalar || []).map((k) => ({ ...k }));
  for (const k of qosh.slice().reverse()) {
    if (!d) break;
    if (k.bekor) continue;
    if (k.summa + d > 0) { k.summa += d; d = 0; } else { d += k.summa; k.bekor = 1; k.bekorSabab = 'Qarz tahrirlandi'; }
  }
  return { ...q, asl: (Number(q.asl != null ? q.asl : q.summa) || 0) + d, summa: q.summa + yangi - q.qoldiq, qoldiq: yangi, qoshimchalar: qosh };
}
export const filialOchiq = (qarzlar, filialId, istisno = null) => (qarzlar || [])
  .filter((q) => !q.bekor && q.id !== istisno)
  .reduce((a, q) => {
    const qosh = (q.qoshimchalar || []).filter((k) => !k.bekor);
    const jami = (r) => r.reduce((n, k) => n + (Number(k.summa) || 0), 0);
    const asosiy = Number(q.asl != null ? q.asl : q.summa != null ? q.summa : q.qoldiq) || 0;
    const yangi = (!q.eski && q.filialId === filialId ? asosiy : 0) + jami(qosh.filter((k) => (k.filialId || q.filialId) === filialId));
    return a + Math.min(yangi, Number(q.qoldiq) || 0);
  }, 0);
