#!/usr/bin/env node
// الحاجز الطبي v2 من bank/bank_ar_v2.json (١٠٠ عَرَض).
//
//   node scripts/build_escalate_v2.mjs
//
// الفرق عن v1: الجدول بقى عنده ثلاث حالات مش واحدة.
//   hard  = escalate && مفيش otc_class  → مفيش دوا خالص: صفر صفوف + «استشير دكتور».
//   rx    = rx_class مليان             → معلومة عرض بس (rx_info). قرار كريم: المضاد الحيوي **مش** منع شراء.
//   otc   = otc_class مليان            → مسار OTC + سطر refer (متى يتحول لدكتور).
// الصف اللي فيه escalate وotc_class مع بعض (٣٨) بيتعامل OTC + refer: «escalate» في الجدول معناها
// «محتاج مراجعة دكتور في الحالة دي»، ومش معناها إن مفيش دوا — والدليل إن الصف نفسه بيسمّي otc_class.
//
// القاعدة زي v1: صياغة حالة (فيها علامة شخص) + عَرَض من الجدول = الحالة. كلمة العرض لوحدها بحث عادي.
// كل الصفوف reviewed:false، فالملف ده **ظل**: البناء بينشره بس الـWorker مش بيقراه غير لما MED_GATE=1.
// قرار كريم (١٩ ديسمبر): مراجعة الصفوف هتتعمل بجيمناي، مش بصيدلي بشري — فالشرط بقى reviewed:true من
// مراجعة جيمناي. لحد ما الصفوف تتحوّل reviewed:true الملف بيفضل ظل.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const BANK = join(root, 'bank', 'bank_ar_v2.json');
const OUT = join(root, 'site', 'escalate-prebuild', 'escalate-v2.json');

const fold = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/\s+/g, ' ').trim();

const MARKERS = ['عندي', 'عندى', 'حاسس', 'حاسه', 'بقالي', 'بقالى', 'بقالها', 'بقاله', 'رجعلي', 'رجعلى', 'معايا', 'فيني', 'فيا', 'بكح', 'بوجعني', 'بيوجعني', 'وجعني', 'بقى لي', 'بقى لى', 'انا', 'أنا', 'مراتي', 'زوجتي', 'بترضع', 'برضع'];
const FILLER = MARKERS.concat(['من', 'في', 'علي', 'على', 'عن', 'مع', 'منذ']);
const skel = (s) => fold(s).split(' ').filter((w) => w && !FILLER.includes(w)).join(' ');

const bank = JSON.parse(readFileSync(BANK, 'utf8'));
const rows = bank.symptoms_v2 || [];
const phrasings = bank.symptoms || [];
const bySid = new Map();
for (const p of phrasings) {
  if (!p || !p.sid || !p.q) continue;
  if (!bySid.has(p.sid)) bySid.set(p.sid, []);
  bySid.get(p.sid).push(p.q);
}

const out = { version: 2, shadow: true, reviewed_all: rows.every((r) => r.reviewed === true),
  source: 'bank/bank_ar_v2.json', markers: MARKERS, needs_marker: true,
  hard: {}, rx: {}, otc: {}, counts: {} };

const keysFor = (r) => {
  const ks = new Set([skel(r.symptom)]);
  for (const q of (bySid.get(r.sid) || [])) { const k = skel(q); if (k) ks.add(k); }
  return [...ks].filter(Boolean);
};
const rec = (r, extra) => ({ sid: r.sid, symptom: r.symptom, red_flags: r.red_flags || [],
  note: r.pharmacist_note || '', ...extra });

for (const r of rows) {
  const otc = Array.isArray(r.otc_class) ? r.otc_class.filter(Boolean) : [];
  const rx = Array.isArray(r.rx_class) ? r.rx_class.filter(Boolean) : [];
  for (const k of keysFor(r)) {
    if (rx.length) out.rx[k] = rec(r, { rx_class: rx, otc_class: otc, escalate: !!r.escalate });
    if (otc.length) out.otc[k] = rec(r, { otc_class: otc, rx_class: rx, refer: r.red_flags || [], escalate: !!r.escalate });
    if (r.escalate && !otc.length) out.hard[k] = rec(r, { rx_class: rx });
  }
}

// الحمل والرضاعة: قرار كريم إنهم يفضلوا حاجز (صفر صفوف + «استشير دكتور»). الجدول مالهمش كعَرَض،
// فبيدخلوا كصفوف صريحة: «أنا حامل» و«بترضع» و«مراتي حامل» كلهم حالة.
const PREG = { sid: 'PREGNANCY', symptom: 'حمل أو رضاعة', red_flags: ['الحمل أو الرضاعة = دكتور أو صيدلي'], note: 'استشير دكتور أو صيدلي قبل أي دوا', rx_class: [], otc_class: [] };
for (const k of ['حامل', 'حمل', 'مرضعه', 'مرضع', 'بترضع', 'برضع', 'رضاعه', 'حامل في الشهر']) out.hard[k] = PREG;

out.counts = {
  symptoms: rows.length,
  escalate_flag: rows.filter((r) => r.escalate).length,
  hard: new Set(Object.values(out.hard).map((x) => x.sid)).size,
  rx: new Set(Object.values(out.rx).map((x) => x.sid)).size,
  otc: new Set(Object.values(out.otc).map((x) => x.sid)).size,
  reviewed: rows.filter((r) => r.reviewed === true).length,
  keys: { hard: Object.keys(out.hard).length, rx: Object.keys(out.rx).length, otc: Object.keys(out.otc).length },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`escalate v2 (ظل): ${out.counts.symptoms} عَرَض · hard ${out.counts.hard} · rx ${out.counts.rx} · otc ${out.counts.otc} · reviewed ${out.counts.reviewed}`);
console.log(`مفاتيح: hard ${out.counts.keys.hard} · rx ${out.counts.keys.rx} · otc ${out.counts.keys.otc}`);
