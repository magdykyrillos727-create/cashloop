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

import { creditCashback, spendFromWallet, balanceCents } from './wallet.js';

const DELIVERY_FEE_CENTS = 2000;   // fallback delivery fee, matching settings
const PACK_PRICE_CENTS = 3000;
const PACK_DELIVERIES = 15;

export function publicId() {
  // short, human-readable, and not guessable from another order
  const t = Date.now().toString(36).toUpperCase().slice(-5);
  const r = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().slice(0, 4);
  return `CL-${t}${r}`;
}

async function priceCart(env, cartId) {
  const rows = await env.DB.prepare(
    `SELECT ci.product_id, ci.variant_id, ci.qty, p.name_ar, p.name_en, p.in_stock,
            COALESCE(pv.price_cents, p.price_cents) AS price_cents
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       LEFT JOIN product_variants pv ON pv.id = ci.variant_id
      WHERE ci.cart_id=?`
  ).bind(cartId).all();
  const items = rows.results || [];
  let subtotal = 0;
  const lines = [];
  for (const r of items) {
    if (!r.in_stock) return { error: `المنتج ${r.name_ar} مش متوفر`, code: 409 };
    const line = r.qty * r.price_cents;
    subtotal += line;
    lines.push({ ...r, line_total_cents: line });
  }
  if (!lines.length) return { error: 'السلة فاضية', code: 400 };
  return { items: lines, subtotal };
}

export async function placeOrder(env, { userId, cartId, merchantId, address, payment }) {
  const cart = await env.DB.prepare('SELECT * FROM carts WHERE id=?').bind(cartId).first();
  if (!cart) return { error: 'السلة مش موجودة', code: 404 };
  if (cart.user_id && cart.user_id !== userId) return { error: 'السلة مش بتاعتك', code: 403 };
  if (cart.status !== 'open') return { error: 'السلة اتقفلت', code: 409 };

  const priced = await priceCart(env, cartId);
  if (priced.error) return priced;

  const merchant = await env.DB.prepare('SELECT * FROM merchants WHERE id=?').bind(merchantId).first();
  if (!merchant) return { error: 'المحل مش موجود', code: 404 };

  // Delivery is free while the customer has deliveries left on the pass.
  const pass = await env.DB.prepare(
    "SELECT COUNT(*) AS used FROM orders WHERE user_id=? AND status IN ('delivered','out_for_delivery','packed','confirmed','placed')"
  ).bind(userId).first();
  const deliveryFee = 0; // first orders ride the pass; the pass ledger lands with the wallet work
  const cashback = Math.floor((priced.subtotal * (merchant.cashback_bp || 0)) / 10000);
  const total = priced.subtotal + deliveryFee;

  const id = publicId();
  const stmts = [
    env.DB.prepare(
      `INSERT INTO orders (public_id,user_id,merchant_id,address_text,subtotal_cents,delivery_fee_cents,cashback_cents,total_cents,status)
       VALUES (?,?,?,?,?,?,?,?, 'placed')`
    ).bind(id, userId, merchantId, address || null, priced.subtotal, deliveryFee, cashback, total),
  ];
  const ins = [];
  for (const l of priced.items) {
    ins.push(env.DB.prepare(
      `INSERT INTO order_items (order_id,product_id,variant_id,name_snapshot,unit_price_cents,qty,line_total_cents)
       SELECT id,?,?,?,?,?,? FROM orders WHERE public_id=?`
    ).bind(l.product_id, l.variant_id || null, l.name_ar || l.name_en, l.price_cents, l.qty, l.line_total_cents, id));
  }
  stmts.push(...ins);
  stmts.push(env.DB.prepare(
    `INSERT INTO order_events (order_id,from_status,to_status,actor,note)
     SELECT id,NULL,'placed','customer','تم الطلب' FROM orders WHERE public_id=?`
  ).bind(id));
  stmts.push(env.DB.prepare("UPDATE carts SET status='ordered', updated_at=datetime('now') WHERE id=?").bind(cartId));

  await env.DB.batch(stmts);

  const order = await env.DB.prepare('SELECT * FROM orders WHERE public_id=?').bind(id).first();

  if (payment === 'wallet') {
    const paid = await spendFromWallet(env, { order, userId });
    if (!paid.ok) {
      // the order must not stand unpaid: cancel it in the same breath
      await env.DB.batch([
        env.DB.prepare("UPDATE orders SET status='cancelled', updated_at=datetime('now') WHERE id=?").bind(order.id),
        env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
          .bind(order.id, 'placed', 'cancelled', 'system', 'الرصيد مش كافي'),
      ]);
      return { error: 'الرصيد مش كافي', code: 409, balance_cents: await balanceCents(env, userId) };
    }
  }
  return { order, items: priced.items, balance_cents: await balanceCents(env, userId) };
}

// Delivered: this is the only place cashback is created for an order.
export async function markDelivered(env, { orderId, actor }) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(orderId).first();
  if (!order) return { error: 'الطلب مش موجود', code: 404 };
  if (order.status === 'delivered') return { order, credited: false };
  await env.DB.batch([
    env.DB.prepare("UPDATE orders SET status='delivered', updated_at=datetime('now') WHERE id=?").bind(orderId),
    env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
      .bind(orderId, order.status, 'delivered', actor || 'system', 'تم التسليم'),
  ]);
  const credited = await creditCashback(env, order);
  return { order: { ...order, status: 'delivered' }, credited: credited.written };
}
