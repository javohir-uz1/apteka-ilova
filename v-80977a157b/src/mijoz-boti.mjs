// 21.12: direktor — «🤖 Mijoz boti» (egasi: «Bo'limli qidiruv va mijoz ilovasini … qur»). Faqat serverda.
// 1) Mijozlar so'ragan, bizda yo'q dorilar (ilova.mijoz_sorovlar → kutilmoqda: nechta kishi kutyapti) — buyurtma uchun signal;
// 2) «Keldi» xabari ketganlar (30 kun); 3) retsept rasmlari (7 kun, javobsiz);
// 4) bo'limlar tekshiruvi (ilova.bolim_tekshir / bolim_belgila): avtomatik bo'lim noto'g'ri bo'lsa — qo'lda (yoki «hech qaysi»).
import { h, pills, sana, sheet } from './ui.mjs';

export const BOLIM_NOM = { buyum: '🩹 Tibbiy buyumlar', olchagich: '🩺 O\'lchagichlar', bolalar: '👶 Bolalar uchun', gigiyena: '🧴 Gigiyena', vitamin: '🍊 Vitaminlar' };
const BOSH = () => ({ j: null, xato: null, vaqt: 0, yuklanmoqda: false, bolim: 'buyum', soz: '', t: null, tKalit: '', tXato: null, tYuk: false });
const R = BOSH();
export function mijozBotiUnut() { Object.assign(R, BOSH()); }
const asl = (t, cls) => h('span', { 'data-asl': '', class: cls || null }, t);

function yukla(ctx, majbur = false) {
  if (R.yuklanmoqda) return;
  if (!majbur && (R.j || R.xato) && Date.now() - R.vaqt < 60000) return;
  R.yuklanmoqda = true;
  Promise.resolve().then(() => ctx.oqi('mijozSorovlar'))
    .then((j) => { if (!j || !Array.isArray(j.kutilmoqda)) throw new Error('Server javobi tushunarsiz'); R.j = j; R.xato = null; },
      (e) => { R.xato = (e && e.message) || 'Ochilmadi'; })
    .finally(() => { R.yuklanmoqda = false; R.vaqt = Date.now(); ctx.rerender(); });
}

// Bo'lim ro'yxati: bo'lim tanlangan — shu bo'limdagilar; 'hech' — so'z bilan qidirib, bo'limga tushmaganlar.
const tKalit = () => R.bolim + '|' + R.soz;
function tekshirYukla(ctx, majbur = false) {
  const k = tKalit();
  if (R.tYuk || (!majbur && R.tKalit === k && (R.t || R.tXato))) return;
  if (R.bolim === 'hech' && R.soz.trim().length < 2) { R.t = null; R.tKalit = k; R.tXato = null; return; }
  R.tYuk = true;
  Promise.resolve().then(() => ctx.oqi('bolimTekshir', R.bolim, R.soz.trim()))
    .then((t) => { if (!t || !Array.isArray(t.qatorlar)) throw new Error('Server javobi tushunarsiz'); R.t = t; R.tXato = null; },
      (e) => { R.t = null; R.tXato = (e && e.message) || 'Ochilmadi'; })
    .finally(() => { R.tYuk = false; R.tKalit = k; ctx.rerender(); });
}

function belgilaOyna(ctx, d) {
  sheet('Qaysi bo\'limda ko\'rinsin?', (box, close) => {
    box.append(h('b', { class: 'oq-sheet-nom', 'data-asl': '' }, d.nom),
      h('p', { class: 'muted' }, 'Hozir: ' + (d.bolim ? BOLIM_NOM[d.bolim] : 'hech qaysi bo\'limda emas') + (d.qolda ? ' (qo\'lda belgilangan)' : ' (avtomatik)')));
    const tanla = (v) => Promise.resolve(ctx.amal('bolimBelgila', d.fk, v)).then((r) => {
      if (r == null) return;
      ctx.toast('Saqlandi ✓');
      close();
      R.vaqt = 0; tekshirYukla(ctx, true); ctx.rerender();
    });
    const t = (v, l, cls = 's') => h('button', { type: 'button', class: cls, 'aria-pressed': String(d.qolda ? (d.bolim || 'hech') === v : false), onclick: () => tanla(v) }, l);
    box.append(h('div', { class: 'list', style: 'display:grid;gap:8px' },
      ...Object.entries(BOLIM_NOM).map(([k, l]) => t(k, l)),
      t('hech', '🚫 Hech qaysi bo\'limda ko\'rinmasin'),
      d.qolda ? t('avto', '↩️ Avtomatik (nomiga qarab)', 'link') : null));
  });
}

export function mijozBotiView(m, ctx) {
  if (!ctx.server) { m.append(h('div', { class: 'card muted' }, 'Mijoz boti hisoboti faqat Telegram ilovasida (serverda) ko\'rinadi.')); return; }
  yukla(ctx);
  m.append(h('div', { class: 'muted' }, 'Mijozlar botda nimani so\'radi va bo\'limlarda nima ko\'rinadi. Buyurtma berishda «So\'ralgan dorilar»ga qarang.'));
  const j = R.j;
  if (!j) {
    m.append(R.xato ? h('div', { class: 'card' }, h('div', { class: 'msg warn', role: 'alert' }, 'Ochilmadi: ' + R.xato),
      h('button', { type: 'button', class: 's', onclick: () => { R.xato = null; yukla(ctx, true); ctx.rerender(); } }, 'Qayta urinish'))
      : h('div', { class: 'card muted', role: 'status' }, 'Yuklanmoqda…'));
    return;
  }
  // So'ralgan, bizda yo'q
  const k = h('div', { class: 'card list' }, h('b', {}, '🔔 So\'ralgan, bizda yo\'q dorilar'),
    h('div', { class: 'muted' }, 'Mijoz «Kelganda xabar bering» degan. Dori Oson qoldig\'ida paydo bo\'lsa — botning o\'zi xabar beradi.'));
  if (!j.kutilmoqda.length) k.append(h('div', { class: 'muted' }, 'Hozircha yo\'q'));
  j.kutilmoqda.slice(0, 50).forEach((z) => k.append(h('div', { class: 'item', style: 'display:flex;gap:10px;align-items:baseline' },
    h('span', { style: 'flex:1;min-width:0;overflow-wrap:anywhere' }, asl(z.nom)),
    h('b', { style: 'font-variant-numeric:tabular-nums' }, z.soni + ' kishi'), h('span', { class: 'muted' }, sana(z.oxirgi)))));
  m.append(k);
  // Keldi
  const kl = Array.isArray(j.keldi) ? j.keldi : [];
  if (kl.length) {
    m.append(h('div', { class: 'card list' }, h('b', {}, '✅ Keldi — mijozga xabar ketdi (30 kun)'),
      ...kl.map((z) => h('div', { class: 'item', style: 'display:flex;gap:10px;align-items:baseline' },
        h('span', { style: 'flex:1;min-width:0;overflow-wrap:anywhere' }, asl(z.nom)), h('span', {}, z.soni + ' kishi'), h('span', { class: 'muted' }, sana(z.vaqt))))));
  }
  // Rasmlar
  const rs = j.rasmlar || {};
  m.append(h('div', { class: 'card' }, h('b', {}, '📷 Retsept rasmlari (7 kun)'),
    h('div', {}, (rs.jami || 0) + ' ta' + (rs.javobsiz ? ' · ' : '')), rs.javobsiz ? h('div', { class: 'msg warn' }, rs.javobsiz + ' tasiga hali javob berilmagan — Telegram\'dagi rasm xabariga «Javob» qiling') : null));

  // Bo'limlar tekshiruvi
  tekshirYukla(ctx);
  const sanoq = (R.t && R.t.sanoq) || {};
  const bt = h('div', { class: 'card list' }, h('b', {}, '🗂 Bo\'limlar (botda va ilovada)'),
    h('div', { class: 'muted' }, 'Dori nomiga qarab avtomatik joylanadi. Noto\'g\'ri tushgan bo\'lsa — bosing va to\'g\'ri bo\'limni tanlang. Hozir qoldig\'i borlari ko\'rinadi.'),
    pills([...Object.entries(BOLIM_NOM).map(([k2, l]) => [k2, l + (sanoq[k2] != null ? ' · ' + sanoq[k2] : '')]), ['hech', '🔎 Bo\'limsiz']], R.bolim,
      (v) => { R.bolim = v; ctx.rerender(); }, 'Bo\'lim'));
  if (R.bolim === 'hech') {
    const inp = h('input', { type: 'search', value: R.soz, placeholder: 'Dori nomi — bo\'limga tushmaganini topish', 'aria-label': 'Dori nomi', autocomplete: 'off', enterkeyhint: 'search' });
    const f = h('form', { style: 'display:flex;gap:8px', onsubmit: (e) => { e.preventDefault(); R.soz = inp.value.slice(0, 100); ctx.rerender(); } },
      inp, h('button', { type: 'submit', class: 's', style: 'flex:none' }, 'Qidirish'));
    bt.append(f);
  }
  if (R.tYuk && !R.t) bt.append(h('div', { class: 'muted', role: 'status' }, 'Yuklanmoqda…'));
  else if (R.tXato) bt.append(h('div', { class: 'msg warn', role: 'alert' }, 'Ochilmadi: ' + R.tXato));
  else if (R.bolim === 'hech' && R.soz.trim().length < 2) bt.append(h('div', { class: 'muted' }, 'Masalan: «тонометр» yozing — bo\'limsiz qolganlari chiqadi.'));
  else if (R.t && !R.t.qatorlar.length) bt.append(h('div', { class: 'muted' }, R.bolim === 'hech' ? 'Bunday bo\'limsiz dori yo\'q' : 'Bu bo\'limda hozir dori yo\'q'));
  else if (R.t) {
    R.t.qatorlar.slice(0, 200).forEach((d) => bt.append(h('button', { type: 'button', class: 'item', style: 'display:flex;gap:8px;align-items:center;text-align:left;width:100%',
      onclick: () => belgilaOyna(ctx, d) },
      h('span', { style: 'flex:1;min-width:0;overflow-wrap:anywhere' }, asl(d.nom)),
      d.qolda ? h('span', { class: 'muted', style: 'font-size:13px' }, 'qo\'lda') : null, h('span', { 'aria-hidden': 'true' }, '›'))));
    if (R.t.qatorlar.length > 200) bt.append(h('div', { class: 'muted' }, '… va yana ' + (R.t.qatorlar.length - 200) + ' ta'));
  }
  m.append(bt);
}
