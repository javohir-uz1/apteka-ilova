// «Oson'da chiqmadi» (18.12; 20261218010000_oson_chiqmadi). Xodim kassada dorini sota olmadi — ikki holat:
//   kirim  — «Umuman chiqmayapti»: dori kelgan, Oson'ga kirim qilinmagan (chek berib bo'lmaydi). Nom, aptekadagi soni, yaroqlilik
//            muddati (oy.yil), shtrix-kod (ixtiyoriy — egasi: "majburiy emas lekin yozish tavsiya etilsin"), izoh.
//   shtrix — «Nomi bilan topdim»: skaner topmaydi, Oson'da nomi bilan topiladi. Oson dorisi (qidiruvdan) + qutidagi shtrix-kod
//            (majburiy).
// Xabar «Oson xabarlari menga kelsin» direktoriga («✅ Kiritildi» tugmasi bilan); direktor «Kiritildi» → yozgan xodimga bot xabari.
// Xodim: Bosh → katta tugma (chiqmadiOch). Direktor: Bosh → karta (faqat kiritilmagani bo'lsa) va oyna. Faqat serverda.
import { kunKey } from './hisob.mjs';
import { h, input, kartaSarlavha, nusxaOl, pills, sheet, tasdiqlash, vaqt, sana, faolmi, faolQaytganda } from './ui.mjs';
import { skanerTugma } from './shtrix-skan.mjs';
import { eanTogrimi } from './shtrix-kod.mjs';
import { qoldiqMatn } from './oson-qoldiq.mjs';

const YANGILASH = 60000;
const SS = () => ({ j: null, imzo: '', vaqt: 0, yuklanmoqda: null, xato: null, band: '', taymer: 0, oyna: null });
const S = SS();
// Sinov uchun (tests): modul holatini tozalash.
export function chiqmadiUnut() { clearTimeout(S.taymer); Object.assign(S, SS()); oynaTur = 'kirim'; }

const asl = (t) => h('span', { 'data-asl': '' }, t);
const royxat = () => (S.j && Array.isArray(S.j.royxat) ? S.j.royxat : []);
const ochiqlar = () => royxat().filter((s) => s.holat === 'yangi');
const kun = (ts) => (ts ? (sana(ts) === sana(Date.now()) ? vaqt(ts) : sana(ts) + ' ' + vaqt(ts)) : '');
const direktormi = (ctx) => !!(ctx.x && ctx.x.rol === 'direktor');
const TUR = { kirim: 'Kirim qilinmagan', shtrix: 'Skaner topmadi' };

// 'YYYY-MM-DD' → 'MM.YYYY'.
export const muddatKor = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d.slice(5, 7) + '.' + d.slice(0, 4) : '');
// Xodim yozgan muddat → oyning oxirgi kuni 'YYYY-MM-DD' yoki null. Qabul: «02.2029», «2.29», «02/2029», «0229», «022029»,
// «28.02.2029» (kun e'tiborsiz — Oson'da muddat oy bo'yicha), GS1 dan kelgan «2029-02-28».
export function muddatOqi(v) {
  const t = String(v || '').trim();
  let oy, yil;
  let mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (mm) { yil = +mm[1]; oy = +mm[2]; }
  else if ((mm = /^(\d{1,2})[./\-\s](\d{1,2})[./\-\s](\d{2}|\d{4})$/.exec(t))) { oy = +mm[2]; yil = +mm[3]; }
  else if ((mm = /^(\d{1,2})[./\-\s](\d{2}|\d{4})$/.exec(t))) { oy = +mm[1]; yil = +mm[2]; }
  else if ((mm = /^(\d{2})(\d{2}|\d{4})$/.exec(t))) { oy = +mm[1]; yil = +mm[2]; }
  else return null;
  if (yil < 100) yil += 2000;
  if (!(oy >= 1 && oy <= 12) || yil < 2015 || yil > 2099) return null;
  const oxirgi = new Date(Date.UTC(yil, oy, 0)).getUTCDate();
  return yil + '-' + String(oy).padStart(2, '0') + '-' + String(oxirgi).padStart(2, '0');
}
// Muddati o'tganmi (shu oy hali o'tmagan — yo'q).
const otganmi = (d) => d < kunKey(Date.now()).slice(0, 7) + '-01';

function yukla(ctx, chiz, majbur = false) {
  if (S.yuklanmoqda) return majbur ? S.yuklanmoqda.then(() => yukla(ctx, chiz, true)) : S.yuklanmoqda;
  if (!majbur && (S.j || S.xato) && Date.now() - S.vaqt < YANGILASH) return null;
  S.yuklanmoqda = Promise.resolve().then(() => ctx.oqi('osonChiqmadiRoyxat'))
    .then((j) => {
      if (!j || typeof j !== 'object' || !Array.isArray(j.royxat)) throw new Error('Server javobi tushunarsiz');
      const imzo = JSON.stringify(j), ozgardi = imzo !== S.imzo || !!S.xato;
      S.j = j; S.imzo = imzo; S.xato = null;
      return ozgardi;
    })
    .catch((e) => { S.xato = (e && e.message) || 'Ro\'yxat olinmadi'; return 'xato'; })
    .then((ozgardi) => {
      S.vaqt = Date.now(); S.yuklanmoqda = null;
      // Faqat yangi ma'lumot kelsa qayta chiziladi: xatoda Bosh o'zgarmaydi (karta ma'lumotsiz baribir yashirin, izoh — oddiy matn).
      if (ozgardi === true && chiz) chiz();
      if (ozgardi && S.oyna) S.oyna();
    });
  return S.yuklanmoqda;
}

// Bosh ochiq turganda har daqiqada (belgi — [data-chiqmadi]); jimlikdan qaytganda — darhol.
let kuzatOxirgi = null;
faolQaytganda(() => { if (kuzatOxirgi && !document.hidden && document.querySelector('[data-chiqmadi]')) yukla(kuzatOxirgi[0], kuzatOxirgi[1], true); });
function kuzat(ctx, chiz) {
  kuzatOxirgi = [ctx, chiz];
  if (S.taymer || typeof setTimeout !== 'function') return;
  S.taymer = setTimeout(() => {
    S.taymer = 0;
    if (typeof document === 'undefined' || !document.querySelector('[data-chiqmadi]')) return;
    if (!document.hidden && faolmi()) yukla(ctx, chiz, true);
    kuzat(ctx, chiz);
  }, YANGILASH);
  if (S.taymer && typeof S.taymer.unref === 'function') S.taymer.unref();
}

async function holatQoy(ctx, chiz, s, holat) {
  if (S.band) return false;
  if (holat === 'bekor' && !(await tasdiqlash('«' + s.nom + '» yozuvi bekor qilinsinmi?'))) return false;
  S.band = s.id;
  if (S.oyna) S.oyna();
  let ok = false;
  try {
    const r = await ctx.amalFon('osonChiqmadiHolat', s.id, holat);
    if (r != null) {
      ok = true;
      ctx.toast(holat === 'kiritildi' ? 'Kiritildi ✓' + (s.meniki ? '' : ' — ' + (s.kim || 'xodim') + 'ga xabar ketdi') : 'Bekor qilindi');
    }
  } finally {
    S.band = '';
    await yukla(ctx, chiz, true);
    if (S.oyna) S.oyna();
  }
  return ok;
}

const holatBelgi = (s) => (s.holat === 'kiritildi' ? h('span', { class: 'belgi ok' }, '✓ Kiritildi')
  : s.holat === 'bekor' ? h('span', { class: 'muted' }, 'Bekor qilindi') : h('span', { class: 'belgi ogoh' }, 'Kutilmoqda'));

// Bitta yozuv. dir — direktor tugmalari (Kiritildi, Bekor, kodni nusxalash); xodim — o'zinikini «Bekor».
function qator(ctx, chiz, s, dir) {
  const ochiq = s.holat === 'yangi';
  const band = S.band ? '' : null;
  const tafsil = s.tur === 'kirim'
    ? [h('b', { style: 'color:var(--ink)' }, s.soni + ' ' + s.birlik), ' · muddati ' + muddatKor(s.muddat)]
    : ['Oson\'da nomi bilan topiladi'];
  return h('div', { class: 'item och-q', 'data-och': s.id },
    h('div', { class: 'line', style: 'border:0;padding:0' }, h('b', { 'data-asl': '' }, s.nom), holatBelgi(s)),
    h('div', { class: 'muted' }, ...tafsil, ' · ', s.filial, ' · ', kun(s.vaqt), s.kim ? [' · ', asl(s.kim)] : null),
    s.ishlab ? h('div', { class: 'muted', style: 'font-size:13px' }, asl(s.ishlab)) : null,
    h('div', { class: 'och-kod' }, 'Shtrix-kod: ', s.shtrix ? h('b', { 'data-asl': '' }, s.shtrix) : h('span', { class: 'muted' }, 'yozilmagan'),
      dir && s.shtrix ? h('button', { type: 'button', class: 'link', onclick: () => nusxaOl(s.shtrix, ctx.toast) }, 'Nusxa') : null),
    s.boshqada ? (s.tur === 'kirim'   // audit: kirimda — kod Oson'dagi qaysi kartochkada (shunga kirim qilinadi)
      ? h('div', { class: 'muted' }, 'Oson\'da shu kodli kartochka: ', asl(s.boshqada))
      : h('div', { class: 'msg warn' }, 'Bu kod Oson\'da boshqa dorida bor: ', asl(s.boshqada))) : null,
    s.izoh ? h('div', { class: 'muted' }, 'Izoh: ', asl(s.izoh)) : null,
    !ochiq && s.holatKim ? h('div', { class: 'muted', style: 'font-size:13px' }, (s.holat === 'kiritildi' ? 'Kiritdi: ' : 'Bekor qildi: '), asl(s.holatKim), ' · ', kun(s.holatVaqt)) : null,
    ochiq && (dir || s.meniki) ? h('div', { class: 'row' },
      dir ? h('button', { type: 'button', class: 'p', disabled: band, onclick: () => holatQoy(ctx, chiz, s, 'kiritildi') },
        S.band === s.id ? 'Saqlanmoqda…' : s.tur === 'kirim' ? '✅ Kirim qilindi' : '✅ Kod qo\'shildi') : null,
      h('button', { type: 'button', class: 'link', style: 'color:var(--red)', disabled: band, onclick: () => holatQoy(ctx, chiz, s, 'bekor') }, 'Bekor')) : null);
}

// ---------- Xodim ----------

// Bosh tugma izohi: o'z filialida kutilayotganlar va oxirgi kunda kiritilganlar.
// 18.12 (xodim Bosh «B»): plitka belgisi va «Diqqat» qatori — kutilayotgan va oxirgi sutkada kiritilgan yozuvlar soni.
export function chiqmadiSoni() {
  const l = royxat();
  return { kut: l.filter((s) => s.holat === 'yangi').length, kir: l.filter((s) => s.holat === 'kiritildi' && s.holatVaqt > Date.now() - 864e5).length };
}
export function chiqmadiIzoh() {
  const l = royxat();
  const kut = l.filter((s) => s.holat === 'yangi').length;
  const kir = l.filter((s) => s.holat === 'kiritildi' && s.holatVaqt > Date.now() - 864e5).length;
  if (kir && kut) return '✓ ' + kir + ' tasi kiritildi · ' + kut + ' ta kutilmoqda';
  if (kir) return '✓ ' + kir + ' tasi kiritildi — sotsa bo\'ladi';
  if (kut) return kut + ' ta yozilgan — direktor kiritishini kuting';
  return 'Kirim qilinmagan yoki skaner topmagan dori';
}
// Bosh chizilganda — ro'yxat (izoh uchun) va kuzatuv. Belgi elementi — kuzatuv shu bilan Bosh ochiqligini biladi.
export function chiqmadiBelgi(ctx, chiz) {
  yukla(ctx, chiz);
  kuzat(ctx, chiz);
  return h('span', { 'data-chiqmadi': '', hidden: true });
}

// Oson qidiruvi (nom yoki shtrix-kod) — takliflar ro'yxati; tanlansa tanla(d).
function qidiruvTakliflar(ctx, maydon, tanla, { bosh = 'Oson qoldig\'ida topilmadi' } = {}) {
  const taklif = h('div', { class: 'list sorov-taklif' });
  const holat = h('div', { class: 'muted sorov-qholat', role: 'status', 'aria-live': 'polite' });
  let t = 0, n = 0;
  const izla = () => {
    clearTimeout(t);
    const soz = maydon.i.value.trim();
    if (soz.length < 2) { taklif.textContent = ''; holat.textContent = ''; n++; return; }
    holat.textContent = 'Qidirilmoqda…';
    t = setTimeout(async () => {
      const k = ++n;
      let r;
      try { r = await ctx.oqi('osonQidir', soz); } catch (e) {
        if (k !== n) return;
        holat.textContent = 'Qidirib bo\'lmadi' + (e && e.message ? ': ' + e.message : '');
        taklif.textContent = '';
        return;
      }
      if (k !== n) return;
      if (!Array.isArray(r)) r = [];
      holat.textContent = r.length ? '' : bosh;
      taklif.textContent = '';
      r.slice(0, 6).forEach((d) => {
        const fs = Array.isArray(d.filiallar) ? d.filiallar : [];
        const bor = fs.filter((z) => Number(z.soni) > 0).map((z) => z.n + ' ' + qoldiqMatn(Number(z.soni), z.dona)).join(' · ');
        taklif.append(h('button', { type: 'button', class: 'item', style: 'text-align:left;width:100%', onclick: () => {
          taklif.textContent = ''; holat.textContent = ''; n++;
          tanla(d);
        } }, h('b', { 'data-asl': '' }, d.nom),
        h('div', { class: 'muted', style: 'font-size:13px' }, d.ishlab ? [asl(d.ishlab), ' · '] : null, bor || 'Oson qoldig\'i yo\'q',
          d.narx ? ' · ' + Number(d.narx).toLocaleString('ru-RU').replace(/,/g, ' ') + ' so\'m' : null)));
      });
    }, 350);
  };
  maydon.i.addEventListener('input', izla);
  return { taklif, holat, izla, tozala: () => { clearTimeout(t); n++; taklif.textContent = ''; holat.textContent = ''; } };
}

// Shtrix-kod maydoni (kamera bilan): 13 raqamli kod nazorat raqami noto'g'ri bo'lsa — ogohlantirish (yozuv baribir ketadi).
function kodMaydon(yorliq, osonTekshir, ctx, muddatQoy) {
  const f = input(yorliq, { inputmode: 'numeric', placeholder: 'Qutidagi shtrix ostidagi raqamlar', pul: false, autocomplete: 'off' });
  const izoh = h('div', { class: 'muted', role: 'status', 'aria-live': 'polite', style: 'font-size:13px' });
  let n = 0;
  const tekshir = async () => {
    const k = f.i.value.replace(/\s/g, '');
    izoh.textContent = '';
    if (!k) return;
    if (/^\d{13}$/.test(k) && !eanTogrimi(k)) { izoh.textContent = '⚠ Kod noto\'g\'ri yozilganga o\'xshaydi — raqamlarni qayta tekshiring.'; return; }
    if (!osonTekshir || !/^\d{8,14}$/.test(k)) return;
    const m = ++n;
    let r;
    try { r = await ctx.oqi('osonQidir', k); } catch (e) { return; }
    if (m !== n || !Array.isArray(r) || !r.length) return;
    // Audit: filialda qoldig'i bo'lmasa kassa baribir sotmaydi — kirim kerak (aks holda xodim yubormay qolishi mumkin edi).
    const men = (Array.isArray(r[0].filiallar) ? r[0].filiallar : []).find((z) => ctx.x && z.f === ctx.x.filialId);
    izoh.textContent = men && Number(men.soni) > 0
      ? 'ℹ Bu kod Oson\'da bor: ' + r[0].nom + ', filialingizda ' + qoldiqMatn(Number(men.soni), men.dona) + ' — kassada qayta urinib ko\'ring; chiqmasa baribir yozing.'
      : 'ℹ Bu kod Oson\'da bor: ' + r[0].nom + ', lekin filialingizda qoldig\'i yo\'q — kirim kerak, yuboring.';
  };
  // Yozish paytida (400 ms tinchlikdan keyin) — «Yuborish» bosilganda (blur) ogohlantirish chiqib, tugma pastga surilmasin.
  let tt = 0;
  f.i.addEventListener('input', () => { clearTimeout(tt); n++; izoh.textContent = ''; tt = setTimeout(tekshir, 400); });
  const skan = skanerTugma((kod, t) => {
    f.qiymat(kod);
    if (muddatQoy && t && t.gs1 && t.gs1.muddat) muddatQoy(t.gs1.muddat);
    tekshir();
  });
  return { f, el: h('div', {}, h('div', { class: 'skan-maydon' }, f.el, skan), izoh), kod: () => f.i.value.replace(/\s/g, ''),
    tozala: () => { clearTimeout(tt); n++; f.qiymat(''); izoh.textContent = ''; } };
}

function kirimForma(ctx, joy, yozildi, qidiruv) {
  const st = { g: null, birlik: 'quti' };
  const nom = input('Dori nomi', { inputmode: 'text', placeholder: 'Masalan: Нурофен 200 мг №10', autocomplete: 'off' });
  // «Dori qidirish» o'chiq bo'lsa (server oson_qidir'ni yopadi) — taklifsiz: nom qo'lda.
  const q = qidiruv ? qidiruvTakliflar(ctx, nom, (d) => { nom.qiymat(d.nom); st.g = d.g || null; son.i.focus(); }, { bosh: 'Oson\'da topilmadi — nomini to\'liq yozing' })
    : { taklif: null, holat: null, tozala: () => {} };
  nom.i.addEventListener('input', () => { st.g = null; });
  const son = input('Aptekada nechta bor', { inputmode: 'numeric', value: '1', pul: false });
  const birlik = pills([['quti', 'Quti'], ['dona', 'Dona']], st.birlik, (v) => { st.birlik = v; }, 'Birlik');
  const muddat = input('Yaroqlilik muddati (oy.yil)', { inputmode: 'numeric', placeholder: 'Masalan: 02.2029', pul: false, autocomplete: 'off' });
  const kod = kodMaydon('Shtrix-kod (ixtiyoriy, lekin yozing)', qidiruv, ctx, (d) => { if (!muddat.i.value.trim()) muddat.qiymat(muddatKor(d)); });
  const iz = input('Izoh (ixtiyoriy)', { inputmode: 'text', placeholder: 'Masalan: yangi partiya, javonda turibdi' });
  const yubor = h('button', { type: 'button', class: 'p', onclick: async () => {
    const nm = nom.i.value.trim(), v = String(son.i.value).replace(/\s/g, ''), md = muddatOqi(muddat.i.value);
    if (nm.length < 2) { nom.xato('Dori nomini yozing'); nom.i.focus(); return; }
    if (!/^\d{1,4}$/.test(v) || Number(v) < 1) { son.xato('1 dan 9999 gacha butun son'); son.i.focus(); return; }
    if (!md) { muddat.xato('Oy va yilni yozing — masalan 02.2029'); muddat.i.focus(); return; }
    if (otganmi(md) && !(await tasdiqlash('Muddati o\'tgan (' + muddatKor(md) + '). Baribir yozilsinmi?'))) return;
    if (!kod.kod() && !(await tasdiqlash('Shtrix-kod yozilmadi. Kod bo\'lsa — direktor Oson\'ga tezroq kiritadi. Kodsiz yuborilsinmi?'))) return;
    yubor.disabled = true;
    try {
      const r = await ctx.amalFon('osonChiqmadiYoz', { tur: 'kirim', nom: nm, g: st.g, shtrix: kod.kod() || null, soni: Number(v), birlik: st.birlik,
        muddat: md, izoh: iz.i.value.trim() || null });
      if (r) {
        yozildi(r);
        nom.qiymat(''); son.qiymat('1'); muddat.qiymat(''); kod.tozala(); iz.qiymat(''); st.g = null; q.tozala();
        nom.i.focus();
      }
    } finally { yubor.disabled = false; }
  } }, 'Direktorga yuborish');
  joy.append(h('div', { class: 'muted' }, 'Dori aptekada bor, lekin Oson\'ga kirim qilinmagan — chek berib bo\'lmayapti.'),
    nom.el, q.holat, q.taklif, son.el, birlik, muddat.el, kod.el, iz.el, yubor);
}

function shtrixForma(ctx, joy, yozildi, qidiruv) {
  // Audit: Oson dorisini tanlash uchun qidiruv kerak — direktor «Dori qidirish»ni o'chirgan bo'lsa, yo'riqnoma.
  if (!qidiruv) {
    joy.append(h('div', { class: 'msg warn' }, 'Bu holat uchun «Dori qidirish» kerak — direktor uni o\'chirgan. Hozircha «Umuman chiqmayapti»da '
      + 'dori nomi va qutidagi shtrix-kod bilan yozing.'));
    return;
  }
  const st = { d: null };
  const qid = input('Oson\'dan dorini toping (nomi)', { inputmode: 'text', placeholder: 'Kassada qanday topgan bo\'lsangiz', autocomplete: 'off' });
  const tanlangan = h('div', {});
  const qidJoy = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  const q = qidiruvTakliflar(ctx, qid, (d) => { st.d = d; chiz(); kod.f.i.focus(); });
  const chiz = () => {
    tanlangan.replaceChildren();
    qidJoy.hidden = !!st.d;
    if (!st.d) return;
    tanlangan.append(h('div', { class: 'item och-tanlangan' },
      h('div', { class: 'muted', style: 'font-size:13px' }, 'Oson\'dagi dori'),
      h('b', { 'data-asl': '' }, st.d.nom),
      st.d.ishlab ? h('div', { class: 'muted' }, asl(st.d.ishlab)) : null,
      h('button', { type: 'button', class: 'link', onclick: () => { st.d = null; chiz(); qid.i.focus(); } }, 'Boshqasini tanlash')));
  };
  qidJoy.append(qid.el, q.holat, q.taklif);
  const kod = kodMaydon('Qutidagi shtrix-kod (majburiy)', false, ctx);
  const iz = input('Izoh (ixtiyoriy)', { inputmode: 'text', placeholder: 'Masalan: mijoz kutyapti' });
  const yubor = h('button', { type: 'button', class: 'p', onclick: async () => {
    if (!st.d) { qid.xato('Oson\'dan dorini tanlang'); qid.i.focus(); return; }
    const k = kod.kod();
    if (!/^[!-~]{4,40}$/.test(k)) { kod.f.xato('Shtrix-kodni yozing yoki kamera bilan o\'qing'); kod.f.i.focus(); return; }
    yubor.disabled = true;
    try {
      const r = await ctx.amalFon('osonChiqmadiYoz', { tur: 'shtrix', nom: st.d.nom, g: st.d.g, shtrix: k, soni: null, birlik: null, muddat: null, izoh: iz.i.value.trim() || null });
      if (r) {
        yozildi(r);
        st.d = null; chiz(); qid.qiymat(''); q.tozala(); kod.tozala(); iz.qiymat('');
        qid.i.focus();
      }
    } finally { yubor.disabled = false; }
  } }, 'Direktorga yuborish');
  joy.append(h('div', { class: 'muted' }, 'Skanerga tutdingiz — chiqmadi, lekin nomini yozib topdingiz. Oson\'da bu dori boshqa shtrix-kod bilan yozilgan.'),
    qidJoy, tanlangan, kod.el, iz.el, yubor);
  chiz();
}

let oynaTur = 'kirim';
// o.qidiruv — «Dori qidirish» funksiyasi yoqiqmi (yo'q — Oson qidiruvisiz).
export function chiqmadiOch(ctx, chiz = () => {}, { qidiruv = true } = {}) {
  yukla(ctx, chiz);
  sheet('Oson\'da chiqmadi', (box, close) => {
    const forma = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    const yozilgan = h('div', {});
    const yozildi = (r) => {
      ctx.toast('Yozildi ✓ — direktorga xabar ketdi');
      if (r && r.osonda) ctx.toast('Bu kod filial Oson qoldig\'ida bor: ' + r.osonda);
      if (r && r.boshqada && r.tur === 'shtrix') ctx.toast('Diqqat: bu kod Oson\'da boshqa dorida bor — ' + r.boshqada);
      yukla(ctx, chiz, true);
    };
    const formaChiz = () => {
      forma.replaceChildren();
      (oynaTur === 'shtrix' ? shtrixForma : kirimForma)(ctx, forma, yozildi, qidiruv);
    };
    const royxatChiz = () => {
      yozilgan.replaceChildren();
      const l = royxat();
      if (S.xato && !S.j) { yozilgan.append(h('div', { class: 'msg warn' }, 'Yozilganlar olinmadi: ' + S.xato)); return; }
      if (!l.length) return;
      const c = h('section', { class: 'card list', style: 'margin-top:12px' }, kartaSarlavha('Yozilganlar (filialingiz)'));
      l.slice(0, 30).forEach((s) => c.append(qator(ctx, chiz, s, false)));
      yozilgan.append(c);
    };
    box.append(pills([['kirim', 'Umuman chiqmayapti'], ['shtrix', 'Nomi bilan topdim']], oynaTur, (v) => { oynaTur = v; formaChiz(); }, 'Qaysi holat'),
      forma, yozilgan,
      h('button', { type: 'button', class: 's', style: 'margin-top:10px', onclick: () => close() }, 'Yopish'));
    formaChiz();
    royxatChiz();
    S.oyna = royxatChiz;
    return () => { if (S.oyna === royxatChiz) S.oyna = null; };
  }, { fokus: false });
}

// ---------- Direktor ----------

function nusxaMatni(list) {
  return list.map((s, i) => (i + 1) + '. ' + s.nom + ' — ' + (s.tur === 'kirim'
    ? s.soni + ' ' + s.birlik + ', muddati ' + muddatKor(s.muddat) + ', kod ' + (s.shtrix || 'yo\'q')
    : 'shtrix-kod qo\'shish: ' + s.shtrix) + ' (' + s.filial + ')').join('\n');
}

export function chiqmadiDirektorOyna(ctx, chiz = () => {}) {
  sheet('Oson\'ga kiritish kerak', (box) => {
    const ich = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    box.append(ich);
    const ciz = () => {
      ich.replaceChildren();
      ich.append(h('div', { class: 'muted' }, 'Xodimlar kassada chiqmagan dorilarni yozadi. Oson\'da kirim qiling yoki kartochkaga shtrix-kodni qo\'shing, '
        + 'keyin tugmani bosing — yozgan xodimga «endi sotsa bo\'ladi» xabari boradi.'));
      if (S.j) {
        const menga = !!S.j.menga, ol = Array.isArray(S.j.oluvchilar) ? S.j.oluvchilar : [];
        ich.append(h('button', { type: 'button', class: 'yk-almash', role: 'switch', 'aria-checked': String(menga), disabled: S.band ? '' : null,
          onclick: async () => {
            if (S.band) return;
            S.band = 'menga'; ciz();
            try {
              const r = await ctx.amalFon('osonXabarMenga', !menga);
              if (r && Array.isArray(r.royxat)) { S.j = r; S.imzo = JSON.stringify(r); }
              if (r) ctx.toast(!menga ? 'Endi xabarlar sizga keladi' : 'O\'chirildi');
            } finally { S.band = ''; ciz(); }
          } }, h('span', { class: 'yk-almash-m' }, h('b', {}, 'Telegram xabari menga kelsin'),
          h('span', { class: 'muted' }, ol.length ? 'Hozir oladi: ' + ol.join(', ') : 'Hech kim tanlamagan — hamma direktorga boradi')),
          h('span', { class: 'yk-tumbler', 'aria-hidden': 'true' }, h('i', {}))));
      }
      if (S.xato) ich.append(h('div', { class: 'msg warn', role: 'status' }, 'Yangilanmadi: ' + S.xato));
      if (!S.j) { ich.append(h('div', { class: 'muted', role: 'status' }, 'Yuklanmoqda…')); return; }
      const och = ochiqlar();
      const guruh = (tur, sarlavha) => {
        const l = och.filter((s) => s.tur === tur);
        if (!l.length) return;
        const c = h('section', { class: 'card list' }, kartaSarlavha(sarlavha + ' (' + l.length + ')'));
        l.forEach((s) => c.append(qator(ctx, chiz, s, true)));
        c.append(h('button', { type: 'button', class: 's', onclick: () => nusxaOl(sarlavha + ':\n' + nusxaMatni(l), ctx.toast) }, 'Ro\'yxatni nusxalash'));
        ich.append(c);
      };
      if (!och.length) ich.append(h('div', { class: 'msg ok' }, '✓ Hammasi kiritilgan'));
      guruh('kirim', '📥 Kirim qilish kerak');
      guruh('shtrix', '🏷 Shtrix-kod qo\'shish kerak');
      const yop = royxat().filter((s) => s.holat !== 'yangi');
      if (yop.length) {
        const c = h('div', { class: 'card list' });
        yop.slice(0, 50).forEach((s) => c.append(qator(ctx, chiz, s, true)));
        ich.append(h('details', { class: 'ochil' }, h('summary', {}, 'Yopilganlar (3 kun) · ' + yop.length), c));
      }
    };
    S.oyna = ciz;
    yukla(ctx, chiz, true);
    ciz();
    return () => { if (S.oyna === ciz) S.oyna = null; };
  }, { fokus: false });
}

// Direktor Bosh: faqat kiritilmagani bo'lsa — karta; aks holda yashirin belgi (kuzatuv davom etadi).
export function chiqmadiKarta(ctx, chiz) {
  yukla(ctx, chiz);
  kuzat(ctx, chiz);
  const och = ochiqlar();
  if (!och.length) return h('div', { 'data-chiqmadi': '', hidden: true });
  const kir = och.filter((s) => s.tur === 'kirim').length, sh = och.length - kir;
  const k = h('section', { class: 'card list muhim och-karta', 'data-chiqmadi': '' }, kartaSarlavha('📥 Oson\'ga kiritish kerak (' + och.length + ')'),
    h('div', { class: 'muted' }, [kir ? kir + ' ta kirim qilinmagan' : null, sh ? sh + ' ta shtrix-kod qo\'shish' : null].filter(Boolean).join(' · ')));
  och.slice(0, 3).forEach((s) => k.append(h('div', { class: 'item' },
    h('div', { class: 'line', style: 'border:0;padding:0' }, h('b', { 'data-asl': '' }, s.nom), h('span', { class: 'muted', style: 'white-space:nowrap' }, TUR[s.tur])),
    h('div', { class: 'muted', style: 'font-size:13px' }, s.filial, ' · ', kun(s.vaqt), s.kim ? [' · ', asl(s.kim)] : null))));
  k.append(h('button', { type: 'button', class: 'p', onclick: () => chiqmadiDirektorOyna(ctx, chiz) }, 'Ochish'));
  return k;
}
