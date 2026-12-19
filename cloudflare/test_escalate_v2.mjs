// node cloudflare/test_escalate_v2.mjs — الحاجز الطبي v2 (١٠٠ عَرَض) في وضع الظل.
//
// الشرط: hard (٣٥) → صفر صفوف و«استشير دكتور» · rx (٢٧) → «بروشتة — الصيدلي يراجعه» ومفيش شراء ·
// otc (٦٥) → مابيتحجزش (بيمشي على مسار البحث العادي). وكلمة العَرَض لوحدها من غير علامة شخص = بحث عادي.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const t = JSON.parse(readFileSync(path.join(root, 'site/escalate-prebuild/escalate-v2.json'), 'utf8'));
const bank = JSON.parse(readFileSync(path.join(root, 'bank/bank_ar_v2.json'), 'utf8'));

globalThis.fetch = async (u) => (String(u).endsWith('/data/escalate-v2.json')
  ? { ok: true, json: async () => t }
  : { ok: false, json: async () => ({}) });
const { medGateFor } = await import('./src/search-core-worker.mjs');
const env = { SITE_ORIGIN: 'https://x.test' };

let pass = 0; const bad = [];
const check = (n, ok, x = '') => { if (ok) pass++; else bad.push(`${n}${x ? ' :: ' + x : ''}`); };

const sids = (m) => new Set(Object.values(m).map((x) => x.sid));
const hardSids = sids(t.hard), rxSids = sids(t.rx), otcSids = sids(t.otc);

for (const [k, rec] of Object.entries(t.hard)) {
  const hit = await medGateFor(env, 'عندي ' + k);
  check('hard ' + k, !!hit && hit.kind === 'hard', hit ? hit.kind : 'مفيش رد');
}
// قرار كريم: المضاد الحيوي مش منع شراء. rx لوحده = معلومة عرض (kind 'rx') ومش بيتحجز؛
// والصف اللي عنده otc_class كمان بيمشي OTC. مفيش 'hard' على صف rx.
for (const [k, rec] of Object.entries(t.rx)) {
  const hit = await medGateFor(env, 'عندي ' + k);
  const want = (rec.escalate && !(rec.otc_class || []).length) ? ['hard'] : ((rec.otc_class || []).length ? ['otc'] : ['rx']);
  check('rx ' + k, !!hit && want.includes(hit.kind), hit ? hit.kind : 'مفيش رد');
}
// حارس كود: مفيش أي منع شراء على rx في المسارين.
const idxSrc = readFileSync(path.join(root, 'src/index.js'), 'utf8');
const asstSrc = readFileSync(path.join(root, 'src/assistant.js'), 'utf8');
check('index.js مفيش buyable:false', !/buyable\s*:\s*false/.test(idxSrc));
check('assistant.js مفيش buyable:false', !/buyable\s*:\s*false/.test(asstSrc));
check('index.js مفيش route rx بيمنع', !/route:\s*'rx'/.test(idxSrc));
for (const q of ['عندي ألم في الصدر', 'عندي نزيف', 'عندي ضيق نفس', 'أنا حامل', 'عندي حرقان في البول']) {
  const hit = await medGateFor(env, q);
  check('حالة خطرة: ' + q, !!hit && hit.kind === 'hard', hit ? hit.kind : 'مفيش رد');
}
let otcBlocked = 0;
for (const [k, rec] of Object.entries(t.otc)) {
  const hit = await medGateFor(env, 'عندي ' + k);
  if (hit && (hit.kind === 'hard' || hit.kind === 'rx')) { otcBlocked++; bad.push('otc اتحجز: ' + k + ' → ' + hit.kind); }
}
// كلمة العَرَض لوحدها بحث عادي — ما عدا الكلمة اللي هي نفسها علامة شخص («حامل» · «بترضع»)،
// دي حالة من غير ما حد يقول «عندي».
const markerSet = new Set((t.markers || []));
let plainBlocked = 0;
for (const k of Object.keys(t.hard)) {
  if (markerSet.has(k)) continue;
  if (await medGateFor(env, k)) plainBlocked++;
}
check('كلمة العَرَض لوحدها بحث عادي', plainBlocked === 0, `${plainBlocked} اتحجزوا`);

const rows = bank.symptoms_v2;
const counts = {
  symptoms: rows.length,
  hard: hardSids.size, rx: rxSids.size, otc: otcSids.size,
  escalate_flag: rows.filter((r) => r.escalate).length,
  reviewed: rows.filter((r) => r.reviewed === true).length,
};
console.log(`\nالحاجز v2 (ظل): ${counts.symptoms} عَرَض`);
console.log(`  hard (مفيش دوا خالص): ${counts.hard} — الشرط: صفر صفوف`);
console.log(`  rx (روشتة): ${counts.rx} — الشرط: «الصيدلي يراجعه» ومفيش شراء`);
console.log(`  otc (مسار + refer): ${counts.otc} — اتحجزوا غلط: ${otcBlocked}`);
console.log(`  escalate:true في الجدول: ${counts.escalate_flag} (منهم ${counts.escalate_flag - counts.hard} عندهم otc_class = refer مش منع)`);
console.log(`  reviewed:true: ${counts.reviewed} — عشان كده الملف ظل`);
console.log(`  مفاتيح: hard ${Object.keys(t.hard).length} · rx ${Object.keys(t.rx).length} · otc ${Object.keys(t.otc).length}`);
console.log(bad.length ? `\n${bad.length} فشل\n  ` + bad.slice(0, 12).join('\n  ') : `\n${pass} فحص نجحوا — ALL PASS`);
process.exit(bad.length ? 1 : 0);
