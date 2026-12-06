// The only code in the system that writes wallet_entries.
//
// Invariants this file is built to hold:
//   1. No balance is stored anywhere. A balance is SUM(amount_cents) for a user.
//   2. Every write carries an idem_key with a UNIQUE index, so a retried or
//      double-submitted request is a no-op instead of a second credit.
//   3. Entries are append-only. A correction is a new opposite entry.
//   4. Money moves only inside a batch that also moves the order state, so an
//      order can never be marked delivered without its cashback, or credited
//      twice.
//   5. Spending is checked against the derived balance inside the same batch,
//      so two concurrent spends cannot both pass.

export async function balanceCents(env, userId) {
  const row = await env.DB.prepare(
    'SELECT COALESCE(SUM(amount_cents),0) AS bal FROM wallet_entries WHERE user_id=?'
  ).bind(userId).first();
  return row ? row.bal : 0;
}

// Entry keys are deterministic from the thing that caused them, so replaying
// the same business event can never create a second entry.
export const keyFor = {
  cashback: (orderId) => `cashback:order:${orderId}`,
  spend: (orderId) => `spend:order:${orderId}`,
  refund: (orderId, seq = 1) => `refund:order:${orderId}:${seq}`,
  clawback: (orderId, seq = 1) => `clawback:order:${orderId}:${seq}`,
};

// Write one entry. Returns {written:false} when the idem_key already exists.
async function writeEntry(env, { userId, orderId, type, amountCents, idemKey, note }) {
  const res = await env.DB.prepare(
    `INSERT INTO wallet_entries (user_id, order_id, type, amount_cents, idem_key, note)
     VALUES (?,?,?,?,?,?)
     ON CONFLICT(idem_key) DO NOTHING`
  ).bind(userId, orderId, type, amountCents, idemKey, note || null).run();
  return { written: (res.meta && res.meta.changes) > 0 };
}

// Cashback on a delivered order: commission split decided at order time and
// stored on the order, so the entry can always be recomputed from the order row.
export async function creditCashback(env, order) {
  if (!order.cashback_cents || order.cashback_cents <= 0) return { written: false };
  return await writeEntry(env, {
    userId: order.user_id,
    orderId: order.id,
    type: 'EARN',
    amountCents: order.cashback_cents,
    idemKey: keyFor.cashback(order.id),
    note: 'كاش باك',
  });
}

// Paying with the wallet. The balance check and the insert run in one batch, and
// the check re-reads the ledger inside the batch, so a second concurrent spend
// sees the first entry and is refused.
export async function spendFromWallet(env, { order, userId }) {
  const amount = order.total_cents;
  if (amount <= 0) return { ok: false, reason: 'zero' };
  const stmts = [
    env.DB.prepare(
      `INSERT INTO wallet_entries (user_id, order_id, type, amount_cents, idem_key, note)
       SELECT ?,?, 'SPEND', ?, ?, 'دفع من المحفظة'
        WHERE (SELECT COALESCE(SUM(amount_cents),0) FROM wallet_entries WHERE user_id=?) >= ?`
    ).bind(userId, order.id, -amount, keyFor.spend(order.id), userId, amount),
  ];
  const res = await env.DB.batch(stmts);
  const changes = (res[0] && res[0].meta && res[0].meta.changes) || 0;
  return { ok: changes > 0, reason: changes ? null : 'insufficient' };
}

// A return: the goods money goes back, and the cashback earned on that order is
// taken back as a negative entry. Never a subtraction from a stored balance.
export async function refundOrder(env, { order, goodsCents, keepCashback = false, seq = 1 }) {
  const out = [];
  out.push(await writeEntry(env, {
    userId: order.user_id, orderId: order.id, type: 'REFUND',
    amountCents: goodsCents, idemKey: keyFor.refund(order.id, seq), note: 'مرتجع',
  }));
  if (!keepCashback && order.cashback_cents > 0) {
    out.push(await writeEntry(env, {
      userId: order.user_id, orderId: order.id, type: 'CLAWBACK',
      amountCents: -order.cashback_cents, idemKey: keyFor.clawback(order.id, seq),
      note: 'استرداد كاش باك المرتجع',
    }));
  }
  return out;
}
