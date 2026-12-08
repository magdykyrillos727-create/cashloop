// The assistant on the Worker.
//
// Two halves, and the order matters: the catalogue answers first, the model second. A model call can
// be slow, rate-limited or missing entirely, and a customer who asks for milk must still get milk and
// a price. So the search runs on D1, and the model is only asked to put the answer into a sentence
// once there is something true to say. No price is ever invented: every number here is read from the
// products table in the same request.
//
// The model key is a Worker secret (GEMINI_API_KEY). With no key the assistant is a search that
// speaks; it never pretends to be a model.

const CONFIRM_LINE = 'راجع السلة وأكد';
const CONFIRM_WORDS = ['أكد', 'اكد', 'تأكيد', 'تم', 'اطلب', 'confirm'];
const STOP = new Set(['عايز', 'عاوز', 'محتاج', 'ممكن', 'لو', 'سمحت', 'من', 'في', 'على', 'عن', 'و', 'مع', 'يا', 'فندم',
  'حاجة', 'حاجات', 'عندك', 'عندكم', 'فيه', 'فيها', 'ايه', 'إيه', 'كام', 'بكام', 'دلوقتي', 'النهاردة', 'انا', 'أنا', 'هات']);

const norm = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .toLowerCase()
  .trim();

const words = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w));
const money = (cents) => {
  const v = (Number(cents) || 0) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};
const ar = (n) => String(n);

// One query per token, then rank in the Worker: the shop is small enough that ranking here costs
// nothing, and it keeps the SQL simple enough to read.
// A token is searched in the spellings Arabic actually writes it in: hamza forms of alef at the
// start, and ta marbuta or ha at the end. Without this "عايز ارز" finds nothing while the shelf says
// "أرز", which looks to the customer like the shop is empty. A normalised name column would be the
// tidier answer; until that exists, the variants do the job without a migration.
function variants(tok) {
  const out = new Set([tok]);
  // "لبن وبيض" arrives as one token, "وبيض". The conjunction is a prefix, not part of the name, so the
  // bare word is searched too - while a word that genuinely starts with و, like ورق, still matches itself.
  if (tok.length > 3 && tok[0] === 'و') out.add(tok.slice(1));
  const head = tok[0], tail = tok[tok.length - 1];
  const heads = { ا: ['ا', 'أ', 'إ', 'آ'], أ: ['أ', 'ا', 'إ', 'آ'], إ: ['إ', 'ا', 'أ', 'آ'], آ: ['آ', 'ا', 'أ', 'إ'] }[head] || [head];
  const tails = { ه: ['ه', 'ة'], ة: ['ة', 'ه'], ي: ['ي', 'ى'], ى: ['ى', 'ي'] }[tail] || [tail];
  for (const h of heads) for (const t of tails) out.add(h + tok.slice(1, -1) + t);
  for (const base of [...out]) {
    if (base === tok) continue;
    const bh = base[0], bt = base[base.length - 1];
    const hs = { ا: ['ا', 'أ', 'إ', 'آ'] }[bh] || [bh];
    const ts = { ه: ['ه', 'ة'], ة: ['ة', 'ه'], ي: ['ي', 'ى'], ى: ['ى', 'ي'] }[bt] || [bt];
    for (const h of hs) for (const t of ts) out.add(h + base.slice(1, -1) + t);
  }
  return [...out];
}

async function searchProducts(env, q, limit = 6) {
  const toks = words(q).slice(0, 4);
  if (!toks.length) return [];
  const groups = toks.map((t) => {
    const vs = variants(t);
    return '(' + vs.map(() => '(p.name_ar LIKE ? OR p.name_en LIKE ?)').join(' OR ') + ')';
  });
  const where = groups.join(' OR ');
  const args = toks.flatMap((t) => variants(t).flatMap((v) => [`%${v}%`, `%${v}%`]));
  const rows = await env.DB.prepare(
    `SELECT p.id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji, p.in_stock,
            p.price_on_request, p.merchant_id, m.name AS merchant_name, m.cashback_bp, m.show_cashback, m.emoji AS merchant_emoji
       FROM products p JOIN merchants m ON m.id = p.merchant_id
      WHERE p.in_stock = 1 AND (${where})
      LIMIT 60`
  ).bind(...args).all();
  // A word that starts a word in the name beats one buried inside another word: "بيض" must find eggs,
  // not "أرز أبيض". Substring hits are kept only when nothing better exists, so a shelf with no real
  // match still answers with its closest rows instead of nothing at all.
  const scored = (rows.results || []).map((r) => {
    const hay = norm(`${r.name_ar || ''} ${r.name_en || ''}`);
    let score = 0;
    for (const t of toks) {
      let best = 0;
      for (const v of variants(t)) {
        const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(^|\\s)${esc}(\\s|$)`).test(hay)) best = Math.max(best, 3);
        else if (new RegExp(`(^|\\s)${esc}`).test(hay)) best = Math.max(best, 2);
        else if (hay.includes(v)) best = Math.max(best, 1);
      }
      score += best;
    }
    return { r, score };
  }).sort((a, b) => b.score - a.score || a.r.price_cents - b.r.price_cents);
  const strong = scored.filter((x) => x.score >= 2);
  const pick = (strong.length ? strong : scored).slice(0, limit);
  return pick.map((x) => x.r);
}

// One shop per answer. Splitting a basket across shops means two deliveries and two fees, and the
// customer asked one question; the shop with the most matches is the one that answers it.
function basketOf(hits) {
  const byShop = new Map();
  for (const h of hits) byShop.set(h.merchant_id, (byShop.get(h.merchant_id) || 0) + 1);
  let best = null;
  for (const [mid, n] of byShop) if (!best || n > best.n) best = { mid, n };
  if (!best) return null;
  const lines = hits.filter((h) => h.merchant_id === best.mid);
  const items = lines.map((h) => ({
    product_id: h.id, name: h.name_ar, name_en: h.name_en, qty: 1, unit: h.unit,
    price: h.price_cents, line_total: h.price_cents, image_url: h.image_url, emoji: h.emoji,
    price_on_request: h.price_on_request ? 1 : 0,
  }));
  const total = items.reduce((a, i) => a + i.line_total, 0);
  const first = lines[0];
  return {
    merchant_id: best.mid, merchant_name: first.merchant_name, merchant_emoji: first.merchant_emoji,
    cashback_bp: first.cashback_bp || 0, show_cashback: first.show_cashback == null ? 1 : first.show_cashback,
    items, total,
  };
}

function cashbackOf(basket) {
  if (!basket || !basket.show_cashback || !basket.cashback_bp) return 0;
  return Math.floor((basket.total * basket.cashback_bp) / 10000);
}

function answerFor(basket, hits, q) {
  if (!hits.length) return `مفيش "${String(q).slice(0, 40)}" على الرف دلوقتي. جرّب كلمة تانية، أو ابعتلي اسم المنتج زي ما هو مكتوب.`;
  const cb = cashbackOf(basket);
  const lines = basket.items.slice(0, 3).map((i) => `${i.name} بـ${money(i.price)} جنيه`).join('، ');
  const head = `أه، ${lines} عند ${basket.merchant_name}.`;
  const more = basket.items.length > 3 ? ` وفي ${ar(basket.items.length - 3)} كمان في السلة.` : '';
  const cash = cb > 0 ? ` وهيرجعلك ${money(cb)} جنيه على المحفظة.` : '';
  return `${head}${more}${cash} ${CONFIRM_LINE} لو عاجبك.`;
}

// The model gets the catalogue rows as facts and is told to use nothing else. It is asked for one
// short Egyptian-Arabic sentence, because the app reads it aloud.
async function askModel(env, q, hits) {
  const key = env && env.GEMINI_API_KEY;
  if (!key) return null;
  const model = (env.GEMINI_MODEL || 'gemini-flash-latest').split(',')[0].trim();
  const facts = hits.slice(0, 6).map((h) => `- ${h.name_ar} | ${money(h.price_cents)} جنيه | ${h.merchant_name}`).join('\n') || '(لا يوجد شيء مطابق على الرف)';
  const body = {
    contents: [{ role: 'user', parts: [{ text: `سؤال العميل: ${q}\n\nالمنتجات المتاحة على الرف:\n${facts}` }] }],
    systemInstruction: { parts: [{ text: 'انت مساعد كاش لوب. رد بجملة أو جملتين بالمصري، من غير مقدمات. استخدم الأسعار والأسماء اللي في القائمة بس. لو مفيش منتج مطابق قول كده بصراحة وما تخترعش حاجة. ما تدّيش نصيحة طبية.' }] },
    generationConfig: { temperature: 0.4, maxOutputTokens: 220 },
  };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data && data.candidates && data.candidates[0] && data.candidates[0].content
      && data.candidates[0].content.parts && data.candidates[0].content.parts.map((p) => p.text || '').join('').trim();
    return text ? { text, model } : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function respond(env, q) {
  const query = String(q || '').trim().slice(0, 300);
  if (!query) return { error: 'اكتب سؤالك', code: 400 };

  // Confirming is a cart action, not a chat action: the assistant points at the cart and never
  // places an order from a sentence.
  if (CONFIRM_WORDS.includes(query) || CONFIRM_WORDS.includes(norm(query))) {
    return { mode: 'confirm', intent: 'confirm', answer: `مفيش أوردر بيتعمل من الشات. ${CONFIRM_LINE} في السلة.`,
      confirm_line: CONFIRM_LINE, needs_confirm: false, items: [], total: 0, cashback: 0, results: [] };
  }

  const hits = await searchProducts(env, query);
  const basket = basketOf(hits);
  const base = {
    mode: 'search', intent: 'search',
    answer: basket ? answerFor(basket, hits, query) : answerFor(null, [], query),
    confirm_line: basket ? CONFIRM_LINE : null,
    needs_confirm: !!basket,
    merchant: basket ? { id: basket.merchant_id, name: basket.merchant_name } : null,
    items: basket ? basket.items : [],
    total: basket ? basket.total : 0,
    cashback: cashbackOf(basket),
    show_cashback: basket ? basket.show_cashback : 1,
    missing: [],
    results: basket ? basket.items : [],
  };

  const model = await askModel(env, query, hits);
  if (model) {
    return { ...base, mode: 'model', answer: base.total ? `${model.text} ${CONFIRM_LINE} لو عاجبك.` : model.text, note: `model:${model.model}` };
  }
  return base;
}

export { respond, searchProducts, basketOf, cashbackOf, answerFor, norm, words, CONFIRM_LINE };
