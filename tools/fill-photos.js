// Pulls a store's existing product photo links into the app, keeping only real product photos.
// A placeholder, a logo or a broken link is rejected and the product is left for the search pass.
//   node tools/fill-photos.js <merchant_id> [--dry]
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const C = require('../src/core');

const mid = +(process.argv[2] || 0);
const dry = process.argv.includes('--dry');
const db = C.open(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'cashloop.db'));
const OUT = path.join(__dirname, '..', 'public', 'img', 'products');
fs.mkdirSync(OUT, { recursive: true });
const MAGICK = fs.existsSync('/opt/instinct/media/bin/magick') ? '/opt/instinct/media/bin/magick' : 'magick';

const rows = db.prepare(`SELECT p.id, p.sku, p.image_url FROM store_products sp JOIN products p ON p.id = sp.product_id
  WHERE sp.merchant_id = ? AND p.active = 1 AND p.image_url LIKE 'http%'`).all(mid);
const setImage = db.prepare('UPDATE products SET image_url = ? WHERE id = ?');
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

const bad = /placeholder|logo|no[_-]?image|missing|default\/|sprite|icon/i;

async function grab(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; CashLoopCatalog/1.0)', accept: 'image/*' } });
    if (!r.ok) return { err: 'http ' + r.status };
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 2000) return { err: 'too small' };
    if (buf.length > 6000000) return { err: 'too large' };
    return { buf, ext: EXT[type] || (url.match(/\.(jpe?g|png|webp|gif)(\?|$)/i) || [null, 'jpg'])[1].toLowerCase() };
  } catch (e) { return { err: e.name === 'AbortError' ? 'timeout' : 'fetch failed' }; }
  finally { clearTimeout(t); }
}
function sizeOf(file) {
  try {
    const out = execFileSync(MAGICK, ['identify', '-format', '%w %h', file], { encoding: 'utf8' }).trim().split(/\s+/);
    return { w: +out[0], h: +out[1] };
  } catch (e) { return null; }
}

const stat = { store: mid, candidates: rows.length, kept: 0, rejected_placeholder: 0, rejected_small: 0, failed: 0, already: 0, failures: [] };
let i = 0;
async function worker() {
  while (i < rows.length) {
    const p = rows[i++];
    if (bad.test(p.image_url)) { stat.rejected_placeholder++; continue; }
    const hash = crypto.createHash('sha1').update(p.image_url).digest('hex').slice(0, 20);
    const existing = fs.readdirSync(OUT).find(f => f.startsWith(hash + '.'));
    if (existing) { stat.already++; if (!dry) setImage.run('/img/products/' + existing, p.id); continue; }
    const got = await grab(p.image_url);
    if (got.err) { stat.failed++; if (stat.failures.length < 8) stat.failures.push(p.sku + ': ' + got.err); continue; }
    if (dry) { stat.kept++; continue; }
    const tmp = path.join('/tmp', 'ph-' + hash + '.' + got.ext);
    fs.writeFileSync(tmp, got.buf);
    const dim = sizeOf(tmp);
    if (!dim || dim.w < 200 || dim.h < 200) { stat.rejected_small++; fs.unlinkSync(tmp); continue; }
    const dest = path.join(OUT, hash + '.' + got.ext);
    execFileSync(MAGICK, [tmp, '-resize', '600x600>', '-strip', '-quality', '82', dest], { stdio: 'ignore' });
    fs.unlinkSync(tmp);
    setImage.run('/img/products/' + hash + '.' + got.ext, p.id);
    stat.kept++;
  }
}
(async () => {
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(JSON.stringify(stat));
})();
