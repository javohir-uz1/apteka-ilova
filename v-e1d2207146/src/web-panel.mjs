// Xodimning web paneli (22.12; egasi: «xodimlarga telefon ekraniga chiqarib qo'yadigan mobil web panel»).
// - Telegram'dagi ilovada: webPanelOyna — bir martalik kod, manzil, ulangan telefonlar (xodim o'ziga, direktor xodimga).
// - Web panelning o'zida (/xodim/, globalThis.APTEKA_WEB): ekranga qo'shish taklifi.
// Panel sahifalari bitta — app.mjs (Mini App bilan bir xil kod); farqi faqat kirish usulida (store.mjs sarlavha: X-Web-Kalit).
import { h, kartaSarlavha, nusxaOl, qaytaOchOldin, sana, sheet, tasdiqlash } from './ui.mjs';
import { CF_API } from './config.mjs';

export const WEB_MANZIL = CF_API.replace(/\/api$/, '/xodim/');
const XOTIRA = 'apteka-web';        // { token, id, rol, pinYoq? }
const XABAR = 'apteka-web-xabar';   // kirish sahifasida bir marta ko'rsatiladigan sabab

const webda = () => !!globalThis.APTEKA_WEB;
// Saqlangan kirish → { token, id, kirish } yoki null. kirish — store/sorov'ga initData o'rnida beriladi.
export function seansOl() {
  try {
    const s = JSON.parse(localStorage.getItem(XOTIRA) || 'null');
    if (s && /^[0-9a-f]{64}$/.test(s.token) && typeof s.id === 'string') return { ...s, kirish: 'web:' + s.id + ':' + s.token };
  } catch (e) { /* buzilgan — qayta kiriladi */ }
  return null;
}
export function seansQoy(r) { localStorage.setItem(XOTIRA, JSON.stringify({ token: r.token, id: r.id, rol: r.rol, ...(r.rol === 'direktor' ? { pinYoq: true } : {}) })); }
// Direktor PIN qo'ydi — keyingi ochilishda so'raladi (yangi PIN emas).
export function seansPinBor() {
  try { const s = JSON.parse(localStorage.getItem(XOTIRA)); delete s.pinYoq; localStorage.setItem(XOTIRA, JSON.stringify(s)); } catch (e) { /* bo'sh */ }
}
export function seansYop(sabab) {
  try { localStorage.removeItem(XOTIRA); if (sabab) sessionStorage.setItem(XABAR, sabab); } catch (e) { /* yopiq xotira */ }
}
export function seansXabari() {
  try { const m = sessionStorage.getItem(XABAR); sessionStorage.removeItem(XABAR); return m; } catch (e) { return null; }
}

// ---- Direktor: qulf ----
// PIN'dan keyingi «ochiq» kalit faqat sahifa xotirasida: sahifa qayta ochilsa — yana PIN. 5 daqiqa tegilmasa — sahifa qayta yuklanadi
// (xotira va ekrandagi raqamlar butunlay o'chadi). Fonda turganda taymer uxlaydi — qaytganda vaqt bo'yicha tekshiriladi.
export const QULF_MS = 5 * 60e3;
export function qulfUlash({ now = () => Date.now(), qulfla = () => location.reload() } = {}) {
  let oxirgi = now(), boldi = false;
  const tekshir = () => {
    if (boldi || now() - oxirgi < QULF_MS) return false;
    boldi = true;
    document.documentElement.style.visibility = 'hidden';   // qayta yuklanguncha raqamlar ko'rinmasin
    qulfla();
    return true;
  };
  const tegdi = () => { if (!tekshir()) oxirgi = now(); };
  for (const t of ['pointerdown', 'keydown', 'input', 'wheel']) document.addEventListener(t, tegdi, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tekshir(); }, true);
  setInterval(tekshir, 15000);
  return { tekshir };
}

// ---- Ekranga qo'shish ----
export const iosmi = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const ekrandanmi = () => navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
export function qurilmaNomi() {
  const u = navigator.userAgent;
  const tur = /iPad/.test(u) ? 'iPad' : iosmi() ? 'iPhone' : /Android/.test(u) ? 'Android' : 'Kompyuter';
  const br = /SamsungBrowser/.test(u) ? 'Samsung' : /YaBrowser/.test(u) ? 'Yandex' : /OPR\//.test(u) ? 'Opera' : /Firefox|FxiOS/.test(u) ? 'Firefox'
    : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
  return br ? tur + ' · ' + br : tur;
}
export const iosQadamlar = () => h('ol', { class: 'web-qadam' },
  h('li', {}, 'Bu sahifani Safari\'da oching.'),
  h('li', {}, 'Ulashish tugmasini bosing (kvadratdan chiqqan ↑ belgisi).'),
  h('li', {}, h('b', { 'data-asl': '' }, '«На экран "Домой"» / «Add to Home Screen»'), ' ni tanlang.'),
  h('li', {}, 'Ekrandagi yangi «Apteka» belgisini oching va kodni o\'sha yerda kiriting.'));
const androidQadamlar = () => h('ol', { class: 'web-qadam' },
  h('li', {}, 'Brauzerning ⋮ menyusini oching.'),
  h('li', {}, h('b', { 'data-asl': '' }, '«Добавить на главный экран» / «Установить приложение»'), ' ni tanlang.'));
// Brauzer taklifni ushlab bergan bo'lsa (Android Chrome) — bitta tugma, aks holda qo'lda qadamlar.
export async function ekrangaQosh() {
  const t = globalThis.APTEKA_ORNATISH;
  if (t) {
    globalThis.APTEKA_ORNATISH = null;
    try { t.prompt(); const r = await t.userChoice; return !!r && r.outcome === 'accepted'; } catch (e) { /* qo'lda */ }
  }
  sheet('Telefon ekraniga qo\'shish', (box, close) => {
    box.append(iosmi() ? iosQadamlar() : androidQadamlar(), h('button', { type: 'button', class: 'p', onclick: close }, 'Tushunarli'));
  });
  return false;
}
// Panel tepasida (web, brauzerda ochilgan, yopilmagan bo'lsa) — ekranga qo'shish taklifi.
export function ornatishTaklifi(root) {
  if (!webda() || ekrandanmi() || document.querySelector('.web-taklif')) return;
  try { if (localStorage.getItem('apteka-web-taklif') === 'yopiq') return; } catch (e) { return; }
  const el = h('div', { class: 'web-taklif' }, h('span', {}, 'Tez ochish uchun telefon ekraniga qo\'ying'),
    h('button', { type: 'button', class: 'sm', onclick: () => ekrangaQosh().then((ha) => { if (ha) el.remove(); }) }, 'Qo\'shish'),
    h('button', { type: 'button', class: 'web-x', 'aria-label': 'Yopish', onclick: () => {
      try { localStorage.setItem('apteka-web-taklif', 'yopiq'); } catch (e) { /* bo'sh */ }
      el.remove();
    } }, '×'));
  root.parentNode.insertBefore(el, root);
}

// ---- Telegram'dagi ilova: kod va ulangan telefonlar ----
// ctx: { amal, oqi, toast, tg }; z — xodim; ozi — xodimning o'zi (aks holda direktor).
export function webPanelOyna(ctx, z, ozi) {
  const tg = ctx.tg;
  sheet('Web panel' + (ozi ? '' : ': ' + z.ism), (box) => {
    const kodJoy = h('div', { class: 'web-kod-joy' });
    const telJoy = h('div', { class: 'card list' }, kartaSarlavha('Ulangan telefonlar'), h('div', { class: 'muted' }, 'Yuklanmoqda…'));
    const olTugma = h('button', { type: 'button', class: 'p' }, 'Kod olish');
    const kodChiz = (kod) => {
      const kor = kod.slice(0, 4) + ' ' + kod.slice(4);
      // Kod # dan keyin — serverga va jurnallarga tushmaydi, sahifa o'zi o'qiydi.
      const havola = WEB_MANZIL + '#kod=' + kod;
      const izoh = 'Kirish kodi: ' + kor + ' (15 daqiqa, bir marta ishlaydi)';
      const asosiy = ozi
        ? h('button', { type: 'button', class: 'p', onclick: () => (tg && tg.openLink ? tg.openLink(havola) : window.open(havola, '_blank', 'noopener')) }, 'Brauzerda ochish')
        : tg && tg.openTelegramLink
          ? h('button', { type: 'button', class: 'p', onclick: () => tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(WEB_MANZIL) + '&text=' + encodeURIComponent(izoh)) }, 'Telegram orqali yuborish')
          : null;
      kodJoy.replaceChildren(...[
        h('div', { class: 'web-kod', 'data-asl': '' }, kor),
        h('div', { class: 'muted web-kod-i' }, '15 daqiqa amal qiladi, bir marta ishlaydi'),
        asosiy,
        h('button', { type: 'button', class: 's', onclick: () => nusxaOl('Apteka paneli: ' + WEB_MANZIL + '\n' + izoh, ctx.toast) }, 'Manzil va kodni nusxalash')].filter(Boolean));
      olTugma.className = 's';
      // Amal tugagach (app.mjs tugmaBand) tugma eski yozuviga qaytadi — shundan keyin almashtiriladi.
      setTimeout(() => { olTugma.textContent = 'Yangi kod olish'; }, 0);
    };
    olTugma.addEventListener('click', () => { ctx.amal('webKodYarat', z.id).then((r) => { if (r && typeof r.kod === 'string') kodChiz(r.kod); }); });
    const qurilma = (q) => h('div', { class: 'line' },
      h('span', {}, h('b', { 'data-asl': '' }, q.qurilma || 'Telefon'), h('div', { class: 'muted' }, 'Oxirgi kirish: ' + sana(q.korildi))),
      h('button', { type: 'button', class: 'sm', onclick: () => tasdiqlash('«' + (q.qurilma || 'Telefon') + '» uzilsinmi? U yerda panel yopiladi.')
        .then((ha) => ha && ctx.amal('webQurilmaUz', q.id)).then((ok) => { if (ok) { ctx.toast('Telefon uzildi'); chiz(); } }) }, 'Uzish'));
    const chiz = () => ctx.oqi('webQurilmalar', z.id).then((r) => {
      const l = Array.isArray(r) ? r : [];
      telJoy.replaceChildren(kartaSarlavha('Ulangan telefonlar'), ...(l.length ? l.map(qurilma) : [h('div', { class: 'muted' }, 'Hozircha telefon ulanmagan.')]));
    }).catch((e) => telJoy.replaceChildren(kartaSarlavha('Ulangan telefonlar'), h('div', { class: 'msg warn' }, (e && e.message) || 'Olinmadi')));
    box.append(...[qaytaOchOldin(),
      h('div', { class: 'muted' }, ozi ? 'Panel telefon ekranida alohida ilova bo\'lib turadi, Telegram\'ni ochish shart emas. Kod bir marta kiritiladi.'
          + (z.rol === 'direktor' ? ' Keyin shu telefon uchun PIN qo\'yasiz — panel har ochilganda so\'raladi. Kodni hech kimga bermang.' : '')
        : ['Xodim shu kodni o\'z telefonida bir marta kiritadi. Kodni faqat o\'ziga bering — u bilan ', h('span', { 'data-asl': '' }, z.ism), ' nomidan kiriladi.']),
      h('div', { class: 'line web-manzil' }, h('span', { 'data-asl': '' }, WEB_MANZIL.replace('https://', '')),
        h('button', { type: 'button', class: 'sm', onclick: () => nusxaOl(WEB_MANZIL, ctx.toast) }, 'Nusxa')),
      kodJoy, olTugma, telJoy].filter(Boolean));
    chiz();
  }, { fokus: false });
}
