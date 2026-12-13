// node report.mjs  -> prints a before/after table from out/*.orig.json and out/*.patched.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'out');
const load = (n, t) => { const f = path.join(dir, `${n}.${t}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const names = [...new Set(fs.readdirSync(dir).map((f) => f.split('.')[0]).filter((n) => /^t\d/.test(n) && !/fails|wrongdose/.test(n)))].sort();
let rows = ['| test | before | after |', '|---|---|---|'];
for (const n of names) {
  const a = load(n, 'orig'), b = load(n, 'patched');
  const f = (d) => (d ? `${d.total - d.failed - (d.advisory || 0)}/${d.total} pass${d.failed ? `, ${d.failed} FAIL` : ''}${d.advisory ? `, ${d.advisory} advisory` : ''}` : '-');
  rows.push(`| ${n} | ${f(a)} | ${f(b)} |`);
}
console.log(rows.join('\n'));
const a = load('t2_forms', 'orig'), b = load('t2_forms', 'patched');
if (a && b) {
  console.log('\nBig battery (1,200 products x 5 phrasings, price-on-request rows excluded, full-scan budget spent):');
  console.log('| phrasing | before top-6 | after top-6 |\n|---|---|---|');
  for (const f of ['full', 'voice', 'lazy', 'digits', 'en']) {
    const k = Object.keys(a.metrics).find((x) => x.startsWith(f + ': '));
    console.log(`| ${f} | ${a.metrics[k]}% | ${b.metrics[k]}% |`);
  }
}
