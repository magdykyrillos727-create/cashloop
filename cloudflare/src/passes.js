// The delivery pass. His rule (Dec 4): 30 EGP for 15 deliveries, paid by transfer, switched on by the
// admin when the money arrives. A pass is a count of deliveries, not money: it is not part of the
// wallet, it never buys goods, and it is spent one delivery per order. No payment flow lives here -
// the transfer happens outside the app and the admin activation is the only way a pass is created.

export const PASS_PRICE_CENTS = 3000;
export const PASS_DELIVERIES = 15;

export async function passLeft(env, userId) {
  const row = await env.DB.prepare(
    'SELECT COALESCE(SUM(deliveries_left),0) AS left FROM delivery_passes WHERE user_id=?'
  ).bind(userId).first();
  return row ? row.left : 0;
}

// The oldest pass with deliveries left pays for the next delivery, so passes are used in the order the
// customer bought them and an expired-in-practice pass cannot be left behind.
export async function nextPass(env, userId) {
  return await env.DB.prepare(
    'SELECT id, deliveries_left FROM delivery_passes WHERE user_id=? AND deliveries_left>0 ORDER BY activated_at, id LIMIT 1'
  ).bind(userId).first();
}

// The decrement is a statement, not a read-then-write: it runs inside the order batch and can only
// take a delivery that is still there.
export function spendPassStatement(env, passId) {
  return env.DB.prepare(
    'UPDATE delivery_passes SET deliveries_left = deliveries_left - 1 WHERE id=? AND deliveries_left>0'
  ).bind(passId);
}

export async function activatePass(env, { userId, deliveries, priceCents, paidVia = 'transfer', activatedBy = 'admin', note = null }) {
  // The shop's own numbers, from settings, with the code's numbers as the fallback: a pass sold at one price and
  // printed at another is money the customer did not agree to.
  const setN = async (key, fallback) => {
    try {
      const r = await env.DB.prepare('SELECT value FROM settings WHERE key=?').bind(key).first();
      const v = Number(r && r.value);
      return Number.isFinite(v) && v > 0 ? Math.round(v) : fallback;
    } catch (e) { return fallback; }
  };
  const n = Math.max(1, Math.min(500, Math.round(Number(deliveries) || await setN('pass_deliveries', PASS_DELIVERIES))));
  const price = Math.max(0, Math.round(Number(priceCents == null ? await setN('pass_price_cents', PASS_PRICE_CENTS) : priceCents)));
  const res = await env.DB.prepare(
    `INSERT INTO delivery_passes (user_id, deliveries_total, deliveries_left, price_cents, paid_via, activated_by, note)
     VALUES (?,?,?,?,?,?,?)`
  ).bind(userId, n, n, price, paidVia, activatedBy, note).run();
  return {
    id: (res.meta && (res.meta.last_row_id || res.meta.lastInsertRowid)) || null,
    user_id: userId, deliveries: n, price_cents: price, paid_via: paidVia,
    deliveries_left: await passLeft(env, userId),
  };
}

export async function passesFor(env, userId) {
  const rows = await env.DB.prepare(
    `SELECT id, deliveries_total, deliveries_left, price_cents, paid_via, activated_at, note
       FROM delivery_passes WHERE user_id=? ORDER BY activated_at DESC, id DESC LIMIT 20`
  ).bind(userId).all();
  return rows.results || [];
}
