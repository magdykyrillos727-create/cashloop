#!/usr/bin/env node
// Loads real product photos into the app's own storage. Idempotent and resumable: a file already on
// disk is never fetched again, so the batches that arrive over hours simply top up.
//   node tools/load-images.js <csv> [--concurrency 4] [--limit N] [--dry]
// CSV columns: sku,image_url  (header required; extra columns are ignored)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const C = require('../src/core');

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] || true) : d; };
const dry = args.includes('--dry');
const concurrency = Math.max(1, Math.min(8, +flag('concurrency', 4) || 4));
const limit = +flag('limit', 0) || 0;
const resize = !args.includes('--no-resize');
if (!file) { console.error('usage: node tools/load-images.js <csv> [--concurrency 4] [--limit N] [--dry]'); process.exit(1); }

function readCsv(text) {
  const rows = []; let row = [], cell = '', q = false; text = text.replace(/^\uFEFF/, '');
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

const OUT = path.join(__dirname, '..', 'public', 'img', 'products');
fs.mkdirSync(OUT, { recursive: true });
const db = C.open(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db'));
const rows = readCsv(fs.readFileSync(file, 'utf8'));
const head = rows.shift().map(h => h.trim().toLowerCase());
const iSku = head.indexOf('sku'), iUrl = head.indexOf('image_url');
if (iSku < 0 || iUrl < 0) { console.error('CSV needs sku and image_url, found: ' + head.join(',')); process.exit(1); }

const getProduct = db.prepare('SELECT id, image_url FROM products WHERE sku=?');
const setImage = db.prepare('UPDATE products SET image_url=? WHERE sku=?');
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

async function fetchOnce(url) {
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

const queue = rows.map(r => ({ sku: String(r[iSku] || '').trim(), url: String(r[iUrl] || '').trim() })).filter(x => x.sku && /^https?:\/\//i.test(x.url));
const work = limit ? queue.slice(0, limit) : queue;
const stat = { rows: work.length, downloaded: 0, already: 0, failed: 0, not_in_catalog: 0, bytes: 0, failures: [] };
let idx = 0;

async function worker() {
  while (idx < work.length) {
    const item = work[idx++];
    const p = getProduct.get(item.sku);
    if (!p) { stat.not_in_catalog++; continue; }
    const hash = crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 20);
    const existing = fs.readdirSync(OUT).find(f => f.startsWith(hash + '.'));
    if (existing) { stat.already++; if (!dry && p.image_url !== '/img/products/' + existing) setImage.run('/img/products/' + existing, item.sku); continue; }
    if (dry) { stat.downloaded++; continue; }
    let got = await fetchOnce(item.url);
    if (got.error) { await new Promise(r => setTimeout(r, 700)); got = await fetchOnce(item.url); }
    if (got.error) { stat.failed++; if (stat.failures.length < 10) stat.failures.push(item.sku + ': ' + got.error); continue; }
    const name = hash + '.' + got.ext;
    const dest = path.join(OUT, name);
    fs.writeFileSync(dest, got.buf);
    // Cards render at about 60px: store a 600px copy so the shelf is not weighed down by full-size
    // source images. --no-resize keeps the original bytes instead.
    if (resize) {
      try {
        const { execFileSync } = require('child_process');
        const tool = fs.existsSync('/opt/instinct/media/bin/magick') ? '/opt/instinct/media/bin/magick' : 'magick';
        execFileSync(tool, [dest, '-resize', '600x600>', '-strip', '-quality', '82', dest], { stdio: 'ignore' });
      } catch (e) { /* no image tool on this machine: keep the original */ }
    }
    setImage.run('/img/products/' + name, item.sku);
    stat.downloaded++; stat.bytes += fs.statSync(dest).size;
  }
}
(async () => {
  await Promise.all(Array.from({ length: concurrency }, worker));
  stat.avg_kb = stat.downloaded ? Math.round(stat.bytes / stat.downloaded / 1024) : 0;
  stat.storage_note = '~' + Math.round((stat.avg_kb || 40) * 1000 / 1024) + ' MB per 1,000 images at this average';
  console.log(JSON.stringify({ file: path.basename(file), ...stat }, null, 0));
})();
