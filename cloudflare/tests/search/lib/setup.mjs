import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D1, openDb } from './d1.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));

// CORPUS = the unzipped cashloop-test-corpus folder (products.csv + data/). WORKER_SRC = the src/ under test.
export const CORPUS = process.env.CORPUS || path.resolve(HERE, '../corpus');
export const WORKER = process.env.WORKER_SRC || path.resolve(HERE, '../../../src');
const MIG = process.env.MIGRATIONS || path.resolve(HERE, '../../../migrations');

function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift().map((h) => h.replace(/^\uFEFF/, ''));
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
export function loadProducts() { return parseCsv(fs.readFileSync(path.join(CORPUS, 'products.csv'), 'utf8')); }

export function buildDb({ log = false } = {}) {
  const db = openDb();
  const files = fs.readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort();
  const run = (f) => { try { db.exec(fs.readFileSync(path.join(MIG, f), 'utf8')); } catch (e) { if (log) console.log('migration', f, 'failed:', e.message.slice(0, 90)); } };
  // schema + base tables first, then the catalogue, then every migration that back-fills from products
  run(files[0]);
  const man = JSON.parse(fs.readFileSync(path.join(CORPUS, 'data/manifest.json'), 'utf8'));
  const im = db.prepare('INSERT OR REPLACE INTO merchants (id,name,sector,sector_ar,cashback_bp,show_cashback,open,emoji,updated_at,pickup) VALUES (?,?,?,?,?,?,?,?,?,?)');
  for (const m of man.merchants) im.run(m.id, m.name, m.sector, m.sector_ar, m.cashback_bp, m.show_cashback, m.open, m.emoji, m.updated_at, m.pickup || 0);
  const ip = db.prepare('INSERT INTO products (id,merchant_id,name_ar,name_en,category,unit,price_cents,in_stock,rx,price_on_request) VALUES (?,?,?,?,?,?,?,?,?,?)');
  const prods = loadProducts();
  db.exec('BEGIN');
  for (const r of prods) ip.run(+r.id, +r.merchant_id, r.name_ar, r.name_en || null, r.category || null, r.unit || null, +r.price_cents || 0, +r.in_stock, +r.rx, +r.price_on_request);
  db.exec('COMMIT');
  for (const f of files.slice(1)) run(f);
  const uh = db.prepare('UPDATE products SET hidden=? WHERE id=?');
  db.exec('BEGIN'); for (const r of prods) if (+r.hidden) uh.run(1, +r.id); db.exec('COMMIT');
  return { db, prods };
}

export async function makeEnv(opts = {}) {
  const { db, prods } = buildDb(opts);
  const env = { DB: new D1(db), AI_SEARCH_INDEX: opts.index === false ? '0' : '1', SITE_ORIGIN: 'https://cashloop.pages.dev' };
  const MODE = opts.mode || process.env.MODE || 'unlimited';
  // prod = the caps the Worker really ships with; unlimited = logic ceiling; nobudget = every full scan refused (budget spent)
  if (MODE === 'unlimited') Object.assign(env, { FULL_SCAN_CAP_PER_HOUR: '1000000000', FULL_SCAN_CAP_PER_DAY: '1000000000', SCAN_MISS_TTL_MS: '0' });
  if (MODE === 'nobudget') Object.assign(env, { FULL_SCAN_CAP_PER_HOUR: '0', FULL_SCAN_CAP_PER_DAY: '0' });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith(env.SITE_ORIGIN)) {
      const p = path.join(CORPUS, u.slice(env.SITE_ORIGIN.length));
      if (!fs.existsSync(p)) return new Response('nope', { status: 404 });
      globalThis.__idxFetches = (globalThis.__idxFetches || 0) + 1;
      return new Response(fs.readFileSync(p), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('offline', { status: 503 });
  };
  return { env, prods, db };
}
export const mod = async (name) => import(path.join(WORKER, name));
export const TAG = process.env.TAG || 'run';
