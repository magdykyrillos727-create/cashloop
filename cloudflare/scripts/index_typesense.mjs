#!/usr/bin/env node
// Indexes all 48,700 products from SQLite (/tmp/bench.db) into local/self-hosted Typesense 30.2
// with Arabic normalization, phonetic folding, active_ingredient, and Egyptian colloquial synonyms.
import { DatabaseSync } from 'node:sqlite';
import { normName } from '../src/segment.mjs';
import { phonFold } from '../src/hybrid-search.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const DB = arg('db', process.env.CL_DB || '/tmp/bench.db');
const HOST = arg('url', process.env.TYPESENSE_URL || 'http://127.0.0.1:8108').replace(/\/$/, '');
const KEY = arg('key', process.env.TYPESENSE_KEY || 'xyz');
const COLL = arg('collection', process.env.TYPESENSE_COLLECTION || 'cashloop_products');

async function tsReq(path, method = 'GET', body = null, ctype = 'application/json') {
  const res = await fetch(`${HOST}${path}`, {
    method,
    headers: { 'X-TYPESENSE-API-KEY': KEY, 'Content-Type': ctype },
    body: body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  const txt = await res.text();
  return { ok: res.ok, status: res.status, text: txt };
}

const sqlite = new DatabaseSync(DB, { readOnly: true });
const rows = sqlite.prepare(
  `SELECT id, merchant_id, name_ar, name_en, category, subcategory, unit, price_cents, in_stock, active_ingredient
     FROM products WHERE COALESCE(hidden, 0) = 0 ORDER BY id`
).all();

await tsReq(`/collections/${COLL}`, 'DELETE').catch(() => {});
const schema = {
  name: COLL,
  fields: [
    { name: 'name_ar', type: 'string' },
    { name: 'norm_ar', type: 'string' },
    { name: 'phon_ar', type: 'string' },
    { name: 'name_en', type: 'string', optional: true },
    { name: 'active_ingredient', type: 'string', optional: true },
    { name: 'category', type: 'string', optional: true, facet: true },
    { name: 'merchant_id', type: 'int32', facet: true },
    { name: 'price_cents', type: 'int32' },
    { name: 'in_stock', type: 'int32', facet: true },
  ],
  default_sorting_field: 'price_cents',
};
const cr = await tsReq('/collections', 'POST', schema);
if (!cr.ok) {
  console.error('Failed creating collection:', cr.status, cr.text);
  process.exit(1);
}

// Egyptian colloquial synonyms
const synPairs = [
  ['لبن', 'حليب'],
  ['مياه', 'ميه', 'ماء'],
  ['ارز', 'رز'],
  ['عيش', 'خبز', 'توست'],
  ['فلافل', 'طعميه', 'طعمية'],
  ['بيبسي', 'كولا', 'ببسي'],
  ['فرشاة', 'فرشه', 'فرشاه'],
  ['جبنة', 'جبنه', 'جبن'],
  ['وش', 'وجه', 'للوجه', 'للوش'],
  ['زور', 'حلق'],
];
for (let i = 0; i < synPairs.length; i++) {
  await tsReq(`/collections/${COLL}/synonyms/syn_${i}`, 'PUT', { synonyms: synPairs[i] }).catch(() => {});
}

let imported = 0;
const BATCH = 2500;
for (let i = 0; i < rows.length; i += BATCH) {
  const slice = rows.slice(i, i + BATCH).map((r) => JSON.stringify({
    id: String(r.id),
    merchant_id: Number(r.merchant_id) || 1,
    name_ar: String(r.name_ar || ''),
    norm_ar: normName(r.name_ar || ''),
    phon_ar: phonFold(r.name_ar || ''),
    name_en: String(r.name_en || ''),
    active_ingredient: String(r.active_ingredient || ''),
    category: String(r.category || ''),
    price_cents: Number(r.price_cents) || 0,
    in_stock: Number(r.in_stock) ? 1 : 0,
  })).join('\n');
  const imp = await tsReq(`/collections/${COLL}/documents/import?action=upsert`, 'POST', slice, 'text/plain');
  if (!imp.ok) {
    console.error('Import batch failed:', imp.status, imp.text.slice(0, 300));
    process.exit(1);
  }
  const okLines = imp.text.trim().split('\n').filter((l) => l.includes('"success":true')).length;
  imported += okLines;
}
console.log(JSON.stringify({ host: HOST, collection: COLL, total: rows.length, imported }));
