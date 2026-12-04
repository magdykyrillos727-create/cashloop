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
// Edit distance, used only as a fallback so a near-miss Arabic spelling still finds the same item
// (a customer typing الباراسيتامول as باراسيتامول or بارستامول must not be told it is a different drug).
const lev = (a, b) => {
  if (a === b) return 0; if (!a.length || !b.length) return Math.max(a.length, b.length);
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};
const fuzzyHit = (hay, t) => {
  if (t.length < 4) return false;
  const budget = t.length >= 7 ? 2 : 1;
  for (const w of hay.split(' ')) { if (!w || Math.abs(w.length - t.length) > budget) continue; if (lev(w, t) <= budget) return true; }
  return false;
};
const searchScore = (p, q) => {
  const n = norm([p.name, p.name_ar, p.name_en, p.category, p.subcategory, p.sku].join(' '));
  const ts = queryTokens(q); if (!ts.length) return 0;
  let hits = 0, fuzzy = 0;
  for (const t of ts) { if (n.includes(t)) hits++; else if (fuzzyHit(n, t)) { hits += 0.7; fuzzy++; } }
  if (!hits) return 0;
  // an exact match always outranks a fuzzy one, and a fuzzy-only hit never ranks above a real match
  return hits / ts.length + (hits >= ts.length ? 1 : 0) - (fuzzy ? 0.3 : 0);
};
const matches = (p, q) => searchScore(p, q) > 0;
const searchRanked = (rows, q) => rows.map(r => [searchScore(r, q), r]).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).map(([, r]) => r);

// Source files carry markers the shop should never show: "(N/A)", "(CANCELLED)", stray spacing.
const cleanEn = s => String(s || '')
  .replace(/\((?:n\/a|cancelled|canceled|discontinued|illegal import|out of stock|new)\)/ig, ' ')
  .replace(/\s{2,}/g, ' ').replace(/[\s.·,\-]+$/, '').trim();
// A card's secondary line stays Arabic: the raw English category is a source artefact, not copy.
const arabicOnly = list => list.filter(x => x && /[\u0600-\u06FF]/.test(String(x)));

module.exports = { norm, FILLER, queryTokens, searchScore, matches, searchRanked, cleanEn, arabicOnly };
