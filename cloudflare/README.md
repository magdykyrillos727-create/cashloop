# Cashloop on Cloudflare

The Cloudflare half of Cashloop: static storefront on Pages, and a backend on Workers + D1 for
cart, orders and the wallet. The old Node app on cashloop.apexweaveapp.com keeps running until the
three paths here are verified.

## What is where

- `src/index.js` - Worker routes: `/api/cart*`, `/api/orders*`, `/api/wallet`, `/api/health`, CORS
  for `cashloop.pages.dev` and its previews.
- `src/orders.js` - the order path. Prices are re-read from `products` at placement, never taken
  from the cart snapshot. Order + items + events + any wallet spend go in one D1 batch.
- `src/wallet.js` - the only code that writes `wallet_entries`. There is no balance column
  anywhere: the balance is `SUM(amount_cents)`, exposed as the `wallet_balances` view.
- `schema.sql` - 11 tables, no balance column, `wallet_balances` view.
- `seed.sql` + `make_seed.py` - the catalogue seed generated from the live API snapshot.
- `test_cart.sh`, `test_wallet.sh` - the suite that must pass before any change is trusted.

## Money rules (do not break these)

1. Nothing edits a number directly. Every balance change is a `wallet_entries` row written by
   `src/wallet.js`.
2. Every write takes an idempotency key, so a retried request cannot double-charge.
3. A spend is a conditional insert: it lands only if the derived balance still covers it. Two
   concurrent spends can never take the balance below zero (tested).
4. Cashback is credited on delivery, not on placement. A second delivery of the same order credits
   nothing.
5. A return is a REFUND entry plus a negative CLAWBACK of the cashback that came with it.

## Operations

- `ops/backup-and-restore.md` - how a backup is taken, verified and restored, and the rule that
  raw data never enters this repository.
- `ops/cutover-reconciliation.md` - the snapshot point, who may write each record type before
  and after a switch, and the reconciliation that has to come out to zero before any cutover.

## Deploy

    wrangler d1 execute cashloop --file=schema.sql --remote
    wrangler d1 execute cashloop --file=seed.sql --remote
    wrangler deploy

D1 database `cashloop` id: `afba0d2c-0e03-4a5e-ac9c-9e137ff162ca`. Worker `cashloop-api`.

## Tests

    ./test_cart.sh      # needs a local wrangler dev on :8787 against the remote D1
    ./test_wallet.sh
