// Raqobatchilar narxi (02.12; egasi: "tumanimizdagi raqobatchilar narxini kuzatish — biz sotadigan dorilar, @osonaptekabot orqali").
// Server: 20261202000000_raqobat_narx.sql. Faqat direktor, faqat serverda (Ombor → Nazorat → «Raqobatchilar narxi»).
// - Ro'yxatni direktor o'zi tuzadi (egasi: "kerakli dorilarni o'zim aytaman"): «+ Dori qo'shish» (Oson qoldig'imizdan qidirish) yoki
//   «Ro'yxatni yopishtirib qo'shish» (har qatorda bitta dori — har qator tekshiriladi, noaniqni direktor tanlaydi; jim saqlanmaydi). 100 ta.
// - Bot narxlarini har kuni yordamchi yozadi (20 tadan) — bu sahifa ko'rsatadi; direktor narxni qo'lda ham kiritadi.
// - Faqat bizdagi zavod solishtiriladi (Энап 5 KRKA — faqat KRKA bilan). Botda faqat nom + doza bilan qidiriladi («Оксикарнит 100»).
// - Ro'yxat: tepada plitkalar (biz qimmat / biz arzon yoki teng / boshqa dorixonada yo'q — bosilsa filtr), «biz qimmat» birinchi. Dori
//   bosilsa — oyna: dorixonalar («Biz», «qo'lda»), 30 kun tarixi, «+ Narx qo'shish», «Botda qanday qidirilsin», «Ro'yxatdan olib tashlash»;
//   dorixona bosilsa — «Rasmiy nomi (firma)».
// Audit 1 (02.12): null bolalar chiqmaydi (ap), takror javob (TAKROR) — «Saqlangan ✓» va qayta o'qish, yangilash xatosi eski ma'lumot
// ustida ogohlantirish, xato maydon tagida, eski qidiruv javobi e'tiborsiz, ± belgisiz so'zlar («bizdan 9% arzon»).
import * as H from './hisob.mjs';
import { h, input, kartaSarlavha, matnMaydon, pills, sana, sheet, tasdiqlash, xatoJoyla, yordam } from './ui.mjs';
import { sonKartalar } from './qobiq.mjs';
import { TAKROR } from './sorov.mjs';

const BOSH = () => ({ j: null, xato: null, yuklanmoqda: false, vaqt: 0, filtr: 'hammasi' });
const R = BOSH();
// Testlar uchun: holatni boshlang'ichga qaytarish.
export function raqobatTozala() { Object.assign(R, BOSH()); }
export function raqobatEskirt() { R.vaqt = 0; }

export const HOLAT = {
  qimmat: ['Biz qimmat', 'qimmat'], nomalum: ['Bizda narx yo\'q', 'kul'], teng: ['Teng', 'teng'], arzon: ['Biz arzon', 'arzon'],
  yoq: ['Boshqa dorixonada yo\'q', 'kul'], tekshirilmagan: ['Hali tekshirilmagan', 'kul']
};
const asl = (t, cls) => h('span', { 'data-asl': '', class: cls || null }, t);
const narx = (n) => (n == null ? '—' : H.som(Math.round(Number(n) || 0)));
// null / false bolalar tashlanadi (DOM append «null» deb yozib qo'yardi).
const ap = (el, ...k) => { el.append(...k.flat().filter((x) => x != null && x !== false)); return el; };
const takrormi = (r) => r === TAKROR || !!(r && r.takror === true);
// Foiz — belgisiz so'z bilan; yaxlitlangandan keyin tanlanadi (−0% chiqmaydi). f = (raqobatchi − biz) / biz × 100.
export function farqMatn(f) {
  if (f == null || !Number.isFinite(Number(f))) return '';
  const r = Math.round(Math.abs(Number(f)));
  if (r === 0) return 'narxi biz bilan deyarli bir xil';
  return 'bizdan ' + r + '% ' + (Number(f) < 0 ? 'arzon' : 'qimmat');
}

function yukla(ctx, majbur = false) {
  if (R.yuklanmoqda) return;
  if (!majbur && (R.j || R.xato) && Date.now() - R.vaqt < 60000) return;
  R.yuklanmoqda = true;
  Promise.resolve().then(() => ctx.oqi('raqobatRoyxat'))
    .then((j) => { if (!j || !Array.isArray(j.dorilar)) throw new Error('Server javobi tushunarsiz'); R.j = j; R.xato = null; },
      (e) => { R.xato = (e && e.message) || 'Ro\'yxat olinmadi'; })
    .finally(() => { R.yuklanmoqda = false; R.vaqt = Date.now(); ctx.rerender(); });
}
const yangila = (ctx) => { R.vaqt = 0; yukla(ctx, true); };
const saqlangan = (ctx) => ctx.toast('Saqlangan ✓');

// Dorixona nomi + rasmiy nomi (firma) ostida.
const dxNom = (d) => ap(h('span', { class: 'rq-dx' }), asl(d.dorixona, 'rq-dx-n'), d.rasmiy ? asl(d.rasmiy, 'rq-rasmiy') : null);
// Qachon tekshirilgani: bot vaqti; oxirgi tekshiruv muvaffaqiyatsiz bo'lsa — narxlar qaysi kun holatida.
function tekshiruvMatn(d) {
  if (d.urinish && d.natija && d.natija !== 'ok') {
    return 'Oxirgi tekshiruv ' + sana(d.urinish) + ': ' + (d.natija === 'topilmadi' ? 'botda topilmadi' : 'botda tekshirib bo\'lmadi')
      + (d.narxVaqt ? ' — narxlar ' + sana(d.narxVaqt) + ' holatida' : '');
  }
  if (d.tekshirildi) return 'Tekshirildi: ' + sana(d.tekshirildi);
  if (d.narxVaqt) return 'Oxirgi narx: ' + sana(d.narxVaqt) + ' (qo\'lda)';
  return null;
}

export function raqobatView(m, ctx) {
  if (!ctx.server) { m.append(h('div', { class: 'card muted' }, 'Raqobatchilar narxi faqat Telegram ilovasida (serverda) ishlaydi.')); return; }
  yukla(ctx);
  const j = R.j;
  if (!j) {
    m.append(R.xato ? h('div', { class: 'card' }, h('div', { class: 'msg warn', role: 'alert' }, 'Ochilmadi: ' + R.xato),
      h('button', { type: 'button', class: 's', onclick: () => { R.xato = null; yukla(ctx, true); ctx.rerender(); } }, 'Qayta urinish'))
      : h('div', { class: 'card muted', role: 'status' }, 'Yuklanmoqda…'));
    return;
  }
  if (R.xato) {
    m.append(h('div', { class: 'msg warn rq-eski', role: 'status' }, h('span', {}, 'Ro\'yxat yangilanmadi — oldingi holat ko\'rsatilmoqda.'),
      h('button', { type: 'button', class: 'link', onclick: () => { R.xato = null; yukla(ctx, true); ctx.rerender(); } }, 'Qayta urinish')));
  }
  const s = j.sonlar || {};
  const tugmalar = h('div', { class: 'rq-amallar' },
    h('button', { type: 'button', class: 'p', disabled: j.faol >= j.max, onclick: () => qoshOyna(ctx) }, '+ Dori qo\'shish'),
    h('button', { type: 'button', class: 's', disabled: j.faol >= j.max, onclick: () => royxatOyna(ctx) }, 'Ro\'yxatni yopishtirib qo\'shish'));
  const sanoq = h('p', { class: 'rq-sanoq muted' }, j.faol + ' / ' + j.max + ' ta dori kuzatilmoqda' + (j.faol >= j.max ? ' — ro\'yxat to\'la' : ''));
  if (!j.dorilar.length) {
    m.append(h('div', { class: 'card rq-bosh' }, kartaSarlavha('Hali dori qo\'shilmagan'),
      h('p', {}, 'Qaysi dorilarimiz narxini kuzatishni o\'zingiz tanlaysiz (100 tagacha). Har kuni 20 tasini yordamchi «Oson Apteka» botidan '
        + 'tekshirib, Amudaryo tumanidagi boshqa dorixonalar narxini shu yerga yozadi — 5 kunda hammasi.'),
      h('p', { class: 'muted' }, 'Faqat bizdagi zavodniki solishtiriladi: masalan Энап 5 KRKA — faqat KRKA bilan.'),
      tugmalar, sanoq));
    return;
  }
  const filtr = (f) => () => { R.filtr = R.filtr === f ? 'hammasi' : f; ctx.rerender(); };
  const pl = sonKartalar([
    { son: s.qimmat || 0, l: 'Biz qimmat', rang: 'qizil', onclick: filtr('qimmat') },
    { son: (s.arzon || 0) + (s.teng || 0), l: 'Biz arzon yoki teng', rang: 'yashil', onclick: filtr('arzon') },
    { son: s.yoq || 0, l: 'Boshqa dorixonada yo\'q', rang: 'kok', onclick: filtr('yoq') }]);
  [...pl.children].forEach((b, i) => b.setAttribute('aria-pressed', String(R.filtr === ['qimmat', 'arzon', 'yoq'][i])));
  m.append(pl);
  if (s.tekshirilmagan) m.append(h('p', { class: 'rq-sanoq muted' }, s.tekshirilmagan + ' tasi hali tekshirilmagan'));
  m.append(tugmalar, sanoq);
  const korinadi = j.dorilar.filter((d) => R.filtr === 'hammasi' || d.holat === R.filtr || (R.filtr === 'arzon' && d.holat === 'teng'));
  if (R.filtr !== 'hammasi') {
    m.append(h('div', { class: 'rq-filtr' }, h('span', {}, 'Faqat: ' + { qimmat: 'biz qimmat', arzon: 'biz arzon yoki teng', yoq: 'boshqa dorixonada yo\'q' }[R.filtr]),
      h('button', { type: 'button', class: 'link', onclick: () => { R.filtr = 'hammasi'; ctx.rerender(); } }, 'Hammasini ko\'rsatish')));
  }
  const card = h('section', { class: 'card rq-royxat', 'aria-label': 'Kuzatilayotgan dorilar' });
  if (!korinadi.length) card.append(h('p', { class: 'muted' }, 'Bu turda dori yo\'q.'));
  korinadi.forEach((d) => card.append(doriQator(ctx, d)));
  m.append(card);
  m.append(yordam('Har kuni 20 ta dori (eng uzoq tekshirilmaganlari) «Oson Apteka» botida tekshiriladi — 100 ta dori 5 kunda. Botda faqat nom va '
    + 'doza bilan qidiriladi («Энап 5»), natijalardan bizdagi zavodnikisi tanlanadi; boshqa zavod narxi solishtirilmaydi. «Biz» — Oson\'dagi '
    + 'Osnovnoy sotuv narximiz. Narxni qo\'lda ham kiritsa bo\'ladi (dori → «+ Narx qo\'shish»): har dorixonaning eng oxirgi narxi hisobga '
    + 'olinadi. Kunlik xulosa Telegram\'ga keladi.'));
}

function doriQator(ctx, d) {
  const [hl, hr] = HOLAT[d.holat] || HOLAT.tekshirilmagan;
  const mn = d.min;
  const tm = d.holat === 'tekshirilmagan' ? null : tekshiruvMatn(d);
  return ap(h('button', { type: 'button', class: 'rq-dori', onclick: () => tafsilotOyna(ctx, d) }),
    h('span', { class: 'rq-q1' }, asl(d.nom, 'rq-nom'), h('span', { class: 'rq-chip ' + hr }, hl)),
    ap(h('span', { class: 'rq-q2' }), h('span', {}, 'Biz: ', h('b', {}, narx(d.biz))),
      mn ? ap(h('span', { class: 'rq-min' }), 'Eng arzon: ', asl(mn.dorixona), ' — ', h('b', {}, narx(mn.narx)), d.foiz != null ? ', ' + farqMatn(d.foiz) : null,
        mn.qolda ? h('span', { class: 'rq-qolda' }, 'qo\'lda') : null) : null),
    mn && mn.rasmiy ? asl(mn.rasmiy, 'rq-rasmiy') : null,
    tm ? h('span', { class: 'rq-q3 muted' + (d.natija && d.natija !== 'ok' ? ' ogoh' : '') }, tm) : null);
}

// ---------- Dori oynasi ----------
function tafsilotOyna(ctx, d0) {
  sheet('Raqobatchilar narxi', (box, close) => {
    let t = null;
    const joy = h('div', { class: 'rq-tafsilot', 'aria-live': 'polite' }, h('p', { class: 'muted', role: 'status' }, 'Yuklanmoqda…'));
    box.append(h('b', { class: 'oq-sheet-nom', 'data-asl': '' }, d0.nom), joy);
    const chiz = () => { joy.textContent = ''; if (t) tafsilotChiz(ctx, joy, t, yangi, close); };
    const ol = () => Promise.resolve().then(() => ctx.oqi('raqobatTafsilot', d0.id))
      .then((r) => { t = r; chiz(); }, (e) => { joy.textContent = ''; joy.append(h('div', { class: 'msg warn', role: 'alert' }, 'Ochilmadi: ' + ((e && e.message) || ''))); });
    // Amal javobi: yangi tafsilot — chiziladi; takror (avvalgi urinishda saqlangan) — qayta o'qiladi.
    function yangi(r) {
      yangila(ctx);
      if (takrormi(r)) { saqlangan(ctx); return ol(); }
      if (r && r.dori) { t = r; chiz(); }
      return null;
    }
    ol();
  }, { fokus: false });
}

function tafsilotChiz(ctx, joy, t, yangi, close) {
  const d = t.dori;
  const tm = tekshiruvMatn(d);
  ap(joy,
    d.ishlab ? h('div', { class: 'muted' }, 'Zavod: ', asl(d.ishlab)) : null,
    ap(h('div', { class: 'rq-biz' }), h('span', {}, 'Bizning narx: ', h('b', {}, narx(d.biz))),
      d.bizOson == null && d.bizBot != null ? h('span', { class: 'muted' }, ' (botdagi narximiz)') : null),
    tm ? h('div', { class: d.natija && d.natija !== 'ok' ? 'msg warn' : 'muted' }, tm) : null);
  // Dorixonalar (oxirgi narxlar).
  const dx = h('section', { class: 'rq-dxlar', 'aria-label': 'Dorixonalar' }, h('h3', { class: 'rq-s' }, 'Dorixonalar'));
  if (!t.dorixonalar.length) dx.append(h('p', { class: 'muted' }, 'Hali narx yo\'q — yordamchi botdan tekshirgach yoki qo\'lda kiritsangiz chiqadi.'));
  t.dorixonalar.forEach((o) => dx.append(ap(h('button', { type: 'button', class: 'rq-dxq' + (o.bizniki ? ' biz' : ''),
    onclick: () => dorixonaOyna(ctx, o, () => ctx.oqi('raqobatTafsilot', d.id).then(yangi)) }),
  h('span', { class: 'rq-q1' }, dxNom(o), h('b', { class: 'rq-narx' }, narx(o.narx))),
  ap(h('span', { class: 'rq-q3 muted' }), o.bizniki ? h('span', { class: 'rq-chip biz' }, 'Biz') : null, o.qolda ? h('span', { class: 'rq-qolda' }, 'qo\'lda') : null,
    o.ishlab ? asl(o.ishlab) : null, o.manzil ? [' · ', asl(o.manzil)] : null,
    o.yangilangan ? ' · yangilangan ' + sana(o.yangilangan) : o.vaqt ? ' · ' + sana(o.vaqt) : null),
  h('span', { class: 'sr' }, ' — firma nomini yozish'))));
  joy.append(dx);
  // Tarix (30 kun) — hammasi.
  if (t.tarix.length) {
    const tr = h('details', { class: 'rq-tarix' }, h('summary', {}, '30 kunlik tarix'));
    t.tarix.forEach((x) => tr.append(ap(h('div', { class: 'rq-tq' }), h('span', { class: 'rq-q1' }, dxNom(x), x.bizniki ? h('span', { class: 'rq-chip biz' }, 'Biz') : null),
      h('span', { class: 'muted' }, x.narxlar.map((n) => n.kun.slice(8, 10) + '.' + n.kun.slice(5, 7) + ': ' + narx(n.narx) + (n.qolda ? ' (qo\'lda)' : '')).join(' · ')))));
    joy.append(tr);
  }
  // Qo'lda kiritilganlar (O'chirish).
  if (t.qolda && t.qolda.length) {
    const ql = h('section', { class: 'rq-qlar', 'aria-label': 'Qo\'lda kiritilgan narxlar' }, h('h3', { class: 'rq-s' }, 'Qo\'lda kiritilgan'));
    t.qolda.forEach((q) => ql.append(h('div', { class: 'rq-qq' + (q.bekor ? ' bekor' : '') },
      ap(h('span', {}), asl(q.dorixona), ' — ', narx(q.narx), ' · ', sana(q.vaqt), q.izoh ? [' · ', asl(q.izoh)] : null),
      q.bekor ? h('span', { class: 'muted' }, 'O\'chirilgan')
        : h('button', { type: 'button', class: 's rq-ochir', onclick: () => tasdiqlash('«' + q.dorixona + '» uchun qo\'lda kiritilgan ' + narx(q.narx) + ' o\'chirilsinmi?')
          .then((ha) => ha && Promise.resolve(ctx.amal('raqobatNarxBekor', q.id)).then((r) => { if (r == null) return; if (!takrormi(r)) ctx.toast('O\'chirildi'); yangi(r); })) },
        'O\'chirish'))));
    joy.append(ql);
  }
  joy.append(h('div', { class: 'rq-amallar' },
    h('button', { type: 'button', class: 'p', onclick: () => narxOyna(ctx, t, yangi) }, '+ Narx qo\'shish'),
    h('button', { type: 'button', class: 's', onclick: () => sozlaOyna(ctx, d, (q) => (takrormi(q) ? yangi(q) : yangi({ ...t, dori: { ...t.dori, ...q } }))) },
      'Botda qanday qidirilsin'),
    h('button', { type: 'button', class: 's rq-xavf', onclick: () => tasdiqlash('«' + d.nom + '» ro\'yxatdan olib tashlansinmi? Narx tarixi saqlanadi.')
      .then((ha) => ha && Promise.resolve(ctx.amal('raqobatOlibTashla', d.id)).then((r) => {
        if (r == null) return;
        close();
        if (takrormi(r)) saqlangan(ctx); else ctx.toast('Ro\'yxatdan olib tashlandi');
        yangila(ctx);
      })) },
    'Ro\'yxatdan olib tashlash')),
  h('p', { class: 'muted rq-izoh' }, 'Botga yoziladi: «', asl(d.qidiruv), '» · tugma: «', asl(d.tanlov), '»'));
}

// «+ Narx qo'shish» — dorixona (tanishlardan yoki yangi), narx, izoh. Zavod — bizniki (boshqa zavod solishtirilmaydi).
function narxOyna(ctx, t, yangi) {
  sheet('Narx qo\'shish', (box, close) => {
    const tanish = (t.tanish || []).filter((x) => !x.bizniki).slice(0, 20);
    let manzil = '';
    const nom = input('Dorixona nomi', { inputmode: 'text', maxlength: '200', pul: false, autocomplete: 'off' });
    const nr = input('Narx (so\'m)', { placeholder: 'Masalan: 13 500' });
    const iz = input('Izoh (ixtiyoriy)', { inputmode: 'text', maxlength: '300', pul: false });
    const tanlovJoy = h('div', {});
    const tanlovChiz = (i) => {
      tanlovJoy.textContent = '';
      if (!tanish.length) return;
      tanlovJoy.append(pills(tanish.map((x, k) => [k, asl(x.dorixona + (x.manzil ? ' · ' + x.manzil.slice(0, 30) : ''))]), i,
        (k) => { nom.i.value = tanish[k].dorixona; manzil = tanish[k].manzil || ''; nom.xato(''); }, 'Ko\'rilgan dorixonalar'));
    };
    tanlovChiz(null);
    // Nom qo'lda o'zgartirilsa — tanlangan dorixona belgisi (✓) va uning manzili olib tashlanadi.
    nom.i.addEventListener('input', () => { if (manzil || tanlovJoy.querySelector('[aria-pressed="true"]')) { manzil = ''; tanlovChiz(null); } });
    const saqla = h('button', { type: 'button', class: 'p', onclick: () => {
      const n = String(nom.i.value).trim();
      if (n.length < 2) { nom.xato('Dorixona nomini yozing yoki tanlang'); nom.i.focus(); return; }
      const v = H.pul(nr.i.value);
      if (v == null || v <= 0) { nr.xato('Narxni butun so\'mda yozing — masalan: 13 500'); nr.i.focus(); return; }
      saqla.disabled = true;
      Promise.resolve(ctx.amalX(xatoJoyla([[nom, /dorixona/i], [iz, /izoh/i], [nr, null]]), 'raqobatNarxQosh', t.dori.id, n, v, iz.i.value, manzil))
        .then((r) => { if (r == null) return; close(); if (!takrormi(r)) ctx.toast('Narx saqlandi ✓'); yangi(r); })
        .finally(() => { saqla.disabled = false; });
    } }, 'Saqlash');
    ap(box, h('b', { class: 'oq-sheet-nom', 'data-asl': '' }, t.dori.nom),
      t.dori.ishlab ? h('div', { class: 'msg info' }, 'Faqat shu zavod narxini yozing: ', asl(t.dori.ishlab)) : null,
      tanish.length ? h('b', {}, 'Ko\'rilgan dorixonalar') : null, tanlovJoy, nom.el, nr.el, iz.el, saqla);
  }, { fokus: false });
}

function sozlaOyna(ctx, d, done) {
  sheet('Botda qanday qidirilsin', (box, close) => {
    const q = input('Botga yoziladigan so\'z — dori nomi va dozasi', { inputmode: 'text', maxlength: '60', pul: false, value: d.qidiruv });
    const t = input('Botdagi tugma shu bilan boshlansin', { inputmode: 'text', maxlength: '300', pul: false, value: d.tanlov });
    const saqla = h('button', { type: 'button', class: 'p', onclick: () => {
      const v = String(q.i.value).trim();
      if (v && v.length < 3) { q.xato('Kamida 3 harf'); q.i.focus(); return; }
      if (/[()№]/.test(v)) { q.xato('Faqat dori nomi va dozasini yozing — zavod, qavs va № kerak emas'); q.i.focus(); return; }
      saqla.disabled = true;
      Promise.resolve(ctx.amalX(xatoJoyla([[t, /tugma/i], [q, null]]), 'raqobatSozla', d.id, v, t.i.value))
        .then((r) => { if (r == null) return; close(); ctx.toast(takrormi(r) ? 'Saqlangan ✓' : 'Saqlandi ✓'); done(r); })
        .finally(() => { saqla.disabled = false; });
    } }, 'Saqlash');
    box.append(h('p', { class: 'muted' }, 'Botda faqat nom va doza bilan qidiriladi — masalan «Энап 5». Zavod yozilmaydi: bizdagi zavodnikisi '
      + 'natijalardan tanlanadi. Bo\'sh qoldirsangiz — dori nomidan avtomatik olinadi.'), q.el, t.el, saqla);
  });
}

// Dorixona «Rasmiy nomi (firma)» va izoh.
function dorixonaOyna(ctx, o, done) {
  sheet('Dorixona', (box, close) => {
    const r = input('Rasmiy nomi (firma)', { inputmode: 'text', maxlength: '200', pul: false, value: o.rasmiy || '', placeholder: 'Masalan: "Shifo-Farm" MCHJ' });
    const iz = input('Izoh (ixtiyoriy)', { inputmode: 'text', maxlength: '300', pul: false, value: o.dxIzoh || '' });
    const saqla = h('button', { type: 'button', class: 'p', onclick: () => {
      saqla.disabled = true;
      Promise.resolve(ctx.amalX(xatoJoyla([[iz, /izoh/i], [r, null]]), 'raqobatDorixonaSozla', o.dorixona, r.i.value, iz.i.value))
        .then((x) => {
          if (x == null) return null;
          close();
          ctx.toast(takrormi(x) ? 'Saqlangan ✓' : 'Saqlandi ✓');
          yangila(ctx);
          return Promise.resolve(done()).catch((e) => ctx.toast('Oyna yangilanmadi: ' + ((e && e.message) || ''), 'xato'));
        })
        .finally(() => { saqla.disabled = false; });
    } }, 'Saqlash');
    ap(box, h('b', { class: 'oq-sheet-nom', 'data-asl': '' }, o.dorixona), o.manzil ? h('div', { class: 'muted', 'data-asl': '' }, o.manzil) : null,
      h('p', { class: 'muted' }, 'Bot dorixonaning rasmiy (firma) nomini bermaydi — bilsangiz shu yerga yozing.'), r.el, iz.el, saqla);
  });
}

// ---------- Qo'shish ----------
function qoshOyna(ctx) {
  sheet('Dori qo\'shish', (box) => {
    const bor = new Set(((R.j && R.j.dorilar) || []).map((d) => d.g));
    const q = input('Dori nomi', { inputmode: 'search', maxlength: '100', pul: false, enterkeyhint: 'search', placeholder: 'Masalan: Энап' });
    const natija = h('div', { class: 'rq-natija', 'aria-live': 'polite' });
    let navbat = 0;   // eski so'rov javobi yangisini bosmasin
    const qidirT = h('button', { type: 'button', class: 'p', onclick: () => qidir() }, 'Qidirish');
    const qidir = () => {
      const s = String(q.i.value).trim();
      if (s.length < 2) { q.xato('Kamida 2 harf yozing'); return; }
      const men = ++navbat;
      qidirT.disabled = true;
      natija.textContent = 'Qidirilmoqda…';
      Promise.resolve().then(() => ctx.oqi('osonQidir', s)).then((r) => {
        if (men !== navbat) return;
        natija.textContent = '';
        const l = Array.isArray(r) ? r : [];
        if (!l.length) { natija.append(h('p', { class: 'muted' }, 'Oson qoldig\'imizda topilmadi.')); return; }
        l.forEach((x) => {
          const tugma = h('button', { type: 'button', class: 's rq-qosh', disabled: bor.has(x.g), onclick: () => {
            tugma.disabled = true;
            Promise.resolve(ctx.amal('raqobatQosh', [x.g])).then((n) => {
              if (n == null) { tugma.disabled = false; return; }
              if (takrormi(n) || n.qoshildi) {
                bor.add(x.g);
                tugma.textContent = 'Qo\'shildi ✓';
                ctx.toast(takrormi(n) ? 'Saqlangan ✓' : 'Qo\'shildi ✓ (' + n.faol + ' / 100)');
                yangila(ctx);
              } else { tugma.disabled = false; ctx.toast(n.sigmadi ? 'Ro\'yxat to\'la — 100 ta' : n.oldin ? 'Bu dori allaqachon ro\'yxatda' : 'Qo\'shilmadi', 'xato'); }
            });
          } }, bor.has(x.g) ? 'Ro\'yxatda bor' : 'Qo\'shish');
          natija.append(h('div', { class: 'rq-nz' }, ap(h('span', { class: 'rq-dx' }), asl(x.nom, 'rq-dx-n'), x.ishlab ? asl(x.ishlab, 'rq-rasmiy') : null,
            x.narx ? h('span', { class: 'muted' }, narx(x.narx)) : null), tugma));
        });
      }, (e) => { if (men !== navbat) return; natija.textContent = ''; natija.append(h('div', { class: 'msg warn', role: 'alert' }, (e && e.message) || 'Qidirilmadi')); })
        .finally(() => { if (men === navbat) qidirT.disabled = false; });
    };
    q.i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!qidirT.disabled) qidir(); } });
    box.append(h('p', { class: 'muted' }, 'Oson qoldig\'imizdan qidiring. Har bir zavod alohida — kerakli zavodnikini tanlang.'), q.el, qidirT, natija);
  });
}

// Yopishtirilgan ro'yxat → tekshirish (server, saqlamaydi) → direktor har qatorni tasdiqlaydi → «Qo'shish (N)».
function royxatOyna(ctx) {
  sheet('Ro\'yxatni yopishtirib qo\'shish', (box, close) => {
    const mt = matnMaydon('Har qatorda bitta dori (100 tagacha)', { rows: '7', maxlength: '20000', placeholder: 'Энап 5\nАнальгин 500\n…' });
    const joy = h('div', { class: 'rq-moslash' });
    const tanlov = [];
    const qoshT = h('button', { type: 'button', class: 'p', hidden: true }, 'Qo\'shish');
    // 2-audit: ro'yxat matni o'zgarsa — eski natija, tanlov va «qo'shish» tugmasi olib tashlanadi (eski tanlov qo'shilmasin);
    // yo'ldagi tekshiruv javobi ham e'tiborsiz (versiya).
    let versiya = 0;
    mt.i.addEventListener('input', () => { versiya++; joy.textContent = ''; tanlov.length = 0; qoshT.hidden = true; qoshT.disabled = true; });
    const sanoq = () => {
      const n = tanlov.filter(Boolean).length;
      qoshT.textContent = 'Tanlanganlarni qo\'shish (' + n + ')';
      qoshT.disabled = n === 0;
    };
    const mosla = h('button', { type: 'button', class: 's', onclick: () => {
      if (!String(mt.i.value).trim()) { mt.xato('Ro\'yxatni yozing yoki yopishtiring'); mt.i.focus(); return; }
      mosla.disabled = true;
      joy.textContent = 'Tekshirilmoqda…';
      const men = versiya;
      Promise.resolve().then(() => ctx.oqi('raqobatMoslash', mt.i.value)).then((r) => {
        if (men !== versiya) return;
        if (!Array.isArray(r)) throw new Error('Server javobi tushunarsiz');
        joy.textContent = '';
        tanlov.length = 0;
        r.forEach((x, i) => { tanlov[i] = x.tanlangan && !((x.nomzodlar || []).find((n) => n.g === x.tanlangan) || {}).kuzatilmoqda ? x.tanlangan : null; });
        const yoq = r.filter((x) => !(x.nomzodlar || []).length).length;
        const aniq = tanlov.filter(Boolean).length;
        const bor = r.filter((x, i) => !tanlov[i] && (x.nomzodlar || []).length && (x.nomzodlar || []).every((n) => n.kuzatilmoqda)).length;
        joy.append(h('p', { class: 'muted' }, r.length + ' qator: ' + aniq + ' tasi aniq, ' + (r.length - aniq - yoq - bor) + ' tasini tanlang, '
          + yoq + ' tasi topilmadi' + (bor ? ', ' + bor + ' tasi ro\'yxatda bor' : '') + '. Tekshiring — faqat belgilanganlari qo\'shiladi.'));
        r.forEach((x, i) => {
          const nz = x.nomzodlar || [];
          const qt = h('div', { class: 'rq-mq' + (nz.length ? tanlov[i] ? '' : ' noaniq' : ' yoq') }, h('b', { 'data-asl': '' }, x.qator));
          if (!nz.length) qt.append(h('span', { class: 'muted' }, 'Oson qoldig\'imizda topilmadi — nomini tekshiring'));
          else {
            const yangi = nz.filter((n) => !n.kuzatilmoqda);
            if (!x.tanlangan && yangi.length) qt.append(h('span', { class: 'rq-tanlang' }, 'Qaysi zavodniki? Tanlang'));
            if (yangi.length) qt.append(pills([...yangi.map((n) => [n.g, asl(n.nom + (n.ishlab ? ' · ' + n.ishlab : ''))]), ['', 'Qo\'shilmasin']], tanlov[i] || '',
              (g) => { tanlov[i] = g || null; sanoq(); }, x.qator));
            if (nz.some((n) => n.kuzatilmoqda)) qt.append(h('span', { class: 'muted' }, 'Ro\'yxatda bor: ', asl(nz.filter((n) => n.kuzatilmoqda).map((n) => n.nom).join(', '))));
          }
          joy.append(qt);
        });
        qoshT.hidden = false;
        sanoq();
      }).catch((e) => { if (men !== versiya) return; joy.textContent = ''; mt.xato((e && e.message) || 'Tekshirilmadi'); }).finally(() => { mosla.disabled = false; });
    } }, 'Ro\'yxatni tekshirish');
    qoshT.onclick = () => {
      const gl = [...new Set(tanlov.filter(Boolean))];
      if (!gl.length) return;
      qoshT.disabled = true;
      Promise.resolve(ctx.amal('raqobatQosh', gl)).then((n) => {
        if (n == null) { qoshT.disabled = false; return; }
        close();
        if (takrormi(n)) saqlangan(ctx);
        else {
          ctx.toast('Qo\'shildi: ' + (n.qoshildi || 0) + (n.oldin ? ' · oldin bor edi: ' + n.oldin : '') + (n.sigmadi ? ' · sig\'madi (100 ta): ' + n.sigmadi : '')
            + (n.topilmadi ? ' · topilmadi: ' + n.topilmadi : ''));
        }
        yangila(ctx);
      });
    };
    box.append(h('p', { class: 'muted' }, 'Ro\'yxatni yopishtiring — har qator Oson qoldig\'imizdagi dorilar bilan solishtiriladi. Noaniqlarini o\'zingiz tanlaysiz.'),
      mt.el, mosla, joy, qoshT);
  });
}
