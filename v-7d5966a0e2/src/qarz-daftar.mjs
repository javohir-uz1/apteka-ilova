// Qarz daftar — telefonda (10.12, egasi: «qarz faqat kompyuterdan yoziladi va o'chiriladi, telefonda emas»; «har xodim qarz
// berganda PIN kodi so'raladi — PIN'ni o'z Mini App panelidan o'zgartiradi»; «xodimda undirilgan qarzdan foiz bo'limi bo'lsin»).
// Telefonda: PIN kod (qo'yish/almashtirish), undirilgan qarzdan foiz, daftarni ko'rish (yozish, to'lov, bekor — yo'q).
// Direktor: filial qarz limiti (11.12), xodimlar PIN holati (tozalash), xodimlar foizi, qarzga «Undirgan xodimga foiz» (14.12).
// Server: daftar_korish (OQISH), daftar_pin_qoy, daftar_pin_tozala, daftar_limit_qoy, daftar_foiz_qoy.
import * as D from '../daftar/hisob.mjs';
import { h, input, kartaSarlavha, pills, sheet, tasdiqlash } from './ui.mjs';

const K = { data: null, ts: 0, xato: '', yuk: null, bolim: 'otgan', qidir: '', soni: 30 };
const YANGI = 60000;   // 1 daqiqadan eski bo'lsa — qayta yuklanadi

// Sinov uchun (test): keshni tozalash.
export function daftarKeshTozala() { K.data = null; K.ts = 0; K.xato = ''; K.yuk = null; K.bolim = 'otgan'; K.qidir = ''; K.soni = 30; }

function yukla(ctx, majbur = false) {
  // Xato bo'lsa ham 1 daqiqa kutiladi (aks holda rerender → yana so'rov → cheksiz aylanish); «Qayta urinish» — majbur.
  if (K.yuk || (!majbur && (K.data || K.xato) && Date.now() - K.ts < YANGI)) return;
  K.yuk = Promise.resolve().then(() => ctx.oqi('daftarKorish')).then((r) => {
    if (!r || !Array.isArray(r.qarzlar)) throw new Error('Server javobi tushunarsiz');
    K.data = { ...r, qarzlar: r.qarzlar.map((q) => D.qarzHolat(q, r.bugun)) };
    K.ts = Date.now(); K.xato = '';
  }).catch((e) => { K.xato = (e && e.message) || 'Ochilmadi'; K.ts = Date.now(); }).finally(() => { K.yuk = null; if (ctx.rerender) ctx.rerender(); });
}

// m — sahifa; ctx: { S, x (men), oqi, amal, amalX, toast, rerender, dir }
export function daftarView(m, ctx) {
  const dir = !!ctx.dir;
  const xul = (ctx.S && ctx.S.daftar) || {};
  m.append(pinKarta(ctx, xul.pin === true, dir));
  yukla(ctx);
  const d = K.data;
  if (!dir) m.append(foizKarta(d, ctx.x && ctx.x.id, xul.foizOy || 0));
  if (!d) {
    m.append(h('div', { class: 'card' }, K.xato
      ? [h('div', { class: 'msg warn', role: 'alert' }, K.xato), h('button', { type: 'button', class: 's', onclick: () => yukla(ctx, true) }, 'Qayta urinish')]
      : h('div', { class: 'muted', role: 'status' }, 'Qarz daftar yuklanmoqda…')));
    return;
  }
  const xn = Object.fromEntries((d.xodimlar || []).map((z) => [z.id, z.ism]));
  const fn = Object.fromEntries((d.filiallar || []).map((f) => [f.id, f.nom]));
  const x = D.xulosa(d.qarzlar, d.bugun);
  m.append(h('div', { class: 'grid2' },
    h('div', { class: 'card' }, h('span', { class: 'muted' }, 'Undirilmagan · ' + x.ochiqSoni + ' ta'), h('b', {}, D.som(x.jami) + ' so\'m')),
    h('div', { class: 'card' + (x.otganSoni ? ' warn' : '') }, h('span', { class: x.otganSoni ? '' : 'muted' }, 'Muddati o\'tgan · ' + x.otganSoni + ' ta'), h('b', {}, D.som(x.otganSumma) + ' so\'m'))));
  if (dir) { m.append(limitKarta(ctx, d)); m.append(xodimFoizKarta(d, xn)); m.append(pinlarKarta(ctx, d)); }
  m.append(h('div', { class: 'msg info' }, 'Qarz yozish, to\'lov qabul qilish va bekor qilish — aptekadagi kompyuterda «Qarz daftar» dasturida, PIN kod bilan. Bu yerda — faqat ko\'rish.'));
  const soni = { otgan: D.boLim(d.qarzlar, 'otgan').length, hafta: D.boLim(d.qarzlar, 'hafta').length, ochiq: x.ochiqSoni };
  m.append(pills([['otgan', 'O\'tgan · ' + soni.otgan], ['hafta', 'Shu hafta · ' + soni.hafta], ['ochiq', 'Hammasi · ' + soni.ochiq], ['yopiq', 'Yopilgan']], K.bolim,
    (v) => { K.bolim = v; K.soni = 30; ctx.rerender(); }, 'Qaysi qarzlar'));
  const qi = h('input', { type: 'search', class: 'qd-qidir', placeholder: 'Ism (lotin/kirill) yoki telefonning oxirgi 4 raqami', value: K.qidir, 'aria-label': 'Qarz daftardan qidirish: ism, telefon yoki uning oxirgi 4 raqami', autocomplete: 'off' });
  const l = h('div', { class: 'card list', role: 'list' });
  const chiz = () => {
    const r = D.boLim(D.qidir(d.qarzlar, K.qidir), K.qidir ? (K.bolim === 'yopiq' ? 'yopiq' : 'ochiq') : K.bolim);
    l.replaceChildren(...(r.length ? r.slice(0, K.soni).map((q) => qator(q, d, xn, fn, ctx)) : [h('div', { class: 'muted' }, K.qidir ? 'Topilmadi.' : K.bolim === 'otgan' ? 'Muddati o\'tgan qarz yo\'q ✓' : 'Bu bo\'limda qarz yo\'q.')]));
    if (r.length > K.soni) l.append(h('button', { type: 'button', class: 'link', onclick: () => { K.soni += 30; chiz(); } }, 'Yana ' + Math.min(30, r.length - K.soni) + ' ta'));
  };
  qi.addEventListener('input', () => { K.qidir = qi.value; K.soni = 30; chiz(); });
  chiz();
  m.append(qi, l);
}

function qator(q, d, xn, fn, ctx) {
  const iz = D.oxirgiIzoh(q);
  const ogoh = q.holat === 'otgan' || q.holat === 'bugun';
  return h('button', { type: 'button', class: 'item qd-qator', role: 'listitem', onclick: () => tafsilot(q, d, xn, fn, ctx) },
    h('div', { class: 'line', style: 'border:0;padding:0' }, h('b', { 'data-asl': '' }, q.ism), h('b', {}, D.som(q.holat === 'bekor' ? q.summa : q.qoldiq))),
    h('div', { class: 'muted', style: ogoh ? 'color:var(--warn);font-weight:600' : '' }, D.holatMatn(q) + (q.muddat ? ' · ' + D.sanaKor(q.muddat) : '')
      + ' · ' + (xn[q.xodimId] || '—') + (q.filialId && fn[q.filialId] ? ' · ' + fn[q.filialId] : '')),
    iz ? h('div', { class: 'muted' }, D.izohMatn(iz, d.bugun)) : null);
}

const TARIX_NOM = { olingan: 'Qarz berildi', tolov: 'To\'lov', qoshimcha: 'Ustiga qo\'shildi', bekor: 'Qarz bekor qilindi' };
function tafsilot(q, d, xn, fn, ctx) {
  sheet(q.ism, (box, close) => {
    box.append(h('div', { class: 'grid2' },
      h('div', { class: 'card' }, h('span', { class: 'muted' }, 'Qarz (jami)'), h('b', {}, D.som(q.summa))),
      h('div', { class: 'card' + (q.holat === 'otgan' ? ' warn' : '') }, h('span', {}, 'Qoldiq'), h('b', {}, D.som(q.qoldiq)))));
    const juft = (k, v) => (v ? h('div', { class: 'line' }, h('span', { class: 'muted' }, k), h('span', {}, v)) : null);
    box.append(h('div', { class: 'card list' },
      q.tel ? h('div', { class: 'line' }, h('span', { class: 'muted' }, 'Telefon'), h('a', { href: 'tel:' + q.tel }, D.telKor(q.tel))) : null,
      ...(q.tellar || []).map((t) => h('div', { class: 'line' }, h('span', { class: 'muted' }, 'Qo\'shimcha tel.'), h('a', { href: 'tel:' + t }, D.telKor(t)))),
      juft('Holat', D.holatMatn(q)), juft('Olingan', D.sanaKor(q.olingan)), juft('Qaytarish', q.muddat ? D.sanaKor(q.muddat) : 'yozilmagan'),
      juft('Bergan', xn[q.xodimId]), juft('Filial', fn[q.filialId]), juft('Izoh', q.izoh),
      q.foiz ? juft('Undirgan xodimga foiz', q.foiz + '%') : null, q.eski ? juft('Manba', 'qog\'oz daftardan') : null,
      juft('Bot', q.ulangan ? 'mijoz ulangan — xabarlar boradi' : '')));
    const t = h('div', { class: 'card list' }, kartaSarlavha('Tarix'));
    for (const e of D.tarix(q)) {
      const nom = e.tur === 'izoh' ? D.IZOH_TUR[e.izohTur] + (e.vada ? ': ' + D.sanaKor(e.vada) : '') : TARIX_NOM[e.tur];
      t.append(h('div', { class: 'item' + (e.bekor ? ' qd-bekor' : '') },
        h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', {}, nom), e.summa ? h('b', {}, (e.tur === 'tolov' ? '−' : '+') + D.som(e.summa)) : null),
        h('div', { class: 'muted' }, [D.sanaKor(e.kun), xn[e.xodimId], e.matn, e.foizSumma ? 'foiz ' + D.som(e.foizSumma) : '',
          e.bekor ? 'bekor qilingan' + (e.bekorSabab ? ': ' + e.bekorSabab : '') : ''].filter(Boolean).join(' · '))));
    }
    // 14.12 (egasi): foizni direktor o'z panelidan qo'yadi — faqat ochiq (to'lanmagan, bekor qilinmagan) qarzga.
    const foizTugma = ctx && ctx.dir && q.holat !== 'bekor' && q.holat !== 'yopildi'
      ? h('button', { type: 'button', class: 's', onclick: () => { close(); foizOyna(ctx, q); } }, q.foiz ? 'Foizni o\'zgartirish (' + q.foiz + '%)' : 'Undirgan xodimga foiz')
      : null;
    box.append(...[foizTugma, t, h('button', { type: 'button', class: 'p', onclick: close }, 'Yopish')].filter(Boolean));
  });
}

export function foizOyna(ctx, q) {
  sheet('Undirgan xodimga foiz', (box, close) => {
    const f = input('Foiz (%)', { value: q.foiz ? String(q.foiz) : '', inputmode: 'numeric', placeholder: '10', pul: false });
    const xato = h('div', { class: 'msg warn', role: 'alert', hidden: true });
    const tanla = (n) => { f.i.value = String(n); };
    const chiplar = h('div', { class: 'qd-chiplar', style: 'display:flex;gap:8px;flex-wrap:wrap' },
      ...[0, 5, 10, 15, 20].map((n) => h('button', { type: 'button', class: 's', style: 'min-width:56px', onclick: () => tanla(n) }, n + '%')));
    const btn = h('button', { type: 'button', class: 'p' }, 'Saqlash');
    btn.addEventListener('click', () => {
      xato.hidden = true;
      const v = Number(String(f.i.value || '').trim());
      if (f.i.value.trim() === '' || !Number.isInteger(v) || v < 0 || v > 50) { f.xato('0 dan 50 gacha butun son'); f.i.focus(); return; }
      Promise.resolve(ctx.amalX((m) => { xato.textContent = m; xato.hidden = false; return true; }, 'daftarFoizQoy', q.id, v))
        .then((r) => { if (r && r.ok) { ctx.toast(v ? 'Foiz saqlandi: ' + v + '% ✓' : 'Foiz olib tashlandi'); close(); yukla(ctx, true); } });
    });
    box.append(h('div', { class: 'muted' }, h('b', { 'data-asl': '' }, q.ism), ' qarzidan pul olib kelgan xodim (kompyuterda to\'lovni o\'z PIN\'i bilan yozgan) shu summaning foizini oladi. Masalan, 10% va 300 000 so\'m — xodimga 30 000 so\'m. 0 — foiz yo\'q.'),
      f.el, chiplar, xato, btn);
  });
}

function pinKarta(ctx, bor, dir) {
  return h('div', { class: 'card' + (bor ? '' : ' warn') },
    kartaSarlavha('PIN kod'),
    h('div', { class: bor ? 'muted' : '' }, bor ? 'PIN kod qo\'yilgan ✓ Kompyuterda qarz berganda, to\'lov qabul qilganda ismingizni bosib PIN\'ni terasiz.'
      : 'PIN kod qo\'yilmagan — kompyuterdagi «Qarz daftar»da qarz yoza olmaysiz. 4 xonali PIN qo\'ying va hech kimga aytmang.'),
    // 22.12: web panelda PIN o'zgartirilmaydi (server ham qabul qilmaydi) — faqat Telegram'dagi ilovada.
    globalThis.APTEKA_WEB ? h('div', { class: 'muted' }, 'PIN kod Telegram\'dagi ilovada ' + (bor ? 'almashtiriladi.' : 'qo\'yiladi.'))
      : h('button', { type: 'button', class: bor ? 's' : 'p', style: 'align-self:flex-start', onclick: () => pinOyna(ctx, bor, dir) }, bor ? 'PIN\'ni almashtirish' : 'PIN kod qo\'yish'));
}

export function pinOyna(ctx, bor, dir) {
  sheet(bor ? 'PIN\'ni almashtirish' : 'PIN kod qo\'yish', (box, close) => {
    const opt = { type: 'password', inputmode: 'numeric', maxlength: '4', pattern: '[0-9]*', autocomplete: 'off', pul: false };
    const eski = bor && !dir ? input('Hozirgi PIN', opt) : null;
    const yangi = input('Yangi PIN (4 raqam)', opt);
    const takror = input('Yangi PIN — yana bir bor', opt);
    const xato = h('div', { class: 'msg warn', role: 'alert', hidden: true });
    const btn = h('button', { type: 'button', class: 'p' }, 'Saqlash');
    box.append(...[eski && eski.el, yangi.el, takror.el, xato,
      h('div', { class: 'muted' }, '1111, 1234 kabi oson PIN qabul qilinmaydi. Esingizdan chiqsa — direktor PIN\'ni tozalaydi, yangisini qo\'yasiz.'), btn].filter(Boolean));
    btn.addEventListener('click', () => {
      xato.hidden = true;
      const v = yangi.i.value.trim();
      if (eski && !/^\d{4}$/.test(eski.i.value.trim())) { eski.xato('Hozirgi PIN — 4 raqam'); eski.i.focus(); return; }
      if (!/^\d{4}$/.test(v)) { yangi.xato('4 ta raqam'); yangi.i.focus(); return; }
      if (takror.i.value.trim() !== v) { takror.xato('Ikkalasi bir xil bo\'lsin'); takror.i.focus(); return; }
      Promise.resolve(ctx.amalX((m) => { xato.textContent = m; xato.hidden = false; return true; }, 'daftarPinQoy', v, eski ? eski.i.value.trim() : ''))
        .then((r) => {
          if (r && r.xato) { xato.textContent = r.xato; xato.hidden = false; if (eski) { eski.i.value = ''; eski.i.focus(); } return; }
          if (r && r.ok) { ctx.toast('PIN saqlandi ✓'); close(); }
        });
    });
  });
}

function foizKarta(d, menId, foizOy) {
  const c = h('div', { class: 'card list' }, kartaSarlavha('Undirilgan qarzdan foiz'));
  c.append(h('div', { class: 'line', style: 'border:0' }, h('span', { class: 'muted' }, 'Shu oy'), h('b', { style: 'font-size:20px' }, D.som(foizOy) + ' so\'m')));
  if (!d) return c;
  const f = D.foizlar(d.qarzlar, menId);
  const oylar = f.oylar.filter((o) => o.foiz > 0 || o.oy === d.bugun.slice(0, 7));
  if (!f.tolovlar.length) c.append(h('div', { class: 'muted' }, 'Direktor ba\'zi eski qarzlarga «undirgan xodimga foiz» qo\'yadi. Shunday qarzdan pul olib, kompyuterda o\'z ismingiz va PIN\'ingiz bilan to\'lovni yozsangiz — foiz shu yerda ko\'rinadi.'));
  for (const o of oylar.slice(0, 6)) {
    c.append(h('div', { class: 'line' }, h('span', {}, D.oyMatn(o.oy) + ' · undirildi ' + D.som(o.undirildi)), h('b', {}, D.som(o.foiz))));
  }
  for (const t of f.tolovlar.slice(0, 10)) {
    c.append(h('div', { class: 'item' }, h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', { 'data-asl': '' }, t.ism), h('b', {}, '+' + D.som(t.foizSumma))),
      h('div', { class: 'muted' }, D.sanaKor(t.kun) + ' · undirildi ' + D.som(t.summa) + ' · ' + t.foiz + '%')));
  }
  return c;
}

function xodimFoizKarta(d, xn) {
  const oy = d.bugun.slice(0, 7);
  const f = D.foizlar(d.qarzlar).oylar.filter((o) => o.oy === oy);
  const c = h('div', { class: 'card list' }, kartaSarlavha('Xodimlar: shu oy undirgani va foizi'));
  if (!f.length) c.append(h('div', { class: 'muted' }, 'Shu oy hali qarz undirilmagan. Foizni shu yerda qo\'yasiz: pastdagi ro\'yxatdan qarzni bosing → «Undirgan xodimga foiz».'));
  for (const o of f.sort((a, b) => b.undirildi - a.undirildi)) {
    c.append(h('div', { class: 'line' }, h('span', { 'data-asl': '' }, (xn[o.xodimId] || '—') + ' · ' + D.som(o.undirildi)), h('b', {}, o.foiz ? 'foiz ' + D.som(o.foiz) : '—')));
  }
  return c;
}

// 11.12 (egasi: «jami filial limiti bo'lsin … direktor o'z panelida qo'ya olsin»): filialning ochiq qarzlari jami.
// Eski qog'oz daftar qarzlari kirmaydi; oshsa — sotuvchi yoza olmaydi, direktor o'z PIN'i bilan yozadi (server tekshiradi).
function limitKarta(ctx, d) {
  const c = h('div', { class: 'card list' }, kartaSarlavha('Filial qarz limiti'));
  for (const f of d.filiallar || []) {
    const o = D.filialOchiq(d.qarzlar, f.id);
    c.append(h('div', { class: 'line' + (f.limit && o > f.limit ? ' warn' : '') },
      h('span', {}, f.nom, h('small', { class: 'muted', style: 'display:block' }, f.limit ? 'ochiq ' + D.som(o) + ' / ' + D.som(f.limit) + ' so\'m' : 'ochiq ' + D.som(o) + ' so\'m · limit yo\'q')),
      h('button', { type: 'button', class: 'link', onclick: () => limitOyna(ctx, f, o) }, f.limit ? 'O\'zgartirish' : 'Limit qo\'yish')));
  }
  c.append(h('div', { class: 'muted' }, 'Filialning ochiq qarzlari jami limitdan oshsa, sotuvchi kompyuterda yangi qarz yoza olmaydi — ortig\'ini direktor o\'z PIN\'i bilan yozadi. Eski qog\'oz daftardan ko\'chirilgan summa hisobga kirmaydi, lekin uning ustiga yangi qo\'shilgani — kiradi.'));
  return c;
}

export function limitOyna(ctx, f, ochiq) {
  sheet(f.nom + ': qarz limiti', (box, close) => {
    const l = input('Limit (so\'m)', { value: f.limit ? String(f.limit) : '', placeholder: '5 000 000' });
    const xato = h('div', { class: 'msg warn', role: 'alert', hidden: true });
    const saqla = (v) => Promise.resolve(ctx.amalX((m) => { xato.textContent = m; xato.hidden = false; return true; }, 'daftarLimitQoy', f.id, v))
      .then((r) => { if (r && r.ok) { ctx.toast(v ? 'Limit saqlandi ✓' : 'Limit olib tashlandi'); close(); yukla(ctx, true); } });
    const btn = h('button', { type: 'button', class: 'p' }, 'Saqlash');
    btn.addEventListener('click', () => {
      xato.hidden = true;
      const v = D.somOqi(l.i.value);
      if (!v) { l.xato('Summani yozing'); l.i.focus(); return; }
      if (v < 10000) { l.xato('Juda kichik — so\'mda yozing (masalan 5 000 000)'); l.i.focus(); return; }
      saqla(v);
    });
    box.append(h('div', { class: 'muted' }, 'Hozir ochiq: ' + D.som(ochiq) + ' so\'m (eski daftar qarzlarisiz).'), l.el, xato, btn,
      f.limit ? h('button', { type: 'button', class: 's', onclick: () => saqla(0) }, 'Limitni olib tashlash') : null);
  });
}

function pinlarKarta(ctx, d) {
  const c = h('div', { class: 'card list' }, kartaSarlavha('Xodimlar PIN kodi'));
  for (const z of d.xodimlar || []) {
    c.append(h('div', { class: 'line' }, h('span', { 'data-asl': '' }, z.ism), z.pin
      ? h('button', { type: 'button', class: 'link', onclick: () => tasdiqlash(z.ism + ' PIN kodi tozalansinmi? (unutgan bo\'lsa) Keyin u Mini App\'da yangisini qo\'yadi.')
        .then((ha) => ha && ctx.amal('daftarPinTozala', z.id)).then((r) => { if (r) { ctx.toast('PIN tozalandi'); yukla(ctx, true); } }) }, z.pinYopiq ? '⚠ ko\'p xato — yopilgan · tozalash' : '✓ bor · tozalash')
      : h('span', { class: 'muted' }, 'qo\'yilmagan')));
  }
  return c;
}

// Direktor bosh sahifasi uchun: holatdagi xulosa (daftar_holat).
export const daftarXulosa = (S) => (S && S.daftar) || null;
