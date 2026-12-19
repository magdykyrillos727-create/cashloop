// المقاسات المعروضة في التطبيق = المقاسات في المنيو بالحرف، صنف صنف.
//
// القاعدة اللي كيرلس حددها: «المنيو لازم يبقى زيه بالظبط، مش هنجود احنا». يعني مفيش إضافة مقاس المنيو مش فيه،
// ومفيش تحويل S/M/L لعربي، ومفيش صنف مقاسه في المنيو ومش باين في التطبيق. الفحص ده بيقارن اللي البناء نشره
// (site/out/data/p/*.json — اللي الصفحة والمساعد بيقروا منه) بالمنيوهات في data/menus/، صنف صنف.
//
// الأسماء في الداتا مسبوقة بقسم المنيو (بيتزا/باستا) لأن نفس الاسم موجود في قسمين: «شاورما فراخ» سندوتش
// و«بيتزا شاورما فراخ» بيتزا. المقارنة هنا بتاخد القسم مع الاسم، وما بتستخدمش نفس الصف مرتين.
//
//   node cloudflare/test_menu_sizes.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// حزمة التسليم بتتشحن من غير site/out (مستثنى في .gitignore، وده صح): من غير بناء، الفحص بيقول اللي ناقص
// ويمشي بدل ما يقع. سويت أحمر على حزمة نضيفة بيعلّم الناس يتجاهلوا الأحمر.
if (!existsSync(join(here, 'site', 'out'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}

const repo = join(here, '..');
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// كل الصفوف المنشورة، بمقاساتها، من نفس الملفات اللي التطبيق بيقراها.
const shards = join(here, 'site', 'out', 'data', 'p');
const published = new Map();
for (const f of readdirSync(shards)) {
  const d = JSON.parse(readFileSync(join(shards, f), 'utf8'));
  for (const id of Object.keys(d)) {
    const row = d[id];
    if (!row || typeof row !== 'object' || !row.merchant_id) continue;
    published.set(`${row.merchant_id}:${row.id}`, row);
  }
}
check('the published shards are readable', published.size > 1000, `${published.size} rows`);

// اسم القسم في المنيو → البادئة اللي الداتا بتكتبها في اسم الصنف. الأقسام اللي مش مسبوقة بترجع فاضية.
const PREFIX = { 'كنتاكي بيتزا': 'بيتزا', 'بيتزا': 'بيتزا', 'باستا': 'باستا' };
const MENUS = [
  { file: 'data/menus/zinger.json', merchant: 7, name: 'زينجر' },
  { file: 'data/menus/burger-station.json', merchant: 8, name: 'برجر ستيشن' },
];

// تلات بنود في منيو برجر ستيشن (الوجبات: زنجر · شيش طاووق · كوردن بلو) صفوفها في D1 متعلمة `hidden = 1`،
// فمش على الرف بقرار من صاحب المحل (اتأكد من D1 في ١٩ ديسمبر: 11870 · 11868 · 11864). مش نقص في العرض، ومش
// من حقنا نظهرها. لو حد أظهرها بكرة، بقت بتتقارن زي أي بند تاني والفحص هيمسك مقاساتها.
const HIDDEN_BY_OWNER = new Set(['8|الوجبات|زنجر', '8|الوجبات|شيش طاووق', '8|الوجبات|كوردن بلو']);
const MENU_SIZES = new Map(); // "merchant:rowKey" -> مقاسات المنيو
let matched = 0, mismatched = 0, missing = 0, hiddenOk = 0;
const problems = [];
for (const m of MENUS) {
  const menu = JSON.parse(readFileSync(join(repo, m.file), 'utf8'));
  const rows = [...published.entries()].filter(([k]) => k.startsWith(`${m.merchant}:`)).map(([, v]) => v);
  const byName = new Map();
  for (const r of rows) {
    const n = String(r.name_ar || r.name || '');
    if (!byName.has(n)) byName.set(n, []);
    byName.get(n).push(r);
  }
  const used = new Set();
  for (const section of menu.sections) {
    const prefix = PREFIX[section.name] || '';
    for (const item of section.items) {
      const menuSizes = (item.sizes || []).map(([size]) => String(size).trim());
      const candidates = [...(prefix ? [`${prefix} ${item.name}`] : []), item.name, `بيتزا ${item.name}`, `باستا ${item.name}`, `وجبة ${item.name}`];
      let row = null;
      for (const c of candidates) {
        const list = byName.get(c) || [];
        const free = list.find((r) => !used.has(`${r.merchant_id}:${r.id}`));
        if (free) { row = free; break; }
      }
      if (!row) {
        if (HIDDEN_BY_OWNER.has(`${m.merchant}|${section.name}|${item.name}`)) { hiddenOk++; continue; }
        missing++; problems.push(`مش موجود في التطبيق: ${m.name} · ${section.name} · ${item.name}`); continue;
      }
      used.add(`${row.merchant_id}:${row.id}`);
      const appSizes = (row.variants || []).map((v) => String(v.unit_label || v.size || '').trim()).filter(Boolean);
      MENU_SIZES.set(`${row.merchant_id}:${row.id}`, menuSizes);
      if (appSizes.length === menuSizes.length && appSizes.every((s, i) => s === menuSizes[i])) matched++;
      else { mismatched++; problems.push(`مختلف: ${m.name} · ${item.name} · المنيو [${menuSizes.join(' · ')}] · التطبيق [${appSizes.join(' · ')}]`); }
    }
  }
}
for (const p of problems.slice(0, 12)) out.push(`  · ${p}`);
check('every menu item is on the app shelf', missing === 0, `${missing} missing`);
check('every item shows exactly the sizes the menu writes, letter for letter', mismatched === 0, `${matched} match, ${mismatched} differ`);
check('the three meal rows the owner hid stay off the shelf', hiddenOk === HIDDEN_BY_OWNER.size, `${hiddenOk}/${HIDDEN_BY_OWNER.size} hidden as expected`);
check('the comparison covered both restaurants', matched >= 220, `${matched} items`);

// الخمسة اللي مقاسهم الوحيد حرف: المقاس موجود في الصف المنشور، والمساعد بيكتبه «الحجم X» مش حرف سايب.
const FIVE = ['8:11923', '8:11924', '8:11925', '8:11926', '8:11927'];
const fiveRows = FIVE.map((k) => published.get(k));
check('the five single-size rows are published', fiveRows.every(Boolean), `${fiveRows.filter(Boolean).length}/5`);
check('each of them carries its size in the row the app reads', fiveRows.every((r) => {
  if (!r) return false;
  const sizes = (r.variants || []).map((v) => String(v.unit_label || v.size || '').trim()).filter(Boolean);
  return sizes.length === 1 && /^(?:S|M|L)$/i.test(sizes[0]) && String(r.unit || '').trim() === sizes[0];
}), fiveRows.map((r) => (r ? `${r.name_ar}=${r.unit}` : '—')).join(' · '));

const live = readFileSync(join(here, 'site', 'live.js'), 'utf8');
check('the assistant labels a lone letter as a size', /الحجم \$\{loneSize\}/.test(live) && /loneSize = \/\^\(\?:S\|M\|L/.test(live));
check('and it does not translate the letter', !/['"]صغير['"]\s*:/.test(live) && !/small.*صغير/i.test(live));

const page = readFileSync(join(here, 'site', 'index.html'), 'utf8');
check('the storefront labels the size row', /wordForUnits/.test(page) && /t\('الحجم','Size'\)/.test(page));
check('the product page prints the size it was given', /add\(t\('الحجم','Size'\)/.test(page));

for (const l of out) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
