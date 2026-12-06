// A row with no real price must say so, not show 0.01 EGP.
//
// The registry file leaves the price empty for a few hundred packs, and the importer stores 1 piastre
// so the row can exist (the schema refuses a price of zero). One piastre is not a price: this flags
// those rows price_on_request, which the card and the cart already read as "السعر عند الطلب" and which
// keeps them out of a checkout until a pharmacist sets a real number. Idempotent.
function applyPriceOnRequest(db) {
  const r = db.prepare('UPDATE products SET price_on_request=1 WHERE price<=1 AND COALESCE(price_on_request,0)=0').run();
  const n = db.prepare('SELECT COUNT(*) c FROM products WHERE price_on_request=1').get().c;
  console.log('por: flagged ' + r.changes + ', total ' + n);
  return { flagged: r.changes, total: n };
}
module.exports = { applyPriceOnRequest };
