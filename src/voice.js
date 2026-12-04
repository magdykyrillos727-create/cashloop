// Voice ordering intent router. It turns one Egyptian-Arabic utterance into tool calls from
// src/tools.js and a spoken reply. The wake word itself is handled on the phone, before this runs.
const { runTool, cartToken, invoice, normCart } = require('./tools');
const C = require('./core');
const { norm } = require('./text');

const NUM = { 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'تلاتة': 3, 'ثلاثه': 3, 'اربعه': 4, 'اربعة': 4, 'خمسه': 5, 'خمسة': 5,
  'سته': 6, 'ستة': 6, 'سبعه': 7, 'سبعة': 7, 'تمانيه': 8, 'تمانية': 8, 'تسعه': 9, 'تسعة': 9, 'عشره': 10, 'عشرة': 10 };
const CONFIRM_WORDS = ['ابعت', 'ارسل', 'أرسل', 'اعمله', 'أعمله', 'اكد', 'أكد', 'اتمم', 'أتمم', 'خلص', 'يلا ابعت', 'تمام ابعت', 'ايوه اكد', 'أيوه أكد', 'تمام اكد'];
const NEGATIONS = ['مش', 'بلاش', 'لا ', 'مات', 'استنى', 'لأ'];
const money = p => `${Math.round((p || 0) / 100).toLocaleString('ar-EG')} جنيه`;
const AR = n => Number(n || 0).toLocaleString('ar-EG');
// Cashback the customer will actually earn: on the cash they hand over, never on redeemed wallet
// credit, and only for stores that advertise it. Regulated stores (the pharmacy) stay silent.
function cashbackFor(db, customer_id, inv, use_wallet) {
  if (!inv || !inv.show_cashback || !inv.cashback_bp || !inv.total) return 0;
  let wallet_used = 0;
  if (use_wallet) wallet_used = Math.min(C.walletBalance(db, customer_id), inv.total);
  return C.pct(inv.total - wallet_used, inv.cashback_bp);
}
const cbLine = cb => cb > 0 ? ` وهيرجعلك ${money(cb)} على المحفظة.` : '';
// Cashback detail for the spoken answer: per item where the store shows it, one transaction-level
// sentence where it does not (the pharmacy). The item amounts add back to the store total exactly.
function cbDetail(db, customer_id, inv, use_wallet) {
  const total = cashbackFor(db, customer_id, inv, use_wallet);
  if (!total) return { total: 0, lines: [] };
  const cash = inv.total - (use_wallet ? Math.min(C.walletBalance(db, customer_id), inv.total) : 0);
  const ratio = inv.total ? cash / inv.total : 0;
  const lines = (inv.lines || []).map(l => ({ name: l.name, cb: inv.show_cashback ? C.pct(Math.floor(l.line * ratio), inv.cashback_bp) : 0 }));
  if (inv.show_cashback && lines.length) {
    const d = total - lines.reduce((a, l) => a + l.cb, 0);
    if (d) { let bi = 0; lines.forEach((l, i) => { if ((inv.lines[i] || {}).line >= (inv.lines[bi] || {}).line) bi = i; }); lines[bi].cb += d; }
  }
  return { total, lines };
}

const isConfirm = t => { const n = norm(t); if (NEGATIONS.some(x => n.includes(norm(x)))) return false;
  return CONFIRM_WORDS.some(w => n === norm(w) || n.endsWith(' ' + norm(w)) || n.startsWith(norm(w) + ' ')); };
const qtyIn = t => { const n = norm(t); const d = n.match(/\b(\d{1,2})\b/); if (d) return +d[1];
  for (const [w, v] of Object.entries(NUM)) if (n.includes(norm(w))) return v; return null; };
const lineRef = t => { const n = norm(t); if (/التاني|التانيه|التانية/.test(n)) return 2; if (/التالت|التالته|التالتة/.test(n)) return 3;
  if (/الاول|الاولي|الاولى/.test(n)) return 1; if (/الاخير|الاخيره|الاخيرة/.test(n)) return -1; return null; };
const wantsInvoice = t => /فاتوره|فاتورة|قولي|اقرا|اقرأ|ايه عندي|اي عندي/.test(norm(t));
const wantsRemove = t => /شيل|امسح|احذف|الغى|الغي/.test(norm(t));
const wantsAdd = t => /هات|عايز|عاوز|ضيف|زود|اضف|أضف|محتاج|جيبي|جيب/.test(norm(t));
const wantsSearch = t => /فين|عندكم|موجود|بكام|سعر/.test(norm(t));

function handle(db, { customer_id, text, cart, confirm_token, address, use_wallet }) {
  const ctx = { db, customer_id, cart: normCart(cart), address, confirm_token };
  const said = String(text || '').trim();
  const calls = [];
  const run = (name, args) => { const r = runTool(name, args, { ...ctx, cart: ctx.cart }); calls.push({ name, args, ...r }); if (r.cart) ctx.cart = r.cart; return r; };
  const row = db.prepare('SELECT assistant_name FROM customers WHERE id=?').get(customer_id);
  const name = (row && row.assistant_name) || 'كاشلوب';
  const out = extra => { const inv = invoice(db, customer_id, ctx.cart);
    const cb = cashbackFor(db, customer_id, inv, use_wallet);
    // the invoice the phone draws needs the cashback amount on it, not only a preview number
    return { tool_calls: calls, cart: ctx.cart, invoice: { ...inv, cashback: cb }, confirm_token: cartToken(db, customer_id, ctx.cart), assistant_name: name,
      cashback_preview: cb, ...extra }; };

  if (!said) return out({ spoken: '' });

  if (isConfirm(said)) {
    const r = run('place_order', { confirm_token: confirm_token, address, use_wallet: !!use_wallet });
    if (r.error) return out({ spoken: r.stale ? 'السلة اتغيرت يا فندم، خليني أقرألك الفاتورة تاني.' : r.error, error: r.error });
    const cb = r.result.show_cashback ? r.result.cashback : 0;
    return out({ spoken: `تم يا فندم، الطلب رقم ${AR(r.result.order_id)}. دفعت ${money(r.result.cash_due)} كاش.${cb > 0 ? ` وكاش باك ${money(cb)} على المحفظة.` : ''}`, placed: r.result });
  }

  if (/خلي|خليه|خليها|خليهم|غير الكميه|غير الكمية/.test(norm(said))) {
    const q = qtyIn(said); const ref = lineRef(said); const lines = ctx.cart.items;
    const idx = ref === -1 ? lines.length : (ref || lines.length);
    if (q != null && idx >= 1 && idx <= lines.length) {
      run('set_quantity', { line: idx, qty: q });
      const inv = invoice(db, customer_id, ctx.cart);
      return out({ spoken: `تمام، خليتها ${AR(q)}. الفاتورة بقت ${money(inv.total)}.${cbLine(cashbackFor(db, customer_id, inv, use_wallet))}`, invoice: inv });
    }
  }

  if (wantsRemove(said)) {
    const ref = lineRef(said); const lines = ctx.cart.items;
    const idx = ref === -1 ? lines.length : (ref || lines.length);
    if (idx >= 1 && idx <= lines.length) {
      run('remove_line', { line: idx });
      const inv = invoice(db, customer_id, ctx.cart);
      return out({ spoken: `شلتها. الفاتورة بقت ${money(inv.total)}.${cbLine(cashbackFor(db, customer_id, inv, use_wallet))}`, invoice: inv });
    }
  }

  if (wantsInvoice(said) && !wantsAdd(said)) {
    const inv = invoice(db, customer_id, ctx.cart);
    calls.push({ name: 'read_invoice', result: inv });
    return out({ spoken: speakInvoice(inv, cbDetail(db, customer_id, inv, use_wallet)), invoice: inv });
  }

  if (wantsAdd(said) || wantsSearch(said)) {
    const query = said.replace(/\b(هات لي|هاتلي|هات|عايز|عاوز|ضيف|زود|اضف|أضف|محتاج|فين|عندكم|موجود|بكام|سعر|يا|كاشلوب|لو سمحت)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const s = run('search_products', { query });
    const items = (s.result && s.result.items) || [];
    if (!items.length) return out({ spoken: `مفيش عندنا ${query || 'الحاجة دي'} دلوقتي. تحب أدور على حاجة تانية؟` });
    const best = items[0];
    if (wantsAdd(said)) {
      const variant = (best.matching_variants || [])[0];
      run('add_to_cart', { product_id: best.product_id, variant_id: variant ? variant.id : null, qty: qtyIn(said) || 1, merchant_id: best.merchant_id });
      const inv = invoice(db, customer_id, ctx.cart);
      const vtxt = variant ? ` مقاس ${variant.size || ''} لون ${variant.colour_ar || variant.colour || ''}` : '';
      return out({ spoken: `ضفت ${best.name_ar || best.name}${vtxt} بـ ${money(best.price)}. الفاتورة بقت ${money(inv.total)}.${cbLine(cashbackFor(db, customer_id, inv, use_wallet))} أقرألك الفاتورة؟`, invoice: inv, suggestions: items.slice(0, 6) });
    }
    return out({ spoken: `لقيت ${AR(s.result.count)} حاجة. الأرخص ${best.name_ar || best.name} بـ ${money(best.price)}.`, suggestions: items.slice(0, 6) });
  }

  return out({ spoken: 'مش فاهم قصدك يا فندم. تقولي عايز إيه وأنا أجهزه.' });
}

function speakInvoice(inv, detail) {
  if (!inv.lines || !inv.lines.length) return 'السلة فاضية يا فندم.';
  const parts = inv.lines.map((l, i) => `${i + 1}) ${l.name}${l.variant ? ' ' + l.variant : ''}، ${l.qty}، بـ ${money(l.line)}`).join('. ');
  const d = typeof detail === 'number' ? { total: detail, lines: [] } : (detail || { total: 0, lines: [] });
  let cb = '';
  if (d.total > 0) {
    if (inv.show_cashback && d.lines.length) {
      const per = d.lines.filter(l => l.cb > 0).map(l => `${l.name} ${money(l.cb)}`).join('، ');
      cb = per ? ` الكاش باك: ${per}، والإجمالي ${money(d.total)} على المحفظة.` : ` وهيرجعلك ${money(d.total)} على المحفظة.`;
    } else {
      cb = ` وإجمالي الكاش باك على المعاملة ${money(d.total)} على المحفظة.`;   // pharmacy: never a discount on a medicine
    }
  }
  return `الفاتورة فيها ${parts}. الإجمالي ${money(inv.total)}.${cb} أبعتها؟`;
}

module.exports = { handle, speakInvoice, isConfirm, cbDetail };
