# Edits to the built index.html

The static build is the app's own screens with `static-api.js` in front of `/api/*`. Three edits
belong to the checkout and are made to the built `index.html`:

1. The confirm button carries an id, so it can be disabled:
   `<button class="btn" id="placebtn" onclick="place()">`

2. A spinner style is added to the page CSS:
   `.spin{display:inline-block;width:14px;height:14px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;vertical-align:-2px;animation:sp .7s linear infinite}@keyframes sp{to{transform:rotate(360deg)}}.btn[disabled]{opacity:.75;cursor:progress}`

3. The order card shows the public order code and cancels by it:
   `#${esc(o.code||o.id)}` and `onclick="cancelO('${o.code||o.id}')"` (the numeric id cannot be
   passed as a bare string in an onclick).

4. Paying from the wallet is on by default when the balance covers the whole order, and it says so
   in one line the customer can undo with one tap:
   `هتدفع من المحفظة، رصيدك X · اضغط للتحويل لكاش عند الاستلام`
   The cash line reads `مدفوع بالكامل من المحفظة` when nothing is due on delivery.

5. The wallet row is a two-line grid, so it never wraps raggedly:
   `.walletrow{display:grid;grid-template-columns:auto 1fr;column-gap:10px;align-items:center;padding:10px 0}`
   with the checkbox in the first column and two stacked spans in the second: the choice and the
   amount on the first line, the way to switch on the second. Checked at 390px with balances of
   750, 10,000 and 100,000 EGP: one line each, no overflow.

6. `place()` takes the tap before it does anything else: it refuses a second call, disables the
   button and shows `بيتحمّل…`, and sends the order to the Worker in one request with an
   `idem_key` that is created once per basket. The button comes back only on a real failure.

The order request itself:

    POST https://cashloop-api.cashloop.workers.dev/api/orders/direct
    { items:[{merchant_id, product_id, qty}], address, payment:'cash', idem_key }

Two taps on a 3s link made one order (CL-DUYTU1FB2), and the second tap found the button
disabled. The server side holds the same line: the same idem_key can only ever make one order.

## 2026-12-07 - store page weight

1. Character video is lazy and home only. The markup is
   `<video data-src="/img/char/cl-idle-sm.mp4" poster="/img/char/cl-idle.jpg" muted loop playsinline preload="none">`
   and a small IntersectionObserver in `index.html` sets `src` when the element is on screen.
   The store page no longer loads it at all. The two character files are now part of the
   deployment (they were missing, so the page was fetching the SPA fallback HTML, 81 KB per miss).
2. Data chunks are 40 products, not 200: `build_static.py` writes `data/m/<merchant>/<n>.json`
   with one screen of products and only the fields a card reads. `data/m/3/0.json` went from
   12,427 bytes to 2,555 bytes. The client reads `chunkSize` from `data/manifest.json`, so the
   shelf still fetches exactly the chunk it needs.
3. Deploy with `deploy_pages.py <project> <root>`, or `npx wrangler@3.114.0 pages deploy <root>
   --project-name <project>`. The hand-rolled asset upload in `pagesup2.py`/`finalize2.py` now
   produces deployments that answer 500 even for a single file, while existing deployments keep
   serving; wrangler's upload works. Do not trust a `success` deployment status without fetching
   the deployment URL.
4. `not_found_handling` is the SPA fallback, so a missing asset answers 200 with the app HTML.
   Check a missing asset by content type, not by status code.

## 2026-12-07 - deploy path

`deploy_and_verify.py <project> <root>` is the only way to publish this site.

- It audits the build first: every local asset path the HTML and CSS reference must exist on
  disk, so a referenced-but-missing file stops the deploy before anything is published.
- It deploys through wrangler.
- It audits the deployment: every file in the build must answer 200 with the content type its
  extension implies and never as text/html, files under 200 KB are compared by sha256, and the
  root must serve the build's index.html byte for byte.
- Any problem rolls the project back to the deployment that was live before, and the script
  exits 1. A deployment that answers 500 anywhere is never left live.

The old hand-rolled uploaders (`pagesup2.py`, `pagesdeploy2.py`, `finalize2.py`) are gone: they
started producing deployments that answer 500 for every file, including a single-file deploy on
a fresh project, while their status still said success.
