#!/usr/bin/env node
// تنضيف name_search بس — قواعد (أ) من تعليمات جيمناي. name_ar ميتلمسش.
// البوابات: حجم التغيير ≤ ٢٪ · ثبات الجرعة · اختبار تصادم الهوية · فرق كامل قبل/بعد.
// التشغيل: node scripts/clean_name_search.mjs [--apply]   (بدون --apply = قياس فقط)
import Database from 'better-sqlite3';
import fs from 'node:fs';
import { doseSig } from '../src/segment.mjs';

const DB = process.env.CL_DB || '/tmp/bench.db';
const APPLY = process.argv.includes('--apply');
// لما الملف يتعمله import (زي الاختبار) الدوال بس تتحمل — مفيش تشغيل.
const MAIN = import.meta.url === `file://${process.argv[1]}`;

export function trimEdgePunct(x) {
  const EDGE = /^[.\-–—_/*#+\s]+|[.\-–—_/*#\s]+$/gu;
  let y = String(x || '').replace(EDGE, '');
  // «+» في الآخر: يتشال بس لو مش ملزوق برقم — «صن سكرين 50+» الرقم جزء من الاسم،
  // و«اسم+» علامة زيادة. ده فرق حقيقي مش تفصيلة.
  y = y.replace(/(?<![0-9])\+\s*$/u, '');
  return y.trim();
}
export function collapseSpaces(x) { return String(x || '').replace(/\s+/gu, ' ').trim(); }
export function stripHidden(x) {
  return String(x || '').replace(/[\u200B-\u200F\uFEFF\u00A0\u202A-\u202E\u2066-\u2069]/gu, '');
}
export function cleanName(x) { return collapseSpaces(trimEdgePunct(stripHidden(x))); }
export function foldName(x) {
  return String(x || '').toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
    .replace(/ـ/g, '').replace(/  /g, ' ')
    .replace(/ ال/g, ' ').replace(/ وال/g, ' ').replace(/ بال/g, ' ').replace(/ كال/g, ' ').replace(/ فال/g, ' ').replace(/ لل/g, ' ');
}
// «قبل» = اللي migration 0008+0010 بتحسبه دلوقتي (من غير تنضيف). «بعد» = نفسه + قواعد (أ).
const curSearch = (r) => foldName(String(r.name_ar || '') + ' ' + String(r.name_en || ''));
const newSearch = (r) => foldName(cleanName(r.name_ar) + ' ' + cleanName(r.name_en));

if (MAIN) run();
function run() {
const db = new Database(DB);
const rows = db.prepare('SELECT id, merchant_id, category, name_ar, name_en, name_search, price_cents FROM products').all();
const changed = [];
let doseBroken = 0;
for (const r of rows) {
  const before = curSearch(r);
  const after = newSearch(r);
  if (before === after) continue;
  if (JSON.stringify(doseSig(r.name_ar)) !== JSON.stringify(doseSig(cleanName(r.name_ar)))) doseBroken++;
  changed.push({ id: r.id, category: r.category, before, after });
}
const pctChanged = +(100 * changed.length / rows.length).toFixed(2);

// تصادم **جديد** بس: مفتاحين كانوا مختلفين وبقوا واحد بعد التنضيف. المكرر الموجود أصلًا مش من عندنا.
const byKey = new Map();
const keyOf = new Map();
for (const r of rows) {
  const k = (r.category || '') + '|' + newSearch(r);
  if (!byKey.has(k)) byKey.set(k, []);
  byKey.get(k).push(r);
  keyOf.set(r.id, curSearch(r));
}
const collisions = [...byKey.entries()].filter(([k, list]) => list.length > 1 && new Set(list.map((r) => keyOf.get(r.id))).size > 1);

const report = {
  db: DB, rows: rows.length, changed: changed.length, pct_changed: pctChanged,
  gate_size_ok: pctChanged <= 2, dose_broken: doseBroken, gate_dose_ok: doseBroken === 0,
  collisions: collisions.length, gate_collision_ok: collisions.length === 0,
};
fs.writeFileSync('/tmp/clean_report.json', JSON.stringify({ ...report, all_changed: changed }, null, 1));
console.log(JSON.stringify(report, null, 1));
for (const s of changed.slice(0, 8)) console.log(`  ${s.id}: "${s.before}" → "${s.after}"`);
for (const [k, list] of collisions.slice(0, 5)) console.log(`  تصادم جديد: ${list.map((r) => r.id).join(' · ')} → ${k.slice(0, 80)}`);

if (!(report.gate_size_ok && report.gate_dose_ok && report.gate_collision_ok)) {
  console.log('بوابة فشلت — مفيش كتابة.');
  process.exit(1);
}
if (!APPLY) { console.log('قياس فقط (من غير --apply).'); process.exit(0); }
const upd = db.prepare('UPDATE products SET name_search = ? WHERE id = ?');
const tx = db.transaction((list) => { for (const c of list) upd.run(c.after, c.id); });
tx(changed);
db.exec("INSERT INTO products_fts(products_fts) VALUES('rebuild')");
console.log(`اتكتب ${changed.length} صف + rebuild للفهرس.`);
}
