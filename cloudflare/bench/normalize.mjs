// دالة التطبيع والمرونة الحرفية اللي البيزلاين بيستخدمها — مستخرجة من نفس الهارنس،
// مش نسخة تانية. أي وكيل بيقيس لازم يستخدم الملف ده بالظبط.
import Database from 'better-sqlite3';
export const nm = (x) => String(x || '').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
  .replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
// تعريف «صح» بعد تعديل كيرلس (٢١ ديسمبر ١٠:٠٤): أي عبوة لنفس الـINN + نفس التركيز = صح.
// البند نفسه لو مختلف (تركيز تاني/منتج تاني) يفضل غلط.
export const PACKWORDS = /^(قرص|اقراص|كبسوله|كبسولات|فيال|امبول|امبولات|شريط|شرايط|كيس|اكياس|علبه|عبوه|قطعه|قطع|لتر|جم|مل|مجم|مج|جرعه|اكياس)$/u;
export const baseOfName = (x) => nm(x).split(' ').filter((t) => t && !/^\d+([.,]\d+)?$/u.test(t) && !PACKWORDS.test(t))
  .map((t) => t.replace(/^(وال|بال|لل|ال|و)/u, ''))
  .join(' ');
export const doseOfName = (x) => (nm(x).match(/\d+([.,]\d+)?\s*(مجم|مج|mg|جم|جرام|g|مل|مليلتر|ml)/giu) || [])
  .map((s) => s.replace(/\s+/g, '').toLowerCase()).sort().join('|');
export const sameProduct = (a, b) => baseOfName(a) === baseOfName(b) && doseOfName(a) === doseOfName(b);
export const toks = (x) => nm(x).split(' ').filter((t) => t.length > 1);
export const overlap = (a, b) => {
  const want = toks(a), got = new Set(toks(b));
  const hit = want.filter((t) => got.has(t)).length;
  return hit / Math.max(1, Math.min(want.length, Math.max(1, got.size)));
};
