#!/usr/bin/env node
// فحوصات السيرفر الستة — بالترتيب الإلزامي. أي فحص يفشل بيوقف اللي بعده.
// مفيش أي كتابة: قراءة فقط. التشغيل: node scripts/server_checks.mjs [--from=1]
//   1) الـtokenizer المنشور هو نفسه اللي اتقاس عليه محليًا
//   2) name_search = تطبيع name_ar (على صنف معروف)
//   3) MATCH على استعلام عربي فيه رموز (؟ - " %) من غير syntax error
//   4) عدد صفوف الفهرس = عدد الأصناف المتاحة فعليًا
//   5) جملة ٥ بنود بعد تسخين ٣٠: cpuTime و rows_read من wrangler tail
//   6) الـ١٢٠ سؤال على اللايف، مقارنة سؤال بسؤال (تشغيل live_arm.mjs)
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';

const DB = 'cashloop';
const WRANGLER = ['npx', 'wrangler@3.114.0'];
const FROM = Number((process.argv.find((a) => a.startsWith('--from=')) || '').split('=')[1] || 1);
const out = [];
let failed = null;

function d1(sql) {
  let r;
  try {
    r = execFileSync(WRANGLER[0], [...WRANGLER.slice(1), 'd1', 'execute', DB, '--remote', '--json', '--command', sql],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });
  } catch (e) {
    // wrangler بيطبع خطأ الـAPI على stdout مش stderr — الاتنين لازم يتقرأوا.
    const msg = String((e && (String(e.stdout || '') + String(e.stderr || '') + String(e.message || ''))) || e);
    // الحصة اليومية: مفيش فحص قبل ٠٠:٠٠ UTC. الفحص بيتأجل، مش بيفشل.
    if (/exceeded D1's free tier|row read limit|code: 7500/i.test(msg)) {
      console.log('⏳ الحصة اليومية لـD1 خلصت — الفحوصات بتتأجل لـ٠٠:٠٠ UTC (٢:٠٠ ص القاهرة). مفيش فحص اتنفّذ.');
      process.exit(2);
    }
    throw e;
  }
  const j = JSON.parse(r);
  return (Array.isArray(j) ? j[0] : j).results || [];
}
const norm = (x) => String(x || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/gu, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
function check(n, title, ok, detail) {
  out.push({ n, title, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}) ${title}${detail ? ' — ' + detail : ''}`);
  if (!ok) failed = n;
}

if (FROM <= 1 && !failed) {
  const rows = d1("SELECT sql FROM sqlite_master WHERE name='products_fts'");
  const sql = String((rows[0] && rows[0].sql) || '');
  const ok = /fts5/i.test(sql) && /unicode61/i.test(sql) && /remove_diacritics\s+2/i.test(sql) && /name_search/.test(sql);
  check(1, 'الـtokenizer المنشور = unicode61 remove_diacritics 2 على name_search', ok, sql.slice(0, 120) || 'no products_fts');
  if (!ok) console.log('  ⚠️ لو الفحص ده فشل: رقم ٨٨.٢٪ لاغي.');
}
if (FROM <= 2 && !failed) {
  const rows = d1("SELECT id, name_ar, name_search FROM products WHERE name_search IS NOT NULL ORDER BY id LIMIT 5");
  const bad = rows.filter((r) => norm(r.name_ar) !== String(r.name_search || '').slice(0, norm(r.name_ar).length));
  check(2, 'name_search مطابق لتطبيع name_ar', rows.length > 0 && bad.length === 0,
    bad.length ? `أول اختلاف: ${JSON.stringify(bad[0]).slice(0, 160)}` : `${rows.length} صفوف متطابقة`);
}
if (FROM <= 3 && !failed) {
  const q = '"بنادول"* AND "500"*';
  let ok = true, detail = '';
  try {
    const rows = d1(`SELECT count(*) c FROM products_fts WHERE products_fts MATCH '${q.replace(/'/g, "''")}'`);
    detail = `${rows[0] && rows[0].c} صف`;
  } catch (e) { ok = false; detail = String(e.message || e).slice(0, 160); }
  // الرموز: كل توكن ملفوف في "..." قبل الـMATCH
  let ok2 = true;
  try { d1(`SELECT count(*) c FROM products_fts WHERE products_fts MATCH '"0.9%"* AND "5"*'`); } catch (e) { ok2 = false; detail += ' | رمز: ' + String(e.message || e).slice(0, 80); }
  check(3, 'MATCH عربي وأرقام ورموز من غير syntax error', ok && ok2, detail);
}
if (FROM <= 4 && !failed) {
  const a = d1('SELECT count(*) c FROM products_fts')[0].c;
  const b = d1('SELECT count(*) c FROM products WHERE in_stock=1 AND price_cents>0')[0].c;
  const diff = Math.abs(Number(a) - Number(b));
  check(4, 'عدد صفوف الفهرس ≈ الأصناف المتاحة', diff <= Math.max(50, Number(b) * 0.02),
    `fts=${a} · متاح=${b} · فرق=${diff}`);
}
if (FROM <= 5 && !failed) {
  console.log('  (٥) محتاج تشغيل wrangler tail + ٥٠ طلب — شغّله بأمر منفصل:');
  console.log('      npx wrangler@3.114.0 tail cashloop-api-staging --format json > /tmp/tail.json &');
  console.log('      BASE=https://cashloop-api-staging.cashloop.workers.dev N_Q=30 node live_arm.mjs   # تسخين');
  console.log('      BASE=https://cashloop-api-staging.cashloop.workers.dev N_Q=20 node live_arm.mjs   # القياس');
  out.push({ n: 5, title: 'cpuTime/rows_read (يدوي)', ok: null, detail: 'انظر الأمر فوق' });
}
if (FROM <= 6 && !failed) {
  console.log('  (٦) الـ١٢٠ سؤال على اللايف: BASE=... N_Q=120 node live_arm.mjs > /tmp/live120.json');
  console.log('      وبعدها قارن سؤال بسؤال مع /tmp/arm_final.json (محلي).');
  out.push({ n: 6, title: 'الـ١٢٠ على اللايف (يدوي)', ok: null, detail: 'انظر الأمر فوق' });
}
fs.writeFileSync('/tmp/server_checks.json', JSON.stringify({ at: new Date().toISOString(), failed, out }, null, 2));
console.log(failed ? `\n⛔ وقف عند الفحص ${failed} — متنشرش.` : '\n✅ ١-٤ عدّوا. كمّل ٥ و٦ بالأوامر فوق.');
process.exit(failed ? 1 : 0);
