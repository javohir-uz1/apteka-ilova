// Holatni o'zgartiruvchi amallar. Har biri xatoni Error bilan qaytaradi, muvaffaqiyatda holatni o'zgartiradi.
// Holat bitta obyekt: keyin server (Supabase/VPS) jadvallariga xuddi shu tuzilmada ko'chadi.
import * as H from './hisob.mjs';

let seq = 0;
export const yangiId = (p) => p + '-' + Date.now().toString(36) + '-' + (++seq).toString(36);

const xodim = (s, id) => s.xodimlar.find((x) => x.id === id);
const filial = (s, id) => s.filiallar.find((f) => f.id === id);

function harakat(s, h, kim) {
  const yangi = { id: yangiId('h'), ts: Date.now(), kim, ...h };
  s.harakatlar.push(yangi);
  return yangi;
}

// Direktorga xabar (keyin Telegram bot orqali yuboriladi).
export function xabar(s, matn, tur = 'info') {
  s.xabarlar.push({ id: yangiId('m'), ts: Date.now(), tur, matn, oqildi: false });
}

export const ochiqSmena = (s, filialId) => s.smenalar.find((m) => m.filialId === filialId && !m.yopildi) || null;
export const oxirgiYopilgan = (s, filialId) => s.smenalar.filter((m) => m.filialId === filialId && m.yopildi && !m.qolda).sort((a, b) => b.yopildi - a.yopildi)[0] || null;

const hamyonTekshir = (h) => { if (!H.NAQD_HAMYON.includes(h)) throw new Error('Hamyonni tanlang: Seyf yoki Uy'); };
// Teskari yozuv (tuzatish): asl yozuv bekor deb belgilanadi, hamyonlar qaytadi.
function teskari(s, h, izoh, kim) {
  const d = {};
  Object.entries(h.d || {}).forEach(([k, v]) => { if (v) d[k] = -v; });
  h.bekor = true;
  return harakat(s, { tur: 'tuzatish', izoh, summa: h.summa != null ? -h.summa : undefined, d, asl: h.id, aslTur: h.tur, filialId: h.filialId }, kim);
}
const egasi = (sm, xodimId) => { if (sm.xodimId !== xodimId) throw new Error('Bu smena sizniki emas'); };

// Smenani ochish: oldingi smena qoldirgan pul tasdiqlanadi; farq bo'lsa — direktorga (quti hamyon emas).
export function smenaOchish(s, xodimId, sanalganStr) {
  const x = H.ishdagi(xodim(s, xodimId), s);
  if (!x || x.rol !== 'sotuvchi') throw new Error('Xodim topilmadi');
  return smenaOchishIchki(s, x, sanalganStr);
}
// Joy tanlab ochish (SQL smena_ochish_joy): 'qoshimcha' — direktor belgilagan ikkinchi ish joyida.
export function smenaOchishJoy(s, xodimId, sanalganStr, joy) {
  if (joy !== 'qoshimcha') return smenaOchish(s, xodimId, sanalganStr);
  const z = xodim(s, xodimId);
  if (!z || z.rol !== 'sotuvchi') throw new Error('Xodim topilmadi');
  if (!z.qoshimchaFilial) throw new Error('Ikkinchi ish joyi belgilanmagan — direktordan so\'rang');
  return smenaOchishIchki(s, { ...H.ishdagi(z, s), filialId: z.qoshimchaFilial, smena: z.qoshimchaSmena }, sanalganStr);
}
function smenaOchishIchki(s, x, sanalganStr) {
  const xodimId = x.id;
  if (s.smenalar.some((m) => m.xodimId === xodimId && !m.yopildi && m.filialId !== x.filialId)) throw new Error('Sizda boshqa joyda ochiq smena bor — avval uni yoping');
  const band = ochiqSmena(s, x.filialId);
  if (band) throw new Error('Bu filialda smena ochiq: ' + (xodim(s, band.xodimId) || {}).ism);
  const sanalgan = H.pul(sanalganStr);
  if (sanalgan == null) throw new Error('Kassadagi pulni kiriting');
  const prev = oxirgiYopilgan(s, x.filialId);
  const kutilgan = prev ? prev.qoldirildi : 0;
  const sm = { id: yangiId('s'), filialId: x.filialId, nom: x.smena, xodimId, ochildi: Date.now(), ochilishPul: sanalgan, ochilishKutilgan: kutilgan, xarajatlar: [], olindi: [], yopildi: null };
  s.smenalar.push(sm);
  if (sanalgan !== kutilgan) {
    xabar(s, filial(s, x.filialId).nom + ': ' + x.ism + ' smenani ochdi, kassada ' + H.som(sanalgan) + ' (kutilgan ' + H.som(kutilgan) + ', farq ' + H.som(sanalgan - kutilgan) + ')', 'ogoh');
  }
  return sm;
}

export function xarajatQosh(s, smenaId, summaStr, izoh, xodimId) {
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (!sm || sm.yopildi) throw new Error('Ochiq smena topilmadi');
  egasi(sm, xodimId);
  const summa = H.pul(summaStr);
  if (!summa || summa <= 0) throw new Error('Summani kiriting');
  if (!String(izoh || '').trim()) throw new Error('Nima uchun ekanini yozing');
  const h = harakat(s, { ...H.xarajatHarakati(sm, summa, String(izoh).trim()), smenaId }, xodimId);
  sm.xarajatlar.push({ summa, izoh: String(izoh).trim(), ts: Date.now(), harakatId: h.id });
}

// Direktor ochiq smena qutisidan pul oladi (masalan, ta'minotchiga berish uchun) — smena kamomadga chiqmaydi.
export function smenadanOlish(s, smenaId, summaStr, hamyon, direktorId) {
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (!sm || sm.yopildi) throw new Error('Ochiq smena topilmadi');
  hamyonTekshir(hamyon);
  const summa = H.pul(summaStr);
  if (!summa || summa <= 0) throw new Error('Summani kiriting');
  sm.olindi = sm.olindi || [];
  const h = harakat(s, { tur: 'olindi', izoh: 'Smena qutisidan olindi (' + filial(s, sm.filialId).nom + ')', summa, d: { [hamyon]: summa }, smenaId, filialId: sm.filialId }, direktorId);
  sm.olindi.push({ summa, ts: Date.now(), hamyon, kim: direktorId, harakatId: h.id });
  xabar(s, filial(s, sm.filialId).nom + ': direktor qutidan ' + H.som(summa) + ' oldi', 'info');
}

export function smenaYopish(s, smenaId, forma, xodimId) {
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (!sm || sm.yopildi) throw new Error('Ochiq smena topilmadi');
  egasi(sm, xodimId);
  const t = H.yopishTekshir(forma, sm);
  if (t.xatolar.length) throw new Error(t.xatolar.join('. '));
  Object.assign(sm, t.qiymat, { yopildi: Date.now(), yopdi: xodimId });
  H.yopishHarakatlari(sm).forEach((h) => harakat(s, { ...h, smenaId }, xodimId));
  const f = H.farq(sm), x = xodim(s, sm.xodimId), fil = filial(s, sm.filialId).nom;
  if (f) xabar(s, fil + ': ' + x.ism + ' smenasi — ' + (f < 0 ? 'kamomad ' : 'ortiqcha ') + H.som(Math.abs(f)), 'ogoh');
  const top = H.topshiriladi(sm);
  sm.qabul = top ? { holat: 'kutilmoqda', summa: top } : { holat: 'yoq' };
  if (top) xabar(s, fil + ': ' + x.ism + ' ' + H.som(top) + ' topshirdi — qabul qiling', 'info');
  // Shu kunga savdo direktor tomonidan qo'lda ham kiritilgan bo'lsa — ogohlantirish (server smena_yopish bilan bir xil).
  if (s.smenalar.some((q) => q.qolda && !q.bekor && q.id !== sm.id && q.filialId === sm.filialId && q.nom === sm.nom && H.kunKey(q.yopildi) === H.kunKey(Date.now()))) {
    xabar(s, fil + ': ' + x.ism + ' ' + sm.nom + ' smenasini yopdi, lekin shu kunga savdo qo\'lda ham kiritilgan — savdo ikki marta sanalishi mumkin. Smenalar bo\'limida keraksizini bekor qiling', 'ogoh');
  }
  return sm;
}

// Direktor topshirilgan pulni qabul qiladi: Kassaga (seyf) yoki Uyga. Bir smena — bir marta.
// haqiqiyStr — direktor sanab qabul qilgan summa (bo'sh — topshirilgani). Kam chiqsa — xodim smenasida kamomad.
export function smenaQabul(s, smenaId, hamyon, direktorId, haqiqiyStr) {
  hamyonTekshir(hamyon);
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (sm && sm.bekor) throw new Error('Bu savdo bekor qilingan — pulini qabul qilib bo\'lmaydi');   // audit 4.2 (server bilan bir xil)
  if (!sm || !sm.qabul || sm.qabul.holat !== 'kutilmoqda') throw new Error('Qabul qilinadigan pul yo\'q');
  const top = sm.qabul.summa;
  const haqiqiy = haqiqiyStr == null || String(haqiqiyStr).trim() === '' ? top : H.pul(haqiqiyStr);
  if (!haqiqiy || haqiqiy <= 0) throw new Error('Qabul qilingan summani kiriting');
  if (haqiqiy > top * 2) throw new Error('Summa juda katta — tekshiring');
  const farq = haqiqiy - top;
  if (farq) {
    if (sm.sanalganXodim == null) sm.sanalganXodim = sm.sanalgan;
    sm.sanalgan += farq;
    xabar(s, filial(s, sm.filialId).nom + ': ' + (xodim(s, sm.xodimId) || {}).ism + ' ' + H.som(top) + ' topshirdi, qabulda ' + H.som(haqiqiy)
      + ' chiqdi — ' + (farq < 0 ? 'kamomad ' : 'ortiqcha ') + H.som(Math.abs(farq)), 'ogoh');
  }
  H.qabulHarakatlari(sm, hamyon, filial(s, sm.filialId).nom).forEach((h) => harakat(s, { ...h, smenaId }, direktorId));
  sm.qabul = { ...sm.qabul, summa: haqiqiy, holat: 'qabul', ts: Date.now(), kim: direktorId, hamyon };
  if (!sm.tasdiq) sm.tasdiq = Date.now();   // pulni qabul qilish = savdoni tasdiqlash
}

// ---- Savdo tasdig'i va direktor kiritadigan savdo (SQL: savdo_tasdiq, savdo_kiritish, savdo_bekor) ----
export function savdoTasdiq(s, smenaId) {
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (!sm || !sm.yopildi || sm.bekor) throw new Error('Yopilgan smena topilmadi');
  if (sm.tasdiq) throw new Error('Bu savdo allaqachon tasdiqlangan');
  sm.tasdiq = Date.now();
}

// f: { filialId, smena, xodimId (bo'sh — direktor), kun 'YYYY-MM-DD', naqd, karta, hamyon: kassa|uy|yoq }
export function savdoKiritish(s, f, direktorId, now = Date.now()) {
  const fl = filial(s, f.filialId);
  if (!fl) throw new Error('Filialni tanlang');
  const asosiy = fl.asosiy || fl.id === H.ASOSIY_FILIAL;
  const x = [];
  if (!['kunduzgi', 'tungi', 'kunlik'].includes(f.smena) || (!asosiy && f.smena !== 'kunlik')) x.push('Smenani tanlang');
  const bugun = H.kunKey(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.kun || '')) x.push('Kunni tanlang');
  else if (f.kun > bugun) x.push('Kelajakdagi kunga savdo yozib bo\'lmaydi');
  else if (f.kun < H.kunKey(now - 400 * 864e5)) x.push('Juda eski sana');
  const naqd = H.pul(f.naqd), karta = H.pul(f.karta);
  if (naqd == null) x.push('Naqd savdoni kiriting (bo\'lmasa — 0)');
  if (karta == null) x.push('Karta savdoni kiriting (bo\'lmasa — 0)');
  if (naqd != null && karta != null && naqd + karta === 0) x.push('Savdo summasini kiriting');
  if (naqd > 0 && !['kassa', 'uy', 'yoq'].includes(f.hamyon)) x.push('Naqd pul qayerda ekanini tanlang');
  const z = f.xodimId ? xodim(s, f.xodimId) : xodim(s, direktorId);
  // 02.12 audit: ishdan bo'shagan xodim — server bilan bir xil (audit_06: faqat faol).
  if (!z || z.faol === false || (z.rol === 'sotuvchi' && z.filialId !== f.filialId && z.qoshimchaFilial !== f.filialId)) x.push('Xodim bu filialda ishlamaydi');
  if (x.length) throw new Error(x.join('. '));
  // Bir kun + filial + smena — bitta yozuv. Xodimning ochiq smenasi ham hisobga olinadi (u yopilganda shu kunga yoziladi) — audit 4.4.
  // Audit 10.11 (A4 №9): asosiy filialda «Butun kun» kunduzgi/tungi bilan to'qnashadi (server savdo_kiritish bilan bir xil).
  const bir = s.smenalar.filter((m) => m.filialId === f.filialId && !m.bekor && (m.nom === f.smena || (asosiy && (m.nom === 'kunlik' || f.smena === 'kunlik'))));
  if (bir.some((m) => m.yopildi && H.kunKey(m.yopildi) === f.kun)) {
    throw new Error('Bu kunda ' + fl.nom + ' ' + f.smena + ' savdosi allaqachon yozilgan — Smenalar bo\'limiga qarang');
  }
  const ochiq = bir.find((m) => !m.yopildi && H.kunKey(m.ochildi) <= f.kun);
  if (ochiq) throw new Error(fl.nom + ' ' + f.smena + ' smenasi hozir ochiq (' + ((xodim(s, ochiq.xodimId) || {}).ism || '?') + ') — savdosi smena yopilganda yoziladi');
  const ts = f.kun === bugun ? now : new Date(f.kun + 'T12:00:00').getTime();
  const pulda = naqd > 0 && (f.hamyon === 'kassa' || f.hamyon === 'uy');
  const sm = { id: yangiId('s'), filialId: f.filialId, nom: f.smena, xodimId: z.id, ochildi: ts, ochilishPul: 0, ochilishKutilgan: 0,
    yopildi: ts, yopdi: direktorId, naqd, karta, sanalgan: naqd, qoldirildi: 0, kimga: 'direktor', xarajatlar: [], olindi: [],
    qolda: true, tasdiq: now, qabul: pulda ? { holat: 'qabul', summa: naqd, ts: now, kim: direktorId, hamyon: f.hamyon } : { holat: 'yoq' } };
  s.smenalar.push(sm);
  if (pulda) harakat(s, { tur: asosiy ? 'qabul' : 'filialdanPul', izoh: 'Savdo puli (' + fl.nom + ', direktor kiritdi)', summa: naqd, d: { [f.hamyon]: naqd }, filialId: fl.id, smenaId: sm.id, ts }, direktorId);
  if (karta > 0 && f.hamyon !== 'yoq') harakat(s, { tur: 'pos', izoh: 'POS (karta savdo)', summa: karta, d: { bank: karta }, filialId: fl.id, smenaId: sm.id, ts }, direktorId);
  return sm.id;
}

export function savdoBekor(s, smenaId, sabab, direktorId) {
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (!sm || !sm.yopildi || sm.bekor) throw new Error('Bekor qilinadigan savdo topilmadi');
  if (!String(sabab || '').trim()) throw new Error('Sababini yozing');
  // 28.10 (server bilan bir xil): xodim yopgan smena ham bekor qilinadi; faqat savdo pullari qaytadi, xarajat yozuvi qoladi.
  if (!sm.qolda && H.olinganJami(sm) > 0) throw new Error('Bu smenadan kassadan pul olingan — bekor qilib bo\'lmaydi. Summani «Savdoni tuzatish» bilan to\'g\'rilang');
  // Pul auditi 28.10 (server bilan bir xil): kassasi naqd savdoga teng bo'lmagan xodim smenasi bekor qilinmaydi.
  if (!sm.qolda && ((sm.ochilishPul || 0) || (sm.qoldirildi || 0) || H.xarajatJami(sm) > 0 || (sm.qabul && sm.qabul.holat === 'qabul' && sm.qabul.summa !== sm.naqd))) {
    throw new Error('Bu smenada boshlang\'ich pul, kassada qoldirilgan pul, xarajat yoki naqddan boshqa summa qabul qilingan — bekor qilib qayta kiritilsa seyf noto\'g\'ri bo\'ladi. «Savdoni tuzatish»dan foydalaning');
  }
  s.harakatlar.filter((h) => h.smenaId === sm.id && ['pos', 'qabul', 'filialdanPul'].includes(h.tur) && !h.bekor).forEach((h) => {
    Object.assign(teskari(s, h, 'Bekor qilindi: ' + h.izoh + ' — ' + String(sabab).trim(), direktorId), { smenaId: sm.id, ts: h.ts });   // asl kuniga (28.10)
  });
  sm.bekor = true;
  sm.bekorSabab = String(sabab).trim();
  if (sm.qabul) sm.qabul = { holat: 'yoq' };   // bekor savdoni qayta "qabul qilib" bo'lmasin (audit 4.2)
}

// 02.12 (SQL savdo_smena_ozgartir): direktor kiritgan savdoning smenasi / kim ishlagani — bekor + qayta kiritish, bitta amal
// (xato bo'lsa hech narsa o'zgarmaydi). Summa va kun o'sha.
const SMENA_SOZ = { kunduzgi: 'kunduzgi', tungi: 'tungi', kunlik: 'butun kun' };
export function savdoSmenaOzgartir(s, smenaId, nom, xodimId, direktorId) {
  const dir = xodim(s, direktorId);
  if (!dir || dir.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (!sm || !sm.yopildi || sm.bekor) throw new Error('Savdo topilmadi (yoki bekor qilingan)');
  if (!sm.qolda) throw new Error('Xodim yopgan smenaning smenasi o\'zgartirilmaydi — «Bekor qilish» va qayta kiriting');
  const fl = filial(s, sm.filialId);
  if (!fl || !(fl.asosiy || fl.id === H.ASOSIY_FILIAL)) throw new Error('Bu filialda smena bitta — o\'zgartiradigan narsa yo\'q');
  if (!SMENA_SOZ[nom]) throw new Error('Smenani tanlang');
  const kim = xodimId || direktorId;
  if (nom === sm.nom && kim === sm.xodimId) throw new Error('Hech narsa o\'zgarmadi');
  const qh = (sm.qabul && sm.qabul.holat) || 'yoq';
  if (qh !== 'qabul' && qh !== 'yoq') throw new Error('Bu savdo puli hali qabul qilinmagan — avval qabul qiling');
  const hamyon = qh === 'qabul' ? sm.qabul.hamyon
    : s.harakatlar.some((h) => h.smenaId === sm.id && h.tur === 'pos' && !h.bekor) ? 'kassa' : 'yoq';
  const zaxira = JSON.parse(JSON.stringify({ smenalar: s.smenalar, harakatlar: s.harakatlar }));
  try {
    savdoBekor(s, sm.id, nom !== sm.nom ? 'Smena o\'zgartirildi: ' + SMENA_SOZ[sm.nom] + ' → ' + SMENA_SOZ[nom] : 'Kim ishlagani o\'zgartirildi', direktorId);
    return savdoKiritish(s, { filialId: sm.filialId, smena: nom, xodimId: kim, kun: H.kunKey(sm.yopildi), naqd: String(sm.naqd || 0), karta: String(sm.karta || 0), hamyon }, direktorId);
  } catch (e) {
    s.smenalar = zaxira.smenalar; s.harakatlar = zaxira.harakatlar;
    throw e;
  }
}

// Yopilgan smena savdosini tuzatish (SQL savdo_tuzatish): faqat direktor; bekor qilinmagan smena.
// Karta — POS yozuvi teskari + yangi; naqd — direktor kiritgan savdoda seyf/uy yozuvi teskari + yangi, xodim smenasida faqat hisob
// (kamomad qayta hisoblanadi). Kim, qachon, nima uchun — smenada; sherikka xabar.
export function savdoTuzatish(s, smenaId, naqdStr, kartaStr, sabab, kim) {
  const dir = xodim(s, kim);
  if (!dir || dir.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  const sm = s.smenalar.find((m) => m.id === smenaId);
  if (!sm || !sm.yopildi) throw new Error('Yopilgan smena topilmadi');
  if (sm.bekor) throw new Error('Bu savdo bekor qilingan — tuzatib bo\'lmaydi');
  const naqd = H.pul(naqdStr), karta = H.pul(kartaStr), sb = String(sabab || '').trim().replace(/\s+/g, ' ').slice(0, 300);
  const x = [];
  if (naqd == null) x.push('Naqd savdoni kiriting (bo\'lmasa — 0)');
  if (karta == null) x.push('Karta savdoni kiriting (bo\'lmasa — 0)');
  if (sb.length < 2) x.push('Sababini yozing');
  if (x.length) throw new Error(x.join('. '));
  const eski = { naqd: sm.naqd || 0, karta: sm.karta || 0 };
  if (eski.naqd === naqd && eski.karta === karta) throw new Error('Summalar o\'zgarmagan');
  if (sm.qolda && naqd + karta === 0) throw new Error('Savdo 0 bo\'lsa — "Bekor qilish" ni ishlating');
  const fl = filial(s, sm.filialId) || { nom: sm.filialId };
  const izoh = (h) => 'Savdo tuzatildi: ' + h.izoh + ' — ' + sb;
  const shu = (turlar) => s.harakatlar.filter((h) => h.smenaId === sm.id && turlar.includes(h.tur) && !h.bekor);
  // Daftar shu smena puliga ergashadimi: xodim smenasi — ha; qo'lda kiritilgan — "hisobda bor" (hamyonsiz) bo'lmasa.
  const kuzatadi = !sm.qolda || s.harakatlar.some((h) => h.smenaId === sm.id && h.tur !== 'tuzatish');
  if (naqd !== eski.naqd && sm.qolda && !(sm.qabul && ['qabul', 'kutilmoqda'].includes(sm.qabul.holat)) && kuzatadi && naqd > 0) {
    throw new Error('Bu savdoda naqd pul qaysi hamyonga tushgani noma\'lum — savdoni bekor qilib, qaytadan kiriting');
  }
  if (karta !== eski.karta && kuzatadi) {
    // Tuzatish asl savdo kuniga yoziladi (28.10, server savdo_tuzatish bilan bir xil).
    shu(['pos']).forEach((h) => { Object.assign(teskari(s, h, izoh(h), kim), { smenaId: sm.id, ts: h.ts }); });
    if (karta > 0) harakat(s, { tur: 'pos', izoh: 'POS (karta savdo, tuzatildi)', summa: karta, d: { bank: karta }, filialId: sm.filialId, smenaId: sm.id, ts: sm.yopildi }, kim);
  }
  if (naqd !== eski.naqd && sm.qolda && sm.qabul) {
    if (sm.qabul.holat === 'qabul') {
      const qb = shu(['qabul', 'filialdanPul']).at(-1);
      if (qb) Object.assign(teskari(s, qb, izoh(qb), kim), { smenaId: sm.id, ts: qb.ts });
      if (naqd > 0) {
        const tur = qb ? qb.tur : (fl.asosiy || fl.id === H.ASOSIY_FILIAL ? 'qabul' : 'filialdanPul');
        harakat(s, { tur, izoh: 'Savdo puli (' + fl.nom + ', tuzatildi)', summa: naqd, d: { [sm.qabul.hamyon]: naqd }, filialId: sm.filialId, smenaId: sm.id, ts: qb ? qb.ts : sm.yopildi }, kim);
        sm.qabul = { ...sm.qabul, summa: naqd, ts: Date.now(), kim };
      } else sm.qabul = { holat: 'yoq' };
    } else if (sm.qabul.holat === 'kutilmoqda') sm.qabul = naqd > 0 ? { holat: 'kutilmoqda', summa: naqd } : { holat: 'yoq' };
  }
  sm.naqd = naqd; sm.karta = karta;
  if (sm.qolda) sm.sanalgan = naqd;
  // Holatdagi ko'rinish (server smena_json → tuzatishlar) bilan bir xil.
  sm.tuzatishlar = [...(sm.tuzatishlar || []), { ts: Date.now(), kim, eskiNaqd: eski.naqd, eskiKarta: eski.karta, naqd, karta, sabab: sb }];
  xabar(s, fl.nom + ': ' + ((xodim(s, sm.xodimId) || {}).ism || '?') + ' ' + sm.nom + ' smenasi (' + new Date(sm.yopildi).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
    + ') savdosi tuzatildi — naqd ' + H.som(eski.naqd) + ' → ' + H.som(naqd) + ', karta ' + H.som(eski.karta) + ' → ' + H.som(karta) + '. Sabab: ' + sb + ' (' + dir.ism + ')', 'ogoh');
  return sm.id;
}

// Qarz yozish. Limitdan oshsa — direktor ruxsatini kutadi (holat 'ruxsat'). Limitda ruxsat kutayotganlar ham hisoblanadi.
export function qarzYozish(s, xodimId, forma, now = Date.now()) {
  const x = H.ishdagi(xodim(s, xodimId), s);
  if (!x || x.rol !== 'sotuvchi') throw new Error('Xodim topilmadi');
  const t = H.qarzTekshir(forma, s.qarzlar.filter((q) => q.holat === 'ochiq' || q.holat === 'ruxsat'), xodimId, s.sozlama, now);
  if (t.xatolar.length) throw new Error(t.xatolar.join('. '));
  const q = { id: yangiId('q'), ...t.qiymat, berildi: now, xodimId, filialId: x.filialId, tolovlar: [], holat: t.limit ? 'ruxsat' : 'ochiq', izoh: t.limit || '' };
  s.qarzlar.push(q);
  if (t.limit) xabar(s, x.ism + ' qarz yozmoqchi: ' + q.ism + ', ' + H.som(q.summa) + ' — ' + t.limit, 'sorov');
  t.ogohlantirish.forEach((o) => xabar(s, x.ism + ' → ' + q.ism + ': ' + o, 'ogoh'));
  return { qarz: q, limit: t.limit, ogohlantirish: t.ogohlantirish };
}

// Ruxsat berilsa — muddat ruxsat kunidan boshlanadi. Rad etilsa — xodim ro'yxatida "rad etildi" bo'lib qoladi.
export function qarzRuxsat(s, qarzId, ruxsat, now = Date.now()) {
  const q = s.qarzlar.find((z) => z.id === qarzId);
  if (!q || q.holat !== 'ruxsat') throw new Error('Ruxsat kutayotgan qarz topilmadi');
  q.holat = ruxsat ? 'ochiq' : 'rad';
  q.hal = now;
  // Audit 11.11 (server bilan bir xil): berilgan vaqt o'zgarmaydi (kassa smenasi shunga qaraydi), muddat — ruxsatdan boshlab.
  if (ruxsat) q.muddat = now + q.muddatKun * 864e5;
}

// Faqat direktor yopadi; qisman bo'lishi mumkin; pul Kassa yoki Uyga — kirim.
export function qarzUndirish(s, qarzId, summaStr, hamyon, direktorId) {
  hamyonTekshir(hamyon);
  const q = s.qarzlar.find((z) => z.id === qarzId);
  if (!q || q.holat !== 'ochiq') throw new Error('Ochiq qarz topilmadi');
  // 09.11 (audit): xodimdagi to'lov bor — avval o'sha pul qabul qilinsin (SQL qarz_undirish bilan bir xil).
  if ((q.pullar || []).some((p) => p.holat === 'xodimda')) throw new Error("Bu qarz bo'yicha xodimda qabul qilinmagan to'lov bor — avval «Qarz pullari»ni qabul qiling");
  const t = H.undirishTekshir(q, summaStr);
  if (t.xato) throw new Error(t.xato);
  const h = harakat(s, { tur: 'kirim', izoh: 'Qarz qaytdi: ' + q.ism, summa: t.summa, d: { [hamyon]: t.summa }, qarzId }, direktorId);
  q.tolovlar.push({ summa: t.summa, ts: Date.now(), hamyon, harakatId: h.id });
  if (t.toliq) { q.holat = 'undirildi'; q.hal = Date.now(); }
}

export function qarzQrYoq() { throw new Error('QR faqat Telegram ilovasida (serverda) ishlaydi'); }
// 19.12: bemor boti (sinov rejimi) — QR havolasi o'ylab topilgan, holat «skanerlanmagan». Haqiqiy QR — serverda (bemor_qr).
export function bemorQr(s, bemorId, dorilar) {
  if (!Array.isArray(dorilar) || !dorilar.length) throw new Error('Dorilar ro\'yxati bo\'sh');
  if (dorilar.length > 20) throw new Error('Dorilar juda ko\'p (20 tagacha)');
  return { id: '00000000-0000-4000-8000-00000000b0b0', kod: '0123456789abcdef', soat: 2, havola: 'https://t.me/Nexus_apteka_bot?start=b0123456789abcdef' };
}
export function bemorQrHolat() { return { skanerlandi: false, ulandi: false, qarindosh: false, eskirdi: false }; }
// Xodim: mijoz to'ladi — pul xodimda; qisman bo'lsa qolganiga yangi muddat (3/7/14/30 kun).
export function qarzTolov(s, xodimId, qarzId, summaStr, muddatKun, now = Date.now()) {
  const q = s.qarzlar.find((z) => z.id === qarzId);
  if (!q || q.xodimId !== xodimId) throw new Error("Qarz topilmadi — faqat o'zingiz yozgan qarzga to'lov kiritiladi");
  if (q.holat !== 'ochiq') throw new Error('Ochiq qarz topilmadi');
  const summa = H.pul(summaStr);
  if (!summa || summa <= 0) throw new Error('Summani kiriting');
  const qol = H.qarzQoldiq(q);
  if (qol <= 0) throw new Error("Bu qarz to'liq to'langan");
  if (summa > qol) throw new Error("Summa qoldiqdan ko'p — qoldiq " + H.som(qol));
  let yangiMuddat = null;
  const eskiMuddat = q.muddat || null;
  if (qol - summa > 0) {
    if (![3, 7, 14, 30].includes(Number(muddatKun))) throw new Error("Qolganini qachon to'lashini tanlang (muddat)");
    yangiMuddat = now + Number(muddatKun) * 864e5;
    q.muddat = yangiMuddat;
  }
  q.pullar = q.pullar || [];
  const pul = { id: yangiId('p'), summa, ts: now, holat: 'xodimda', mijoz: null, xodimId, qabulTs: null, yangiMuddat, eskiMuddat };
  q.pullar.push(pul);
  return { id: pul.id, qoldiq: qol - summa, toliq: qol === summa, chatBor: false };
}
export function qarzPulBekor(s, xodimId, pulId) {
  const x = xodim(s, xodimId);
  for (const q of s.qarzlar) {
    const p = (q.pullar || []).find((z) => z.id === pulId);
    if (!p) continue;
    if (!x || (x.rol !== 'direktor' && p.xodimId !== xodimId)) break;
    if (p.holat !== 'xodimda') throw new Error("Direktor qabul qilgan yoki bekor qilingan to'lov — o'zgartirib bo'lmaydi");
    if (p.mijoz === 'tasdiqladi' && x.rol !== 'direktor') throw new Error("Mijoz bu to'lovni botda tasdiqlagan — bekor qilishni faqat direktor qiladi");
    if (p.yangiMuddat && q.muddat === p.yangiMuddat) q.muddat = p.eskiMuddat || null;
    p.holat = 'bekor';
    q.pullar = q.pullar.filter((z) => z !== p);
    return { qoldiq: H.qarzQoldiq(q) };
  }
  throw new Error("To'lov topilmadi");
}
// Direktor: xodimdagi hamma qarz pulini qabul qiladi — har to'lov alohida kirim.
export function qarzPulQabul(s, direktorId, xodimId, hamyon, jami0) {
  hamyonTekshir(hamyon);
  const z = xodim(s, xodimId);
  if (!z) throw new Error('Xodim topilmadi');
  const r = H.xodimdagiPullar(s.qarzlar, xodimId);
  if (H.pul(jami0) !== r.reduce((a, x) => a + x.pul.summa, 0)) throw new Error("Xodimdagi qarz puli o'zgardi (yangi to'lov yozilgan yoki bekor qilingan) — ro'yxatni qayta ko'ring");
  if (!r.length) throw new Error("Qabul qilinadigan qarz puli yo'q");
  let jami = 0;
  r.forEach(({ qarz: q, pul: p }) => {
    const h = harakat(s, { tur: 'kirim', izoh: 'Qarz qaytdi: ' + q.ism + ' (' + z.ism + ' topshirdi)', summa: p.summa, d: { [hamyon]: p.summa }, qarzId: q.id }, direktorId);
    q.tolovlar.push({ summa: p.summa, ts: p.ts, hamyon, harakatId: h.id });
    p.holat = 'qabul'; p.qabulTs = Date.now();
    jami += p.summa;
  });
  new Set(r.map((z2) => z2.qarz)).forEach((q) => {
    if (q.holat === 'ochiq' && H.qarzQoldiq(q) <= 0 && !(q.pullar || []).some((p) => p.holat === 'xodimda')) { q.holat = 'undirildi'; q.hal = Date.now(); }
  });
  return { soni: r.length, summa: jami };
}
export function qarzBekor(s, qarzId, now = Date.now()) {
  const q = s.qarzlar.find((z) => z.id === qarzId);
  if (!q || (q.holat !== 'ochiq' && q.holat !== 'ruxsat')) throw new Error('Ochiq qarz topilmadi');
  if ((q.tolovlar || []).length || (q.pullar || []).some((p) => p.holat !== 'bekor')) throw new Error("To'lovi bor qarzni bekor qilib bo'lmaydi — avval to'lovlarni bekor qiling");
  q.holat = 'rad'; q.hal = now; q.izoh = 'Direktor bekor qildi';
}

export function avansBerish(s, xodimId, summaStr, hamyon, direktorId, oy) {
  hamyonTekshir(hamyon);
  const x = xodim(s, xodimId);
  const summa = H.pul(summaStr);
  if (!x || !summa || summa <= 0) throw new Error('Summani kiriting');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(oy || '')) throw new Error('Oy noto\'g\'ri');
  const qoldi = H.oyOxiri(x, oy);
  if (summa > qoldi) throw new Error('Avans oylik qoldig\'idan (' + H.som(qoldi) + ') oshmasin');
  x.avanslar = x.avanslar || [];
  const h = harakat(s, { tur: 'xarajat', izoh: 'Avans: ' + x.ism, summa, d: { [hamyon]: -summa } }, direktorId);
  x.avanslar.push({ summa, ts: Date.now(), oy, hamyon, harakatId: h.id });
}

// Xato yozuvni bekor qilish: o'chirilmaydi, teskari yozuv qo'shiladi (tarix saqlanadi). Server (yozuv_bekor) bilan bir xil:
// smena qabuli bekor bo'lsa — pul yana "qabul kutilmoqda"; qaytgan qarz — qarz yana ochiq; ta'minotchiga to'lov — amal ham bekor;
// smena xarajati yoki direktor qutidan olgani — smena hisobidan chiqadi; avans — oylik qoldig'iga qaytadi. Karta savdo (POS) — yo'q.
export function yozuvBekor(s, harakatId, sabab, kim) {
  const h = s.harakatlar.find((x) => x.id === harakatId);
  if (!h || h.bekor || h.tur === 'tuzatish') throw new Error('Bekor qilinadigan yozuv topilmadi');
  if (h.tur === 'pos') throw new Error('Karta savdosi smena bilan birga yoziladi — uni alohida bekor qilib bo\'lmaydi');
  // 11.11 (pul auditi): kartaga o'tkazma yozuvi (h.otk) — faqat Kassa nazoratidan (server yozuv_bekor bilan bir xil matn).
  if (h.otk) throw new Error('Bu — kartaga o\'tkazma yozuvi. Xato «tushdi» bo\'lsa: Pul → Kassa nazorati → «Tushgan o\'tkazmalar» → «Tushmadi deb tuzatish» (savdo va Uy hamyoni birga to\'g\'rilanadi)');
  const sb = String(sabab || '').trim();
  if (!sb) throw new Error('Sababini yozing');
  teskari(s, h, 'Bekor qilindi: ' + (h.izoh || '') + ' — ' + sb, kim);
  s.xodimlar.forEach((x) => (x.avanslar || []).forEach((a) => { if (a.harakatId === h.id) a.bekor = true; }));
  const sm = h.smenaId ? s.smenalar.find((m) => m.id === h.smenaId) : null;
  if (sm && !sm.bekor && (h.tur === 'qabul' || h.tur === 'filialdanPul') && sm.qabul && sm.qabul.holat === 'qabul') sm.qabul = { holat: 'kutilmoqda', summa: sm.qabul.summa };
  if (sm && (h.tur === 'xarajat' || h.tur === 'olindi')) {
    sm.xarajatlar = (sm.xarajatlar || []).filter((z) => z.harakatId !== h.id);
    sm.olindi = (sm.olindi || []).filter((z) => z.harakatId !== h.id);
  }
  const q = h.qarzId ? s.qarzlar.find((z) => z.id === h.qarzId) : null;
  if (q) {
    q.tolovlar = (q.tolovlar || []).filter((t) => t.harakatId !== h.id);
    if (q.holat === 'undirildi') { q.holat = 'ochiq'; delete q.hal; }
  }
  const t = h.taminotchiId ? s.taminotchilar.find((z) => z.id === h.taminotchiId) : null;
  const a = t && t.amallar.find((z) => z.harakatId === h.id);
  if (a) { a.bekor = true; a.bekorSabab = sb; }
}

// Boshlang'ich qoldiqlar (tizim ishga tushgan kun): faqat Seyf va Uy — bank kerak emas. Bo'sh maydon — xato (0 emas).
// Daftarda yozuv bo'lsa — butun balans siljiydi: eski → yangi tarixga yoziladi va direktorlarga ogohlantirish (audit 4.3, SQL bilan bir xil).
export function boshlangichSaqla(s, f, kim) {
  const k = H.pul(f.kassa), u = H.pul(f.uy);
  if (k == null) throw new Error(String(f.kassa == null ? '' : f.kassa).trim() ? 'Seyfdagi summa noto\'g\'ri' : 'Seyfdagi pulni yozing (bo\'lmasa — 0)');
  if (u == null) throw new Error(String(f.uy == null ? '' : f.uy).trim() ? 'Uydagi summa noto\'g\'ri' : 'Uydagi pulni yozing (bo\'lmasa — 0)');
  const eski = { kassa: 0, uy: 0, ...s.sozlama.boshlangich };
  if (eski.kassa === k && eski.uy === u) return;
  s.sozlama.boshlangich = { kassa: k, uy: u };
  if (!s.harakatlar.length) return;   // birinchi marta — jim
  s.boshlangichTarix = [...(s.boshlangichTarix || []), { ts: Date.now(), kim, eski: { kassa: eski.kassa, uy: eski.uy }, yangi: { kassa: k, uy: u } }];
  xabar(s, ((xodim(s, kim) || {}).ism || 'Direktor') + ' boshlang\'ich pulni o\'zgartirdi: seyf ' + H.som(eski.kassa) + ' → ' + H.som(k)
    + ', uy ' + H.som(eski.uy) + ' → ' + H.som(u) + '. Daftarda yozuvlar bor — hamyon qoldiqlari ham shuncha o\'zgardi', 'ogoh');
}

// Sanash (SQL sanash): haqiqiy pul − hisob = farq; farq bo'lsa — daftarga tuzatish yozuvi (kam — "Boshqa" xarajat, ko'p — kirim).
// Farq shu paytdagi holatdan hisoblanadi (telefondagi eski ko'rinishdan emas). Qaytaradi: farq (0 — yozuv yo'q).
export function sanash(s, hamyon, haqiqiyStr, izoh, kim) {
  hamyonTekshir(hamyon);
  const haqiqiy = H.pul(haqiqiyStr);
  if (haqiqiy == null) throw new Error('Sanab chiqqan summani yozing');
  const fq = haqiqiy - H.qoldiq(s, hamyon);
  const y = H.sanashYozuvi(hamyon, fq, izoh);   // SQL bilan bir xil izoh
  if (y) harakat(s, y, kim);
  return fq;
}

// ---- Kunlik daftar: xarajat, kirim (savdodan tashqari), pul ko'chirish ----
const HAMYON = { kassa: 'Seyf', uy: 'Uy', bank: 'Bank' };

export function yozuv(s, f, kim) {
  const summa = H.pul(f.summa);
  if (!summa || summa <= 0) throw new Error('Summani kiriting');
  if (f.tur === 'xarajat' || f.tur === 'kirim') {
    hamyonTekshir(f.hamyon);
    if (!String(f.izoh || '').trim()) throw new Error(f.tur === 'xarajat' ? 'Nima uchun ekanini yozing' : 'Qayerdan kelganini yozing');
    harakat(s, { tur: f.tur, izoh: String(f.izoh).trim(), summa, d: { [f.hamyon]: f.tur === 'xarajat' ? -summa : summa } }, kim);
    return;
  }
  if (f.tur === 'kochirish') {
    if (!H.KOCHIRISH.some(([x, y]) => x === f.dan && y === f.ga)) throw new Error('Bu yo\'nalishda ko\'chirish mumkin emas (Seyf ↔ Uy, Seyf/Uy → Bank)');
    const lbl = f.dan === 'kassa' && f.ga === 'uy' ? 'Direktor oldi' : HAMYON[f.dan] + ' → ' + HAMYON[f.ga];
    harakat(s, { tur: 'kochirish', izoh: lbl + (String(f.izoh || '').trim() ? ' · ' + String(f.izoh).trim() : ''), summa, d: { [f.dan]: -summa, [f.ga]: summa } }, kim);
    return;
  }
  throw new Error('Yozuv turini tanlang');
}

// ---- Ta'minotchilar ----
export function taminotchiQosh(s, f) {
  const nom = String(f.nom || '').trim();
  if (nom.length < 2) throw new Error('Ta\'minotchi nomini kiriting');
  if (s.taminotchilar.some((t) => t.nom.toLowerCase() === nom.toLowerCase())) throw new Error('Bunday ta\'minotchi bor');
  const boshlangich = String(f.boshlangichQarz || '').trim() ? H.pul(f.boshlangichQarz) : 0;
  if (boshlangich == null) throw new Error('Boshlang\'ich qarz noto\'g\'ri');
  const t = { id: yangiId('t'), nom, yuridik: !!f.yuridik, boshlangichQarz: boshlangich, ulangan: false, amallar: [] };
  s.taminotchilar.push(t);
  return t;
}

const tamin = (s, id) => { const t = s.taminotchilar.find((x) => x.id === id); if (!t) throw new Error('Ta\'minotchi topilmadi'); return t; };

// Dori ro'yxati berilsa — summa qatorlar yig'indisi (soni × dona narxi); ro'yxatsiz — faqat jami summa.
// filial — qaysi filialga keldi (10.11, SQL xarid_sana 7 argumentli): ixtiyoriy, bo'lsa — mavjud filial.
export function xarid(s, tId, summaStr, izoh, kim, rows = [], sana = null, filial = null) {
  const t = tamin(s, tId);
  const kun = taSana(sana);
  const fil = String(filial || '').trim() || null;
  if (fil && !(s.filiallar || []).some((f) => f.id === fil)) throw new Error('Filial topilmadi — ro\'yxatdan tanlang');
  const r = H.xaridQatorlar(rows);
  if (r.xato) throw new Error(r.xato);
  const summa = r.qatorlar.length ? r.jami : H.pul(summaStr);
  if (!summa || summa <= 0) throw new Error('Xarid summasini kiriting');
  summaChegara(summa);
  // Ta'minotchi ulanmagan — darhol "ok", lekin avto (u tasdiqlamagan; SQL taminot_amal_yangi).
  const a = { id: yangiId('a'), tur: 'xarid', summa, izoh: String(izoh || '').trim() || 'Dori xaridi', ts: Date.now(), kim, holat: t.ulangan ? 'kutish' : 'ok' };
  if (!t.ulangan) a.avto = true;
  a.sana = kun || H.kunKey(a.ts);
  if (fil) a.filialId = fil;
  if (r.qatorlar.length) a.qatorlar = r.qatorlar.map((q) => ({ ...q, summa: q.soni * q.narx }));
  t.amallar.push(a);
  taDoriEsla(t, a);
}
// «Qachon olib keldi» (SQL ilova.taminot_sana): bo'sh — bugun; oxirgi 90 kun, kelajak emas.
function taSana(sana) {
  const v = String(sana || '').trim();
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || H.kunKey(Date.parse(v + 'T12:00:00+05:00')) !== v) throw new Error('Sana noto\'g\'ri — kalendardan tanlang');
  const bugun = H.kunKey(Date.now());
  if (v > bugun) throw new Error('Sana kelajakda bo\'lmasin');
  if (v < H.kunQosh(bugun, -90)) throw new Error('Sana 90 kundan eski — boshlang\'ich qarzga qo\'shing yoki direktorga ayting');
  return v;
}
// Xariddagi dorilar — ta'minotchi ro'yxatiga (SQL trigger taminot_dori_eslab).
function taDoriEsla(t, a) {
  t.dorilar = t.dorilar || [];
  for (const q of a.qatorlar || []) {
    const k = H.qidiruvKalit(q.dori);
    const d = t.dorilar.find((x) => H.qidiruvKalit(x.nom) === k);
    if (d) { d.narx = q.narx; d.n = (d.n || 0) + 1; } else t.dorilar.push({ nom: q.dori, narx: q.narx, n: 1 });
  }
}
// Direktor: ro'yxatga qo'shish / olib tashlash (SQL ilova.taminot_dori).
export function taminotDori(s, tId, nom, bor) {
  const t = tamin(s, tId);
  const v = String(nom || '').trim().replace(/\s+/g, ' ');
  if (v.length < 2) throw new Error('Dori nomini yozing');
  t.dorilar = t.dorilar || [];
  const k = H.qidiruvKalit(v), i = t.dorilar.findIndex((x) => H.qidiruvKalit(x.nom) === k);
  if (bor && i < 0) t.dorilar.push({ nom: v, n: 0 });
  if (bor && i >= 0) t.dorilar[i].nom = v;   // server ham: nomi yangilanadi
  if (!bor && i >= 0) t.dorilar.splice(i, 1);
  return i >= 0 || bor ? 1 : 0;
}
// Bitta yozuv 100 mlrd so'mdan oshmaydi (SQL taminot_amal_yangi).
const summaChegara = (v) => { if (v > 100000000000) throw new Error('Summa juda katta — 100 mlrd so\'mdan oshmasin'); };

// To'lov bir nechta hamyondan; ta'minotchi qarzi jami summaga kamayadi. Ta'minotchi hamyonlarni ko'rmaydi.
export function tolov(s, tId, manbalar, izoh, kim) {
  const t = tamin(s, tId);
  const r = H.tolovTekshir(manbalar);
  if (r.xato) throw new Error(r.xato);
  const parts = Object.entries(r.manbalar).map(([k, v]) => HAMYON[k].toLowerCase() + 'dan ' + H.som(v));
  const d = {};
  Object.entries(r.manbalar).forEach(([k, v]) => { d[k] = -v; });
  const h = harakat(s, { tur: 'tolov', izoh: t.nom + ' — to\'lov' + (String(izoh || '').trim() ? ' · ' + String(izoh).trim() : '') + ' (' + parts.join(' + ') + ')', summa: r.jami, d, taminotchiId: t.id }, kim);
  t.amallar.push({ id: yangiId('a'), tur: 'tolov', summa: r.jami, izoh: String(izoh || '').trim() || 'To\'lov', ts: Date.now(), kim, holat: t.ulangan ? 'kutish' : 'ok', manbalar: r.manbalar, harakatId: h.id, ...(t.ulangan ? {} : { avto: true }) });
}

// Ta'minotchi tarixidan bekor qilish: to'lov — daftardagi yozuvi bilan (hamyonlar qaytadi), xarid — o'zi.
export function amalBekor(s, tId, amalId, sabab, kim) {
  const t = tamin(s, tId), a = t.amallar.find((z) => z.id === amalId);
  if (!a || a.bekor) throw new Error('Bekor qilinadigan yozuv topilmadi');
  if (!String(sabab || '').trim()) throw new Error('Sababini yozing');
  // To'lov — daftardagi yozuvi orqali (server amal_bekor → yozuv_bekor), xarid (pulsiz) — o'zi.
  const h = a.harakatId ? s.harakatlar.find((z) => z.id === a.harakatId && !z.bekor) : null;
  if (h) yozuvBekor(s, h.id, sabab, kim);
  a.bekor = true;
  a.bekorSabab = String(sabab).trim();
}

// Ta'minotchi o'zi yozgan amalni direktor tasdiqlaydi.
export function amalTasdiq(s, tId, amalId) {
  const a = tamin(s, tId).amallar.find((x) => x.id === amalId);
  if (!a || a.holat !== 'ular' || a.bekor) throw new Error('Tasdiqlanadigan yozuv topilmadi');
  a.holat = 'ok';
}

export function sozlamaSaqla(s, f) {
  const m = H.pul(f.limitMijoz), x = H.pul(f.limitXodim);
  if (!m || !x) throw new Error('Limitlarni kiriting');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.xulosaVaqti || '')) throw new Error('Xulosa vaqti HH:MM bo\'lsin (masalan 21:00)');
  if (f.xulosaVaqti > '23:55') throw new Error('Xulosa vaqti 23:55 dan kech bo\'lmasin');
  Object.assign(s.sozlama, { limitMijoz: m, limitXodim: x, xulosaVaqti: f.xulosaVaqti });
}

// ---- Filiallar (nomini direktor o'zi beradi; ichki id o'zgarmaydi) ----
function filialNomTekshir(s, nom, id) {
  const n = String(nom || '').trim();
  if (n.length < 2 || n.length > 40) throw new Error('Filial nomini yozing (2–40 harf)');
  if (s.filiallar.some((f) => f.id !== id && f.nom === n)) throw new Error('Bunday nomli filial bor');
  return n;
}

export function filialNomla(s, id, nom) {
  const f = filial(s, id);
  if (!f) throw new Error('Filial topilmadi');
  f.nom = filialNomTekshir(s, nom, id);
}

export function filialQosh(s, nom) {
  const n = filialNomTekshir(s, nom, null);
  const k = Math.max(1, ...s.filiallar.map((f) => Number((/^f(\d+)$/.exec(f.id) || [])[1]) || 0)) + 1;
  s.filiallar.push({ id: 'f' + k, nom: n });
  return 'f' + k;
}

// ---- Xodimlar ----
export function xodimQosh(s, f) {
  const ism = String(f.ism || '').trim();
  if (ism.length < 2) throw new Error('Ismni kiriting');
  if (!filial(s, f.filialId)) throw new Error('Filialni tanlang');
  if (!['direktor', 'sotuvchi'].includes(f.rol)) throw new Error('Rolni tanlang');
  if (f.rol === 'sotuvchi' && !['kunduzgi', 'tungi', 'kunlik'].includes(f.smena)) throw new Error('Smenani tanlang');
  const oylik = String(f.oylik || '').trim() ? H.pul(f.oylik) : 0;
  if (oylik == null) throw new Error('Oylik noto\'g\'ri');
  const x = { id: yangiId('x'), ism, filialId: f.filialId, rol: f.rol, smena: f.rol === 'sotuvchi' ? f.smena : null, oylik, avanslar: [] };
  s.xodimlar.push(x);
  return x.id;
}

export function xodimFaol(s, xodimId, faol, direktorId) {
  const x = xodim(s, xodimId);
  if (!x) throw new Error('Xodim topilmadi');
  if (xodimId === direktorId && !faol) throw new Error('O\'zingizni o\'chira olmaysiz');
  if (!faol && s.smenalar.some((m) => m.xodimId === xodimId && !m.yopildi)) throw new Error(x.ism + 'ning smenasi ochiq — avval u smenani yopsin');
  x.faol = !!faol;
}

export function xodimOylik(s, xodimId, oylikStr) {
  const x = xodim(s, xodimId), oylik = H.pul(oylikStr);
  if (!x || x.rol !== 'sotuvchi') throw new Error('Xodim topilmadi');
  if (oylik == null) throw new Error('Oylikni kiriting');
  x.oylik = oylik;
}

// Sinov rejimida haqiqiy havola yo'q — kod faqat ko'rinish uchun.
export function taklifYarat(s, xodimId) {
  const z = xodim(s, xodimId);
  if (!z) throw new Error('Xodim topilmadi');
  if (!z.telefon) throw new Error('Avval xodimning telefon raqamini yozing — havola faqat shu raqamda ochiladi');
  return 'sinov-' + xodimId;
}

// Havola telefon raqamga bog'lanadi (SQL xodim_telefon).
export function xodimTelefon(s, xodimId, tel) {
  const t = H.normTel(tel);
  if (!t) throw new Error('Telefon raqami noto\'g\'ri (+998 XX XXX XX XX)');
  if (s.xodimlar.some((z) => z.telefon === t && z.id !== xodimId && z.faol !== false)) throw new Error('Bu raqam boshqa xodimga yozilgan');
  const z = xodim(s, xodimId);
  if (!z || z.faol === false) throw new Error('Xodim topilmadi');
  z.telefon = t;
  return t;
}

// ---- Xodim: vaqtincha filial, 2-daraja (SQL: xodim_vaqtincha, xodim_daraja) ----
// Ikkinchi ish joyi (SQL xodim_qoshimcha): bo'sh filial — olib tashlash; asosiy filialda kunduzgi/tungi, boshqasida kunlik.
export function xodimQoshimcha(s, xodimId, filialId, smena) {
  const z = xodim(s, xodimId);
  if (!z || z.rol !== 'sotuvchi' || z.faol === false) throw new Error('Xodim topilmadi');
  if (!filialId) { delete z.qoshimchaFilial; delete z.qoshimchaSmena; return; }
  const f = filial(s, filialId);
  if (!f) throw new Error('Filialni tanlang');
  const sm = f.asosiy ? smena : 'kunlik';
  if (f.asosiy && sm !== 'kunduzgi' && sm !== 'tungi') throw new Error('Smenani tanlang: kunduzgi yoki tungi');
  if (filialId === z.filialId && sm === z.smena) throw new Error('Bu uning asosiy ish joyi — boshqasini tanlang');
  z.qoshimchaFilial = filialId; z.qoshimchaSmena = sm;
}
export function xodimVaqtincha(s, xodimId, filialId, gacha) {
  const z = xodim(s, xodimId);
  if (!z || z.rol !== 'sotuvchi') throw new Error('Xodim topilmadi');
  if (s.smenalar.some((m) => m.xodimId === xodimId && !m.yopildi)) throw new Error(z.ism + 'ning smenasi ochiq — avval smenani yopsin');
  if (!filialId || filialId === z.filialId) { delete z.vaqtinchaFilial; delete z.vaqtinchaGacha; return; }
  if (!filial(s, filialId)) throw new Error('Filialni tanlang');
  if (gacha && gacha < H.kunKey(Date.now())) throw new Error('Sana o\'tib ketgan');
  z.vaqtinchaFilial = filialId;
  z.vaqtinchaGacha = gacha || null;
}
export function xodimDaraja(s, xodimId, daraja) {
  const z = xodim(s, xodimId);
  if (!z || z.rol !== 'sotuvchi') throw new Error('Xodim topilmadi');
  z.daraja = daraja === 2 ? 2 : 1;
}
// Audit 10.11: retsept qoidalari SQL bilan bir xil (bemor_holat — pul_audit.sql; bemor_oraldi, bemor_oson, oson_toplam — audit_yakuniy.sql).
// Sinov rejimida rol — ism bo'yicha (ISHLAR men.ism beradi); topilmasa — direktor emas.
const sinovDirektor = (s, kim) => !!kim && ((s.xodimlar || []).find((z) => z.ism === kim) || {}).rol === 'direktor';
// Oson belgisini olish: direktor yoki o'zi qo'ygan bo'lsa 10 daqiqa ichida.
const osonOlaOladi = (s, b, kim) => !b.oson || sinovDirektor(s, kim) || (!!kim && b.osonKim === kim && Date.now() - b.oson < 10 * 60e3);
const OSON_OLISH = 'Oson belgisini faqat direktor olib tashlaydi (o\'zingiz qo\'ygan bo\'lsangiz — 10 daqiqa ichida)';
// Faqat oddiy retsept dorisi (yoki «berilmadi») berilgan — Oson'dan chiqarilmaydi (SQL faqat_oddiy = retsept.mjs faqatOddiy).
const faqatOddiyDori = (b) => Array.isArray(b.dorilar) && b.dorilar.length > 0 && b.dorilar.every((d) => !!d && typeof d === 'object' && (d.berilmadi === true || d.oddiy === true));
// Allaqachon o'ralgan bo'lsa — birinchi belgi (kim, vaqt) qoladi (SQL bemor_oraldi). Oson'dan chiqarilganining belgisini faqat direktor oladi.
export function bemorOraldi(s, id, oraldi, kim) {
  const b = rs(s).bemorlar.find((z) => z.id === id && (z.holat === 'berildi' || z.holat === 'olindi'));
  if (!b) throw new Error('Berilgan bemor topilmadi');
  if (!oraldi && b.oson && !sinovDirektor(s, kim)) throw new Error('Oson\'dan chiqarilgan bemorning O\'raldi belgisini faqat direktor olib tashlaydi');
  if (!oraldi) { delete b.oraldi; delete b.oraldiKim; return; }
  if (!b.oraldi) { b.oraldi = Date.now(); if (kim) b.oraldiKim = kim; }
}
// 11.11: QR bemorni boshqa ro'yxatga ko'chirish (SQL bemor_kochir_ish): faqat QR / kengaytma bemori (sinovQr = SQL bemor_qr) va
// «berildi»; eski — ekranda ko'ringan punkt (boshqacha bo'lsa: aynan shu ko'chirish bajarilgan — takror, aks holda «Ro'yxat
// o'zgargan»); o'ralgan / Oson'dan chiqarilgan — faqat direktor. Tartib — yangi punktning o'sha kunidagi oxirgisidan keyin.
export function bemorKochir(s, id, punktId, sabab, eski, kim) {
  const r = rs(s);
  const b = r.bemorlar.find((z) => z.id === id);
  if (!b) throw new Error("Bemor topilmadi — ro'yxatni yangilang");
  if (!punktId) throw new Error("Qaysi ro'yxatga ko'chirishni tanlang");
  const p = r.punktlar.find((z) => z.id === punktId && z.faol !== false);
  if (!p) throw new Error("Ro'yxat topilmadi — punktni qayta tanlang");
  const javob = (e, takror) => ({ id: b.id, punktId: p.id, punktNom: p.nom, eskiPunktId: e, osonEdi: !!b.oson, oraldiEdi: !!b.oraldi, excelEdi: !!b.excel,
    ...(takror ? { takror: true } : {}) });
  if (eski && b.punktId !== eski) {
    const k = (r.kochirishlar || []).filter((z) => z.bemorId === b.id).at(-1);
    if (k && k.yangiPunkt === p.id && k.eskiPunkt === eski && b.punktId === p.id) return javob(eski, true);
    throw new Error("Ro'yxat o'zgargan — ro'yxatni yangilang");
  }
  if (b.punktId === p.id) throw new Error("Bemor allaqachon shu ro'yxatda");
  if (!sinovQr(b)) throw new Error("Bu bemor punktning o'z ro'yxatidan — ko'chirib bo'lmaydi");
  if (b.holat === 'olindi') throw new Error("Bemor punktga berib yuborilgan (olib ketilgan) — boshqa ro'yxatga ko'chirib bo'lmaydi");
  if (b.holat !== 'berildi') throw new Error("Faqat berilgan bemor ko'chiriladi — ro'yxatni yangilang");
  if ((b.oraldi || b.oson) && !sinovDirektor(s, kim)) throw new Error("O'ralgan yoki Oson'dan chiqarilgan bemorni faqat direktor ko'chiradi");
  const kun = H.kunKey(b.ts);
  const n = r.bemorlar.filter((z) => z.punktId === p.id && H.kunKey(z.ts) === kun).reduce((x, z) => Math.max(x, Number(z.n) || 0), 0) + 1;
  const old = b.punktId;
  const oldNom = (r.punktlar.find((z) => z.id === old) || {}).nom || null;
  b.punktId = p.id;
  b.n = n;
  b.kochirildi = { dan: oldNom, danId: old, vaqt: Date.now() };
  (r.kochirishlar = r.kochirishlar || []).push({ bemorId: b.id, eskiPunkt: old, yangiPunkt: p.id, kim: kim || null,
    sabab: String(sabab || '').trim().slice(0, 200) || null, vaqt: Date.now() });
  return javob(old, false);
}
// 02.12: aslida berilgan dori (SQL aslida_yoz): har MNN — bitta dori (Oson dorisi g yoki «Oson'da yo'q» + nom), soni, birlik
// quti|dona; o'zgarmagan qator qayta yozilmaydi; Oson'dan chiqarilgan bemorni faqat direktor o'zgartiradi; oxirgi tanlov — MNN
// bo'yicha (rs(s).tanlov). Sinov rejimida Oson yo'q — nom, zavod va dona ilova yuborganidan olinadi. oraldi — O'raldi belgisi ham.
export function aslidaYoz(s, id, qatorlar, oraldi, kim) {
  if (!Array.isArray(qatorlar) || !qatorlar.length || qatorlar.length > 30) throw new Error('Dorilar ro\'yxati noto\'g\'ri — oynani qayta oching');
  const mnnlar = qatorlar.map((q) => String((q && q.mnn) || '').trim());
  if (new Set(mnnlar).size !== mnnlar.length) throw new Error('Bitta modda uchun bitta dori tanlanadi — oynani qayta oching');
  const r = rs(s);
  const b = r.bemorlar.find((z) => z.id === id && (z.holat === 'berildi' || z.holat === 'olindi'));
  if (!b) throw new Error('Berilgan bemor topilmadi — ro\'yxatni yangilang');
  const toza = qatorlar.map((q) => {
    const mnn = String(q.mnn || '').trim(), mnnNom = String(q.mnnNom || mnn).trim().slice(0, 200);
    if (!mnn || mnn.length > 200) throw new Error('Modda nomi noto\'g\'ri');
    if (q.birlik !== 'quti' && q.birlik !== 'dona') throw new Error('Birlikni tanlang: quti yoki dona');
    const soni = Math.round(Number(q.soni) * 1000) / 1000;
    if (!(soni > 0 && soni < 1e6)) throw new Error(mnnNom + ': sonini yozing');
    // Audit 1: dona — butun son; modda — shu bemorning hozirgi dorilaridan (SQL bilan bir xil).
    if (q.birlik === 'dona' && !Number.isInteger(soni)) throw new Error(mnnNom + ': dona — butun son bo\'lsin');
    if (!bemorModdasi(b, mnnNom)) throw new Error(mnnNom + ': bu modda bemorning dorilari ichida yo\'q — ro\'yxatni yangilang');
    const g = q.g ? String(q.g) : null;
    const nom = String(q.nom || '').replace(/\s+/g, ' ').trim();
    if (!g && q.yoq !== true) throw new Error(mnnNom + ': qaysi dori berilganini tanlang');
    // 02.12: direktor belgilagan ro'yxat bo'lsa — undan tashqari dorini faqat direktor yozadi (SQL aslida_ruxsat_trigger).
    const rx = ((r.tanlov || []).find((x) => x.mnn === mnn) || {}).ruxsat;
    if (Array.isArray(rx) && rx.length && !rx.some((x) => x.g === g) && !sinovDirektor(s, kim)
      && !((b.aslida || []).some((a) => a.mnn === mnn && (a.g || null) === g && a.nom === nom))) {
      throw new Error(mnnNom + ': faqat direktor belgilagan dorilardan tanlang — ro\'yxatni yangilang');
    }
    if (nom.length < 2 || nom.length > 300) throw new Error(mnnNom + ': berilgan dori nomini yozing');
    const z = { mnn, mnnNom, nom, soni, birlik: q.birlik };
    if (Number.isFinite(Number(q.dmed)) && q.dmed != null) z.dmed = Number(q.dmed);
    if (g) { z.g = g; if (q.ishlab) z.ishlab = String(q.ishlab).slice(0, 300); if (Number(q.dona) >= 1) z.dona = Number(q.dona); } else z.yoq = true;
    return z;
  });
  const eski = new Map((b.aslida || []).map((a) => [a.mnn, a]));
  const ozgargan = toza.filter((q) => { const e = eski.get(q.mnn); return !e || (e.g || null) !== (q.g || null) || e.nom !== q.nom || e.soni !== q.soni || e.birlik !== q.birlik || (e.dmed ?? null) !== (q.dmed ?? null); });
  if (ozgargan.length && b.oson && !sinovDirektor(s, kim)) throw new Error('Bemor Oson\'dan chiqarilgan — berilgan dorini faqat direktor o\'zgartiradi');
  const t = Date.now();
  ozgargan.forEach((q) => {
    eski.set(q.mnn, { ...q, ...(kim ? { kim } : {}), vaqt: t });
    if (!q.g) return;   // audit 1: «Oson'da yo'q» nomi — faqat shu bemorda
    // 02.12: element MNN'ning ruxsat ro'yxatini ham saqlaydi — tanlov yangilansa ro'yxat qoladi.
    const bor = (r.tanlov || []).find((x) => x.mnn === q.mnn) || {};
    r.tanlov = (r.tanlov || []).filter((x) => x.mnn !== q.mnn);
    const { mnn, g, nom, ishlab, dona } = q;
    r.tanlov.push(JSON.parse(JSON.stringify({ mnn, g, nom, ishlab, dona, mnnNom: bor.mnnNom, ruxsat: bor.ruxsat })));
    r.tanlov.sort((a, c) => (a.mnn < c.mnn ? -1 : a.mnn > c.mnn ? 1 : 0));
  });
  if (eski.size) b.aslida = [...eski.values()].sort((a, c) => (a.mnn < c.mnn ? -1 : a.mnn > c.mnn ? 1 : 0));
  if (oraldi && !b.oraldi) { b.oraldi = t; if (kim) b.oraldiKim = kim; }
  return { yozildi: ozgargan.length, aslida: b.aslida || null };
}
export const aslidaQidir = () => [];
export const aslidaTakliflar = (s) => JSON.parse(JSON.stringify(rs(s).tanlov || []));
// 02.12 (SQL aslida_ruxsat_yoz): direktor — MNN uchun ruxsat etilgan dorilar; ro'yxat butunlay almashadi, bo'sh — o'chadi.
// Sinov rejimida Oson yo'q — nom, zavod, dona ilova yuborganidan. Natija — yangi tanlovlar (aslidaTakliflar kabi).
export function aslidaRuxsat(s, mnn, mnnNom, dorilar, rol) {
  if (rol !== 'direktor') throw new Error('Faqat direktor');
  const k = String(mnn || '').trim(), nomi = String(mnnNom || k).trim().slice(0, 200);
  if (!k || k.length > 200) throw new Error('Modda nomi noto\'g\'ri');
  if (!Array.isArray(dorilar) || dorilar.length > 10) throw new Error('Bitta modda uchun 10 tagacha dori');
  const r = rs(s), kor = new Set();
  const rx = dorilar.filter((d) => d && d.g && !kor.has(String(d.g)) && kor.add(String(d.g)))
    .map((d) => JSON.parse(JSON.stringify({ g: String(d.g), nom: String(d.nom || '').slice(0, 300), ishlab: d.ishlab || undefined, dona: Number(d.dona) >= 1 ? Number(d.dona) : undefined, soni: Number(d.soni) || 0 })));
  const bor = (r.tanlov || []).find((x) => x.mnn === k);
  r.tanlov = (r.tanlov || []).filter((x) => x.mnn !== k);
  const yangi = { ...(bor || { mnn: k }) };
  if (rx.length) { yangi.ruxsat = rx; yangi.mnnNom = nomi; } else { delete yangi.ruxsat; delete yangi.mnnNom; }
  if (yangi.g || yangi.ruxsat) r.tanlov.push(yangi);
  r.tanlov.sort((a, c) => (a.mnn < c.mnn ? -1 : a.mnn > c.mnn ? 1 : 0));
  return aslidaTakliflar(s);
}
// Dori nomi ilovadagidek (retsept.mjs doriNomi): xpn, bo'lmasa «Modda nomi yo'q»; berilmagan dori kirmaydi.
const bemorModdasi = (b, nom) => (Array.isArray(b.dorilar) ? b.dorilar : []).some((d) => d && typeof d === 'object' && d.berilmadi !== true
  && (d.xpn && String(d.xpn).trim().length > 1 ? String(d.xpn).trim() : 'Modda nomi yo\'q').toLowerCase() === String(nom).toLowerCase());
// Oson Apteka'dan chiqarildi (SQL bemor_oson): birinchi qo'ygan va vaqt saqlanadi.
export function bemorOson(s, id, belgi, kim) {
  const b = rs(s).bemorlar.find((z) => z.id === id && (z.holat === 'berildi' || z.holat === 'olindi'));
  if (!b) throw new Error('Berilgan bemor topilmadi');
  if (!belgi && !osonOlaOladi(s, b, kim)) throw new Error(OSON_OLISH);
  if (!belgi) { delete b.oson; delete b.osonKim; return; }
  if (!b.oson) { b.oson = Date.now(); if (kim) b.osonKim = kim; }
}
// Aptekadagi mijozlar bir yo'la (SQL oson_mijozlar): aynan berilgan id'lar; bittasi ham mos kelmasa (ichki punktniki emas, berilmagan,
// allaqachon belgilangan) — hech narsa o'zgarmaydi.
export function osonMijozlar(s, idlar, kim) {
  if (!Array.isArray(idlar) || !idlar.length) throw new Error("Mijozlar ro'yxati bo'sh");
  if (idlar.length > 300) throw new Error("Bir yo'la ko'pi bilan 300 mijoz");
  if (new Set(idlar).size !== idlar.length) throw new Error("Mijozlar ro'yxati noto'g'ri");
  const ichki = new Set(rs(s).punktlar.filter((p) => p.ichki).map((p) => p.id));
  const list = idlar.map((id) => rs(s).bemorlar.find((z) => z.id === id));
  const yomon = list.filter((z) => !z || !ichki.has(z.punktId) || !(z.holat === 'berildi' || z.holat === 'olindi') || z.oson).length;
  if (yomon) throw new Error("Ro'yxat o'zgardi: " + yomon + " mijoz boshqa telefonda chiqarilgan yoki o'zgargan. Hech narsa belgilanmadi — jadval yangilanadi, Oson'dan chiqargan miqdoringizni qayta tekshiring");
  const t = Date.now();
  list.forEach((z) => { z.oson = t; if (kim) z.osonKim = kim; });
  return list.length;
}
// Punkt to'plami (punkt + kun) bir yo'la (SQL oson_toplam): belgilanmaganlarga belgi yoki hammasidan olib tashlash.
// soni — ekranda ko'ringan bemorlar soni: boshqacha bo'lsa (orada yangi bemor qo'shilgan) — hech narsa o'zgarmaydi.
// Faqat oddiy retsept dorisi berilgan bemor belgilanmaydi va sanalmaydi; belgini olish — direktor yoki o'zi 10 daqiqa ichida qo'ygan.
export function osonToplam(s, punktId, kun, belgi, soni, kim) {
  if (soni == null || !(soni >= 1)) throw new Error('Ro\'yxatni yangilang');
  const kunda = rs(s).bemorlar.filter((z) => z.punktId === punktId && H.kunKey(z.ts) === kun);
  if (!belgi && kunda.some((z) => z.oson && !osonOlaOladi(s, z, kim))) throw new Error(OSON_OLISH);
  const list = kunda.filter((z) => (z.holat === 'berildi' || z.holat === 'olindi') && (belgi ? !z.oson && !faqatOddiyDori(z) : !!z.oson));
  if (!list.length) throw new Error(belgi ? 'Chiqariladigan bemor yo\'q — hammasi allaqachon belgilangan' : 'Belgilangan bemor yo\'q');
  if (list.length !== soni) throw new Error('Ro\'yxat o\'zgardi: ' + list.length + ' ta bemor (ekranda ' + soni + ' ta edi) — yangilandi, qayta ko\'rib bosing');
  const t = Date.now();
  list.forEach((z) => { if (belgi) { z.oson = t; if (kim) z.osonKim = kim; } else { delete z.oson; delete z.osonKim; } });
  return list.length;
}
// Qadoqlash va Oson ekrani uchun yengil holat (SQL qadoq_holat): berilgan bemorlar, JSHSHIR va kodlarsiz.
export const qadoqHolat = (s) => JSON.parse(JSON.stringify(rs(s).bemorlar.filter((b) => b.holat === 'berildi' || b.holat === 'olindi')
  .map((b) => ({ id: b.id, holat: b.holat, dorilar: b.dorilar, oraldi: b.oraldi, oraldiKim: b.oraldiKim, oson: b.oson, osonKim: b.osonKim, berdi: b.berdi, qolda: b.qolda, aslida: b.aslida }))));

// ---- Defektura (SQL: defektura_yoz, defektura_holat, defektura_ochir) ----
export function defekturaYoz(s, xodimId, nom, izoh) {
  const x = H.ishdagi(xodim(s, xodimId), s);
  const n = H.defNom(nom);
  if (n.length < 2 || n.length > 200) throw new Error('Dori nomini yozing');
  s.defektura = s.defektura || [];
  // 23.12: ro'yxatda bo'lsa ham yoziladi; faqat o'zi yozgan ochiq yozuv ikki nusxa bo'lmaydi (SQL bilan bir xil).
  const bor = s.defektura.find((d) => d.filialId === x.filialId && d.xodimId === xodimId && d.holat === 'yangi' && d.nom.toLowerCase() === n.toLowerCase());
  if (bor) { const iz = String(izoh || '').trim(); if (iz) bor.izoh = iz; return bor.id; }
  const d = { id: yangiId('d'), nom: n, izoh: String(izoh || '').trim(), xodimId, filialId: x.filialId, ts: Date.now(), holat: 'yangi' };
  s.defektura.push(d);
  return d.id;
}

// Kim: direktor yoki 2-darajali xodim (SQL katta_xodim); "Kerak emas" (bekor) — faqat direktor (audit 3.4).
export function defekturaHolat(s, nom, holat, kim) {
  const x = H.ishdagi(xodim(s, kim), s);
  if (!x || !(x.rol === 'direktor' || x.daraja === 2)) throw new Error('Bu amal uchun ruxsat yo\'q (2-daraja yoki direktor)');
  // Audit 10.11: 'yangi' — «Kerakka qaytarish» (xato bosilgan «Buyurtma berdim»), faqat buyurtma holatidagi yozuvlar (SQL bilan bir xil).
  if (!['yangi', 'buyurtma', 'keldi', 'bekor'].includes(holat)) throw new Error('Holatni tanlang');
  if (holat === 'bekor' && x.rol !== 'direktor') throw new Error('"Kerak emas" ni faqat direktor belgilaydi');
  const n = H.defNom(nom).toLowerCase();
  const ochiq = (s.defektura || []).filter((d) => d.nom.toLowerCase() === n && (holat === 'yangi' ? d.holat === 'buyurtma'
    : d.holat === 'yangi' || (d.holat === 'buyurtma' && holat !== 'buyurtma')));
  if (!ochiq.length) throw new Error('Ochiq yozuv topilmadi');
  ochiq.forEach((d) => { d.holat = holat; d.holatTs = Date.now(); });
  return ochiq.length;
}

// 09.11: direktor nomni to'g'irlaydi — shu nomli ochiq yozuvlar yangi nomga, eski matn aslNom'da (SQL defektura_nom).
export function defekturaNom(s, eski, yangi, kim) {
  const x = xodim(s, kim);
  if (!x || x.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  const v = H.defNom(yangi);
  if (v.length < 2 || v.length > 200) throw new Error('To\'g\'ri nomini yozing');
  if (H.defNom(eski) === v) throw new Error('Nom o\'zgarmadi');
  const n = H.defNom(eski).toLowerCase();
  const ochiq = (s.defektura || []).filter((d) => H.defNom(d.nom).toLowerCase() === n && (d.holat === 'yangi' || d.holat === 'buyurtma'));
  if (!ochiq.length) throw new Error('Ochiq yozuv topilmadi');
  ochiq.forEach((d) => { d.aslNom = d.aslNom || d.nom; d.nom = v; });
  return ochiq.length;
}

export function defekturaOchir(s, id, xodimId) {
  const x = H.ishdagi(xodim(s, xodimId), s);
  const d = (s.defektura || []).find((z) => z.id === id && z.holat === 'yangi' && (z.xodimId === xodimId || (x && x.rol === 'direktor')));
  if (!d) throw new Error('O\'chiriladigan yozuv topilmadi');
  d.holat = 'bekor';
}

// ---- Shtrix-kodlar (SQL: shtrix_qosh, shtrix_ochir) — faqat direktor; bir xil nom va turi bo'lsa kodi yangilanadi ----
export function shtrixQosh(s, xodimId, guruh, nom, kod) {
  const x = xodim(s, xodimId);
  if (!x || x.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  let g = String(guruh || '').trim().replace(/\s+/g, ' ');
  const n = String(nom || '').trim().replace(/\s+/g, ' ');
  const k = String(kod || '').replace(/\s/g, '');
  if (!g || g.length > 60) throw new Error('Nomini yozing (masalan: Shprits)');
  if (n.length > 60) throw new Error('Turi juda uzun');
  if (!/^[!-~]{1,40}$/.test(k)) throw new Error('Shtrix-kod noto\'g\'ri — raqamlarni yozing');
  s.shtrixlar = s.shtrixlar || [];
  const asl = s.shtrixlar.find((z) => z.guruh.toLowerCase() === g.toLowerCase());
  if (asl) g = asl.guruh;
  const bor = s.shtrixlar.find((z) => z.guruh === g && z.nom.toLowerCase() === n.toLowerCase());
  if (bor) { bor.kod = k; return bor.id; }
  const id = 'sh-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  s.shtrixlar.push({ id, guruh: g, nom: n, kod: k });
  return id;
}
export function shtrixOchir(s, xodimId, id) {
  const x = xodim(s, xodimId);
  if (!x || x.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  const i = (s.shtrixlar || []).findIndex((z) => z.id === id);
  if (i < 0) throw new Error('Shtrix-kod topilmadi');
  s.shtrixlar.splice(i, 1);
}

// ---- Prays (sinov rejimida — kichik uydirma ro'yxat) ----
const DEMO_PRAYS = [['Trombopol 150 mg №60', 52000], ['Trombopol 75 mg №30', 21000], ['Kardiomagnil 75 mg №100', 89000], ['Analgin 500 mg №10', 4000],
  ['Paratsetamol 500 mg №10', 3000], ['Sitramon №10', 3500], ['No-shpa 40 mg №24', 38000], ['Ketonal 100 mg №20', 45000], ['Ambroksol sirop 100 ml', 18000], ['Vitamin C 500 mg №30', 25000]];
export function praysQidir(soz) {
  // Server bilan bir xil tartib: nomi so'rovning birinchi so'zi bilan boshlanganlari oldin, keyin alifbo.
  const bir = H.qidiruvKalit(soz).split(' ')[0];
  const boshi = (n) => (H.qidiruvKalit(n).startsWith(bir) ? 0 : 1);
  return DEMO_PRAYS.filter(([n]) => H.qidiruvMos(soz, n)).sort((a, b) => boshi(a[0]) - boshi(b[0]) || (a[0] < b[0] ? -1 : 1))
    .slice(0, 30).map(([nom, narx]) => ({ nom, narx }));
}

// ---- Ta'minotchi roli (SQL: ta_taklif_yarat, ta_tasdiq, ta_etiroz, ta_xarid) ----
export function taTaklifYarat(s, tId) {
  const t = tamin(s, tId);
  if (!t.telefon) throw new Error('Avval ta\'minotchining telefon raqamini yozing — havola faqat shu raqamda ochiladi');
  return 'sinov-' + tId;
}
// Havola telefon raqamga bog'lanadi; uzish — Telegram bog'lanishi olinadi (SQL taminotchi_telefon, taminotchi_uzish; 27.10).
export function taminotchiTelefon(s, tId, tel) {
  const t = tamin(s, tId), v = H.normTel(tel);
  if (!v) throw new Error('Telefon raqami noto\'g\'ri (+998 XX XXX XX XX)');
  t.telefon = v;
  return v;
}
export function taminotchiUzish(s, tId) { const t = tamin(s, tId); t.ulangan = false; t.uzildi = true; }
// Sinov: uzilgan ta'minotchi amal qila olmaydi (SQL taminotchi_tg).
const taUlangan = (s, id) => { const t = tamin(s, id); if (t.uzildi) throw new Error('Siz ta\'minotchi sifatida ulanmagansiz'); return t; };
export function taTasdiq(s, tId, amalId) {
  const t = taUlangan(s, tId);
  const a = t.amallar.find((x) => x.id === amalId && x.holat === 'kutish' && !x.bekor);
  if (!a) throw new Error('Tasdiqlanadigan yozuv topilmadi');
  a.holat = 'ok';
  delete a.etiroz; delete a.etirozTs;
  xabar(s, t.nom + ' tasdiqladi: ' + (a.tur === 'xarid' ? 'xarid ' : 'to\'lov ') + H.som(a.summa));
}
// E'tiroz yozuvda saqlanadi (SQL ta_etiroz, 04.11): faqat apteka yozganiga; tasdiqlangan bo'lsa — yana "kutish"; bir xil matn — rad.
export function taEtiroz(s, tId, amalId, matn) {
  const t = taUlangan(s, tId);
  const m = String(matn || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (m.length < 2) throw new Error('Nima noto\'g\'ri ekanini yozing');
  const a = t.amallar.find((x) => x.id === amalId && !x.bekor);
  if (!a) throw new Error('Yozuv topilmadi yoki bekor qilingan');
  if (!a.kim) throw new Error('Bu yozuvni o\'zingiz yozgansiz — e\'tiroz faqat apteka yozgan yozuvga');
  if (a.etiroz === m) throw new Error('Bu e\'tiroz allaqachon yuborilgan — direktor ko\'rib chiqadi');
  Object.assign(a, { etiroz: m, etirozTs: Date.now(), holat: 'kutish' });
  delete a.avto;
  xabar(s, t.nom + ' e\'tiroz bildirdi: ' + (a.tur === 'xarid' ? 'xarid ' : 'to\'lov ') + H.som(a.summa) + ' (' + ui_kun(a.ts) + ') — ' + m, 'ogoh');
}
const ui_kun = (ts) => new Date(ts).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit' });
export function taXarid(s, tId, summaStr, izoh, rows = [], sana = null) {
  const t = taUlangan(s, tId);
  const kun = taSana(sana);
  const r = H.xaridQatorlar(rows);
  if (r.xato) throw new Error(r.xato);
  const summa = r.qatorlar.length ? r.jami : H.pul(summaStr);
  if (!summa || summa <= 0) throw new Error('Xarid summasini kiriting');
  summaChegara(summa);
  const a = { id: yangiId('a'), tur: 'xarid', summa, izoh: String(izoh || '').trim() || 'Dori xaridi', ts: Date.now(), kim: null, holat: 'ular' };
  a.sana = kun || H.kunKey(a.ts);
  if (r.qatorlar.length) a.qatorlar = r.qatorlar.map((q) => ({ ...q, summa: q.soni * q.narx }));
  t.amallar.push(a);
  taDoriEsla(t, a);
  xabar(s, t.nom + ' xarid yozdi: ' + H.som(summa) + ' — Ta\'minot bo\'limida tasdiqlang', 'sorov');
  return a.id;
}

// ---- Reimbursatsiya (sinov). Serverda ro'yxatni kengaytmadagi core.js ajratadi; bu yerda — soddalashtirilgan. ----
function demoRoyxat(matn) {
  return String(matn || '').split(/\r?\n/).map((q) => {
    // Lookbehind'siz (eski iPhone'da modul ochilsin — audit 06.11): oldingi belgi — boshi yoki raqam emas.
    const j = ((q.match(/(?:^|\D)(\d{14})(?!\d)/) || [])[1]) || '';
    const kodlar = [...q.replace(j, ' ').matchAll(/(?:^|\D)(\d{3})[\s-]?(\d{3})(?!\d)/g)].map((x) => x[1] + x[2]);
    const ism = q.replace(/^\s*\d{1,3}\s*[).]\s*/, '').replace(/[\d\-:;,.()]+/g, ' ').replace(/\s+/g, ' ').trim();
    const xato = [];
    if (!j) xato.push('JSHSHIR yo\'q');
    if (!kodlar.length) xato.push('Himoya kodi yo\'q');
    return j || kodlar.length ? { ism, jshshir: j, kodlar, xato } : null;
  }).filter(Boolean);
}
const rs = (s) => (s.retsept = s.retsept || { punktlar: [], xabarlar: [], bemorlar: [] });
function bemorQosh(s, punktId, xabarId, list) {
  const r = rs(s);
  const bugun = H.kunKey(Date.now());
  let n = r.bemorlar.filter((b) => b.punktId === punktId && H.kunKey(b.ts) === bugun).length;
  list.forEach((b) => r.bemorlar.push({ id: yangiId('b'), punktId, xabarId, ts: Date.now(), n: ++n, ...b, holat: 'navbat' }));
  return list.length;
}
// Server retseptlar bilan bir xil (audit 10.11, 20261110170000_audit_retsept): JSHSHIR — jshshir_niqob, kodlar — boshi 3 raqam,
// ro'yxat matni (tur 'matn') berilmaydi, rasm izohidagi raqamlar yashirin; qr — kompyuter QR bo'yicha bergan; dmedKod — kodi DMED'da berilgan.
const jshNiqob = (j) => (!j ? undefined : j.length < 8 ? '••••' : j[0] + '•'.repeat(j.length - 4) + j.slice(-3));
const raqamNiqob = (t) => String(t).replace(/\d{6,}/g, (m) => m.slice(0, 2) + '…' + m.slice(-2)).replace(/(^|\D)\d{3}-\d{3}(?!\d)/g, '$1•••-•••');
export const sinovQr = (b) => !!b.qr || (!b.jshshir && !(b.kodlar || []).length && !(b.xato || []).length && (b.holat === 'berildi' || b.holat === 'olindi'));
export const retseptlar = (s) => {
  const r = JSON.parse(JSON.stringify(rs(s)));
  r.xabarlar = r.xabarlar.map(({ matn, ...m }) => (m.tur === 'rasm' && matn ? { ...m, matn: raqamNiqob(matn) } : m));
  r.bemorlar = r.bemorlar.map((b) => {
    const z = { ...b, jshshir: jshNiqob(b.jshshir), kodlar: (b.kodlar || []).map((k) => String(k).slice(0, 3) + '•••') };
    delete z.kodHolat;
    if (z.jshshir === undefined) delete z.jshshir;
    if (sinovQr(b)) z.qr = true; else delete z.qr;
    if (Array.isArray(b.kodHolat) && b.kodHolat.some((k) => k && k.holat === 'berildi')) z.dmedKod = true;
    return z;
  });
  return r;
};
// Berilgan dorilar hisoboti (SQL dorilar_hisobot): davrdagi berilgan bemorlar — punkt + modda bo'yicha jami.
export function dorilarHisobot(s, dan, gacha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dan || '') || !/^\d{4}-\d{2}-\d{2}$/.test(gacha || '') || dan > gacha) throw new Error('Sana noto\'g\'ri');
  const g = new Map();
  rs(s).bemorlar.filter((b) => (b.holat === 'berildi' || b.holat === 'olindi') && Array.isArray(b.dorilar)).forEach((b) => {
    const kun = H.kunKey(b.ts);
    if (kun < dan || kun > gacha) return;
    const p = rs(s).punktlar.find((x) => x.id === b.punktId) || { nom: 'Punkt' };
    b.dorilar.filter((d) => !d.berilmadi && !d.oddiy && Number(d.soni) > 0).forEach((d) => {
      const xpn = String(d.xpn || '').trim(), k = b.punktId + '|' + xpn;
      const r = g.get(k) || { punktId: b.punktId, punkt: p.nom, ichki: !!p.ichki, xpn, soni: 0, bemorlar: new Set() };
      r.soni += Number(d.soni) || 0; r.bemorlar.add(b.id);
      g.set(k, r);
    });
  });
  return [...g.values()].map(({ bemorlar, ...r }) => ({ ...r, bemor: bemorlar.size }));
}
export function punktExcel() { throw new Error('Sinov rejimida bot yo\'q — Excel faqat ilovada'); }
export function ismYorliq() { throw new Error('Sinov rejimida bot yo\'q — ism yorliqlari faqat ilovada'); }
export function punktRoyxatExcel() { throw new Error('Sinov rejimida bot yo\'q — Excel faqat ilovada'); }
// Davomat (29.10) — server: ilova.davomat_belgila / davomat_oy (bir xil qoida).
export function davomatBelgila(s, direktorId, xodimId, kun, keldi) {
  const d = xodim(s, direktorId);
  if (!d || d.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(kun || ''))) throw new Error('Kun noto\'g\'ri');
  if (kun > H.kunKey(Date.now())) throw new Error('Kelajak kun uchun belgilab bo\'lmaydi');
  const x = xodim(s, xodimId);
  if (!x || x.rol !== 'sotuvchi') throw new Error('Xodim topilmadi');
  s.davomat = (s.davomat || []).filter((z) => !(z.kun === kun && z.xodimId === xodimId));
  if (keldi !== null && keldi !== undefined) s.davomat.push({ kun, xodimId, keldi: !!keldi, kim: direktorId });
  return true;
}
// «Savdo bo'lmadi» (server: ilova.savdo_yoq_belgila): filial shu kuni yopiq edi — faqat belgi, hisobga hech narsa yozilmaydi.
export function savdoYoq(s, direktorId, filialId, kun, yoq) {
  const d = xodim(s, direktorId);
  if (!d || d.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(kun || '')) || Number.isNaN(Date.parse(kun))) throw new Error('Kun noto\'g\'ri');
  if (kun > H.kunKey(Date.now())) throw new Error('Kelajak kun uchun belgilab bo\'lmaydi');
  if (!s.filiallar.some((f) => f.id === filialId)) throw new Error('Filial topilmadi');
  s.savdoYoq = (s.savdoYoq || []).filter((y) => !(y.filialId === filialId && y.kun === kun));
  if (yoq) s.savdoYoq.push({ filialId, kun });
  return true;
}
// Eski ochiq smenani direktor yopadi (server: ilova.smena_direktor_yop): savdosiz, farqsiz, bekor qilingan.
export function smenaDirektorYop(s, direktorId, smenaId) {
  const d = xodim(s, direktorId);
  if (!d || d.rol !== 'direktor') throw new Error('Bu amal uchun ruxsat yo\'q');
  const sm = s.smenalar.find((z) => z.id === smenaId);
  if (!sm || sm.yopildi) throw new Error('Ochiq smena topilmadi — yangilab ko\'ring');
  const kut = Math.max(0, (sm.ochilishPul || 0) - H.xarajatJami(sm) - H.olinganJami(sm));
  Object.assign(sm, { naqd: 0, karta: 0, sanalgan: kut, qoldirildi: kut, kimga: 'tungi', yopildi: Date.now(), qabul: null,
    bekor: { vaqt: Date.now(), sabab: 'Smena tizimi olib tashlandi — direktor yopdi' } });
  return true;
}
export function davomatOy(s, menId, oy) {
  const men = xodim(s, menId);
  if (!/^\d{4}-\d{2}$/.test(String(oy || ''))) throw new Error('Oy noto\'g\'ri');
  const d = (s.davomat || []).filter((z) => z.kun.slice(0, 7) === oy);
  const xodimlar = s.xodimlar.filter((z) => z.rol === 'sotuvchi' && (men.rol === 'direktor' || z.id === menId) && (z.faol !== false || d.some((q) => q.xodimId === z.id)))
    .sort((a, b) => String(a.filialId).localeCompare(String(b.filialId)) || a.ism.localeCompare(b.ism))
    .map((z) => {
      const meniki = d.filter((q) => q.xodimId === z.id);
      return { id: z.id, ism: z.ism, filial: z.filialId, faol: z.faol !== false, kunlar: Object.fromEntries(meniki.map((q) => [q.kun, q.keldi])),
        keldi: meniki.filter((q) => q.keldi).length, kelmadi: meniki.filter((q) => !q.keldi).length };
    });
  return { oy, bugun: H.kunKey(Date.now()), xodimlar };
}
export function oyinYoq() { throw new Error('O\'yin faqat Telegram ilovasida (serverda) ishlaydi'); }
export function osonYoq() { throw new Error('Oson qoldig\'i faqat Telegram ilovasida (serverda) ishlaydi'); }
export function firmaYoq() { throw new Error('Firma prayslari faqat Telegram ilovasida (serverda) ishlaydi'); }
// 02.12: Raqobatchilar narxi — bot narxlari serverda (Claude yozadi), sinov rejimida yo'q.
export function raqobatYoq() { throw new Error('Raqobatchilar narxi faqat Telegram ilovasida (serverda) ishlaydi'); }
export function dorilarExcel() { throw new Error('Sinov rejimida bot yo\'q — Excel faqat ilovada'); }

// 13.11: Reimbursatsiya puli (SQL reimb_hisobot / reimb_narxlar / reimb_yukla) — sinov rejimida shu telefon xotirasida (saqlanmaydi).
// Namuna qatorlar uydirma: retsept ID'lari, narxlar va summalar o'ylab topilgan; bemor yo'q. Faqat reimbursatsiya (RAB…).
let REIMB = null;
const REIMB_NAMUNA = [
  ['Enalapril', '10 миллиграмм', 'ЭНАМ® Таблетки 10мг блистеры №30(3x10)', 'Dr. Reddy\'s', 1167],
  ['Enalapril', '10 миллиграмм', 'Энап® Таблетки 10 мг №20', 'KRKA', 980],
  ['Enalapril', '10 миллиграмм', 'Эналаприл Таблетки 10 мг №20', 'Борисовский ЗМП', 640],
  ['Amlodipine', '10 миллиграмм', 'Норваск® Таблетки 10 мг №30', 'Pfizer', 1420],
  ['Amlodipine', '10 миллиграмм', 'Амлодипин Таблетки 10 мг №30', 'Ozon', 520],
  ['Acetylsalicylic acid', '75 миллиграмм', 'Кардиомагнил® Таблетки 75 мг №100', 'Takeda', 529],
  ['Acetylsalicylic acid', '75 миллиграмм', 'Тромбопол® Таблетки 75 мг №60', 'Polpharma', 410],
  ['Bisoprolol', '5 миллиграмм', 'Конкор® Таблетки 5 мг №50', 'Merck', 756],
  ['Metformin', '1000 миллиграмм', 'Глюкофаж® Таблетки 1000 мг №60', 'Merck', 802],
  ['Metformin', '1000 миллиграмм', 'Метформин Таблетки 1000 мг №60', 'Nobel', 455],
  ['Atorvastatin', '20 миллиграмм', 'Аторис® Таблетки 20 мг №30', 'KRKA', 1333]];
const reimbKalit = (q) => [q.id, q.mnn, q.doza, q.savdo, q.sana].join('|');
function reimbDemo() {
  if (REIMB) return REIMB;
  REIMB = { qatorlar: new Map(), yuklandi: Date.now() - 3 * 36e5 };
  const bugun = H.kunKey(Date.now());
  for (let i = 0; i < 48; i++) {
    const [mnn, doza, savdo, ishlab, narx] = REIMB_NAMUNA[(i * 7) % REIMB_NAMUNA.length];
    const soni = i % 3 === 0 ? 60 : 30;
    const q = { id: 'RAB' + String(90000100 + i), sana: H.kunQosh(bugun, -(i % 18)), mnn, doza, savdo, ishlab, soni, narx, summa: soni * narx };
    REIMB.qatorlar.set(reimbKalit(q), q);
  }
  return REIMB;
}
const yax2 = (n) => Math.round(n * 100) / 100;
function reimbDavrda(dan, gacha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dan || '') || !/^\d{4}-\d{2}-\d{2}$/.test(gacha || '')) throw new Error('Sana noto\'g\'ri');
  if (dan > gacha || H.kunQosh(dan, 400) < gacha) throw new Error('Davr noto\'g\'ri (400 kungacha)');
  return [...reimbDemo().qatorlar.values()].filter((x) => x.sana >= dan && x.sana <= gacha);
}
// 1 dona narxi (SQL bilan bir xil): davrdagi eng oxirgi kundagi narx (o'sha kunda bir nechta — kattasi); 0 bo'lsa — summa / soni.
const reimbNarx = (o) => (o.oxNarx > 0 ? o.oxNarx : o.soni > 0 ? yax2(o.summa / o.soni) : 0);
const reimbNarxQosh = (o, x) => { if (!o.oxSana || x.sana > o.oxSana || (x.sana === o.oxSana && x.narx > o.oxNarx)) { o.oxSana = x.sana; o.oxNarx = x.narx; } };
export function reimbHisobot(s, dan, gacha) {
  const q = reimbDavrda(dan, gacha), d = reimbDemo();
  const kun = new Map(), dori = new Map();
  for (const x of q) {
    const k = kun.get(x.sana) || { summa: 0, soni: 0, ids: new Set() };
    k.summa += x.summa; k.soni += x.soni; k.ids.add(x.id); kun.set(x.sana, k);
    const dk = [x.mnn, x.doza, x.savdo, x.ishlab].join('\u0000');
    const o = dori.get(dk) || { mnn: x.mnn, doza: x.doza, savdo: x.savdo, ishlab: x.ishlab, oxSana: '', oxNarx: 0, soni: 0, summa: 0, ids: new Set() };
    o.summa += x.summa; o.soni += x.soni; reimbNarxQosh(o, x); o.ids.add(x.id); dori.set(dk, o);
  }
  // Grafik: davrdagi har kun (bo'sh kun — 0), SQL bilan bir xil; davrda ma'lumot bo'lmasa — [].
  const kunlar = [];
  if (q.length) for (let k = dan; k <= gacha; k = H.kunQosh(k, 1)) { const v = kun.get(k); kunlar.push({ kun: k, summa: v ? yax2(v.summa) : 0, soni: v ? v.soni : 0, retsept: v ? v.ids.size : 0 }); }
  const sanalar = [...d.qatorlar.values()].map((x) => x.sana).sort();
  return {
    dan, gacha, jami_summa: yax2(q.reduce((a, x) => a + x.summa, 0)), jami_soni: q.reduce((a, x) => a + x.soni, 0),
    retsept_soni: new Set(q.map((x) => x.id)).size, qator_soni: q.length, kunlar,
    dorilar: [...dori.values()].sort((a, b) => b.summa - a.summa || a.mnn.localeCompare(b.mnn))
      .map((o) => ({ mnn: o.mnn, doza: o.doza, savdo: o.savdo, ishlab: o.ishlab, narx: reimbNarx(o), soni: o.soni, summa: yax2(o.summa), retsept: o.ids.size })),
    oxirgi_yuklash: d.qatorlar.size ? new Date(d.yuklandi + 5 * 36e5).toISOString().slice(0, 16).replace(/^(\d{4})-(\d{2})-(\d{2})T/, '$3.$2.$1 ') : null,
    mavjud_davr: sanalar.length ? { dan: sanalar[0], gacha: sanalar[sanalar.length - 1] } : null
  };
}
// SQL reimb_narxlar bilan bir xil: MNN + doza guruhlari (summa bo'yicha), ichida nomlar 1 dona narxi bo'yicha (qimmatdan), farq.
// MNN bo'sh qatorlar solishtirilmaydi — har savdo nomi alohida guruh.
export function reimbNarxlar(s, dan, gacha) {
  const g = new Map();
  for (const x of reimbDavrda(dan, gacha)) {
    const gk = [x.mnn, x.doza, x.mnn ? '' : x.savdo].join('\u0000'), gr = g.get(gk) || { mnn: x.mnn, doza: x.doza, d: new Map() };
    const dk = x.savdo + '\u0000' + x.ishlab, qd = /№\s*(\d+)/.exec(x.savdo);
    const o = gr.d.get(dk) || { savdo: x.savdo, qadoq: qd ? '№' + qd[1] : '', ishlab: x.ishlab, oxSana: '', oxNarx: 0, soni: 0, summa: 0 };
    reimbNarxQosh(o, x); o.soni += x.soni; o.summa += x.summa;
    gr.d.set(dk, o); g.set(gk, gr);
  }
  return [...g.values()].map((gr) => {
    const dorilar = [...gr.d.values()].map((o) => ({ savdo: o.savdo, qadoq: o.qadoq, ishlab: o.ishlab, narx: reimbNarx(o), soni: o.soni, summa: yax2(o.summa) }))
      .sort((a, b) => b.narx - a.narx || b.summa - a.summa || a.savdo.localeCompare(b.savdo));
    const mx = dorilar.length ? dorilar[0].narx : 0;
    return { mnn: gr.mnn, doza: gr.doza, summa: yax2(dorilar.reduce((a, o) => a + o.summa, 0)), soni: dorilar.reduce((a, o) => a + o.soni, 0),
      farq: yax2(dorilar.reduce((a, o) => a + (mx - o.narx) * o.soni, 0)), dorilar };
  }).sort((a, b) => b.summa - a.summa || a.mnn.localeCompare(b.mnn));
}
// Sinov: yuklash — server (reimb_yukla) bilan bir xil: tasdiq bo'lmasa — faqat hisoblaydi; ochir bo'lsa — FAQAT fayl davri ichidagi,
// faylda yo'q qatorlar o'chiriladi; qayta yuklansa yangilanadi, ikki marta sanalmaydi.
export function reimbYuklaSinov(qatorlar, { tasdiq = false, ochir = false } = {}) {
  const d = reimbDemo();
  const yangi = new Map((qatorlar || []).map((q) => [reimbKalit(q), q]));
  if (!yangi.size) throw new Error('Faylda dori qatori yo\'q');
  const sanalar = [...yangi.values()].map((q) => q.sana).sort(), dan = sanalar[0], gacha = sanalar[sanalar.length - 1];
  const yoq = [...d.qatorlar].filter(([k, q]) => !yangi.has(k) && q.sana >= dan && q.sana <= gacha);
  const yoqSumma = yax2(yoq.reduce((a, [, q]) => a + q.summa, 0));
  let qoshildi = 0, yangilandi = 0;
  for (const [k, q] of yangi) {
    const e = d.qatorlar.get(k);
    if (!e) qoshildi++;
    else if (e.soni !== q.soni || e.narx !== q.narx || e.summa !== q.summa || e.ishlab !== q.ishlab) yangilandi++;
  }
  if (!tasdiq) {
    return { tasdiq: false, qoshildi, yangilandi, ochiriladi: ochir ? yoq.length : 0, ochiriladi_summa: ochir ? yoqSumma : 0,
      faylda_yoq: yoq.length, faylda_yoq_summa: yoqSumma, jami: yangi.size, dan, gacha };
  }
  if (ochir) for (const [k] of yoq) d.qatorlar.delete(k);
  for (const [k, q] of yangi) d.qatorlar.set(k, { ...q });
  d.yuklandi = Date.now();
  return { tasdiq: true, qoshildi, yangilandi, ochirildi: ochir ? yoq.length : 0, ochirildi_summa: ochir ? yoqSumma : 0, faylda_yoq: yoq.length,
    jami: yangi.size, dan, gacha };
}
// Testlar uchun: namunani bo'shatish (bo'sh holat) yoki qayta yaratish.
export function reimbSinovTozala(bosh = false) { REIMB = bosh ? { qatorlar: new Map(), yuklandi: 0 } : null; }
// Kompyuterlardagi partiyalar (SQL partiyalar_royxat) — sinovda namuna; muddati o'tgan va yaqinlashgani ham bor.
const sanaKeyin = (kun) => { const d = new Date(Date.now() + kun * 864e5); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear(); };
export const partiyalar = (s) => JSON.parse(JSON.stringify(s.partiyalar || [
  { id: 'p1', xpn: 'Asetilsalitsil kislotasi', doza: '150 mg', savdoNomi: 'Trombopol 150 mg', seriya: '40326', ishlabChiqarilgan: '04.03.2026', yaroqlilik: sanaKeyin(400), narx: '52000', faol: true },
  { id: 'p2', xpn: 'Asetilsalitsil kislotasi', doza: '75 mg', savdoNomi: 'Kardiomagnil 75 mg', seriya: 'K7', ishlabChiqarilgan: '01.02.2026', yaroqlilik: sanaKeyin(20), narx: '89000', faol: true },
  { id: 'p3', xpn: 'Amlodipin', doza: '10 mg', savdoNomi: 'Koronim 10 mg', seriya: 'KR2511', ishlabChiqarilgan: '12.01.2026', yaroqlilik: sanaKeyin(-3), narx: '', faol: true },
  { id: 'p4', xpn: 'Bisoprolol', doza: '5 mg', savdoNomi: 'Konkor 5 mg', seriya: 'B1', ishlabChiqarilgan: '01.01.2026', yaroqlilik: sanaKeyin(300), narx: '', faol: false }
]));
export function punktQosh(s, nom) {
  const n = String(nom || '').trim().replace(/\s+/g, ' ');
  if (n.length < 2) throw new Error('Punkt nomini yozing');
  if (rs(s).punktlar.some((p) => p.nom === n)) throw new Error('Bunday nomli punkt bor');
  const p = { id: yangiId('p'), nom: n, ulangan: false };
  rs(s).punktlar.push(p);
  return p.id;
}
export function punktTaklif(s, id) {
  const p = rs(s).punktlar.find((x) => x.id === id);
  if (!p) throw new Error('Punkt topilmadi');
  if (!p.telefon) throw new Error('Avval punktdagi odamning telefon raqamini yozing — havola faqat shu raqamda ochiladi');
  return 'sinov' + id.replace(/\W/g, '');
}
// SQL punkt_telefon, punkt_uzish (27.10).
export function punktTelefon(s, id, tel) {
  const p = rs(s).punktlar.find((x) => x.id === id && !x.ichki), v = H.normTel(tel);
  if (!p) throw new Error('Punkt topilmadi');
  if (!v) throw new Error('Telefon raqami noto\'g\'ri (+998 XX XXX XX XX)');
  p.telefon = v;
  return v;
}
export function punktUzish(s, id) {
  const p = rs(s).punktlar.find((x) => x.id === id && !x.ichki);
  if (!p) throw new Error('Punkt topilmadi');
  p.ulangan = false;
}
export function rasmRoyxat(s, id, qr, matn) {
  const m = rs(s).xabarlar.find((z) => z.id === id && z.tur === 'rasm');
  if (!m) throw new Error('Rasm topilmadi');
  // Server bilan bir xil (audit M1): ko'rib chiqilgan rasmning QR'i qayta qo'shilmaydi — 0.
  if (qr && m.qr != null && m.korildi) return 0;
  if (qr) m.qr = String(matn || '');
  m.korildi = Date.now();
  const n = bemorQosh(s, m.punktId, m.id, demoRoyxat(matn));
  if (!qr && !n) throw new Error('Ro\'yxatda bemor topilmadi — JSHSHIR va himoya kodini yozing');
  return n;
}
export function punktQolda(s, punktId, matn) {
  if (!rs(s).punktlar.some((p) => p.id === punktId)) throw new Error('Punktni tanlang');
  const x = { id: yangiId('m'), punktId, ts: Date.now(), tur: 'matn', matn, korildi: Date.now() };
  const list = demoRoyxat(matn);
  if (!list.length) throw new Error('Ro\'yxatda bemor topilmadi — har bemor uchun JSHSHIR va himoya kodini yozing');
  rs(s).xabarlar.push(x);
  return bemorQosh(s, punktId, x.id, list);
}
// Punkt panelidan bitta bemor (server punkt_bemor bilan bir xil qoidalar).
export function punktBemor(s, punktId, f) {
  if (!rs(s).punktlar.some((p) => p.id === punktId)) throw new Error('Bu amal faqat punkt uchun');
  const x = H.punktBemorXato(f);
  if (x) throw new Error(Object.values(x)[0]);
  const jshshir = H.raqamlar(f.jshshir);
  const kodlar = [...new Set((f.kodlar || []).map(H.raqamlar).filter(Boolean))];
  if (kodlar.length > 5) throw new Error('Bitta bemorga 5 tagacha kod');
  if (rs(s).bemorlar.some((b) => b.punktId === punktId && b.jshshir === jshshir && b.kodlar.some((k) => kodlar.includes(k)))) {
    throw new Error('Bu bemor shu kod bilan allaqachon yuborilgan');
  }
  const m = { id: yangiId('m'), punktId, ts: Date.now(), tur: 'matn', matn: 'Paneldan qo\'lda', korildi: Date.now() };
  rs(s).xabarlar.push(m);
  bemorQosh(s, punktId, m.id, [{ ism: String(f.ism).trim().replace(/\s+/g, ' '), jshshir, kodlar, xato: [] }]);
  return rs(s).bemorlar[rs(s).bemorlar.length - 1].n;
}
// Kim berdi (SQL trigger bemor_berdi_kompyuter): ilovada «berildi»/«olib ketildi»ga o'tganda — qo'lda, o'sha xodim; chiqsa — o'chadi.
const berdiQoy = (b, eski, kim) => {
  const ber = (h) => h === 'berildi' || h === 'olindi';
  if (!ber(b.holat)) { delete b.berdi; delete b.qolda; } else if (!ber(eski)) { delete b.berdi; if (kim) b.qolda = kim; else delete b.qolda; }
};
// SQL bemor_holat (pul_audit.sql) qoidalari: olib ketildi — faqat berilgandan; DMED'da kodi berilgan (kodHolat) — navbat/ochilmadi'ga
// qaytmaydi; berilgan bemor qaytsa — dorilar, O'raldi, Oson tozalanadi (o'ralgan/Oson'dan chiqarilganni faqat direktor qaytaradi);
// navbatga qaytsa — kod natijalari (kodHolat) o'chadi; sabab — faqat «ochilmadi»da.
export function bemorHolat(s, id, holat, sabab, kim) {
  if (!['navbat', 'berildi', 'ochilmadi', 'olindi'].includes(holat)) throw new Error('Holatni tanlang');
  if (holat === 'ochilmadi' && String(sabab || '').trim().length < 2) throw new Error('Sababini yozing');
  const b = rs(s).bemorlar.find((z) => z.id === id);
  if (!b) throw new Error('Bemor topilmadi');
  const ber = (x) => x === 'berildi' || x === 'olindi';
  if (holat === 'olindi' && !ber(b.holat)) throw new Error('Avval "Berildi" bo\'lsin — berilmagan dori olib ketilmaydi');
  const qayt = holat === 'navbat' || holat === 'ochilmadi';
  if (qayt && Array.isArray(b.kodHolat) && b.kodHolat.some((k) => k && k.holat === 'berildi')) {
    throw new Error('Bu bemorning kodi DMED\'da berilgan — qaytarib bo\'lmaydi. Berilmagan kodni aptekadagi kompyuterda «Qayta urinish» bilan bering');
  }
  if (qayt && ber(b.holat)) {
    if ((b.oraldi || b.oson) && !sinovDirektor(s, kim)) throw new Error('Bu bemor ' + (b.oson ? 'Oson\'dan chiqarilgan' : 'o\'ralgan') + ' — qaytarishni faqat direktor qiladi');
    ['dorilar', 'oraldi', 'oraldiKim', 'oson', 'osonKim', 'aslida'].forEach((k) => delete b[k]);   // 02.12: aslida — SQL trigger «almashdi»
  }
  const eski = b.holat;
  Object.assign(b, { holat, sabab: holat === 'ochilmadi' ? String(sabab).trim().slice(0, 200) : undefined, holatTs: Date.now() });
  if (holat === 'navbat') delete b.kodHolat;
  berdiQoy(b, eski, kim);
}
export function bemorlarHammasi(s, punktId, kun, holat, kim) {
  const list = rs(s).bemorlar.filter((b) => b.punktId === punktId && H.kunKey(b.ts) === kun
    && b.holat === (holat === 'berildi' ? 'navbat' : 'berildi') && (holat !== 'berildi' || !(b.xato || []).length));
  list.forEach((b) => { const eski = b.holat; b.holat = holat; b.holatTs = Date.now(); berdiQoy(b, eski, kim); });
  return list.length;
}
export function punktgaXabar(s, punktId, kun) {
  const list = rs(s).bemorlar.filter((b) => b.punktId === punktId && H.kunKey(b.ts) === kun);
  if (!list.length) throw new Error('Bu kunda bemor yo\'q');
  const tayyor = list.filter((b) => b.holat === 'berildi' || b.holat === 'olindi').length;
  const t = (s.sozlama.aptekaNomi || 'Apteka') + '\n' + kun.slice(8) + '.' + kun.slice(5, 7) + ' ro\'yxat: ' + list.length + ' tadan ' + tayyor + ' tasi tayyor.';
  xabar(s, 'Punktga (sinov): ' + t);
  return t;
}
export function aptekaNomla(s, nom) {
  const n = String(nom || '').trim().replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 60) throw new Error('Apteka nomini yozing (2–60 harf)');
  s.sozlama.aptekaNomi = n;
}
// Punkt paneli (sinov): server punkt_holat bilan bir xil ko'rinish.
export function punktPanel(s, id) {
  const p = rs(s).punktlar.find((z) => z.id === id);
  s.apteka = s.sozlama.aptekaNomi;
  return { id, nom: p.nom, rasmlar: rs(s).xabarlar.filter((m) => m.punktId === id && m.tur === 'rasm' && !m.korildi).length,
    bemorlar: rs(s).bemorlar.filter((b) => b.punktId === id).map((b) => ({ ...b, jshshir: b.jshshir ? b.jshshir.slice(0, 1) + '•'.repeat(b.jshshir.length - 4) + b.jshshir.slice(-3) : null, kodlar: b.kodlar.length, qr: sinovQr(b) || undefined })) };   // server jshshir_niqob: tug'ilgan sana yashirin; qr — punkt_holat (10.11)
}

// Sinov ma'lumotlari (uydirma). Haqiqiy ro'yxat foydalanuvchidan keladi.
export function demoHolat() {
  return {
    versiya: 1,
    filiallar: [
      { id: 'osnovnoy', nom: 'Osnovnoy', asosiy: true },
      { id: 'f2', nom: '2-filial' },
      { id: 'f3', nom: '3-filial' }
    ],
    xodimlar: [
      { id: 'dir', ism: 'Direktor', filialId: 'osnovnoy', rol: 'direktor' },
      { id: 'malika', ism: 'Malika', filialId: 'osnovnoy', smena: 'kunduzgi', rol: 'sotuvchi', oylik: 3500000, avanslar: [] },
      { id: 'dilshod', ism: 'Dilshod', filialId: 'osnovnoy', smena: 'tungi', rol: 'sotuvchi', oylik: 3500000, avanslar: [] },
      { id: 'aziza', ism: 'Aziza', filialId: 'f2', smena: 'kunlik', rol: 'sotuvchi', oylik: 3000000, avanslar: [] },
      { id: 'bekzod', ism: 'Bekzod', filialId: 'f3', smena: 'kunlik', rol: 'sotuvchi', oylik: 3000000, avanslar: [] }
    ],
    smenalar: [],
    harakatlar: [],
    qarzlar: [],
    xabarlar: [],
    defektura: [],
    // Uydirma shtrix-kodlar (13 raqamli — to'g'ri EAN-13, qolgani Code 128).
    shtrixlar: [{ id: 'sh-1', guruh: 'Shprits', nom: '2 ml', kod: '4780000000014' }, { id: 'sh-2', guruh: 'Shprits', nom: '5 ml', kod: '4780000000021' },
      { id: 'sh-3', guruh: 'Shprits', nom: '10 ml', kod: '4780000000038' }, { id: 'sh-4', guruh: 'Sistema', nom: '', kod: '1000245' },
      { id: 'sh-5', guruh: 'Analgin', nom: 'ampula 2 ml', kod: 'AN50' }, { id: 'sh-6', guruh: 'Analgin', nom: 'tabletka №10', kod: '4780000000045' }],
    // Uydirma: faktura Excel'ga yozilganda serverdan keladi.
    kelgan: [{ nom: 'Trombopol 150 mg №60', soni: 20, ts: Date.now() - 36e5 }, { nom: 'Sitramon №10', soni: 50, ts: Date.now() - 36e5 },
      { nom: 'No-shpa 40 mg №24', soni: 10, ts: Date.now() - 864e5 }],
    prays: { soni: DEMO_PRAYS.length, yangilandi: null, kalit: false },
    // Uydirma punkt va bemorlar (JSHSHIR — 01.01.1900/2000 sanali, haqiqiy emas).
    retsept: {
      punktlar: [{ id: 'p-poli3', nom: '3-poliklinika', ulangan: true }],
      xabarlar: [{ id: 'm-1', punktId: 'p-poli3', ts: Date.now() - 36e5, tur: 'matn', matn: 'ro\'yxat' },
        { id: 'm-2', punktId: 'p-poli3', ts: Date.now() - 18e5, tur: 'rasm', rasm: true }],
      bemorlar: [
        { id: 'b-1', punktId: 'p-poli3', xabarId: 'm-1', ts: Date.now() - 36e5, n: 1, ism: 'Testova A.', jshshir: '30101000000011', kodlar: ['111222', '333444'], xato: [], holat: 'navbat' },
        { id: 'b-2', punktId: 'p-poli3', xabarId: 'm-1', ts: Date.now() - 36e5, n: 2, ism: 'Sinovov B.', jshshir: '40101000000022', kodlar: ['555666'], xato: [], holat: 'navbat' },
        { id: 'b-3', punktId: 'p-poli3', xabarId: 'm-1', ts: Date.now() - 36e5, n: 3, ism: 'Namunova C.', jshshir: '', kodlar: ['777888'], xato: ['JSHSHIR yo\'q'], holat: 'navbat' },
        { id: 'b-4', punktId: 'p-poli3', xabarId: 'm-1', ts: Date.now() - 36e5, n: 4, ism: 'Misolova D.', jshshir: '50101000000033', kodlar: ['999000'], xato: [], holat: 'berildi',
          dorilar: [{ nom: 'Trombopol 150 mg', xpn: 'Asetilsalitsil kislotasi 150 mg', soni: 30 }, { nom: 'Koronim 10 mg', xpn: 'Amlodipin 10 mg', soni: 30 }] },
        // Aptekadagi kompyuter QR retsept bo'yicha bergan bemor (C4): JSHSHIR va kod yo'q; qr — server belgisi (audit 10.11).
        { id: 'b-5', punktId: 'p-poli3', ts: Date.now() - 18e5, n: 5, ism: 'Qrova E.', jshshir: '', kodlar: [], xato: [], holat: 'berildi', qr: true,
          dorilar: [{ nom: 'Kardiomagnil 75 mg', xpn: 'Asetilsalitsil kislotasi 75 mg', soni: 100 }] }]
    },
    taminotchilar: [
      { id: 't-siroj', nom: 'Siroj', yuridik: false, boshlangichQarz: 5000000, ulangan: false, amallar: [] },
      { id: 't-bahodir', nom: 'Bahodir aka', yuridik: false, boshlangichQarz: 0, ulangan: false, amallar: [] },
      { id: 't-grandfarm', nom: 'Grandfarm', yuridik: true, boshlangichQarz: 0, ulangan: false, amallar: [] }
    ],
    // hisobBoshi (C3): 400 kundan eski yozuvlar yig'indisi — serverda hisoblanadi; sinovda doim 0.
    sozlama: { limitMijoz: 500000, limitXodim: 3000000, xulosaVaqti: '21:00', aptekaNomi: 'Shaxnoza Dinara Dorixona', boshlangich: { kassa: 0, uy: 0 }, hisobBoshi: { kassa: 0, uy: 0 } }
  };
}

// ---- Qarz daftar (10.12): sinov rejimida — bo'sh daftar, PIN belgisi holatda ----
export function daftarKorish(S, men) {
  const bugun = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const pinlar = (S.daftar && S.daftar.pinlar) || {};
  const xodimlar = (S.xodimlar || []).filter((x) => x.faol !== false).map((x) => ({ id: x.id, ism: x.ism, rol: x.rol, pin: !!pinlar[x.id] }));
  return { bugun, filiallar: (S.filiallar || []).map((f) => ({ id: f.id, nom: f.nom, ...(f.daftarLimit ? { limit: f.daftarLimit } : {}) })), xodimlar, qarzlar: [], men: men.id, dir: men.rol === 'direktor' };
}
export function daftarPinQoy(S, men, yangi) {
  if (!/^\d{4}$/.test(String(yangi || ''))) throw new Error('PIN — 4 ta raqam');
  S.daftar = { ...(S.daftar || {}), pin: true, pinlar: { ...((S.daftar && S.daftar.pinlar) || {}), [men.id]: true } };
  return { ok: true };
}
export function daftarLimitQoy(S, men, filialId, limit) {
  if (men.rol !== 'direktor') throw new Error('Faqat direktor');
  const l = Number(limit);
  if (!Number.isSafeInteger(l) || l < 0) throw new Error('Limit noto\'g\'ri');
  if (l > 0 && l < 10000) throw new Error('Limit juda kichik — so\'mda yozing (masalan 5 000 000)');
  const f = (S.filiallar || []).find((x) => x.id === filialId);
  if (!f) throw new Error('Filial topilmadi');
  if (l) f.daftarLimit = l; else delete f.daftarLimit;
  return { ok: true, ochiq: 0 };
}
export function daftarFoizQoy(S, men, id, foiz) {
  if (men.rol !== 'direktor') throw new Error('Faqat direktor');
  const f = Number(foiz);
  if (!Number.isInteger(f) || f < 0 || f > 50) throw new Error('Foiz 0 dan 50 gacha');
  return { ok: true, id, foiz: f };
}
export function daftarPinTozala(S, men, id) {
  if (men.rol !== 'direktor') throw new Error('Faqat direktor');
  if (S.daftar && S.daftar.pinlar) delete S.daftar.pinlar[id];
  return { ok: true };
}
