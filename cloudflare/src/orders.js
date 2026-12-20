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

import { balanceCents, keyFor, refundStatements } from './wallet.js';
import { nextPass, spendPassStatement, passLeft } from './passes.js';

const DELIVERY_FEE_CENTS = 2000;   // the fallback when settings has no number: the 20 EGP delivery line

// The delivery price is the shop's number, kept in settings, not a constant in the code: the same 20 EGP has to
// be the one the quote shows, the one the order charges and the one the invoice prints.
export async function deliveryFeeCents(env) {
  try {
    const r = await env.DB.prepare("SELECT value FROM settings WHERE key='delivery_fee_cents'").first();
    const n = Number(r && r.value);
    if (Number.isFinite(n) && n >= 0) return Math.round(n);
  } catch (e) { /* no settings table: the fallback is the rule */ }
  return DELIVERY_FEE_CENTS;
}

// The courier calls this number, so it is required and it has to be a real Egyptian mobile.
// Accepts 01xxxxxxxxx, 1xxxxxxxxx, +201xxxxxxxxx and 00201xxxxxxxxx; stores the 11-digit local form.
export function normalizePhone(raw) {
  let d = String(raw == null ? '' : raw).replace(/[^0-9]/g, '');
  if (d.startsWith('0020')) d = d.slice(4);
  else if (d.startsWith('20') && d.length > 10) d = d.slice(2);
  if (d.length === 10 && /^1[0125]/.test(d)) d = '0' + d;
  return (d.length === 11 && /^01[0125][0-9]{8}$/.test(d)) ? d : null;
}

// How many orders one customer (or one guest device) may place in a rolling day. The shelf's writes are a
// shared daily budget on D1, and an unbounded loop on one phone can spend it for everybody.
const ORDER_DAILY_CAP = 20;

export function publicId() {
  // short, human-readable, and not guessable from another order. Six random characters, not four: a
  // collision is a 500 for the customer, and the extra two characters cost nothing on an invoice.
  const t = Date.now().toString(36).toUpperCase().slice(-5);
  const r = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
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
            COALESCE(NULLIF(pv.price_cents,0), p.price_cents) AS price_cents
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
    if (frozen && r.shown != null && r.price_cents !== r.shown) moved.push({ product_id: r.product_id, variant_id: r.variant_id, shown: r.shown, now: r.price_cents });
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

// An account is a person when it carries a number. A guest id and an account with no number are both refused
// cashback: money credited to a device is money nobody can sign in for.
async function phoneTied(env, userId) {
  const id = String(userId || '');
  if (!id || id.startsWith('guest:')) return false;
  const u = await env.DB.prepare('SELECT phone FROM users WHERE id=?').bind(id).first();
  return !!(u && normalizePhone(u.phone));
}

// The one sentence the wallet rule is: the whole order from the wallet, or nothing. A part-payment
// would need a second settlement rule (what happens to the rest if the cash never arrives), and the app
// has none - so this is a rule, not a balance check that happens to fail.
export const WALLET_RULE = 'الطلب من المحفظة يا كله من المحفظة يا يترفض';

export async function placeOrder(env, { userId, cartId, merchantId, address, phone, ip, payment, idemKey, frozen, shownTotal }) {
  // The courier has to be able to call, and a number that is given must be real. The number only becomes
  // MANDATORY with env.PHONE_REQUIRED: a page already open in a browser keeps working until the new bundle is
  // everywhere, and a client that sends nothing is not turned away over a deploy's timing.
  const rawPhone = String(phone == null ? '' : phone).trim();
  const tel = normalizePhone(rawPhone);
  if (rawPhone && !tel) return { error: 'رقم الموبايل مش مظبوط (زي 01012345678)', code: 400, rule: 'phone_invalid' };
  if (!tel && String(env && env.PHONE_REQUIRED) === '1') {
    return { error: 'اكتب رقم موبايل صح للمندوب (زي 01012345678)', code: 400, rule: 'phone_required' };
  }
  const addrText = String(address == null ? '' : address).trim();
  if (addrText.length < 5) return { error: 'اكتب عنوان التوصيل بالتفصيل (الشارع وعلامة مميزة)', code: 400, rule: 'address_required' };
  // The daily cap has two keys that belong to the customer: the account/device and the number. Either one
  // passing the limit refuses the order. The network address is counted and reported, never enforced: a home,
  // a cafe or a shop shares one address, and a cap on it would stop a whole building after twenty orders.
  // A replay is not a new order: the same key is answered with the order it made, before the cap counts it and
  // before the basket is read - the first order already closed that basket, and a second tap must not be told
  // «السلة اتقفلت» about the order it just placed.
  if (idemKey) {
    const already = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? AND idem_key=?').bind(userId, idemKey).first();
    if (already) return { order: already, duplicate: true, already: true, subtotal_cents: already.subtotal_cents,
      delivery_fee_cents: already.delivery_fee_cents, cashback_cents: already.cashback_cents,
      merchant_count: already.merchant_count, items: [], balance_cents: await balanceCents(env, userId) };
  }

  const cap = Number(env && env.ORDER_DAILY_CAP) > 0 ? Number(env.ORDER_DAILY_CAP) : ORDER_DAILY_CAP;
  const since = "placed_at >= datetime('now','-1 day') AND status<>'cancelled'";
  // The cap belongs to the account and the number, never to a device header: a header can be cleared, so a cap
  // counted on it is a cap the customer can reset by opening a private window. A guest is counted by number.
  const isGuest = String(userId).startsWith('guest:');
  const byUser = isGuest ? null : await env.DB.prepare(`SELECT COUNT(*) AS n FROM orders WHERE user_id=? AND ${since}`).bind(userId).first();
  const byPhone = tel ? await env.DB.prepare(`SELECT COUNT(*) AS n FROM orders WHERE phone=? AND ${since}`).bind(tel).first() : null;
  const byIp = ip ? await env.DB.prepare(`SELECT COUNT(*) AS n FROM orders WHERE client_ip=? AND ${since}`).bind(String(ip)).first() : null;
  const userCount = Number(byUser && byUser.n) || 0;
  const phoneCount = Number(byPhone && byPhone.n) || 0;
  const ipCount = Number(byIp && byIp.n) || 0;
  const blockedBy = userCount >= cap ? 'customer' : (phoneCount >= cap ? 'phone' : null);
  if (blockedBy) {
    return { error: 'وصلت لحد الطلبات المسموح بيه في اليوم. جرّب بكرة أو كلّم المحل.', code: 429, rule: 'order_cap', cap, blocked_by: blockedBy, ip_orders_24h: ipCount };
  }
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
  let leftOut = [];
  // سلة فيها أكتر من متجر = فاتورة واحدة وتوصيل واحد. لو الطلب جه ومعاه merchant_id وسلته
  // مختلطة، بنرفضه بخطأ واضح بدل ما نقصّ السطور بصمت ونقول للعميل «تم الطلب».
  if (merchantId && new Set(priced.items.map((l) => l.merchant_id)).size > 1) {
    return { error: 'السلة فيها أكتر من متجر — الطلب بيتبعت كامل، من غير تحديد متجر', code: 400, rule: 'multi_merchant' };
  }
  if (merchantId) {
    lines = priced.items.filter(l => l.merchant_id === Number(merchantId));
    // A basket can hold lines from another store. They are not ordered here, and they are not thrown
    // away either: they stay in the basket and the answer names them, so the customer is never told
    // "تم الطلب" about a basket half of which quietly vanished.
    leftOut = priced.items.filter(l => l.merchant_id !== Number(merchantId));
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
  const deliveryFee = allCollectOnly ? 0 : (passId ? 0 : await deliveryFeeCents(env));
  const total = subtotal + deliveryFee;
  if (frozen && (subtotal !== frozen.subtotal || deliveryFee !== frozen.delivery || total !== frozen.total)) {
    return { error: 'الإجمالي أو التوصيل اتغير، راجع الفاتورة تاني', code: 409, rule: 'price_changed' };
  }
  // Cashback is earned on cash actually paid. An order paid from the wallet is paid with money the
  // customer already holds, so it earns none; the cash share of an order is all of it or none of it.
  if (payment === 'wallet') cashback = 0;
  // Cashback is an account's money, and an account is a person only when it carries a number. A device is not a
  // person: nothing is credited to a guest id, and nothing is held on the device waiting for a sign-up. The order
  // goes through and earns nothing until the account is tied to a number. The page's quote is still the
  // rate-based number, so a quote built before this rule does not fail on it.
  const tied = await phoneTied(env, userId);
  const earnable = tied ? cashback : 0;
  if (shownTotal && (subtotal !== shownTotal.subtotal || deliveryFee !== shownTotal.delivery || total !== shownTotal.total || cashback !== shownTotal.cashback)) {
    return { error: 'الإجمالي أو التوصيل أو الكاش باك اتغير. راجع الفاتورة تاني.', code: 409, rule: 'price_changed' };
  }
  const merchantCount = groups.size;
  const singleMerchant = merchantCount === 1 ? ids[0] : null;   // null: this basket spans stores

  // A double tap must be harmless even if the UI guard misses: the same idem_key can only ever
  // make one order. The unique index on (user_id, idem_key) is what enforces it, and a losing
  // second write finds the first order and returns it instead of charging again.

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

  // Paying from the wallet is part of the order's own transaction, not a second one after it. The order row
  // and the SPEND row are written by the same batch and guarded by the same balance condition, so the two
  // states that used to be reachable - an order that is placed but unpaid, and money taken for no order -
  // cannot be reached at all. A crash between two calls cannot land in the gap because there is no gap.
  const wallet = payment === 'wallet';
  const walletGuard = wallet ? ` ${frozen ? 'AND' : 'WHERE'} (SELECT COALESCE(SUM(amount_cents),0) FROM wallet_entries WHERE user_id=?) >= ?` : '';
  // The order row, its ledger rows, its lines and the basket all carry the order's public id. A collision on that
  // id is the one failure a fresh id fixes, so the whole batch is rebuilt with a new one: three attempts, then a
  // clear error the customer can act on, never a 500 about something he cannot see.
  const buildOrderBatch = (id) => {
    const stmts = [
      env.DB.prepare(
        `INSERT INTO orders (public_id,user_id,merchant_id,merchant_count,idem_key,address_text,phone,client_ip,subtotal_cents,delivery_fee_cents,cashback_cents,total_cents,pass_id,status)
         SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?, 'placed' ${frozen ? `WHERE EXISTS (
           SELECT 1 FROM order_intents WHERE id=? AND user_id=? AND status='prepared' AND expires_at>=datetime('now')
         ) AND NOT EXISTS (
           SELECT 1 FROM json_each(?) j
           LEFT JOIN products p ON p.id=json_extract(j.value,'$.product_id')
           LEFT JOIN product_variants v ON v.id=json_extract(j.value,'$.variant_id') AND v.product_id=p.id
           WHERE p.id IS NULL OR COALESCE(p.hidden,0)<>0 OR p.in_stock<>1 OR COALESCE(p.price_on_request,0)<>0
              OR (json_extract(j.value,'$.variant_id') IS NOT NULL AND (v.id IS NULL OR v.stock<json_extract(j.value,'$.qty')))
              OR COALESCE(NULLIF(v.price_cents,0),p.price_cents)<>json_extract(j.value,'$.unit_price_cents')
         ) AND (? IS NULL OR EXISTS (SELECT 1 FROM delivery_passes WHERE id=? AND deliveries_left>0))` : ''}${walletGuard}`
      ).bind(id, userId, singleMerchant, merchantCount, idemKey || null, addrText, tel || null, ip ? String(ip) : null, subtotal, deliveryFee, earnable, total, passId,
        ...(frozen ? [frozen.intentId, userId, JSON.stringify(frozen.items), passId, passId] : []),
        ...(wallet ? [userId, total] : [])),
    ];
    // The SPEND itself, in the same batch and after the order row, keyed so a replay writes nothing.
    if (wallet) stmts.push(env.DB.prepare(
      `INSERT INTO wallet_entries (user_id, order_id, type, amount_cents, idem_key, note)
       SELECT ?, id, 'SPEND', ?, ?, 'دفع من المحفظة' FROM orders WHERE public_id=?
       ON CONFLICT(idem_key) DO NOTHING`
    ).bind(userId, -total, keyFor.spend(id), id));
    // Taken in the same transaction as the order: an order that fails cannot eat a delivery, and a
    // delivery cannot be spent twice.
    let passStmt = null;
    if (passId) {
      passStmt = frozen
        ? env.DB.prepare('UPDATE delivery_passes SET deliveries_left=deliveries_left-1 WHERE id=? AND deliveries_left>0 AND EXISTS (SELECT 1 FROM orders WHERE public_id=?)').bind(passId, id)
        : spendPassStatement(env, passId);
      stmts.push(passStmt);
    }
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
    // The basket the customer keeps: only the lines that went into this order leave it. A basket that still
    // holds another store's lines stays open, so nothing is lost by ordering one store at a time.
    if (!frozen) {
      // Whatever went into this order leaves the basket - the whole basket on the direct path, one store's lines
      // when a store was named. A basket that still holds lines stays open with them; an emptied one closes.
      stmts.push(env.DB.prepare(
        `DELETE FROM cart_items WHERE cart_id=? AND EXISTS (
           SELECT 1 FROM order_items oi WHERE oi.order_id=(SELECT id FROM orders WHERE public_id=?)
             AND oi.product_id=cart_items.product_id AND IFNULL(oi.variant_id,0)=IFNULL(cart_items.variant_id,0))`
      ).bind(cartId, id));
      stmts.push(env.DB.prepare(
        `UPDATE carts SET status=CASE WHEN (SELECT COUNT(*) FROM cart_items WHERE cart_id=?)>0 THEN 'open' ELSE 'ordered' END,
                updated_at=datetime('now') WHERE id=?`
      ).bind(cartId, cartId));
    } else stmts.push(env.DB.prepare(`UPDATE order_intents SET status='placed', order_id=(SELECT id FROM orders WHERE public_id=?)
      WHERE id=? AND EXISTS (SELECT 1 FROM orders WHERE public_id=?)`).bind(id, frozen.intentId, id));
    return { stmts, passStmt };
  };
  let id = publicId();
  let batchRes = null;
  let order = null;
  let stmts = [];
  let passStmt = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const built = buildOrderBatch(id);
    stmts = built.stmts;
    passStmt = built.passStmt;
    try {
      batchRes = await env.DB.batch(stmts);
    } catch (e) {
      const msg = String((e && e.message) || '');
      // the only expected failure here is the idem_key unique index: someone else's tap won
      if (idemKey) {
        const already = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? AND idem_key=?').bind(userId, idemKey).first();
        if (already) return { order: already, duplicate: true, already: true, subtotal_cents: already.subtotal_cents,
          delivery_fee_cents: already.delivery_fee_cents, cashback_cents: already.cashback_cents,
          merchant_count: already.merchant_count, items: [], balance_cents: await balanceCents(env, userId) };
      }
      if (/public_id/i.test(msg)) {
        if (attempt < 3) { id = publicId(); continue; }
        return { error: 'مقدرناش نجهّز رقم الطلب، جرّب تاني', code: 500, rule: 'public_id_collision' };
      }
      throw e;
    }
    order = await env.DB.prepare('SELECT * FROM orders WHERE public_id=?').bind(id).first();
    if (order) break;
    if (!order) {
      if (wallet) {
        // The batch wrote nothing at all: the balance condition inside it was false. No order, no ledger row,
        // and the basket is untouched - the customer can pay cash for the same basket.
        return { error: WALLET_RULE + ': الرصيد مش مكفي', code: 409, rule: 'wallet_all_or_nothing', balance_cents: await balanceCents(env, userId) };
      }
      if (frozen) {
        const existing = await env.DB.prepare('SELECT * FROM orders WHERE user_id=? AND idem_key=?').bind(userId, idemKey).first();
        if (existing) return { order: existing, duplicate: true, items: [] };
        return { error: 'السلة أو الأرقام اتغيرت، راجع الفاتورة تاني', code: 409, rule: 'cart_changed' };
      }
      return { error: 'الطلب ماتسجّلش، جرّب تاني', code: 500 };
    }
  }

  if (passId && !frozen) {
    // A pass that paid the delivery must actually have been decremented. The statement is guarded by
    // deliveries_left>0, so a pass spent by another order in the same moment writes nothing - and an order that
    // took a free delivery from a pass that did not move is a delivery nobody paid for.
    const at = stmts.findIndex((x) => x === passStmt);
    const passChanges = at >= 0 && batchRes && batchRes[at] && batchRes[at].meta ? Number(batchRes[at].meta.changes) : 0;
    if (!passChanges) {
      await env.DB.batch([
        env.DB.prepare("UPDATE orders SET status='cancelled', updated_at=datetime('now') WHERE id=? AND status='placed'").bind(order.id),
        env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
          .bind(order.id, 'placed', 'cancelled', 'system', 'التوصيلة ما اتحسبتش'),
      ]);
      return { error: 'التوصيلة خلصت قبل الطلب. راجع الباقة أو ادفع التوصيل.', code: 409, rule: 'pass_empty', order_id: order.id };
    }
  }
  if (wallet) {
    // Belt and braces: the guard above makes both rows or neither. If a future edit breaks that, an order
    // with no SPEND row is cancelled here rather than handed to the shop as a free one.
    const spendChanges = batchRes && batchRes[1] && batchRes[1].meta ? Number(batchRes[1].meta.changes) : 0;
    const spent = spendChanges > 0
      ? { x: 1 }
      : await env.DB.prepare("SELECT 1 AS x FROM wallet_entries WHERE order_id=? AND type='SPEND'").bind(order.id).first();
    if (!spent) {
      await env.DB.batch([
        env.DB.prepare("UPDATE orders SET status='cancelled', updated_at=datetime('now') WHERE id=? AND status='placed'").bind(order.id),
        env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
          .bind(order.id, 'placed', 'cancelled', 'system', 'الدفع من المحفظة ما تمّش'),
      ]);
      return { error: WALLET_RULE + ': الدفع ما تمّش والطلب اتلغى', code: 409, rule: 'wallet_unpaid', order_id: order.id };
    }
  }
  // What was in the basket and is not in this order, said out loud rather than dropped. A line from another
  // store stays in the basket; the customer is told its name and that it is still there.
  const notOrdered = leftOut.map(l => ({ product_id: l.product_id, name: l.name_ar || l.name_en, merchant_id: l.merchant_id, qty: l.qty }));
  return {
    order, items: lines, subtotal_cents: subtotal, delivery_fee_cents: deliveryFee,
    cashback_cents: earnable, merchant_count: merchantCount,
    cashback_note: (!tied && cashback > 0)
      ? 'الكاش باك بيتحسب على حساب مربوط برقم. الطلب تمام، والكاش باك هيتسجل أول ما تربط رقمك.'
      : '',
    not_ordered: notOrdered,
    not_ordered_note: notOrdered.length
      ? `الطلب ده من محل واحد: ${notOrdered.map(l => l.name).join('، ')} فضلوا في السلة (محل تاني) ومش داخلين الطلب.`
      : '',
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
//
// A basket can span stores, and each store hands over its own goods. So delivery is recorded per store
// (order_deliveries), the cashback is credited per store in that store's own share of what was sold, and the
// order as a whole becomes 'delivered' only when every store in it has delivered. Before this, the first store
// to tap «تم التسليم» marked the whole order delivered and credited cashback for another store's goods.
export async function markDelivered(env, { orderId, actor, merchantId = null }) {
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(orderId).first();
  if (!order) return { error: 'الطلب مش موجود', code: 404 };
  if (order.status === 'delivered') {
    return { error: 'الطلب متسلّم خلاص', code: 409, status: order.status, credited: false };
  }
  if (!['placed', 'confirmed', 'packed', 'out_for_delivery'].includes(order.status)) {
    return { error: 'الطلب ملغي أو مرتجع، مش بيتسلّم', code: 409, status: order.status, credited: false };
  }
  const rows = await env.DB.prepare(
    'SELECT merchant_id, SUM(line_total_cents) AS gross FROM order_items WHERE order_id=? GROUP BY merchant_id'
  ).bind(orderId).all();
  let shares = (rows.results || []).map((r) => ({ mid: Number(r.merchant_id) || 0, gross: Number(r.gross) || 0 }));
  if (!shares.length) shares = [{ mid: Number(order.merchant_id) || 0, gross: Number(order.subtotal_cents) || 0 }];
  const wanted = merchantId == null ? shares : shares.filter((s) => s.mid === Number(merchantId));
  if (!wanted.length) return { error: 'الطلب مش تابع للمحل ده', code: 403 };
  // The order's cashback is split by what each store sold; the last store takes the remainder, so the parts add
  // up to the order's number exactly and no cent is invented or lost.
  const whole = Number(order.cashback_cents) || 0;
  const grossAll = shares.reduce((a, s) => a + s.gross, 0) || 1;
  let given = 0;
  const shareOf = new Map();
  shares.forEach((s, i) => {
    const v = i === shares.length - 1 ? whole - given : Math.floor((whole * s.gross) / grossAll);
    given += v;
    shareOf.set(s.mid, Math.max(0, v));
  });
  const single = shares.length === 1;
  const stmts = wanted.map((s) => env.DB.prepare(
    'INSERT INTO order_deliveries (order_id, merchant_id, actor) VALUES (?,?,?) ON CONFLICT(order_id, merchant_id) DO NOTHING'
  ).bind(orderId, s.mid, actor || 'system'));
  const earnAt = [];
  for (const s of wanted) {
    const cb = shareOf.get(s.mid) || 0;
    if (cb <= 0) continue;
    earnAt.push(stmts.length);
    stmts.push(env.DB.prepare(
      `INSERT INTO wallet_entries (user_id, order_id, type, amount_cents, idem_key, note)
       SELECT ?,?, 'EARN', ?, ?, 'كاش باك'
        WHERE EXISTS (SELECT 1 FROM order_deliveries WHERE order_id=? AND merchant_id=?)
       ON CONFLICT(idem_key) DO NOTHING`
    ).bind(order.user_id, orderId, cb, single ? keyFor.cashback(orderId) : `cb:${orderId}:${s.mid}`, orderId, s.mid));
  }
  const batch = await env.DB.batch(stmts);
  const credited = earnAt.some((i) => Number(batch[i] && batch[i].meta && batch[i].meta.changes) > 0);
  const done = await env.DB.prepare('SELECT COUNT(*) AS n FROM order_deliveries WHERE order_id=?').bind(orderId).first();
  const all = Number(done && done.n) || 0;
  if (all < shares.length) {
    // One store handed over its part. The order is still on its way, and it is not marked delivered.
    return { order: { ...order }, partial: true, delivered_stores: all, stores: shares.length, credited: false };
  }
  const fin = await env.DB.batch([
    env.DB.prepare(
      `UPDATE orders SET status='delivered', updated_at=datetime('now')
        WHERE id=? AND status IN ('placed','confirmed','packed','out_for_delivery')`
    ).bind(orderId),
    env.DB.prepare(
      `INSERT INTO order_events (order_id,from_status,to_status,actor,note)
       SELECT ?,?, 'delivered', ?, 'تم التسليم' WHERE EXISTS (SELECT 1 FROM orders WHERE id=? AND status='delivered')`
    ).bind(orderId, order.status, actor || 'system', orderId),
  ]);
  const moved = Number(fin[0] && fin[0].meta && fin[0].meta.changes) || 0;
  if (!moved) {
    const now = await env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(orderId).first();
    return { error: 'الطلب اتغيّر قبل كده', code: 409, status: now && now.status, credited };
  }
  return { order: { ...order, status: 'delivered' }, credited };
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

// Signing in on a device: the money a guest earned there is that person's money, and it follows them into the
// account. The ledger rows and the orders they hang off move together, in one batch, so a refund on an old
// order lands on the account instead of on a guest id nobody can sign in as. A key that already exists on the
// account would collide on the unique idem_key, so in that case only the ledger moves.
export async function adoptGuestWallet(env, { userId, deviceId, phone }) {
  const guestId = 'guest:' + deviceId;
  const mine = normalizePhone(phone);
  // A device is not a person. Only the orders whose number is the number signing in follow the account; on a
  // shared phone the other person's orders and cashback stay where they are, untouched.
  if (!mine) return { wallet_cents: 0, orders_moved: false, moved: 0, skipped: 'no_phone' };
  const clash = await env.DB.prepare(
    "SELECT 1 AS x FROM orders g JOIN orders u ON u.idem_key=g.idem_key AND u.user_id=? WHERE g.user_id=? AND g.idem_key IS NOT NULL LIMIT 1"
  ).bind(userId, guestId).first();
  const mineRows = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders WHERE user_id=? AND phone=?').bind(guestId, mine).first();
  const moves = [
    env.DB.prepare(
      `UPDATE wallet_entries SET user_id=?
        WHERE user_id=? AND order_id IN (SELECT id FROM orders WHERE user_id=? AND phone=?)`
    ).bind(userId, guestId, guestId, mine),
  ];
  if (!clash) moves.push(env.DB.prepare('UPDATE orders SET user_id=? WHERE user_id=? AND phone=?').bind(userId, guestId, mine));
  await env.DB.batch(moves);
  const bal = await env.DB.prepare('SELECT COALESCE(SUM(amount_cents),0) AS b FROM wallet_entries WHERE user_id=?').bind(userId).first();
  return { wallet_cents: bal ? bal.b : 0, orders_moved: !clash, moved: Number(mineRows && mineRows.n) || 0 };
}

// The two windows on an order's life: before the shop packs it, a cancel; after that, a return. Both end in
// the same place for money - one REFUND entry, keyed once - so a customer who paid from the wallet never
// loses the money because the goods were already on the van.
// The delivery the pass paid for, given back when the goods never went out. Guarded by the order's new status,
// so a second cancel or return cannot put the same delivery back twice.
function giveBackPass(env, order, status) {
  if (!order.pass_id) return [];
  return [env.DB.prepare(
    `UPDATE delivery_passes SET deliveries_left = deliveries_left + 1
      WHERE id=? AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status=?)`
  ).bind(order.pass_id, order.id, status)];
}

const CANCELLABLE = ['placed', 'confirmed'];
const RETURNABLE = ['packed', 'out_for_delivery', 'delivered'];

async function cancelRows(env, order, actor) {
  if (order.status === 'cancelled') return { order, already: true };
  if (order.status === 'returned') return { error: 'الطلب مرتجع خلاص', code: 409, status: order.status };
  if (!CANCELLABLE.includes(order.status)) {
    return { error: 'الطلب بدأ يتجهز، مينفعش يتلغي: استخدم الإرجاع', code: 409, rule: 'use_return', status: order.status };
  }
  const spend = await env.DB.prepare("SELECT * FROM wallet_entries WHERE order_id=? AND type='SPEND'").bind(order.id).first();
  const paid = spend ? -Number(spend.amount_cents) : 0;
  const stmts = [
    env.DB.prepare("UPDATE orders SET status='cancelled', updated_at=datetime('now') WHERE id=? AND status IN ('placed','confirmed')").bind(order.id),
    env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
      .bind(order.id, order.status, 'cancelled', actor || 'customer', 'اتلغي قبل التسليم'),
    // keepCashback: a cancelled order was never delivered, so there is no cashback to claw back.
    ...refundStatements(env, { order, goodsCents: paid, keepCashback: true }),
    // A delivery the pass paid for comes back to the pass: the goods never went out, so the delivery was not used.
    ...giveBackPass(env, order, 'cancelled'),
  ];
  await env.DB.batch(stmts);
  return { order: { ...order, status: 'cancelled' }, refunded_cents: paid,
    balance_cents: await balanceCents(env, order.user_id) };
}

// A return: the customer refused the goods at the door or brought them back. This is the path that did not
// exist - an order past `packed` could not be cancelled and had nowhere to go, and a wallet-paid customer's
// money stayed with the shop. One REFUND (and, if the cashback was already credited, one CLAWBACK) with the
// same idem_key rule, written in the same batch as the status, so a second return cannot move money twice.
export async function returnOrder(env, { publicId, orderId, userId, actor, reason, lines }) {
  // A return is the whole order or nothing. A per-line return would need its own arithmetic (which line's
  // money, which line's cashback) and this app has none, so a partial request is refused by name instead of
  // quietly refunding everything.
  if (Array.isArray(lines) && lines.length) {
    return { error: 'الإرجاع كامل بس: كل الطلب أو مفيش', code: 400, rule: 'full_return_only' };
  }
  const order = publicId
    ? await env.DB.prepare('SELECT * FROM orders WHERE public_id=?').bind(publicId).first()
    : await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(orderId).first();
  if (!order) return { error: 'الطلب مش موجود', code: 404 };
  if (userId && order.user_id !== userId) return { error: 'الطلب مش بتاعك', code: 403 };
  if (order.status === 'returned') return { order, already: true, refunded_cents: 0 };
  if (CANCELLABLE.includes(order.status)) return cancelRows(env, order, actor || 'customer');
  if (!RETURNABLE.includes(order.status)) {
    return { error: 'الطلب ملغي، مينفعش يترجع', code: 409, status: order.status };
  }
  const spend = await env.DB.prepare("SELECT amount_cents FROM wallet_entries WHERE order_id=? AND type='SPEND'").bind(order.id).first();
  const earn = await env.DB.prepare("SELECT amount_cents FROM wallet_entries WHERE order_id=? AND type='EARN'").bind(order.id).first();
  const paid = spend ? -Number(spend.amount_cents) : 0;
  const note = reason ? 'مرتجع: ' + String(reason).slice(0, 200) : 'مرتجع';
  // The goods come back, the delivery does not: the van went out and did its work. So the refund is what was
  // paid for the goods alone, and the 20 EGP (or the pass delivery) stays with the shop.
  const goodsBack = Math.max(0, paid - Number(order.delivery_fee_cents || 0));
  // A clawback can never take the wallet below zero: the cashback may already be spent, and a negative balance
  // is the one state the ledger does not allow.
  const balNow = await balanceCents(env, order.user_id);
  const claw = Math.max(0, Math.min(Number(earn ? earn.amount_cents : 0), Math.max(0, balNow)));
  const stmts = [
    env.DB.prepare("UPDATE orders SET status='returned', updated_at=datetime('now') WHERE id=? AND status IN ('packed','out_for_delivery','delivered')").bind(order.id),
    env.DB.prepare("INSERT INTO order_events (order_id,from_status,to_status,actor,note) VALUES (?,?,?,?,?)")
      .bind(order.id, order.status, 'returned', actor || 'customer', note),
    ...refundStatements(env, { order: { ...order, cashback_cents: claw }, goodsCents: goodsBack }),
    ...giveBackPass(env, order, 'returned'),
  ];
  await env.DB.batch(stmts);
  const fresh = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(order.id).first();
  return { order: fresh, refunded_cents: goodsBack, delivery_kept_cents: Math.max(0, paid - goodsBack),
    clawed_back_cents: claw, cashback_kept_cents: Math.max(0, Number(earn ? earn.amount_cents : 0) - claw),
    balance_cents: await balanceCents(env, order.user_id) };
}
