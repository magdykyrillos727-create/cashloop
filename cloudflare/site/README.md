# Static storefront API

`static-api.js` answers the app's `/api/*` calls from static files on Pages: the catalogue, the
shelves, the instant search index, and the invoice (`/api/quote`). Browsing and opening the basket
never touch the Worker or D1.

The quote here follows the same rules as the Worker's order path, so the number the customer reads
is the number that gets taken:

- one delivery charge for the whole basket (`settings.fallback_delivery_fee`), never one per store
- cashback per store at that store's own `cashback_bp`, summed
- no delivery line for a basket that is all collection-only (lab)

`quote_test.cjs` runs the quote in node against the built data files and prints the numbers, so a
change to either side can be checked against the other.
