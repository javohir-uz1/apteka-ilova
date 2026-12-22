// Bemor boti (19.12; egasi: «QR kod kompyuterda emas Mini App'da chiqsin — shu joyda berilgan dorilarni belgilab, QR'ni Mini App'dan olamiz»).
// Retseptlar → bemor (dori berilgan) → «📱 Botga ulash (QR)»: har dori qatorida [🌅 Ertalab] [☀️ Tushlik] [🌙 Kechqurun] tugmalari
// qoida bo'yicha oldindan belgilangan, farmatsevt o'zgartiradi; kunlar = dona ÷ belgilangan mahallar. «QR chiqarish» → bemor yoki qarindoshi
// skanerlaydi → mijoz botida «Roziman» → har kuni ertalab bugungi dorilar, tushlik va kechki eslatma, tugashiga 5 va 2 kun qolganda xabar.
// Dori nomi — aslida berilgan dori (O'rashdagi «Qaysi dori berildi?»), bo'lmasa MNN nomi (DMED savdo nomi hech qachon emas).
// Serverga faqat dori nomi, MNN va vaqtlar ketadi — ism, JSHSHIR yo'q (bemor id — faqat QR'ni shu bemorga bog'lash uchun).
import { h, sheet } from './ui.mjs';
import { qrSvg } from './mijoz.mjs';

export const MAHALLAR = [['ertalab', '🌅 Ertalab'], ['tushlik', '☀️ Tushlik'], ['kechqurun', '🌙 Kechqurun']];
export const OVQAT = { oldin: 'ovqatdan 30 daqiqa oldin', bilan: 'ovqat bilan', keyin: 'ovqatdan keyin', och: 'och qoringa' };

// Dori qoidalari (egasi tasdiqlagan, docs/bemor-bot-reja.md). MNN nomi rus / o'zbek (lotin, kirill) / lotin xalqaro yozilishida bo'lishi mumkin.
// bir — kuniga 1 mahal bo'lsa qaysi vaqt; ovqat — ovqatga nisbatan; faqatVaqt — doza tahlilga qarab (necha ta aytilmaydi); kerakda — kundalik eslatma yo'q;
// birMahal — 60 dona bo'lsa ham kuniga 1 mahal (audit 19.12: aspirin kuniga 2 marta ichilmaydi — 60 kun, sariq, farmatsevt tekshiradi).
const QOIDALAR = [
  [/ацетилсалицил|asetilsalitsil|atsetilsalitsil|acetylsalicyl|ацетилсалитсил|кардиомагнил|kardiomagnil/i, { bir: 'kechqurun', ovqat: 'keyin', birMahal: true }],
  [/бисопролол|bisoprolol/i, { bir: 'ertalab', ovqat: null }],
  [/спиронолактон|spironolakton|spironolacton/i, { bir: 'ertalab', ovqat: 'keyin' }],
  [/варфарин|varfarin|warfarin/i, { bir: 'ertalab', ovqat: null, faqatVaqt: true }],
  [/метформин|metformin/i, { bir: 'ertalab', ovqat: 'bilan' }],
  [/гликлазид|gliklazid|gliclazid/i, { bir: 'ertalab', ovqat: 'bilan' }],
  [/эмпаглифлозин|empagliflozin|эмпаглифлозин/i, { bir: 'ertalab', ovqat: 'bilan' }],
  [/левотироксин|levotiroksin|levothyroxin|эутирокс|eutiroks/i, { bir: 'ertalab', ovqat: 'och', faqatVaqt: true }],
  [/тиамазол|tiamazol|thiamazol|тирозол|tirozol/i, { bir: 'ertalab', ovqat: 'keyin', faqatVaqt: true }],
  [/омепразол|omeprazol/i, { bir: 'ertalab', ovqat: 'oldin' }],
  [/йодид|yodid|iodid|йодомарин|yodomarin/i, { bir: 'ertalab', ovqat: 'keyin' }],
  [/ферретаб|ferretab/i, { bir: 'ertalab', ovqat: 'och' }],
  [/желез|temir|ferr|мальтофер|maltofer/i, { bir: 'ertalab', ovqat: 'keyin' }],
  [/сальбутамол|salbutamol/i, { kerakda: true }],
  // Vaqti va ovqatga bog'liqligi qo'llanmada yo'q emas — «bog'liq emas» (ovqat yozilmaydi), ertalab.
  [/эналаприл|enalapril|амлодипин|amlodipin|аторвастатин|atorvastatin|клопидогрел|klopidogrel|clopidogrel/i, { bir: 'ertalab', ovqat: null }]
];
// Qoidada yo'q dori — ertalab, ovqat bilan (egasi: vaqti qo'llanmada yo'q dorilar).
const STANDART = { bir: 'ertalab', ovqat: 'bilan' };

// Kunlar = dona ÷ mahallar (hech biri belgilanmasa — 30 kun, faqat tugash eslatmasi). 1..365.
export function kunlarSoni(dona, mahalSoni) {
  const n = Number(dona) || 0;
  if (!(n > 0)) return 30;
  if (!mahalSoni) return 30;
  return Math.min(365, Math.max(1, Math.floor(n / mahalSoni + 1e-9)));
}
// Bir oyga mos emas (25..31 kun emas) — sariq. 30 dan kam dona (Йодомарин 25, Эмпаглифлозин 28) bir mahalda — mos.
export function mosEmas(dona, mahalSoni) {
  if (!mahalSoni) return false;
  const k = kunlarSoni(dona, mahalSoni);
  return k < 25 || k > 31;
}
// Boshlang'ich tartib: MNN nomi va DMED donasi bo'yicha. 30 → 1 mahal; 60 → ertalab + kechqurun (ovqat yozilmagan dorida — ovqatdan keyin);
// 30 dan kam → 1 mahal; boshqa son — 1 mahal, sariq (farmatsevt tekshiradi).
export function tartib(mnnNom, dona) {
  const t = (QOIDALAR.find(([re]) => re.test(String(mnnNom || ''))) || [null, STANDART])[1];
  if (t.kerakda) return { mahal: [], ovqat: null, faqatVaqt: false, kerakda: true };
  const n = Number(dona) || 0;
  if (n === 60 && !t.birMahal) return { mahal: ['ertalab', 'kechqurun'], ovqat: t.ovqat || 'keyin', faqatVaqt: !!t.faqatVaqt };
  return { mahal: [t.bir], ovqat: t.ovqat, faqatVaqt: !!t.faqatVaqt };
}

// Bemorning berilgan dorilari (sof — test): aslidaHolat qatorlaridan. nom — aslida berilgan, bo'lmasa MNN nomi; dona — DMED soni.
// Audit 19.12: bir MNN bir necha kod/retseptda (qism > 1, masalan Кардиомагнил 30 + 30) — vaqt bitta retsept donasi bo'yicha
// taklif qilinadi (30 → 1 mahal → 60 kun) va qator sariq: farmatsevt «ikki oylikmi yoki kuniga 2 mahalmi» ni tekshiradi.
export function botQatorlari(holat) {
  return (Array.isArray(holat) ? holat : []).map(({ q, a }) => {
    const qism = Math.max(1, Number(q.qism) || 1);
    const t = tartib(q.mnnNom, qism > 1 ? q.dmed / qism : q.dmed);
    return { mnn: q.mnn, mnnNom: q.mnnNom, nom: String((a && a.nom) || q.mnnNom || q.mnn).slice(0, 120), aslida: !!a, dona: q.dmed, qism, kerakda: false, ...t };
  });
}
// Vaqti tanlanmagan oddiy dori (Сальбутамол kabi «faqat tugash» qoidasi emas) — QR chiqmaydi (audit 19.12: bot «kerak bo'lganda» demasin).
export const vaqtsiz = (d) => !d.kerakda && !(Array.isArray(d.mahal) && d.mahal.length);
// Serverga ketadigan ro'yxat.
export const yuborishRoyxati = (qs) => qs.map((d) => ({ mnn: d.mnn, nom: d.nom, mahal: MAHALLAR.map(([k]) => k).filter((k) => d.mahal.includes(k)),
  ovqat: d.ovqat || null, faqatVaqt: !!d.faqatVaqt, soni: Number(d.dona) > 0 ? Number(d.dona) : 1, kunlar: kunlarSoni(d.dona, d.mahal.length) }));

// ctx: { amal, oqi, tg, toast }. qatorlar — botQatorlari(); aslidaOch(keyin) — «Qaysi dori berildi?» oynasi (bo'lsa).
export function botOyna(ctx, sarlavha, bemorId, qatorlar, aslidaOch) {
  const qs = qatorlar.map((d) => ({ ...d, mahal: d.mahal.slice() }));
  if (!qs.length) { ctx.toast('Bu bemorda botga ulanadigan dori yo\'q'); return; }
  sheet(sarlavha, (box, close) => {
    box.classList.add('bb-oyna');
    let band = false;
    const qatorEl = (d) => {
      const izoh = h('div', { class: 'bb-izoh' });
      const tugmalar = h('div', { class: 'bb-mahal', role: 'group', 'aria-label': d.nom + ' — qachon ichiladi' });
      const el = h('div', { class: 'bb-qator' },
        h('div', { class: 'bb-bosh' }, h('b', { 'data-asl': '' }, d.nom), h('span', { class: 'bb-dona' }, d.dona ? d.dona + ' ta' : '')),
        tugmalar, izoh);
      const chiz = () => {
        tugmalar.textContent = '';
        MAHALLAR.forEach(([k, l]) => tugmalar.append(h('button', { type: 'button', class: 'bb-m', 'aria-pressed': String(d.mahal.includes(k)), onclick: () => {
          d.mahal = d.mahal.includes(k) ? d.mahal.filter((x) => x !== k) : [...d.mahal, k];
          chiz();
        } }, l)));
        const n = d.mahal.length;
        const kun = kunlarSoni(d.dona, n);
        const yoq = vaqtsiz(d);
        const sariq = yoq || mosEmas(d.dona, n) || d.qism > 1;
        el.classList.toggle('bb-sariq', sariq);
        izoh.textContent = '';
        izoh.append(...[
          n ? [d.faqatVaqt ? 'doza shifokor aytganidek' : 'har mahal 1 ta', d.ovqat ? OVQAT[d.ovqat] : null, kun + ' kunga'].filter(Boolean).join(' · ')
            : d.kerakda ? 'Kundalik eslatma yo\'q — faqat tugashiga yaqin xabar' : null,
          yoq ? h('div', { class: 'bb-ogoh' }, 'Vaqtini tanlang — bot qachon eslatishini bilmaydi') : null,
          !yoq && d.qism > 1 ? h('div', { class: 'bb-ogoh' }, d.qism + ' ta retseptdan jamlandi (' + d.dona + ' ta) — necha oyga ekanini tekshiring') : null,
          !yoq && d.qism <= 1 && mosEmas(d.dona, n) ? h('div', { class: 'bb-ogoh' }, 'Dona soni bir oyga mos emas — tekshiring') : null,
          !d.aslida && aslidaOch ? h('button', { type: 'button', class: 'link bb-aslida', onclick: () => { close(); aslidaOch(); } }, 'Qaysi dori berildi? — kiriting') : null
        ].filter(Boolean));
      };
      chiz();
      return el;
    };
    const royxat = h('div', { class: 'bb-royxat' }, ...qs.map(qatorEl));
    const xato = h('div', { class: 'err', role: 'alert', 'aria-live': 'polite' });
    const tugma = h('button', { type: 'button', class: 'p bb-qr-tugma' }, 'QR chiqarish');
    tugma.onclick = () => {
      if (band) return;
      const bosh = qs.find(vaqtsiz);
      if (bosh) {
        xato.textContent = '«' + bosh.nom + '» — ichish vaqtini tanlang';
        const i = qs.indexOf(bosh), b = royxat.children[i] && royxat.children[i].querySelector('.bb-m');
        if (b) b.focus();
        return;
      }
      band = true; tugma.disabled = true; xato.textContent = '';
      Promise.resolve(ctx.amal('bemorQr', bemorId, yuborishRoyxati(qs))).then((r) => {
        band = false; tugma.disabled = false;
        if (!r || typeof r !== 'object' || !r.kod) return;
        close();
        qrKorsat(ctx, r);
      }, () => { band = false; tugma.disabled = false; xato.textContent = 'QR chiqmadi — qayta urinib ko\'ring'; });
    };
    box.append(h('div', { class: 'muted' }, 'Har dori qachon ichilishini belgilang — bot shu vaqtda eslatadi. Bemor yoki qarindoshi QR\'ni telefonida skanerlaydi.'),
      royxat, xato, h('div', { class: 'aslida-pastki' }, tugma));
  }, { fokus: false });
}

// QR va ulanish holati (har 4 soniyada so'raladi, oyna yopilsa to'xtaydi).
export function qrKorsat(ctx, r) {
  sheet('Bemor telefoni bilan skanerlasin', (box, close) => {
    if (!r.havola) { box.append(h('div', { class: 'msg warn' }, 'Bot sozlanmagan — QR yaratib bo\'lmadi. Direktorga ayting.')); return undefined; }
    const joy = h('div', { class: 'mijoz-qr' }, h('div', { class: 'muted', role: 'status' }, 'QR tayyorlanmoqda…'));
    const holat = h('div', { class: 'bb-holat', role: 'status', 'aria-live': 'polite' }, 'Skanerlanishini kutyapmiz…');
    box.append(h('ol', { class: 'qm-qadam' },
      h('li', {}, 'Bemor (yoki qarindoshi) telefon kamerasini QR\'ga qaratsin — Telegram ochiladi, «Start» ni bossin.'),
      h('li', {}, '«✅ Roziman» ni bossin, keyin «O\'zimniki» yoki «Ota-onam / qarindoshim».')),
    joy, holat, h('div', { class: 'muted' }, 'QR ' + (r.soat || 2) + ' soat ishlaydi va bir marta.'));
    qrSvg(r.havola, { yorliq: 'Dori eslatmalari uchun QR kod', sinf: 'mijoz-qr-svg' })
      .then((svg) => { joy.textContent = ''; joy.append(svg); }, () => { joy.textContent = 'QR chizilmadi — havolani bemorga yuboring.'; });
    const tg = ctx.tg;
    box.append(h('div', { class: 'row' },
      tg && tg.openTelegramLink ? h('button', { type: 'button', class: 's', onclick: () => tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(r.havola)
        + '&text=' + encodeURIComponent('Dori eslatmalari uchun bosing')) }, 'Havolani yuborish') : null,
      h('button', { type: 'button', class: 'p', onclick: close }, 'Tayyor')));
    let tugadi = false, t = null;
    const sora = () => {
      if (tugadi || !box.isConnected) return;
      Promise.resolve(ctx.oqi ? ctx.oqi('bemorQrHolat', r.id) : null).then((x) => {
        if (tugadi || !x) return;
        if (x.ulandi) {
          tugadi = true;
          holat.textContent = x.qarindosh ? '✅ Ulandi — qarindosh telefoniga eslatmalar keladi' : '✅ Ulandi — bemorga har kuni eslatma keladi';
          holat.classList.add('bb-ulandi');
          return;
        }
        if (x.eskirdi) { tugadi = true; holat.textContent = 'QR eskirdi — yangisini chiqaring'; return; }
        if (x.skanerlandi) holat.textContent = 'Skanerlandi — bemor botda tasdiqlashini kutyapmiz…';
      }).catch(() => {}).then(() => { if (!tugadi) t = setTimeout(sora, 4000); });
    };
    t = setTimeout(sora, 4000);
    return () => { tugadi = true; if (t) clearTimeout(t); };
  }, { fokus: false });
}
