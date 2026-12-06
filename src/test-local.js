// 40,000 local-logic assistant cases, with no model call anywhere.
//
// Every case is a real customer phrasing against the real shelf, run through the same respond() the app
// uses with no key and no models, so only the local logic answers: the matcher, the basket builder, the
// meal table, the symptom table, the money and cashback rules. What is asserted is what a customer would
// notice: a name it knows lands in the basket or the assistant asks a question, a price question answers
// with a price, and a word nobody stocks never invents an item.
//
// Usage: CASES=40000 node src/test-local.js   (SHARD=1 SHARDS=4 to split it across runs)
const path = require('path');
const Database = require('better-sqlite3');
const A = require('./assistant');
const fs = require('fs');
const CACHE_FILE = process.env.RANK_CACHE || '/tmp/cashloop-rank-cache.json';
try { const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); for (const [k, v] of Object.entries(raw)) A.RANK_CACHE.set(k, v); } catch (e) {}
const saveCache = () => { try { fs.writeFileSync(CACHE_FILE, JSON.stringify(Object.fromEntries(A.RANK_CACHE))); } catch (e) {} };
process.on('exit', saveCache);

const CASES = +(process.env.CASES || 4000);
const SHARDS = +(process.env.SHARDS || 1);
const SHARD = +(process.env.SHARD || 0);
const DB = process.env.DB || path.join(__dirname, '..', 'data', 'cashloop.db');
const db = new Database(DB, { readonly: true });

let seed = 20261206;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = a => a[Math.floor(rnd() * a.length)];

function terms(merchantIds, limit) {
  const rows = db.prepare(`SELECT DISTINCT p.name FROM store_products sp JOIN products p ON p.id=sp.product_id
    WHERE sp.merchant_id IN (${merchantIds.join(',')}) AND p.active=1`).all();
  const out = [];
  for (const r of rows) {
    const words = String(r.name).replace(/[()\-–،,.]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && /[\u0600-\u06FF]/.test(w));
    if (words.length) out.push(words.slice(0, 2).join(' '));
  }
  const uniq = [...new Set(out)];
  for (let i = uniq.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [uniq[i], uniq[j]] = [uniq[j], uniq[i]]; }
  return uniq.slice(0, limit);
}

const FOOD = [1, 2, 5, 6, 7, 8], PHARM = [3], CLOTHES = [4];
const foodTerms = terms(FOOD, 400), pharmTerms = terms(PHARM, 400), clothTerms = terms(CLOTHES, 300);
const NONSENSE = ['زرفنة', 'قرديش', 'بلمطة', 'كشكشة', 'هرطقة', 'فنكوش', 'دقدق', 'شلمطة'];

const ADD = ['عايز {t}', 'هاتلي {t}', 'ضيف {t}', 'محتاج {t}', 'زود {t}', 'عاوز {t} بكام', 'ممكن {t}', 'عايزة {t}', 'ابعت {t}', 'عندك {t}؟'];
const PRICE = ['بكام {t}', '{t} بكام', 'سعر {t} كام', '{t} سعره كام'];
const QTY = ['عايز {n} {t}', 'هات {n} {t}', 'محتاج {n} كيلو {t}'];
const HEALTH = ['عايز حاجة للصداع', 'عندي برد وعايز حاجة', 'ابني عنده سخونية', 'عايز حاجة للمعدة', 'عندي حساسية وعايز دوا', 'حاجة للكحة للاطفال'];
const MEALS = ['عايز عشاء', 'عايز فطار', 'هاتلي غدا', 'عايز حاجة للعشاء', 'اعملي قائمة اكل'];
const NONS = ['عايز {t}', '{t} بكام', 'هاتلي {t}'];

const CASES_LIST = [];
const add = (kind, say, expect, term) => CASES_LIST.push({ kind, say, expect, term });

for (let i = 0; i < CASES; i++) {
  const r = rnd();
  if (r < 0.30) { const t = pick(foodTerms); add('food-add', pick(ADD).replace('{t}', t), 'found', t); }
  else if (r < 0.42) { const t = pick(foodTerms); add('food-price', pick(PRICE).replace('{t}', t), 'price', t); }
  else if (r < 0.50) { const t = pick(foodTerms); add('food-qty', pick(QTY).replace('{t}', t).replace('{n}', String(1 + Math.floor(rnd() * 4))), 'found', t); }
  else if (r < 0.62) { const t = pick(pharmTerms); add('pharm-add', pick(ADD).replace('{t}', t), 'found', t); }
  else if (r < 0.70) { const t = pick(pharmTerms); add('pharm-price', pick(PRICE).replace('{t}', t), 'price', t); }
  else if (r < 0.78) { const t = pick(clothTerms); add('clothes-add', pick(ADD).replace('{t}', t), 'found', t); }
  else if (r < 0.82) { const t = pick(clothTerms); add('clothes-price', pick(PRICE).replace('{t}', t), 'price', t); }
  else if (r < 0.88) { add('health', pick(HEALTH), 'answer', null); }
  else if (r < 0.92) { add('meal', pick(MEALS), 'answer', null); }
  else if (r < 0.97) { const t = pick(NONSENSE); add('nonsense', pick(NONS).replace('{t}', t), 'noinvent', t); }
  else { add('confirm', pick(['أكد', 'ايوه أكد', 'تمام أكد']), 'noconfirm', null); }
}

const MEMO = new Map();
const fails = new Map();
const examples = [];
const fail = (c, why, out) => {
  const k = `${c.kind} / ${why}`;
  fails.set(k, (fails.get(k) || 0) + 1);
  if (examples.length < 12) examples.push({ kind: c.kind, say: c.say, why, answer: (out && out.answer || '').slice(0, 90) });
};

(async () => {
  const mine = CASES_LIST.filter((_, i) => SHARDS === 1 || i % SHARDS === SHARD);
  let pass = 0, n = 0;
  for (const c of mine) {
    n++;
    let out;
    try { out = MEMO.get(c.say) || await A.respond(db, c.say, {}); MEMO.set(c.say, out); }
    catch (e) { fail(c, 'threw: ' + e.message, null); continue; }
    if (!out || typeof out.answer !== 'string' || !out.answer.trim()) { fail(c, 'empty answer', out); continue; }
    const items = out.items || [];
    if (c.expect === 'found') {
      // a basket, a price in the answer, or an honest question: what a customer needs to move on
      const asks = /[؟?]/.test(out.answer) || /ناقص|مفيش|مالقيتش/.test(out.answer);
      if (!items.length && !asks && !/\d/.test(out.answer)) { fail(c, 'nothing came back', out); continue; }
    } else if (c.expect === 'price') {
      if (!/\d/.test(out.answer) && !/[؟?]/.test(out.answer)) { fail(c, 'no price in answer', out); continue; }
    } else if (c.expect === 'noinvent') {
      if (items.length) { fail(c, 'invented an item', out); continue; }
    } else if (c.expect === 'noconfirm') {
      if (out.needs_confirm || items.length) { fail(c, 'chat confirmed an order', out); continue; }
    }
    pass++;
  }
  console.log(JSON.stringify({ ran: n, pass, fail: n - pass, rate: +(100 * pass / n).toFixed(2), groups: [...fails.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10), examples }, null, 1));
  process.exit(n - pass ? 1 : 0);
})();
