// 15 spellings per product, whole catalogue. A variant resolves to a brand, never to a product: the strength and
// the pack stay the search's job, so «بنادول» and «بنادول 500» answer from the same brand with different filters.
import fs from 'node:fs';
import zlib from 'node:zlib';
const ROOT = '/workspace/clnew/data';
const rows = JSON.parse(fs.readFileSync(ROOT + '/r.json', 'utf8'));
const FORMS = new Set(['اقراص','قرص','شراب','كريم','جل','كبسول','كبسوله','كبسولات','مرهم','قطره','نقط','بخاخ','بخاخه','امبول','امبولات','فيال','لبوس','تحاميل','فوار','اكياس','كيس','معلق','حقن','محلول','شريط','علبه','عبوه','زجاجه','برطمان','مرطب','لوشن','سبراي','اقماع','سائل','مسحوق','بودره','صابون','شامبو','معجون','مناديل','حفاضات','مياه','عصير','مكرونه','ارز','سكر','زيت','دقيق','شاي','قهوه','لبن','جبنه','جبن','زبادي','زبده','لحمه','فراخ','سمك','بيض','خبز','توابل','بهارات','ملح','صلصه','كاتشب','مايونيز','نسكافيه','شوكولاته','بسكويت','شيبسي','مياه غازيه','مشروب','حلويات','مثلجات','فواكه','خضار','منظف','معطر','مبيد','دهان','اسمنت','حديد','كابل','لمبه','مروحه','موبايل','شاحن','سماعه','تيشيرت','قميص','بنطلون','حزام','حذاء','شنطه','ساعه','نظاره','عطر','مكياج','كريم اساس']);
const isAr = c => /[\u0621-\u064a]/.test(c);
const strip = s => String(s || '').replace(/[\u064b-\u0652\u0640]/g, '').replace(/\s+/g, ' ').trim();

// The brand is the first word that is not a form, a number or a unit; two words when the second is short and the
// name has no strength after it («كلير اير»).
function brandOf(name){
  const toks = strip(name).split(' ').filter(Boolean);
  const out = [];
  for(const t of toks){
    const c = t.replace(/[^\u0621-\u064aA-Za-z0-9]/g, '');
    if(!c) continue;
    if(/^\d/.test(c) || FORMS.has(c)) break;
    if(!isAr(c[0])) { if(out.length) break; continue; }
    if(c.length < 3) { if(out.length === 0) continue; break; }
    out.push(c);
    if(out.length === 2) break;
  }
  return out;
}
function variants(name, brand){
  const out = new Set();
  const add = v => { v = strip(v); if(v && v !== name && v.length >= 3) out.add(v); };
  // (a) the name with the strength taken out, (b) with the pack taken out, (c) with both
  const noStr = name.replace(/\d+(?:[.,]\d+)?\s*(?:مجم|ملجم|ملغ|مج|مكجم|جم|غم|جرام|مل|لتر|%|وحده|mg|ml|g|mcg|iu)/gi, ' ');
  const noPack = name.replace(/\d+\s*(?:قرص|اقراص|كبسوله|كبسولات|امبول|امبولات|فيال|اكياس|كيس|شريط|زجاجه|علبه|عبوه|قطعه|قطعة|برطمان|قمح|لبوس|تحميله|معلقه)/g, ' ');
  add(noStr); add(noPack);
  add(noStr.replace(/\d+\s*(?:قرص|اقراص|كبسوله|كبسولات|امبول|امبولات|فيال|اكياس|كيس|شريط|زجاجه|علبه|عبوه|قطعه|قطعة|برطمان)/g, ' '));
  // (d) the brand alone, and the brand with its own spelling changes
  const b = brand[0];
  if(b) add(b);
  if(brand.length > 1) add(brand.join(''));
  const swaps = [['ة','ه'],['ه','ة'],['ى','ي'],['ي','ى'],['أ','ا'],['إ','ا'],['آ','ا'],['پ','ب'],['ڤ','ف'],['چ','ج'],['گ','ك'],['ق','ك'],['ك','ق']];
  if(b){
    for(const [x,y] of swaps){ let i=-1; while((i=b.indexOf(x,i+1))>=0) add(b.slice(0,i)+y+b.slice(i+1)); }
    if(b.startsWith('ال')) add(b.slice(2)); else add('ال'+b);
    for(let i=2;i<b.length;i++){ const c=b[i]; if('اويىآإأ'.includes(c)) add(b.slice(0,i)+b.slice(i+1)); }

  }
  return [...out].slice(0, 15);
}
const brands = new Map();      // brand key -> Set(ids)
const brandOfRow = new Map();  // id -> brand key
let perProduct = 0, minV = 99, maxV = 0, hist = {};
for(const id in rows){
  const name = strip(rows[id][0]);
  const br = brandOf(name);
  if(!br.length) continue;
  const key = br.join(' ');
  if(!brands.has(key)) brands.set(key, new Set());
  brands.get(key).add(String(id));
  brandOfRow.set(String(id), key);
  const v = variants(name, br);
  perProduct += v.length;
  minV = Math.min(minV, v.length); maxV = Math.max(maxV, v.length);
  hist[v.length] = (hist[v.length] || 0) + 1;
}
// variant -> brand, only when exactly one brand claims it
const VAR = {}, OWNER = {};
let amb = 0;
// Biggest brand first: when two brands claim the same spelling, the one the shelf actually stocks a lot of owns it,
// not whichever row happened to be read first. «سيفن» belongs to «سفن» (40 rows), not to a one-row cream.
for(const [key, ids] of [...brands].sort((a, b) => b[1].size - a[1].size)){
  const b = key.split(' ')[0];
  const cand = new Set([key, b]);
  for(const v of variants(key, key.split(' '))) cand.add(v);
  // the joined form of a two-word brand, and its own spelling changes: «كلير اير» is «كليراير» and «كليرار»
  if(key.indexOf(' ') > 0){
    const j = key.replace(/\s+/g, '');
    cand.add(j);
    for(const v of variants(j, [j])) cand.add(v);
  }
  for(const v of cand){
    if(!v) continue;
    if(OWNER[v] && OWNER[v] !== key){ if(VAR[v]){ delete VAR[v]; } amb++; OWNER[v] = '*'; continue; }
    if(OWNER[v] === '*') continue;
    OWNER[v] = key; VAR[v] = key;
  }
}
const out = {brands: {}, variants: VAR};
for(const [k, ids] of brands) out.brands[k] = [...ids];
const buf = Buffer.from(JSON.stringify(out));
// A letter the customer heard and wrote: «سيفن» for «سفن». These are kept apart from the ordinary spellings because
// they collide with real words on other shelves, so the build only takes the ones the shelf itself already knows and
// only when the brand lives in another section. The biggest brand owns the spelling when two of them could claim it.
const INSERT = {};
{
  const size = k => (brands.get(k) || {size:0}).size;
  const claim = new Map();
  for(const [key, ids] of brands){
    const b = key.split(' ')[0];
    if(!b || b.length < 3) continue;
    for(let i = 1; i < b.length; i++) for(const w of 'اويىه'){
      const cand = b.slice(0, i) + w + b.slice(i);
      if(cand === b) continue;
      const cur = claim.get(cand);
      if(!cur || size(key) > size(cur)) claim.set(cand, key);
    }
  }
  for(const [cand, key] of claim){
    if(VAR[cand] && VAR[cand] !== key && size(key) <= size(VAR[cand])) continue;  // a bigger brand already answers it
    if(brands.has(cand)) continue;                    // a brand of its own
    INSERT[cand] = key;
  }
  console.log('insertion spellings', Object.keys(INSERT).length);
}
fs.writeFileSync('/workspace/clvar/catalogue_insert.json', JSON.stringify(INSERT));
fs.writeFileSync('/workspace/clvar/catalogue_variants.json', buf);
console.log('products', Object.keys(rows).length, 'brands', brands.size, 'variants', Object.keys(VAR).length, 'ambiguous', amb);
console.log('per product avg', (perProduct / brands.size).toFixed(1), 'min', minV, 'max', maxV);
console.log('file raw MB', (buf.length / 1048576).toFixed(2), 'gz MB', (zlib.gzipSync(buf).length / 1048576).toFixed(2));
