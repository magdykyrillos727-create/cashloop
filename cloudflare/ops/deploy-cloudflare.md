# Deploying Cashloop to Cloudflare

Written so that the moment a token exists, the deploy is one command per step and nothing has to be
worked out under pressure. Nothing here has been run yet: the Worker changes are coded and tested
locally, not deployed.

## What is needed first

1. **A Cloudflare API token** with these permissions, and nothing wider:

   | Scope | Permission | Why |
   | --- | --- | --- |
   | Account · Workers Scripts | Edit | upload the Worker |
   | Account · D1 | Edit | apply migrations, run the seed |
   | Account · Cloudflare Pages | Edit | publish the storefront |
   | Zone · Workers Routes | Edit | only if a custom domain is attached to the Worker |
   | Zone · DNS | Edit | only if a custom domain is created |

   Plus the **account id** (dashboard right-hand column). Workers KV, R2, billing and account
   membership are not needed and must not be granted: nothing in this project uses them.

2. **A decision on the URL.** `cashloop.apexweaveapp.com` belongs to ApexWeave and cannot be pointed
   at Cloudflare. Either the live URL becomes the Pages address (`cashloop.pages.dev`), or a domain
   the owner holds is added to the Cloudflare account and the storefront and Worker are put on it.

3. **The Gemini key as a Worker secret**, not in the repo and not in `wrangler.toml`:
   `wrangler secret put GEMINI_API_KEY`. Optional `GEMINI_MODEL` if a specific model is wanted; the
   default is `gemini-flash-latest`.

## Order of operations

The migration goes first. The Worker code selects columns that migration 0005 adds, so a Worker
deployed before the migration fails every sign-in with "no such column: pass_hash".

```bash
cd cloudflare

# 1. the schema, in order, once per database
npx wrangler d1 migrations apply cashloop --remote

# 2. the catalogue seed (only on a fresh database)
npx wrangler d1 execute cashloop --remote --file=seed.sql

# 3. the secret, then the Worker
npx wrangler secret put GEMINI_API_KEY
npx wrangler deploy

# 4. the storefront
python3 site/build.py && npx wrangler pages deploy site/out --project-name=cashloop
```

`wrangler.toml` already binds `DB` to the `cashloop` database (id `afba0d2c-0e03-4a5e-ac9c-9e137ff162ca`).

## Prove it after the deploy

```bash
API=https://cashloop-api.<account>.workers.dev
curl -s -X POST $API/api/auth/register -H 'content-type: application/json' \
  -d '{"phone":"01099990001","name":"TEST - delete me","password":"Test-cust-2026"}'
# take the token from that answer, then:
curl -s $API/api/auth/me -H "authorization: Bearer <token>"
# restart the Worker (deploy again, or wait for a cold start) and call me again with the SAME token:
# it must still answer with the same customer. That is the whole point of the move.
```

Delete the test account when done:

```bash
npx wrangler d1 execute cashloop --remote \
  --command="DELETE FROM users WHERE phone='01099990001'"
```

## What the tests cover

- `node cloudflare/test_auth.mjs` - register, me, wrong password, duplicate phone, logout, the guest
  basket adopted on sign-in, a claimed user id header refused, and a session that survives the
  database handle being closed and reopened (the code's view of a Worker restart).
- `node cloudflare/test_assistant.mjs` - the assistant answering from the catalogue with real prices
  and the shop's cashback rate, a product that is not on the shelf refused rather than swapped, a
  chat "confirm" that never places an order, the voice path requiring a signed-in customer, and a
  broken model key falling back to the catalogue instead of failing.
