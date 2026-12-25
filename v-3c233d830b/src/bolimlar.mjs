// Xodim va direktor uchun umumiy bo'limlar: prays-list qidiruvi va defektura (kam qolgan dorilar).
import * as H from './hisob.mjs';
import { h, input, kartaSarlavha, ochiqEsla, sana, sheet, tasdiqlash, vaqt } from './ui.mjs';
import { osonEskimi, osonKarta, osonVaqtEl } from './oson-qoldiq.mjs';
import { mijozQism } from './mijoz.mjs';
import { skanerTugma } from './shtrix-skan.mjs';
import { ikon } from './ikon.mjs';
import { kutayotganKuzat, kutayotganTashlangan } from './sorov.mjs';

export const DEF_HOLAT = { yangi: ['Kerak', 'var(--warn)'], buyurtma: ['Buyurtma berilgan', 'var(--info)'], keldi: ['Keldi ✓', 'var(--accent)'] };
// Kim yozgan (06.11; foydalanuvchi: "defekturani qaysi xodim yozgani ham ko'rinib tursin"): guruhdagi yozuvlarning xodimlari,
// takrorsiz, yozilish tartibida; ro'yxatda yo'q (ishdan bo'shagan) — «sobiq xodim».
export function yozganlar(S, d) {
  const ismi = (id) => ((S.xodimlar || []).find((z) => z.id === id) || {}).ism || 'sobiq xodim';
  const ids = [];
  (d.yozuvlar || []).slice().sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach((z) => { if (z.xodimId && !ids.includes(z.xodimId)) ids.push(z.xodimId); });
  return ids.map(ismi).join(', ');
}
export const yozganEl = (S, d) => { const t = yozganlar(S, d); return t ? h('div', { class: 'muted def-kim' }, 'Yozdi: ' + t) : null; };
// Qo'lda «Keldi» (audit 06.11: bir bosishda, qaytarib bo'lmaydi — shu nomli hamma filial yozuvi yopilib, kutayotgan mijozlarga
// «dori keldi» xabari ketardi): tasdiq bilan — nechta filial va mijoz.
export function keldiTasdiq(d) {
  const ochiq = (d.yozuvlar || []).filter((z) => z.holat === 'yangi' || z.holat === 'buyurtma');
  const filial = new Set(ochiq.map((z) => z.filialId)).size;
  const mijoz = (d.yozuvlar || []).reduce((s, z) => s + (Number(z.mijoz) || 0), 0);
  return tasdiqlash('«' + d.nom + '» keldimi?' + (filial > 1 ? ' ' + filial + ' ta filialdagi yozuv ham yopiladi.' : '')
    + (mijoz ? ' ' + mijoz + ' ta kutayotgan mijozga «dori keldi» xabari boradi.' : '') + ' Buni qaytarib bo\'lmaydi.');
}

// Oxirgi qidiruv natijasi — maydon kaliti (k) bo'yicha: { soz, natija, vaqt }. Faqat muvaffaqiyatli javob saqlanadi.
const PRAYS_KESH = new Map();
const PRAYS_KESH_MS = 10 * 60e3;
// Qidiruv maydoni: yozgan sari (biroz kutib) prays-listdan topadi. tanlansa(nom) berilsa — natijani bosish mumkin.
// k — sahifadagi maydon kaliti (ekran qayta chizilganda yozilgani saqlanadi).
// qoshimcha(soz) → [{nom, izoh}] — praysdan oldin ko'rsatiladigan nomlar (ixtiyoriy);
// topilmasa(soz) → element — hech narsa topilmaganda (masalan "Praysda yo'q — o'zim yozaman" tugmasi).
export function praysMaydon(ctx, { yorliq = 'Dori nomi', tanlansa = null, cheklov = 30, k = null, qoshimcha = null, topilmasa = null, misol = 'trombo 150', klav = null } = {}) {
  const f = input(yorliq, { inputmode: 'search', placeholder: 'Masalan: ' + misol, autocomplete: 'off', k });
  const natija = h('div', { class: 'list' });
  let navbat = 0, taymer = null;
  const tugma = (nom, ong) => h('button', { type: 'button', class: 's', 'data-klav': klav, style: 'justify-content:space-between;text-align:left;height:auto;padding:10px 12px',   // klav 'qoldir' — bosilgach klaviatura ochiq qoladi (ui.mjs)
    onclick: () => { f.qiymat(nom); natija.textContent = ''; tanlansa(nom); } }, h('span', { 'data-asl': '' }, nom), h('span', { class: 'muted', style: 'white-space:nowrap' }, ong));
  // 06.11: server xatoni kechirib qidiradi (prays + Oson katalogi): narx va Oson'dagi qoldiq; aniq topilmasa — «shunga o'xshash».
  const izoh = (q) => (q.tax ? '≈ ' : '') + [q.narx ? H.som(q.narx) : '', q.soni == null ? '' : Number(q.soni) > 0 ? 'bizda bor' : 'tugagan'].filter(Boolean).join(' · ');   // ≈ — taxminiy moslik
  const chiz = (r, soz) => {
    natija.textContent = '';
    if (!soz || soz.trim().length < 2) return;
    // Ro'yxatda bor nomlar oldin; prays natijasidan ular takrorlanmaydi.
    const qo = qoshimcha ? qoshimcha(soz) : [];
    const bor = new Set(qo.map((z) => H.qidiruvKalit(z.nom)));
    const pr = r.filter((q) => !bor.has(H.qidiruvKalit(q.nom)));
    if (!qo.length && !pr.length) {
      natija.append(h('div', { class: 'muted' }, 'Topilmadi' + (tanlansa && !topilmasa ? ' — nomini to\'liq yozib qo\'shavering' : ' — boshqacha yozib ko\'ring (masalan faqat nomining boshi)')));
      if (topilmasa) natija.append(topilmasa(soz));
      return;
    }
    if (!qo.length && pr[0].tax) natija.append(h('div', { class: 'msg info taxminiy-sarlavha' }, 'Aniq topilmadi — shu dorini nazarda tutdingizmi?'));
    qo.forEach((z) => natija.append(tugma(z.nom, z.izoh)));
    pr.slice(0, cheklov).forEach((q) => natija.append(tanlansa ? tugma(q.nom, izoh(q))
      : h('div', { class: 'line' }, h('span', { 'data-asl': '' }, q.nom), h('b', { style: 'white-space:nowrap' }, izoh(q)))));
    if (topilmasa) natija.append(topilmasa(soz));
  };
  // Audit 09.11: xato (internet, server) — «Topilmadi» emas (xodim mijozga «yo'q» deb yubormasin): aniq xabar va «Qayta urinish».
  const xatoChiz = () => {
    natija.textContent = '';
    natija.append(h('div', { class: 'msg warn', role: 'alert' }, 'Qidirib bo\'lmadi — internetni tekshiring'),
      h('button', { type: 'button', class: 's', onclick: () => izla(0) }, 'Qayta urinish'));
  };
  const keshKalit = k ? 'k:' + k : null;
  const izla = (kut) => {
    clearTimeout(taymer);
    const soz = f.i.value, men = ++navbat;
    if (soz.trim().length < 2) { chiz([], soz); return; }
    taymer = setTimeout(() => Promise.resolve().then(() => ctx.qidir(soz)).then((r) => {
      if (keshKalit) PRAYS_KESH.set(keshKalit, { soz, natija: r || [], vaqt: Date.now() });
      if (men === navbat && natija.isConnected) chiz(r || [], soz);
    }, () => { if (men === navbat && natija.isConnected) xatoChiz(); }), kut);
  };
  // Audit 09.11: ekran qayta chizilganda (fon yangilanishi) shu so'z uchun natija keshdan — qayta so'ralmaydi, o'chib-yonmaydi.
  const keshdan = () => {
    const c = keshKalit && PRAYS_KESH.get(keshKalit);
    if (!c || c.soz !== f.i.value || Date.now() - c.vaqt > PRAYS_KESH_MS) return false;
    chiz(c.natija, c.soz);
    return true;
  };
  f.i.addEventListener('input', () => izla(300));
  if (f.i.value.trim().length >= 2 && !tanlansa) { if (!keshdan()) izla(0); }   // ekran qayta chizildi — qidiruv natijasi ham qaytadi
  // Audit 06.11: tanlash maydoni (defektura) — yozib turganda ekran qayta chizilsa, takliflar ham qaytadi (fokus tiklangach).
  else if (tanlansa) setTimeout(() => { if (document.activeElement === f.i && f.i.value.trim().length >= 2 && !keshdan()) izla(0); }, 0);
  // Qutidagi shtrix-kod (kamera, qo'llab-quvvatlansa) — raqam qidiruvga yoziladi, server shu dorini topadi.
  const el = h('div', { class: 'skan-maydon' }, f.el, skanerTugma((kod) => { f.qiymat(kod); izla(0); }));
  return { el, natija, f };
}

export function praysQidiruv(ctx) {
  const { S } = ctx;
  const p = S.prays || {};
  const box = h('div', { style: 'display:flex;flex-direction:column;gap:12px' });
  if (!p.soni) {
    box.append(h('div', { class: 'card muted' }, 'Prays-list hali yuklanmagan. Aptekadagi kompyuterda nakladnoy dasturida "Praysni ilovaga yuborish" bosilgach shu yerda qidiriladi.'));
    return box;
  }
  const q = praysMaydon(ctx, { yorliq: 'Dori qidirish', k: 'prays-soz' });
  box.append(h('div', { class: 'card' }, q.el, h('div', { class: 'muted' }, p.soni + ' ta dori · narx — sotuv narxi (K ustuni)' + (p.yangilandi ? ' · yangilangan ' + sana(p.yangilandi) : '')), q.natija));
  return box;
}

// Kelgan dorilar (nakladnoy Excel'ga yozgan, 7 kun): defekturaga yozilganlari tepada alohida — xodim izlab o'tirmasin.
// defsiz — «Defekturaga yozilganlar keldi» bloki ko'rsatilmaydi (direktor Defektura → Keldi'da ro'yxat tepada turadi).
export function kelganKarta(S, o = {}) {
  const kelgan = S.kelgan || [];
  const fil = (id) => (S.filiallar.find((f) => f.id === id) || {}).nom || id;
  const defKeldi = H.defekturaGuruh((S.defektura || []).filter((d) => d.holat === 'keldi'));
  const defNomlar = new Set(defKeldi.map((d) => d.nom.toLowerCase()));
  const card = h('div', { class: 'card list' }, kartaSarlavha('Kelgan dorilar (7 kun)'));
  if (defKeldi.length && !o.defsiz) {
    card.append(h('div', { style: 'background:var(--soft);border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:4px' },
      h('b', { style: 'color:var(--accent)' }, '✓ Defekturaga yozilganlar keldi (' + defKeldi.length + ')'),
      ...defKeldi.map((d) => h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', { 'data-asl': '' }, d.nom),
        h('span', { class: 'muted', style: 'text-align:right' }, d.filiallar.map(fil).join(', '))))));
  }
  if (!kelgan.length) { card.append(h('div', { class: 'muted' }, 'Hali yozilmagan. Faktura Excel\'ga yozilganda shu yerda chiqadi.')); return card; }
  const kunlar = new Map();
  kelgan.forEach((k) => { const s = sana(k.ts); if (!kunlar.has(s)) kunlar.set(s, []); kunlar.get(s).push(k); });
  // Audit 09.11: 7 kunda yuzlab dori bo'lishi mumkin — avval 30 tasi, qolgani «Yana N ta» bilan (shu joyda, chizish eslab qoladi).
  // Kun bo'limlari kalitli: ochilgani/yopilgani fon yangilanishida o'zgarmaydi.
  const kalit = 'kelgan' + (o.defsiz ? '-d' : '');
  const chegara = Math.max(YANA_QADAM, yanaSoni.get(kalit) || 0);
  let chizildi = 0;
  [...kunlar.entries()].forEach(([s, list], i) => {
    if (chizildi >= chegara) return;
    const det = ochiqEsla(h('details', {}, h('summary', {}, s + ' · ' + list.length + ' ta dori')), kalit + ':' + s, i === 0);
    list.slice(0, chegara - chizildi).forEach((k) => {
      const def = defNomlar.has(String(k.nom).toLowerCase());
      det.append(h('div', { class: 'line', style: def ? 'background:var(--soft);border-radius:10px;padding:6px 8px' : '' },
        h('span', {}, def ? '✓ ' : '', h('span', { 'data-asl': '' }, k.nom), def ? ' (defekturada edi)' : ''), h('span', { class: 'muted', style: 'white-space:nowrap' }, k.soni != null ? k.soni + ' ta' : '')));
      chizildi++;
    });
    card.append(det);
  });
  const qoldi = kelgan.length - chizildi;
  if (qoldi > 0) {
    card.append(h('button', { type: 'button', class: 's yana-tugma', onclick: () => {
      yanaSoni.set(kalit, chegara + YANA_QADAM);
      const yangi = kelganKarta(S, o);
      card.replaceWith(yangi);
      const b = yangi.querySelector('.yana-tugma') || yangi.querySelector('summary');
      if (b) b.focus({ preventScroll: true });
    } }, yanaMatn(qoldi)));
  }
  return card;
}

// Uzun ro'yxatlar (audit 09.11: Keldi, Defektura chegarasiz chizilardi): avval 30 ta, «Yana N ta» — keyingi 30 ta shu joyda.
// Necha ta ochilgani kalit bo'yicha eslanadi (ekran qayta chizilganda ham).
const YANA_QADAM = 30;
const yanaSoni = new Map();
const yanaMatn = (q) => (q <= YANA_QADAM ? 'Yana ' + q + ' ta' : 'Yana ' + YANA_QADAM + ' ta (jami ' + q + ' ta qoldi)');
function yanaRoyxat(konteyner, items, qator, kalit) {
  let n = Math.max(YANA_QADAM, yanaSoni.get(kalit) || 0);
  const tugma = h('button', { type: 'button', class: 's yana-tugma' });
  items.slice(0, n).forEach((d) => konteyner.append(qator(d)));
  const yangila = () => { const q = items.length - n; tugma.hidden = q <= 0; tugma.textContent = yanaMatn(Math.max(0, q)); };
  tugma.addEventListener('click', () => {
    const eski = n;
    n += YANA_QADAM; yanaSoni.set(kalit, n);
    const yangi = items.slice(eski, n).map(qator);
    yangi.forEach((el) => konteyner.insertBefore(el, tugma));
    yangila();
    // Tugma yashirindi (hammasi ko'rindi) — fokus yo'qolmasin: qo'shilgan birinchi qatorga.
    if (tugma.hidden && yangi[0]) { yangi[0].tabIndex = -1; yangi[0].focus({ preventScroll: true }); }
  });
  yangila();
  if (items.length > n) konteyner.append(tugma);
  return konteyner;
}

// 23.12 (egasi: «oldindan bor deb ko'rsatayabdi, shuni olib tashla — shunchaki ogohlantirib qo'ysa bo'ldi»): ro'yxatdagi dori taklif
// qilinmaydi va yozishni to'xtatmaydi — faqat ogohlantirish: qaysi dori, qaysi filialda, holati.
function defBorMatn(S, g, soz) {
  if (String(soz || '').trim().length < 3) return null;
  const mos = g.filter((d) => H.qidiruvMos(soz, d.nom));
  if (!mos.length) return null;
  const fil = (id) => ((S.filiallar || []).find((f) => f.id === id) || {}).nom || id;
  return ['⚠ Oldin yozilgan: ', ...mos.slice(0, 2).flatMap((d, i) => [i ? '; ' : null, h('b', { 'data-asl': '' }, d.nom), ' — ',
    h('span', { 'data-asl': '' }, d.filiallar.map(fil).join(', ')), d.holat === 'buyurtma' ? ' · buyurtma berilgan' + (d.holatTs ? ' ' + sana(d.holatTs) : '') : ' · kerak']),
    mos.length > 2 ? ' va yana ' + (mos.length - 2) + ' ta' : null, '. Baribir yozsangiz bo\'ladi.'].filter(Boolean);
}
// Buyurtma berilgan dori yana yozilgan bo'lsa (guruh «Kerak»ka qaytadi) — ikki marta buyurtma qilinmasin.
export function defQaytaMatn(d) {
  if (d.holat !== 'yangi') return null;
  const b = (d.yozuvlar || []).filter((z) => z.holat === 'buyurtma');
  return b.length ? '⚠ Buyurtma berilgan edi ' + sana(Math.max(...b.map((z) => z.holatTs || z.ts || 0))) + ' — yana yozildi' : null;
}
export const defQaytaEl = (d) => { const t = defQaytaMatn(d); return t ? h('div', { class: 'def-qayta' }, t) : null; };
// Yozilgan, lekin serverga hali yetmagan nomlar shu telefonda turadi: xodim bir nechtasini tez yozib ilovani darhol yopsa ham
// yo'qolmaydi — keyingi ochilishda yuboriladi (12 soatgacha, faqat o'sha xodim nomidan). Aslida yetib borgan bo'lsa — server
// o'zining ochiq yozuvini qaytaradi, ikki nusxa bo'lmaydi (20261223040000_defektura_takror).
const DEF_KUT = 'apteka-defektura-kut';
const kutOl = () => { try { const l = JSON.parse(localStorage.getItem(DEF_KUT) || '[]'); return Array.isArray(l) ? l.filter((z) => z && typeof z.nom === 'string') : []; } catch (e) { return []; } };
const kutQoy = (l) => { try { if (l.length) localStorage.setItem(DEF_KUT, JSON.stringify(l.slice(-100))); else localStorage.removeItem(DEF_KUT); } catch (e) { /* yopiq xotira */ } };
const kutKim = (S) => (S && S.men && S.men.id) || '';
const kutQosh = (S, nom) => kutQoy([...kutOl(), { nom, m: kutKim(S), t: Date.now() }]);
const kutOlib = (S, nom) => { const l = kutOl(), m = kutKim(S), i = l.findIndex((z) => z.nom === nom && z.m === m); if (i >= 0) { l.splice(i, 1); kutQoy(l); } };
// app.mjs: birinchi holat kelgach, bir marta.
export async function defKutganYubor(ctx) {
  const m = kutKim(ctx.S), chegara = Date.now() - 12 * 3600e3;
  // 24.12: eskirgani jim yo'qolmasin — nomlari aytiladi; yetmagani (internet, server) ro'yxatda qoladi, keyingi ochilishda yana.
  const eski = kutOl().filter((z) => !(z.t > chegara) && z.m === m);
  kutQoy(kutOl().filter((z) => z.t > chegara));
  if (eski.length) ctx.toast('Yuborilmay qolgan, qaytadan yozing: ' + eski.map((z) => z.nom).slice(0, 5).join(', ') + (eski.length > 5 ? ' va yana ' + (eski.length - 5) + ' ta' : ''), 'xato');
  const l = kutOl().filter((z) => z.m === m);
  let n = 0;
  for (const z of l) { const r = await ctx.amalFon('defekturaYoz', z.nom, ''); if (r == null) continue; kutOlib(ctx.S, z.nom); n++; }
  if (n) ctx.toast('Oldingi safar yozilgan ' + n + ' ta dori yuborildi ✓');
  return n;
}
// «Shumi?» uchun: nomning undoshlari (birinchi 3 tasi) bir xil bo'lsa — o'xshash (trambapol ~ Тромбопол; bint ≁ Бисопролол).
const suyak = (s) => H.qidiruvKalit(String(s || '').replace(/\d+/g, ' ')).replace(/[^a-z]|[aeiouy]/g, '').slice(0, 3);
export const oxshashNom = (a, b) => { const x = suyak(a), y = suyak(b); return x.length >= 2 && x === y; };
// Xodim: kam qolgan dorini yozadi; hamma filiallar ro'yxatini ko'radi (boshqa xodimlar yozganini ham).
// 23.12 (egasi: «hodimlar yana eski daftarga yozishni boshlabdi — ideal qilib ber, yozish muammo tug'dirmasin»): daftardagidek ketma-ket
// yozish. Nom + Enter (yoki taklifni bir bosish) — darhol ro'yxatda, maydon bo'shaydi, oyna ochiq qoladi. Hech narsa so'ralmaydi va
// kutilmaydi: server fonda (amalFon), internet yo'q bo'lsa — navbatda (sorov.mjs OFLAYN). Nom bazadagiga o'xshasa — «Shumi?» yozilgandan
// KEYIN, ixtiyoriy (avval «Shu dorimi?» oynasi yozishni to'xtatardi — 06.11). Nomni direktor ham keyin to'g'irlaydi.
export function defekturaYozKarta(ctx, o = {}) {
  const { S } = ctx;
  const praysBor = !!(S.prays && S.prays.soni);
  const g = H.defekturaGuruh((S.defektura || []).filter((d) => d.holat !== 'keldi'));
  const bir = (a, b) => H.defNom(a).toLowerCase() === H.defNom(b).toLowerCase();
  const oldingi = new Set((S.defektura || []).map((d) => d.id));   // bor yozuvlar (shu oynada yozilganlari ham qo'shiladi)
  const yubor = ctx.amalFon || (ctx.oson && ctx.oson.amalFon) || ctx.amal;
  const uuid = (r) => (typeof r === 'string' && r ? r : null);   // takror / navbatda — id yo'q
  let navbat = Promise.resolve();   // tartib bilan: daftardagi ketma-ketlik saqlansin
  const ketma = (fn) => { const p = navbat.then(fn); navbat = p.catch(() => {}); return p; };

  const q = praysMaydon(ctx, { yorliq: 'Dori nomi', cheklov: 4, k: 'def-nom', misol: 'парацетамол', klav: 'qoldir', tanlansa: (nom) => { qosh(nom, true); } });
  const maydon = q.f.i;
  maydon.setAttribute('enterkeyhint', 'send');
  maydon.setAttribute('spellcheck', 'false');
  const ogoh = h('div', { class: 'msg warn def-ogoh', role: 'status', hidden: true });
  const ogohYangila = () => { const t = defBorMatn(S, g, maydon.value); ogoh.hidden = !t; ogoh.replaceChildren(...(t || [])); };
  maydon.addEventListener('input', ogohYangila);
  ogohYangila();   // ekran qayta chizilganda — yozilgani turibdi
  const sarl = h('h3', { class: 'def-tez-s', role: 'status', hidden: true });
  const royxat = h('div', { class: 'def-tez' });
  const tayyor = h('button', { type: 'button', class: 's', hidden: !o.oynada, onclick: () => { if (H.defNom(maydon.value).length >= 2) qosh(maydon.value); if (o.yop) o.yop(); } }, 'Tayyor');
  const sanoq = () => { const n = royxat.children.length; sarl.hidden = !n; sarl.textContent = 'Yozildi: ' + n + ' ta'; };
  const bosha = () => { maydon.value = ''; maydon.dispatchEvent(new window.Event('input')); maydon.focus(); };   // kutilayotgan qidiruv ham bekor

  // Bitta yozilgan dori qatori: holati, «Shumi?» (ixtiyoriy), izoh, ×.
  function qatorQil(nom, tanlangan) {
    let id = null, holat = 'ketdi', takror = false;   // takror — o'zining eski yozuvi qaytdi
    const belgi = h('span', { class: 'def-tez-b', 'aria-hidden': 'true' }, '…');
    const nomEl = h('b', { 'data-asl': '' }, nom);
    const past = h('div', { class: 'def-tez-p' });
    const ochir = h('button', { type: 'button', class: 'def-tez-x', 'aria-label': 'O\'chirish: ' + nom, hidden: true }, '×');
    const izohT = h('button', { type: 'button', class: 'link def-tez-i', hidden: true }, '+ izoh');
    const el = h('div', { class: 'def-tez-q' }, belgi, h('div', { class: 'def-tez-m' }, nomEl, past), izohT, ochir);
    const qoy = (yangi, matn) => {
      holat = yangi; el.dataset.holat = yangi;
      belgi.textContent = { ketdi: '…', ok: '✓', kut: '⏳', xato: '!' }[yangi];
      ochir.hidden = !(yangi === 'ok' && id && !takror) && yangi !== 'xato';
      izohT.hidden = !(yangi === 'ok' && id);
      past.replaceChildren(...(matn ? [matn] : []));
    };
    const yoz = () => {
      qoy('ketdi');
      const yozNom = nom;
      kutOlib(S, yozNom); kutQosh(S, yozNom);
      return ketma(() => yubor('defekturaYoz', yozNom, '')).then((r) => {
        if (r != null) kutOlib(S, yozNom);   // 24.12: yozilmagani ro'yxatda qoladi — ilova yopilsa ham keyin yuboriladi
        if (r == null) {
          qoy('xato', h('button', { type: 'button', class: 'link', onclick: yoz }, 'Yozilmadi — qayta yuborish'));
          if (!el.isConnected && ctx.toast) ctx.toast('«' + nom + '» yozilmadi — qaytadan yozing', 'xato');
          return;
        }
        id = uuid(r); takror = !!id && oldingi.has(id);   // × eski yozuvni o'chirib yubormasin
        if (id) oldingi.add(id);
        if (r && r.navbatda) {
          qoy('kut', 'Internet kelganda o\'zi yuboriladi');
          // Navbat bo'shagach — «yuborildi» (24.12: ⏳ yuborilgandan keyin ham turib qolardi).
          const boshi = Date.now();
          const toxta = kutayotganKuzat((n) => {
            if (n) return;
            toxta();
            if (holat !== 'kut') return;
            // Server rad etgan bo'lsa — «yuborildi» deyilmaydi (ilova umumiy xabar ham beradi).
            if (kutayotganTashlangan().some((z) => /defektura/i.test(z.api) && z.vaqt >= boshi)) qoy('xato', 'Yozilmadi — qaytadan yozing');
            else qoy('ok', 'Yuborildi');
          });
          return;
        }
        qoy('ok', takror ? 'Buni oldin ham yozgansiz' : null);
        if (!tanlangan && id && !takror) shumi();
      });
    };
    // Bazadagi o'xshash nomlar — yozilgandan keyin; bosilsa to'g'ri nom yoziladi, so'ng eskisi o'chadi (xato bo'lsa — hech biri yo'qolmaydi).
    const shumi = () => Promise.resolve().then(() => (ctx.qidir ? ctx.qidir(nom) : [])).then((r) => {
      const t = (r || []).filter((z) => z && z.nom);
      if (holat !== 'ok' || !el.isConnected || !t.length || t.some((z) => bir(z.nom, nom)) || g.some((d) => bir(d.nom, nom))) return;
      const yaqin = t.filter((z) => oxshashNom(nom, z.nom)).slice(0, 2);
      if (!yaqin.length) return;
      past.replaceChildren(h('span', { class: 'muted' }, 'Shumi? (ixtiyoriy)'), ...yaqin.map((z) => h('button', { type: 'button', class: 'def-tez-t', 'data-asl': '', onclick: () => {
        const yangi = H.defNom(z.nom), eskiId = id;
        qoy('ketdi');
        ketma(() => yubor('defekturaYoz', yangi, '')).then((r2) => {
          const id2 = uuid(r2);
          if (!id2) { qoy('ok', r2 == null ? 'Nom almashmadi — o\'zingiz yozgani qoldi' : null); return null; }
          nom = yangi; nomEl.textContent = yangi; ochir.setAttribute('aria-label', 'O\'chirish: ' + yangi); id = id2; takror = oldingi.has(id2); oldingi.add(id2); qoy('ok');
          return id2 === eskiId ? null : ketma(() => yubor('defekturaOchir', eskiId));
        });
      } }, z.nom)));
    }).catch(() => { /* taklifsiz — dori baribir yozilgan */ });
    ochir.addEventListener('click', () => {
      if (holat === 'xato') { kutOlib(S, nom); el.remove(); sanoq(); return; }
      const o1 = id;
      qoy('ketdi');
      ketma(() => yubor('defekturaOchir', o1)).then((r) => { if (r == null) { qoy('ok'); return; } el.remove(); sanoq(); });
    });
    izohT.addEventListener('click', () => {
      const i = h('input', { type: 'text', maxlength: '200', placeholder: 'Masalan: mijoz so\'radi', 'aria-label': 'Izoh: ' + nom });
      const saqla = () => {
        const v = i.value.trim();
        if (!v) { qoy('ok'); return; }
        qoy('ketdi', v);
        // Server: o'zining «Kerak»dagi yozuvi qaytadi va izohi yangilanadi (20261223040000_defektura_takror).
        ketma(() => yubor('defekturaYoz', nom, v)).then((r) => { qoy('ok', r == null ? 'Izoh saqlanmadi' : v); });
      };
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saqla(); maydon.focus(); } });
      izohT.hidden = true;
      past.replaceChildren(h('div', { class: 'def-tez-iz' }, i, h('button', { type: 'button', class: 'sm', onclick: () => { saqla(); maydon.focus(); } }, 'Saqlash')));
      i.focus();
    });
    return { el, yoz };
  }
  function qosh(matn, tanlangan) {
    const nom = H.defNom(matn);
    if (!nom && royxat.children.length) { maydon.focus(); return; }   // Enter ikki marta bosildi — xato emas
    if (nom.length < 2) { q.f.xato('Dori nomini yozing'); maydon.focus(); return; }
    if (nom.length > 200) { q.f.xato('Nom juda uzun'); maydon.focus(); return; }
    const z = qatorQil(nom, tanlangan);
    royxat.prepend(z.el);   // oxirgi yozilgani — tepada (klaviatura ochiqda ham ko'rinadi)
    sanoq(); bosha(); z.yoz();
  }
  // Ko'p qatorli matn qo'yilsa (Telegram'dan, eslatmadan) — har qator alohida dori.
  maydon.addEventListener('paste', (e) => {
    const m = e.clipboardData && e.clipboardData.getData('text');
    const l = String(m || '').split(/\r?\n/).map((s) => H.defNom(s.replace(/^\s*(?:\d{1,2}[.)]\s+|[-•*]\s+)/, ''))).filter((s) => s.length >= 2 && s.length <= 200);
    if (l.length < 2) return;
    e.preventDefault();
    l.slice(0, 40).forEach((s) => qosh(s, l.length > 10));   // ko'p bo'lsa — «Shumi?» so'rovlarisiz (server chegarasi)
    if (l.length > 40 && ctx.toast) ctx.toast('Birdaniga 40 tagacha — qolgan ' + (l.length - 40) + ' tasini alohida qo\'ying', 'xato');
  });
  const qoshT = h('button', { type: 'submit', class: 'p', 'data-klav': 'qoldir' }, 'Qo\'shish');
  q.el.classList.add('def-tez-kir');
  // Forma: Enter hamma klaviaturada (Android'da keydown 'Enter' har doim ham kelmaydi) — submit.
  const forma = h('form', { novalidate: true, autocomplete: 'off' }, q.el);
  forma.addEventListener('submit', (e) => { e.preventDefault(); qosh(maydon.value); });
  q.el.append(qoshT);   // «Qutidan» bilan bir qatorda — klaviatura ochiqda takliflar ham ko'rinsin
  // Bosganda klaviatura yopilib-ochilmasin: fokus maydonda qoladi.
  [q.natija, qoshT].forEach((e) => e.addEventListener('mousedown', (x) => x.preventDefault()));
  return h('div', { class: 'card' + (o.oynada ? ' def-yoz' : '') }, o.oynada ? null : kartaSarlavha('Defektura — kam qolgan dori'),
    forma, ogoh, q.natija, sarl, royxat,
    h('div', { class: 'muted' }, (praysBor ? 'Yozib «Qo\'shish»ni bosing yoki chiqqan nomni tanlang' : 'Yozib «Qo\'shish»ni bosing') + ' — darhol yoziladi, keyingisini yozavering. Klaviaturadagi 🎤 bilan aytsangiz ham bo\'ladi.'),
    tayyor);
}

// «Defekturaga yozish» oynasi (xodim va direktor): ketma-ket yozish, «Tayyor» — yopish.
export function defYozOch(ctx) {
  sheet('Defekturaga yozish', (box, close) => box.append(defekturaYozKarta(ctx, { oynada: true, yop: close })));
}
// Direktor Bugun'dagi kabi yozish qatori: maydon ko'rinishidagi tugma + «+» — ikkalasi ham oynani ochadi.
export function defYozQator(ctx, o = {}) {
  return h('div', { class: o.ichida ? 'yd-yoz-q' : 'card yd-yoz-q def-yoz-qator' },
    h('button', { type: 'button', class: 'yd-yoz-m', onclick: () => defYozOch(ctx) }, 'Dori nomini yozing'),
    h('button', { type: 'button', class: 'yd-yoz-plus', 'aria-label': 'Defekturaga dori yozish', onclick: () => defYozOch(ctx) }, ikon('plus')));
}

export function defekturaXodim(m, ctx, x) {
  const { S } = ctx;
  const praysBor = !!(S.prays && S.prays.soni);
  // Hamma filiallar; "Keldi"lar — "Keldi" bo'limida alohida.
  const g = H.defekturaGuruh((S.defektura || []).filter((d) => d.holat !== 'keldi'));
  // 18.12 kech (egasi: «defekturaga yozish direktornikidek — ustiga bosib yozish kerak, tartibli bo'lsin»): sahifa tepasida
  // direktordagi kabi «Dori nomini yozing» maydoni va «+» — bosilsa «Defekturaga yozish» oynasi; pastda ro'yxatlar.
  m.append(defYozQator(ctx));
  defQoldiqYukla(ctx.oson, S);   // 09.11 kech: bizdagi qoldiq
  const fil = (id) => (S.filiallar.find((f) => f.id === id) || {}).nom || id;
  const qator = (d) => {
    const [l, c] = DEF_HOLAT[d.holat];
    const meniki = d.yozuvlar.find((z) => z.xodimId === x.id && z.holat === 'yangi');
    return h('div', { class: 'item' }, h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', { 'data-asl': '' }, d.nom), h('span', { style: 'color:' + c + ';white-space:nowrap;font-weight:600' }, l)),
      h('div', { class: 'muted' }, d.filiallar.map(fil).join(', ') + (d.soni > 1 ? ' · ' + d.soni + ' marta yozilgan' : '')
        + (d.holat === 'buyurtma' && d.holatTs ? ' · buyurtma ' + sana(d.holatTs) : '') + (d.izohlar.length ? ' · ' + d.izohlar.join(' · ') : '')),
      defQaytaEl(d),   // 23.12: buyurtma berilgan dori yana yozilgan
      yozganEl(S, d),   // 06.11: kim yozgan
      aslNomEl(d),   // 09.11: direktor nomini to'g'irlagan bo'lsa — xodim yozgani
      defQoldiqEl(ctx.oson, d, fil),   // 09.11 kech: bizdagi qoldiq (tanilmasa — taklif)
      mijozQism(ctx.oson, d, x.filialId),   // 06.11: mijoz kutish ro'yxati — o'z filialidagi yozuv
      // 2-darajali xodim buyurtma beradi va "Keldi" qiladi (pulga aralashmaydi).
      x.daraja === 2 ? h('div', { class: 'row' },
        d.holat === 'yangi' ? h('button', { class: 'p s', onclick: () => defBuyurtma(ctx, d.nom) }, 'Buyurtma berdim')
          : d.holat === 'buyurtma' ? h('button', { class: 's', onclick: () => defKerakka(ctx, d.nom) }, 'Kerakka qaytarish') : null,
        h('button', { class: 's', onclick: () => keldiTasdiq(d).then((ha) => ha && ctx.amal('defekturaHolat', d.nom, 'keldi')) }, 'Keldi')) : null,
      meniki ? h('button', { class: 's', style: 'align-self:flex-start', onclick: () => tasdiqlash('«' + d.nom + '» ro\'yxatdan o\'chirilsinmi?').then((ha) => ha && ctx.amal('defekturaOchir', meniki.id)) }, 'O\'chirish') : null);
  };
  // 03.11: buyurtma berilganlar — alohida ro'yxatda (xodim yana yozib o'tirmasin).
  const kerak = g.filter((d) => d.holat === 'yangi');
  const berilgan = g.filter((d) => d.holat === 'buyurtma').sort((a, b) => b.holatTs - a.holatTs);
  const list = h('div', { class: 'card list' }, kartaSarlavha('Kam dori ro\'yxati (hamma filiallar)'));
  // Audit 09.11 (direktor): qoldiq olinmadi — jim emas, ro'yxat tepasida xabar va «Qayta urinish».
  const dqx = defQoldiqXatoEl(ctx.oson, S);
  if (dqx) list.append(dqx);
  if (!kerak.length) list.append(h('div', { class: 'muted' }, g.length ? 'Hammasiga buyurtma berilgan ✓' : 'Hozircha bo\'sh. Dori kam qolsa — yuqorida yozing.'));
  // Audit 09.11: hamma filial ro'yxati chegarasiz edi — 30 tadan.
  yanaRoyxat(list, kerak, qator, 'def-kerak');
  m.append(list);
  if (berilgan.length) m.append(yanaRoyxat(h('div', { class: 'card list' }, kartaSarlavha('Buyurtma berilganlar (' + berilgan.length + ')')), berilgan, qator, 'def-berilgan'));
  // Oson qoldig'i (02.11): kam qolgan va tugagan dorilar — xodim ham «+ Defekturaga» bosadi (faqat serverda).
  if (ctx.oson) { const ok = osonKarta(ctx.oson, fil, () => ctx.oson.rerender()); if (ok) m.append(ok); }
}

// 09.11: defektura nomi to'g'irlangan bo'lsa — xodim yozgan asl matn (u o'z yozganini taniydi).
export function aslNomEl(d) {
  const a = (d && d.asl) || [];
  return a.length ? h('div', { class: 'muted def-asl' }, 'Xodim yozgani: ', h('span', { 'data-asl': '' }, a.join('; '))) : null;
}

// 09.11 (egasi: "defekturadagi nomlarni xodimlar o'zlari tushunadigan tilda yozgan — to'g'irla"): direktor nomni Oson /
// prays-listdagi to'g'ri nomga almashtiradi. Hamma filialdagi shu nomli ochiq yozuvlar o'zgaradi, eski matn «Xodim yozgani»da
// qoladi va lug'atga yoziladi — xodim keyin yana shunday yozsa, o'zi to'g'ri nomga o'tadi. To'g'ri nom Oson'dagiga mos kelsa,
// dori Oson'ga kirim qilinganda «Keldi» o'zi bo'ladi. ctx: { amal, qidir, toast }
export function nomTuzatOyna(ctx, d, boshQidiruv) {
  sheet('Nomni to\'g\'irlash', (box, close) => {
    const asl = boshQidiruv || (d.asl && d.asl[0]) || d.nom;
    const q = input('Qidirish (Oson va prays-list)', { inputmode: 'text', placeholder: 'Masalan: Нош-Бра' });
    q.i.value = asl;
    q.i.defaultValue = asl;   // audit 09.11: yozilmagan bo'lsa yopishda «Yozganlaringiz o'chadi» so'ralmasin
    const nat = h('div', { class: 'shumi' });
    let navbat = 0, taymer = null, band = false;
    // Audit 09.11: saqlanayotganda tugmalar o'chiq (ikkinchi bosish yolg'on xato bermasin).
    const saqla = (nom) => {
      if (band) return;
      band = true; nat.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      Promise.resolve(ctx.amal('defekturaNom', d.nom, nom)).then((n) => {
        band = false; nat.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        if (n == null) return;
        close(); ctx.toast('Nom to\'g\'irlandi ✓');
      });
    };
    const qidir = () => {
      const v = String(q.i.value || '').replace(/\s+/g, ' ').trim();
      nat.textContent = '';
      if (v.length < 2) return;
      const men = ++navbat;
      nat.append(h('div', { class: 'muted' }, 'Qidirilmoqda…'));
      Promise.resolve().then(() => (ctx.qidir ? ctx.qidir(v) : [])).then((r) => {
        if (men !== navbat) return;
        nat.textContent = '';
        // Oson nomlari birinchi (kirim shu nom bilan keladi — «Keldi» aniq moslashadi), keyin prays-list.
        const l = (Array.isArray(r) ? r : []).filter((z) => z && z.nom);
        const nomlar = [...new Set([...l.filter((z) => z.oson), ...l.filter((z) => !z.oson)].map((z) => z.nom))].slice(0, 8);
        const osonda = new Set(l.filter((z) => z.oson).map((z) => z.nom));
        if (!nomlar.length) nat.append(h('div', { class: 'muted' }, 'Topilmadi — boshqacha yozib ko\'ring.'));
        nomlar.forEach((n) => nat.append(h('button', { type: 'button', class: 's shumi-t', onclick: () => saqla(n) }, h('span', { 'data-asl': '' }, n),
          osonda.has(n) ? h('small', {}, 'Oson\'dagi nom') : null)));
        nat.append(h('button', { type: 'button', class: 'link', onclick: () => saqla(v) }, h('span', {}, '«', h('span', { 'data-asl': '' }, v), '» deb saqlash')));
      }, () => {
        // Audit 09.11: xato — «Topilmadi» emas.
        if (men !== navbat) return;
        nat.textContent = '';
        nat.append(h('div', { class: 'msg warn', role: 'alert' }, 'Qidirib bo\'lmadi — internetni tekshiring'),
          h('button', { type: 'button', class: 's', onclick: qidir }, 'Qayta urinish'));
      });
    };
    q.i.addEventListener('input', () => { clearTimeout(taymer); taymer = setTimeout(qidir, 350); });
    q.i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(taymer); qidir(); } });
    box.append(h('div', { class: 'tt-kim' }, 'Hozir: ', h('b', { 'data-asl': '' }, d.nom)),
      h('div', { class: 'muted' }, 'To\'g\'ri nomni tanlang — Oson\'dagi nom bilan tanlasangiz, dori kirim qilinganda «Keldi» o\'zi bo\'ladi. Xodim keyin yana shunday yozsa, o\'zi to\'g\'ri nomga o\'tadi.'),
      q.el, nat);
    // 09.11 (qotish): birinchi qidiruv oyna ochilib bo'lgach — ochilish harakati va klaviatura bilan bir vaqtga tushmasin.
    taymer = setTimeout(qidir, 300);
    return () => clearTimeout(taymer);
  });
}

// 09.11 kech (egasi: "defekturadagi dorilarning bizdagi qoldig'i ko'rinsin; nomini tanimasa — «bizda yo'q» demasin"):
// SQL defektura_qoldiq — tanilgan dori: filiallar bo'yicha qoldiq (hammasi 0 — «tugagan»); tanilmagan: «❓ tanilmadi» va
// Oson'dagi eng yaqin dori (qoldig'i bilan), direktorga — «Bog'lash» (nomni Oson nomiga to'g'irlash, lug'atga ham).
// Bir marta yuklanadi; ochiq nomlar o'zgarsa yoki 5 daqiqadan keyin — qayta. rctx: { oqi, server, rerender }.
// Audit 09.11: xato jim yutilardi (5 daqiqa qayta so'ralmasdi). Endi DQ.xato — ro'yxat tepasida xabar (defQoldiqXatoEl),
// 30 s dan keyingi chizishda o'zi qayta so'raladi (cheksiz aylanish yo'q — har chizishda emas).
const DQ = { kalit: '', data: null, yuk: null, vaqt: 0, osonVaqt: null, eski: false, xato: false };
const DQ_MS = 5 * 60e3, DQ_XATO_MS = 30e3;
const dqKalit = (S) => (S.defektura || []).filter((d) => d.holat === 'yangi' || d.holat === 'buyurtma')
  .map((d) => H.defNom(d.nom).toLowerCase()).sort().join('|');
export function defQoldiqYukla(rctx, S, majbur = false) {
  if (!rctx || !rctx.server || !rctx.oqi || DQ.yuk) return;
  const k = dqKalit(S);
  if (!majbur && DQ.kalit === k && DQ.vaqt && Date.now() - DQ.vaqt < (DQ.xato ? DQ_XATO_MS : DQ_MS)) return;
  const xatoEdi = DQ.xato;
  DQ.yuk = Promise.resolve().then(() => rctx.oqi('defekturaQoldiq')).then((r) => {
    // Javob: { royxat, vaqt, eski } yoki { yopiq } («Dori qidirish» o'chiq xodimga — qoldiq ko'rsatilmaydi).
    if (r && Array.isArray(r.royxat)) {
      DQ.data = r.yopiq ? null : new Map(r.royxat.map((z) => [H.defNom(z.nom).toLowerCase(), z]));
      DQ.osonVaqt = r.vaqt || null; DQ.eski = !!r.eski;
    }
    DQ.xato = false;
  }, () => { DQ.xato = true; }).then(() => {
    DQ.kalit = k; DQ.vaqt = Date.now(); DQ.yuk = null;
    if (rctx.rerender && (majbur || !(DQ.xato && xatoEdi))) rctx.rerender();   // fonda xato takrorlandi — ekran o'zgarmaydi, chizilmaydi
  });
}
// Audit 10.11: «Buyurtma berdim» — 5 soniya «Bekor qilish»; «Kerakka qaytarish» (direktor, 2-darajali xodim, oddiy rejim).
export function amalToast(matn, tugma, bosildi, ms = 5000) {
  document.querySelectorAll('.toast').forEach((e) => e.remove());
  let t = null;
  const el = h('div', { class: 'toast toast-amal', role: 'status' }, h('span', {}, matn),
    h('button', { type: 'button', class: 'toast-tugma', onclick: () => { clearTimeout(t); el.remove(); bosildi(); } }, tugma));
  document.body.append(el);
  t = setTimeout(() => el.remove(), ms);
  return el;
}
export function defBuyurtma(ctx, nom) {
  return ctx.amal('defekturaHolat', nom, 'buyurtma').then((ok) => {
    if (ok) amalToast('«' + nom + '» — buyurtma berildi', 'Bekor qilish', () => defKerakka(ctx, nom, true));
    return ok;
  });
}
export function defKerakka(ctx, nom, jim) {
  const bajar = () => ctx.amal('defekturaHolat', nom, 'yangi').then((ok) => { if (ok) ctx.toast('«' + nom + '» — yana «Kerak» ro\'yxatida'); return ok; });
  return jim ? bajar() : tasdiqlash('«' + nom + '» buyurtma berilmagan bo\'lsa — «Kerak» ro\'yxatiga qaytarilsinmi?').then((ha) => ha && bajar());
}
// Qoldiq olinmagan bo'lsa — ro'yxat tepasidagi xabar va «Qayta urinish» (aks holda null).
// Audit 10.11 (A4 №6): Oson qoldig'i eskirgan bo'lsa (server 'eski' yoki 45 daqiqadan eski — OSON_ESKI_MS) — xato bo'lmasa ham
// ro'yxat tepasida sariq ogohlantirish (vaqti bilan): «Bizda jami 3 quti» hozirgi son deb o'qilmasin.
const dqEski = () => !!DQ.data && (DQ.eski || (DQ.osonVaqt != null && osonEskimi(DQ.osonVaqt)));
export function defQoldiqXatoEl(rctx, S) {
  if (!rctx || !rctx.server) return null;
  if (!DQ.xato) {
    if (!dqEski()) return null;
    // B4 №5: vaqt yo'q (server faqat 'eski' dedi) — «hali kelmagan … eski» degan qarama-qarshi matn emas, o'z matni.
    if (DQ.osonVaqt == null) return h('div', { class: 'oson-vaqt eski', role: 'status' }, '⚠ Oson qoldig\'i qachon olingani noma\'lum — eski bo\'lishi mumkin. Aptekadagi kompyuterda Oson admin\'ni oching');
    return osonVaqtEl(DQ.osonVaqt, { izoh: 'qoldiq soni eski bo\'lishi mumkin — aptekadagi kompyuterda Oson admin\'ni oching' });
  }
  return h('div', { class: 'msg warn dq-xato' }, h('span', {}, 'Qoldiq olinmadi — internetni tekshiring'),
    h('button', { type: 'button', class: 'sm', disabled: DQ.yuk ? true : null, onclick: (e) => {
      e.currentTarget.disabled = true; e.currentTarget.textContent = 'Yuklanmoqda…';
      defQoldiqYukla(rctx, S, true);
    } }, 'Qayta urinish'));
}
export function defQoldiqEl(rctx, d, fil, bogla) {
  if (!rctx || !rctx.server || !DQ.data) return null;
  const z = DQ.data.get(H.defNom(d.nom).toLowerCase());
  if (!z) return null;
  // Oson ma'lumoti eski (server 'eski' — 45 daqiqa, OSON_ESKI_MS bilan bir xil) — sana va soat bilan, «⚠» (A4 №6: avval faqat sana —
  // shu kunning ertalabki ma'lumoti hozirgidek o'qilardi).
  const eski = dqEski() && DQ.osonVaqt ? ' (⚠ Oson ' + sana(DQ.osonVaqt) + ' ' + vaqt(DQ.osonVaqt) + ' dagi)' : '';
  // 09.11 kech (egasi: "qaysi geparin ekanligi ham yozilsin, hamma dorida; ko'rinishi tartibli, tushunarli bo'lsin"):
  // har filial alohida qatorda, ostida ishlab chiqaruvchilar (Bayan Medical — 11 quti, NANO — 26 quti). Yozilgan filialda yo'q,
  // boshqasida bor bo'lsa — shu aytiladi (ko'chirish mumkin).
  const filiallarEl = (filiallar) => {
    const bor = (filiallar || []).filter((f) => Number(f.soni) > 0);
    if (!bor.length) return null;
    // A maket (09.11 tun): ishlab chiqaruvchi bitta — filial bilan bir qatorda («4-filial · Дальхимфарм — 2 quti 8 dona»,
    // son ikki marta yozilmaydi); bir nechta — filial ostida alohida qatorlar.
    return h('div', { class: 'dq-fil' }, ...bor.map((f) => {
      const ish = Array.isArray(f.ish) ? f.ish : [];
      const nom = f.f ? fil(f.f) : f.b;
      if (ish.length === 1) {
        return h('div', { class: 'dq-f' }, h('div', { class: 'dq-fq' },
          h('span', {}, nom, h('span', { class: 'dq-ish1' }, ' · ', h('span', { 'data-asl': '' }, ish[0].i))), h('b', {}, f.matn)));
      }
      return h('div', { class: 'dq-f' }, h('div', { class: 'dq-fq' }, h('span', {}, nom), h('b', {}, f.matn)),
        ...ish.map((x) => h('div', { class: 'dq-iq' }, h('span', { 'data-asl': '' }, x.i), h('b', {}, x.matn))));
    }));
  };
  const boshqadaEl = (filiallar) => {
    const yozilgan = (d.filiallar || []).filter(Boolean);
    const borF = (filiallar || []).filter((f) => Number(f.soni) > 0 && f.f).map((f) => f.f);
    const yoqF = yozilgan.filter((id) => !borF.includes(id));
    if (!yoqF.length || !borF.some((id) => !yozilgan.includes(id))) return null;
    return h('div', { class: 'dq-maslahat' }, '↪ ' + yoqF.map(fil).join(', ') + 'da yo\'q — boshqa filialdan olish mumkin');
  };
  if (z.holat === 'bor') {
    return h('div', { class: 'dq dq-bor dq-blok' }, h('div', { class: 'dq-sar' }, h('span', {}, '📦 Bizda jami', eski), h('b', {}, z.jami || '')),
      filiallarEl(z.filiallar), boshqadaEl(z.filiallar));
  }
  if (z.holat === 'tugagan') return h('div', { class: 'dq dq-yoq dq-blok' }, h('div', { class: 'dq-sar' }, h('span', {}, '📦 Bizda' + eski), h('b', {}, 'hamma filialda tugagan')));
  const t = z.taklif;
  // Yagona to'liq mos variant (faqat «п/о», «№» kabi farq) — qoldiq «≈» bilan va Oson'dagi nomi; direktor bog'lab qo'yadi.
  // Filiallar bo'yicha (Энап 10мг /KRKA/ → «4-filial 3 ta, 1-filial 1 ta»).
  if (t && t.aniq) {
    return h('div', { class: 'dq dq-taxmin dq-blok' },
      h('div', { class: 'dq-sar' }, h('span', {}, '📦 Bizda ≈', eski), h('b', {}, Number(t.soni) > 0 ? t.matn : 'tugagan')),
      h('div', { class: 'dq-k' }, 'Oson\'da: ', h('span', { 'data-asl': '' }, t.nom)),
      filiallarEl(t.filiallar), boshqadaEl(t.filiallar),
      bogla ? h('button', { type: 'button', class: 'link dq-bogla', onclick: () => bogla(t.nom) }, 'Bog\'lash (nomini shunga o\'zgartirish)') : null);
  }
  // Oson'da o'xshashi ham yo'q, katalogda (Oson katalogi, prays-list, firma prayslari, davlat reyestri) bor. Kaliti aynan mos —
  // haqiqatan «yo'q»; faqat o'xshash — «ehtimol» (aniq «yo'q» demaymiz).
  const k = z.katalog;
  if (k && !t) {
    const m = k.manba || '';
    const manba = m === 'oson' ? 'Oson katalogida' : m === 'prays' ? 'prays-listda' : m === 'reyestr' ? 'davlat reyestrida'
      : m === 'firma' ? 'ta\'minotchi praysida' : /^firma:/.test(m) ? m.slice(6) + ' praysida' : '';
    if (k.aniq) {
      return h('div', { class: 'dq dq-yoq' }, '📦 Bizda yo\'q — Oson qoldig\'ida yozuvi yo\'q',
        h('span', { class: 'dq-k' }, ' · ', h('span', { 'data-asl': '' }, k.nom), manba ? ' (' + manba + ')' : ''), eski,
        bogla ? h('button', { type: 'button', class: 'link dq-bogla', onclick: () => bogla(null) }, 'Bog\'lash') : null);
    }
    return h('div', { class: 'dq dq-nomalum' }, h('span', {}, '❓ Oson qoldig\'ida topilmadi'),
      h('span', { class: 'dq-k' }, ' · ehtimol: ', h('span', { 'data-asl': '' }, k.nom), manba ? ' (' + manba + ')' : ''), eski,
      bogla ? h('button', { type: 'button', class: 'link dq-bogla', onclick: () => bogla(null) }, 'Bog\'lash') : null);
  }
  // Tanilmadi — «yo'q» demaymiz (egasi): taklif bo'lsa — ehtimol (bir necha variant bo'lsa — soni), aks holda direktor bog'laydi.
  return h('div', { class: 'dq dq-nomalum' },
    h('span', {}, '❓ Nomi Oson\'da tanilmadi'),
    t ? h('span', {}, ' · ehtimol: ', h('span', { 'data-asl': '' }, t.nom), ' — ' + (Number(t.soni) > 0 ? 'bizda ' + t.matn : 'tugagan')
      + (Number(t.variant) > 1 ? ' (yana ' + (Number(t.variant) - 1) + ' ta o\'xshash)' : ''))
      : h('span', {}, bogla ? ' — «Bog\'lash» bilan Oson\'dagi nomini tanlang' : ' — qoldig\'ini bilish uchun direktorga ayting'),
    bogla ? h('button', { type: 'button', class: 'link dq-bogla', onclick: () => bogla(t && t.nom) }, 'Bog\'lash') : null);
}
