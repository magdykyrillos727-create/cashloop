# Known gaps

Things that are known to be wrong or unproven, written down so they are not rediscovered as surprises.

## A weighed line is still an integer quantity in the live voice cart (2026-12-11, open)

The live voice tools write `localStorage.cart` as `{"merchant:product": qty}` and clamp the quantity to a whole
number between 1 and 99. A kilo is sold by weight: «نص كيلو جبنة» is 0.5 of the kilo line, and the cart cannot
hold it. The text assistant does handle grams (`quantityOf`, `want_grams` in src/assistant.js), so the same
sentence works in chat and does not work by voice. Not fixed yet, deliberately: it needs the basket format to
carry a weight, and every screen that reads `cart.i` has to agree.

## The constrained token carries the system instruction, but nobody has proven the API applies it (2026-12-11)

`/live/token` mints a token whose `bidiGenerateContentSetup` holds `systemInstruction` (LIVE_SYSTEM) and the
tool declarations, on `v1beta/auth_tokens`, and the page opens the socket on `v1beta`. There is no v1alpha
anywhere in this build, so a version mismatch is not the cause of anything seen so far. What is unproven is
whether a constrained ephemeral token applies a system instruction the same way an unconstrained session does:
proving it needs a live session, which needs the owner's session lookup, which needs D1.

## A live session has never been exercised end to end since the cart tools changed (2026-12-11)

`test_live_cart.mjs` drives the tools against a page stub, not against Gemini. The tool-call path, the audio
priming inside the tap and the barge-in are covered by reading and by unit tests; the session itself is not.

## `ops/deploy.sh pages` publishes the Worker before Pages (2026-12-19, CLOSED)

Fixed the same day: the `pages` target now builds, publishes the bundle, then the Worker, and the `worker`
target refuses to publish when the bundle on live is not from the same commit (`require_bundle_live`).

## `schema_migrations` is a second tracker, and the live copy is stale (2026-12-19, partly closed)

`migrate.py` now records every file it applies in **both** `schema_migrations` (with a checksum) and
`d1_migrations`, and `migrate.py --reconcile` names the files the two disagree on. The live copy is still stale
from before that (30 rows: 0001-0030, 0011 twice, no 0020) while `d1_migrations` has all 34. One owner-approved
run of `python3 migrate.py --reconcile --remote` closes it; until then `migrate.py --remote` on live would try to
re-apply 0031-0033.

## `PHONE_REQUIRED` is still 0 (2026-12-19, open)

The new bundle sends the phone. The flag flips to 1 only after that bundle is everywhere, or orders arrive with
no number to call the customer on.

## No `ops/verify-live.sh` (2026-12-19, CLOSED)

Added the same day: `bash ops/verify-live.sh` runs the read-only checks (build stamp, commits, home, the 400 on
`/orders/direct`, the 404 on a missing photo, `/api/quote`, pending migrations) and writes nothing.

## The bundle file count is a remembered number (2026-12-19, CLOSED)

`EXPECTED_SITE_FILES=19689` is now checked by `ops/deploy.sh` (`check_site_files`) before anything is published.

## `products` has no price provenance column (2026-12-19, open)

The owner's standard is that every row carries its source. `products` has no `price_source`/`source_url` column at
all (columns checked on the live database: id, merchant_id, sku, name_ar, name_en, category, subcategory, unit,
price_cents, image_url, emoji, in_stock, rx, price_on_request, updated_at, barcode, name_search, hidden,
cashback_*, photo_generated, active_ingredient), so "where did this price come from" has no answer for any row.

Plan, not done yet (no new migration in the middle of a test cycle):
1. Migration adding `price_source TEXT` and `price_source_at TEXT` to `products`.
2. The import path writes them (file name, URL or "entered by staff" + who).
3. The merchant dashboard shows the source next to the price it edits.
