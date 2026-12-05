// Voice ordering: the assistant's function-calling layer.
// The model (or the local intent router when there is no model call) may only use these tools.
// add_to_cart / set_quantity / remove_line change the local cart on the phone; read_invoice reads it
// back; place_order is the single mutating call and needs the confirm token for the cart on screen.
const crypto = require('crypto');
const C = require('./core');
const { norm, searchRanked } = require('./text');
const IMG = require('./images');

const TOOL_SPECS = [
  { name: 'search_products', description: 'Find products in the catalogue by words and attributes (colour, size, gender, price ceiling).',
    parameters: { type: 'object', properties: { query: { type: 'string' }, colour: { type: 'string' }, size: { type: 'string' }, gender: { type: 'string' }, max_price: { type: 'number' }, sectors: { type: 'array' } }, required: ['query'] } },
  { name: 'add_to_cart', description: 'Add a product (and variant) to the cart.', parameters: { type: 'object', properties: { product_id: { type: 'number' }, variant_id: { type: 'number' }, qty: { type: 'number' }, merchant_id: { type: 'number' } }, required: ['product_id'] } },
  { name: 'set_quantity', description: 'Set the quantity of a cart line by its 1-based number.', parameters: { type: 'object', properties: { line: { type: 'number' }, qty: { type: 'number' } }, required: ['line', 'qty'] } },
  { name: 'remove_line', description: 'Remove a cart line by its 1-based number.', parameters: { type: 'object', properties: { line: { type: 'number' } }, required: ['line'] } },
  { name: 'read_invoice', description: 'Read the current invoice back: lines, quantities, total.', parameters: { type: 'object', properties: {} } },
  // The token is not declared required because the first attempt is made without one on purpose: the runner
  // answers needs_readback and the assistant reads the invoice before asking for the confirmation. The token
  // itself is still checked in the runner, against the read-back token by voice and the cart token on screen.
  { name: 'place_order', description: 'Place the order. Only after the customer confirms the invoice they can see.',
    parameters: { type: 'object', properties: { confirm_token: { type: 'string' }, address: { type: 'string' }, use_wallet: { type: 'boolean' }, voice: { type: 'boolean' } } } },
];

// --- attribute vocabulary: Egyptian words -> catalogue attributes -----------------------------
const COLOURS = {
  'ابيض': 'white', 'بيضا': 'white', 'بيضه': 'white', 'اسود': 'black', 'سودا': 'black', 'سوده': 'black',
  'احمر': 'red', 'حمرا': 'red', 'ازرق': 'blue', 'زرقا': 'blue', 'اخضر': 'green', 'خضرا': 'green',
  'اصفر': 'yellow', 'صفرا': 'yellow', 'رمادي': 'grey', 'رمادى': 'grey', 'بيج': 'beige', 'بني': 'brown',
  'بنفسجي': 'purple', 'وردي': 'pink', 'بينك': 'pink', 'كحلي': 'navy', 'تركواز': 'turquoise', 'اوف وايت': 'off white',
};
const TYPES = {
  'تيشيرت': ['تيشيرت', 'تيشرت', 'تي شيرت', 't-shirt', 'tshirt', 't shirt'], 'تيشرت': ['تيشيرت', 'تيشرت', 'تي شيرت', 't-shirt', 'tshirt', 't shirt'],
  'كوتشي': ['كوتشي', 'كوتشى', 'حذاء', 'sneaker', 'trainer', 'shoe'], 'كوتشى': ['كوتشي', 'كوتشى', 'حذاء', 'sneaker', 'shoe'], 'جزمة': ['جزمة', 'حذاء', 'shoe'],
  'بنطلون': ['بنطلون', 'pants', 'trouser', 'jeans'], 'قميص': ['قميص', 'shirt'], 'هودي': ['هودي', 'hoodie'],
  'فستان': ['فستان', 'dress'], 'جاكيت': ['جاكيت', 'jacket'], 'شبشب': ['شبشب', 'slipper', 'sandal'],
  'شراب': ['شراب', 'sock'], 'كاب': ['كاب', 'cap'], 'شنطة': ['شنطة', 'bag'], 'حزام': ['حزام', 'belt'],
};
const GENDER = { 'رجالي': 'men', 'حريمي': 'women', 'نسائي': 'women', 'ولادي': 'kids', 'بناتي': 'kids', 'اطفال': 'kids', 'ستاتي': 'women' };
const SIZES = new Set(['xs', 's', 'm', 'l', 'xl', 'xxl', '2xl', '3xl', 's/m', 'm/l']);

const colourOf = t => { for (const [ar, en] of Object.entries(COLOURS)) if (norm(t).includes(norm(ar))) return en; return null; };
const typesOf = t => { const out = []; for (const [ar, list] of Object.entries(TYPES)) if (norm(t).includes(norm(ar))) out.push(...list); return out; };
const genderOf = t => { for (const [ar, g] of Object.entries(GENDER)) if (norm(t).includes(norm(ar))) return g; return null; };
const sizeOf = t => { const m = norm(t).match(/\b(xs|s|m|l|xl|xxl|2xl|3xl)\b/); if (m) return m[1]; const n = norm(t).match(/\b(3[5-9]|4[0-6])\b/); return n ? n[1] : null; };

// --- cart helpers ----------------------------------------------------------------------------
// A basket can hold lines from more than one store, so every line carries its own store and the cart's
// merchant_id is only the first line's store, kept for older clients. Nothing here ever empties the
// basket because a new line came from somewhere else.
const normCart = cart => {
  const fallback = cart && cart.merchant_id ? +cart.merchant_id : null;
  // a weighed line keeps its decimals (0.5 kg); everything else is whole pieces. The store's unit decides,
  // which is why the quantity is only rounded here and validated against the product in the tool itself.
  const items = ((cart && cart.items) || []).map(i => ({ merchant_id: i.merchant_id ? +i.merchant_id : fallback,
    product_id: +i.product_id, variant_id: i.variant_id ? +i.variant_id : null,
    qty: Math.round(Math.max(0, +i.qty || 0) * 1000) / 1000 })).filter(i => i.product_id && i.qty > 0);
  return { merchant_id: items.length ? items[0].merchant_id : fallback, items };
};

function secret(db) {
  const row = db.prepare("SELECT value FROM settings WHERE key='confirm_secret'").get();
  if (row && row.value) return row.value;
  const made = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run('confirm_secret', made);
  return made;
}
function cartToken(db, customer_id, cart) {
  const c = normCart(cart);
  const payload = [customer_id, c.items.map(i => `${i.merchant_id || 0}:${i.product_id}:${i.variant_id || 0}:${i.qty}`).sort().join(',')].join('|');
  return crypto.createHmac('sha256', secret(db)).update(payload).digest('hex').slice(0, 32);
}
// A spoken confirmation is only accepted against this token: it is issued after the assistant has read the
// total and the store back, so "تأكيد" said to a sentence nobody has read out cannot spend money.
function armedToken(db, customer_id, cart) {
  const c = normCart(cart);
  const payload = ['readback', customer_id, c.items.map(i => `${i.merchant_id || 0}:${i.product_id}:${i.variant_id || 0}:${i.qty}`).sort().join(',')].join('|');
  return crypto.createHmac('sha256', secret(db)).update(payload).digest('hex').slice(0, 32);
}

// --- tool implementations --------------------------------------------------------------------
function searchProducts(db, args) {
  const q = String(args.query || '');
  const colour = args.colour || colourOf(q);
  const size = args.size || sizeOf(q);
  const gender = args.gender || genderOf(q);
  // شراب is socks on a clothes shelf and syrup in a pharmacy. When the sentence is about
  // medicine the garment filter must stay out of it, or a request for syrup is filtered to socks.
  const T0 = require('./text');
  const types = T0.pharmacyQuery(q) ? [] : typesOf(q);
  const maxPrice = args.max_price ? Math.round(+args.max_price * 100) : null;   // EGP in, piastres internally
  const sectors = Array.isArray(args.sectors) && args.sectors.length ? args.sectors : null;
  let rows = db.prepare(`SELECT p.id product_id, p.sku, p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.unit, p.emoji, p.image_url,
      COALESCE(sp.price,p.price) price, sp.merchant_id, m.name merchant_name, m.sector, m.show_cashback, m.cashback_bp,
      p.rx, p.controlled, sp.rx store_rx
    FROM products p JOIN store_products sp ON sp.product_id=p.id JOIN merchants m ON m.id=sp.merchant_id
    WHERE m.active=1 AND p.active=1 AND COALESCE(sp.in_stock,1)=1 AND COALESCE(p.name_ar,'') NOT LIKE '%ملغى%'`).all();
  const hay = r => norm([r.name_ar, r.name_en, r.name, r.category, r.subcategory].filter(Boolean).join(' '));
  let list = sectors ? rows.filter(r => sectors.includes(r.sector)) : rows;
  // A garment or shoe word is a hard filter: "تيشيرت" must not fall back to pastry.
  const hasTerm = (h, x) => /[a-z]/.test(x) ? new RegExp('(^|[^a-z])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(h) : h.includes(x);
  if (types.length) list = list.filter(r => types.some(x => hasTerm(hay(r), norm(x))));
  if (gender) list = list.filter(r => hay(r).includes(norm(gender)) || !/men|women|kids/.test(hay(r)));
  if (q && !types.length) {
    // everyday groceries are looked for on the grocery shelf first; a pharmacy row that shares a word
    // ("سكر" as glucose, "ارز" inside a supplement name) must not answer a grocery question
    const TXT = require('./text');
    const before = list;
    if (TXT.groceryQuery(q) && !TXT.pharmacyQuery(q)) { const g = list.filter(r => r.sector === 'hyper'); if (g.length) list = g; }
    else if (TXT.pharmacyQuery(q)) { const ph = list.filter(r => r.sector === 'pharmacy'); if (ph.length) list = ph; }
    // no match means no results - never fall back to the whole catalogue
    list = searchRanked(list, q);
    // ...but the shelf hint must not hide the item: "بطاطس" is a grocery word and the only potatoes on the
    // shelves are on a restaurant menu, so a narrowed search that finds nothing is retried on every shelf.
    if (!list.length && before !== list) list = searchRanked(before, q);
    // A form word describes the medicine, it is not its name: when the whole phrase finds nothing, the
    // drug word alone is the honest answer instead of an empty shelf.
    if (!list.length) {
      const FORM = new Set(['مرهم', 'مرهمه', 'كريم', 'شراب',
        'اقراص', 'قرص', 'كبسولات', 'كبسوله',
        'لبوس', 'تحاميل', 'حقن', 'امبولات',
        'نقط', 'قطره', 'قطرات', 'جل', 'بخاخ',
        'فيال', 'اكياس', 'فوار', 'شريط']);
      const toks = T0.queryTokens(q), kept = toks.filter(w => !FORM.has(T0.canonWord(w)) && !FORM.has(w));
      if (kept.length && kept.length < toks.length) list = searchRanked(before, kept.join(' '));
    }
    // if something matches the word as a whole word, drop items that only contain it inside another
    // word ("تونة" must not answer with a كرتونة)
    const TXT2 = require('./text');
    const rawQ = TXT2.queryTokens(q), qw = rawQ.map(TXT2.canonWord);
    if (rawQ.length) {
      const wholeOf = r => norm([r.name_ar, r.name, r.name_en, r.category].filter(Boolean).join(' '));
      const has = (r, w) => wholeOf(r).split(' ').includes(w);
      const wholeHit = r => rawQ.some(w => has(r, w)) || qw.some(w => has(r, w));
      if (list.some(wholeHit)) list = list.filter(wholeHit);
    }
  }
  // "مسكن للصداع" is a need, not a product name: when the whole phrase matches nothing, the
  // pharmacy word alone is the honest answer instead of an empty shelf.
  if (!list.length && q) {
    const T3 = require('./text');
    const ph = T3.queryTokens(q).map(T3.canonWord).find(w => T3.PHARMACY.has(w) || T3.PHARMACY.has(T3.canonWord(w.replace(/^ال/, ''))));
    if (ph) list = searchRanked(rows.filter(r => r.sector === 'pharmacy'), ph);
  }
  if (maxPrice) list = list.filter(r => r.price <= maxPrice);
  // variant-level colour/size filtering for clothing and shoes
  const COLOUR_AR = { white: 'ابيض', black: 'اسود', red: 'احمر', blue: 'ازرق', green: 'اخضر', yellow: 'اصفر', grey: 'رمادي', beige: 'بيج', brown: 'بني', purple: 'بنفسجي', pink: 'وردي', navy: 'كحلي' };
  list = list.map(r => { const vs = C.variantsFor(db, r.product_id); return vs.length ? { ...r, variants: vs } : r; })
    .filter(r => {
      if (!r.variants) return !colour;   // a product with no variants cannot satisfy a colour request
      const ok = r.variants.filter(v => {
        const vh = norm([v.colour, v.colour_ar].join(' '));
        const colourOk = !colour || vh.includes(norm(colour)) || vh.includes(norm(COLOUR_AR[colour] || colour));
        const sizeOk = !size || norm(v.size) === norm(size);
        return colourOk && sizeOk && v.stock > 0;
      });
      r.matching_variants = ok; return ok.length > 0;
    });
  // relevance order wins when the customer typed words; price order only for a bare browse
  if (!q || types.length) list.sort((a, b) => a.price - b.price);
  return { count: list.length, items: list.slice(0, 12).map(r => ({ ...r, image_url: IMG.imageFor(r, r.sector) })) };
}

// The invoice for the basket. A basket can hold more than one store now, so the lines are priced from
// each line's own store, every store keeps its own cashback rate, and the invoice is still one total,
// one delivery charge and one cash payment. `merchant` is set only when there is a single store.
function invoice(db, customer_id, cart) {
  const c = normCart(cart);
  if (!c.items.length) return { lines: [], stores: [], counts: [], total: 0, cashback: 0, merchant_id: null, merchant: null, merchant_count: 0 };
  const byStore = new Map();
  const lines = [];
  for (const it of c.items) {
    const p = db.prepare(`SELECT p.id, p.name, p.name_ar, p.name_en, p.emoji, p.image_url, p.unit, COALESCE(p.price_on_request,0) price_on_request,
        COALESCE(sp.price,p.price) price
      FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE sp.merchant_id=? AND p.id=?`).get(it.merchant_id, it.product_id);
    if (!p) continue;
    const v = it.variant_id ? C.variantsFor(db, it.product_id).find(x => x.id === it.variant_id) : null;
    // a price-on-request item is not free: it never enters the total and the card says the pharmacist confirms it
    const por = p.price_on_request ? 1 : 0;
    const line = por ? 0 : C.lineTotal(p.price, it.qty);
    if (!byStore.has(it.merchant_id)) {
      const m = db.prepare('SELECT id,name,emoji,sector,show_cashback,cashback_bp FROM merchants WHERE id=?').get(it.merchant_id) || {};
      byStore.set(it.merchant_id, { merchant_id: it.merchant_id, name: m.name, emoji: m.emoji, sector: m.sector,
        show_cashback: m.show_cashback == null ? 1 : m.show_cashback, cashback_bp: m.cashback_bp || 0, lines: [], gross: 0, cashback: 0 });
    }
    const st = byStore.get(it.merchant_id);
    const row = { product_id: p.id, variant_id: it.variant_id, qty: it.qty, name: p.name_ar || p.name, name_en: p.name_en, price: por ? 0 : p.price, line,
      price_on_request: por, unit: p.unit || null, merchant_id: it.merchant_id, merchant: st.name,
      variant: v ? C.variantLabel(v) : null, emoji: p.emoji, image_url: IMG.imageFor(p, st.sector) };
    lines.push(row); st.lines.push(row); st.gross += line;
  }
  const stores = [...byStore.values()].filter(st => st.lines.length);
  // What will actually be credited, store by store. A store can credit cashback without advertising it
  // (the pharmacy does), so the invoice must still show the amount the wallet will receive, or the
  // spoken total and the ledger would disagree.
  for (const st of stores) st.cashback = st.cashback_bp ? C.pct(st.gross, st.cashback_bp) : 0;
  const total = stores.reduce((a, st) => a + st.gross, 0);
  const cb = stores.reduce((a, st) => a + st.cashback, 0);
  const one = stores.length === 1 ? stores[0] : null;
  const inv = { merchant_id: one ? one.merchant_id : null, merchant: one ? one.name : null, merchant_count: stores.length,
    stores: stores.map(st => ({ merchant_id: st.merchant_id, name: st.name, emoji: st.emoji, sector: st.sector, gross: st.gross, cashback: st.cashback,
      cashback_bp: st.cashback_bp, show_cashback: st.show_cashback, lines: st.lines.map(l => ({ product_id: l.product_id, name: l.name, qty: l.qty, line: l.line })) })),
    lines, counts: C.basketCounts(lines), total, cashback: cb, show_cashback: stores.some(st => st.show_cashback) ? 1 : 0,
    cashback_bp: one ? one.cashback_bp : 0 };
  // a line shows its share only where the store advertises cashback; elsewhere it is one amount on the invoice
  const shown = inv.lines.filter(l => {
    const st = stores.find(x => x.merchant_id === l.merchant_id);
    return st && st.show_cashback;
  });
  const shownCb = stores.filter(st => st.show_cashback).reduce((a, st) => a + st.cashback, 0);
  const shownTotal = shown.reduce((a, l) => a + (l.price_on_request ? 0 : l.line), 0);
  inv.lines.forEach(l => { l.cb = 0; });
  if (shownTotal && shownCb) {
    shown.forEach(l => { l.cb = Math.floor(shownCb * l.line / shownTotal); });
    const paid = shown.reduce((a, l) => a + l.cb, 0);
    if (shownCb > paid) { const big = shown.reduce((a, b) => (b.line >= a.line ? b : a), shown[0]); if (big) big.cb += shownCb - paid; }
  }
  return inv;
}

// Per-line cashback for the cards in the conversation. The amounts add back to the invoice cashback exactly,
// with any rounding difference carried by the largest line, so the cards never disagree with the total.
function splitCashback(inv, total_cb) {
  const lines = inv.lines || [];
  const sum = lines.reduce((a, l) => a + (l.price_on_request ? 0 : l.line), 0);
  // total_cb is already the store's cashback on the invoice, so a line gets its share of that amount,
  // not the rate applied a second time
  lines.forEach(l => {
    l.cb = 0;
    if (!inv.show_cashback || !total_cb || l.price_on_request || !sum) return;
    l.cb = Math.floor(total_cb * l.line / sum);
  });
  const paid = lines.reduce((a, l) => a + l.cb, 0);
  if (total_cb > paid) {
    const big = lines.filter(l => !l.price_on_request).reduce((a, b) => (b.line >= a.line ? b : a), lines[0]);
    if (big) big.cb += total_cb - paid;
  }
  return inv;
}

// Runs one tool call. ctx: { db, customer_id, cart, confirm_token }
function runTool(name, args, ctx) {
  const { db, customer_id } = ctx;
  let cart = normCart(ctx.cart);
  switch (name) {
    case 'search_products': return { name, result: searchProducts(db, args || {}) };
    case 'add_to_cart': {
      const pid = +args.product_id;
      // the scheduled list never enters a basket, whoever calls this: the refusal is the product's own flag
      {
        const guard = db.prepare('SELECT controlled, name_ar, name FROM products WHERE id=?').get(pid);
        if (guard && Number(guard.controlled) === 1) return { name, error: `${guard.name_ar || guard.name} من الأدوية المخدرة المدرجة في الجدول، ومش بتتباع ولا بتتوصّل` };
      }
      const urow = db.prepare('SELECT unit FROM products WHERE id=?').get(pid) || {};
      const qty = C.saleQty(args.qty || 1, urow.unit) || 1;
      // the store that was searched is the store the customer means: a product can sit in more than one
      // store, and taking an arbitrary row would silently swap the basket to another store
      const p = (args.merchant_id && db.prepare('SELECT merchant_id FROM store_products WHERE product_id=? AND merchant_id=?').get(pid, +args.merchant_id))
        || db.prepare('SELECT merchant_id FROM store_products WHERE product_id=? LIMIT 1').get(pid);
      if (!p) return { name, error: 'المنتج مش موجود' };
      const vs = C.variantsFor(db, pid);
      // a caller sometimes hands the whole variant row instead of its id; taking +object gives NaN and the
      // line silently falls back to the first size in stock, which is the wrong shoe. Read the id, or none.
      const rawVid = args.variant_id && typeof args.variant_id === 'object' ? (args.variant_id.id != null ? args.variant_id.id : args.variant_id.variant_id) : args.variant_id;
      let vid = rawVid != null && Number.isFinite(+rawVid) ? +rawVid : null;
      if (vs.length && !vid) { const pick = vs.find(v => v.stock > 0); if (!pick) return { name, error: 'مفيش مقاس متاح' }; vid = pick.id; }
      const line = cart.items.find(i => i.product_id === pid && (i.variant_id || null) === (vid || null) && i.merchant_id === p.merchant_id);
      if (line) line.qty += qty; else cart.items.push({ merchant_id: p.merchant_id, product_id: pid, variant_id: vid, qty });
      cart.merchant_id = cart.items[0].merchant_id;
      return { name, cart, result: { added: pid, qty } };
    }
    case 'set_quantity': {
      const i = Math.floor(+args.line) - 1;
      const cur = cart.items[i]; if (!cur) return { name, error: 'مفيش سطر بالرقم ده' };
      const urow = db.prepare('SELECT unit FROM products WHERE id=?').get(cur.product_id) || {};
      const qty = C.saleQty(args.qty, urow.unit);
      if (!cart.items[i]) return { name, error: 'مفيش سطر بالرقم ده' };
      if (qty === 0) cart.items.splice(i, 1); else cart.items[i].qty = qty;
      return { name, cart, result: { line: i + 1, qty } };
    }
    case 'remove_line': {
      const i = Math.floor(+args.line) - 1;
      if (!cart.items[i]) return { name, error: 'مفيش سطر بالرقم ده' };
      cart.items.splice(i, 1);
      return { name, cart, result: { removed: i + 1 } };
    }
    case 'read_invoice': return { name, cart, result: invoice(db, customer_id, cart) };
    case 'place_order': {
      const want = String(args.confirm_token || '');
      const expected = cartToken(db, customer_id, cart);
      // by voice the only accepted token is the one issued with the read-back, never the plain cart token
      const armed = armedToken(db, customer_id, cart);
      if (args.voice && want !== armed) return { name, error: 'لازم أقرألك الفاتورة الأول: قول "الفاتورة" وبعدها "تأكيد"', needs_readback: true };
      if (!want || want !== expected && want !== armed) return { name, error: 'السلة اتغيرت، راجع الفاتورة تاني', stale: true };
      if (!cart.merchant_id || !cart.items.length) return { name, error: 'السلة فاضية' };
      const addr = String(args.address || ctx.address || '').trim();
      if (!addr) return { name, error: 'محتاج عنوان التوصيل الأول' };
      // one order for one store, a group of sub-orders when the basket spans stores: same money either way
      const lines = cart.items.map(i => ({ merchant_id: i.merchant_id, product_id: i.product_id, variant_id: i.variant_id, qty: i.qty }));
      const stores = [...new Set(lines.map(l => l.merchant_id))];
      let id, gid = null;
      if (stores.length > 1) { const g = C.createGroupOrder(db, customer_id, { lines, use_wallet: !!args.use_wallet, address: addr }); gid = g.group_id; id = g.order_ids[0]; }
      else id = C.createOrder(db, customer_id, { merchant_id: stores[0], items: lines.map(l => ({ product_id: l.product_id, variant_id: l.variant_id, qty: l.qty })), use_wallet: !!args.use_wallet, address: addr });
      const rows = db.prepare(`SELECT o.id,o.gross,o.cash_due,o.cashback,m.show_cashback FROM orders o JOIN merchants m ON m.id=o.merchant_id WHERE o.id=?`).get(id);
      // the whole basket's figures, summed across the sub-orders that were just created
      const all = gid ? db.prepare(`SELECT SUM(o.gross) gross, SUM(o.cash_due) cash_due, SUM(o.cashback) cashback, MAX(m.show_cashback) show_cashback
        FROM orders o JOIN merchants m ON m.id=o.merchant_id WHERE o.group_id=?`).get(gid) : null;
      const o = all || rows;
      return { name, result: { order_id: id, gross: o.gross, cash_due: o.cash_due, cashback: o.cashback, show_cashback: o.show_cashback }, cart: { merchant_id: null, items: [] } };
    }
    default: return { error: 'أداة غير معروفة: ' + name };
  }
}

module.exports = { TOOL_SPECS, runTool, cartToken, armedToken, invoice, splitCashback, normCart, searchProducts, colourOf, typesOf, genderOf, sizeOf };
