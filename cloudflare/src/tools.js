// Gemini function calling, kept in one small module so the loop can be read and tested without a model.
//
// The pattern is the one every agent framework runs, and the one the four videos show:
//   1. declare tools (name, description, JSON-schema parameters) and send them with the sentence;
//   2. the model answers with one or more `functionCall` parts instead of text;
//   3. the Worker runs each call against the catalogue and the cart, and nothing else;
//   4. every result goes back in ONE turn as `functionResponse` parts, so three products in one
//      sentence are three calls in one turn, not three round trips;
//   5. the model reads the results and answers in words, or asks for another round.
//
// The model never sees a price it did not get from a row, and never invents a product id: the
// dispatcher only accepts an id a search in this same turn returned.

export const TOOL_DECLS = [
  {
    name: 'search_products',
    description: 'ابحث في كتالوج كاش لوب عن صنف بالاسم اللي العميل قاله. استخدمها مرة لكل صنف في الجملة. بترجع أصناف حقيقية بس بسعرها ومحلها.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'اسم الصنف زي ما العميل قاله، من غير كلمات زيادة' },
        limit: { type: 'INTEGER', description: 'أقصى عدد نتائج، من 1 لـ6' },
      },
      required: ['query'],
    },
  },
  {
    name: 'add_to_cart',
    description: 'ضيف صنف للسلة. الاستخدام بس بـproduct_id رجع من search_products في نفس الرد. الكمية من كلام العميل بس، ولو مقالش تبقى 1.',
    parameters: {
      type: 'OBJECT',
      properties: {
        product_id: { type: 'INTEGER', description: 'رقم الصنف اللي رجع من search_products' },
        qty: { type: 'NUMBER', description: 'الكمية اللي العميل قالها، ولو مقالش سيبها 1' },
      },
      required: ['product_id'],
    },
  },
  {
    name: 'view_cart',
    description: 'شوف السلة اللي اتبنت لحد دلوقتي: الأصناف والكميات والإجمالي.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'remove_from_cart',
    description: 'شيل صنف من السلة.',
    parameters: {
      type: 'OBJECT',
      properties: { product_id: { type: 'INTEGER', description: 'رقم الصنف' } },
      required: ['product_id'],
    },
  },
  {
    name: 'review_and_confirm_invoice',
    description: 'راجع الفاتورة قبل الدفع: الأصناف والكميات، التوصيل، خصم المحفظة، الكاش باك، والإجمالي اللي هيتدفع. الأرقام كلها من الكود مش منك، وممنوع تقول رقم مش منها. نادي عليها قبل ما تأكد أي أوردر.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'suggest_alternatives',
    description: 'لما صنف مش موجود في المحل أو أغلى من ميزانية العميل، بترجع بدائل حقيقية من الرف بنفس القسم أو المحل. ممنوع تمامًا على أي دواء أو صيدلية: الدوا مش بياخد بديل، والرد بيبقى "مش موجود" وخلاص.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'اسم الصنف اللي العميل طلبه' },
        product_id: { type: 'INTEGER', description: 'رقم الصنف اللي مش موجود، لو معروف من البحث' },
        budget_egp: { type: 'NUMBER', description: 'أقصى سعر بالجنيه اللي العميل قاله، لو قاله' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_store_and_item_info',
    description: 'معلومات من الداتابيز: المحل فاتح دلوقتي ولا لأ، مدة التوصيل، وحجم أو وزن الصنف وسعره.',
    parameters: {
      type: 'OBJECT',
      properties: {
        product_id: { type: 'INTEGER', description: 'رقم الصنف اللي العميل بيسأل عنه' },
        store: { type: 'STRING', description: 'اسم المحل لو العميل سأل عن محل مش عن صنف' },
      },
      required: [],
    },
  },
  {
    name: 'query_products',
    description: 'فلترة على الرف نفسه: قسم، مدى سعر بالجنيه، محل، وكلمة من الاسم أو البراند. استخدمها لما العميل يسأل عن حاجة في قسم أو تحت سعر، مش لما يقول اسم صنف بالظبط (ده search_products). كل اللي بترجعه أصناف حقيقية بسعرها.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'كلمة من اسم الصنف أو البراند، لو العميل قالها' },
        category: { type: 'STRING', description: 'اسم القسم زي ما هو على الرف: مشروبات، ألبان، أدوية، عناية' },
        merchant: { type: 'STRING', description: 'اسم المحل، لو العميل حدده' },
        min_price_egp: { type: 'NUMBER', description: 'أقل سعر بالجنيه، لو العميل قاله' },
        max_price_egp: { type: 'NUMBER', description: 'أقصى سعر بالجنيه، لو العميل قاله' },
        limit: { type: 'INTEGER', description: 'أقصى عدد نتائج، من 1 لـ12' },
      },
      required: [],
    },
  },
  {
    name: 'recommendation',
    description: 'ترشيح من الرف نفسه لما العميل يقول إيه الأرخص أو إيه الأحسن سعرًا أو إيه الأكثر طلبًا. الأساس واحد من التلاتة بالظبط. ممنوع ترشح دوا بدل دوا: الدوا بيترشح بنفس اسمه بس (علبة أو تركيز تاني).',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'الصنف أو القسم اللي بيرشح فيه' },
        basis: { type: 'STRING', description: 'cheapest أو best_value أو most_ordered' },
        limit: { type: 'INTEGER', description: 'عدد الترشيحات، من 1 لـ6' },
      },
      required: ['query', 'basis'],
    },
  },
  {
    name: 'place_order',
    description: 'تجهيز الطلب: بترجع السلة كلها بأصنافها وكمياتها والتوصيل والإجمالي، وبتطلع intent_id للشاشة. الأداة دي مبتسجلش الطلب أبدًا: العميل لازم يراجع الفاتورة ويأكد من الزرار اللي على الشاشة. ممنوع تقول "تم الطلب" قبل التأكيد.',
    parameters: { type: 'OBJECT', properties: {} },
  },
];

const MAX_LINES = 12;
const MAX_QTY = 20;

// A cart is the lines the model added, in the order it added them. It holds ids and quantities only:
// the price of every line is read from the row the id came from, never from the model.
export function createCart() {
  const lines = [];
  return {
    add(productId, qty) {
      const id = String(productId);
      const n = Math.max(0.05, Math.min(MAX_QTY, Number.isFinite(Number(qty)) && Number(qty) > 0 ? Number(qty) : 1));
      const same = lines.find((l) => l.product_id === id);
      if (same) { same.qty = Math.min(MAX_QTY, same.qty + n); return same; }
      if (lines.length >= MAX_LINES) return null;
      const line = { product_id: id, qty: n };
      lines.push(line);
      return line;
    },
    remove(productId) {
      const i = lines.findIndex((l) => l.product_id === String(productId));
      if (i < 0) return false;
      lines.splice(i, 1);
      return true;
    },
    lines() { return lines.map((l) => ({ ...l })); },
    size() { return lines.length; },
  };
}

// The loop. `callModel(contents)` returns {ok, parts, usage, model} or {ok:false, reason, down};
// `dispatch(name, args)` returns the JSON that goes back to the model and never throws.
export async function runToolLoop({ question, callModel, dispatch, maxRounds = 3, deadline = 0 }) {
  const contents = [{ role: 'user', parts: [{ text: String(question || '') }] }];
  const trace = [];
  let usage = null;
  let model = null;
  for (let round = 1; round <= maxRounds; round++) {
    // The voice screen is waiting on this: a loop that keeps asking is worth less than a plain answer
    // that arrives. Past the deadline the calls already made still count, only the sentence is dropped.
    if (deadline && Date.now() > deadline) return { ok: false, reason: 'deadline', trace, rounds: round };
    const res = await callModel(contents, deadline ? Math.max(1200, deadline - Date.now()) : 0);
    if (!res || !res.ok) return { ok: false, reason: (res && res.reason) || 'model', down: !!(res && res.down), trace, rounds: round };
    model = res.model || model;
    if (res.usage) {
      usage = usage || { prompt: 0, output: 0, total: 0 };
      usage.prompt += res.usage.prompt || 0;
      usage.output += res.usage.output || 0;
      usage.total += res.usage.total || 0;
    }
    const parts = Array.isArray(res.parts) ? res.parts : [];
    const calls = parts.filter((p) => p && p.functionCall && p.functionCall.name);
    if (!calls.length) {
      const text = parts.map((p) => p.text || '').join('').trim();
      return { ok: true, text, trace, usage, model, rounds: round };
    }
    // The model's own turn goes back in as it came, function calls and all, or the next call has no
    // record of what it asked for.
    contents.push({ role: 'model', parts });
    const READ_ONLY_TOOLS = new Set([
      'search_products', 'view_cart', 'query_products', 'recommendation',
      'suggest_alternatives', 'get_store_and_item_info', 'read_cart', 'read_cashback',
    ]);
    const runOne = async (part) => {
      const name = part.functionCall.name;
      const args = part.functionCall.args || {};
      let out;
      try {
        out = await dispatch(name, args);
      } catch (e) {
        out = { error: String((e && e.message) || e).slice(0, 120) };
      }
      return { name, args, out };
    };
    const results = new Array(calls.length);
    let idx = 0;
    while (idx < calls.length) {
      if (READ_ONLY_TOOLS.has(calls[idx].functionCall.name)) {
        const start = idx;
        while (idx < calls.length && READ_ONLY_TOOLS.has(calls[idx].functionCall.name)) idx++;
        const batch = await Promise.all(calls.slice(start, idx).map(runOne));
        for (let k = 0; k < batch.length; k++) results[start + k] = batch[k];
      } else {
        results[idx] = await runOne(calls[idx]);
        idx++;
      }
    }
    const responses = [];
    for (const r of results) {
      trace.push({ name: r.name, args: r.args, result: r.out });
      // One functionResponse per call, all of them in a single user turn: that is what makes three
      // products in one sentence three parallel calls instead of three round trips.
      responses.push({ functionResponse: { name: r.name, response: r.out } });
    }
    contents.push({ role: 'user', parts: responses });
  }
  // Still asking after the last round: the calls it made are real and the cart is built, so the caller
  // can still use them; only the sentence is missing.
  return { ok: false, reason: 'rounds', trace, usage, model, rounds: maxRounds };
}
