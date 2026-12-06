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
