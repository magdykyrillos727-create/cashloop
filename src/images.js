// Every sellable item gets a real photo: the source image when it loads, otherwise a photo of its
// category that ships inside the app (public/img). No placeholder icons on any storefront.
const CATEGORY = {
  // restaurants
  'برجر': 'burger', 'سندوتشات': 'chicken-sandwich', 'بيتزا': 'pizza', 'باستا': 'pasta', 'مكرونات': 'pasta',
  'كريب': 'crepe', 'كريب فراخ': 'crepe', 'كريب لحوم': 'crepe', 'كريب مكس': 'crepe', 'إضافات الكريب': 'crepe',
  'الوجبات': 'meal-box', 'وجبات بروست': 'meal-box', 'وجبات استربس': 'chicken-strips', 'تشيكن فيليه': 'chicken-sandwich',
  'إضافات': 'fries', 'إضافات و مقبلات': 'fries', 'بطاطس': 'fries', 'جانبية': 'fries',
  'مشويات': 'kebab', 'حواوشي': 'hawawshi', 'فتة': 'fatta', 'طاسات': 'casserole', 'أطباق': 'food',
  // hypermarket
  'خضار': 'vegetables', 'فاكهة': 'fruit', 'لحوم': 'beef', 'دواجن': 'chicken-raw', 'أسماك': 'fish', 'بيض': 'eggs',
  'ألبان': 'dairy', 'البان': 'dairy', 'مجمدات': 'frozen-food', 'مخبوزات': 'bakery', 'بقالة': 'grocery',
  'مشروبات': 'drinks', 'منظفات': 'cleaning', 'ورقيات': 'paper', 'عناية شخصية': 'personal-care',
  // pharmacy
  'أدوية': 'medicines', 'مكملات': 'vitamins', 'عناية': 'skincare',
  // clothes
  'ملابس': 'clothing', 'أحذية': 'shoes',
};
// name words beat the category: a burger inside "سندوتشات" should still look like a burger
const KEYWORDS = [
  [/برجر|burger/i, 'burger'], [/بيتزا|pizza/i, 'pizza'], [/مكرون|معكرون|باستا|pasta/i, 'pasta'],
  [/كريب|crepe/i, 'crepe'], [/بطاطس|فرايز|fries/i, 'fries'], [/بوكس|ديلز|دويتو|وجبة|combo|box/i, 'meal-box'],
  [/استربس|strips/i, 'chicken-strips'], [/زنجر|ساندوتش|بانيه|تشيكن|دجاج|chicken/i, 'chicken-sandwich'],
  [/كولا|مياه|عصير|مشروب|cola|water|juice/i, 'drink'], [/سلطة|salad/i, 'salad'], [/ارز|أرز|rice/i, 'rice'],
  [/لحم|لحمة|بيف|beef|meat/i, 'beef'], [/سمك|بوري|جمبري|fish|shrimp/i, 'fish'], [/لبن|جبن|زبادي|milk|cheese|yogurt/i, 'dairy'],
  [/بيض|egg/i, 'eggs'], [/خبز|عيش|توست|bread/i, 'bakery'], [/طماطم|خيار|بطاطا|بصل|جزر|خضار/i, 'vegetables'],
  [/موز|تفاح|برتقال|فراولة|فاكهة|fruit/i, 'fruit'], [/دواء|أقراص|شراب|كبسول|tab|mg/i, 'medicines'],
  [/فيتامين|vitamin/i, 'vitamins'], [/كريم|مرهم|cream|gel/i, 'skincare'], [/تيشرت|بنطلون|جاكيت|shirt|jeans/i, 'clothing'],
  [/حذاء|shoes|sneaker/i, 'shoes'], [/مكرمل|صوص|sauce/i, 'burger'],
];
const SECTOR_DEFAULT = { restaurant: 'food', hyper: 'grocery', pharmacy: 'medicines', clothes: 'clothing', lab: 'medicines' };

function photoSlug(p) {
  const cat = String((p && p.category) || '').trim();
  if (CATEGORY[cat]) return CATEGORY[cat];
  const text = [p && p.name, p && p.name_ar, p && p.name_en].filter(Boolean).join(' ');
  for (const [re, slug] of KEYWORDS) if (re.test(text)) return slug;
  return null;
}
// The path the app serves; always something real.
function imageFor(p, sector) {
  const slug = photoSlug(p) || SECTOR_DEFAULT[sector] || 'grocery';
  return '/img/' + slug + '.jpg';
}
// A path is only a photo if the file is really there: a card must never point at an image that 404s and
// leave an empty box where the product should be.
const fs = require('fs');
const NEUTRAL = '/img/placeholder.svg';   // shipped, checked in: the one image a card may fall back to
const path = require('path');
const IMG_DIR = path.join(__dirname, '..', 'public', 'img');
// A path counts only if the file is really there, subdirectories included: /img/pharmacy/… is as real as
// /img/drinks.jpg, and a card must never point at an image that 404s.
const seen = new Map();
const exists = u => {
  if (!u.startsWith('/img/')) return true;
  if (seen.has(u)) return seen.get(u);
  let ok = false;
  try { ok = fs.statSync(path.join(__dirname, '..', 'public', u)).isFile(); } catch (e) { ok = false; }
  seen.set(u, ok);
  return ok;
};
// Keep the source photo when it is a usable URL, otherwise give the category photo.
function withPhoto(p, sector) {
  const own = String((p && p.image_url) || '');
  // A category photo is only a fallback if the file is really there. The sector slugs are not all shipped
  // (chicken-sandwich.jpg, meal-box.jpg and friends never were), so a card could point at a 404 and leave an
  // empty box where the product should be. When the slug is missing, one neutral placeholder that does exist
  // is used instead: a burgundy line icon on white, never a photo of some other product.
  const wanted = imageFor(p, sector);
  const fallback = exists(wanted) ? wanted : NEUTRAL;
  const usable = (/^https?:\/\//i.test(own) || /^\/img\//.test(own)) && exists(own);
  return { ...p, image_url: usable ? own : fallback, image_fallback: fallback, no_photo: usable ? 0 : 1 };
}
const withPhotos = (rows, sector) => rows.map(r => withPhoto(r, sector));

module.exports = { imageFor, withPhoto, withPhotos, photoSlug, CATEGORY, SECTOR_DEFAULT };
