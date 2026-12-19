#!/usr/bin/env node
// حارس حصة D1: بيقرا عدّاد القراءة بتاع النهاردة من Cloudflare Analytics — مش من D1 نفسه، عشان ما يزوّدش
// الاستهلاك اللي بيقيسه. أي حاجة بتلمس الحي (verify-live، live_check، قياس على اللينك) بتنده عليه الأول.
//
//   19 ديسمبر: الحصة اليومية (٥ مليون صف) اتعدّت الساعة ١:٥٩ بتوقيت القاهرة، وكل مسار بيقرا من D1 رد 503
//   «الخدمة مشغولة» لحد نص الليل UTC. الحارس ده هو اللي بيمنع إن يتكرر: لو العدّاد قرب من الحد، الأوامر
//   اللي بتلمس الحي بتقف قبل ما تحرّق آخر صف.
//
//   node ops/d1_quota.mjs            # بيطبع العدّاد ويقف لو عدّى ٨٠٪
//   D1_QUOTA_STOP=0.95 node ...      # حد تاني
//
// بيحتاج CLOUDFLARE_API_TOKEN (نفس التوكن اللي بينشر). من غيره بيطبع تحذير وبيكمّل — حارس ما يقدرش يقرا
// ما ينفعش يبقى حاجز.
const TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const ACC = process.env.CLOUDFLARE_ACCOUNT_ID || '219423902723dc3f9f042ebc8a9d6516';
const DAILY_ROWS = Number(process.env.D1_DAILY_ROWS || 5000000); // حصة D1 المجانية: ٥ مليون صف قراءة في اليوم (UTC)
const STOP_AT = Number(process.env.D1_QUOTA_STOP || 0.8);

if (!TOKEN) {
  console.log('D1 quota: مفيش CLOUDFLARE_API_TOKEN — العدّاد مش مقروء، هكمّل من غير حارس.');
  process.exit(0);
}
const today = new Date().toISOString().slice(0, 10);
const q = `query { viewer { accounts(filter:{accountTag:"${ACC}"}) { d1AnalyticsAdaptiveGroups(limit:10, filter:{date:"${today}"}) { sum { rowsRead rowsWritten } } } } }`;
let rows = null;
let written = null;
try {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify({ query: q }),
  });
  const j = await r.json();
  const g = j && j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0] && j.data.viewer.accounts[0].d1AnalyticsAdaptiveGroups;
  if (g && g.length) { rows = Number(g[0].sum.rowsRead) || 0; written = Number(g[0].sum.rowsWritten) || 0; }
} catch (e) { /* below */ }
if (rows == null) {
  console.log('D1 quota: العدّاد مش راجع من Analytics — هكمّل من غير حارس.');
  process.exit(0);
}
const pct = Math.round((rows / DAILY_ROWS) * 1000) / 10;
console.log(`D1 rows read today (${today} UTC): ${rows.toLocaleString('en-US')} / ${DAILY_ROWS.toLocaleString('en-US')} (${pct}%) · rows written ${(written || 0).toLocaleString('en-US')} / 100,000`);
if (rows >= DAILY_ROWS * STOP_AT) {
  console.log(`D1 quota: وقفت. العدّاد عدّى ${Math.round(STOP_AT * 100)}٪ من الحصة اليومية، وأي قراءة على الحي هتحرّق الباقي وترجّع 503 للعملاء. استنى تجديد الحصة (نص الليل UTC) أو اشتغل على نسخة محلية.`);
  process.exit(1);
}
process.exit(0);
