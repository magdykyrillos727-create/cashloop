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

## `ops/deploy.sh pages` publishes the Worker before Pages (2026-12-19, open)

The approved order is the bundle first, then the Worker: the new bundle is what sends `idem_key` and
`shown_total`, so a Worker deployed first refuses every order from a page still on the old bundle with a 400.
The script's `pages` target does it the other way round. Until the script is changed, deploys are done as two
explicit commands in the order written in `RUNBOOK.md` §5.

## `schema_migrations` is a second, unread tracker (2026-12-19, open)

The live database carries `schema_migrations` with 30 rows (0001-0030, 0011 twice, no 0020) from an older
runner. Nothing reads it, and it disagrees with reality. Either drop it or name it as dead in the runbook;
leaving it as a third source of truth invites a wrong decision.

## `PHONE_REQUIRED` is still 0 (2026-12-19, open)

The new bundle sends the phone. The flag flips to 1 only after that bundle is everywhere, or orders arrive with
no number to call the customer on.

## No `ops/verify-live.sh` (2026-12-19, open)

Live verification is a list of curl commands written in the runbook and remembered by whoever runs them. A
script would make "read-only, never an order" a rule the machine enforces instead of a promise.

## The bundle file count is a remembered number (2026-12-19, open)

19,689 files in `site/out` is the expected count; a change of even one means a file appeared or vanished by
accident. It is written in the runbook but not checked by the deploy script.
