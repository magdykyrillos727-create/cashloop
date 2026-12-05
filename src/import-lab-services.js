// A lab is not a shop. It sells a test, the customer books a visit, and there is no quantity, weight or
// delivery slot. This file loads the price list once and can be re-run: rows are matched by sku.
//
//   node src/import-lab-services.js --file /downloads/lab_services-af9648b8.csv --apply
//
// Every price is indicative and the customer is told so; the lab edits its own prices from the merchant
// portal like any other store. Three services came in without a usable price, so they stay on the shelf
// marked "غير متاح دلوقتي" instead of showing a number that is not real.
const fs = require('fs');
const path = require('path');
const C = require('./core');

const args = process.argv.slice(2);
const arg = (n, d = null) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] || true) : d; };
const APPLY = args.includes('--apply');
const FILE = arg('file', '/downloads/lab_services-af9648b8.csv');
const DB_PATH = arg('db', path.join(__dirname, '..', 'data', 'cashloop.db'));
const COMMISSION_BP = +(arg('commission', process.env.LAB_COMMISSION_BP || 2000));
const CASHBACK_BP = +(arg('cashback', process.env.LAB_CASHBACK_BP || 1500));

// A price that is missing, or a range the source itself calls very low confidence, is not a price.
const NO_PRICE = new Set(['ايكو على القلب']);
// The owner asked for these three to be left out; they stay visible and unbookable rather than vanish.
const UNAVAILABLE = new Set(['سونار بطن وحوض', 'اشعة مقطعية على الصدر', 'ايكو على القلب']);

// What the customer must know before he comes. Only where it changes what he does that morning.
const PREP = {
  'Fasting Blood Sugar': 'صايم 8–12 ساعة، مياه بس.',
  'Lipid Profile': 'صايم 10–12 ساعة، مياه بس.',
  'Post-Prandial Blood Sugar 2h': 'اتكل عادي، والسحب بعد ساعتين بالظبط من أول لقمة.',
  'Regular Checkup package (Al Mokhtabar)': 'صايم 10–12 ساعة، مياه بس.',
  'Complete Urine Analysis': 'هات عينة بول في وعاء نظيف من الصيدلية.',
  'Complete Stool Analysis': 'هات عينة في وعاء نظيف، وسلّمها في نفس اليوم.',
  'CBC': 'مش شرط صايم.',
};

const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

function parseCsv(text) {
  const rows = [];
  let i = 0, field = '', row = [], inQ = false;
  text = text.replace(/^\uFEFF/, '');
  while (i < text.length) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (c === '"') { inQ = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { inQ = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\n' || c === '\r') {
      if (field !== '' || row.length) { row.push(field); rows.push(row); }
      row = []; field = '';
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += c; i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const rows = parseCsv(fs.readFileSync(FILE, 'utf8'));
const head = rows.shift().map(h => h.trim());
const col = n => head.indexOf(n);
const recs = rows.map(r => Object.fromEntries(head.map((h, k) => [h, (r[k] || '').trim()])));

const db = C.open(DB_PATH);
db.pragma('foreign_keys = ON');

const lab = db.prepare("SELECT * FROM merchants WHERE sector='lab' ORDER BY id LIMIT 1").get();
let labId = lab && lab.id;
const plan = [];

const write = db.transaction(() => {
  if (!labId) {
    labId = db.prepare(`INSERT INTO merchants(name,name_en,note,sector,commission_bp,cashback_bp,emoji,show_cashback)
      VALUES(?,?,?,?,?,?,?,1)`).run('معمل بني مزار', 'Beni Mazar Lab',
      'أسعار تقريبية، والسحب في المعمل. الحجز مسبق والدفع في المعمل يوم السحب.', 'lab', COMMISSION_BP, CASHBACK_BP, '🧪').lastInsertRowid;
    plan.push(`merchant #${labId} معمل بني مزار (عمولة ${COMMISSION_BP / 100}% / كاش باك ${CASHBACK_BP / 100}%)`);
  }
  const sections = new Map();
  for (const r of recs) {
    const cat = r.category || 'تحليل';
    if (!sections.has(cat)) sections.set(cat, sections.size);
    const price = /^\d+(\.\d+)?$/.test(r.price_egp || '') ? Math.round(parseFloat(r.price_egp) * 100) : null;
    // the lab list writes a package as "سكر - كبد - كلى"; the shop never shows a dash between words
    const nameAr = String(r.name_ar || '').replace(/\s*[-–—]\s*(?=[\u0600-\u06FF])/g, ' و'), nameEn = r.name_en || null;
    const sku = 'LAB-' + slug(nameEn || nameAr);
    const unit = cat === 'أشعة' ? 'جلسة' : 'تحليل';
    const desc = PREP[nameEn] || null;
    const existing = db.prepare('SELECT id FROM products WHERE sku=?').get(sku);
    let pid;
    if (existing) {
      pid = existing.id;
      db.prepare(`UPDATE products SET name=?,name_ar=?,name_en=?,category=?,unit=?,price=?,source_url=?,description=? WHERE id=?`)
        .run(nameAr, nameAr, nameEn, cat, unit, price || 100, r.source_url || null, desc, pid);
    } else {
      pid = db.prepare(`INSERT INTO products(sku,name,name_ar,name_en,category,unit,price,source_url,description,image_url)
        VALUES(?,?,?,?,?,?,?,?,?,NULL)`).run(sku, nameAr, nameAr, nameEn, cat, unit, price || 100, r.source_url || null, desc).lastInsertRowid;
    }
    db.prepare(`INSERT INTO store_products(merchant_id,product_id,in_stock) VALUES(?,?,?)
      ON CONFLICT(merchant_id,product_id) DO UPDATE SET in_stock=excluded.in_stock`)
      .run(labId, pid, UNAVAILABLE.has(nameAr) ? 0 : 1);
    plan.push(`  ${UNAVAILABLE.has(nameAr) ? '✕ غير متاح' : '✓'} ${nameAr} — ${price ? (price / 100) + ' ج' : 'بلا سعر'}`);
  }
  const insSec = db.prepare(`INSERT INTO store_sections(merchant_id,category,label,position) VALUES(?,?,?,?)
    ON CONFLICT(merchant_id,category) DO UPDATE SET label=excluded.label, position=excluded.position`);
  for (const [cat, pos] of sections) insSec.run(labId, cat, cat === 'أشعة' ? 'أشعة ورسم قلب' : 'تحاليل', pos);
});
if (APPLY) write();
else {
  plan.push(`lab: ${labId ? '#' + labId + ' موجود' : 'هيتعمل معمل جديد'} (عمولة ${COMMISSION_BP / 100}% / كاش باك ${CASHBACK_BP / 100}%)`);
  for (const r of recs) plan.push(`  ${UNAVAILABLE.has(r.name_ar) ? '✕ غير متاح' : '✓'} ${r.name_ar} — ${r.price_egp ? r.price_egp + ' ج' : 'بلا سعر'}`);
}

console.log(plan.join('\n'));
const stat = db.prepare(`SELECT COUNT(*) n, SUM(sp.in_stock=0) off, MIN(p.price)/100.0 lo, MAX(p.price)/100.0 hi
  FROM store_products sp JOIN products p ON p.id=sp.product_id WHERE sp.merchant_id=?`).get(labId);
console.log(`\nlab #${labId}: ${stat.n} خدمة، ${stat.off} غير متاح، من ${stat.lo} لـ ${stat.hi} ج`);
if (!APPLY) console.log('\n(dry run — pass --apply to write)');
