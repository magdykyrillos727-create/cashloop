const C = require('./core');
const q = x => Math.round(x * 100);
const STORES = [
  { name: 'هايبر بني مزار', sector: 'hyper', emoji: '🛒', products: [['أرز مصري ١ كجم', 38, '🍚'], ['زيت عباد الشمس ١ لتر', 78, '🫒'], ['سكر ١ كجم', 32, '🍬'], ['لبن كامل الدسم ١ لتر', 36, '🥛'], ['مكرونة ٤٠٠ جم', 14, '🍝'], ['شاي ٢٥٠ جم', 85, '🍵']] },
  { name: 'سوبر ماركت الأمل', sector: 'hyper', emoji: '🧺', products: [['بيض ٣٠ بيضة', 140, '🥚'], ['جبنة رومي ربع كيلو', 95, '🧀'], ['عصير ١ لتر', 28, '🧃'], ['منظف أرضيات', 45, '🧴']] },
  { name: 'صيدلية الشفاء', sector: 'pharmacy', emoji: '💊', products: [['فيتامين سي ٢٠ قرص', 90, '🍊'], ['مسكن للألم ٢٤ قرص', 42, '💊'], ['شراب كحة للأطفال', 55, '🧪'], ['كريم ترطيب', 120, '🧴'], ['واقي شمس', 180, '☀️']] },
  { name: 'محل الأناقة للملابس', sector: 'clothes', emoji: '👕', products: [['تيشرت قطن', 250, '👕'], ['بنطلون جينز', 450, '👖'], ['حذاء رياضي', 650, '👟'], ['جاكيت شتوي', 900, '🧥']] },
  { name: 'مطعم الأصيل', sector: 'restaurant', emoji: '🍽️', products: [['وجبة كباب', 160, '🍖'], ['كشري كبير', 45, '🍲'], ['فراخ مشوية', 140, '🍗'], ['سلطة', 20, '🥗']] },
  { name: 'بيتزا بني مزار', sector: 'restaurant', emoji: '🍕', products: [['بيتزا مارجريتا', 110, '🍕'], ['بيتزا مشكل جبن', 150, '🍕'], ['بطاطس', 35, '🍟']] },
];
function seed(db, { demoHistory = true } = {}) {
  if (db.prepare('SELECT COUNT(*) n FROM merchants').get().n) return;
  const ids = STORES.map(s => { const m = C.addMerchant(db, s); s.products.forEach(([n, p, e]) => C.addProduct(db, m, n, q(p), e)); return m; });
  const cust = C.addCustomer(db, '01000000001', 'كيرلس (تجريبي)');
  if (!demoHistory) return;
  const prod = (m, i) => db.prepare('SELECT id FROM products WHERE merchant_id=? ORDER BY id LIMIT 1 OFFSET ?').get(m, i).id;
  // Real flow, not hand-made balances: a few delivered orders, one paying partly from wallet.
  const o1 = C.placeOrder(db, cust.id, { merchant_id: ids[0], items: [{ product_id: prod(ids[0], 1), qty: 10 }, { product_id: prod(ids[0], 0), qty: 10 }] }); C.deliverOrder(db, o1);
  const o2 = C.placeOrder(db, cust.id, { merchant_id: ids[2], items: [{ product_id: prod(ids[2], 0), qty: 1 }, { product_id: prod(ids[2], 3), qty: 1 }] }); C.deliverOrder(db, o2);
  const o3 = C.placeOrder(db, cust.id, { merchant_id: ids[4], items: [{ product_id: prod(ids[4], 3), qty: 1 }], use_wallet: true }); C.deliverOrder(db, o3);
  C.settleMerchant(db, ids[0]);
}
module.exports = { seed, STORES };
