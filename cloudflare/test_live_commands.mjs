// The customer's own words decide add / remove / open basket / confirm. This runs the real matchers from site/live.js.
import fs from 'node:fs'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url'; import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(join(here, 'site/live.js'), 'utf8');
const block = src.slice(src.indexOf('// <commands>'), src.indexOf('// </commands>'));
const ctx = vm.createContext({ AI2: { name: 'ياسمين' } });
const api = vm.runInContext(block + '\n({ normalizeVoice, showWords, confirmWords, offerAccept, offerReject, offerAnswer, removalIntent, addIntent, checkoutAnswer })', ctx);
let pass = 0, fail = 0;
const check = (label, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; if (!ok) console.log('FAIL', label, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); };
const n = api.normalizeVoice;
for (const p of ['ايوه ضيف ده للفاتورة','ايوه ضيف ده','ضيفه للسلة','ماشي ضيفه','تمام ضيفه','اه ضيفه','ضيف','ايوه','ضيفهولي','هاته','عايزه','ضيفه يا ياسمين','ياسمين ضيفه لو سمحت','أيوه ضيفه في السلة'])
  check('accept: ' + p, api.offerAccept.test(n(p)), true);
for (const p of ['لا','لا شكرا','لأ','لا مش عايزه','مش عايزه','مش محتاج'])
  check('reject: ' + p, api.offerReject.test(n(p)) && !api.offerAccept.test(n(p)), true);
for (const p of ['مش عايز اضيفه','لا ضيفه','ايوه بس بكام','ضيفه بس بعدين','ده غالي','خمسة'])      // not an answer: ignored
  check('not an answer: ' + p, api.offerAnswer.test(n(p)), false);
for (const p of ['شيل الرز','شيله','لا شيله','شيل ده','امسح الرز','شيل الرز من الفاتورة','عايز اشيل الرز','ممكن تشيل الرز','خلاص شيل الرز','احذف اللبن من السلة','شيلها'])
  check('remove: ' + p, !!api.removalIntent(p), true);
check('remove target', api.removalIntent('شيل الرز من الفاتورة'), { target: 'رز' });
check('remove «it»', api.removalIntent('لا شيله'), { target: '' });
check('remove «this»', api.removalIntent('شيل ده'), { target: '' });
for (const p of ['شيل','الرز غالي','عايز رز','ضيف الرز','مش هشيل حاجة','وريني الرز'])
  check('not a removal: ' + p, api.removalIntent(p), null);
for (const p of ['وريني السلة','وريني الفاتورة','افتح السلة','اعرض الفاتورة','عايز اشوف السلة','السلة','ايه اللي في السلة','وريني السلة يا ياسمين','ورّيني السلة'])
  check('show: ' + p, api.showWords.test(n(p)), true);
for (const p of ['وريني اللبن','السلة غالية','اضف للسلة'])
  check('not show: ' + p, api.showWords.test(n(p)), false);
for (const p of ['اكد الطلب','اكدها','اكده','أكّد','اكد','اكد الطلب يا ياسمين','اكد ده','ايوه اكدها','تمام اكد','اكد السلة'])
  check('confirm: ' + p, api.confirmWords.test(n(p)), true);
for (const p of ['تمام','ايوه','نعم','لا اكد','مش اكد','اكد الطلب لا','الطلب','اكلت','ضيفه','اكد الرز','شيل اكد'])      // never an order by itself
  check('not confirm: ' + p, api.confirmWords.test(n(p)), false);
// What counts as «add» when the model calls add_to_cart: the verb opens the sentence; a negation or a question vetoes it.
for (const p of ['ضيف رز','ايوه ضيفه','ضيفهولي','هات ربع كيلو جبنة','حط الرز','عايز اضيفه','ممكن تضيف الرز','ايوه ضيف ده للفاتورة','ضيفهم','ضيف عيش','ضيف مشمش'])
  check('add: ' + p, api.addIntent(n(p)), true);
for (const p of ['ماتضيفش الرز','متضيفش اللبن','لا تضيف حاجة','لا ضيفه','مش عايز اضيف','بلاش تضيف','هات سعر اللبن','هاتلي كاش باك الرز','هات بكام الرز','فين الرز','وريني اللبن','ايه اللي تضيفه','الرز غالي'])
  check('not an add: ' + p, api.addIntent(n(p)), false);
// The transcriber writes a short yes in Latin letters, and digits in Arabic-Indic form.
for (const p of ['Ayo.','Aywa','ayo','Yes','ok','Okay']) check('latin yes: ' + p, n(p), 'ايوه');
check('arabic-indic digits', n('خلي اللبن ٢'), 'خلي اللبن 2');
check('a latin word that is not a yes stays', n('Panadol'), 'panadol');
// What the model is told after place_order: the page's own outcome, not «الفاتورة ظاهرة» in every case.
{
  const blockedAddr = api.checkoutAnswer({ status: 'address_required', blocked: 'address_required', say: 'اكتب عنوان التوصيل عشان نكمّل الطلب:' }, false, false);
  check('an invoice with no address does not tell the model to ask for a yes', blockedAddr.status, 'address_required');
  check('and the model is given the address sentence', blockedAddr.say.includes('عنوان التوصيل'), true);
  check('and it is not marked prepared', blockedAddr.prepared, false);
  const empty = api.checkoutAnswer({ status: 'empty', blocked: 'empty', say: 'السلة فاضية. ضيف الأصناف الأول.' }, false, false);
  check('an empty basket answers «empty», never confirm_shown', empty.status, 'empty');
  const armed = api.checkoutAnswer({ status: 'awaiting_customer', placed: false }, true, false);
  check('an armed invoice is confirm_shown', armed.status, 'confirm_shown');
  check('and it tells the model to ask for a yes', armed.say.includes('أيوه'), true);
  const preparing = api.checkoutAnswer(null, false, false);
  check('an invoice still preparing is told to wait', preparing.status, 'awaiting_customer');
  check('and not told the invoice is ready', preparing.say.includes('بجهز'), true);
}
console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
