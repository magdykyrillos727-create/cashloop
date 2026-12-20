// بنك الأسماء (bank v5) على Workers KV.
//
// ليه KV ومش ملفات على Pages: البنك ٢٥٦ شارد + bloom + hot + قاموس تطبيع = ٢٦٠ مفتاح و٧٨ ميجا.
// على Pages ده كان معناه ٢٦٠ ملف في اللينك، وكل ملف بيتحمّل من الشبكة في كل نداء. على KV القراءة
// من نفس الحافة اللي بيشتغل عليها الـWorker، والمفتاح بيتقرا لوحده من غير ما نعرف رقم الشارد مقدمًا.
//
// القواعد:
//   - مفيش قيمة هنا بتتخزن للأبد: manifest وbloom وhot ليهم TTL، والشارد بيتقرا عند الطلب.
//   - كل دالة بترجّع null لو الربط مش موجود، فالصفحة والمساعد بيكمّلوا زي ما هما بدل ما يقعوا.
//   - الشارد بيتخزن زي ما هو (JSON نص)، والقارئ هو اللي بيفهمه.

const MEMO = new Map();
const TTL = { manifest: 300000, bloom: 300000, hot: 300000, dict: 1800000 };

function cached(key, ttl, load) {
  const now = Date.now();
  const hit = MEMO.get(key);
  if (hit && hit.expires > now) return hit.value;
  const p = load().catch(() => null);
  MEMO.set(key, { value: p, expires: now + ttl });
  return p;
}

export function bankBound(env) {
  return !!(env && env.BANK && typeof env.BANK.get === 'function');
}

async function readJson(env, key) {
  if (!bankBound(env)) return null;
  const raw = await env.BANK.get(key, 'text');
  if (raw == null) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

export function bankManifest(env) {
  return cached('manifest', TTL.manifest, () => readJson(env, 'bank/manifest'));
}

// الشارد رقمه في المفتاح: bank/s000 .. bank/s255
export function bankShard(env, n) {
  const i = Number(n);
  if (!Number.isInteger(i) || i < 0) return Promise.resolve(null);
  const key = 'bank/s' + String(i).padStart(3, '0');
  return cached(key, TTL.dict, () => readJson(env, key));
}

export function bankDict(env) {
  return cached('dict', TTL.dict, () => readJson(env, 'bank/dict'));
}

// bloom.bin وhot.bin بيتخزنوا base64 عشان KV بيخزن نص، وبنفكهم هنا لبايتات.
async function readBin(env, key, ttl) {
  if (!bankBound(env)) return null;
  return cached(key, ttl, async () => {
    const b64 = await env.BANK.get(key, 'text');
    if (!b64) return null;
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
    return out;
  });
}

export function bankBloom(env) { return readBin(env, 'bank/bloom', TTL.bloom); }
export function bankHot(env) { return readBin(env, 'bank/hot', TTL.hot); }

// قراءة مفتاح واحد بزمنه: بيستخدمه راوت /live/bank عشان نقيس من غير ما نلمس مسار المساعد.
export async function bankProbe(env, shard = 0) {
  if (!bankBound(env)) return { bound: false };
  const out = { bound: true, ms: {}, bytes: {} };
  let t = Date.now();
  const man = await bankManifest(env);
  out.ms.manifest = Date.now() - t;
  out.manifest = man ? { gen: man.gen, shards: man.shards, bloom_bytes: (man.bloom || {}).bytes } : null;
  t = Date.now();
  const dict = await bankDict(env);
  out.ms.dict = Date.now() - t;
  out.bytes.dict = dict ? JSON.stringify(dict).length : 0;
  t = Date.now();
  const sh = await bankShard(env, shard);
  out.ms.shard = Date.now() - t;
  out.bytes.shard = sh ? JSON.stringify(sh).length : 0;
  out.shard_keys = sh && sh.q ? Object.keys(sh.q).length : 0;
  t = Date.now();
  const bloom = await bankBloom(env);
  out.ms.bloom = Date.now() - t;
  out.bytes.bloom = bloom ? bloom.length : 0;
  return out;
}
