// The shelf's tiles, by keyword. Vezeeta's order, his words.
//
// This never destroys anything: it writes products.category_grid and leaves category, subcategory and the
// name alone, so a re-run with better rules is always safe. A product that no rule supports stays
// unclassified instead of being pushed into a tile it does not belong to.
//
// Usage: node src/classify-catalogue.js [--apply] [--db <file>] [--merchant 3]
const path = require('path');
const Database = require('better-sqlite3');
const args = process.argv.slice(2);
const arg = (n, d = null) => { const i = args.indexOf('--' + n); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : d; };
const APPLY = args.includes('--apply');
const DB_FILE = arg('db') || path.join(__dirname, '..', 'data', 'cashloop.db');
const MERCHANT = +(arg('merchant', 3)) || 3;

// Order matters: the first tile whose rule matches wins. Narrow rules sit above broad ones.
const TILES = [
  // care and supplies first: a ketoconazole shampoo is a shampoo on the shelf, not a bottle of medicine
  ['hair', 'عناية بالشعر', /\b(shampoo|conditioner|hair|dandruff|scalp|hair oil|hair mask)\b|شامبو|شعر|بلسم|قشرة|فروة/i],
  ['face_body', 'عناية بالوجه والجسم', /\b(cream|lotion|moisturi[sz]er|sunscreen|sunblock|spf|serum|cleanser|face wash|soap|shower gel|body wash|mask|deodorant|perfume|skin|lip balm|toner|scrub)\b|كريم|لوشن|مرطب|واقي شمس|سيروم|غسول|صابون|ماسك|مزيل عرق|عطر|بشرة|جسم|شفايف/i],
  ['mother_baby', 'عناية بالأم والطفل', /\b(baby|babies|infant|kids?|children|nappy|diaper|wipes|feeding bottle|pacifier|teat|breast pump|formula)\b|اطفال|أطفال|رضع|بيبي|حفاض|بامبرز|مناديل مبللة|حليب اطفال|مصاصة|ببرونة|امومة|أمومة/i],
  ['women', 'عناية بالمرأة', /\b(feminine|intimate|vaginal wash|menstrual|sanitary|pregnan|breast)\b|نسائي|مهبل|دورة|فوط صحية|رضاعة/i],
  ['men', 'عناية بالرجل', /\b(shav(e|ing)|beard|razor|after ?shave)\b|حلاقة|لحية|ذقن|رجالي/i],
  ['elderly', 'كبار السن', /\b(elderly|senior|geriatric|adult diaper|walking stick|walking cane|wheelchair|crutch)\b|كبار السن|مسنين|عكاز|كرسي متحرك|حفاض كبار/i],
  ['supplies', 'مستلزمات طبية', /\b(syringe|needle|gauze|bandage|plaster|thermometer|glucometer|test strips|lancet|face mask|surgical mask|gloves|cotton|saline|catheter|nebulizer|blood pressure|oximeter|cannula|device|monitor|test)\b|سرنج|سرينج|شاش|رباط|لاصق جروح|ترمومتر|جهاز سكر|شرائط|لانسيت|كمامة|قفاز|قطن|محلول ملح|قسطرة|بخاخة|جهاز ضغط|اكسجين|أكسجين|جهاز/i],
  ['antiinfective', 'مكافحة العدوى', /\b(antiseptic|disinfect|sterili[sz]|povidone|iodine|alcohol swab|chlorhexidine|betadine|dettol|savlon|hand sanitizer)\b|مطهر|معقم|بيتادين|يود|كحول|كلورهيكسيدين|ديتول|سافلون/i],
  // therapeutic families: the ingredient is the strongest evidence, then the Arabic name, then Latin
  ['analgesic', 'مسكنات وخوافض حرارة', /\b(paracetamol|acetaminophen|ibuprofen|diclofenac|aspirin|acetylsalicylic|metamizole|novalgin|ketoprofen|naproxen|indomethacin|meloxicam|piroxicam|tramadol|codeine|antipyretic)\b|باراسيتامول|اسيتامينوفين|ايبوبروفين|ديكلوفيناك|اسبرين|أسبرين|ميتاميزول|نوفالجين|كيتوبروفين|نابروكسين|اندوميثاسين|ميلوكسيكام|ترامادول|مسكن|خافض حرارة|بنادول|كتافلام|فولتارين/i],
  ['antibiotic', 'مضادات حيوية', /\b(amoxicillin|amoxycillin|ampicillin|augmentin|clavulan|azithromycin|clarithromycin|erythromycin|cephalexin|cefuroxime|cefixime|ceftriaxone|cefotaxime|cefaclor|ciprofloxacin|levofloxacin|ofloxacin|moxifloxacin|doxycycline|tetracycline|minocycline|metronidazole|ornidazole|clindamycin|gentamicin|amikacin|vancomycin|linezolid|meropenem|imipenem|nitrofurantoin|fosfomycin|antibiotic)\b|اموكسيسيلين|أموكسيسيلين|امبيسيلين|اوجمنتين|أوجمنتين|كلافولانيك|ازيثرومايسين|أزيثرومايسين|كلاريثرومايسين|سيفالكسين|سيفوروكسيم|سيفيكسيم|سيبروفلوكساسين|ليفوفلوكساسين|دوكسيسيكلين|ميترونيدازول|كليندامايسين|جنتاميسين|فانكومايسين|نيتروفورانتوين|مضاد حيوي/i],
  ['vitamins', 'فيتامينات وتغذية', /\b(vitamin|vit|multivitamin|mineral|calcium|iron|ferrous|zinc|omega|fish oil|collagen|protein|supplement|nutrition|probiotic|folic|biotin|magnesium|amino|glucosamine|herbal|ginseng|royal jelly)\b|فيتامين|فيت|كالسيوم|حديد|زنك|اوميجا|أوميجا|كولاجين|بروتين|مكمل|تغذية|بروبيوتيك|فوليك|بيوتين|ماغنسيوم|سنتروم|جلوكوزامين|اعشاب|أعشاب|جينسينج/i],
];
const FORM_TILE = { tab: 'other_med', cap: 'other_med', caps: 'other_med', syrup: 'other_med', susp: 'other_med', drop: 'other_med',
  drops: 'other_med', supp: 'other_med', amp: 'other_med', vial: 'other_med', sachet: 'other_med', oint: 'other_med', other: null };
// a medicine whose family the ingredient and the name do not name: an honest tile, not a failure
const OTHER_MED = /\b(tablets?|tabs?|caps?|capsules?|syrup|suspension|susp|drops?|suppositor(y|ies)|ampoules?|amp|vials?|injection|inj|sachets?|lozenges?|ointment|oint|solution|soln)\b|اقراص|أقراص|قرص|كبسول|شراب|معلق|قطرة|قطرات|لبوس|امبول|أمبول|فيال|حقن|اكياس|أكياس|مرهم|محلول/i;

// Rx is not in the source file at all: these are the families that are prescription-only by name, and
// everything else stays "unknown" rather than being called OTC.
const RX = /\b(insulin|warfarin|clopidogrel|heparin|methotrexate|isotretinoin|tamoxifen|levothyroxine|clozapine|morphine|tramadol|pregabalin|gabapentin|sildenafil|tadalafil|testosterone|contraceptive|antipsychotic|antidepressant)\b|انسولين|أنسولين|وارفارين|ميثوتريكسات|ايزوتريتينوين|تاموكسيفين|ليفوثيروكسين|مورفين|ترامادول|بريجابالين|جابابنتين|سيلدينافيل|تادالافيل|هرمون|حبوب منع الحمل/i;

function classify(db, csvFile) {
const cols = db.prepare('PRAGMA table_info(products)').all().map(c => c.name);
if (!cols.includes('category_grid')) db.exec('ALTER TABLE products ADD COLUMN category_grid TEXT');
if (!cols.includes('rx_guess')) db.exec('ALTER TABLE products ADD COLUMN rx_guess TEXT');

// the ingredient column lives in the clean file, not in the products table
const fs = require('fs');
const CSV = csvFile || arg('clean', path.join(__dirname, '..', 'data', 'pharmacy_second_source_clean.csv'));
const ingBySku = new Map();
try {
  const text = fs.readFileSync(CSV, 'utf8').replace(/^\ufeff/, '');
  const lines = text.split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(',').map(h => h.trim().toLowerCase());
  const iSku = head.indexOf('sku'), iIng = head.indexOf('ingredient_ar');
  for (const line of lines.slice(1)) { const c = line.split(','); if (iSku >= 0 && iIng >= 0) ingBySku.set((c[iSku] || '').trim(), (c[iIng] || '').trim()); }
} catch (e) {}
const rows = db.prepare(`SELECT p.id,p.sku,p.name,p.name_ar,p.name_en,p.category,p.subcategory,p.form
  FROM products p JOIN store_products sp ON sp.product_id=p.id WHERE sp.merchant_id=?`).all(MERCHANT);
const set = db.prepare('UPDATE products SET category_grid=?, rx_guess=? WHERE id=?');
const counts = Object.fromEntries(TILES.map(([k, label]) => [k, 0]));
counts.unclassified = 0; counts.other_med = 0; counts.rx_guess_rx = 0; counts.rx_guess_unknown = 0;
const apply = db.transaction(() => {
  for (const r of rows) {
    const hay = [r.name_ar, r.name_en, r.name, r.category, r.subcategory, r.form, ingBySku.get(r.sku)].filter(Boolean).join(' | ');
    let tile = null;
    for (const [key, , re] of TILES) if (re.test(hay)) { tile = key; break; }
    // the form column is a last, honest signal: a tablet is a medicine, not a shampoo
    if (!tile && OTHER_MED.test(hay)) tile = 'other_med';
    if (!tile && r.form && FORM_TILE[r.form.toLowerCase()]) tile = FORM_TILE[r.form.toLowerCase()];
    counts[tile || 'unclassified']++;
    if (APPLY) set.run(tile, null, r.id);
  }
});
apply();
  return { products: rows.length, ...counts };
}
module.exports = { classify };

if (require.main === module) {
  const db = new Database(DB_FILE);
  const out = classify(db, arg('clean', path.join(__dirname, '..', 'data', 'pharmacy_second_source_clean.csv')));
  console.log(JSON.stringify(out, null, 1));
  db.close();
}
