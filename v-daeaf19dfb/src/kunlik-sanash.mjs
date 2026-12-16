// «Har kuni 15 ta» (15.12; egasi C variantni tanladi — maket docs/maket/inventar-variantlar.html). Server: 20261215040000_kunlik_sanash_xodim.sql.
// Katta inventarizatsiya kuni o'rniga har xodim har kuni o'z ro'yxatidagi 15 ta dorini sanaydi; bir oyda filialdagi hamma dori aylanib chiqadi.
//  * Xodim: filial kartasida «Bugungi sanash» → ro'yxat (✓ sanalgan / «qayta sanang» / «sanash») → «Keyingisini sanash» → oyna:
//    Quti va Ochiq qutida dona, «Saqlash va keyingisi», «Javonda yo'q» («Rostdan 0 ta?»). Oson soni ko'rsatilmaydi (ko'r sanash).
//  * Farq chiqsa — ertasi kuni boshqa xodim qayta sanaydi; qayta ham farq — «tasdiqlangan farq» direktorga.
//  * Direktor: filial kartasida 30 kun qisqacha, «Hisobot» — sanalgan dorilar, farqsizlar ulushi, farqlar («Oson'da tuzatdim»), xodimlar.
import * as H from './hisob.mjs';
import { h, input, kartaSarlavha, sana, sheet, tasdiqlash, yordam } from './ui.mjs';
import { qoldiqMatn } from './oson-qoldiq.mjs';

const KB = () => ({ b: null, nom: '', d: null, yuk: false, xato: null, avto: false, hb: null, hnom: '', hs: null, hvaqt: 0, hyuk: false, hxato: null, dKun: '' });
const K = KB();
// Audit (15.12): holat tozalangach kelgan eski javob qayta ochib yubormasin — har tozalashda avlod oshadi.
let avlod = 0;
// Bugun ro'yxati bo'sh chiqqan filiallar (b → kun): «Boshlash» har bosishda tanlovni qayta yurgizmasin.
const bosh = new Map();
export function kxUnut() { Object.assign(K, KB()); avlod++; }
// Bosh sahifadagi «Bugungi sanash» tugmasi: filial bitta bo'lsa — ro'yxat darhol ochiladi.
export function kxBosh() { kxUnut(); K.avto = true; }
// «Orqaga»: ro'yxat yoki hisobot ochiq bo'lsa — filiallar ro'yxatiga. true — shu yerda hal bo'ldi.
export function kxOrqaga() {
  if (K.b || K.hb) { kxUnut(); return true; }
  return false;
}

// DOM append null'ni «null» matn qilib qo'yadi — bo'shlar tashlanadi.
const ap = (el, ...a) => el.append(...a.filter((x) => x != null && x !== false));
const SABAB_MATN = { qayta: 'qayta sanang', nol: 'Oson\'da 0' };
const bar = (n, jami, label) => {
  const pct = jami > 0 ? Math.min(100, Math.round((100 * n) / jami)) : 0;
  return h('div', { class: 'bar kx-bar', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': label },
    h('i', { style: 'width:' + pct + '%' }));
};
const sanalmagan = (d) => (d && Array.isArray(d.royxat) ? d.royxat.filter((x) => x.soni == null) : []);

const bugun = () => H.kunKey(Date.now());
function ol(ctx, chiz, b, nom) {
  if (K.yuk) return;
  const g = avlod;
  K.yuk = true; K.xato = null;
  Promise.resolve().then(() => { if (g === avlod && K.yuk) chiz(); });   // «Ochilmoqda…» (chizish ichidan chaqirilsa ham — keyinroq)
  Promise.resolve(ctx.amal('kunlikXOl', b)).catch(() => null).then((r) => {
    if (g !== avlod) return;   // foydalanuvchi orqaga chiqib ketgan
    K.yuk = false;
    if (r && typeof r === 'object' && Array.isArray(r.royxat)) {
      Object.assign(K, { b, nom, d: r, dKun: bugun() });
      if (!r.jami) bosh.set(b, bugun());   // telefon soati bo'yicha (server sanasi bilan emas)
    } else if (!K.d) K.xato = 'Ro\'yxat olinmadi — internetni tekshirib, qayta bosing.';
    chiz();
  });
}

// Filial kartasidagi blok. Xodim — o'z bugungi ro'yxati; direktor — 30 kun qisqacha va «Hisobot».
export function kxKarta(ctx, chiz, f, nom, direktor) {
  const box = h('div', { class: 'inv-kunlik kx-karta' });
  if (direktor) {
    const o = f.kxOy || {};
    ap(box, h('b', {}, '🧮 Har kungi sanash · 30 kun'),
      h('div', { class: 'kx-q' }, h('span', {}, 'Sanalgan dorilar'), h('b', {}, (o.sanaldi || 0) + ' / ' + (o.jami || 0))),
      bar(o.sanaldi || 0, o.jami || 0, 'Sanalgan dorilar, 30 kun'),
      h('div', { class: 'kx-q' }, h('span', {}, 'Bugun xodimlar sanadi'), h('b', {}, (o.bugunSanaldi || 0) + ' / ' + (o.bugunJami || 0))),
      o.farq ? h('div', { class: 'kx-q' }, h('span', {}, 'Tasdiqlangan farq'), h('b', { class: 'kx-qizil' }, o.farq + ' ta dori')) : null,
      h('button', { class: 's', onclick: () => { Object.assign(K, { hb: f.b, hnom: nom, hs: null, hxato: null }); chiz(); } }, 'Hisobot ▸'));
    return box;
  }
  const kx = f.kx || (bosh.get(f.b) === bugun() ? { jami: 0, sanaldi: 0 } : null);
  if (!kx) {
    ap(box, h('b', {}, '🧮 Bugungi sanash'),
      h('div', { class: 'muted' }, 'Bugun sizga 15 ta dori beriladi — taxminan 10 daqiqa. Javonda nechta qutisi borligini sanab yozasiz.'),
      h('button', { class: 'p', 'aria-busy': K.yuk ? 'true' : null, onclick: () => ol(ctx, chiz, f.b, nom) }, K.yuk ? 'Ochilmoqda…' : 'Boshlash'));
    if (K.xato) ap(box, h('div', { class: 'msg xato', role: 'alert' }, K.xato));
    return box;
  }
  const tayyor = kx.jami > 0 && kx.sanaldi >= kx.jami;
  ap(box, h('b', {}, '🧮 Bugungi sanash'),
    h('div', { class: 'kx-q' }, h('span', {}, kx.jami ? 'Bugungi ro\'yxat' : 'Bugun sanaladigan dori yo\'q'), kx.jami ? h('b', { class: tayyor ? 'kx-yashil' : '' }, kx.sanaldi + ' / ' + kx.jami + ' sanaldi' + (tayyor ? ' ✓' : '')) : null),
    kx.jami ? bar(kx.sanaldi, kx.jami, 'Bugungi sanash') : null,
    tayyor ? h('div', { class: 'muted' }, '✓ Bugun hammasi sanaldi. Rahmat! Ertaga yangi ro\'yxat chiqadi.') : null,
    kx.jami ? h('button', { class: tayyor ? 's' : 'p', onclick: () => ol(ctx, chiz, f.b, nom) }, tayyor ? 'Ro\'yxatni ko\'rish' : 'Davom etish ▸') : null);
  return box;
}

// Inventar ekrani boshida chaqiriladi: ro'yxat yoki hisobot ochiq bo'lsa — chizadi va true.
// holat — inventar_holat (filiallar): bosh sahifadan kelganda filial bitta bo'lsa ro'yxat o'zi ochiladi.
export function kxView(m, ctx, chiz, holat, fil, holatXato = false) {
  if (K.avto && holatXato) K.avto = false;
  if (K.avto && holat && Array.isArray(holat.filiallar)) {
    K.avto = false;
    const fl = holat.filiallar;
    if (fl.length === 1 && !(ctx.x && ctx.x.rol === 'direktor')) ol(ctx, chiz, fl[0].b, fl[0].f ? fil(fl[0].f) : fl[0].n);
  }
  if (K.hb) { hisobotView(m, ctx, chiz); return true; }
  // Kun almashgan (ilova kechadan ochiq qolgan) — bugungi ro'yxat olinadi. Telefonning o'z soati bilan, ro'yxat olingan kun
  // bilan solishtiriladi (server sanasi bilan emas — telefon soati noto'g'ri bo'lsa to'xtovsiz qayta yuklanmasin).
  if (K.b && K.d && K.dKun && K.dKun !== bugun() && !K.yuk) { const { b, nom } = K; K.d = null; K.b = null; ol(ctx, chiz, b, nom); }
  if (K.b && K.d) { royxatView(m, ctx, chiz); return true; }
  if (K.avto || (K.yuk && !K.d && holat && holat.filiallar && holat.filiallar.length === 1 && !(ctx.x && ctx.x.rol === 'direktor'))) {
    m.append(h('div', { class: 'card muted', role: 'status' }, 'Bugungi ro\'yxat ochilmoqda…'));
    return true;
  }
  return false;
}

function royxatView(m, ctx, chiz) {
  const d = K.d, r = d.royxat, qolgan = sanalmagan(d);
  const card = h('div', { class: 'card' }, kartaSarlavha('🧮 Bugungi sanash'),
    h('div', { class: 'kx-q' }, h('span', { 'data-asl': '' }, (ctx.x && ctx.x.ism ? ctx.x.ism + ' · ' : '') + K.nom),
      h('b', {}, d.sanaldi + ' / ' + d.jami + ' sanaldi')),
    d.jami ? bar(d.sanaldi, d.jami, 'Bugungi sanash') : null);
  if (!d.jami) card.append(h('div', { class: 'muted' }, '✓ Bugun sanaladigan dori yo\'q. Ertaga yangi ro\'yxat chiqadi.'));
  else if (!qolgan.length) card.append(h('div', { class: 'msg ok', role: 'status' }, '✓ Hammasi sanaldi. Rahmat! Ertaga yangi ro\'yxat chiqadi.'));
  else card.append(h('button', { class: 'p kx-keyingi', onclick: () => sonOyna(ctx, chiz, qolgan[0]) }, 'Keyingisini sanash ▸'));
  m.append(card);
  if (r.length) {
    const l = h('div', { class: 'card list kx-royxat' });
    r.forEach((x) => {
      const holatEl = x.soni != null ? h('b', { class: 'kx-tayyor' }, '✓ ' + (Number(x.soni) > 0 ? qoldiqMatn(x.soni, x.dona) : 'yo\'q (0)'))
        : h('span', { class: 'inv-sabab ' + (x.sabab === 'qayta' ? 'kx-qayta' : x.sabab === 'nol' ? 'nol' : 'kx-sanash') }, SABAB_MATN[x.sabab] || 'sanash ›');
      l.append(h('button', { type: 'button', class: 'item kx-dori', onclick: () => sonOyna(ctx, chiz, x) },
        h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', { 'data-asl': '' }, x.nom), holatEl),
        x.ishlab ? h('div', { class: 'muted', 'data-asl': '' }, x.ishlab) : null));
    });
    m.append(l);
  }
  m.append(yordam('Har kuni sizga 15 ta dori beriladi. Har birini javondan (va omborchadan) topib, nechta quti borligini yozing; ochilgan qutidagi '
    + 'donalarni alohida. Oson\'dagi son ko\'rsatilmaydi — o\'zingiz sanaganingizni yozing. Xato yozsangiz — dorini bosib, qayta yozing (bugun ichida). '
    + '«Qayta sanang» — kecha boshqa xodim sanaganda farq chiqqan dori: diqqat bilan qaytadan sanang. Bir oyda filialdagi hamma dori shunday aylanib chiqadi.'));
}

// Son oynasi: Quti + Ochiq qutida dona. Saqlangach — keyingi sanalmagan dori oynasi o'zi ochiladi.
function sonOyna(ctx, chiz, x) {
  const d = K.d, i = d.royxat.indexOf(x);
  const dn1 = x.dona > 1 ? x.dona : 0;
  let saqlanmoqda = false;
  sheet(x.nom, (box, close) => {
    const son = { inputmode: 'numeric', pattern: '[0-9]*', enterkeyhint: 'done', pul: false };
    const bor = x.soni != null ? Number(x.soni) : null;
    const jamiD = bor != null && dn1 ? Math.round(bor * dn1) : null;
    const q = input('Quti', { ...son, placeholder: 'Masalan: 3', value: bor == null ? '' : String(dn1 ? Math.floor(jamiD / dn1) : Math.round(bor)) });
    const dn = dn1 ? input('Ochiq qutida dona (qutida ' + dn1 + ' ta)', { ...son, placeholder: '0', value: jamiD != null && jamiD % dn1 ? String(jamiD % dn1) : '' }) : null;
    const xatoEl = h('div', { class: 'msg xato', role: 'alert', hidden: true });
    const yubor = (quti, dona) => {
      if (saqlanmoqda) return;
      saqlanmoqda = true; xatoEl.hidden = true;
      saqlaTugma.disabled = true; yoqTugma.disabled = true;
      ctx.amalX((msg) => { xatoEl.textContent = msg; xatoEl.hidden = false; return true; }, 'kunlikXSana', x.id, quti, dona).then((r) => {
        saqlanmoqda = false; saqlaTugma.disabled = false; yoqTugma.disabled = false;
        if (!r || typeof r !== 'object' || !Array.isArray(r.royxat)) {
          if (xatoEl.hidden) { xatoEl.textContent = 'Saqlanmadi — internetni tekshirib, qayta bosing.'; xatoEl.hidden = false; }
          if (/kechagi/.test(xatoEl.textContent)) { close(); K.d = null; ol(ctx, chiz, K.b, K.nom); }
          return;
        }
        K.d = r;
        close();
        chiz();
        // Keyingisi: shu doridan keyingi sanalmagan (bo'lmasa — boshidan).
        const qolgan = r.royxat.filter((z) => z.soni == null);
        if (!qolgan.length) { ctx.toast('✓ Hammasi sanaldi. Rahmat!'); return; }
        if (x.soni != null) return;   // tuzatish edi — ro'yxatga qaytadi
        const keyin = qolgan.find((z) => r.royxat.indexOf(z) > i) || qolgan[0];
        const g = avlod;
        setTimeout(() => { if (g === avlod && K.d === r) sonOyna(ctx, chiz, keyin); }, 260);   // orada orqaga chiqilmagan bo'lsa
      });
    };
    const saqla = () => {
      const qv = String(q.i.value).replace(/\s+/g, ''), dv = dn ? String(dn.i.value).replace(/\s+/g, '') : '';
      if (!qv && !dv) { q.xato('Nechta quti borligini yozing. Bitta ham yo\'q bo\'lsa — pastdagi «Javonda yo\'q»'); q.i.focus(); return; }
      if (!/^\d{1,5}$/.test(qv || '0') || Number(qv || 0) > 10000) { q.xato('Butun son yozing (10000 gacha)'); q.i.focus(); return; }
      if (dv && !/^\d{1,4}$/.test(dv)) { dn.xato('Faqat butun son'); dn.i.focus(); return; }
      if (dn && Number(dv || 0) >= dn1) { dn.xato('Dona ' + dn1 + ' tadan kam bo\'lsin (qutida ' + dn1 + ' ta)'); dn.i.focus(); return; }
      yubor(Number(qv || 0), Number(dv || 0));
    };
    const keyingiBor = sanalmagan(d).some((z) => z !== x);
    const saqlaTugma = h('button', { class: 'p', onclick: saqla }, x.soni == null && keyingiBor ? 'Saqlash va keyingisi ▸' : 'Saqlash');
    const yoqTugma = h('button', { class: 's kx-yoq', onclick: () => tasdiqlash('Rostdan javonda ham, omborchada ham bitta ham yo\'qmi? «0» deb yoziladi.')
      .then((ha) => { if (ha) yubor(0, 0); }) }, 'Javonda yo\'q');
    [q.i, dn && dn.i].forEach((el) => el && el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saqla(); } }));
    ap(box, h('div', { class: 'muted' }, (i + 1) + ' / ' + d.royxat.length + (x.ishlab ? ' · ' : ''), x.ishlab ? h('span', { 'data-asl': '' }, x.ishlab) : null),
      x.sabab === 'qayta' ? h('div', { class: 'msg info' }, 'Bu dorini kecha boshqa xodim sanagan va farq chiqqan. Diqqat bilan qaytadan sanang — hamma javon va omborchani ko\'ring.') : null,
      x.sabab === 'nol' ? h('div', { class: 'msg info' }, 'Oson\'da bu dori «yo\'q» turibdi, lekin sotilyapti. Javonda bormi? Bo\'lsa — nechta?') : null,
      q.el, dn ? dn.el : null, xatoEl, saqlaTugma, yoqTugma);
    setTimeout(() => { try { q.i.focus(); q.i.select(); } catch (e) { /* bo'sh */ } }, 50);
  }, { band: () => saqlanmoqda });
}

// ---- Direktor: hisobot ----
function hisobotYukla(ctx, chiz) {
  if (K.hyuk) return;
  K.hyuk = true; K.hxato = null;
  const b = K.hb;
  const g = avlod;
  ctx.oqi('kunlikXHisobot', b, 30).then((r) => { if (g !== avlod) return; K.hyuk = false; if (K.hb === b) { K.hs = r; K.hvaqt = Date.now(); chiz(); } },
    (e) => { if (g !== avlod) return; K.hyuk = false; if (K.hb === b) { K.hxato = (e && e.message) || 'Hisobot olinmadi'; chiz(); } });
}

const farqMatn = (f, dona) => (f < 0 ? '−' : '+') + qoldiqMatn(Math.abs(f), dona);

function hisobotView(m, ctx, chiz) {
  // 5 daqiqadan eski hisobot — orqada yangilanadi (eskisi ko'rinib turadi).
  if ((!K.hs && !K.hxato) || (K.hs && Date.now() - (K.hvaqt || 0) > 300000)) hisobotYukla(ctx, chiz);
  m.append(h('div', { class: 'card' }, kartaSarlavha(['🧮 Har kungi sanash — ', h('span', { 'data-asl': '' }, K.hnom)]),
    h('div', { class: 'muted' }, 'Oxirgi 30 kun. Xodimlar har kuni 15 tadan sanaydi; farq chiqsa — ertasi kuni boshqa xodim qayta sanaydi.')));
  if (K.hxato) {
    m.append(h('div', { class: 'card' }, h('div', { class: 'msg xato', role: 'alert' }, K.hxato),
      h('button', { class: 's', onclick: () => { K.hxato = null; hisobotYukla(ctx, chiz); chiz(); } }, 'Qayta urinish')));
    return;
  }
  const s = K.hs;
  if (!s) { m.append(h('div', { class: 'card muted', role: 'status' }, 'Yuklanmoqda…')); return; }
  const foiz = s.birinchi ? Math.round((100 * s.aniq) / s.birinchi) : null;
  m.append(h('div', { class: 'card' },
    h('div', { class: 'kx-q' }, h('span', {}, 'Sanalgan dorilar'), h('b', {}, s.sanaldi + ' / ' + s.jami)),
    bar(s.sanaldi, s.jami, 'Sanalgan dorilar'),
    h('div', { class: 'kx-q' }, h('span', {}, 'Birinchi sanashda Oson bilan teng'), h('b', {}, foiz == null ? '—' : foiz + '%')),
    s.birinchi ? h('div', { class: 'muted' }, s.birinchi + ' ta sanoqdan ' + s.aniq + ' tasi') : null,
    s.qaytaTogri ? h('div', { class: 'kx-q' }, h('span', {}, 'Qayta sanalganda to\'g\'ri chiqdi'), h('b', {}, s.qaytaTogri + ' ta')) : null,
    s.kutilmoqda ? h('div', { class: 'kx-q' }, h('span', {}, 'Qayta sanash kutilmoqda'), h('b', {}, s.kutilmoqda + ' ta')) : null,
    s.qolibKetdi ? h('div', { class: 'kx-q' }, h('span', {}, 'Farq chiqqan, 14 kunda qayta sanalmadi'), h('b', { class: 'kx-qizil' }, s.qolibKetdi + ' ta')) : null,
    s.osonYoq ? h('div', { class: 'muted' }, s.osonYoq + ' ta sanoq Oson bilan solishtirilmadi — o\'sha payt Oson ma\'lumoti eski edi (kompyuter o\'chiq bo\'lgan).') : null,
    s.osonVaqt ? h('div', { class: 'muted' }, 'Oson ma\'lumoti: ' + sana(s.osonVaqt) + ' ' + new Date(s.osonVaqt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' })) : null));

  const fc = h('div', { class: 'card list' }, kartaSarlavha('Farqlar (qayta sanalgach ham)'));
  if (!s.farqlar.length) fc.append(h('div', { class: 'muted' }, s.birinchi ? '✓ Tasdiqlangan farq yo\'q' : 'Hali sanoq yo\'q'));
  s.farqlar.forEach((f) => fc.append(h('button', { type: 'button', class: 'item kx-farq' + (f.tuzatildi ? ' tuzatildi' : ''), onclick: () => farqOyna(ctx, chiz, f) },
    h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', { 'data-asl': '' }, f.nom),
      h('span', { class: 'inv-sabab ' + (f.farq < 0 ? 'kx-kam' : 'nol') }, farqMatn(f.farq, f.dona))),
    h('div', { class: 'muted' }, f.tuzatildi ? '✓ Oson\'da tuzatildi' : (f.summa ? '≈ ' + (f.summa < 0 ? '−' : '+') + H.som(Math.abs(f.summa)) + ' · ' : '') + 'bosing — tafsilot'))));
  m.append(fc);

  const xc = h('div', { class: 'card list' }, kartaSarlavha('Xodimlar'));
  if (!s.xodimlar.length) xc.append(h('div', { class: 'muted' }, 'Hali hech kim sanamagan. Xodimlar «Inventar» bo\'limida yoki Bosh sahifadagi «Bugungi sanash» tugmasi bilan sanaydi.'));
  s.xodimlar.forEach((z) => xc.append(h('div', { class: 'item' },
    h('div', { class: 'line', style: 'border:0;padding:0' }, h('span', { 'data-asl': '' }, z.ism),
      h('b', {}, z.bugun && z.bugun.jami ? 'bugun ' + z.bugun.sanaldi + '/' + z.bugun.jami : 'bugun —')),
    h('div', { class: 'muted' }, [z.bajardi + ' kun bajardi', z.chala ? z.chala + ' kun chala' : null, z.sanadi + ' ta dori'].filter(Boolean).join(' · ')))));
  m.append(xc);
}

function farqOyna(ctx, chiz, f) {
  sheet(f.nom, (box, close) => {
    const qator = (l, v) => h('div', { class: 'kx-q' }, h('span', {}, l), h('b', {}, v));
    let band = false;
    const belgi = (b) => {
      if (band) return;
      band = true;
      ctx.amal('kunlikXTuzatildi', f.id, b).then((r) => {
        band = false;
        if (r == null) return;
        close(); K.hs = null; hisobotYukla(ctx, chiz); chiz();
      });
    };
    ap(box, f.ishlab ? h('div', { class: 'muted', 'data-asl': '' }, f.ishlab) : null,
      qator('Birinchi: ' + (f.birinchi.kim || '?') + ', ' + sana(f.birinchi.kun), qoldiqMatn(f.birinchi.soni, f.dona)),
      qator('Qayta: ' + (f.qayta.kim || '?') + ', ' + sana(f.qayta.kun), qoldiqMatn(f.qayta.soni, f.dona)),
      qator('Oson\'da (qayta sanaganda)', qoldiqMatn(f.oson, f.dona)),
      qator('Farq', farqMatn(f.farq, f.dona) + (f.summa ? ' ≈ ' + (f.summa < 0 ? '−' : '+') + H.som(Math.abs(f.summa)) : '')),
      h('div', { class: 'muted' }, 'Ikki xodim alohida sanadi va ikkalasida ham farq chiqdi. Oson\'da qoldiqni tekshirib tuzating, keyin belgilang.'),
      f.tuzatildi ? h('button', { class: 's', onclick: () => belgi(false) }, 'Belgini olish (hali tuzatilmagan)')
        : h('button', { class: 'p', onclick: () => belgi(true) }, 'Oson\'da tuzatdim ✓'));
  }, { band: () => band });
}
