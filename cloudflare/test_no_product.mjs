// node cloudflare/test_no_product.mjs — الجمل اللي مفيهاش منتج لازم ترجع صفر اقتراحات.
// المسار المقيس هو نفس اللي الصفحة بتسأله: POST /assistant/voice.
// **الاختبار على المرشّح مش على اللايف.** كان مربوط باللايف، فقياسه بيقيس اللي منشور
// مش اللي بنصلحه — وده خلّى نتيجة الاختبار تتحرك مع النشر مش مع الكود.
const API = process.env.CASHLOOP_API || 'https://cashloop-api.cashloop.workers.dev';
const SENTENCES = [
  'عندي صداع نصفي', 'حاسس بتعب', 'مش قادر أنام', 'عندي برد', 'حاسس بدوخة',
  'بطني بتوجعني', 'عندي كحة', 'حرارتي عالية', 'حاسس بغثيان', 'رجلي بتوجعني',
  'عندي حساسية', 'مش قادر آكل', 'حاسس بضيق نفس', 'عندي إسهال', 'سناني بتوجعني',
  'حاسس بإرهاق', 'عندي صداع من امبارح', 'ضغطي عالي', 'حاسس بزغللة في عيني', 'عندي التهاب زور',
];
let pass = 0; const bad = [];
for (const s of SENTENCES) {
  let r = {};
  try {
    const res = await fetch(API + '/assistant/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: s, cart: null }) });
    r = await res.json();
  } catch (e) { r = { error: String(e) }; }
  const n = (r.suggestions || r.results || []).length;
  const held = (r.held || []).length;
  const line = `${n === 0 && held === 0 ? 'OK  ' : 'FAIL'}  ${s}  suggestions=${n} held=${held}  ${String(r.answer || r.spoken || '').slice(0, 60)}`;
  if (n === 0 && held === 0) pass++; else bad.push(line);
  console.log(line);
}
console.log(`\n${pass}/${SENTENCES.length} جملة بصفر اقتراحات`);
if (bad.length) process.exit(1);
