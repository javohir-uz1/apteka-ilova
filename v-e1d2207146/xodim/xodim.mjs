// Xodimlar web paneli — kirish nuqtasi (22.12). Kirgan bo'lsa — xodim paneli (../src/app.mjs, Mini App bilan bitta kod);
// aks holda — bir martalik kod bilan kirish. Kod Telegram'dagi ilovada (Men → «Telefon ekraniga chiqarish») yoki direktordan.
import { h, tasdiqlash, yozuvTugma } from '../src/ui.mjs';
import { KIRILL, kirillDom, yozuvKirillmi } from '../src/kirill.mjs';
import { webChiqish, webKirish, webPin } from '../src/store.mjs';
import { ekrandanmi, ekrangaQosh, iosmi, iosQadamlar, qurilmaNomi, seansOl, seansPinBor, seansQoy, seansXabari, seansYop } from '../src/web-panel.mjs';

const root = document.getElementById('app');
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); globalThis.APTEKA_ORNATISH = e; });
window.addEventListener('appinstalled', () => { document.querySelectorAll('.web-taklif').forEach((x) => x.remove()); });

let xabar = seansXabari();
let brauzerda = false;   // iPhone: «ekranga qo'ymasdan kirish»
let kod = (/^#kod=(\d{8})$/.exec(location.hash) || [])[1] || '';
if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);   // kod tarixda qolmasin

const korsat = (v) => { const d = String(v).replace(/\D/g, '').slice(0, 8); return d.length > 4 ? d.slice(0, 4) + ' ' + d.slice(4) : d; };
const yozuv = (el) => { const k = yozuvKirillmi(); document.documentElement.classList.toggle(KIRILL, k); if (k) kirillDom(el); };

const sarlavha = (izoh, qayta) => h('header', { class: 'top yh' },
  h('img', { class: 'web-belgi', src: new URL('./ikon-192.png', import.meta.url).href, alt: '', width: '44', height: '44' }),
  h('div', { class: 't' }, h('h1', {}, 'Apteka'), h('span', {}, izoh)), yozuvTugma(qayta));

function kirishSahifa() {
  const eski = root.querySelector('#web-kod');
  if (eski) kod = eski.value;
  document.documentElement.classList.add('yangi-qobiq');
  const m = h('main', {});
  root.replaceChildren(sarlavha('Xodimlar va direktor paneli', kirishSahifa), m);
  if (xabar) m.append(h('div', { class: 'msg warn', role: 'status' }, xabar));
  // iPhone: ekrandagi ilovaning xotirasi Safari'nikidan alohida — brauzerda kirilsa, ekrandan ochganda yana kod so'raladi.
  if (iosmi() && !ekrandanmi() && !brauzerda) {
    m.append(h('div', { class: 'card' }, h('h2', {}, 'Avval telefon ekraniga qo\'ying'), iosQadamlar(),
        kod ? h('div', { class: 'web-kod-joy' }, h('div', { class: 'muted web-kod-i' }, 'Kodingiz — eslab qoling:'), h('div', { class: 'web-kod', 'data-asl': '' }, korsat(kod))) : null),
      h('button', { type: 'button', class: 's', onclick: () => { brauzerda = true; kirishSahifa(); } }, 'Ekranga qo\'ymasdan kirish'));
    yozuv(root);
    return;
  }
  const xato = h('div', { class: 'web-xato', role: 'alert', id: 'web-xato' });
  const i = h('input', { id: 'web-kod', class: 'web-kod-maydon', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '9',
    placeholder: '0000 0000', 'aria-describedby': 'web-xato' });
  i.value = korsat(kod);
  i.addEventListener('input', () => { i.value = korsat(i.value); xato.textContent = ''; i.removeAttribute('aria-invalid'); });
  const t = h('button', { type: 'submit', class: 'p katta' }, 'Kirish');
  const xatoQoy = (s) => { xato.textContent = s; i.setAttribute('aria-invalid', 'true'); yozuv(xato); i.focus(); };
  const f = h('form', { class: 'card web-forma', novalidate: true }, h('label', { for: 'web-kod' }, 'Kirish kodi (8 ta raqam)'), i, xato, t);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (t.disabled) return;
    const k = i.value.replace(/\D/g, '');
    if (k.length !== 8) { xatoQoy('Kod 8 ta raqam bo\'lishi kerak'); return; }
    const matn = t.textContent;
    t.disabled = true; t.textContent = '…';
    try {
      const r = await webKirish(k, qurilmaNomi());
      try { seansQoy(r); } catch (x) { throw new Error('Brauzer ma\'lumot saqlashga ruxsat bermadi — maxfiy oynada emas, oddiy oynada oching'); }
      ochish(true);
    } catch (x) { t.disabled = false; t.textContent = matn; xatoQoy(x.message); }
  });
  m.append(f, h('div', { class: 'card' }, h('h2', {}, 'Kodni qayerdan olaman?'),
    h('ol', { class: 'web-qadam' }, h('li', {}, 'Telegram\'da apteka botini oching va «Ochish»ni bosing.'),
      h('li', {}, 'Boshqa → Men va sozlamalar → ', h('b', {}, 'Telefon ekraniga chiqarish'), '.'), h('li', {}, '«Kod olish»ni bosing.')),
    h('div', { class: 'muted' }, 'Direktor: Xodimlar → Telefon ekraniga chiqarish.'),
    h('div', { class: 'muted' }, 'Telegram ochilmasa — kodni direktordan so\'rang.')));
  if (!ekrandanmi()) m.append(h('button', { type: 'button', class: 's', onclick: () => ekrangaQosh() }, 'Telefon ekraniga qo\'shish'));
  yozuv(root);
}

// Direktor: shu telefonning PIN'i. yangi — kod bilan endi kirildi, PIN qo'yiladi (ikki marta yoziladi).
function pinSahifa(yangi) {
  document.documentElement.classList.add('yangi-qobiq');
  let birinchi = '', band = false;
  const m = h('main', {});
  root.replaceChildren(sarlavha('Direktor paneli', () => pinSahifa(yangi)), m);
  const yorliq = h('label', { for: 'web-pin' }, yangi ? 'Shu telefon uchun PIN o\'ylab toping (4 raqam)' : 'PIN kod');
  const xato = h('div', { class: 'web-xato', role: 'alert', id: 'web-xato' });
  const i = h('input', { id: 'web-pin', class: 'web-kod-maydon', type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: '4', placeholder: '••••', 'aria-describedby': 'web-xato' });
  const t = h('button', { type: 'submit', class: 'p katta' }, yangi ? 'Davom etish' : 'Ochish');
  const f = h('form', { class: 'card web-forma', novalidate: true }, yorliq, i, xato, t);
  const xatoQoy = (s) => { xato.textContent = s; i.value = ''; i.setAttribute('aria-invalid', 'true'); yozuv(xato); i.focus(); };
  const qadam = (matn, tugma) => { yorliq.textContent = matn; t.textContent = tugma; i.value = ''; yozuv(f); i.focus(); };
  i.addEventListener('input', () => {
    i.value = i.value.replace(/\D/g, '').slice(0, 4);
    if (i.value) { xato.textContent = ''; i.removeAttribute('aria-invalid'); }
    if (i.value.length === 4 && !yangi) f.requestSubmit();
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (band) return;
    const pin = i.value;
    if (pin.length !== 4) { xatoQoy('PIN 4 ta raqam bo\'lishi kerak'); return; }
    if (yangi && !birinchi) { birinchi = pin; qadam('PIN\'ni yana bir marta yozing', 'PIN\'ni saqlash'); return; }
    if (yangi && birinchi !== pin) { birinchi = ''; qadam('Shu telefon uchun PIN o\'ylab toping (4 raqam)', 'Davom etish'); xatoQoy('Ikki PIN bir xil emas — boshidan yozing'); return; }
    band = true; t.disabled = true;
    try { const o = await webPin(seansOl().kirish, pin); seansPinBor(); panel(o); } catch (x) {
      band = false; t.disabled = false;
      if (x.yopildi) { seansYop(); xabar = x.message; kod = ''; kirishSahifa(); return; }
      if (yangi) { birinchi = ''; qadam('Shu telefon uchun PIN o\'ylab toping (4 raqam)', 'Davom etish'); }
      xatoQoy(x.message);
    }
  });
  m.append(f, h('div', { class: 'muted' }, yangi ? 'Panel har ochilganda va 5 daqiqa ishlatilmasa shu PIN so\'raladi.' : '5 marta xato yozilsa, telefon uziladi va yangi kod kerak bo\'ladi.'),
    h('button', { type: 'button', class: 's', onclick: async () => {
      if (band || !(await tasdiqlash('Bu telefondan chiqilsinmi? Qayta kirish uchun Telegram\'dan yangi kod olasiz.'))) return;
      if (!(await webChiqish(seansOl().kirish))) { xatoQoy('Internet yo\'q — chiqib bo\'lmadi'); return; }
      seansYop(); kirishSahifa();
    } }, yangi ? 'Bekor qilish' : 'PIN esimda yo\'q'));
  yozuv(root);
  i.focus();
}

function ochish(yangi) {
  const s = seansOl();
  if (s.rol === 'direktor') pinSahifa(yangi); else panel('');
}

async function panel(ochiq) {
  const s = seansOl();
  globalThis.APTEKA_WEB = { ...s, kirish: s.kirish + (ochiq ? '.' + ochiq : '') };
  root.replaceChildren(h('main', {}, h('div', { class: 'card muted', role: 'status' }, 'Yuklanmoqda…')));
  await import('../src/app.mjs');
}
async function boshla() {
  const s = seansOl();
  if (!s) kirishSahifa();
  else if (s.rol !== 'direktor') { panel(''); return; }
  else pinSahifa(s.pinYoq === true);
  if (window.__ilova) window.__ilova.tayyor = true;
}
boshla();

// Oflayn qobiq (sw.js): sahifa fayllari telefonda saqlanadi — sayt nomi topilmasa ham (operator DNS'i) panel ochiladi, so'rovlar
// esa to'g'ridan serverga boradi. Birinchi ochilishda yuklangan fayllar ro'yxati ishchiga beriladi.
if (navigator.serviceWorker && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => setTimeout(() => {
    r.active.postMessage({ kesh: performance.getEntriesByType('resource').map((x) => x.name) });
  }, 4000)).catch(() => { /* bo'lmasa — oddiy sahifa */ });
}
