// Query generators + judges, shared by every test file.
export const AR_DIG = '٠١٢٣٤٥٦٧٨٩';
export const toArabicDigits = (s) => s.replace(/[0-9]/g, (d) => AR_DIG[+d]);
export const TASH = /[\u064B-\u065F\u0670\u0640]/g;
export function fold(s) {
  return String(s || '').replace(TASH, '').toLowerCase().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
export const words = (s) => fold(s).split(/[^\p{L}\p{N}.]+/u).filter(Boolean);
export const stripAl = (w) => (/^ال/.test(w) && w.length > 4 ? w.slice(2) : w);
// "lazy typing": ة->ه, hamza->ا, ى->ي, article dropped
export const lazy = (s) => words(s).map(stripAl).join(' ');
// spoken: no digits written as Arabic-Indic, hamza forms, plus the filler a voice request carries
export const withVerb = (s, v = 'عايز') => `${v} ${s}`;
const DOSE = /(\d+(?:\.\d+)?)\s*(مجم|ملجم|ملغم|ملغ|مج|mg|مكجم|mcg|مل|ml|جم|gm|g)(?![\p{L}])/giu;
export function doses(s) {
  const t = String(s || '').replace(/[٠-٩]/g, (d) => AR_DIG.indexOf(d));
  const out = new Set(); let m;
  DOSE.lastIndex = 0;
  while ((m = DOSE.exec(t))) out.add(m[1] + (/^(مجم|ملجم|ملغم|ملغ|مج|mg)$/i.test(m[2]) ? 'mg' : /^(مل|ml)$/i.test(m[2]) ? 'ml' : /^(جم|gm|g)$/i.test(m[2]) ? 'g' : 'mcg'));
  return out;
}
export const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
// Content words of a query: no numbers, no units, no filler
const NOISE = new Set(['عايز', 'عاوز', 'هات', 'جيب', 'محتاج', 'ممكن', 'لو', 'سمحت', 'من', 'في', 'علي', 'و', 'مع', 'مجم', 'مل', 'جم', 'قرص', 'كبسوله', 'كبسولات', 'اقراص', 'علبه', 'عبوه']);
export const contentWords = (s) => words(s).filter((w) => w.length > 1 && !/^[\d.]+$/.test(w) && !NOISE.has(w));
export function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function sample(arr, n, seed = 7) { const r = mulberry(seed); const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
