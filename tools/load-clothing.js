#!/usr/bin/env node
// Loads a clothing catalogue into the clothes store: products, store selection, variants from the
// colours and sizes columns, and each product's photo into app storage. Idempotent by sku, so a
// second batch tops up instead of duplicating.
//   node tools/load-clothing.js <csv> [--store NAME] [--limit N] [--no-images] [--stock N]
//   --replace-source retires every clothing row of this store whose source_url is not in the new file,
//   so a refreshed catalogue replaces the old shelf instead of stacking on top of it.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const C = require('../src/core');

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] || true) : d; };
const wantStore = flag('store', null);
const limit = +flag('limit', 0) || 0;
const stock = +flag('stock', 5) || 5;
const withImages = !args.includes('--no-images');
const forceCategory = flag('category', null);   // e.g. أحذية, so every shoe lands under the shoes tab
const replaceSource = args.includes('--replace-source');
const onlyImages = args.includes('--only-images');   // top up photos without touching products or variants
const MAX_VARIANTS = 8;   // a listing keeps its first 8 colour/size combinations, as the catalogue agent capped them
if (!file) { console.error('usage: node tools/load-clothing.js <csv> [--store NAME] [--limit N] [--no-images]'); process.exit(1); }

function readCsv(text) {
  const rows = []; let row = [], cell = '', q = false; text = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

const db = C.open(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db'));
const rows = readCsv(fs.readFileSync(file, 'utf8'));
const head = rows.shift().map(h => h.trim().toLowerCase());
const col = n => head.indexOf(n);
for (const n of ['sku', 'name_ar', 'price']) if (col(n) < 0) { console.error('CSV needs sku, name_ar, price; found: ' + head.join(',')); process.exit(1); }
const get = r => n => { const i = col(n); return i < 0 ? '' : String(r[i] ?? '').trim(); };

let store = wantStore
  ? db.prepare('SELECT * FROM merchants WHERE name=? OR name_en=?').get(wantStore, wantStore)
  : db.prepare("SELECT * FROM merchants WHERE sector='clothes' ORDER BY id LIMIT 1").get();
if (!store) {
  const id = C.addMerchant(db, { name: 'كاشلوب للملابس', name_en: 'Cashloop Clothes', sector: 'clothes', emoji: '👕' });
  store = db.prepare('SELECT * FROM merchants WHERE id=?').get(id);
}

const OUT = path.join(__dirname, '..', 'public', 'img', 'products');
fs.mkdirSync(OUT, { recursive: true });
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
async function fetchImage(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; CashLoopCatalog/1.0)', accept: 'image/*' } });
    if (!r.ok) return { error: 'http ' + r.status };
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 800) return { error: 'too small' };
    if (buf.length > 4000000) return { error: 'too large' };
    return { buf, ext: EXT[type] || (url.match(/\.(jpe?g|png|webp|gif)(\?|$)/i) || [null, 'jpg'])[1].toLowerCase() };
  } catch (e) { return { error: e.name === 'AbortError' ? 'timeout' : 'fetch failed' }; }
  finally { clearTimeout(t); }
}

const work = limit ? rows.slice(0, limit) : rows;
const seen = new Set();
const stat = { file: path.basename(file), store: store.name, rows: work.length, products_new: 0, products_updated: 0, variants: 0, images: 0, image_failed: 0, skipped: 0, failures: [] };
const findProd = db.prepare('SELECT * FROM products WHERE sku=?');
const findBySrc = db.prepare('SELECT * FROM products WHERE source_url=?');
const insProd = db.prepare(`INSERT INTO products(sku,name,name_ar,name_en,description,category,subcategory,unit,price,image_url,emoji,active,rx,controlled,source_url)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,1,0,0,?)`);
// a row present in the current file is on the shelf, even if an earlier refresh had retired it
const updProd = db.prepare('UPDATE products SET name=?,name_ar=?,name_en=?,category=?,subcategory=?,price=?,image_url=COALESCE(?,image_url),source_url=COALESCE(?,source_url),active=1 WHERE id=?');
const link = db.prepare('INSERT OR IGNORE INTO store_products(merchant_id,product_id,in_stock) VALUES(?,?,1)');
const section = db.prepare('INSERT OR IGNORE INTO store_sections(merchant_id,category,label,position) VALUES(?,?,?,?)');
const insVar = db.prepare('INSERT INTO product_variants(product_id,colour,colour_ar,size,stock,price) VALUES(?,?,?,?,?,?) ON CONFLICT(product_id,colour,size) DO UPDATE SET stock=MAX(stock,excluded.stock), price=COALESCE(product_variants.price,excluded.price)');
// a listing often repeats the same size once per colour; keep each label once
const split = s => [...new Set(String(s || '').split(',').map(x => x.trim()).filter(Boolean))];

(async () => {
  let pos = 0;
  for (const r of work) {
    const g = get(r), sku = g('sku'), priceEg = parseFloat(g('price'));
    if (!sku || !(priceEg > 0)) { stat.skipped++; continue; }
    const price = Math.round(priceEg * 100);
    const nameAr = g('name_ar'), nameEn = g('name_en');
    const cat = forceCategory || g('category') || 'ملابس', sub = g('subcategory') || '';
    const emoji = /حذاء|كوتشي|جزمة|بوت|صندل|شبشب|سنيكرز|كعب/.test(sub + cat) ? '👟' : /شنطة|حقيبة/.test(sub) ? '👜' : /جاكيت|بالطو/.test(sub) ? '🧥' : /بنطلون|جينز|شورت/.test(sub) ? '👖' : '👕';
    let p = findProd.get(sku), imagePath = null;
    if (withImages && g('image_url')) {
      const url = g('image_url');
      const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 20);
      const existing = fs.readdirSync(OUT).find(f => f.startsWith(hash + '.'));
      if (existing) imagePath = '/img/products/' + existing;
      else {
        let got = await fetchImage(url);
        if (got.error) { await new Promise(res => setTimeout(res, 600)); got = await fetchImage(url); }
        if (got.error) { stat.image_failed++; if (stat.failures.length < 10) stat.failures.push(sku + ': ' + got.error); }
        else {
          const name = hash + '.' + got.ext, dest = path.join(OUT, name);
          fs.writeFileSync(dest, got.buf);
          try { execFileSync('magick', [dest, '-resize', '600x600>', '-strip', '-quality', '82', dest], { stdio: 'ignore' }); } catch (e) {}
          imagePath = '/img/products/' + name; stat.images++;
        }
      }
    }
    const srcUrl = g('source_url') || null;
    if (onlyImages) {
      const ex = (srcUrl && findBySrc.get(srcUrl)) || findProd.get(sku);
      if (!ex || ex.image_url || !g('image_url')) { stat.skipped++; continue; }
      const url = g('image_url'), hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 20);
      const have = fs.readdirSync(OUT).find(f => f.startsWith(hash + '.'));
      let path2 = have ? '/img/products/' + have : null;
      if (!path2) {
        let got = await fetchImage(url);
        if (got.error) { await new Promise(res => setTimeout(res, 500)); got = await fetchImage(url); }
        if (got.error) { stat.image_failed++; if (stat.failures.length < 10) stat.failures.push(sku + ': ' + got.error); continue; }
        const nm = hash + '.' + got.ext, dest = path.join(OUT, nm);
        fs.writeFileSync(dest, got.buf);
        try { execFileSync('magick', [dest, '-resize', '600x600>', '-strip', '-quality', '82', dest], { stdio: 'ignore' }); } catch (e) {}
        path2 = '/img/products/' + nm; stat.images++;
      }
      db.prepare('UPDATE products SET image_url=? WHERE id=?').run(path2, ex.id);
      continue;
    }
    if (srcUrl) seen.add(srcUrl);
    const isNew = !p;
    if (p) { updProd.run(nameAr || nameEn, nameAr || null, nameEn || null, cat, sub, price, imagePath, srcUrl, p.id); stat.products_updated++; }
    else { const id = insProd.run(sku, nameAr || nameEn, nameAr || null, nameEn || null, null, cat, sub, '', price, imagePath, emoji, srcUrl).lastInsertRowid; p = { id }; stat.products_new++; }
    // a replaced listing must not keep the sizes or colours of the previous file
    if (replaceSource && !isNew) db.prepare('DELETE FROM product_variants WHERE product_id=?').run(p.id);
    link.run(store.id, p.id);
    section.run(store.id, cat, cat, pos++);
    const colours = split(g('colors')), sizes = split(g('sizes')), combos = [];
    if (colours.length && sizes.length) { for (const c of colours) for (const s of sizes) combos.push([c, s]); }
    else if (sizes.length) { for (const s of sizes) combos.push([null, s]); }
    else if (colours.length) { for (const c of colours) combos.push([c, null]); }
    for (const [c, s] of combos.slice(0, MAX_VARIANTS)) { insVar.run(p.id, c, c, s, stock, p.price); stat.variants++; }
  }
  // a refreshed catalogue replaces the shelf: any clothing row of this store that the new file does
  // not mention goes off the shelf (kept in the catalogue, so it can be brought back).
  if (replaceSource && !limit && !onlyImages) {
    const linked = db.prepare(`SELECT p.id,p.sku,p.source_url FROM products p JOIN store_products sp ON sp.product_id=p.id
      WHERE sp.merchant_id=? AND p.sku LIKE 'CL-%'`).all(store.id);
    const drop = db.prepare('DELETE FROM store_products WHERE merchant_id=? AND product_id=?');
    const off = db.prepare('UPDATE products SET active=0 WHERE id=?');
    stat.retired = 0;
    for (const row of linked) {
      if (row.source_url && seen.has(row.source_url)) continue;
      drop.run(store.id, row.id); off.run(row.id); stat.retired++;
    }
  }
  console.log(JSON.stringify(stat, null, 0));
})();
