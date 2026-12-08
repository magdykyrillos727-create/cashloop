const C = require('./core');
const q = x => Math.round(x * 100);
// [name, price, emoji, category, subcategory, unit]
const STORES = [
  { name: 'هايبر بني مزار', sector: 'hyper', emoji: '🛒', products: [
    ['أرز مصري', 38, '🍚', 'بقالة', 'حبوب', 'كجم'], ['زيت عباد الشمس', 78, '🫒', 'بقالة', 'زيوت', 'لتر'], ['سكر', 32, '🍬', 'بقالة', 'سكر وملح', 'كجم'],
    ['لبن كامل الدسم', 36, '🥛', 'ألبان', 'لبن', 'لتر'], ['مكرونة', 14, '🍝', 'بقالة', 'مكرونة', '٤٠٠ جم'], ['شاي', 85, '🍵', 'مشروبات', 'شاي', '٢٥٠ جم'] ] },
  { name: 'سوبر ماركت الأمل', sector: 'hyper', emoji: '🧺', products: [
    ['بيض', 140, '🥚', 'ألبان', 'بيض', '٣٠ بيضة'], ['جبنة رومي', 95, '🧀', 'ألبان', 'جبن', 'ربع كيلو'], ['عصير', 28, '🧃', 'مشروبات', 'عصائر', 'لتر'], ['منظف أرضيات', 45, '🧴', 'منظفات', 'منزل', 'عبوة'] ] },
  { name: 'صيدلية الشفاء', sector: 'pharmacy', emoji: '💊', products: [
    ['فيتامين سي', 90, '🍊', 'مكملات', 'فيتامينات', '٢٠ قرص'], ['مسكن للألم', 42, '💊', 'أدوية', 'مسكنات', '٢٤ قرص'], ['شراب كحة للأطفال', 55, '🧪', 'أدوية', 'أطفال', 'زجاجة'],
    ['كريم ترطيب', 120, '🧴', 'عناية', 'بشرة', 'عبوة'], ['واقي شمس', 180, '☀️', 'عناية', 'بشرة', 'عبوة'] ] },
  { name: 'محل الأناقة للملابس', sector: 'clothes', emoji: '👕', products: [
    ['تيشرت قطن', 250, '👕', 'ملابس', 'رجالي', 'قطعة'], ['بنطلون جينز', 450, '👖', 'ملابس', 'رجالي', 'قطعة'], ['حذاء رياضي', 650, '👟', 'أحذية', 'رجالي', 'زوج'], ['جاكيت شتوي', 900, '🧥', 'ملابس', 'شتوي', 'قطعة'] ] },
  { name: 'مطعم الأصيل', sector: 'restaurant', emoji: '🍽️', products: [
    ['وجبة كباب', 160, '🍖', 'مشويات', 'كباب', 'وجبة'], ['كشري كبير', 45, '🍲', 'أطباق', 'كشري', 'طبق'], ['فراخ مشوية', 140, '🍗', 'مشويات', 'فراخ', 'نص فرخة'], ['سلطة', 20, '🥗', 'أطباق', 'سلطات', 'طبق'] ] },
  { name: 'بيتزا بني مزار', sector: 'restaurant', emoji: '🍕', products: [
    ['بيتزا مارجريتا', 110, '🍕', 'بيتزا', 'كلاسيك', 'حجم وسط'], ['بيتزا مشكل جبن', 150, '🍕', 'بيتزا', 'جبن', 'حجم وسط'], ['بطاطس', 35, '🍟', 'جانبية', 'بطاطس', 'طبق'] ] },
];
function seed(db, { demoHistory = true, demo = true } = {}) {
  // demo=false (CASHLOOP_SEED=0): a clean start with only the owner's admin login, no shops, no test customer
  if (!demo) { if (!db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin'").get().n) C.addUser(db, { role: 'admin', name: 'المالك', username: 'admin', password: process.env.ADMIN_PASSWORD || 'admin123' }); return; }
  if (db.prepare('SELECT COUNT(*) n FROM merchants').get().n) return;
  const ids = STORES.map((s, si) => {
    const m = C.addMerchant(db, { ...s, is_demo: 1 });
    s.products.forEach(([n, p, e, cat, sub, unit], i) => C.addProduct(db, m, n, q(p), e, { sku: `M${m}-${String(i + 1).padStart(3, '0')}`, category: cat, subcategory: sub, unit }));
    return m;
  });
  // the demo pharmacy sells the painkiller by the strip or by the box, each unit with its own price:
  // the customer picks a unit and the invoice charges that unit's price, never one derived from the other
  const painkiller = db.prepare("SELECT id FROM products WHERE name='مسكن للألم'").get();
  if (painkiller) C.setUnits(db, painkiller.id, [
    { kind: 'strip', per_count: 12, price: q(22) },
    { kind: 'box', per_count: 24, price: q(42) },
  ]);
  const devPw = process.env.ADMIN_PASSWORD || 'admin123';
  const merchPw = process.env.MERCHANT_DEMO_PASSWORD || 'demo123';
  // one users table, four roles: admin, one login per merchant, one demo driver
  C.addUser(db, { role: 'admin', name: 'المالك', username: 'admin', password: devPw });
  ids.forEach(m => C.addUser(db, { role: 'merchant', name: 'تاجر ' + m, username: 'merchant' + m, password: merchPw, merchant_id: m }));
  const driverId = C.addDriver(db, { name: 'محمد السائق (تجريبي)', phone: '01000000002', vehicle: 'موتوسكيل', fee_per_order: 1000 });
  C.addUser(db, { role: 'driver', name: 'محمد السائق (تجريبي)', phone: '01000000002', username: 'driver1', password: merchPw, driver_id: driverId });
  const cust = C.addCustomer(db, '01000000001', 'كيرلس (تجريبي)');
  // a customer row needs its sign-in row, or a fresh database has a customer nobody can log in as
  C.migrateUsers(db);
  C.setCustomerPassword(db, cust.id, process.env.CUSTOMER_DEMO_PASSWORD || 'demo123');
  if (!demoHistory) return;
  // The demo customer already holds a matched pass. The seed does not invent a transfer number to sell it
  // through: a pack with no address to send money to is not a pack anyone can buy.
  const ts0 = new Date().toISOString();
  db.prepare(`INSERT INTO pack_purchases(customer_id,price,deliveries,method,reference,status,verified,created_at,verified_at,granted_at)
    VALUES(?,?,?,'instapay','DEMO-0001','active',1,?,?,?)`).run(cust.id, C.setting(db, 'pack_price'), C.setting(db, 'pack_deliveries'), ts0, ts0, ts0);
  db.prepare('UPDATE customers SET remaining_deliveries=remaining_deliveries+? WHERE id=?').run(C.setting(db, 'pack_deliveries'), cust.id);
  const prod = (m, i) => db.prepare('SELECT product_id id FROM store_products WHERE merchant_id=? ORDER BY product_id LIMIT 1 OFFSET ?').get(m, i).id;
  const o1 = C.createOrder(db, cust.id, { merchant_id: ids[0], items: [{ product_id: prod(ids[0], 1), qty: 10 }, { product_id: prod(ids[0], 0), qty: 10 }] }); C.completeOrderAndSettle(db, o1);
  const o2 = C.createOrder(db, cust.id, { merchant_id: ids[2], items: [{ product_id: prod(ids[2], 0), qty: 1 }, { product_id: prod(ids[2], 3), qty: 1 }] }); C.completeOrderAndSettle(db, o2);
  const o3 = C.createOrder(db, cust.id, { merchant_id: ids[4], items: [{ product_id: prod(ids[4], 3), qty: 1 }], use_wallet: true }); C.completeOrderAndSettle(db, o3);
  C.settleMerchant(db, ids[0]);
}
module.exports = { seed, STORES };
