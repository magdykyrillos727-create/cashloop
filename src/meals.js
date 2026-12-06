// Egyptian home meals -> the shopping list for them.
// `terms` are what the customer and the stores actually call the ingredient; `qty` is how many
// units of whatever pack the store sells one meal needs (the assistant never invents packs).
const MEALS = [
  { name: 'مكرونة بشاميل', aliases: ['مكرونه بشاميل', 'بشاميل', 'مكرونة بالبشاميل', 'مكرونه بالبشاميل'], serves: 4, ingredients: [
    { ar: 'مكرونة', terms: ['مكرونة', 'معكرونة', 'بيني', 'اسباجتي', 'ايطاليانو'], en: ["pasta", "macaroni", "penne", "spaghetti", "noodles"], qty: 1 },
    { ar: 'لحمة مفرومة', terms: ['لحمة مفرومة', 'لحم مفروم', 'مفروم'], en: ["minced beef", "ground beef"], qty: 1, require: /لحم/, targetGrams: 500, avoid: /(برجر|كفتة|كفته|سجق|لانشون|بسطرمة|شاورما|بانيه)/ },
    { ar: 'لبن', terms: ['لبن', 'حليب'], en: ["milk"], qty: 1, avoid: /(تمر|شيك|رايب|شاي|موز|فراوله|فراولة|مانجو|كاكاو|سوبيا|عصير|لبناني|خبز|جبن)/ },
    { ar: 'دقيق', terms: ['دقيق', 'طحين'], en: ["flour"], qty: 1 },
    { ar: 'زبدة', terms: ['سمن', 'زبدة'], en: ["ghee", "butter"], qty: 1, avoid: /(فول سوداني|زبادي|كريمي|جبن|فانيليا)/ },
    { ar: 'جبنة موزاريلا', terms: ['موزاريلا', 'موتزاريلا', 'رومي', 'شيدر', 'جبنة'], en: ["mozzarella", "cheese"], qty: 1, require: /جبنة/, avoid: /(قريش|كريمي|مثلثات|مطبوخ|ستيكس|ملح خفيف)/ },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
  ] },
  { name: 'كشري', aliases: ['كشرى'], serves: 4, ingredients: [
    { ar: 'أرز', terms: ['ارز', 'أرز'], en: ["rice"], qty: 1 },
    { ar: 'مكرونة', terms: ['مكرونة', 'معكرونة', 'اسباجتي'], en: ["pasta", "macaroni", "penne", "spaghetti", "noodles"], qty: 1 },
    { ar: 'عدس', terms: ['عدس'], en: ["lentil"], qty: 1 },
    { ar: 'حمص', terms: ['حمص', 'حبوب حمص'], en: ["chickpea", "hummus"], qty: 1 },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'صلصة', terms: ['صلصة', 'معجون'], en: ["tomato paste", "passata"], qty: 1, avoid: /(كاتشب|شيبس|مقلي)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
  ] },
  { name: 'مسقعة', aliases: ['مسقعه', 'مقلوبة'], serves: 4, ingredients: [
    { ar: 'باذنجان', terms: ['باذنجان', 'بتنجان'], en: ["eggplant", "aubergine"], qty: 1 },
    { ar: 'لحمة مفرومة', terms: ['لحمة مفرومة', 'لحم مفروم', 'مفروم'], en: ["minced beef", "ground beef"], qty: 1, require: /لحم/, targetGrams: 500, avoid: /(برجر|كفتة|كفته|سجق|لانشون|بسطرمة|شاورما|بانيه)/ },
    { ar: 'صلصة', terms: ['صلصة', 'معجون طماطم'], en: ["tomato paste", "sauce", "passata"], qty: 1 },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
  ] },
  { name: 'شكشوكة', aliases: ['شكشوكه', 'بيض بالطماطم'], serves: 2, ingredients: [
    { ar: 'بيض', terms: ['بيض'], en: ["egg"], qty: 1 },
    { ar: 'طماطم', terms: ['طماطم', 'بندورة'], en: ["tomato"], qty: 1, avoid: /(صلصه|صلصة|معجون|مقشر|مجفف|عصير|كاتشب)/ },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
    { ar: 'فلفل', terms: ['فلفل رومي', 'فلفل'], en: ["pepper", "capsicum"], qty: 1, require: /فلفل/, avoid: /(حار|شطه|شطة|مخلل|بودرة|اسود)/ },
  ] },
  { name: 'فتة', aliases: ['فتة لحمة', 'فتة باللحمة'], serves: 4, ingredients: [
    { ar: 'أرز', terms: ['ارز', 'أرز'], en: ["rice"], qty: 1 },
    { ar: 'خبز', terms: ['خبز', 'عيش'], en: ["bread"], qty: 1, avoid: /(حليب|توست حليب|كيك|بقسماط)/ },
    { ar: 'لحمة', terms: ['لحم ضاني', 'لحمة ضاني', 'لحم', 'لحمة'], en: ["lamb", "beef"], qty: 1, require: /لحم/, targetGrams: 1000, avoid: /(برجر|كفتة|كفته|سجق|لانشون|بسطرمة|شاورما|بانيه|مفروم|حواوشي|كباب|سمبوسك|كوكتيل)/ },
    { ar: 'صلصة', terms: ['صلصة', 'معجون طماطم'], en: ["tomato paste", "sauce", "passata"], qty: 1 },
    { ar: 'زبدة', terms: ['سمن', 'زبدة'], en: ["ghee", "butter"], qty: 1, avoid: /(فول سوداني|زبادي|كريمي|جبن|فانيليا)/ },
  ] },
  { name: 'رز معمر', aliases: ['رز باللبن في الفرن', 'ارز معمر', 'أرز معمر'], serves: 4, ingredients: [
    { ar: 'أرز', terms: ['ارز', 'أرز'], en: ["rice"], qty: 1 },
    { ar: 'لبن', terms: ['لبن', 'حليب'], en: ["milk"], qty: 1, avoid: /(تمر|شيك|رايب|شاي|موز|فراوله|فراولة|مانجو|كاكاو|سوبيا|عصير|لبناني|خبز|جبن)/ },
    { ar: 'كريمة طبخ', terms: ['كريمة', 'قشطة'], en: ["cream"], qty: 1, avoid: /(ايس كريم|بوظه|حلو)/ },
    { ar: 'زبدة', terms: ['سمن', 'زبدة'], en: ["ghee", "butter"], qty: 1, avoid: /(فول سوداني|زبادي|كريمي|جبن|فانيليا)/ },
    { ar: 'جبنة', terms: ['رومي', 'اسطنبولي', 'جبنة'], en: ["cheese"], qty: 1, require: /جبنة/, avoid: /(قريش|مثلثات|مطبوخ|كريمي|ملح خفيف)/ },
  ] },
  { name: 'بطاطس محمرة', aliases: ['بطاطس محمره', 'شيبسي بيتي'], serves: 3, ingredients: [
    { ar: 'بطاطس', terms: ['بطاطس', 'بطاطا'], en: ["potato"], qty: 1, avoid: /(ودجز|شيبسي|مجمد|مقلي|فارم فريتس|شيبس)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
    { ar: 'ملح', terms: ['ملح'], en: ["salt"], qty: 1, require: /ملح/, targetGrams: 700, avoid: /(جبنة|زبادي|زبدة|مملح ولوز)/ },
  ] },
  { name: 'طاجن بطاطس بالفراخ', aliases: ['طاجن فراخ', 'فراخ في الفرن', 'بطاطس بالفراخ'], serves: 4, ingredients: [
    { ar: 'فراخ', terms: ['فراخ', 'دجاج'], en: ["chicken"], qty: 1, targetGrams: 1200, avoid: /(شاورما|بانيه|ستربس|ناجتس|برجر|مجمد)/ },
    { ar: 'بطاطس', terms: ['بطاطس', 'بطاطا'], en: ["potato"], qty: 1, avoid: /(ودجز|شيبسي|مجمد|مقلي|فارم فريتس|شيبس)/ },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'صلصة', terms: ['صلصة', 'معجون طماطم'], en: ["tomato paste", "sauce", "passata"], qty: 1 },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
  ] },
  { name: 'سلطة خضرا', aliases: ['سلطة', 'سلطه'], serves: 3, ingredients: [
    { ar: 'خيار', terms: ['خيار'], en: ["cucumber"], qty: 1, avoid: /(مخلل|شرائح)/ },
    { ar: 'طماطم', terms: ['طماطم', 'بندورة'], en: ["tomato"], qty: 1, avoid: /(صلصه|صلصة|معجون|مقشر|مجفف|عصير|كاتشب)/ },
    { ar: 'خس', terms: ['خس'], en: ["lettuce"], qty: 1, avoid: /(مخلل|مجمد)/ },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'ليمون', terms: ['ليمون'], en: ["lemon"], qty: 1, avoid: /(عصير|مخلل|بودره)/ },
  ] },
  { name: 'فول مدمس', aliases: ['فول', 'فول مدمّس'], serves: 3, ingredients: [
    { ar: 'فول', terms: ['فول'], en: ["fava", "foul"], qty: 1, avoid: /(اخضر|أخضر|فاصوليا|مجمد)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
    { ar: 'ليمون', terms: ['ليمون'], en: ["lemon"], qty: 1, avoid: /(عصير|مخلل|بودره)/ },
    { ar: 'كمون', terms: ['كمون'], en: ["cumin"], qty: 1 },
  ] },
  { name: 'طعمية', aliases: ['فلافل', 'طعميه'], serves: 4, ingredients: [
    { ar: 'فول مدشوش', terms: ['فول'], en: ["fava", "foul"], qty: 1, avoid: /(اخضر|أخضر|فاصوليا|مجمد|مدمس)/ },
    { ar: 'كزبرة', terms: ['كزبرة', 'كزبره'], en: ["coriander", "cilantro"], qty: 1 },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
  ] },
  { name: 'شوربة عدس', aliases: ['شوربه عدس', 'عدس'], serves: 3, ingredients: [
    { ar: 'عدس', terms: ['عدس'], en: ["lentil"], qty: 1 },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'جزر', terms: ['جزر'], en: ["carrot"], qty: 1 },
    { ar: 'كمون', terms: ['كمون'], en: ["cumin"], qty: 1 },
  ] },
  { name: 'رز بلبن', aliases: ['رز باللبن', 'ارز باللبن', 'أرز باللبن'], serves: 4, ingredients: [
    { ar: 'أرز', terms: ['ارز', 'أرز'], en: ["rice"], qty: 1 },
    { ar: 'لبن', terms: ['لبن', 'حليب'], en: ["milk"], qty: 1, avoid: /(تمر|شيك|رايب|شاي|موز|فراوله|فراولة|مانجو|كاكاو|سوبيا|عصير|لبناني|خبز|جبن)/ },
    { ar: 'سكر', terms: ['سكر'], en: ["sugar"], qty: 1 },
    { ar: 'فانيليا', terms: ['فانيليا'], en: ["vanilla"], qty: 1 },
  ] },
  { name: 'ملوخية', aliases: ['ملوخيه'], serves: 4, ingredients: [
    { ar: 'ملوخية', terms: ['ملوخية'], en: ["molokhia", "mallow", "jute"], qty: 1 },
    { ar: 'فراخ', terms: ['فراخ', 'دجاج'], en: ["chicken"], qty: 1, targetGrams: 1200, avoid: /(شاورما|بانيه|ستربس|ناجتس|برجر|مجمد)/ },
    { ar: 'توم', terms: ['توم', 'ثوم'], en: ["garlic"], qty: 1, require: /توم|ثوم/, avoid: /(بودر|بودرة|مطحون|صيني|كيلو|بالبالوزن|مجفف)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
  ] },
  { name: 'بامية', aliases: ['باميه'], serves: 4, ingredients: [
    { ar: 'بامية', terms: ['بامية'], en: ["okra"], qty: 1 },
    { ar: 'لحمة', terms: ['لحم', 'لحمة'], en: ["beef", "meat"], qty: 1, require: /لحم/, targetGrams: 1000, avoid: /(برجر|كفتة|كفته|سجق|لانشون|بسطرمة|شاورما|بانيه|مفروم|حواوشي|كباب|للفتة|ضاني|سمبوسك|كوكتيل)/ },
    { ar: 'صلصة', terms: ['صلصة', 'معجون طماطم'], en: ["tomato paste", "sauce", "passata"], qty: 1 },
    { ar: 'توم', terms: ['توم', 'ثوم'], en: ["garlic"], qty: 1, require: /توم|ثوم/, avoid: /(بودر|بودرة|مطحون|صيني|كيلو|بالبالوزن|مجفف)/ },
  ] },
  { name: 'محشي', aliases: ['محشى', 'محشي كرنب', 'محشي ورق عنب'], serves: 5, ingredients: [
    { ar: 'أرز', terms: ['ارز', 'أرز'], en: ["rice"], qty: 1 },
    { ar: 'كرنب', terms: ['كرنب'], en: ["cabbage"], qty: 1 },
    { ar: 'طماطم', terms: ['طماطم'], en: ["tomato"], qty: 1 },
    { ar: 'بصل', terms: ['بصل'], en: ["onion"], qty: 1, avoid: /(اخضر|أخضر|مخلل|بودره|بودرة|مقلي|قاورما|مبشور)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
  ] },
  { name: 'كبدة إسكندراني', aliases: ['كبدة', 'كبده'], serves: 3, ingredients: [
    { ar: 'كبدة', terms: ['كبدة بقري', 'كبدة ضاني', 'كبدة'], en: ["liver"], qty: 1, require: /كبدة/, avoid: /(دجاج|فراخ|اسماك|سجق)/ },
    { ar: 'فلفل', terms: ['فلفل رومي', 'فلفل'], en: ["pepper", "capsicum"], qty: 1, require: /فلفل/, avoid: /(حار|شطه|شطة|مخلل|بودرة|اسود)/ },
    { ar: 'توم', terms: ['توم', 'ثوم'], en: ["garlic"], qty: 1, require: /توم|ثوم/, avoid: /(بودر|بودرة|مطحون|صيني|كيلو|بالبالوزن|مجفف)/ },
    { ar: 'زيت', terms: ['زيت'], en: ["oil", "sunflower"], qty: 1 },
  ] },
];


// Health questions: the assistant greets warmly first, then suggests what fits.
// `child` items are the children's versions (syrup, suppositories, drops) used when a child is mentioned.
const SYMPTOMS = [
  // A fever gets the fever medicine, one item. It used to add a vitamin, an antihistamine and a throat
  // gargle on its own, which is four things nobody asked for and three of them not for a fever.
  { name: 'برد وسخونة', triggers: ['برد', 'زكام', 'سخونه', 'سخونة', 'حراره', 'حرارة', 'رشح'], ingredients: [
    { ar: 'خافض حرارة', terms: ['باراسيتامول', 'بنادول', 'بارامول', 'سيتامول'], en: ['paracetamol', 'panadol'], child: ['شراب', 'اطفال', 'أطفال', 'نقط', 'لبوس', 'تحاميل'], qty: 1 },
  ] },
  // A sore throat is the throat, so it gets the gargle and nothing else.
  { name: 'التهاب الحلق', triggers: ['زور', 'حلق', 'كحه', 'كحة'], ingredients: [
    { ar: 'غرغرة للحلق', terms: ['غرغرة', 'استحلاب', 'اقراص استحلاب'], en: ['throat lozenge'], require: /غرغرة|استحلاب/, avoid: /(منظف|جراحي|مطهر|لتر|سائل|غسول)/, qty: 1 },
  ] },
  { name: 'مغص أو إسهال', triggers: ['مغص', 'اسهال', 'إسهال', 'بطن', 'قولون', 'ترجيع', 'قيء'], ingredients: [
    { ar: 'محلول معالجة الجفاف', terms: ['ريهايدرانت', 'محلول جفاف', 'اورال', 'orald'], en: ['oral rehydration'], child: ['اطفال', 'أطفال', 'شراب'], qty: 1 },
    { ar: 'مضاد مغص', terms: ['بوسكوبان', 'مغص', 'فيسينال'], en: ['buscopan'], child: ['اطفال', 'أطفال', 'نقط', 'شراب'], qty: 1 },
    { ar: 'بروبيوتيك', terms: ['بروبيوتيك', 'لاكتو', 'زينك'], en: ['probiotic'], child: ['اطفال', 'أطفال', 'شراب'], qty: 1 },
  ] },
  { name: 'صداع أو وجع', triggers: ['صداع', 'وجع', 'الم', 'ألم', 'مفاصل', 'ظهر'], ingredients: [
    { ar: 'مسكن', terms: ['باراسيتامول', 'بنادول', 'بروفين', 'ايبوبروفين'], en: ['paracetamol', 'ibuprofen'], child: ['شراب', 'اطفال', 'أطفال'], qty: 1 },
    { ar: 'مرهم للعضلات', terms: ['فولتارين', 'ديكلوفيناك', 'مرهم', 'جل'], en: ['diclofenac', 'gel'], require: /مرهم|جل/, avoid: /(شعر|واقي شمس|ترطيب|وجه)/, qty: 1 },
  ] },
  // Inflammation and infection are named, not dosed: the entry exists so the request is recognised as a
  // health question, and it carries no product because choosing the medicine is not the assistant's call.
  { name: 'التهاب أو عدوى', triggers: ['التهاب', 'التهابات', 'عدوي', 'عدوى', 'خراج'], ingredients: [] },
  // Heartburn: the antacids that are actually on the shelf, and nothing else.
  { name: 'حرقان أو حموضة', triggers: ['حرقان', 'حرقه', 'حموضه', 'حمضيه', 'ارتجاع'], ingredients: [
    { ar: 'دواء للحموضة', terms: ['جافيسكون', 'مالوكس', 'انتاسيد', 'اوميبرازول', 'نيمالوكس'], en: ['antacid', 'omeprazole'], avoid: /(غسول|شامبو|منظف)/, qty: 1 },
  ] },
  { name: 'حساسية', triggers: ['حساسيه', 'حساسية', 'هرش', 'حكه', 'حكة', 'طفح'], ingredients: [
    { ar: 'مضاد هيستامين', terms: ['كلاريتين', 'زيرتك', 'لوراتادين'], en: ['loratadine', 'cetirizine'], child: ['شراب', 'اطفال', 'أطفال', 'نقط'], qty: 1 },
    { ar: 'كريم للحساسية', terms: ['هيدروكورتيزون', 'بيتاميثازون', 'كريم'], en: ['hydrocortisone'], require: /كريم|مرهم/, avoid: /(شعر|واقي شمس|ترطيب|مزيل|معطر)/, qty: 1 },
  ] },
];
const SICK_WORDS = ['تعبان', 'تعبانه', 'مريض', 'مريضه', 'مريضة', 'عيان', 'عايان', 'برد', 'سخونه', 'سخونة', 'حراره', 'حرارة', 'زكام', 'كحه', 'كحة', 'صداع', 'مغص', 'اسهال', 'إسهال', 'حساسيه', 'حساسية', 'وجع', 'الم', 'ألم'];
const CHILD_WORDS = ['ابني', 'ابنى', 'بنتي', 'بنتى', 'طفل', 'طفله', 'طفلة', 'اطفال', 'أطفال', 'رضيع', 'بيبي', 'عيل', 'عيلي', 'ولدي', 'ولدى'];

function detectSymptom(q) {
  const n = norm(q);
  let best = null, bestLen = 0;
  // A symptom word has to be a word of the sentence, after its own prefixes: "للألم" and "للبرد" are
  // ألم and برد, while "المحطة" (the station) is neither, and an address is never a symptom.
  const stripPre = w => w.replace(/^(وال|بال|كال|فال|لل|ال)/, '');
  const toks = n.split(/\s+/).map(stripPre).filter(Boolean);
  const hit = nt => {
    if (!nt) return false;
    if (nt.length > 4) return n.includes(nt);
    return toks.some(tok => tok === nt || (tok.startsWith(nt) && tok.length - nt.length <= 2));
  };
  for (const s of SYMPTOMS) for (const t of s.triggers) { const nt = norm(t); if (hit(nt) && nt.length > bestLen) { best = s; bestLen = nt.length; } }
  return best;
}
const mentionsSick = q => { const n = norm(q); return SICK_WORDS.some(w => n.includes(norm(w))); };
const mentionsChild = q => { const n = norm(q); return CHILD_WORDS.some(w => n.includes(norm(w))); };

// Meal words that mark an "I want to cook" request even when the dish is not in the table.
const COOK_WORDS = ['اعمل', 'أعمل', 'اطبخ', 'أطبخ', 'اطبخ', 'طبخ', 'اكلة', 'أكلة', 'اكله', 'عشاء', 'غدا', 'غداء', 'فطار', 'سحور', 'وصفة', 'وصفه', 'مكونات', 'محتويات'];

const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

// An alias counts only as a whole word (with the usual one-letter prefixes and "ال"), never as the front of
// another word: "فول" is a dish, "فولتارين" is a medicine that merely starts with the same letters.
const asWord = (n, a) => new RegExp('(^|\\s)(?:[وبلفك])?(?:ال)?' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s|$)').test(n);

// Longest alias wins, so "مكرونة بشاميل" is not read as plain "بشاميل".
function detectMeal(q) {
  const n = norm(q);
  let best = null, bestLen = 0;
  for (const m of MEALS) for (const a of [m.name, ...m.aliases]) {
    const na = norm(a);
    if (na && na.length > bestLen && asWord(n, na)) { best = m; bestLen = na.length; }
  }
  return best;
}

const looksLikeCooking = q => { const n = norm(q); return COOK_WORDS.some(w => n.includes(norm(w))); };

module.exports = { MEALS, SYMPTOMS, detectMeal, looksLikeCooking, detectSymptom, mentionsSick, mentionsChild, norm };
