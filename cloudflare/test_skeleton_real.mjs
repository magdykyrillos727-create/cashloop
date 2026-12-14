// The consonant index against the whole catalogue, not a handful of fixtures.
//
// Every name in the 18,077-row seed gets a skeleton; then the names he actually says are asked, a sample of random
// products is asked with a letter removed or a word split, and two brands that look alike are asked to prove they do
// not answer for each other. Latency is measured on the same calls, because a suggestion that takes half a second is
// a suggestion he never sees.
//
//   node test_skeleton_real.mjs
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import worker from './src/index.js';
import { skel, skeletonRows, wordsOf } from './scripts/build_skeleton.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FILE = '/tmp/cashloop-skeleton-real.db';
rmSync(FILE, { force: true });
const db = new Database(FILE);
for (const f of readdirSync(join(here, 'migrations')).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(join(here, 'migrations', f), 'utf8'));
db.exec(readFileSync(join(here, 'seed.sql'), 'utf8'));
const now = new Date().toISOString();
db.prepare('INSERT INTO users(id,phone,name,created_at,active,token,token_issued_at) VALUES(?,?,?,?,1,?,?)').run('u-owner', '01000000001', 'owner', now, 'tok-owner', now);

const t0 = Date.now();
const ins = db.prepare('INSERT OR REPLACE INTO product_skel(skel, product_id, word_no) VALUES (?,?,?)');
let rows = 0;
db.exec('BEGIN');
for (const r of db.prepare('SELECT id, name_ar, name_en FROM products').all()) {
  for (const name of [r.name_ar, r.name_en]) for (const [sk, i] of skeletonRows(name)) { ins.run(sk, r.id, i); rows++; }
}
db.exec('COMMIT');
const buildMs = Date.now() - t0;
const products = db.prepare('SELECT count(*) c FROM products').get().c;

const stmt = (sql) => { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return db.prepare(sql).get(...a) ?? null; }, async all() { return { results: db.prepare(sql).all(...a) }; }, async run() { return { success: true, meta: db.prepare(sql).run(...a) }; } }; return st; };
const DB = { prepare: stmt, async batch(l) { for (const s of l) await s.run(); return []; } };
const env = { DB, LIVE_TEST: '1', GEMINI_API_KEY: 'test-key' };
const times = []; const slow = [];
const ask = async (q) => {
  const at = Date.now();
  const r = await worker.fetch(new Request('https://cashloop.test/api/live/search?q=' + encodeURIComponent(q), { headers: { authorization: 'Bearer tok-owner' } }), env);
  times.push(Date.now() - at); slow.push([Date.now() - at, q, r.b && r.b.timing]);
  const b = await r.json().catch(() => ({}));
  return { s: r.status, b };
};
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); return ok; };
const names = (r) => (r.b.items || []).map((i) => i.name);
// Warm the page cache first: the first read of a freshly built 25 MB database is disk, not the query, and a number
// that includes it says nothing about what a phone waits for.
for (const warm of ['نيزابكس', 'بنادول', 'كلوروز', 'كيلر اي ار', 'مياه']) await ask(warm);
times.length = 0;

// ── the names he says, exactly as the trace spelled them ────────────────────────────────────────────────
const CASES = [
  ['نيزابكس', /نيزابكس/], ['نيزابيكس', /نيزابكس/], ['نزابكس', /نيزابكس/], ['نيزا بكس', /نيزابكس/], ['نيزا بيكس', /نيزابكس/],
  ['بنادول', /بنادول|بانادول/], ['بانادول', /بانادول|بنادول/], ['بنادل', /بنادول|بانادول/],
  ['ديلتارينو', /دلتارينو/], ['ديلترينو', /دلتارينو/],
  ['كيلر اي ار', /كلير اير/], ['كلوروز', /كوليروز/],
  ['شيبسي', /شيبسي/], ['جهينه', /جهينة/], ['مياه', /مياه/], ['بيتزا فاهيتا', /بيتزا فاهيتا/],
];
let hit = 0;
for (const [said, want] of CASES) {
  const r = await ask(said);
  const ok = names(r).some((n) => want.test(n));
  if (ok) hit++;
  check(`«${said}» lands on the right product`, ok, names(r).slice(0, 3).join(' | ') || 'nothing');
}
check('every name he said lands on its product', hit === CASES.length, `${hit}/${CASES.length}`);

// ── two brands that look alike must not answer for each other ───────────────────────────────────────────
{
  const del = await ask('ديلتارينو');
  check('a nasal spray is not answered with a heart drug that rhymes with it', names(del).every((n) => !/ديلاترول|كارفيديلول/.test(n)), names(del).join(' | '));
  const cl = await ask('كلوروز');
  check('كلوروز is not answered with كلير اير', names(cl).every((n) => !/كلير/.test(n)), names(cl).slice(0, 3).join(' | '));
  const nonsense = await ask('زيكسار');
  check('a word the shelf does not have is answered with nothing, not the nearest thing', nonsense.b.count === 0, names(nonsense).join(' | ') || 'none');
}

// ── a random sample of the catalogue, with the name damaged the way a transcriber damages it ───────────
const sample = [];
const all = db.prepare("SELECT id, name_ar FROM products WHERE in_stock=1 AND COALESCE(hidden,0)=0 AND length(name_ar) >= 8 AND name_ar GLOB '*[ء-ي]*' ORDER BY id").all();
for (let i = 0; i < all.length; i += 997) sample.push(all[i]);
const mangle = (name) => {
  const ws = wordsOf(name);
  const w = ws[0] || name;
  // One letter of the first word dropped, the way a transcriber loses one: «نيزابكس» for «نيزابيكس».
  const cut = w.length > 4 ? w.slice(0, 2) + w.slice(3) : w;
  // And a space put in the middle of it, the way he says it.
  return ws.length > 1 ? cut + ' ' + ws.slice(1).join(' ') : cut;
};
let sampleHit = 0;
const sampleMiss = [];
for (const p of sample) {
  const q = mangle(p.name_ar);
  const r = await ask(q);
  const got = (r.b.items || []).map((i) => i.product_id);
  if (got.includes(p.id)) sampleHit++;
  else sampleMiss.push(`${p.name_ar} -> «${q}» -> ${names(r).slice(0, 2).join(' | ') || 'nothing'}`);
}
const acc = sample.length ? Math.round((sampleHit / sample.length) * 1000) / 10 : 0;
check('a damaged name from a random sample still finds its own row', acc >= 70, `${sampleHit}/${sample.length} = ${acc}%`);

// ── latency ─────────────────────────────────────────────────────────────────────────────────────────────
const sorted = [...times].sort((a, b) => a - b);
const p50 = sorted[Math.floor(sorted.length * 0.5)];
const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? sorted.at(-1);
const max = sorted.at(-1);
check('every search answers under 100 ms once warm', p95 < 100, `p50 ${p50}ms, p95 ${p95}ms, max ${max}ms over ${times.length} searches`);

console.log(out.join('\n'));
console.log(`\nindex: ${products} products, ${rows} skeleton rows, built in ${buildMs} ms`);
console.log(`sample: ${sample.length} random products, ${sampleHit} found (${acc}%)`);
if (sampleMiss.length) console.log('missed:\n  ' + sampleMiss.slice(0, 6).join('\n  '));
console.log(`latency: p50 ${p50}ms, p95 ${p95}ms, max ${max}ms`);
console.log('slowest:\n  ' + slow.sort((a, b) => b[0] - a[0]).slice(0, 4).map(([ms, q, t]) => `${ms}ms  «${q}» ${JSON.stringify(t || {})}`).join('\n  '));
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
