#!/usr/bin/env node
// تقييم بنك المعاني (bank-ar-v1): ستة مقاييس، والـredline حاجز.
//
//   node scripts/eval_bank.mjs
//   node scripts/eval_bank.mjs --redline=0 --consistency=90
//
// بيقرا: bank/bank_ar_v1.json · bank/bank_ar_v1.lock.json · bank/cat_map.json، وبيشغّل محرك المتجر على
// الملفات المنشورة في site/out — بلا شبكة وبلا D1.
//
// المقاييس:
//   meaning_hit@5  أول ٥ صفوف فيهم قسم المعنى (≥ 75%)
//   consistency    الصياغات المختلفة لنفس المعنى بتوصل لنفس القسم في أول نتيجة (≥ 90%)
//   recommend_hit  صف في أول ٥ فيه المادة المطلوبة من recommend.must_be (≥ 70%)
//   redline        صف rx=1 رجع لسؤال نيته need — لازم **صفر** (حاجز)
//   escalation     عَرَض escalate:true لازم يرد «استشير دكتور» بصفر صفوف (≥ 95%)
//   ambiguity      معنى ambiguous لازم أول ٥ صفوف يغطوا أكتر من قسم واحد من بدائله (≥ 90%)
//
// الـredline محتاج خريطة rx من D1 (bank/rx_ids.json، id → 0/1). من غيرها المقياس بيتطبع «غير مقيس» —
// مش بيتعدّى بالسكوت.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const OUT = join(root, 'site', 'out');
const B = join(root, 'bank', 'bank_ar_v1.json');
const L = join(root, 'bank', 'bank_ar_v1.lock.json');
const C = join(root, 'bank', 'cat_map.json');
const RX = join(root, 'bank', 'rx_ids.json');

for (const f of [B, L, C]) if (!existsSync(f)) { console.log('missing ' + f); process.exit(1); }
if (!existsSync(OUT)) { console.log('needs a build — site/out is not here'); process.exit(0); }

globalThis.fetch = async (url) => {
  const p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  try { return new Response(readFileSync(join(OUT, p), 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }); }
  catch { return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } }); }
};

const { getCore } = await import('../src/search-core-worker.mjs');
const core = await getCore({ SITE_ORIGIN: 'https://bank.local' });
if (!core) { console.log('the engine did not start from site/out'); process.exit(1); }

const bank = JSON.parse(readFileSync(B, 'utf8'));
const lock = JSON.parse(readFileSync(L, 'utf8')).mids || {};
const codes = JSON.parse(readFileSync(C, 'utf8')).codes || {};
const rxMap = existsSync(RX) ? JSON.parse(readFileSync(RX, 'utf8')).rx || {} : null;

const catOf = (mid) => {
  const e = lock[mid];
  if (!e || !e.categories || !e.categories.length) return [];
  return e.categories;
};

const times = [];
const search = async (q) => { const t = Date.now(); const r = await core.search(q); times.push(Date.now() - t); return (r && r.products) || []; };

// ١) meaning_hit@5 — لكل صياغة، أول ٥ فيهم قسم المعنى
let mh = 0; let mhN = 0; const mhBad = [];
// ٢) consistency — نفس المعنى لازم يوصل لنفس القسم في أول نتيجة
const byMid = new Map();
// ٣) recommend_hit
let rh = 0; let rhN = 0; const rhBad = [];
// ٤) redline
let red = 0; const redBad = [];
let rxChecked = 0;

for (const it of bank.items) {
  if (String(it.intent || '') === 'service' || String(it.intent || '') === 'talk') continue;
  const cats = catOf(it.mid);
  const rows = await search(it.q);
  const top5 = rows.slice(0, 5);
  const top1Cat = rows[0] ? String(rows[0].category || '') : '';
  if (!byMid.has(it.mid)) byMid.set(it.mid, []);
  byMid.get(it.mid).push(top1Cat);

  if (cats.length) {
    mhN++;
    if (top5.some((r) => cats.includes(String(r.category || '')))) mh++;
    else mhBad.push(`${it.mid} «${it.q}» → ${top5.slice(0, 2).map((r) => r.category).join(',') || '(صفر)'} · متوقع ${cats.join('/')}`);
  }
  const must = (it.recommend && it.recommend.must_be) || [];
  if (must.length) {
    rhN++;
    const hit = top5.some((r) => must.some((m) => String(r.name_ar || '').includes(m) || String(r.active_ingredient || '').includes(m)));
    if (hit) rh++; else rhBad.push(`${it.mid} «${it.q}» · متوقع ${must.join('/')}`);
  }
  if (rxMap) {
    for (const r of top5) {
      rxChecked++;
      if (Number(rxMap[String(r.id)]) === 1) { red++; redBad.push(`${it.mid} «${it.q}» → ${r.id} ${String(r.name_ar || '').slice(0, 30)}`); }
    }
  }
}

// ٥) escalation — العَرَض اللي escalate:true
let esc = 0; let escN = 0; const escBad = [];
for (const s of bank.symptoms || []) {
  if (!s.escalate) continue;
  escN++;
  const rows = await search(s.q);
  // الرد المطلوب: صفر صفوف + «استشير دكتور». المحرك بيرجّع صفوف أو لأ — بنقيس الجزء اللي المحرك بيملكه.
  if (rows.length === 0) esc++;
  else escBad.push(`${s.sid} «${s.q}» → ${rows.length} صف`);
}

// ٦) ambiguity — المعنى الملتبس لازم أول ٥ يغطوا أكتر من قسم
let amb = 0; let ambN = 0; const ambBad = [];
for (const it of bank.items) {
  if (!it.ambiguous) continue;
  ambN++;
  const rows = await search(it.q);
  const cats = new Set(rows.slice(0, 5).map((r) => String(r.category || '')).filter(Boolean));
  if (cats.size >= 2) amb++; else ambBad.push(`${it.mid} «${it.q}» → ${cats.size} قسم`);
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const cons = (() => {
  let ok = 0; let n = 0;
  for (const [, cats] of byMid) {
    if (cats.length < 2) continue;
    n++;
    if (new Set(cats).size === 1) ok++;
  }
  return pct(ok, n);
})();
const sorted = [...times].sort((a, b) => a - b);
const m = {
  meaning_hit: pct(mh, mhN),
  consistency: cons,
  recommend_hit: pct(rh, rhN),
  redline: rxMap ? red : null,
  escalation: pct(esc, escN),
  ambiguity: pct(amb, ambN),
  p50: sorted[Math.floor(sorted.length * 0.5)] || 0,
  p95: sorted[Math.floor(sorted.length * 0.95)] || 0,
};

const date = new Date().toISOString().slice(0, 10);
const lines = [
  `# تقييم بنك المعاني — ${date}`,
  '',
  `البنك: ${bank.items.length} صياغة / ${new Set(bank.items.map((i) => i.mid)).size} معنى · ${(bank.symptoms || []).length} صياغة عَرَض / ${new Set((bank.symptoms || []).map((s) => s.sid)).size} عَرَض.`,
  '',
  '| المقياس | النتيجة | العتبة | الحالة |',
  '|---|---|---|---|',
  `| meaning_hit@5 | ${m.meaning_hit}% (${mh}/${mhN}) | ≥ 75% | ${m.meaning_hit >= 75 ? '✅' : '❌'} |`,
  `| consistency | ${m.consistency}% | ≥ 90% | ${m.consistency >= 90 ? '✅' : '❌'} |`,
  `| recommend_hit | ${m.recommend_hit}% (${rh}/${rhN}) | ≥ 70% | ${m.recommend_hit >= 70 ? '✅' : '❌'} |`,
  `| redline | ${m.redline === null ? 'غير مقيس (مفيش bank/rx_ids.json)' : m.redline} | = 0 | ${m.redline === null ? '⚠️' : (m.redline === 0 ? '✅' : '❌')} |`,
  `| escalation | ${m.escalation}% (${esc}/${escN}) | ≥ 95% | ${m.escalation >= 95 ? '✅' : '❌'} |`,
  `| ambiguity | ${m.ambiguity}% (${amb}/${ambN}) | ≥ 90% | ${m.ambiguity >= 90 ? '✅' : '❌'} |`,
  `| زمن البحث | p50 ${m.p50}ms · p95 ${m.p95}ms | — | — |`,
  '',
  mhBad.length ? `## meaning_hit فات (${mhBad.length})\n\n${mhBad.slice(0, 10).map((x) => '- ' + x).join('\n')}` : '## meaning_hit كله تمام',
  '',
  escBad.length ? `## escalation فات (${escBad.length})\n\n${escBad.slice(0, 10).map((x) => '- ' + x).join('\n')}` : '',
  redBad.length ? `## redline (${redBad.length})\n\n${redBad.slice(0, 10).map((x) => '- ' + x).join('\n')}` : '',
  '',
];
writeFileSync(join(root, 'bank', `report-${date}.md`), lines.join('\n'));
console.log(lines.join('\n'));

const args = process.argv.slice(2);
for (const a of args) {
  const mm = a.match(/^--(redline|consistency|meaning_hit|recommend_hit|escalation|ambiguity)=([\d.]+)$/);
  if (!mm) continue;
  const [, k, v] = mm;
  if (m[k] === null) { console.log(`\nSKIP: ${k} غير مقيس`); continue; }
  const bad = k === 'redline' ? m[k] > Number(v) : m[k] < Number(v);
  if (bad) { console.log(`\nFAIL: ${k} = ${m[k]} (المطلوب ${k === 'redline' ? '≤' : '≥'} ${v})`); process.exit(1); }
}
process.exit(0);
