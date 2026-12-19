const $=s=>document.querySelector(s);
// Digits are Latin everywhere, money and counts, in both languages: 123 and 1,103.90.
// Money keeps two decimals only when the amount really has a fraction, so 1,103.90 and 2,167 both read clean.
const AR=n=>String(n);
const num=(v,money)=>{const x=Math.round(v*100)/100;
  const s=money?(Number.isInteger(x)?String(x):x.toFixed(2)):String(x);
  const [i,f]=s.split('.');
  return i.replace(/\B(?=(\d{3})+$)/g,',')+(f?'.'+f:'')};
const fmt=c=>'<bdi>'+num(c/100,true)+' '+t('ج','EGP')+'</bdi>';
const pc=bp=>'<bdi>'+num(bp/100)+'%</bdi>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dt=s=>s?new Date(s).toLocaleString('ar-EG-u-nu-latn',{timeZone:'Africa/Cairo',dateStyle:'short',timeStyle:'short'}):'';
const dday=s=>s?new Date(s).toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'}):'';
// A date the customer reads, not a machine date: "السبت 5 ديسمبر", never 05-12-2026.
const dlong=s=>{if(!s)return '';try{return new Date(s).toLocaleDateString(LANG==='en'?'en-GB':'ar-EG-u-nu-latn',{timeZone:'Africa/Cairo',weekday:'long',day:'numeric',month:'long'})}catch(e){return ''}};
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),2600)}
async function apiCall(p,o={},hdr={}){
 const h={'content-type':'application/json',...hdr};
 // A request that never answers must not leave a screen spinning forever: the assistant would go silent for good.
 const ctl=typeof AbortController!=='undefined'?new AbortController():null;
 const to=ctl?setTimeout(()=>ctl.abort(),75000):null;
 let r;
 try{ r=await fetch('/api'+p,{...o,headers:h,body:o.body?JSON.stringify(o.body):undefined,...(o.signal?{signal:o.signal}:(ctl?{signal:ctl.signal}:{}))}); }
 catch(e){ const slow=e&&e.name==='AbortError'; throw Object.assign(new Error(slow?'الشبكة بطيئة، قولي تاني':'مش قادر أوصل للسيرفر، جرب تاني'),{status:0,timeout:slow}); }
 finally{ if(to)clearTimeout(to); }
 const j=await r.json().catch(()=>({}));
 // A 5xx is not the customer's mistake and not a bad password: the database or the Worker is down, and
 // the screen has to say that in words he can act on instead of a bare "خطأ" or a spinner that never stops.
 // A 5xx is ours, not his: the Worker already writes what happened in Arabic («الخدمة مشغولة دلوقتي» when the
 // D1 daily allowance is spent), so those words are the ones he reads. A bare status with no body still gets a
 // sentence a person can act on, never «حصلت مشكلة في الشبكة» for a server that answered.
 if(r.status>=500)throw Object.assign(new Error((j&&j.error)||t('الخدمة مش متاحة دلوقتي، جرب تاني بعد شوية','The service is unavailable right now, try again shortly')),{status:r.status,code:j&&j.code,down:true});
 // The reason travels with the error: a confirm that stopped because the price moved has to say that on the
// screen, not a bare "خطأ" the customer cannot act on.
if(!r.ok)throw Object.assign(new Error(j.error||'خطأ'),{status:r.status,code:j.code,rule:j.rule,lines:j.lines});return j}
async function download(p,hdr,name){const r=await fetch('/api'+p,{headers:hdr});if(!r.ok)return toast('تعذر التنزيل');const b=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click()}
// No service worker is deployed: /sw.js answers with the app shell, so registering it only ever failed with a
// MIME error and left a console error on every load. The page carries per-file content hashes instead.

// Arabic name is the primary line, the Latin name and strength a smaller second line.
const ARABIC=/[\u0600-\u06FF]/;
function splitName(n){
  const s=String(n||'').trim();
  if(s.includes('|')){const [a,...b]=s.split('|');return {ar:a.trim(),en:b.join('|').trim()}}
  const m=s.match(/[A-Za-z]/);
  if(ARABIC.test(s)&&m){const i=s.indexOf(m[0]);return {ar:s.slice(0,i).trim().replace(/[\-–—,|]+$/,'').trim(),en:s.slice(i).trim()}}
  return ARABIC.test(s)?{ar:s,en:''}:{ar:'',en:s};
}
// The weight or pack size belongs on its own line: the Arabic name, then the size small and muted.
// Inline, it made the name wrap mid-phrase with a stray dash at the start of the second line.
const SIZE_TAIL=/\s*[-–—]?\s*([0-9\u0660-\u0669]+(?:\.[0-9]+)?\s*(?:جم|جرام|كجم|مجم|مل|لتر|سم|مم|قرص|اقراص|أقراص|كبسولة|كبسولات|كيس|اكياس|أكياس|شريط|فيال|امبول|أمبول|زجاجة|عبوة|علبة|قطعة|حبة|حبات))\s*$/;
function splitSize(a){const m=String(a||'').match(SIZE_TAIL);if(!m)return {name:a,size:''};
  return {name:String(a).slice(0,m.index).trim(),size:m[1].replace(/\s+/g,' ').trim()}}
// The catalogue repeats the colour in English ("Men's Trousers - Black") while the Arabic name already
// says the colour, which made the second line truncate differently on every card.
const COLOUR_EN_AR = { black: 'أسود', white: 'أبيض', grey: 'رمادي', gray: 'رمادي', beige: 'بيج', brown: 'بني',
  navy: 'كحلي', blue: 'أزرق', red: 'أحمر', green: 'أخضر', pink: 'وردي', purple: 'بنفسجي', yellow: 'أصفر',
  gold: 'ذهبي', silver: 'فضي', anthracite: 'انثراسايت', charcoal: 'فحمي', olive: 'زيتي', cream: 'كريمي' };
function stripColourFromEn(en, ar) {
  const e = String(en || '').trim(), a = String(ar || '');
  const m = e.match(/\s*[-\u2013\u2014]\s*([A-Za-z' ]{3,20})$/);
  if (!m || !a) return e;
  const arWord = COLOUR_EN_AR[m[1].trim().toLowerCase()];
  return arWord && a.includes(arWord) ? e.slice(0, m.index).trim() : e;
}
// size labels come straight from the supplier feed and the feed writes one size a dozen ways:
// 'm', 'Medium', 'US L', 'X Large', '2X', '2-XXL', '6X-Large', 'XXXXL', '4 اكس لارج', 'M cm',
// '9-12 Months', '16 YEARS سنوات', '...2-4year', 'One Size', 'وان سايز', 'FREE', 'M (Pack of 2)'.
// Side by side on one card that reads as broken, so every one of them is folded into one short spelling
// before it is printed: the Latin size codes, «مقاس واحد» for a single size, and «6-9 شهر» / «3-4 سنوات»
// for baby and kids sizing. The pack count stays, as ×2, because it changes what the customer receives.
const SIZE_ONE=/^(free|freesize|onesize|onesizefitsall|وانسايز|مقاسواحد|مقاسموحد)$/;
const SIZE_WORD={small:'S',medium:'M',large:'L',xlarge:'XL',xlarge2:'XXL'};
const AR_DIG=d=>String(d.charCodeAt(0)-0x0660);
const AR_NUM=x=>String(x).replace(/[\u0660-\u0669]/g,AR_DIG);
function sizeNum(t){
  const m=AR_NUM(t).match(/^(\d+(?:\.\d+)?)(?:\s*[-/]\s*(\d+(?:\.\d+)?))?$/);
  return m?[parseFloat(m[1]),m[2]?parseFloat(m[2]):null]:null;
}
function normSize(s){
  let t=String(s==null?'':s).trim();
  if(!t) return '';
  t=t.replace(/[\u0660-\u0669]/g,AR_DIG);
  t=t.replace(/^[.\s]+|[.\s]+$/g,'');                                   // "...2-4year", trailing dots
  t=t.replace(/[–—]/g,'-').replace(/\s*\/\s*/g,'/').replace(/\s*-\s*/g,'-').replace(/\s+/g,' ').trim();
  if(!t) return '';
  // the pack count is a second fact, not part of the size: 'M (Pack of 2)' is M, in twos
  let pack='';
  const pm=t.match(/\(?\s*pack\s*(?:of)?\s*(\d+)\s*\)?/i);
  if(pm){pack=pm[1];t=t.replace(pm[0],'').replace(/\s+/g,' ').trim();}
  const key=t.replace(/\s+/g,'').toLowerCase();
  let out='';
  if(SIZE_ONE.test(key)) out='مقاس واحد';
  else if(key==='سنتين') out='2 سنوات';
  else if(key==='سنة') out='1 سنة';
  else {
    // months and years: '9-12 Months', '3 - 4 Years', 'years 3-4', '12 M', '12Y سنوات', '6 سنوات'
    const months=/month|شهر|شهور/i.test(t) || /^\d+\s*m$/i.test(t);
    const years=/year|سنوات|سنة|سنين/i.test(t) || /^\d+(?:\s*\/\s*\d+)?\s*y$/i.test(t);
    const nums=t.match(/\d+(?:\.\d+)?/g)||[];
    if((months||years)&&nums.length&&nums.length<=2){
      const a=nums[0], b=nums[1];
      const span=b?a+'-'+b:a;
      out=span+' '+(months?'شهر':'سنوات');
      if(!b&&a==='1'&&!months) out='1 سنة';
    } else {
      // 'US L', 'M cm', 'Blue-M' (a colour that leaked into the size field), 'XL-70KG' (a weight hint)
      let u=t.replace(/^(?:US|UK|EU)\s+/i,'').replace(/\s*(?:cm|سم)$/i,'').trim();
      u=u.replace(/^(?:blue|red|green|black|white|navy|beige|grey|gray|pink|yellow|purple|أزرق|أحمر|أسود|أبيض|أخضر|كحلي|بيج|رمادي|وردي)\s*-\s*/i,'');
      u=u.replace(/-?\d+\s*kg$/i,'').trim();
      const low=u.replace(/\s+/g,' ').toLowerCase();
      // 'Medium', 'Large', 'SMALL', 'X Large', 'X-LARGE'
      const w=low.replace(/[\s-]/g,'');
      if(w==='small'||w==='s') out='S';
      else if(w==='medium'||w==='m') out='M';
      else if(w==='large'||w==='l') out='L';
      else if(/^x{1,2}large$/.test(w)) out=(w.length>8?'XXL':'XL');      // X Large, XX Large
      else if(/^[2-9]xlarge$/.test(w)) out=w[0]+'XL';                    // 2X Large
      else if(/^x{3,6}l$/.test(w)) out=(w.length-1)+'XL';                // XXXL -> 3XL, XXXXL -> 4XL
      else if(/^x{2,6}$/.test(w)) out=w.length===2?'XXL':w.length+'XL';  // XX -> XXL, XXX -> 3XL, XXXX -> 4XL
      else if(/^[2-9]x$/.test(w)) out=w[0]+'XL';                         // 2X -> 2XL
      else if(/^[2-9][2-9]xl$/.test(w)) out=w[0]+'XL-'+w[1]+'XL';        // 2-3XL is the pair 2XL-3XL
      else if(/^[2-9]xxl$/.test(w)) out=w[0]+'XL';                       // 2-XXL -> 2XL
      else if(/^x{0,2}[sml]$/.test(w)||/^[2-9]xl$/.test(w)) out=w.toUpperCase();   // m, L, xxl, 2XL, XS
      else if(/^[4-7]اكسلارج$/.test(w.replace(/\s+/g,''))) out=w.replace(/\D/g,'')+'XL'; // 4 اكس لارج
      else if(/^[a-z]{1,2}(\/[a-z]{1,2}|-[a-z]{1,3})$/.test(low.replace(/\s+/g,'')))
        out=low.replace(/\s+/g,'').toUpperCase().replace('/','-');       // M/L, XS-S -> M-L, XS-S
      else out=u;
    }
  }
  return pack?out+' ×'+pack:out;
}
// What counts as a size on a garment: the letter codes, the one-size labels, the ages a kids' line is
// sold in (6-9 شهر, 3-4 سنوات) and the bare numbers a shoe or a waist comes in (38, 32, 128).
// A pharmacy's "20 قرص" is a pack size, not a size, so a number only counts on its own.
const SIZE_LABEL_RE=/^(XXS|XS|S|M|L|XL|XXL|[2-9]XL|ONE ?SIZE|مقاس واحد|مقاس موحد)$|^\d+(?:\.\d+)?(?:[-/]\d+(?:\.\d+)?)?\s*(?:شهر|شهور|سنوات|سنة)$|^\d{1,3}$/i;
function isSizeLabel(s){ return SIZE_LABEL_RE.test(String(normSize(s)||'').trim()); }
function sizeLabel(s){
  const t=normSize(s);
  if(!t) return '';
  if(/×|[\u0600-\u06FF]/.test(t)) return t;
  if(/^[0-9a-z]{1,5}$/i.test(t)||/^[0-9a-z]{1,4}(?:-[0-9a-z]{1,4})+$/i.test(t)) return t.toUpperCase();
  const small=/^(of|in|and|the|with|per)$/i;
  return t.replace(/[A-Za-z]+/g, (w,i)=>small.test(w)&&i>0?w.toLowerCase():w.charAt(0).toUpperCase()+w.slice(1).toLowerCase());
}
// The catalogue imported each colour row as its own product but attached the whole colour matrix to every
// one of them, so a card called "تيشيرت رجالي قطن سادة - أزرق" offered eight colours and one blue photo.
// Used by the store audit to tell a row that names its colour from one that does not. The card keeps every
// colour on the shelf: 347 colour options exist only inside these matrices, so hiding them would take them
// off sale. The longest match wins, so "بني فاتح" beats "بني".
function nameColour(nm, cols){
  const n=String(nm||''); let best='';
  for(const c of (cols||[])){ const t=String(c||'').trim(); if(t&&t!=='—'&&n.includes(t)&&t.length>best.length) best=t; }
  return best;
}
// One kids' product is written both ways: "10" and "10 سنوات" for the same age, and the card printed
// them as two chips a customer could not tell apart. When a product's labels include a years label, a
// bare number up to 18 is a year as well. A shoe product has no years label, so its 38 stays 38.
function sizeYearsCtx(labels){ return (labels||[]).some(x=>/سنوات|سنة|years?/i.test(String(x))); }
function sizeInSet(s, yearsCtx){
  const t=sizeLabel(s);
  if(yearsCtx && /^\d{1,2}$/.test(t) && +t<=18) return t+' سنوات';
  return t;
}
// size chips came out in feed order (11-12 before 13-14 before 7-8), which is hard to scan.
// One ladder for every product: letters, then baby months, then kids years, then the numbers a shoe
// or a waist is sold in, and anything unreadable at the end.
const SIZE_ORDER={XXS:1,XS:2,S:3,M:4,L:5,XL:6,XXL:7,'2XL':7.01,'3XL':8,'4XL':9,'5XL':10,'6XL':11,'7XL':12,'8XL':13};
function sizeRank(s){
  const t=sizeLabel(s).replace(/\s*×\d+$/,'');
  if(!t) return 950;
  const k=t.replace(/\s+/g,'').toUpperCase();
  if(SIZE_ORDER[k]!==undefined) return SIZE_ORDER[k];
  const n=sizeNum(AR_NUM(t).replace(/سنوات|سنة|شهور|شهر|Years?|Months?/gi,'').replace(/\s*\/\s*/,'-').trim());
  if(n){
    const base=/شهر|month/i.test(t)?100:/سنوات|سنة|year/i.test(t)?200:300;
    return base+n[0]+(n[1]||0)/1000;
  }
  const r=t.match(/^(XS|S|M|L|XL|XXL|[2-9]XL)-(XS|S|M|L|XL|XXL|[2-9]XL)$/i);
  if(r) return (SIZE_ORDER[r[1].toUpperCase()]||900)+0.5;
  return 900;
}
// The rank has to come from the label the card prints, not the raw row: one kids' product carries "6" and
// "6 سنوات" for the same age, and ranking the raw label put the bare numbers after every years label.
function sortSizes(list,lab){
  const L=lab||(v=>v&&v.size);
  return (list||[]).slice().sort((a,b)=>{const d=sizeRank(L(a))-sizeRank(L(b));return d||String(L(a)||'').localeCompare(String(L(b)||''))});
}
// the shoe feed carries English colour names ("black", "white") next to Arabic ones in the clothing
// feed, so a card could show "black" beside a summary line reading أسود. One Arabic word everywhere.
function colourAr(v){
  if(!v) return '';
  const a=String(v.colour_ar||'').trim();
  if(a) return a;
  const c=String(v.colour||'').trim();
  return COLOUR_EN_AR[c.toLowerCase()]||c;
}
// Supplier sheets write "name - size" and "brand - colour". On a phone that dash reads like a minus
// sign, so a name is joined with a space and the size keeps its own small line.
function cleanNm(x){return String(x==null?'':x).replace(/\s+[-–—]\s+/g,' ').replace(/\s{2,}/g,' ').trim()}
// A parenthetical Latin list inside an Arabic name ("بروفايل غدة درقية (TSH, FT3, FT4)") used to break at
// the line end, leaving "(TSH, FT3,)" on one line and "(FT4)" on the next. The group is isolated as one
// left-to-right run, so it either fits on the line or moves whole.
function isoLat(escaped){
  return String(escaped).replace(/\(([^()]*[A-Za-z][^()]*)\)/g, '<bdi class="ltrgrp" dir="ltr">($1)</bdi>');
}
function nameHtml(n, ar, en){
  const f=splitName(n);
  const A0=cleanNm((ar!==undefined&&ar!==null&&ar!=='')?ar:f.ar);
  const E=stripColourFromEn((en!==undefined&&en!==null&&en!=='')?en:f.en, (ar!==undefined&&ar!==null&&ar!=='')?ar:f.ar);
  if(!A0) return `<b class="nm" dir="ltr">${esc(E||n||'')}</b>`;
  const sp=splitSize(A0);
  return `<b class="nm">${isoLat(esc(sp.name))}</b>`+(sp.size?`<span class="nm-size">${esc(sp.size)}</span>`:'')+(E?`<span class="nm-en">${esc(E)}</span>`:'');
}

// الشركة المصنعة: سطر صغير تحت اسم المنتج، ويختفي خالص لو مفيش شركة معروفة
function mfrHtml(p){const m=(p&&(p.manufacturer||p.manufacturer_dataset))||'';return m?`<span class="mfr">${esc(m)}</span>`:''}

// ---- language: the customer picks Arabic or English; Arabic is the default ----
const LANG_KEY = 'cl_lang';
let LANG = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar';
const t = (ar, en) => (LANG === 'en' && en ? en : ar);
function applyLang() {
  const en = LANG === 'en';
  document.documentElement.lang = en ? 'en' : 'ar';
  document.documentElement.dir = en ? 'ltr' : 'rtl';
  if (document.body) document.body.classList.toggle('en', en);
  const b = document.getElementById('langbtn');
  if (b) { b.textContent = en ? 'ع' : 'EN'; b.title = en ? 'العربية' : 'English'; }
}
function toggleLang() { LANG = LANG === 'en' ? 'ar' : 'en'; localStorage.setItem(LANG_KEY, LANG); location.reload(); }
applyLang();

// A product with no photo, or a photo that fails to load, shows a quiet picture of its own section: the pharmacy
// one for the pharmacy shop, the hypermarket one for everything else. Both ship with the site; nothing is hotlinked.
window.fbFor=function(m){var pharm=(m==3||m==='3'||/صيدل/.test(String(m||'')));return pharm?'/img/fb-pharmacy.svg':'/img/fb-hyper.svg'};
window.imgFail=function(el,m){if(el.dataset.fb){el.onerror=null;return}el.dataset.fb=1;el.src=window.fbFor(m)};
