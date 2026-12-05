# Cash Loop - developer handoff

Everything a developer needs to take this codebase over and keep building it. Written from the
repository as it stands; if the code and this document disagree, the code is right and this file
should be fixed.

## 1. What it is

A mobile-first, Arabic (RTL) shopping PWA for a small Egyptian town: a hypermarket, a pharmacy,
a clothes shop and restaurants in one app, with a wallet that earns cashback, cash on delivery,
a delivery subscription, per-merchant settlement, and a voice shopping assistant that can build a
basket and place an order after the customer confirms it out loud.

Single repository, single Node process, one SQLite file. No cloud services are required except the
Google Gemini API for the assistant's natural-language step (optional: the app degrades to a
keyword assistant without a key).

## 2. Stack

| Layer | Choice | Version |
| --- | --- | --- |
| Runtime | Node.js | 22 LTS (developed on 22.23.5) |
| HTTP | Express | 5.3 |
| Database | SQLite through better-sqlite3 (WAL mode) | 13.2 |
| Spreadsheet import | xlsx (CSV parsing for catalogue loads) | 0.18.5 |
| Front end | Plain HTML/CSS/JS, no build step, no framework | - |
| Assistant model | Google Gemini REST API (generateContent) | - |
| PWA | Web app manifest + service worker, installable | - |

Dependencies are deliberately few: `express`, `better-sqlite3`, `xlsx`. `@electric-sql/pglite` is
listed in `package.json` but nothing in `src/` requires it - remove it.

There is no bundler, no TypeScript, no CSS framework, and no ORM. SQL is written by hand in
`src/core.js`. That is a feature: the whole app runs with `node src/server.js`.

## 3. Layout

```
src/core.js        schema, migrations, ledger, orders, wallet, settlements, drivers, users  (the domain)
src/server.js      Express app: every HTTP route, auth middleware, static hosting
src/assistant.js   shopping assistant (meals, baskets, symptom handling) over the live catalogue
src/tools.js       voice ordering tool layer: search/add/set/remove/read_invoice/place_order
src/voice.js       Egyptian-Arabic intent router that calls those tools and writes the spoken reply
src/text.js        Arabic normalisation and search scoring (shared by search, catalogue, assistant)
src/meals.js       meal table used by the cooking-intent assistant
src/images.js      product photo selection by category and sector
src/importer.js    CSV catalogue importer
src/reports.js     statement/report queries
src/seed.js        demo seed: stores, staff, drivers, admin
src/examples.js    the five settlement worked examples, used as an executable check
test.js            settlement, ledger, wallet, order and assistant tests
public/            index.html (customer app), staff.html (merchant/admin/driver), CSS, JS, icons, photos
data/cashloop.db   the database file (created on first run)
```

## 4. Running it locally

Prerequisites: Node.js 22, npm, a Linux or macOS shell. No Docker needed.

```bash
git clone <repo> cashloop && cd cashloop
npm install
node src/seed.js            # creates data/cashloop.db, the demo catalogue and the staff accounts
node src/server.js          # http://localhost:3000
node test.js                # settlement + ledger + wallet + assistant tests
node src/examples.js        # prints the five settlement examples and asserts them
```

Environment variables (all optional):

| Variable | Default | Where the value comes from |
| --- | --- | --- |
| `PORT` | `3000` | hosting provider, or your shell |
| `DB_FILE` | `data/cashloop.db` | your choice; on a host, point it at a mounted volume |
| `GEMINI_API_KEY` | unset | Google AI Studio, project key for the assistant |
| `GEMINI_KEY_FILE` | `../.cashloop-secrets/gemini.key` (outside the repo) | file containing the key, one line |
| `GEMINI_MODELS` | `gemini-3.8-flash,gemini-3.7-flash,gemini-flash-lite-latest` | comma-separated fallback chain |
| `ADMIN_PASSWORD` | `admin123` | seed only; change before any real deployment |
| `MERCHANT_DEMO_PASSWORD` | `demo123` | seed only |

Never commit the Gemini key. It is read from `GEMINI_API_KEY` first, then from the key file, and
the key file lives outside the repository on purpose.

Demo logins created by the seed: `admin` / `admin123`, `merchant1`..`merchant8` / `demo123`,
`driver1` / `demo123`. The staff and driver surfaces are at `/staff.html`.

## 5. Authentication

Opaque bearer tokens stored in the database, sent as headers. No JWT, no session store.

- Customers: `POST /api/login` with a phone number issues (or returns) a customer row and its
  `token`. Sent as `x-token`.
- Staff (admin, merchant): `POST /api/staff/login` with username and password. Passwords are
  hashed with `scrypt` and a per-user random salt (`salt:hash` in `pass_hash`). Sent as
  `x-staff-token`.
- Drivers: their own token, sent as `x-driver-token`.
- Unified identity: the `users` table holds one row per person with `role` in
  `customer | merchant | driver | admin` (doctors will be a fifth role), linked to the matching
  `customers` / `merchants` / `drivers` row. `POST /api/auth/login` and `GET /api/auth/me` work
  across all roles.

Tokens do not expire. Before a public launch add expiry and rotation; that is a known gap, listed
in section 10.

## 6. Data model, one page

Catalogue
- `products` - master catalogue: `sku` (unique), `name`, `name_ar`, `name_en`, `description`,
  `category`, `subcategory`, `unit`, `price` (integer piastres), `image_url`, `emoji`, `rx`
  (prescription item), `controlled` (schedule drug, never sellable).
- `merchants` - one per store: `sector` (`hyper | pharmacy | clothes | restaurant`),
  `commission_bp`, `cashback_bp` (basis points, 300 = 3%), `show_cashback` (0 hides cashback from
  the storefront and cart; the customer still earns it), `open`, contact fields.
- `store_products` - which products a store sells, with an optional per-store price override and
  its own stock flag.
- `store_sections` - the storefront's tab order: rename, reorder, hide a category.
- `product_variants` - colour and size per product with stock per variant. A product with variants
  cannot be ordered without picking one, and stock is decremented per variant inside the order
  transaction.

Ordering
- `orders` - one row per order: `gross`, `wallet_used`, `cash_due`, `commission`, `cashback`,
  `merchant_due`, `delivery_fee`, `pass_used`, `status`
  (`placed | preparing | ready | delivered | cancelled`), `rx_required`, driver fields.
- `order_items` - line items with `variant_id` and `variant_label`.
- `prescriptions` / `prescription_quotes` - optional photo of a prescription attached to an order.

Money
- `journal` + `lines` - double-entry ledger. Every movement posts balanced debits and credits;
  `post()` refuses an unbalanced journal.
  Accounts: `CASH`, `WALLET_LIAB`, `ORDER_HOLD`, `MERCHANT_PAYABLE`, `COMMISSION_REVENUE`,
  `CASHBACK_EXPENSE`, `SUBSCRIPTION_REVENUE`, `DELIVERY_FEE_REVENUE`, `DRIVER_FEE_EXPENSE`,
  `DRIVER_PAYABLE`. `CASH`, `CASHBACK_EXPENSE` and `DRIVER_FEE_EXPENSE` are debit-normal; the rest
  are credit-normal.
- `wallet_transactions` - the customer-facing view of wallet movements (`EARN` / `REDEEM`).
- `pack_purchases` - delivery pass purchases, with the transfer reference the customer claims and
  an admin reconciliation list.
- `settlements` - per-merchant period settlements.

Settings
- `settings` (integers) and `text_settings` (strings): pack price and deliveries, fallback delivery
  fee, default assistant name, confirm secret, payment handles.

The invariant the whole system is built around: **cash on hand must always cover wallet
liabilities plus retained profit.** `C.treasury()` computes it and `C.walletConsistency()` checks
it; `test.js` asserts it after every settlement example.

### Money rules

- Commission is charged on the gross invoice: `commission = gross * commission_bp / 10000`.
- Cashback is earned only on the cash actually paid: `cashback = (gross - wallet_used) * cashback_bp / 10000`.
  Redeemed wallet balance never earns cashback.
- Sector defaults: hypermarket 5% commission / 3% cashback, pharmacy 12/8, clothes 15/10,
  restaurant 10/6. Each store can override both.
- Delivery: a pass is 30 EGP for 15 deliveries and is consumed per order; without a pass the
  fallback fee (15 EGP) applies.
- Settlement: the merchant is owed `gross - commission`; the platform keeps the commission and
  pays cashback out of it.

### The order path

1. `POST /api/orders` (or `place_order` from the voice assistant) calls `C.createOrder`.
2. Inside one SQLite transaction: validate every line (product exists in that store, price > 0,
   stock, variant chosen and in stock), compute gross, apply wallet up to the available balance,
   compute commission and cashback, consume a delivery pass or add the fee, insert the order and
   its items, decrement variant stock, and post the wallet hold to the ledger.
3. On delivery `C.completeOrderAndSettle` releases the hold, credits cashback to the wallet, posts
   merchant payable and the commission, and marks the order delivered.

### The confirm-token order path (voice)

`src/tools.js` derives a token as an HMAC-SHA256 over `customer_id | merchant_id | sorted lines`
with a secret stored in `settings`. `place_order` recomputes it from the cart sent in the same
request, so a token issued for one basket cannot place a different one. A stale "send it" fails
with "the cart changed, let me read the invoice again". The token is not stored anywhere.

## 7. Deploying it

Any host that runs Node 22 and gives you a persistent disk works. SQLite is the only state.

Cheapest sensible setups, small scale (a town, tens to low hundreds of orders a day):

- **Fly.io or Railway** with a 1 GB volume mounted at `/data` and `DB_FILE=/data/cashloop.db`:
  about $5-10/month. Run one instance only - SQLite with WAL does not want two writers.
- **A 1 vCPU / 1 GB VPS** (Hetzner, Contabo, DigitalOcean) behind Caddy or nginx for TLS:
  about $5-8/month. `systemd` unit running `node src/server.js`, `DB_FILE` on the same disk.
- **Render** works too, with a disk; the free tier does not give you a persistent disk.

Steps on any of them: install Node 22, copy the repo, `npm install --omit=dev`, set `DB_FILE`,
`PORT`, `GEMINI_API_KEY`, run `node src/seed.js` once, start the service, put TLS in front, point
the domain at it. Back up by copying the `.db`, `.db-wal` and `.db-shm` files together, or with
`sqlite3 data/cashloop.db ".backup /backups/cashloop-$(date +%F).db"` on a cron.

When order volume outgrows one box, move to Postgres (`@electric-sql/pglite` is already a
dependency, so an embedded Postgres path was started); that is a real migration, not a config
change.

## 8. Getting it into the app stores later

The app is a PWA today and installs from the browser. To ship in the stores, wrap it - do not
rewrite it:

- **Android**: a Trusted Web Activity (Bubblewrap) pointing at the hosted URL, or a thin Capacitor
  shell. Play Store needs a signed AAB, a privacy policy and a data-safety form.
- **iOS**: a WKWebView wrapper (Capacitor, or a minimal Swift shell) with the same URL. App Store
  review rejects "just a website" - plan for at least native push notifications and a native
  permission prompt for the microphone so the app has a reason to exist natively.
- Both wrappers need: the microphone permission declared (the voice assistant uses it), a
  `NSMicrophoneUsageDescription` on iOS, `RECORD_AUDIO` on Android, and a privacy policy covering
  voice capture. Speech recognition runs through the browser's own service (Google on Android,
  Apple on iOS), not through this server.

## 9. Testing

`node test.js` covers the five settlement examples, ledger balance, wallet consistency, the
zero-price guard, variant stock, and assistant behaviour. `node src/examples.js` prints the
worked settlement examples. There is no browser test suite; UI changes were verified with
headless Chrome screenshots during development.

## 9a. Product decisions taken in the build

These were chosen deliberately while building, so a new developer keeps them unless the owner says
otherwise. Each is a one-line summary with the alternative that was rejected.

- Storefront shelf cap: at most 120 products per view with a note saying how many exist in total.
  Rejected: sending all 24k pharmacy rows, which freezes a phone.
- Product photos: a category photograph until a real per-product image is loaded, then the real one.
  Rejected: no image at all, or an icon tile.
- Arabic search tolerance: an edit-distance fallback so a near-miss spelling still finds the item.
  Rejected: exact spelling only.
- Voice conversation window: 30 seconds after a reply before the wake word is needed again.
  Rejected: staying awake indefinitely, or a 10-second window.
- Assistant placement: its own screen, opened from the mic card on the home page.
  Rejected: a floating mic on every screen, or the assistant inline on the home page.
- Clothing and shoes: colour and size must be chosen before an item can be added to the cart.
  Rejected: defaulting to the first variant.
- Search results: capped at 40 rows.
  Rejected: returning every match.
- Cashback visibility: rate pills on store cards and sector tiles, hidden for stores with
  `show_cashback = 0` (the pharmacy).
  Rejected: hiding rates until the customer is inside a store.

Pending the owner's decision, do not change these on your own:
- Whether adding an item from another store should clear the cart (today it does).
- Whether the home screen matches the prototype exactly (losing the search box and two tabs) or
  keeps them.
- Driver pay: today a flat per-order fee set per driver.
- Whether the wallet toggle at checkout is on by default (today it is).
- The cancellation window: today the customer can cancel only while the order is still new.
- Whether the spoken assistant says prices out loud (today prices appear on the cards it shows).

## 10. Honest status

Finished and working:
- Customer app: stores, sections, search with Arabic normalisation, cart, wallet, orders, delivery
  pass with transfer reference, prescriptions (photo optional), pharmacy rx flags, controlled
  drugs blocked.
- Real product photography across storefront, search and assistant; brand icon set and manifest.
- Four role surfaces on one `users` table: customer, merchant (orders, sections, statement, open /
  closed), driver (board, claim, status, earnings), admin (settlements, treasury, packs, stores,
  products, users, drivers).
- Double-entry ledger with the cash invariant enforced and tested.
- Cashback visibility per store (`show_cashback`); pharmacy is off by default, so cashback on
  medicines appears only as an invoice line.
- Voice ordering: wake word, hands-free conversation, barge-in, cart tools, invoice read-back,
  confirm-token placement, per-customer assistant name with an admin default.

Stubbed or partial:
- The assistant's natural-language step falls back to keyword matching when the model call fails;
  it is a convenience layer, not the source of truth for prices.
- Product images are category photographs chosen by sector and keyword, not per-SKU photography.
- The pharmacy catalogue has 24,894 Arabic names, a large share of them transliterations rather
  than a verified drug database. Do not present them as official names.
- Merchant and admin dashboards are server-complete but the UI is thin in places.
- Tokens do not expire; there is no rate limiting on login.

Not built:
- Payment gateway (by decision: cash on delivery, InstaPay and Vodafone Cash transfers only).
- Native apps and store listings.
- Doctors as a fifth role (schema ready, feature not built).
- Lab orders (in-lab only, no home collection) - designed, not implemented.
- Push notifications, order tracking on a map, multi-city operation.
