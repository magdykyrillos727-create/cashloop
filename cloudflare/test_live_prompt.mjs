// The prompt the voice model is given, held to the rule that mattered in his trace.
//
// He asked «انت لسه قايل لي في دولفين فين هو» and the model answered without searching, because it thought it had
// already named the product. The rule it had said to search for any product request, and nothing told it that asking
// again is a new request. These checks keep that sentence in the prompt that actually goes to the provider.
import { LIVE_SYSTEM } from './src/index.js';

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`); };

check('the prompt asks for a search on any product request', /لأي طلب منتج أو صورته نادِ search_products/.test(LIVE_SYSTEM));
check('and asks again when he points back at a product already named', /رجع يسأل أو يشاور على صنف انت ذكرته قبل كده/.test(LIVE_SYSTEM));
check('with no relying on the earlier turn', /ممنوع تعتمد على كلامك السابق/.test(LIVE_SYSTEM));
check('and no «لسه قايل لك» without a fresh search', /ممنوع تقول «لسه قايل لك» من غير نتيجة بحث جديدة/.test(LIVE_SYSTEM));
check('the sentence lives in the product rule, not in a rule that blocks tools', (() => {
  const rule = LIVE_SYSTEM.split('\n').find((l) => l.startsWith('- لأي طلب منتج')) || '';
  return /ابحث تاني في نفس اللحظة/.test(rule);
})());

check('the spoken shape is one line with the product and its price, then a question', /جملة قصيرة واحدة فيها الصنف وسعره، وبعدها سؤال واحد/.test(LIVE_SYSTEM));
check('and the greeting and the preamble are named as forbidden', /ممنوع التحية أو المقدمة/.test(LIVE_SYSTEM));
check('and repeating what he said is forbidden', /ممنوع تعيد كلامه/.test(LIVE_SYSTEM));

console.log(failed ? `\n${failed} failed` : '\nALL PASS');
process.exit(failed ? 1 : 0);
