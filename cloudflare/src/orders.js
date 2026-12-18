// The order path. Everything that changes order state or money goes through the
// functions in this file and src/wallet.js — no route edits a number directly.
//
// Shape of a placement (all inside one D1 batch, which is a transaction):
//   1. re-price the cart from products (never trust the snapshot for charging)
//   2. insert order + order_items + first order_event
//   3. if paying from the wallet, the SPEND entry is written in the same batch,
//      and it can only be written if the derived balance covers it
//   4. close the cart
// If any statement in the batch fails, none of it applies.

import { creditCashback, spendFromWallet, balanceCents, keyFor } from './wallet.js';
import { nextPass, spendPassStatement, passLeft } from './passes.js';

const DELIVERY_FEE_CENTS = 2000;   // the 20 EGP delivery line, charged when no pass pays for it

export function publicId() {
  // short, human-readable, and not guessable from another order
  const t = Date.now().toString(36).toUpperCase().slice(-5);
  const r = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().slice(0, 4);
  return `CL-${t}${r}`;
}

async function priceCart(env, cartId, frozen) {
  const ids = frozen && JSON.stringify(frozen);
  const source = frozen
    ? `(SELECT json_extract(value,'$.product_id') product_id, json_extract(value,'$.variant_id') variant_id,
               json_extract(value,'$.qty') qty, json_extract(value,'$.unit_price_cents') shown FROM json_each(?))`
    : `(SELECT product_id,variant_id,qty,NULL shown FROM cart_items WHERE cart_id=?)`;
  const rows = await env.DB.prepare(
    `SELECT ci.product_id, ci.variant_id, ci.qty, ci.shown, p.id AS real_id, p.name_ar, p.name_en, p.in_stock,
            p.cashback_kind, p.cashback_value, pv.size AS variant_size, pv.id AS real_variant, pv.stock AS variant_stock,
            COALESCE(p.hidden,0) AS hidden, p.price_on_request, p.merchant_id,
            cr.kind AS cat_cashback_kind, cr.value AS cat_cashback_value,
            COALESCE(pv.price_cents, p.price_cents) AS price_cents
       FROM ${source} ci
       LEFT JOIN products p ON p.id = ci.product_id
       LEFT JOIN product_variants pv ON pv.id = ci.variant_id AND pv.product_id=p.id
       LEFT JOIN cashback_rules cr ON cr.merchant_id = p.merchant_id AND cr.category = COALESCE(p.category, '')`
  ).bind(ids || cartId).all();
  const items = rows.results || [];
  let subtotal = 0;
  const lines = [];
  const moved = [];
  for (const r of items) {
    if (frozen && (!r.real_id || r.hidden)) return { error: 'المنتج مش موجود', code: 404, rule: 'gone' };
    if (frozen && (!r.in_stock || (r.variant_id && (!r.real_variant || Number(r.variant_stock) < r.qty)))) return { error: 'الكمية أو الوحدة المطلوبة مش متوفرة', code: 409, rule: 'stock' };
    if (frozen && r.price_cents !== r.shown) moved.push({ product_id: r.product_id, variant_id: r.variant_id, shown: r.shown, now: r.price_cents });
    // A row that is not in the database at all is not the same as a row that is out of stock, and the message
    // has to say which: a missing row left the name empty («المنتج  مش متوفر»), which reads as a bug to the
    // customer. Both refuse the order; neither ever charges for a row the database does not hold.
    if (!r.real_id) return { error: 'المنتج مش موجود', code: 404, rule: 'gone' };
    if (r.hidden || !r.in_stock) return { error: `المنتج ${r.name_ar} مش متوفر`, code: 409 };
    // A price on request is not a price. The pharmacist confirms it before the order, and an order
    // that quietly charged zero for a medicine would be worse than a refusal.
    if (r.price_on_request) {
      return { error: `سعر ${r.name_ar} عند الطلب: الصيدلي يأكده قبل الطلب. شيله من السلة أو كلّم الصيدلية.`, code: 409 };
    }
    const line = Math.round(r.price_cents * Math.round(r.qty * 1000) / 1000);
    subtotal += line;
    lines.push({ ...r, line_total_cents: line });
  }
  if (moved.length) return { error: 'الأرقام اتغيرت، راجع الفاتورة تاني', code: 409, rule: 'price_changed', lines: moved };
  if (!lines.length) return { error: 'السلة فاضية', code: 400 };
  return { items: lines, subtotal };
}

// Cashback on one line, in three steps and no more: the product's own setting, else its category's, else
// the shop's rate. A setting is a percentage in basis points (300 = 3%) or a fixed amount in piasters per
// unit. It is always on the goods, never on the delivery fee; a wallet-paid order earns none, as before.
export function lineCashbackCents(line, merchantBp) {
  const qty = Math.max(0.05, Number(line && line.qty) || 1);
  const gross = line && line.line_total_cents != null
    ? Number(line.line_total_cents)
    : Math.round((Number(line && line.price_cents) || 0) * qty);
  let kind = line && line.cashback_kind ? String(line.cashback_kind) : '';
  let val = Number(line && line.cashback_value);
  if (!kind) {
    kind = line && line.cat_cashback_kind ? String(line.cat_cashback_kind) : '';
    val = Number(line && line.cat_cashback_value);
  }
  if (kind === 'percent' && Number.isFinite(val) && val > 0) return Math.floor((gross * Math.min(val, 10000)) / 10000);
  if (kind === 'amount' && Number.isFinite(val) && val > 0) return Math.min(Math.floor(Math.round(val) * Math.round(qty * 1000) / 1000), gross);
  return Math.floor((gross * (Number(merchantBp) || 0)) / 10000);
}

// The one sentence the wallet rule is: the whole order from the wallet, or nothing. A part-payment
// would need a second settlement rule (what happens to the rest if the cash never arrives), and the app
// has none - so this is a rule, not a balance check that happens to fail.
export const WALLET_RULE = 'الطلب من المحفظة يا كله من المحفظة يا يترفض';

export async function placeOrder(env, { userId, cartId, merchantId, address, payment, idemKey, frozen, shownTotal }) {
  if (!frozen) {
    const cart = await env.DB.prepare('SELECT * FROM carts WHERE id=?').bind(cartId).first();
    if (!cart) return { error: 'السلة مش موجودة', code: 404 };
    if (cart.user_id && cart.user_id !== userId) return { error: 'السلة مش بتاعتك', code: 403 };
    if (cart.status !== 'open') return { error: 'السلة اتقفلت', code: 409 };
  }
  const priced = await priceCart(env, cartId, frozen?.items || shownTotal?.items);
  if (priced.error) return priced;

  // One basket can hold several stores. It is still one order, one delivery charge and one
  // payment: the customer is never charged delivery twice for one basket. A merchantId is
  // accepted for the single-store path and filters the basket to that store.
  let lines = priced.items;
  if (merchantId) {
    lines = lines.filter(l => l.merchant_id === Number(merchantId));
    if (!lines.length) return { error: 'مفيش حاجة من المحل ده في السلة', code: 400 };
  }

  const groups = new Map();
  for (const l of lines) {
    const g = groups.get(l.merchant_id) || { merchant_id: l.merchant_id, gross: 0, lines: [] };
    g.gross += l.line_total_cents;
    g.lines.push(l);
    groups.set(l.merchant_id, g);
  }

  // Rates come from the stores themselves, read now, not from anything the client sent.
  const ids = [...groups.keys()];
  const merchants = await env.DB.prepare(
    `SELECT id, name, cashback_bp, sector, pickup FROM merchants WHERE id IN (${ids.map(() => '?').join(',')})`
  ).bind(...ids).all();
  const byId = new Map((merchants.results || []).map(m => [m.id, m]));
  for (const id of ids) if (!byId.has(id)) return { error: `المحل ${id} مش موجود`, code: 404 };

  let subtotal = 0, cashback = 0;
  for (const g of groups.values()) {
    const m = byId.get(g.merchant_id);
    // Lines with no setting are summed first and floored once - exactly the old arithmetic - and a line
    // that carries its own setting is priced on its own.
    const own1 = (l) => l.cashback_kind || l.cat_cashback_kind;
    const plain = g.lines.filter((l) => !own1(l)).reduce((a, l) => a + l.line_total_cents, 0);
    const own = g.lines.filter(own1).reduce((a, l) => a + lineCashbackCents(l, m.cashback_bp), 0);
    g.cashback = Math.floor((plain * (m.cashback_bp || 0)) / 10000) + own;
    subtotal += g.gross;
    cashback += g.cashback;
  }

  // Delivery is charged once for the basket. A basket that is all lab collection is paid at the
  // lab, so it carries no delivery line.
  const allCollectOnly = [...groups.values()].every(g => {
    const m = byId.get(g.merchant_id);
    return m.sector === 'lab' || m.pickup === 1;
  });
  // The pass pays for the delivery when the customer has one left: the order carries no 20 EGP line,
  // and the delivery is taken off the pass inside the same batch that creates the order.
  const pass = allCollectOnly ? null : await nextPass(env, userId);
  const passId = pass ? pass.id : null;
  const deliveryFee = allCollectOnly ? 0 : (passId ? 0 : DELIVERY_FEE_CENTS);
  const total = subtotal + deliveryFee;
  if (frozen && (subtotal !== frozen.subtotal || deliveryFee !== frozen.delivery || total !== frozen.total)) {
    return { error: 'الإجمالي أو التوصيل اتغير، راجع الفاتورة تاني', code: 409, rule: 'price_changed' };
  }
  // Cashback is earned on cash actually paid. An order paid from the wallet is paid with money the
  // customer already holds, so it earns none; the cash share of an order is all of it or none of it.
  if (payment === 'wallet') cashback = 0;
  if (shownTotal && (subtotal !== shownTotal.subtotal || deliveryFee !== shownTotal.delivery || total !== shownTotal.total || cashback !== shownTotal.cashback)) {
    return { error: 'الإجمالي أو التوصيل أو الكاش باك اتغير. راجع الفاتورة تاني.', code: 409, rule: 'price_changed' };
  }
  const merchantCount = groups.size;
  const singleMerchant = merchantCount === 1 ? ids[0] : null;   // null: this basket spans stores

  // A double tap must be harmless even if the UI guard misses: the same idem_key can only ever
  // make one order. The unique index on (user_id, idem_key) is what enforces it, and a losing
  // second write finds the first order and returns it instead of charging again.
  if (idemKey) {
    const already = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? AND idem_key=?').bind(userId, idemKey).first();
    if (already) return { order: already, duplicate: true, subtotal_cents: already.subtotal_cents,
      delivery_fee_cents: already.delivery_fee_cents, cashback_cents: already.cashback_cents,
      merchant_count: already.merchant_count, items: [], balance_cents: await balanceCents(env, userId) };
  }

  // The rule, said out loud and checked before anything is written: a wallet order is paid by the wallet
  // in full, or it is not placed at all. There is no part-payment rule, so a balance below the total is
  // refused here - no order row, no ledger row, the basket left as it was - and the customer is told the
  // rule itself, not just that something failed.
  if (payment === 'wallet') {
    const bal = await balanceCents(env, userId);
    if (bal < total) {
      return { error: WALLET_RULE + ': الرصيد مش مكفي', code: 409, rule: 'wallet_all_or_nothing',
        balance_cents: bal, total_cents: total };
    }
  }

  const id = publicId();
  const stmts = [
    env.DB.prepare(
      `INSERT INTO orders (public_id,user_id,merchant_id,merchant_count,idem_key,address_text,subtotal_cents,delivery_fee_cents,cashback_cents,total_cents,pass_id,status)
       SELECT ?,?,?,?,?,?,?,?,?,?,?, 'placed' ${frozen ? `WHERE EXISTS (
         SELECT 1 FROM order_intents WHERE id=? AND user_id=? AND status='prepared' AND expires_at>=datetime('now')
       ) AND NOT EXISTS (
         SELECT 1 FROM json_each(?) j
         LEFT JOIN products p ON p.id=json_extract(j.value,'$.product_id')
         LEFT JOIN product_variants v ON v.id=json_extract(j.value,'$.variant_id') AND v.product_id=p.id
         WHERE p.id IS NULL OR COALESCE(p.hidden,0)<>0 OR p.in_stock<>1 OR COALESCE(p.price_on_request,0)<>0
            OR (json_extract(j.value,'$.variant_id') IS NOT NULL AND (v.id IS NULL OR v.stock<json_extract(j.value,'$.qty')))
            OR COALESCE(v.price_cents,p.price_cents)<>json_extract(j.value,'$.unit_price_cents')
       ) AND (? IS NULL OR EXISTS (SELECT 1 FROM delivery_passes WHERE id=? AND deliveries_left>0))` : ''}`
    ).bind(id, userId, singleMerchant, merchantCount, idemKey || null, address || null, subtotal, deliveryFee, cashback, total, passId,
      ...(frozen ? [frozen.intentId, userId, JSON.stringify(frozen.items), passId, passId] : [])),
  ];
  // Taken in the same transaction as the order: an order that fails cannot eat a delivery, and a
  // delivery cannot be spent twice.
  if (passId) stmts.push(frozen
    ? env.DB.prepare('UPDATE delivery_passes SET deliveries_left=deliveries_left-1 WHERE id=? AND deliveries_left>0 AND EXISTS (SELECT 1 FROM orders WHERE public_id=?)').bind(passId, id)
    : spendPassStatement(env, passId));
  for (const l of lines) {
    stmts.push(env.DB.prepare(
      `INSERT INTO order_items (order_id,merchant_id,product_id,variant_id,name_snapshot,unit_price_cents,qty,line_total_cents)
       SELECT id,?,?,?,?,?,?,? FROM orders WHERE public_id=?`
    ).bind(l.merchant_id, l.product_id, l.variant_id || null,
      ((l.name_ar || l.name_en) + (l.variant_size ? ' ' + l.variant_size : '')), l.price_cents, l.qty, l.line_total_cents, id));
  }
  stmts.push(env.DB.prepare(
    `INSERT INTO order_events (order_id,from_status,to_status,actor,note)
     SELECT id,NULL,'placed','customer','تم الطلب' FROM orders WHERE public_id=?`
  ).bind(id));
  if (!frozen) stmts.push(env.DB.prepare("UPDATE carts SET status='ordered', updated_at=datetime('now') WHERE id=?").bind(cartId));
  else stmts.push(env.DB.prepare(`UPDATE order_intents SET status='placed', order_id=(SELECT id FROM orders WHERE public_id=?)
    WHERE id=? AND EXISTS (SELECT 1 FROM orders WHERE public_id=?)`).bind(id, frozen.intentId, id));

  try {
    await env.DB.batch(stmts);
  } catch (e) {
    // the only expected failure here is the idem_key unique index: someone else's tap won
    if (idemKey) {
      const already = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? AND idem_key=?').bind(userId, idemKey).first();
      if (already) return { order: already, duplicate: true, subtotal_cents: already.subtotal_cents,
        delivery_fee_cents: already.delivery_fee_cents, cashback_cents: already.cashback_cents,
        merchant_count: already.merchant_count, items: [], balance_cents: await balanceCents(env, userId) };
    }
    throw e;
  }

  const order = await env.DB.prepare('SELECT * FROM orders WHERE public_id=?').bind(id).first();
  if (frozen && !order) {
    const existing = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? AND idem_key=?').bind(userId, idemKey).first();
    if (existing) return { order: existing, duplicate: true, items: [] };
    return { error: 'السلة أو الأرقام اتغيرت، راجع الفاتورة تاني', code: 409, rule: 'cart_changed' };
  }

  if (payment === 'wallet') {
    const paid = await spendFromWallet(env, { order, userId });
    if (!paid.ok) {
      await env.DB.batch([
        env.DB.prepare("UPDATE orders SET status='cancelled', updated_at=datetime('now') WHERE id=?").bind(order.id),
        env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
          .bind(order.id, 'placed', 'cancelled', 'system', WALLET_RULE),
      ]);
      return { error: WALLET_RULE + ': الرصيد مش مكفي', code: 409, rule: 'wallet_all_or_nothing', balance_cents: await balanceCents(env, userId) };
    }
  }
  return {
    order, items: lines, subtotal_cents: subtotal, delivery_fee_cents: deliveryFee,
    cashback_cents: cashback, merchant_count: merchantCount,
    pass_used: !!passId, pass_id: passId, pass_deliveries_left: await passLeft(env, userId),
    balance_cents: await balanceCents(env, userId),
  };
}

// Who may mark an order delivered. Delivering is a shop's act: it is what creates cashback in the
// customer's wallet, so it cannot be something a stranger can trigger over the internet. An admin
// token may deliver anything; a merchant token only an order that shop is on - either the whole
// order (one store) or one of its lines (a basket that spans stores).
export async function deliverGuard(env, orderId, staff) {
  const order = await env.DB.prepare('SELECT id, merchant_id FROM orders WHERE id=?').bind(orderId).first();
  if (!order) return { error: 'الطلب مش موجود', code: 404 };
  if (staff.role === 'admin') return { ok: true, order };
  if (order.merchant_id) {
    return order.merchant_id === staff.merchant_id
      ? { ok: true, order }
      : { error: 'الطلب مش تابع للمحل ده', code: 403 };
  }
  const line = await env.DB.prepare('SELECT 1 AS x FROM order_items WHERE order_id=? AND merchant_id=? LIMIT 1')
    .bind(orderId, staff.merchant_id).first();
  return line ? { ok: true, order } : { error: 'الطلب مش تابع للمحل ده', code: 403 };
}

// Delivered: this is the only place cashback is created for an order.
export async function markDelivered(env, { orderId, actor }) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(orderId).first();
  if (!order) return { error: 'الطلب مش موجود', code: 404 };
  // Delivered once, and only from a state that can still be delivered. A second tap used to answer
  // success: nothing was credited twice - the ledger key held - but the shop was told a tap worked when
  // it did nothing, and a screen that retries is exactly where that happens.
  if (order.status === 'delivered') {
    return { error: 'الطلب متسلّم خلاص', code: 409, status: order.status, credited: false };
  }
  if (!['placed', 'confirmed', 'packed', 'out_for_delivery'].includes(order.status)) {
    return { error: 'الطلب ملغي أو مرتجع، مش بيتسلّم', code: 409, status: order.status, credited: false };
  }
  const upd = await env.DB.prepare(
    `UPDATE orders SET status='delivered', updated_at=datetime('now')
      WHERE id=? AND status IN ('placed','confirmed','packed','out_for_delivery')`
  ).bind(orderId).run();
  if (!upd.meta || !upd.meta.changes) {
    const now = await env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(orderId).first();
    return { error: 'الطلب اتغيّر قبل كده', code: 409, status: now && now.status, credited: false };
  }
  await env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
    .bind(orderId, order.status, 'delivered', actor || 'system', 'تم التسليم').run();
  const credited = await creditCashback(env, order);
  return { order: { ...order, status: 'delivered' }, credited: credited.written };
}

// Cancelling before delivery. Only an order the shop has not packed yet can be cancelled, and a
// wallet-paid order gets its money back through the same ledger: one REFUND entry, keyed so a
// second cancel cannot refund twice. Nothing here edits a balance directly.
export async function cancelOrder(env, { publicId, userId, actor }) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE public_id=?').bind(publicId).first();
  if (!order) return { error: 'الطلب مش موجود', code: 404 };
  if (order.user_id !== userId) return { error: 'الطلب مش بتاعك', code: 403 };
  return cancelRows(env, order, actor || 'customer');
}

// The admin board cancels the same way the customer does: one shared body, so the refund can never
// drift into two different rules. Authorisation is the caller's job; the rules of cancelling are here.
export async function cancelOrderByStaff(env, { orderId, actor }) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(orderId).first();
  if (!order) return { error: 'الطلب مش موجود', code: 404 };
  return cancelRows(env, order, actor || 'admin');
}

async function cancelRows(env, order, actor) {
  if (order.status === 'cancelled') return { order, already: true };
  if (!['placed', 'confirmed'].includes(order.status)) {
    return { error: 'الطلب بدأ يتجهز، مينفعش يتلغي من هنا', code: 409 };
  }
  const spend = await env.DB.prepare("SELECT * FROM wallet_entries WHERE order_id=? AND type='SPEND'").bind(order.id).first();
  const stmts = [
    env.DB.prepare("UPDATE orders SET status='cancelled', updated_at=datetime('now') WHERE id=?").bind(order.id),
    env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
      .bind(order.id, order.status, 'cancelled', actor || 'customer', 'اتلغي قبل التسليم'),
  ];
  if (spend) {
    stmts.push(env.DB.prepare(
      `INSERT INTO wallet_entries (user_id, order_id, type, amount_cents, idem_key, note)
       VALUES (?,?, 'REFUND', ?, ?, 'رجع المبلغ بعد الإلغاء')
       ON CONFLICT(idem_key) DO NOTHING`
    ).bind(order.user_id, order.id, -spend.amount_cents, keyFor.refund(order.id, 1)));
  }
  await env.DB.batch(stmts);
  return { order: { ...order, status: 'cancelled' }, refunded_cents: spend ? -spend.amount_cents : 0,
    balance_cents: await balanceCents(env, order.user_id) };
}
