// خطأ 5xx من الـAPI بيتقال بكلام مفهوم، مش «حصلت مشكلة في الشبكة».
//
//   19 ديسمبر: الحصة اليومية لـD1 خلصت، والمساعد قال للعميل «حصلت مشكلة في الشبكة، قولي تاني» — والنت عنده
//   سليم تمامًا. الرد 503 كان بيتبدّل برسالة شبكة في common.js وفي voice2.js. الفحص ده بيمنع رجوعها.
//
//   node cloudflare/test_api_errors.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, 'site');
let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

// الصفحة بتحمّل common.js وبتستخدم apiCall؛ t() بتتعرّف في index.html. بنشيل الاتنين في ساندبوكس.
function sandbox(fetchImpl) {
  const sb = {
    console, setTimeout, clearTimeout, AbortController, URLSearchParams, Map, Set, Promise, JSON, Object, Array,
    String, Number, Error, Date, Math, RegExp, isFinite, encodeURIComponent, decodeURIComponent,
    document: { documentElement: {}, body: null, querySelector: () => null, getElementById: () => null,
      createElement: () => ({ style: {}, append() {}, remove() {} }), addEventListener() {} },
    location: { reload() {} },
    localStorage: { getItem: () => null, setItem() {} },
    fetch: fetchImpl,
    t: (ar) => ar,
  };
  sb.window = sb; sb.globalThis = sb;
  vm.runInContext(readFileSync(join(site, 'common.js'), 'utf8'), vm.createContext(sb), { filename: 'common.js' });
  return sb;
}

// ١) 503 بالجسم اللي الـWorker بيكتبه (حصة D1 خلصت)
{
  const sb = sandbox(async () => new Response(JSON.stringify({ error: 'الخدمة مشغولة دلوقتي، جرّب تاني بعد شوية', code: 'busy', retry_after_seconds: 600 }), { status: 503, headers: { 'content-type': 'application/json' } }));
  let err = null;
  try { await sb.apiCall('/assistant/voice', { method: 'POST', body: {} }); } catch (e) { err = e; }
  check('503 busy بيطلع رسالة الخدمة مشغولة', !!err && /مشغولة/.test(err.message), err && err.message);
  check('ومش بيقول شبكة', !!err && !/الشبكة/.test(err.message), err && err.message);
  check('ومعلّم إنه من عندنا (down) وبالحالة 503', !!err && err.down === true && err.status === 503 && err.code === 'busy', err && `${err.down}/${err.status}/${err.code}`);
}

// ٢) 500 من غير جسم: لسه رسالة مفهومة، مش شبكة
{
  const sb = sandbox(async () => new Response('', { status: 500 }));
  let err = null;
  try { await sb.apiCall('/x', {}); } catch (e) { err = e; }
  check('500 من غير جسم بيطلع «الخدمة مش متاحة»', !!err && /الخدمة مش متاحة/.test(err.message), err && err.message);
  check('ومش شبكة برضه', !!err && !/الشبكة/.test(err.message));
}

// ٣) 401 لسه زي ما هو (مش خطأ سيرفر)
{
  const sb = sandbox(async () => new Response(JSON.stringify({ error: 'لازم تسجّل دخول الأول' }), { status: 401, headers: { 'content-type': 'application/json' } }));
  let err = null;
  try { await sb.apiCall('/me', {}); } catch (e) { err = e; }
  check('401 بيرجّع كلام السيرفر ومن غير down', !!err && err.status === 401 && !err.down, err && err.message);
}

// ٤) فشل شبكة حقيقي (fetch بيرمي) لسه بيقول شبكة — الرسالة دي مكانها الصح
{
  const sb = sandbox(async () => { throw new TypeError('Failed to fetch'); });
  let err = null;
  try { await sb.apiCall('/x', {}); } catch (e) { err = e; }
  check('فشل شبكة حقيقي بيقول «مش قادر أوصل»', !!err && /مش قادر أوصل/.test(err.message), err && err.message);
}

// ٥) المساعد نفسه: الكاتش بيستخدم e.down، ومش بيرمي رسالة شبكة على خطأ سيرفر
{
  const v2 = readFileSync(join(site, 'voice2.js'), 'utf8');
  check('voice2 بيفرّق بين خطأ السيرفر والشبكة', /e\.down \?/.test(v2) && /e\.status \?/.test(v2));
  const msgLine = v2.split('\n').find((l) => l.includes("حصلت مشكلة في الشبكة")) || '';
  check('ورسالة الشبكة بقت للحالة الأخيرة بس (fetch بيرمي)', /e && e\.timeout/.test(msgLine), msgLine.trim().slice(0, 80));
}

console.log(failed ? `\n${failed} checks failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
