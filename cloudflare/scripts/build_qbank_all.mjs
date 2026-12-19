// The whole catalogue, four ways of asking: the full name, a short everyday phrasing, a price question and a
// do-you-have-it question. The record is still a NAME for a filter - the rows are computed from the catalogue when
// the question is asked - and every filter is checked before it ships.
import fs from 'node:fs';
import zlib from 'node:zlib';
// ROOT بيتقرا من QBANK_SRC لو موجود، وإلا المسار اللي المولّد اتكتب بيه. المصدر (r.json + pk_v.json)
// مش في الريبو: اللي في الريبو هو ناتج التوليد (bank/qbank-src/qbank_all.tar.gz) + المولّد نفسه.
const ROOT = process.env.QBANK_SRC || '/workspace/clnew/data';
const fold = w => String(w||'')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و')
  .replace(/[چگ]/g,'ج').replace(/ق/g,'ك').replace(/ط/g,'ت').replace(/ث/g,'س').replace(/[ذظض]/g,'ز');
const skelOf = w => fold(w).replace(/\s+/g,' ').trim();
const bucketOf = s => { const c = [...s]; return (c[0]||'0').codePointAt(0).toString(16) + '_' + ((c[1]||'0').codePointAt(0).toString(16)); };
const rows = JSON.parse(fs.readFileSync(ROOT + '/r.json','utf8'));
const PK = JSON.parse(fs.readFileSync(ROOT + '/pk_v.json','utf8'));
const FORMS = /(اقراص|قرص|كبسول|كبسوله|كبسولات|امبول|امبولات|فيال|اكياس|كيس|شريط|زجاجه|علبه|عبوه|قطعه|برطمان|لبوس|تحميله|معلقه|مرهم|كريم|جل|قطره|بخاخ|شراب|معلق|محلول|سبراي|فوار)/;
const NOISE = /\s*\|\s*/g;
function brandOf(name){
  for(const t of String(name).split(/\s+/)){
    const c = t.replace(/[^\u0621-\u064aA-Za-z0-9]/g,'');
    if(!c || /^\d/.test(c) || FORMS.test(c) || c.length < 3) continue;
    return c;
  }
  return '';
}
function strengthOf(name){ const m = String(name).match(/(\d+(?:[.,]\d+)?)\s*(مجم|ملجم|مج|جم|غم|مل|لتر|%|mg|ml|g)/i); return m ? Number(String(m[1]).replace(',','.')) : null; }
// Counts up front: a filter is valid when the catalogue holds 1..50 rows for it. Computing that from a map beats
// running a search per question - 195,000 searches would take two hours.
const catBrand = new Map();   // category|brand -> count
const catOnly = new Map();    // category -> count
const all = [];
for(const id in rows){
  const [name, price, img, cat, unit, stock, name_en, mid] = rows[id];
  if(!name || !cat) continue;
  const p = {id:String(id), name:String(name).replace(NOISE,' ').trim(), cat, price:Number(price)||0, stock:Number(stock)||0, mid:String(mid||'')};
  all.push(p);
  catOnly.set(cat, (catOnly.get(cat)||0)+1);
  const b = brandOf(p.name);
  if(b){ const k = cat+'|'+b; catBrand.set(k, (catBrand.get(k)||0)+1);
    // The runtime filter matches the brand as a string inside the name, so the count has to be counted the same way
    // or a question passes the build and then returns a hundred rows.
    const kb = cat+'|#'+b; catBrand.set(kb, (catBrand.get(kb)||0)+1); }
}
const t0 = Date.now();
const records = [];
const statsByCat = {};
const seen = new Set();
let dropped = 0;
for(const p of all){
  const brand = brandOf(p.name);
  const strength = strengthOf(p.name);
  const cat = p.cat;
  // A brand the key index does not carry is a brand the search cannot find: the question would ship and answer
  // nothing, which is exactly what the build is here to stop.
  if(!brand || !PK[fold(brand)]){ dropped++; continue; }
  let count = 0;
  for(const p2 of all){ if(p2.cat === cat && p2.name.includes(brand)) count++; }
  if(count < 1 || count > 50){ dropped++; continue; }
  const expect = {min: Math.max(1, count-2), max: Math.min(50, count+2)};
  // The brand alone: adding the strength to the query turned a name into a search that sometimes finds nothing.
  const filter = {q: brand, category: cat, brand};
  const base = {intent:'بحث', category: cat, attrs:{brand, strength, form:(p.name.match(FORMS)||[''])[0], size:''}, filter, expect};
  const short = p.name.replace(/\s+\d+.*$/,'').trim();
  const variants = [
    {q_ar: p.name, intent:'بحث'},
    {q_ar: short && short !== p.name ? short : p.name, intent:'بحث'},
    {q_ar: 'بكام ' + p.name, intent:'أرخص'},
    {q_ar: 'عندك ' + (short || p.name), intent:'حاجة'},
  ];
  for(const v of variants){
    const skel = skelOf(v.q_ar);
    if(!skel || seen.has(skel)) continue;
    seen.add(skel);
    records.push({...base, q_ar: v.q_ar, skel, intent: v.intent});
    statsByCat[cat] = (statsByCat[cat]||0)+1;
  }
}
const genMs = Date.now() - t0;
console.log('records', records.length, 'dropped products', dropped, 'gen ms', genMs);
// shards
const shards = new Map();
for(const r of records){
  const b = bucketOf(r.skel);
  if(!shards.has(b)) shards.set(b, {v:'qbank-v1', q:{}});
  shards.get(b).q[r.skel] = {q_ar: r.q_ar, intent: r.intent, category: r.category, attrs: r.attrs, filter: r.filter, expect: r.expect};
}
const out = ROOT + '/qbank';
fs.rmSync(out, {recursive:true, force:true}); fs.mkdirSync(out, {recursive:true});
let raw = 0, gz = 0;
for(const [b, s] of shards){ const t = JSON.stringify(s); fs.writeFileSync(out + '/' + b + '.json', t); raw += Buffer.byteLength(t); gz += zlib.gzipSync(t).length; }
console.log('shards', shards.size, 'raw MB', (raw/1048576).toFixed(2), 'gz MB', (gz/1048576).toFixed(2));
fs.writeFileSync('/workspace/clqbank/qbank_all_stats.json', JSON.stringify({records: records.length, dropped, genMs, shards: shards.size, raw, gz, byCat: statsByCat}, null, 1));
