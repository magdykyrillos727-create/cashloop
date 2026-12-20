// قياس على اللايف نفسه: نفس الـ١٠٠٠ سؤال، بنفس طريقة التقييم، بس الـWorker الحقيقي.
import fs from 'node:fs';
const N = Number(process.env.N_Q || 30);
const ARM = process.env.ARM || 'A';
const cases = JSON.parse(fs.readFileSync('bank/bench/cases-1000x5.json', 'utf8')).cases.slice(0, N);
const norm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim();
let idx = 0; const out = [];
async function one(c) {
  const t0 = Date.now();
  const BASE = process.env.BASE || 'https://cashloop-api.cashloop.workers.dev';
  const res = await fetch(BASE + '/assistant/voice', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://cashloop.pages.dev', 'user-agent': 'Mozilla/5.0 live-bench' },
    body: JSON.stringify({ text: c.text }),
  });
  const body = await res.json().catch(() => null);
  const ms = Date.now() - t0;
  const multi = (body && Array.isArray(body.multi)) ? body.multi : [];
  const names = ((body && body.ask_choices) || []).flatMap((a) => (a.choices || []).map((o) => o.name_ar));
  const lines = c.items.map((it, k) => {
    const m = multi[k] || null;
    const cp = m && m.cart_product ? m.cart_product : null;
    let v;
    if (cp && Number(cp.product_id) === Number(it.id)) v = 'match';
    else if (cp) v = 'wrong';
    else if (names.some((n) => norm(n).includes(norm(it.name_ar).split(' ')[0]))) v = 'choose_ok';
    else v = 'asked';
    return { want: it.name_ar, got: cp ? cp.name_ar : null, verdict: v };
  });
  return { text: c.text, ms, mode: body && body.mode, err: body && body.error, lines };
}
const workers = Array.from({ length: 4 }, async () => { while (idx < cases.length) out.push(await one(cases[idx++])); });
await Promise.all(workers);
const lines = out.flatMap((r) => r.lines);
const t = {}; for (const l of lines) t[l.verdict] = (t[l.verdict] || 0) + 1;
const ms = out.map((r) => r.ms).sort((a, b) => a - b);
const p = (q) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))];
console.log(JSON.stringify({ base: process.env.BASE || 'prod', live: true, questions: out.length, items: lines.length, tally: t,
  pct: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, +(100 * v / lines.length).toFixed(1)])),
  latency_ms: { avg: Math.round(ms.reduce((a, b) => a + b, 0) / ms.length), p50: p(0.5), p95: p(0.95) },
  errors: out.filter((r) => r.err).slice(0, 3).map((r) => r.err) }, null, 1));
fs.writeFileSync('/tmp/live_arm.json', JSON.stringify(out, null, 1));
