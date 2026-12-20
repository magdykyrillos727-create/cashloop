// مطابقة الأعراض v2 — نفس normalizer المرجعي (norm.py) بالحرف، مع وزن الاسم ٣× وBM25 b=0.75
// وقاعدة subset: لو أفضل مرشح مش فيه كل توكنات اسم العَرَض، بنسأل «تقصد كذا؟» بدل إجابة واثقة غلط.
const DIAC = /[\u064B-\u0652\u0670\u0640]/g;
const FILLER = ['يا عم','يا باشا','لو سمحت','من فضلك','ممكن','عايز اعرف','محتاج اعرف','هو فيه','فيه ايه','ايه','بقى','كده','طب','طيب','دلوقتي','لو تكرمت','حاجه','حاجة','دوا','دواء','عندي','عندى','محتاج','عايز','بقاله','بقالها','ومش','مش','ومضايقني','مضايقني','تعبني','ومش قادر','مش قادر','قادر','من','في','على','عن','مع','انا','احنا','لو','سمحت','دكتور','ياريت'];
const STRICT = { 'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ى':'ي','ئ':'ي','ؤ':'و','ة':'ه','گ':'ك','پ':'ب','ڤ':'ف' };
const LOOSE = { 'ق':'ج','ض':'د','ذ':'ز','ظ':'ز','ث':'س' };
const NEG = ['مش','ما','لا','مفيش','بدون','غير','مت'];
const PREFIX = ['ال','ل','ب','و','ف'];

const base = (s) => String(s || '').normalize('NFKC').replace(DIAC, '')
  .replace(/[^\w\s\u0600-\u06FF]/g, ' ').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/\s+/g, ' ').trim();
const strict = (s) => { let x = base(s); for (const [a, b] of Object.entries(STRICT)) x = x.split(a).join(b); return x.replace(/(.)\1{2,}/g, '$1$1'); };
const dropFiller = (s) => { let x = ' ' + s + ' '; for (const f of [...FILLER].sort((a, b) => b.length - a.length)) x = x.split(' ' + f + ' ').join(' '); return x.replace(/\s+/g, ' ').trim(); };
const loose = (s) => { let x = strict(s); for (const [a, b] of Object.entries(LOOSE)) x = x.split(a).join(b); return x.replace(/(.)\1+/g, '$1'); };
export const normKey = (s) => dropFiller(strict(s));
export const hasNegation = (s) => strict(s).split(' ').some((t) => NEG.includes(t));
export function toks(s) {
  const x = loose(dropFiller(strict(s)));
  const out = [];
  for (const t of x.split(' ')) {
    if (t.length <= 2) continue;
    out.push(t);
    for (const p of PREFIX) if (t.startsWith(p) && t.length > p.length + 2) out.push(t.slice(p.length));
  }
  return out;
}

// تقسيم الكلمة الملزوقة: أجزاء كلها في القاموس، بأعلى تكرار. لو مفيش تقسيم كله في القاموس،
// الكلمة بتفضل زي ما هي — الصفر أهون من الغلط الواثق («اتخن» مش «اختناق»).
export function makeSplitter(vocab) {
  const has = (w) => vocab.has(w);
  function split(token) {
    if (token.length < 6 || has(token)) return [token];
    let best = null;
    for (let i = 3; i <= token.length - 3; i++) {
      const a = token.slice(0, i), b = token.slice(i);
      if (has(a) && has(b)) {
        const score = (vocab.get(a) || 0) + (vocab.get(b) || 0);
        if (!best || score > best.score) best = { parts: [a, b], score };
      }
    }
    return best ? best.parts : [token];
  }
  return split;
}

export function buildIndex(table) {
  const docs = [];
  for (const it of table.items || []) {
    const name = toks(it.symptom);
    const ph = (it.folded || []).flatMap((p) => toks(p));
    const tf = new Map();
    const bump = (t, w) => tf.set(t, (tf.get(t) || 0) + w);
    name.forEach((t) => bump(t, 2));
    ph.forEach((t) => bump(t, 1));
    docs.push({ it, tf, len: [...tf.values()].reduce((a, b) => a + b, 0) });
  }
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  const avg = docs.reduce((a, d) => a + d.len, 0) / Math.max(1, docs.length);
  const vocab = new Map();
  for (const d of docs) for (const [t, w] of d.tf) vocab.set(t, (vocab.get(t) || 0) + w);
  return { docs, df, avg, N: docs.length, vocab, split: makeSplitter(vocab) };
}


// ── norm2.py بالحرف: تقسيم دايمًا · سوابق متعددة · أقل عدد كلمات · fuzzy ──
const PRE2 = ['ال','ل','ب','و','ف','ا','ت','ي','ن','م'];
function seg(s, vocab, maxl) {
  const n = s.length;
  const best = new Array(n + 1).fill(null);
  best[0] = [];
  for (let i = 0; i < n; i++) {
    if (best[i] === null) continue;
    for (let j = Math.min(n, i + maxl); j > i; j--) {
      const w = s.slice(i, j);
      if (vocab.has(w)) {
        const c = best[i].concat([w]);
        if (best[j] === null || c.length < best[j].length) best[j] = c;
      }
    }
    if (best[i + 1] === null) best[i + 1] = best[i].concat([s[i]]);
  }
  return best[n] || [s];
}
export function tokens2(text, vocab, maxl) {
  const x = loose(dropFiller(strict(text)));
  const out = [];
  for (const t of x.split(' ')) {
    if (t.length <= 2) continue;
    const forms = new Set([t]);
    let cur = t;
    for (let k = 0; k < 2; k++) {
      for (const p of PRE2) {
        if (cur.startsWith(p) && cur.length - p.length >= 3) {
          const rest = cur.slice(p.length);
          if (vocab.has(rest)) { forms.add(rest); cur = rest; break; }
        }
      }
    }
    const known = [...forms].some((f) => vocab.has(f));
    if (!known && t.length >= 5) {
      const pieces = seg(t, vocab, maxl);
      if (pieces.length <= 3 && pieces.every((p) => vocab.has(p) || p.length === 1) && pieces.some((p) => vocab.has(p))) {
        for (const p of pieces) if (p.length > 1) forms.add(p);
      }
    }
    for (const f of forms) out.push(f);
  }
  return out;
}
function lev(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return dp[m][n];
}
function fuzzyForms(tok, vocab) {
  const out = [];
  const max = tok.length <= 5 ? 1 : 2;
  for (const v of vocab.keys()) {
    if (Math.abs(v.length - tok.length) > max) continue;
    if (lev(tok, v) <= max) out.push(v);
  }
  return out;
}

const K1 = 1.2, B = 0.75;
export function matchV2(index, text) {
  if (hasNegation(text)) return { negated: true, sid: null };
  // الافتراضي: التوكنة القديمة + تقسيم الكلمة الملزوقة (المقيس: غلط واثق ١٫٣٪).
  // tokens2 (norm2) بيتفعّل بـSYM_NORM2=1، وfuzzy بـSYM_FUZZY=1 — الاتنين اتقاسوا وطلعوا أسوأ على كتالوجنا.
  const maxl = Math.max(...[...index.vocab.keys()].map((v) => v.length), 8);
  let q = process.env.SYM_NORM2 === '1' ? tokens2(text, index.vocab, maxl) : toks(text).flatMap((t) => index.split(t));
  // fuzzy مقفول افتراضيًا: على كتالوجنا حوّل «اليراضي» (كلمة مش موجودة) لعَرَض غلط،
  // والغلط الواثق طلع من ١٫٣٪ لـ١٫٨٪. التقسيم لوحده أحسن.
  if (process.env.SYM_FUZZY === '1') {
    const extra = [];
    for (const t of q) if (!index.vocab.has(t)) for (const f of fuzzyForms(t, index.vocab)) extra.push(f);
    q = [...new Set(q.concat(extra))];
  }
  if (!q.length) return null;
  const scored = [];
  for (const d of index.docs) {
    let s = 0;
    for (const t of new Set(q)) {
      const tf = d.tf.get(t) || 0;
      if (!tf) continue;
      const df = index.df.get(t) || 0;
      const idf = Math.log(1 + (index.N - df + 0.5) / (df + 0.5));
      s += idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * d.len / index.avg));
    }
    if (s > 0) scored.push({ s, d });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.s - a.s);
  const best = scored[0];
  const nameToks = toks(best.d.it.symptom);
  const qset = new Set(q);
  const covers = nameToks.length ? nameToks.every((t) => qset.has(t)) : false;
  const alts = scored.slice(0, 3).map((x) => ({ sid: x.d.it.sid, symptom: x.d.it.symptom, score: Math.round(x.s * 100) / 100 }));
  // قاعدة subset بهامش ٠٫٣٥ (بارامترات Gemini النهائية): نسأل لو اسم العَرَض مش مغطّى
  // والفرق بين أفضل مرشح واللي بعده أقل من ٣٥٪ من درجة الأول.
  const second = scored[1];
  const margin = second ? (best.s - second.s) / best.s : 1;
  if (!covers && margin <= 0.35) return { clarify: true, sid: null, ask: `تقصد ${best.d.it.symptom}؟`, candidates: alts };
  const it = best.d.it;
  return { sid: it.sid, symptom: it.symptom, category: it.category, otc_class: it.otc_class, rx_class: it.rx_class,
    red_flags: it.red_flags, escalate: it.escalate, say: it.say || null, shelf: it.shelf || null,
    shelf_nav_only: !!it.shelf_nav_only, product_note: it.product_note || null, score: Math.round(best.s * 100) / 100 };
}
