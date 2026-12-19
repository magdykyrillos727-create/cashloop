// سطر القسم في المساعد: بيظهر في غير الصيدلية حتى لو الرف لقى نتايج، ومبيظهرش في الصيدلية.
//
//   node cloudflare/test_sem_section.mjs
//
// البيانات المنشورة (site/out) هي اللي المحرك بيقراها، فالمحرك بيرد على الكتالوج الحقيقي. الصيدلية بتتحدد
// من قطاع الصفوف في D1، ولو مش موجودة هناك من الملفات المنشورة.
import { readdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, 'site', 'out');
if (!existsSync(join(OUT, 'static-api.js'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}
globalThis.fetch = async (url) => {
  const p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  try {
    const body = readFileSync(join(OUT, p), 'utf8');
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
  } catch { return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } }); }
};

const FILE = '/tmp/cashloop-sem-section-test.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) {
  db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
}
const stmt = (sql) => {
  let a = [];
  const st = {
    bind(...x) { a = x; return st; },
    async first() { return db.prepare(sql).get(...a) ?? null; },
    async all() { return { results: db.prepare(sql).all(...a) }; },
    async run() { return { success: true, meta: db.prepare(sql).run(...a) }; },
  };
  return st;
};
const env = { DB: { prepare: stmt }, SEARCH_CORE: '1', SITE_ORIGIN: 'https://cashloop.test' };
const ask = async (q) => {
  const res = await worker.fetch(new Request('https://cashloop.test/api/assistant/voice', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: q }),
  }), env);
  return res.json().catch(() => ({}));
};

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// ١) بقالة: «مشروب ساقع» → سطر القسم، والصفوف تفضل صفوف الرف
const cold = await ask('مشروب ساقع');
const coldText = String(cold.answer || '');
check('سطر القسم ظاهر لمشروب ساقع', coldText.includes('القسم: مشروبات غازية'), coldText.slice(0, 70));
check('وسطر واحد بالكتير', (coldText.match(/القسم:/g) || []).length <= 1);
check('والقسم على الرد نفسه', cold.semantic_section === 'مشروبات غازية' && (cold.semantic_ids || []).length === 20, `${cold.semantic_section} · ${(cold.semantic_ids || []).length}`);
check('والرد ما زادش سطر زيادة', coldText.split('. ').length <= 6, coldText.slice(0, 60));
check('ومفيش صفوف قسم متكررة على الشاشة', !(cold.items || []).some((i) => i.section), (cold.items || []).length + ' صف');

// ٢) صيدلية: «حاجة للصداع» → مفيش سطر ومفيش صفوف من الجدول
const head = await ask('حاجة للصداع');
const headText = String(head.answer || '');
check('مفيش سطر قسم في الصيدلية', !headText.includes('القسم:'), headText.slice(0, 70));
check('ومفيش semantic_section على الرد', !head.semantic_section, JSON.stringify(head.semantic_section));

// ٣) «حاجة للعيش»: قسم خبز، وسطر واحد زيادة على الرد
const bread = await ask('حاجة للعيش');
const breadText = String(bread.answer || '');
check('حاجة للعيش بتقول القسم', breadText.includes('القسم: خبز'), breadText.slice(0, 70));

console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
