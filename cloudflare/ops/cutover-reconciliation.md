# Cutover: snapshot point, who writes what, and the reconciliation

This is the document to show before any switch. It is a plan with numbers to be filled in at
the moment of the switch, not a claim that it went fine.

## 1. The snapshot point

Recorded as one line, in UTC, when the backup is taken:

    snapshot_point = 2026-12-07T08:56:00Z
    d1_dump_sha256 = bc943580f0f35bd18488e6bac32744bfa047311971ba0b8099ab2562890394b7
    catalogue_sha256 = 73fce9ae1520ad77bf0f62d79ef0fd159bf01bb62d701cc4721702c2cfb7f343

At that instant the database held: 5 merchants, 15,523 products, 6,348 variants, 22 orders,
23 order items, 7 wallet entries. Those are the reference numbers. Every later check compares
against them.

## 2. Who is allowed to write what, between the snapshot and the cutover

| Record | Written by, before cutover | Written by, after cutover |
| --- | --- | --- |
| Products, prices, stock | the old app only (staff screen and sheet upload) | D1 only (staff endpoints and sheet upload) |
| Orders, order items, order events | the old app only | D1 only |
| Wallet entries | the old app only | D1 only, and only through the settlement function |
| Customers, addresses | the old app only | D1 only |
| Anything on Cloudflare | test traffic only, marked as test | the real thing |

One writer per record type at any moment. There is no window where both systems accept writes
for the same record, and nothing is written to D1 that a customer can see before the switch.

## 3. What the old app does to the data after the snapshot

Anything the old app writes after the snapshot point is a delta that D1 does not have. Before
cutover, the delta is pulled from the old app and applied to D1, and the result is reconciled:

1. Pull orders placed after the snapshot from the old app.
2. Pull every wallet balance from the old app and compare with `SELECT user_id, SUM(amount_cents)
   FROM wallet_entries GROUP BY user_id` in D1.
3. Pull the catalogue and compare product count, price per sku, and stock per sku.
4. Any difference must be explained by a row, never by an edited number.

## 4. The reconciliation itself

Money is checked twice, from both sides, and the two sides must agree to the piaster:

    -- per customer, on D1
    SELECT user_id, SUM(amount_cents) AS balance FROM wallet_entries GROUP BY user_id;

    -- per order, on D1: what was taken, and what came back
    SELECT order_id, type, SUM(amount_cents) FROM wallet_entries GROUP BY order_id, type;

    -- the old app's own answer, from /api/wallet for each signed-in customer
    { "balance_cents": <number>, "entries": [ ... ] }

The rule that makes this checkable: a balance is never stored, only derived from entries. If a
customer's balance differs between the two systems, the difference is a missing or duplicated
entry, and the fix is to find that entry. Nothing is ever corrected by writing a balance.

Orders are checked by count and by total:

    -- D1
    SELECT COUNT(*) AS orders, SUM(total_cents) AS total FROM orders;
    -- old app
    GET /api/admin/orders   (staff token) -> count and sum of the same fields

## 5. Rollback

If the reconciliation does not come out to zero differences, the switch does not happen and the
old app keeps serving. Nothing is deleted on either side, so going back is a matter of pointing
customers at the old app again, which is still up.

## 6. Numbers at the moment of cutover

To be filled in when it happens, with both sides quoted:

| Check | Old app | D1 | Difference |
| --- | --- | --- | --- |
| orders, count | | | |
| orders, total piasters | | | |
| wallet, sum of entries | | | |
| customers with a non-zero balance | | | |
| products, count | | | |
| products, sum of prices | | | |
