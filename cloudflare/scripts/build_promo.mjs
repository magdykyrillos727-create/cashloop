// The promotion block, split the way the key index is split: /data/promo/<hex>.json by the first letter of the
// folded variant, so a question reads one or two shards and not a 9 MB table.
//
// The table itself (data/catalogue_variants.json, 181,641 spellings) is the search agent's file and it stays in the
// repository as the reference. What ships is only what the search can use: a spelling the key index does not know,
// that appears in at most 20 product names, and that is within two edits of the brand it maps to. That filter is
// the one that was measured (761 top1 530 · 400 356/373 · 300 187/210 · «كليرار» 20/20), so it is copied here
// unchanged - including the fold, which is the generator's own and not this script's to improve.
//
//   node scripts/build_promo.mjs --variants ../data/catalogue_variants.json \
//        --data ../site/out/data --out ../site/out/data/promo
//
// A shard is {"v":{<folded spelling>:<brand>},"b":{<brand>:[ids]}}: the second map resolves a brand to its rows
// once instead of repeating the ids on every spelling. A shard that is not there is not an error - the bundle's
// promoFor catches any failure and reads it as nothing.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
};
const HERE = path.dirname(new URL(import.meta.url).pathname);
const VARIANTS = path.resolve(arg('variants', path.join(HERE, '..', '..', 'data', 'catalogue_variants.json')));
const DATA = path.resolve(arg('data', path.join(HERE, '..', 'site', 'out', 'data')));
const OUT = path.resolve(arg('out', path.join(DATA, 'promo')));

const fold = w => String(w || '')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
  .replace(/[چگ]/g, 'ج').replace(/ق/g, 'ك').replace(/ط/g, 'ت').replace(/ث/g, 'س').replace(/[ذظض]/g, 'ز');

if (!fs.existsSync(VARIANTS)) { console.error('ملف الصيغ مش موجود: ' + VARIANTS); process.exit(1); }
const v = JSON.parse(fs.readFileSync(VARIANTS, 'utf8'));
const pk = JSON.parse(fs.readFileSync(path.join(DATA, 'pk_v.json'), 'utf8'));
const rows = JSON.parse(fs.readFileSync(path.join(DATA, 'r.json'), 'utf8'));
// How many product names carry each word: a spelling that appears everywhere is a word, not a misspelling.
const wc = new Map();
for (const id in rows) { for (const w of new Set(String(rows[id][0] || '').split(/\s+/))) if (w) wc.set(w, (wc.get(w) || 0) + 1); }
const ed = (a, b, maxD) => {
  if (Math.abs(a.length - b.length) > maxD) return maxD + 1;
  let prev = []; for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let best = cur[0];
    for (let j = 1; j <= b.length; j++) { const c = a[i - 1] === b[j - 1] ? 0 : 1; cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c); if (cur[j] < best) best = cur[j]; }
    if (best > maxD) return maxD + 1;
    prev = cur;
  }
  return prev[b.length];
};
const shards = new Map(); let kept = 0, dropped = 0;
for (const key in v.variants) {
  const brand = v.variants[key]; const b0 = brand.split(' ')[0];
  const f = fold(key);
  if (pk[f]) continue;
  if ((wc.get(key) || 0) > 20) { dropped++; continue; }
  if (Math.min(ed(key, b0, 2), ed(key, brand, 2)) > 2) { dropped++; continue; }
  if (!f) continue;
  const h = f.codePointAt(0).toString(16);
  if (!shards.has(h)) shards.set(h, { v: {}, b: {} });
  const sh = shards.get(h);
  if (!sh.b[brand]) sh.b[brand] = v.brands[brand] || [];
  sh.v[f] = brand; kept++;
}
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
let raw = 0, gz = 0; const list = [];
for (const [h, sh] of [...shards].sort()) {
  const s = JSON.stringify(sh); fs.writeFileSync(path.join(OUT, h + '.json'), s);
  const r = Buffer.byteLength(s), g = zlib.gzipSync(s).length; raw += r; gz += g;
  list.push({ file: h + '.json', raw: r, gz: g, variants: Object.keys(sh.v).length, brands: Object.keys(sh.b).length });
}
list.sort((a, b) => b.raw - a.raw);
console.log('promo: %d shards, %d spellings kept, %d dropped, %d KB raw / %d KB gz',
  list.length, kept, dropped, Math.round(raw / 1024), Math.round(gz / 1024));
console.log('  largest: ' + list.slice(0, 3).map(x => `${x.file} ${Math.round(x.raw / 1024)}KB/${Math.round(x.gz / 1024)}gz ${x.variants}v`).join(' | '));
