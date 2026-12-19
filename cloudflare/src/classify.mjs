// The classifier for the voice path: four outcomes, and it never refuses. The worst it can say is «ابحث».
// Two closed lists: what a customer says when they want something, and what they say about the shop rather than about
// a product. Everything else is decided by whether the shelf knows the word.
export const INTENT = new Set(['عايز','عاوز','محتاج','محتاجه','هات','هاتلي','اديني','عندك','عندكم','فين',
  'اطلب','اطلبلي','دورلي','سعر','سعره','رخيص','ارخص','أرخص','بديل','بديله','ممكن','محتاجين','مطلوب','عايزه','عاوزه','بكام','بكم',
  'دوا','دواء','مرهم','كريم','شراب','بخاخ','نقط','لبوس','تحاميل','امبول','فوار','كبسول','كبسولات','اكياس','فيال','حاجه','حاجة','علاج']);
export const NEED = new Set(['حاجه','حاجة','دوا','دواء','علاج','مسكن','مضاد','فيتامين','حبوب','كريم','شامبو','نقط','بخاخ','شراب','مرهم','لبوس','تحاميل']);
// The shop talking about itself: delivery, the bill, the wallet, the branch. A shelf word that is really a service
// word must not turn «التوصيل بكام» into a product search.
export const SERVICE = new Set(['توصيل','التوصيل','فاتوره','الفاتوره','حساب','الحساب','محفظه','المحفظه','رصيد','رصيدي','كاش','باك','اوردر','الأوردر','طلبي','طلب','طلباتي','محل','المحل','فرع','الفرع','عنوان','عنوانكم','رقم','رقمكم','تليفون','تليفونكم','واتس','واتساب','رساله','رسالة','مواعيد','ميعاد','شغل','الشغل','خدمه','الخدمه','موقع','الموقع','تطبيق','التطبيق','برنامج','كود','خصم','كوبون']);
// What people say to the assistant itself rather than to the shelf: greetings, thanks, «مش سامعك», the weather. Closed
// on purpose - anything outside it that the shelf does not know goes to a question, never to a search.
export const SMALL = new Set(['صباح','مساء','الخير','صباحو','شكرا','متشكر','تسلم','ربنا','يخليك','مين','اسمك','اسم','بتعمل','فاهم','عربي','كلامي','الصوت','صوت','واصل','سامعك','سامع','مش','كلمني','تاني','قول','وضح','اشرح','كرر','اه','ايوه','ايوا','طبعا','اسف','معلش','قصدت','مستعجل','زهقان','تعبان','قادر','عارف','خلاص','ماشي','تمام','اوك','استنى','لحظة','ثانية','دقيقة','بعدين','هبعتلك','حر','برد','مطرت','حلو','يوم','الساعه','متأخر','الجو','الدنيا','ازيك','اخبارك','عامل','بخير','الحمد','لله','كويس','سيئه','حلوه','تجربه','هشتكي','مدير','مسؤول','بسرعه','دلوقتي','بكره','امتى','حد','بتاع','بتاعت','انا','انت','هو','هي','ليه','ازاي','فين',
  'جدا','يعني','ايه','صاحب','انتم','احنا','النهارده','لا','لأ','كمان','برضو','كده','بقي','بقه','دلوقت','كاش','لوب','عليكم','ورحمه','الله']);
const FILLER = new Set(['من','في','على','عن','مع','و','او','أو','يا','بس','لو','سمحت','ممكن','ال','هو','هي','انا','أنا','انت','ازيك','عامل','ايه','إيه','بعد','اذن','لو','سمحت']);
export function makeClassifier({fold, inIndex, isBrand, isNeed, isCategoryWord}){
  const toks = t => String(t||'').toLowerCase().split(/[\s،,.!?؟]+/).filter(Boolean);
  return function classify(text){
    const raw = toks(text);
    const words = raw.map(w => fold(w)).filter(w => w && !FILLER.has(w));
    if(!words.length) return {route:'talk', score:0, why:'empty'};
    const content = words.filter(w => !SERVICE.has(w));
    // سؤال عن المحل نفسه («التوصيل بكام»، «الفاتورة كام»): مفيش كلمة صنف في الجملة، فمفيش بحث أعمى.
    if (!content.length) return {route:'talk', score:0.05, why:'service only'};
    // A sentence made only of greeting and shop words is not a product question, whatever the catalogue happens to
    // contain under those letters.
    if(content.length && content.every(w => SMALL.has(w) || SERVICE.has(w))) return {route:'talk', score:0.05, why:'small talk'};
    const hasIntent = words.some(w => INTENT.has(w));
    // A three-letter word that happens to sit in the catalogue is not a product question on its own («ثانية»,
    // «قادر»); it counts when the customer also said they want something, or said almost nothing else.
    const short = w => w.length <= 3;
    const shelf = content.filter(w => isBrand(w) || (inIndex(w) && (!short(w) || hasIntent || words.length <= 2)));
    const needHit = content.some(w => isNeed(w) || isCategoryWord(w));
    if(shelf.length) return {route: hasIntent || shelf.length > 1 ? 'search' : 'search_weak', score: 0.9, why: 'shelf word'};
    if(needHit) return {route:'need', score:0.7, why:'need word'};
    // «التوصيل بكام»: كلمة المحل + نية، ومفيش كلمة صنف. ده سؤال عن المحل، مش بحث.
    if(words.some(w => SERVICE.has(w)) && !needHit) return {route:'talk', score:0.2, why:'service question'};
    if(hasIntent) return {route:'search_weak', score:0.4, why:'intent only'};
    // Nothing the shelf knows: if it is a sentence of real words, the assistant asks what he means instead of
    // searching blind - a question, never a refusal. Small talk stays small talk.
    const unknown = content.filter(w => !SMALL.has(w));
    const long = unknown.filter(w => w.length >= 4);
    if(unknown.length >= 2 && long.length >= 2) return {route:'need', score:0.3, why:'unknown sentence'};
    return {route:'talk', score:0.1, why:'no shelf word'};
  };
}
