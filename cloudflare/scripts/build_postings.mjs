// فهرس مقلوب للكتالوج: postings(token, field, product_id, tf).
// الحقول: name | ingredient | category | subcategory | form. الفهرس بيتبني مرة واحدة وقت النشر،
// والبحث بقى تقاطع قوايم بدل مسح ٤٦ ألف صف.
import Database from 'better-sqlite3';

const DB = process.env.DB_FILE || '/tmp/bench.db';
const db = new Database(DB);
db.exec(`CREATE TABLE IF NOT EXISTS postings (token TEXT NOT NULL, field TEXT NOT NULL, product_id INTEGER NOT NULL, tf INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (token, field, product_id)) WITHOUT ROWID`);
db.exec('DELETE FROM postings');

import { normName as norm } from '../src/segment.mjs';
const FORMS = [['قرص', 'قرص'], ['اقراص', 'قرص'], ['أقراص', 'قرص'], ['كبسول', 'كبسولة'], ['كبسولة', 'كبسولة'],
  ['فيال', 'فيال'], ['امبول', 'امبول'], ['شراب', 'شراب'], ['معلق', 'معلق'], ['مرهم', 'مرهم'], ['كريم', 'كريم'],
  ['قطرة', 'قطرة'], ['قطره', 'قطرة'], ['لبوس', 'لبوس'], ['بخاخ', 'بخاخ'], ['جل', 'جل'], ['لوشن', 'لوشن'],
  ['سبراي', 'سبراي'], ['بودرة', 'بودرة'], ['بودره', 'بودرة'], ['سرنجة', 'سرنجة'], ['اكياس', 'كيس'], ['كيس', 'كيس']];
const formOf = (name) => { const n = norm(name); for (const [w, f] of FORMS) if (n.split(' ').includes(w)) return f; return null; };

const ins = db.prepare('INSERT OR REPLACE INTO postings (token, field, product_id, tf) VALUES (?,?,?,?)');
const rows = db.prepare('SELECT id, name_ar, name_en, category, subcategory, active_ingredient FROM products WHERE in_stock=1').all();
// هيكل الكلمة: نشيل حروف العلة ونضغط الحروف المكررة، فـ«بنادول» و«بانادول» يبقوا واحد.
const skel = (t) => t.replace(/[اأإآوويىهة]/gu, '').replace(/(.)\1+/gu, '$1');
const add = (text, field, id) => {
  const seen = new Map();
  for (const t of norm(text).split(' ')) if (t.length > 1) seen.set(t, (seen.get(t) || 0) + 1);
  for (const [t, tf] of seen) {
    ins.run(t, field, id, tf);
    if (field === 'name' && t.length >= 3) { const k = skel(t); if (k.length >= 2) ins.run(k, 'skel', id, tf); }
  }
};
let n = 0;
db.transaction(() => {
  for (const r of rows) {
    add(r.name_ar, 'name', r.id);
    if (r.name_en) add(r.name_en, 'name_en', r.id);
    if (r.active_ingredient) for (const part of String(r.active_ingredient).split(/[,،/]+/)) add(part, 'ingredient', r.id);
    if (r.category) add(r.category, 'category', r.id);
    if (r.subcategory) add(r.subcategory, 'subcategory', r.id);
    const f = formOf(r.name_ar);
    if (f) ins.run(f, 'form', r.id, 1);
    n++;
  }
})();
db.exec('CREATE INDEX IF NOT EXISTS postings_token ON postings(token, field)');
// فهرس الحذف (SymSpell): مفتاح = سكل ساكن للتوكن، وكل حذف واحد منه → التوكن.
db.exec(`CREATE TABLE IF NOT EXISTS del_keys (del_key TEXT NOT NULL, token TEXT NOT NULL, PRIMARY KEY (del_key, token)) WITHOUT ROWID`);
db.exec('DELETE FROM del_keys');
const skelOf = (t) => t.replace(/[اأإآوويىهة]/gu, '').replace(/(.)\1+/gu, '$1');
const insDel = db.prepare('INSERT OR IGNORE INTO del_keys (del_key, token) VALUES (?,?)');
const allTokens = db.prepare("SELECT DISTINCT token FROM postings WHERE field = 'name'").all();
db.transaction(() => {
  for (const { token } of allTokens) {
    const k = skelOf(token);
    if (k.length < 3) continue;
    insDel.run(k, token);
    for (let i = 0; i < k.length; i++) insDel.run(k.slice(0, i) + k.slice(i + 1), token);
  }
})();
db.exec('CREATE INDEX IF NOT EXISTS del_keys_key ON del_keys(del_key)');
// جدول tokens: df وidf محسوبين مرة واحدة وقت البناء، فالترتيب يحصل في SQL مش في الـWorker.
db.exec('CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, df INTEGER NOT NULL, idf REAL NOT NULL) WITHOUT ROWID');
db.exec('DELETE FROM tokens');
db.exec(`INSERT INTO tokens (token, df, idf)
  SELECT token, count(DISTINCT product_id), 1.0 / (log(2.0 + count(DISTINCT product_id)))
  FROM postings GROUP BY token`);
const tcount = db.prepare('SELECT count(*) c FROM tokens').get().c;
const cnt = db.prepare('SELECT count(*) c FROM postings').get().c;
const tok = db.prepare('SELECT count(DISTINCT token) c FROM postings').get().c;
console.log(JSON.stringify({ db: DB, products: n, postings: cnt, tokens: tok, token_table: tcount }));
