// The utterance corpus: real Egyptian-Arabic phrasing in, one exact expected outcome out.
//
// Each case is a short conversation. Every step says what the customer says and what must happen: the question
// it has to ask (asks), what the answer must mention (has), what it must never say (lacks), and what lands in the
// cart (cart). A case fails on the first step that does not match, so a regression names itself.
//
// The three order-flow defects from the video are the first three cases here, on purpose: they came back through
// real phrasing once and they will again.
module.exports = [
  // 1. the weight question carries the product, and the next message answers it
  { id: 'weight-carry', why: 'the weight question names its product and the next message answers it', steps: [
    { say: 'عايز أرز', asks: 'weight', has: ['أرز', 'كيلو'] },
    { say: '٢ كيلو', cart: [{ name: 'أرز', qty: 2 }] },
  ] },
  // 2. a weight with no question waiting must not crash and must not guess
  { id: 'weight-no-question', why: 'a weight said with nothing pending', steps: [
    { say: '٢ كيلو', noCrash: true, cart: [], lacks: ['ضفت'] },
  ] },
  // 3. a question never survives into another customer's session
  { id: 'pending-isolation', why: 'one customer\'s pending question is not another customer\'s', shared: true, steps: [
    { say: 'عايز أرز', asks: 'weight' },
  ], other: [
    { say: '٢ كيلو', lacks: ['ضفت أرز'] },
  ] },

  // ---- the rest of the surface, in the phrasing people actually use ----
  { id: 'named-product', steps: [{ say: 'عايز شاي', cart: [{ name: 'شاي', qty: 1 }] }] },
  { id: 'category-request', steps: [{ say: 'عايز حاجة للفطار', cart: [], has: [] }] },
  { id: 'fractional-weight', steps: [
    { say: 'عايز نص كيلو أرز', cart: [{ name: 'أرز', qty: 0.5 }] } ] },
  { id: 'missing-quantity', steps: [{ say: 'عايز أرز مصري', asks: 'weight', has: ['أرز'] }] },
  { id: 'two-shops-one-basket', steps: [
    { say: 'عايز أرز من الهايبر وبيتزا من المطعم', cart: [], noCrash: true } ] },
  { id: 'lab-booking', steps: [
    { say: 'عايز أحجز تحليل دم بكرة الساعة ٥', cart: [], noCrash: true, has: [] } ] },
  { id: 'offer-code', steps: [{ say: 'عندك كود خصم؟', cart: [], lacks: ['كودك'] }] },
  { id: 'return-request', steps: [{ say: 'عايز أرجّع طلب', cart: [], has: ['طلب'] }] },
  // a payment method is answered from what is actually configured: with no InstaPay handle set, it must not
  // promise one
  { id: 'payment-method', steps: [{ say: 'أدفع إزاي', cart: [], has: ['كاش'], lacks: ['إنستاباي'] }] },
  { id: 'address-by-voice', steps: [{ say: 'العنوان شارع الجمهورية بني مزار', cart: [], noCrash: true }] },
  { id: 'phone-number', steps: [{ say: 'رقمي ٠١٠١٢٣٤٥٦٧٨', cart: [], noCrash: true }] },
  { id: 'price-ceiling', steps: [{ say: 'عايز حاجة بـ ٢٠ جنيه', cart: [], noCrash: true }] },
  { id: 'place-name', steps: [{ say: 'أقرب صيدلية في بني مزار', cart: [], noCrash: true }] },
  // the medicine rule is hard: a named medicine is an order, a symptom never becomes a basket
  { id: 'symptom-never-a-basket', steps: [{ say: 'عندي برد', cart: [], has: ['سلامة'] }] },
  { id: 'named-medicine', steps: [{ say: 'عايز باراسيتامول', cart: [], noCrash: true }] },
  // sugar is a grocery, not a diagnosis: the illness gate must not swallow a kilo of it
  { id: 'sugar-is-sugar', why: 'a kilo of sugar is a grocery order, not the diabetes line', steps: [
    { say: 'عايز سكر', asks: 'weight', has: ['سكر'], lacks: 'روشتة' },
    { say: '٢ كيلو', cart: [{ name: 'سكر', qty: 2 }], lacks: 'روشتة' } ] },
  { id: 'diabetes-still-gated', why: 'diabetes in the sentence is still left to the pharmacist', steps: [
    { say: 'عندي سكر وعايز دوا', cart: [], has: ['الصيدلي'] } ] },
  { id: 'complaint', steps: [{ say: 'طلبي اتأخر', cart: [], noCrash: true }] },
  { id: 'out-of-scope', steps: [{ say: 'افتح اليوتيوب', cart: [], lacks: ['جنيه'] }] },
  { id: 'nonsense', steps: [{ say: 'زززززز', cart: [], lacks: ['جنيه'] }] },
  // ---- the rest of the function surface: change a line, remove a line, read it back, place it ----
  { id: 'set-quantity', why: 'a quantity change goes through set_quantity, not a second add', steps: [
    { say: 'عايز أرز', asks: 'weight' },
    { say: '١ كيلو', cart: [{ name: 'أرز', qty: 1 }] },
    { say: 'خليها ٢ كيلو', cart: [{ name: 'أرز', qty: 2 }] } ] },
  { id: 'remove-line', why: 'removing a line takes it out of the basket', steps: [
    { say: 'عايز أرز', asks: 'weight' },
    { say: '١ كيلو', cart: [{ name: 'أرز', qty: 1 }] },
    { say: 'شيل الأرز', cart: [] } ] },
  { id: 'read-invoice', why: 'reading the invoice back names the total', steps: [
    { say: 'عايز أرز', asks: 'weight' },
    { say: '١ كيلو', cart: [{ name: 'أرز', qty: 1 }] },
    { say: 'اقرا الفاتورة', has: ['الإجمالي'], noCrash: true } ] },
  { id: 'place-order', why: 'placing the order needs the confirmation, and the order lands', steps: [
    { say: 'عايز أرز', asks: 'weight' },
    { say: '١ كيلو', cart: [{ name: 'أرز', qty: 1 }] },
    { say: 'العنوان شارع الجمهورية بني مزار', noCrash: true },
    { say: 'أكد الطلب', noCrash: true },
    { say: 'تأكيد', noCrash: true } ] },
];
