// كارت العيلة: الزرار لازم يشتغل، والفحص بيدوس عليه فعلًا.
//
// الدرس اللي خلّى الفحص ده موجود: «شوف الأصناف» كان زرار موجود في الـHTML وباين، ومكان بيعمل حاجة — بيعيد نفس
// البحث. فحص إن الزرار موجود مكانش بيمسك حاجة. هنا الفحص بيفتح الصفحة الحقيقية، يدوّر، يدوس «+» جوه كارت العيلة
// بـ puppeteer، وبعدين يقرا السلة ويقارن الصنف والسعر باللي الكارت بيقوله.
//
//   node cloudflare/test_family_add.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';

// البناء المنشور نفسه هو اللي بيتقدم: الباندل بيقرا ملفات /data/ المحلية، فالبحث حقيقي والنتيجة حقيقية.
const here = dirname(fileURLToPath(import.meta.url));
// حزمة التسليم بتتشحن من غير site/out (مستثنى في .gitignore، وده صح): من غير بناء، الفحص بيقول اللي ناقص
// ويمشي بدل ما يقع. سويت أحمر على حزمة نضيفة بيعلّم الناس يتجاهلوا الأحمر.
if (!existsSync(join(here, 'site', 'out'))) {
  console.log('needs a build — skipped: site/out is not here (run: python3 site/build.py && ./site/assemble.sh)');
  process.exit(0);
}
const root = new URL('./site/out/', import.meta.url);
const out = [];
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  try {
    const bytes = readFileSync(new URL(rel, root));
    const ext = rel.slice(rel.lastIndexOf('.'));
    res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
    res.end(bytes);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

let browser;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.doSearch === 'function' && !!document.getElementById('q'), { timeout: 15000 });
  await page.evaluate(() => { const q = document.getElementById('q'); if (q) q.value = 'بنادول'; window.doSearch('بنادول'); });
  await page.waitForFunction(() => document.querySelectorAll('.card.fam .famitem').length > 0, { timeout: 8000 });
  await page.waitForFunction(() => typeof window.famAdd === 'function', { timeout: 4000 });

  const card = await page.evaluate(() => {
    const c = document.querySelector('.card.fam');
    const items = [...c.querySelectorAll('.famitem')].map((i) => ({
      cap: i.querySelector('.famcap')?.textContent.trim() || '',
      price: i.querySelector('.famprice')?.textContent.trim() || '',
      plus: !!i.querySelector('.famplus'),
    }));
    return { title: c.querySelector('.famhd b')?.textContent.trim() || '', sub: c.querySelector('.famhd span')?.textContent.trim() || '', items, seeBtn: !!c.querySelector('button.btn') };
  });
  check('the family card is drawn', card.items.length > 0, `${card.items.length} items`);
  check('it names the family and the range', card.title === 'بنادول' && /أصناف/.test(card.sub), `${card.title} · ${card.sub}`);
  check('every item shows a caption and a price', card.items.every((i) => i.cap && i.price), card.items.map((i) => `${i.cap}=${i.price}`).join(' · '));
  check('every item has its own + button', card.items.every((i) => i.plus));
  check('there is no «see the items» button left', !card.seeBtn);

  // الضغط الحقيقي: على أول «+» جوه الكارت، وبعدين على التاني.
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('cart') || '{"i":{}}').i || {});
  const firstCap = await page.evaluate(() => document.querySelectorAll('.card.fam .famitem')[0].querySelector('.famcap').textContent.trim());
  const firstPrice = await page.evaluate(() => document.querySelectorAll('.card.fam .famitem')[0].querySelector('.famprice').textContent.trim());
  const known = { '500 مجم 6 أقراص (شريط)': 919961, '500 مجم 12 قرص': 919962 };
  check('the card shows the caption the data gives, not the full name', !!known[firstCap], firstCap);
  check('and the price is the row price', firstPrice === (firstCap === '500 مجم 6 أقراص (شريط)' ? '1.75 ج' : '13.50 ج'), firstPrice);
  await page.click('.card.fam .famitem:nth-child(1) .famplus');
  await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('cart') || '{}').i || {}).length > 0, { timeout: 4000 });
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('cart') || '{}').i || {});
  const keys = Object.keys(after);
  check('the tap put something in the cart', keys.length === 1, `${Object.keys(before).length} -> ${keys.length}`);
  check('the line is the item the card showed', keys[0] === `3:${known[firstCap]}`, `key ${keys[0]} caption ${firstCap}`);
  check('the quantity is one', after[keys[0]] === 1, `${after[keys[0]]}`);

  // كل «+» مربوط بصنفه: القايمة اللي بتتنفذ مختلفة لكل صنف ومطابقة للتصنيف اللي فوقه.
  const bindings = await page.evaluate(() => Array.from(document.querySelectorAll('.card.fam')[0].querySelectorAll('.famitem'))
    .map((i) => ({ cap: i.querySelector('.famcap').textContent.trim(), fn: i.querySelector('.famplus').getAttribute('onclick') || '' })));
  const keysBound = bindings.map((b) => (b.fn.match(/'(\d+:\d+(?::\d+)?)'/) || [])[1] || '');
  check('each + is bound to its own row, not to the first one', new Set(keysBound).size === bindings.length && keysBound.every(Boolean), keysBound.join(' . '));
  check('no script error on the page while tapping', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally {
  if (browser) await browser.close();
  server.close();
}

for (const l of out) if (l.startsWith('FAIL')) console.log(l);
console.log(`\n${out.length - failed}/${out.length} checks passed`);
process.exit(failed ? 1 : 0);
