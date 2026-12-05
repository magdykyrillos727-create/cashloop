// Runs the utterance corpus against a seeded database. Every case is a conversation, and a case fails on the
// first step whose outcome is not what the corpus says it must be.
const assert = require('assert');
const C = require('./src/core');
const { seed } = require('./src/seed');
const A = require('./src/voice');
const corpus = require('./src/corpus');
const { takeAndClear } = require('./public/box.js');

const db = C.open(); seed(db);
const newCustomer = phone => C.addCustomer(db, phone, 'عميل ' + phone).id;
const pending = cid => db.prepare('SELECT kind, query FROM pending_questions WHERE customer_id=?').get(cid) || null;
const cartItems = cart => (cart && cart.items) || [];
const nameOf = it => { const p = db.prepare('SELECT name_ar, name FROM products WHERE id=?').get(it.product_id) || {}; return p.name_ar || p.name || ''; };
const itemText = cart => cartItems(cart).map(i => nameOf(i) + ' ' + i.qty).join(' | ');
const hasAny = (spoken, needles) => needles.every(n => String(spoken || '').includes(n));

(async () => {
  let steps = 0, cases = 0;
  const failures = [];
  let n = 0;
  for (const c of corpus) {
    cases++;
    const cid = newCustomer('0110000' + String(1000 + n++));
    let cart = { merchant_id: null, items: [] };
    try {
      for (const st of c.steps) {
        steps++;
        const r = await A.handle(db, { customer_id: cid, text: st.say, cart });
        cart = r.cart || cart;
        const p = pending(cid);
        if (st.asks) assert(p && p.kind === st.asks, `"${st.say}" should ask a ${st.asks} question, got ${p ? p.kind : 'nothing'}`);
        if (st.has) assert(hasAny(r.spoken, st.has), `"${st.say}" should say ${JSON.stringify(st.has)}, said: ${r.spoken}`);
        if (st.lacks) assert(!String(r.spoken || '').includes(st.lacks), `"${st.say}" should not say ${JSON.stringify(st.lacks)}: ${r.spoken}`);
        if (st.cart) {
          const want = st.cart, got = cartItems(cart);
          assert.equal(got.length, want.length, `"${st.say}" cart should hold ${want.length}, holds: ${itemText(cart)}`);
          want.forEach((w, i) => {
            const nm = nameOf(got[i]);
            assert(nm.includes(w.name), `"${st.say}" cart line ${i} should be ${w.name}, is ${nm}`);
            if (w.qty !== undefined) assert.equal(got[i].qty, w.qty, `"${st.say}" ${w.name} qty should be ${w.qty}, is ${got[i].qty}`);
          });
        }
        if (st.noCrash) assert(r && typeof r.spoken === 'string' && r.spoken.length > 0, `"${st.say}" should answer something`);
      }
      // the other side of the isolation case: a different customer says the same thing and gets nothing from it
      if (c.other) {
        const other = newCustomer('0120000' + String(2000 + n++));
        let oc = { merchant_id: null, items: [] };
        for (const st of c.other) {
          steps++;
          const r = await A.handle(db, { customer_id: other, text: st.say, cart: oc });
          oc = r.cart || oc;
          if (st.cart) assert.equal(cartItems(oc).length, st.cart.length, `another customer must not inherit the question: ${itemText(oc)}`);
          if (st.cart === undefined) assert(!pending(other), 'another customer has no pending question of their own');
          assert(!cartItems(oc).some(i => nameOf(i).includes('أرز')), 'the other customer never gets the first customer product');
          if (st.lacks) assert(!String(r.spoken || '').includes(st.lacks), `another customer should not be told ${st.lacks}`);
        }
        // and the first customer's question is still theirs
        assert(pending(cid) && pending(cid).kind === 'weight', 'the first customer still has their own question');
      }
    } catch (e) {
      failures.push(`${c.id}: ${e.message}`);
    }
  }

  // the message box: taking the text clears the box in the same step, so the next message starts empty
  const box = { value: 'عايز أرز' };
  assert.equal(takeAndClear(box), 'عايز أرز');
  assert.equal(box.value, '', 'the box is empty straight after sending');
  box.value = 'كيلو';
  assert.equal(takeAndClear(box), 'كيلو', 'a second message is its own text, not the old one plus it');
  assert.equal(takeAndClear({ value: '' }), '', 'an empty box sends nothing');

  if (failures.length) { console.error('corpus failures:\n - ' + failures.join('\n - ')); process.exit(1); }
  console.log(`utterance corpus passed: ${cases} cases, ${steps} steps`);
})().catch(e => { console.error(e); process.exit(1); });
