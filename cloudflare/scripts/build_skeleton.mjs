// The consonant skeleton of every name, written into product_skel.
//
//   node scripts/build_skeleton.mjs --db /tmp/x.db          fill a local database
//   node scripts/build_skeleton.mjs --db /tmp/x.db --sql out.sql   write the INSERTs for D1
//
// The folding is defined once, in skel(), and the Worker uses the same one for the query it is given.
import Database from 'better-sqlite3';
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

// The letters that carry a name: short vowels, hamza forms, ى/ة and diacritics folded away, anything that is not an
// Arabic letter or a digit dropped. No duplicate collapsing: both sides of a comparison run this, so the same word
// always produces the same key.
export function skel(x) {
  return String(x || '').normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[اوي]/g, '')
    // The Latin letters stay: 95% of the catalogue carries an English name, and a name heard in either script has to
    // find its row.
    .replace(/[^\u0621-\u064A0-9a-z]/g, '');
}
// Lowercased first: the catalogue writes its English names in capitals, and a capital is not a separator.
export const wordsOf = (name) => String(name || '').toLowerCase().split(/[^\u0621-\u064A0-9a-z]+/u).filter(Boolean);
// The third level: letters that sound alike in Egyptian Arabic are the same letter. ق↔ك، ث↔س، ذ↔ز، ض↔د، ط↔ت. It is
// for short words only - a long word does not need it - and it is a question, never an answer.
export const mergePhon = (k) => String(k || '').replace(/[قثذضط]/g, (c) => ({ 'ق': 'ك', 'ث': 'س', 'ذ': 'ز', 'ض': 'د', 'ط': 'ت' }[c]));
// The last two letters of a word, so a mistake in the first two is still a match: «نتزابكس» for «نيزابكس».
export const suffixKey = (k) => (String(k || '').length >= 3 ? '#' + String(k).slice(-2) : '');
// The first three letters of the brand: the mirror of the suffix, for a mistake at the end of the word.
export const prefixKey = (k) => (String(k || '').length >= 4 ? '$' + String(k).slice(0, 3) : '');
// Every word, and every run of two or three words: «كلير اير» is two words of «كلير اير 10 مجم 7 أقراص» and it is
// the whole ask «كيلر اي ار». The window is stored with its place (start * 10 + length) so a row can say which
// words of its name were the match.
export function skeletonRows(name) {
  // A one-letter skeleton is kept in the run, not stored on its own: «اير» is «ر», and «كلير اير» is only «كلرر»
  // when that ر is counted.
  const ws = wordsOf(name).map(skel);
  const out = [];
  for (let i = 0; i < ws.length; i++) {
    let acc = '';
    for (let k = 0; k < 3 && i + k < ws.length; k++) {
      acc += ws[i + k];
      if (acc.length >= 2) out.push([acc, i * 10 + (k + 1)]);
    }
    // Two more keys per word, in their own word_no band so they never collide with the plain runs: the tail of the
    // word (a mistake in its first letters) and, for a short word, its sound-alike form.
    const sfx = suffixKey(ws[i]);
    if (sfx) out.push([sfx, 100 + i]);
    const pre = prefixKey(ws[i]);
    if (pre) out.push([pre, 300 + i]);
    if (ws[i].length >= 2 && ws[i].length < 5) out.push(['~' + mergePhon(ws[i]), 200 + i]);
  }
  return out;
}

// The packed form the Worker reads: the same (skeleton, product) pairs, gzipped and base64'd, split into rows under
// the 2 MB row limit. 270k pairs are 3.1 MB of text and 1.2 MB packed, so it is one row today.
export function packSql(pairs, partBytes = 1500000, names = []) {
  const b64 = (text) => gzipSync(Buffer.from(text, 'utf8'), { level: 9 }).toString('base64');
  const out = [];
  const text = pairs.map(([sk, pid]) => `${sk}\t${pid}\n`).join('');
  const key = b64(text);
  let part = 0;
  for (let i = 0; i < key.length; i += partBytes, part++) {
    out.push(`INSERT OR REPLACE INTO product_skel_pack(part,kind,payload) VALUES(${part},'skel','${key.slice(i, i + partBytes)}');`);
  }
  let nameBytes = 0;
  if (names.length) {
    // One line per product: id, the skeleton of its brand word, the skeleton of its whole name. The fuzzy scan walks
    // these 18k lines; it never needs the 600k keys.
    const namesText = names.map(([id, brand, brandEn, full, mid]) => `${id}\t${brand}\t${brandEn || ''}\t${full}\t${mid == null ? '' : mid}\n`).join('');
    const n64 = b64(namesText);
    nameBytes = n64.length;
    for (let i = 0, p2 = 0; i < n64.length; i += partBytes, p2++) {
      out.push(`INSERT OR REPLACE INTO product_skel_pack(part,kind,payload) VALUES(${1000 + p2},'names','${n64.slice(i, i + partBytes)}');`);
    }
  }
  return { sql: out.join('\n') + '\n', parts: part, bytes: key.length + nameBytes, keyBytes: key.length, nameBytes };
}
const isCli = (() => { try { return String(process.argv[1] || '').endsWith('build_skeleton.mjs'); } catch (e) { return false; } })();
const args = isCli ? process.argv.slice(2) : [];
if (!isCli) { /* imported: the folding above is the whole export */ }
const dbPath = isCli ? args[args.indexOf('--db') + 1] : null;
// The same rule the worker applies: a medicine is never offered a consonant guess.
export const notMedicine = (r) => (r && (r.sector === 'pharmacy' || r.category === 'أدوية')) ? 0 : 1;
const jsonIn = isCli && args.includes('--from-json') ? args[args.indexOf('--from-json') + 1] : null;
const sqlOut = args.includes('--sql') ? args[args.indexOf('--sql') + 1] : null;
const packOut = args.includes('--pack') ? args[args.indexOf('--pack') + 1] : null;
if (isCli && !dbPath && !jsonIn) { console.error('usage: build_skeleton.mjs --db FILE [--sql OUT] | --from-json rows.json --sql OUT'); process.exit(2); }
if (isCli && jsonIn && packOut) {
  // The deploy path: the live rows come out of D1, the pairs are folded here, and one packed file goes back in.
  const parsed = JSON.parse(readFileSync(jsonIn, 'utf8'));
  const list = Array.isArray(parsed) ? parsed : (parsed[0] && parsed[0].results) || [];
  const seen = new Set();
  const pairs = [];
  for (const r of list) {
    for (const name of [r.name_ar, r.name_en]) {
      for (const [s2, i] of skeletonRows(name)) {
        const k = s2 + '|' + r.id + '|' + i;
        if (seen.has(k)) continue;
        seen.add(k);
        pairs.push([s2, r.id]);
      }
    }
  }
  const names = list.map((r) => [r.id, skel(wordsOf(r.name_ar)[0] || ''), skel(wordsOf(r.name_en)[0] || ''),
    wordsOf(r.name_ar).map(skel).join(' ') + ' ' + wordsOf(r.name_en).map(skel).join(' '), r.merchant_id]);
  const { sql, parts, bytes } = packSql(pairs, 1500000, names);
  writeFileSync(packOut, sql);
  console.log(`${list.length} products, ${pairs.length} pairs + ${names.length} names -> ${parts} key row(s), ${(bytes / 1048576).toFixed(2)} MB -> ${packOut}`);
  process.exit(0);
}
if (isCli && jsonIn) {
  // The live database is the source of truth: the deploy dumps its rows and this writes the INSERTs back.
  const parsed = JSON.parse(readFileSync(jsonIn, 'utf8'));
  const list = Array.isArray(parsed) ? parsed : (parsed[0] && parsed[0].results) || [];
  const inserts = [];
  const seen = new Set();
  for (const r of list) {
    for (const name of [r.name_ar, r.name_en]) {
      for (const [s2, i] of skeletonRows(name)) {
        const k = s2 + '|' + r.id + '|' + i;
        if (seen.has(k)) continue;
        seen.add(k);
        inserts.push(`INSERT OR REPLACE INTO product_skel(skel,product_id,word_no,ok) VALUES('${s2.replace(/'/g, "''")}',${r.id},${i},${notMedicine(r)});`);
      }
    }
  }
  const outFile = args.includes('--sql') ? args[args.indexOf('--sql') + 1] : 'skeleton.sql';
  writeFileSync(outFile, inserts.join('\n') + '\n');
  console.log(`${list.length} products, ${seen.size} skeleton rows -> ${outFile}`);
  process.exit(0);
}
if (isCli && packOut) {
  // Every (skeleton, product) pair and one line per product, in one packed file for the Worker.
  const db = new Database(dbPath, { readonly: true });
  const pairs = db.prepare('SELECT skel, product_id FROM product_skel').all().map((r) => [r.skel, r.product_id]);
  const names = db.prepare('SELECT id, name_ar, name_en, merchant_id FROM products WHERE in_stock = 1 AND COALESCE(hidden,0) = 0').all()
    .map((r) => [r.id, skel(wordsOf(r.name_ar)[0] || ''), skel(wordsOf(r.name_en)[0] || ''),
      wordsOf(r.name_ar).map(skel).join(' ') + ' ' + wordsOf(r.name_en).map(skel).join(' '), r.merchant_id]);
  const { sql, parts, bytes } = packSql(pairs, 1500000, names);
  writeFileSync(packOut, sql);
  console.log(`${pairs.length} pairs + ${names.length} names -> ${parts} key row(s), ${(bytes / 1048576).toFixed(2)} MB -> ${packOut}`);
  process.exit(0);
}
if (isCli) {
const db = new Database(dbPath);
const rows = db.prepare('SELECT p.id, p.name_ar, p.name_en, p.category, m.sector FROM products p LEFT JOIN merchants m ON m.id = p.merchant_id').all();
const inserts = [];
const stmt = db.prepare('INSERT OR REPLACE INTO product_skel(skel, product_id, word_no, ok) VALUES (?,?,?,?)');
const seen = new Set();
db.exec('BEGIN');
for (const r of rows) {
  for (const name of [r.name_ar, r.name_en]) {
    for (const [s, i] of skeletonRows(name)) {
      const k = s + '|' + r.id + '|' + i;
      if (seen.has(k)) continue;
      seen.add(k);
      if (sqlOut) inserts.push(`INSERT OR REPLACE INTO product_skel(skel,product_id,word_no,ok) VALUES('${s.replace(/'/g, "''")}',${r.id},${i},${notMedicine(r)});`);
      else stmt.run(s, r.id, i, notMedicine(r));
    }
  }
}
db.exec('COMMIT');
if (sqlOut) { writeFileSync(sqlOut, inserts.join('\n') + '\n'); console.log(`${inserts.length} rows -> ${sqlOut}`); }
else console.log(`${rows.length} products, ${seen.size} skeleton rows`);
}
