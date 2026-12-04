// Arabic-aware text helpers shared by search, the catalog and the assistant.
// One implementation so a query means the same thing everywhere in the app.

// strip diacritics/tatweel, unify alef/ya/ta-marbuta, Arabic-Indic digits to Latin
const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();

// Filler words Egyptian customers type around the actual product ("عايز حليب", "عندكم باراسيتامول؟").
const FILLER = new Set(['عايز', 'عاوز', 'عايزه', 'عاوزه', 'ممكن', 'عندكم', 'عندك', 'فين', 'هل', 'يا', 'لو', 'سمحت', 'من', 'في', 'ايه', 'بكام', 'كام', 'بكم',
  'سعر', 'اسعار', 'انا', 'محتاج', 'محتاجه', 'اريد', 'و', 'علي', 'عن', 'بتاع', 'دي', 'ده', 'هو', 'هي', 'معايا', 'اكون', 'اجيب', 'بتاعك', 'عندكو', 'فيه', 'ال']);

const queryTokens = q => norm(q).replace(/[^\p{L}\p{N}\s]/gu, ' ').split(' ').filter(t => t.length > 1 && !FILLER.has(t));

// Scored match: any real product word matches (filler ignored), full overlap ranks first.
const searchScore = (p, q) => {
  const n = norm([p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.sku].join(' '));
  const ts = queryTokens(q); if (!ts.length) return 0;
  let hits = 0; for (const t of ts) if (n.includes(t)) hits++;
  return hits ? hits / ts.length + (hits === ts.length ? 1 : 0) : 0;
};
const matches = (p, q) => searchScore(p, q) > 0;
const searchRanked = (rows, q) => rows.map(r => [searchScore(r, q), r]).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).map(([, r]) => r);

module.exports = { norm, FILLER, queryTokens, searchScore, matches, searchRanked };
