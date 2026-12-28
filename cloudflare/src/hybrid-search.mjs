// طبقة البحث الهجين (Hybrid Search: Keyword + Typesense + Cloudflare Workers AI @cf/baai/bge-m3)
// مصمّمة بمعمارية Cloudflare Workers بدون أي خدمات مدفوعة:
//   1) فك الكلمات الملتصقة في التفريغ الصوتي والكتابة السريعة (`unglueQuery`: «شرابصبيك» → «شراب صبيك»، «جلوباسين400مج» → «جلوباسين 400 مجم»).
//   2) مسار Typesense الاختياري (`TYPESENSE_URL` + `TYPESENSE_KEY`) بمهلة قصيرة (AbortController) وقاطع دائرة (circuit breaker) لمنع 1102.
//   3) مسار المتجهات `@cf/baai/bge-m3` على فهرس IVF-128 int8 الثابت (`/data/vec/centroids.bin` + `c000..c127.bin`) — يقرأ عنقودين فقط (~1.2ms CPU)
//      مع حارس جرعة صارم (`doseSig`) وحارس جذر صوتي/مادة فعالة لمنع الهلوسة الدلالية عبر الأقسام.
//   4) دمج النتائج بـ Reciprocal Rank Fusion (RRF) مع fallback فوري وآمن للمسار المحلي لو أي طبقة مقفولة أو متأخرة.

import { CATALOG_TOKENS, normName, doseSig, STOP } from './segment.mjs';

const CAT = new Set((CATALOG_TOKENS || '').split('\n').filter(Boolean));

// أشكال وصيغ المنتجات التي تلتصق بالاسم في التفريغ الصوتي أو الكتابة بدون مسافة
const GLUED_HEADS = [
  'اقراص', 'قرص', 'كبسولات', 'كبسوله', 'شراب', 'محلول', 'معلق', 'فيال', 'امبولات', 'امبول',
  'كريم', 'مرهم', 'قطره', 'قطرات', 'بخاخ', 'سبراي', 'لبوس', 'فوار', 'اكياس', 'كيس', 'جل', 'لوشن',
  'غسول', 'شامبو', 'بلسم', 'صابونه', 'صابون', 'سيروم', 'سيرم', 'زيت', 'لبن', 'جبنه', 'جبن',
  'عصير', 'مكرونه', 'علبه', 'علب', 'شريط', 'زجاجه', 'برطمان', 'مسحوق', 'مناديل',
];

export function phonFold(s) {
  return normName(s)
    .replace(/ص/g, 'س')
    .replace(/ط/g, 'ت')
    .replace(/[ضظذ]/g, 'ز')
    .replace(/ث/g, 'س')
    .replace(/ق/g, 'ك')
    .replace(/(.)\1+/gu, '$1');
}

export function skelConsonants(s) {
  return phonFold(s).replace(/[اوي]/g, '').replace(/\s+/g, '');
}

/**
 * يفك التصاق الرقم بالوحدة والتصاق كلمة الشكل/العبوة باسم المنتج («شرابصبيك» → «شراب صبيك»، «فىالراىسك» → «فيال رايسك»).
 * لا يمس أي كلمة موجودة بالفعل في قاموس الكتالوج (`CAT`).
 */
export function unglueQuery(raw) {
  const s0 = String(raw || '').trim();
  if (!s0) return s0;
  // فك الرقم الملتصق باسم عربي (≥٣ حروف عشان منكسرش «ب12» أو «د3» أو «b12») وفك الرقم عن الوحدة («جلوباسين400مج» → «جلوباسين 400 مجم»)
  let s = s0
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/([\u0621-\u064A]{3,})(\d)/gu, '$1 $2')
    .replace(/(\d)(ملجم|مليجرام|مجم|مج|مليلتر|كيلو|كجم|جرام|مل|جم|لتر|اقراص|كبسولات|كبسوله|امبولات|امبول|اكياس|عبوه|علبه|زجاجه|شرايط|شريط|قرص|كيس)(?=\s|$|[،,.؟?])/giu, '$1 $2')
    .replace(/(^|\s)مج(?=\s|$|[،,.؟?])/gu, '$1مجم');

  const isInflectedCatalogWord = (n) => {
    if (CAT.has(n)) return true;
    if (n.endsWith('تين') && n.length >= 5 && (CAT.has(n.slice(0, -3) + 'ه') || CAT.has(n.slice(0, -2)))) return true;
    if (n.endsWith('ين') && n.length >= 5 && (CAT.has(n.slice(0, -2)) || CAT.has(n.slice(0, -2) + 'ه'))) return true;
    if (n.endsWith('ات') && n.length >= 5 && (CAT.has(n.slice(0, -2)) || CAT.has(n.slice(0, -2) + 'ه'))) return true;
    return false;
  };
  const out = [];
  for (const tok of s.split(/\s+/).filter(Boolean)) {
    const n = normName(tok).replace(/ى/g, 'ي').replace(/\s+/g, '');
    if (!n || n.length < 6 || /\d/.test(n) || isInflectedCatalogWord(n)) {
      out.push(tok);
      continue;
    }
    let splitDone = false;
    for (const h of GLUED_HEADS) {
      if (n.startsWith(h) && n.length - h.length >= 3) {
        const rest = n.slice(h.length);
        const restBare = rest.startsWith('ال') ? rest.slice(2) : rest;
        if (h.length >= 4 || CAT.has(rest) || (restBare.length >= 3 && CAT.has(restBare))) {
          out.push(h, rest);
          splitDone = true;
          break;
        }
      }
      if (n.endsWith(h) && n.length - h.length >= 4) {
        const head = n.slice(0, n.length - h.length);
        if (h.length >= 4 || CAT.has(head)) {
          out.push(head, h);
          splitDone = true;
          break;
        }
      }
    }
    if (!splitDone) out.push(tok);
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

// ── كاش المتجهات وشاردات IVF-128 على مستوى الـ isolate ──────────────────────────
const VEC_CACHE = {
  origin: '',
  manifest: null,
  centroids: null, // Int8Array(K * 1024)
  shards: new Map(),
  inflight: new Map(),
  embLru: new Map(),
};
const EMB_LRU_MAX = 256;
const SHARD_LRU_MAX = 24;

let TS_DOWN_UNTIL = 0;

async function fetchBin(origin, rel, timeoutMs = 900) {
  const key = `bin:${rel}`;
  if (VEC_CACHE.inflight.has(key)) return VEC_CACHE.inflight.get(key);
  const p = (async () => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(`${origin}/data/vec/${rel}`, { signal: ctl.signal });
      if (!r || !r.ok) return null;
      const ab = await r.arrayBuffer();
      return new Uint8Array(ab);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      VEC_CACHE.inflight.delete(key);
    }
  })();
  VEC_CACHE.inflight.set(key, p);
  return p;
}

async function ensureVecIndex(env, timeoutMs) {
  const origin = String((env && env.SITE_ORIGIN) || 'https://cashloop.pages.dev').replace(/\/$/, '');
  if (VEC_CACHE.origin !== origin) {
    VEC_CACHE.origin = origin;
    VEC_CACHE.manifest = null;
    VEC_CACHE.centroids = null;
    VEC_CACHE.shards.clear();
  }
  if (VEC_CACHE.manifest && VEC_CACHE.centroids) return VEC_CACHE;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const [mRes, cBytes] = await Promise.all([
      fetch(`${origin}/data/vec/manifest.json`, { signal: ctl.signal }).then((r) => (r && r.ok ? r.json() : null)).catch(() => null),
      fetchBin(origin, 'centroids.bin', timeoutMs),
    ]);
    if (!mRes || !cBytes || !mRes.k || !mRes.dims) return null;
    VEC_CACHE.manifest = mRes;
    VEC_CACHE.centroids = new Int8Array(cBytes.buffer, cBytes.byteOffset, mRes.k * mRes.dims);
    return VEC_CACHE;
  } finally {
    clearTimeout(timer);
  }
}

async function loadVecShard(origin, meta, timeoutMs) {
  if (VEC_CACHE.shards.has(meta.cluster)) {
    const v = VEC_CACHE.shards.get(meta.cluster);
    VEC_CACHE.shards.delete(meta.cluster);
    VEC_CACHE.shards.set(meta.cluster, v);
    return v;
  }
  const bytes = await fetchBin(origin, meta.file, timeoutMs);
  if (!bytes || bytes.byteLength < meta.n * 4) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, meta.n * 4);
  const ids = new Int32Array(meta.n);
  for (let i = 0; i < meta.n; i++) ids[i] = dv.getInt32(i * 4, true);
  const vecOffset = bytes.byteOffset + meta.n * 4;
  const dims = (bytes.byteLength - meta.n * 4) / Math.max(1, meta.n);
  const vecs = new Int8Array(bytes.buffer, vecOffset, meta.n * dims);
  const parsed = { ids, vecs, n: meta.n, dims };
  if (VEC_CACHE.shards.size >= SHARD_LRU_MAX) {
    const oldest = VEC_CACHE.shards.keys().next().value;
    if (oldest !== undefined) VEC_CACHE.shards.delete(oldest);
  }
  VEC_CACHE.shards.set(meta.cluster, parsed);
  return parsed;
}

async function embedQueryBgeM3(env, q, timeoutMs = 900) {
  const key = normName(q);
  if (!key) return null;
  if (VEC_CACHE.embLru.has(key)) return VEC_CACHE.embLru.get(key);

  let vecFloat = null;
  if (env && typeof env.__embedder === 'function') {
    vecFloat = await env.__embedder(q).catch(() => null);
  } else if (env && env.AI && typeof env.AI.run === 'function') {
    let timer = null;
    try {
      const aiPromise = env.AI.run('@cf/baai/bge-m3', { text: [q] });
      const out = await Promise.race([
        aiPromise,
        new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('bge_timeout')), timeoutMs); }),
      ]);
      vecFloat = (out && out.data && out.data[0]) || null;
    } catch {
      vecFloat = null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  if (!vecFloat || vecFloat.length !== 1024) return null;

  // Quantize to unit-normalized Int8 [-127..127] so dot product uses fast integer SIMD/loops
  let normSq = 0;
  for (let i = 0; i < 1024; i++) normSq += vecFloat[i] * vecFloat[i];
  const inv = 1 / Math.max(Math.sqrt(normSq), 1e-9);
  const qInt8 = new Int8Array(1024);
  for (let i = 0; i < 1024; i++) {
    qInt8[i] = Math.max(-127, Math.min(127, Math.round(vecFloat[i] * inv * 127)));
  }
  if (VEC_CACHE.embLru.size >= EMB_LRU_MAX) {
    const oldest = VEC_CACHE.embLru.keys().next().value;
    if (oldest !== undefined) VEC_CACHE.embLru.delete(oldest);
  }
  VEC_CACHE.embLru.set(key, qInt8);
  return qInt8;
}

/**
 * بحث المتجهات عبر IVF-128 لـ @cf/baai/bge-m3 (~1.2ms CPU في الـ Worker).
 * يرجع [{ id, sim }] لأعلى المرشحين فوق حد التشابه.
 */
export async function bgeVectorSearch(env, q, topK = 20) {
  if (!env || String(env.BGE_VECTOR || env.HYBRID_SEARCH || '0') === '0') return [];
  if (!env.__embedder && !(env.AI && typeof env.AI.run === 'function')) return [];
  const timeoutMs = Number(env.HYBRID_TIMEOUT_MS || 900);
  const nprobe = Math.max(1, Math.min(6, Number(env.BGE_NPROBE || 3)));
  const minSim = Number(env.BGE_MIN_SIM || 0.56);

  const [idx, qVec] = await Promise.all([
    ensureVecIndex(env, timeoutMs),
    embedQueryBgeM3(env, q, timeoutMs),
  ]);
  if (!idx || !qVec) return [];

  const { manifest, centroids, origin } = idx;
  const K = manifest.k;
  const D = manifest.dims;
  const cScores = [];
  for (let k = 0; k < K; k++) {
    const off = k * D;
    let dot = 0;
    for (let d = 0; d < D; d += 4) {
      dot += qVec[d] * centroids[off + d]
           + qVec[d + 1] * centroids[off + d + 1]
           + qVec[d + 2] * centroids[off + d + 2]
           + qVec[d + 3] * centroids[off + d + 3];
    }
    cScores.push([k, dot]);
  }
  cScores.sort((a, b) => b[1] - a[1]);
  const probeMeta = cScores.slice(0, nprobe).map(([k]) => manifest.files[k]).filter(Boolean);
  const loaded = await Promise.all(probeMeta.map((m) => loadVecShard(origin, m, timeoutMs)));

  let qNormSq = 0;
  for (let d = 0; d < D; d++) qNormSq += qVec[d] * qVec[d];
  const qNorm = Math.sqrt(qNormSq) || 127;

  const hits = [];
  for (const sh of loaded) {
    if (!sh) continue;
    const { ids, vecs, n } = sh;
    for (let i = 0; i < n; i++) {
      const off = i * D;
      let dot = 0, vSq = 0;
      for (let d = 0; d < D; d += 4) {
        const v0 = vecs[off + d], v1 = vecs[off + d + 1], v2 = vecs[off + d + 2], v3 = vecs[off + d + 3];
        dot += qVec[d] * v0 + qVec[d + 1] * v1 + qVec[d + 2] * v2 + qVec[d + 3] * v3;
        vSq += v0 * v0 + v1 * v1 + v2 * v2 + v3 * v3;
      }
      const sim = dot / (qNorm * (Math.sqrt(vSq) || 127));
      if (sim >= minSim) hits.push({ id: ids[i], sim });
    }
  }
  hits.sort((a, b) => b.sim - a.sim);
  return hits.slice(0, topK);
}

function editDistLeq2(a, b, maxD = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxD) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxD) return 99;
    prev = cur;
  }
  return prev[b.length];
}

async function d1TypoPhonSearch(env, uq, topK = 20) {
  if (!env || !env.DB) return [];
  const toks = normName(uq).split(' ').filter((t) => t.length >= 2 && !STOP.has(t));
  if (!toks.length) return [];
  const skelOf = (t) => t.replace(/[اأإآوويىهة]/gu, '').replace(/(.)\1+/gu, '$1');
  const groups = [];
  for (const t of toks.slice(0, 5)) {
    if (/^\d+(?:\.\d+)?$/.test(t) || CAT.has(t) || t.length < 4) {
      const safe = t.replace(/"/g, '');
      if (safe) groups.push(`"${safe}"${safe.length >= 3 && !/^\d/.test(safe) ? '*' : ''}`);
      continue;
    }
    const k = skelOf(t);
    const alts = [t];
    if (k.length >= 3) {
      const delKeys = [k];
      for (let i = 0; i < k.length; i++) delKeys.push(k.slice(0, i) + k.slice(i + 1));
      const dq = await env.DB.prepare(
        `SELECT DISTINCT token FROM del_keys WHERE del_key IN (${delKeys.map(() => '?').join(',')})
           AND length(token) BETWEEN ? AND ? LIMIT 48`
      ).bind(...delKeys, Math.max(3, t.length - 2), t.length + 2).all().catch(() => null);
      const tp = phonFold(t);
      const maxD = t.length >= 6 ? 2 : 1;
      const scored = [];
      for (const r of ((dq && dq.results) || [])) {
        const cand = String(r.token || '');
        if (!cand || cand === t) continue;
        const d = Math.min(editDistLeq2(t, cand, maxD), editDistLeq2(tp, phonFold(cand), maxD));
        if (d <= maxD) scored.push([d, cand]);
      }
      scored.sort((a, b) => a[0] - b[0]);
      for (const [, c] of scored.slice(0, 4)) alts.push(c);
    }
    const expr = alts.map((a) => `"${a.replace(/"/g, '')}"${a.length >= 3 ? '*' : ''}`).join(' OR ');
    if (expr) groups.push(alts.length > 1 ? `(${expr})` : expr);
  }
  if (!groups.length) return [];
  const lim = Math.min(40, Math.max(topK, 20));
  let rows = [];
  const andQ = groups.join(' AND ');
  const r1 = await env.DB.prepare(
    `SELECT products_fts.rowid AS id FROM products_fts JOIN products p ON p.id = products_fts.rowid
      WHERE products_fts MATCH ? AND p.in_stock = 1 AND COALESCE(p.hidden, 0) = 0 LIMIT ${lim}`
  ).bind(andQ).all().catch(() => null);
  rows = (r1 && r1.results) || [];
  if (rows.length < 3 && groups.length > 1) {
    const r2 = await env.DB.prepare(
      `SELECT products_fts.rowid AS id FROM products_fts JOIN products p ON p.id = products_fts.rowid
        WHERE products_fts MATCH ? AND p.in_stock = 1 AND COALESCE(p.hidden, 0) = 0 LIMIT ${lim}`
    ).bind(groups.join(' OR ')).all().catch(() => null);
    const seen = new Set(rows.map((x) => Number(x.id)));
    for (const x of ((r2 && r2.results) || [])) {
      if (!seen.has(Number(x.id))) { seen.add(Number(x.id)); rows.push(x); }
    }
  }
  return rows.slice(0, topK).map((r, idx) => ({ id: Number(r.id), rank: idx, textMatch: 1 })).filter((x) => x.id > 0);
}

/**
 * بحث Typesense السريع مع تسامح الأخطاء الإملائية والصوتية وقاطع دائرة آمن،
 * ومع مسار D1 الصوتي المدمج تلقائياً لو `TYPESENSE_URL` مش مضبوط على الـ Worker.
 */
export async function typesenseSearch(env, q, topK = 20) {
  const baseUrl = String((env && env.TYPESENSE_URL) || '').replace(/\/$/, '');
  if (!baseUrl) return d1TypoPhonSearch(env, unglueQuery(q), topK);
  if (Date.now() < TS_DOWN_UNTIL) return d1TypoPhonSearch(env, unglueQuery(q), topK);
  const apiKey = String((env && env.TYPESENSE_KEY) || 'xyz');
  const coll = String((env && env.TYPESENSE_COLLECTION) || 'cashloop_products');
  const timeoutMs = Number((env && env.HYBRID_TIMEOUT_MS) || 800);

  const uq = unglueQuery(q);
  const pq = phonFold(uq);
  const searchTerm = uq;
  const params = new URLSearchParams({
    q: searchTerm,
    query_by: 'name_ar,norm_ar,phon_ar,name_en,active_ingredient,category',
    query_by_weights: '12,10,8,7,5,2',
    num_typos: '2,2,1,2,1,0',
    typo_tokens_threshold: '1',
    drop_tokens_threshold: '1',
    prefix: 'true,true,true,true,false,false',
    filter_by: 'in_stock:=1',
    per_page: String(Math.min(40, Math.max(topK, 20))),
  });

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/collections/${encodeURIComponent(coll)}/documents/search?${params}`, {
      headers: { 'X-TYPESENSE-API-KEY': apiKey },
      signal: ctl.signal,
    });
    if (!res || !res.ok) return [];
    const data = await res.json().catch(() => null);
    let hits = (data && data.hits) || [];
    // محاولة ثانية بالمفتاح الصوتي لو الكتابة المشوّهة مرجّعتش نتايج كفاية
    if (hits.length < 3 && pq && pq !== normName(uq)) {
      params.set('q', pq);
      const r2 = await fetch(`${baseUrl}/collections/${encodeURIComponent(coll)}/documents/search?${params}`, {
        headers: { 'X-TYPESENSE-API-KEY': apiKey },
        signal: ctl.signal,
      }).catch(() => null);
      if (r2 && r2.ok) {
        const d2 = await r2.json().catch(() => null);
        const seen = new Set(hits.map((h) => String(h.document && h.document.id)));
        for (const h of ((d2 && d2.hits) || [])) {
          const hid = String(h.document && h.document.id);
          if (hid && !seen.has(hid)) { seen.add(hid); hits.push(h); }
        }
      }
    }
    return hits.slice(0, topK).map((h, idx) => ({
      id: Number(h.document && h.document.id),
      rank: idx,
      textMatch: Number(h.text_match || 0),
    })).filter((x) => x.id > 0);
  } catch {
    // قاطع دائرة ٢٠ ثانية لو السيرفر مش شغال عشان منأخرش أي طلب تاني
    TS_DOWN_UNTIL = Date.now() + 20000;
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// حارس الأمان والجرعة والجذر الصوتي على مرشحي المتجهات/التصحيح التقريبي
function passesHybridSafety(q, row, source, sim = 0) {
  if (!row || !row.name_ar) return false;
  const uq = unglueQuery(q);
  // 1) حارس الجرعة والتركيز الصلب: أي رقم تركيز في السؤال لازم يطابق المنتج (٥٠ مجم ≠ ١٠٠ مجم)
  const qDoses = [...doseSig(uq)].filter((d) => !/^(count|range:count)/.test(d));
  if (qDoses.length) {
    const rDoses = doseSig(`${row.name_ar || ''} ${row.name_en || ''}`);
    for (const w of qDoses) {
      const cls = w.split(':')[0], val = Number(w.split(':')[1]);
      const ok = [...rDoses].some((g) => {
        const p = g.split(':');
        if (p[0] === 'range') { const [lo, hi] = p[2].split('-').map(Number); return p[1] === cls && val >= lo && val <= hi; }
        return p[0] === cls && Number(p[1]) === val;
      });
      if (!ok) return false;
    }
  }
  // 2) حارس الأرقام الصريحة (زي «سوت 10» أو «بلي 30»)
  const qNums = (normName(uq).match(/\d+(?:\.\d+)?/g) || []);
  if (qNums.length) {
    const rText = normName(`${row.name_ar || ''} ${row.name_en || ''}`);
    const rNums = new Set(rText.match(/\d+(?:\.\d+)?/g) || []);
    // لو السؤال فيه رقم صريح (ومش 10× خطأ مطبعي kayak 600 vs 60 في Typesense)، المتجه لازم يحترمه
    if (source === 'vec' && !qNums.every((n) => rNums.has(n))) return false;
  }
  // 3) حارس التقارب الصوتي/الحرفي على المتجهات لمنع الهلوسة عبر الأقسام («صداع مع رقبة» ≠ «رقبة ضاني»)
  if (source === 'vec') {
    const qToks = normName(uq).split(' ').filter((t) => t.length >= 2 && !STOP.has(t) && !/^\d+$/.test(t));
    if (!qToks.length) return false;
    const hayPhon = phonFold(`${row.name_ar || ''} ${row.name_en || ''} ${row.active_ingredient || ''}`);
    const haySkel = skelConsonants(`${row.name_ar || ''} ${row.name_en || ''}`);
    let anchor = false;
    for (const t of qToks) {
      const tp = phonFold(t);
      const ts = skelConsonants(t);
      if (tp.length >= 3) {
        for (let i = 0; i <= tp.length - 3; i++) {
          if (hayPhon.includes(tp.slice(i, i + 3))) { anchor = true; break; }
        }
      }
      if (!anchor && ts.length >= 2 && haySkel.includes(ts.slice(0, Math.min(3, ts.length)))) anchor = true;
      if (anchor) break;
    }
    if (!anchor && sim < 0.78) return false;
  }
  return true;
}

async function hydrateRowsByIds(env, ids) {
  if (!env || !env.DB || !ids.length) return new Map();
  const uniq = [...new Set(ids.map(Number).filter((x) => x > 0))].slice(0, 40);
  if (!uniq.length) return new Map();
  const ph = uniq.map(() => '?').join(',');
  try {
    const r = await env.DB.prepare(
      `SELECT p.id, p.merchant_id, p.name_ar, p.name_en, p.price_cents, p.unit, p.image_url, p.emoji,
              p.in_stock, p.rx, p.price_on_request, p.category, p.active_ingredient,
              p.cashback_kind, p.cashback_value,
              m.name AS merchant_name, m.sector AS merchant_sector, m.cashback_bp, m.show_cashback,
              m.emoji AS merchant_emoji
         FROM products p JOIN merchants m ON m.id = p.merchant_id
        WHERE p.id IN (${ph}) AND p.in_stock = 1 AND COALESCE(p.hidden, 0) = 0`
    ).bind(...uniq).all();
    return new Map(((r && r.results) || []).map((row) => [Number(row.id), row]));
  } catch {
    return new Map();
  }
}

/**
 * الدمج الهجين (Reciprocal Rank Fusion: Lexical + Typesense + bge-m3).
 * يرجّع قائمة منتجات مدمجة ومرتّبة بأمان تام مع الحفاظ على `_approx` للأدوية غير المطابقة حرفياً.
 */
export async function hybridAugment(env, q, lexicalRows = [], limit = 12, opts = {}) {
  if (!env || String(env.HYBRID_SEARCH || '0') !== '1') return lexicalRows;
  const uq = unglueQuery(q);
  const [tsHits, vecHits] = await Promise.all([
    typesenseSearch(env, uq, Math.max(limit, 20)),
    bgeVectorSearch(env, uq, Math.max(limit, 20)),
  ]);
  if (!tsHits.length && !vecHits.length) return lexicalRows;

  const lexById = new Map();
  (lexicalRows || []).forEach((r, idx) => {
    const id = Number(r && (r.product_id || r.id));
    if (id > 0 && !lexById.has(id)) lexById.set(id, { row: r, rank: idx });
  });

  const needHydrate = [];
  for (const h of tsHits) if (!lexById.has(h.id)) needHydrate.push(h.id);
  for (const h of vecHits) if (!lexById.has(h.id)) needHydrate.push(h.id);
  const hydrated = await hydrateRowsByIds(env, needHydrate);

  const K_RRF = 60;
  const scores = new Map(); // id -> { score, row, fromLex, fromTs, fromVec, sim }

  for (const [id, { row, rank }] of lexById.entries()) {
    // المطابقة الحرفية المؤكدة (مش تخمين `_approx`) تحتفظ بأولويتها في الصدارة ومينفعش مرادف تقريبي يزقّها لتحت،
    // لكن لو الصفوف كلها تخمين `_approx` أو ناقصة، مرشح Typesense + bge-m3 المتفق عليه يقدر يتصدّر.
    const w = row._approx ? 0.65 : 1.95;
    scores.set(id, { score: w / (K_RRF + rank + 1), row, fromLex: true, fromTs: false, fromVec: false, sim: 0 });
  }

  for (const h of tsHits) {
    const row = (lexById.get(h.id) && lexById.get(h.id).row) || hydrated.get(h.id);
    if (!row || !passesHybridSafety(uq, row, 'ts')) continue;
    const cur = scores.get(h.id) || { score: 0, row, fromLex: false, fromTs: false, fromVec: false, sim: 0 };
    cur.score += 0.95 / (K_RRF + h.rank + 1);
    cur.fromTs = true;
    scores.set(h.id, cur);
  }

  vecHits.forEach((h, idx) => {
    const row = (lexById.get(h.id) && lexById.get(h.id).row) || hydrated.get(h.id);
    if (!row || !passesHybridSafety(uq, row, 'vec', h.sim)) return;
    const cur = scores.get(h.id) || { score: 0, row, fromLex: false, fromTs: false, fromVec: false, sim: 0 };
    cur.score += (0.70 * h.sim) / (K_RRF + idx + 1);
    cur.fromVec = true;
    cur.sim = h.sim;
    scores.set(h.id, cur);
  });

  // مكافأة تطابق الأرقام والتركيز والكلمات المجرّدة لضمان تصدّر الصنف الدقيق في R@1
  const qNorm = normName(uq);
  const qToks = qNorm.split(' ').filter((t) => t.length >= 2 && !STOP.has(t));
  const qNums = qNorm.match(/\d+(?:\.\d+)?/g) || [];
  for (const entry of scores.values()) {
    const rNorm = normName(`${entry.row.name_ar || ''} ${entry.row.name_en || ''}`);
    const rPhon = phonFold(rNorm);
    let tokHits = 0;
    for (const t of qToks) {
      if (rNorm.includes(t)) tokHits += 1;
      else if (rPhon.includes(phonFold(t))) tokHits += 0.8;
    }
    if (qToks.length) entry.score += 0.006 * (tokHits / qToks.length);
    if (qNums.length && qNums.every((n) => rNorm.split(' ').includes(n))) entry.score += 0.004;
  }

  const approxFrom = String(uq || q || '')
    .replace(/^(?:(?:لو\s+سمحت|من\s+فضلك|ممكن|ياريت)\s+)+/u, '')
    .replace(/^(?:عايز|عاوز|عايزة|محتاج|محتاجة|هاتلي|هاتلى|جبلي|جيبلي|اديني|ديني|ابعتلي|هات|هاتي|أضف|اضف|ضيف|ضيفي|اطلب|ابعت)\s+/u, '')
    .trim().slice(0, 60) || String(q || '').slice(0, 60);
  const sureLex = (lexicalRows || []).filter((r) => r && !r._approx && !r._fix);
  const sureIds = new Set(sureLex.map((r) => Number(r.product_id || r.id)).filter((x) => x > 0));
  const rankedRest = [...scores.entries()]
    .filter(([id]) => !sureIds.has(id))
    .map(([, v]) => v)
    .sort((a, b) => b.score - a.score)
    .map((entry) => {
      const r = entry.row;
      if (entry.fromLex) return r;
      // مرشح جديد من Typesense أو bge-m3: لو صيدلية ومش مطابق حرفياً لكل كلمات السؤال، يتحط `_approx` للأمان الطبي
      const rNorm = normName(`${r.name_ar || ''} ${r.name_en || ''}`);
      const exactLex = qToks.length > 0 && qToks.every((t) => rNorm.includes(t));
      const isPharm = Number(r.merchant_id) === 3 || r.merchant_sector === 'pharmacy';
      return {
        ...r,
        ...(opts.want ? { ask: 0, want_qty: opts.want.count || 1, want_grams: opts.want.grams || null } : {}),
        _hybrid: entry.fromTs && entry.fromVec ? 'ts+bge-m3' : entry.fromTs ? 'typesense' : 'bge-m3',
        ...(!exactLex && isPharm && !r._approx
          ? { _approx: { from: approxFrom, to: String(r.name_ar || ''), unit: r.unit || '', by: 'hybrid' } }
          : {}),
      };
    });
  return rerankGroceryStaples(uq, [...sureLex, ...rankedRest]).slice(0, limit);
}

// ── تفضيل السلع الغذائية الأساسية من السوبرماركت على تركيبات الرضع والمشتقات غير المطلوبة ──
const STAPLE_WORDS = new Set([
  'لبن', 'حليب', 'بيض', 'سكر', 'زيت', 'ارز', 'رز', 'شاي', 'قهوه', 'نسكافيه',
  'جبنه', 'جبن', 'عسل', 'مربي', 'سمنه', 'زبده', 'ملح', 'خل', 'مكرونه', 'صلصه',
  'دقيق', 'عيش', 'خبز', 'مياه', 'ميه', 'عصير', 'تونه', 'زبادي', 'لانشون',
  'فول', 'طحينه', 'عدس', 'شوفان', 'فطائر', 'بسكويت', 'شيبسي', 'بيبسي',
]);

const PHARM_QUALIFIERS = new Set([
  'اطفال', 'رضع', 'ابتاميل', 'بيبيلاك', 'سيميلاك', 'نان', 'هيرو', 'بروسينيو', 'نيدو', 'سيريلاك',
  'شعر', 'بشره', 'جلد', 'وجه', 'وش', 'عين', 'مساج', 'طبي', 'دايت', 'ستيفيا', 'سويتال',
  'جهاز', 'شرائط', 'قياس', 'غريب', 'ميسيلار', 'خروع', 'جوجوبا', 'ارجان', 'شجره',
  'كبسول', 'اقراص', 'قرص', 'شراب', 'مرهم', 'قطره', 'فيال', 'امبول', 'مجم', 'ملجم', 'صيدليه',
]);

export function isGroceryStapleAsk(q) {
  const toks = normName(q).split(' ').filter((t) => t.length >= 2);
  if (!toks.length) return false;
  let hasStaple = false;
  for (const t of toks) {
    const b = t.startsWith('ال') && t.length > 3 ? t.slice(2) : t;
    if (PHARM_QUALIFIERS.has(t) || PHARM_QUALIFIERS.has(b)) return false;
    if (STAPLE_WORDS.has(t) || STAPLE_WORDS.has(b)) hasStaple = true;
  }
  return hasStaple;
}

export function staplePenalty(q, nameAr, merchantId = null, sector = null) {
  if (!isGroceryStapleAsk(q)) return 0;
  const qn = normName(q);
  const qSet = new Set(qn.split(' ').filter(Boolean).flatMap((t) => (t.startsWith('ال') && t.length > 3 ? [t, t.slice(2)] : [t])));
  const nm = normName(nameAr || '');
  const nToks = nm.split(' ').filter(Boolean);
  const hasAny = (words) => words.some((w) => {
    if (w.includes(' ')) return nm.includes(w);
    if (w.length < 3) return nToks.includes(w);
    return nToks.some((t) => t === w || t.startsWith(w) || t.startsWith('ب' + w) || t.startsWith('بال' + w) || t.startsWith('ال' + w) || t.startsWith('و' + w) || t.startsWith('ل' + w));
  });
  const qHasAny = (words) => words.some((w) => (w.includes(' ') ? qn.includes(w) : qSet.has(w)));

  let pen = 0;
  const isPharm = Number(merchantId) === 3 || sector === 'pharmacy';
  if (isPharm) pen += 30;
  // أجهزة/عُدد/باقات بتشارك الكلمة بس مش سلعة غذائية («مضرب بيض 300 واط»، «زيت ... و علبة أرز ... و سكر ...»)
  if (hasAny(['مضرب', 'واط', 'جهاز', 'ماكينه', 'خلاط', 'مصفاه', 'طقم', 'باقه', 'علبه هدايا', 'هديه', 'فازه', 'مقلاه', 'غلايه', 'قالب', 'ملعقه', 'شوكه', 'حامل'])) pen += 25;
  if ((nm.match(/ و /g) || []).length >= 2) pen += 25;
  if (hasAny(['ابتاميل', 'بيبيلاك', 'سيميلاك', 'بروسينيو', 'سيريلاك', 'لبن اطفال', 'حليب اطفال', 'رضع'])) pen += 30;

  if ((qSet.has('لبن') || qSet.has('حليب')) && !qHasAny(['مكثف', 'مبخر', 'بودره', 'مجفف', 'لوز', 'شوفان', 'صويا', 'جوز', 'رايب', 'شوكولاته', 'قهوه', 'بلبن', 'بسكويت', 'كيك', 'جبنه', 'جبن', 'زبادي'])) {
    if (hasAny(['مكثف', 'مبخر', 'بودره', 'مجفف', 'لوز', 'شوفان', 'صويا', 'جوز هند', 'جوز', 'بالقهوه', 'شوكولاته', 'بسكويت', 'كيك', 'ويفر', 'بلبن', 'جبنه', 'جبن', 'زبادي', 'لبنه', 'فراوله', 'شيكولاته', 'شوكولا', 'كاكاو', 'مشروب', 'ميلك شيك', 'فاكهه', 'موز', 'فانيليا', 'مانجو', 'نكهه', 'بنكهه', 'كريمه', 'قشطه', 'رايب', 'اطفال', 'ملبن', 'حلاوه', 'مطهر', 'غسول', 'مرطب', 'لوشن', 'صابون', 'شامبو'])) pen += 8;
    else if (hasAny(['رايب'])) pen += 4;
  }
  if (qSet.has('بيض') && !qHasAny(['نودلز', 'مكرونه', 'شوكولاته', 'كيندر', 'كيك', 'بسكويت', 'بقسماط', 'مايونيز', 'خلطه'])) {
    if (hasAny(['نودلز', 'مكرونه', 'شوكولاته', 'كيندر', 'كيك', 'بسكويت', 'بقسماط', 'مايونيز', 'خلطه', 'شامبو', 'صبغه', 'شعر', 'اومليت', 'مسلوق', 'مخلل', 'سلطه', 'ساندوتش', 'شيبسي'])) pen += 8;
  }
  if (qSet.has('سكر') && !qHasAny(['بدون', 'خالي', 'دايت', 'ستيفيا', 'سويتال', 'بودره', 'بني', 'نبات'])) {
    if (hasAny(['بدون سكر', 'خالي من السكر', 'دايت', 'ستيفيا', 'سويتال', 'بديل', 'نبات', 'بودره', 'بسكويت', 'شاي', 'عصير', 'شوكولاته', 'مربي', 'خلطه'])) pen += 8;
  }
  if (qSet.has('زيت') && !qHasAny(['تونه', 'سردين', 'شعر', 'بشره', 'مساج', 'عطري', 'حمام'])) {
    if (hasAny(['تونه', 'سردين', 'انشوجه', 'شعر', 'بشره', 'مساج', 'عطري', 'حمام زيت', 'بديل زيت', 'سيروم', 'كريم', 'زيتون', 'سمسم', 'جوز', 'لوز', 'خروع', 'لافندر', 'جوجوبا', 'ارجان', 'بذور', 'بركه', 'نعناع', 'ليمون', 'قرنفل', 'سيارات', 'محرك', 'موتور', 'شحم'])) pen += 8;
  }
  if ((qSet.has('ارز') || qSet.has('رز')) && !qHasAny(['لبن', 'بلبن', 'خل', 'نودلز', 'مكرونه', 'بسكويت', 'كيك', 'سيريلاك', 'شعر'])) {
    if (hasAny(['بلبن', 'خل', 'نودلز', 'بسكويت', 'كيك', 'سيريلاك', 'اطفال', 'شعر', 'بشره', 'لبن'])) pen += 8;
  }
  return pen;
}

export function rerankGroceryStaples(q, rows) {
  if (!Array.isArray(rows) || rows.length < 2 || !isGroceryStapleAsk(q)) return rows;
  const decorated = rows.map((r, idx) => ({
    r,
    idx,
    pen: staplePenalty(q, (r && (r.name_ar || r.name)) || '', r && r.merchant_id, r && r.merchant_sector),
  }));
  if (decorated.every((d) => d.pen === decorated[0].pen)) return rows;
  decorated.sort((a, b) => (a.pen - b.pen) || (a.idx - b.idx));
  return decorated.map((d) => d.r);
}


// الكلمة الأساسية الوحيدة في البند («لبن»، «بيض»...) أو null لو البند فيه تحديد زيادة (ماركة/حجم/رقم)
export function stapleToken(q) {
  const UNITW = new Set(['كيلو', 'نص', 'نصف', 'ربع', 'تلت', 'كجم', 'جرام', 'جم', 'لتر', 'علبه', 'علب', 'كيس', 'اكياس', 'عبوه', 'كرتونه', 'قطعه', 'ونص', 'عايز', 'عاوز', 'هات', 'محتاج', 'كمان', 'واحد', 'اتنين', 'تلاته', 'اربعه', 'خمسه']);
  const toks = normName(q).split(' ').filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !UNITW.has(t));
  if (toks.length !== 1) return null;
  const t = toks[0];
  const b = t.startsWith('ال') && t.length > 3 ? t.slice(2) : t;
  if (!STAPLE_WORDS.has(b)) return null;
  return b;
}

// أفضل صف سلعة أساسية من مرشحين FTS: الكلمة أول الاسم أحسن، والمشتقات/الأجهزة/الباقات/الصيدلية آخر الترتيب
export function bestStaple(q, rows) {
  const tok = stapleToken(q);
  if (!tok || !Array.isArray(rows) || !rows.length) return null;
  const alts = tok === 'ارز' ? ['ارز', 'رز'] : tok === 'رز' ? ['رز', 'ارز'] : [tok];
  let best = null, bestScore = Infinity;
  rows.forEach((r, idx) => {
    const nm = normName(r.name_ar || '');
    const toks = nm.split(' ').filter(Boolean);
    const pos = toks.findIndex((t) => alts.includes(t) || alts.includes(t.startsWith('ال') ? t.slice(2) : t));
    if (pos < 0) return;
    const pen = staplePenalty(q, r.name_ar, r.merchant_id, r.merchant_sector);
    const extra = Math.max(0, toks.length - 1);
    // كلمات الصنف الافتراضي المعتاد: بتتفضّل لما العميل ما حددش نوع
    const PREF = ['كامل الدسم', 'ابيض', 'احمر', 'بلدي', 'ذره', 'عباد', 'دوار الشمس', 'ابيض ناعم', 'مصري', 'فاين', 'مبستر', 'طازج'];
    const bonus = PREF.some((w) => nm.includes(w)) ? 1.5 : 0;
    const soft = ['بسمتي', 'بخاري', 'هندي', 'تايلندي', 'اورجانيك', 'عضوي', 'بروتين', 'مستورد', 'ميني', 'ستيفيا'].some((w) => nm.includes(w)) ? 2 : 0;
    const score = (toks.length === 1 ? 3 : 0) + pen * 10 + pos * 2 + Math.min(extra, 8) * 0.4 + idx * 0.05 - bonus + soft;
    if (score < bestScore) { bestScore = score; best = r; }
  });
  return best && staplePenalty(q, best.name_ar, best.merchant_id, best.merchant_sector) < 8 ? best : null;
}
