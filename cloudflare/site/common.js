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
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'خطأ'),{status:r.status,code:j.code});return j}
async function download(p,hdr,name){const r=await fetch('/api'+p,{headers:hdr});if(!r.ok)return toast('تعذر التنزيل');const b=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click()}
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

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
// size labels come straight from the supplier feed ('m', 'Large', 'one size', 'L (Pack of 2)')
// and looked sloppy side by side on a card: short latin codes upper case, word labels title case.
function sizeLabel(s){
  let t=String(s==null?'':s).trim();
  if(!t) return '';
  t=t.replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));   // sizes print in Latin digits like everything else
  if(/^[0-9a-z]{1,4}$/i.test(t)) return t.toUpperCase();
  const small=/^(of|in|and|the|with|per)$/i;
  return t.replace(/[A-Za-z]+/g, (w,i)=>small.test(w)&&i>0?w.toLowerCase():w.charAt(0).toUpperCase()+w.slice(1).toLowerCase());
}
// size chips came out in feed order (11-12 before 13-14 before 7-8), which is hard to scan.
const SIZE_ORDER={XXS:1,XS:2,S:3,M:4,L:5,XL:6,XXL:7,'3XL':8,'4XL':9,'5XL':10};
const AR_DIG=d=>String(d.charCodeAt(0)-0x0660);
function sizeRank(s){
  const t=sizeLabel(s).replace(/سنوات|سنة|شهور|شهر|Years?|Months?/gi,'').trim();
  const rng=t.match(/^([0-9\u0660-\u0669]+(?:\.[0-9]+)?)(?:\s*[-\u2013]\s*([0-9\u0660-\u0669]+))?$/);
  if(rng){const a=parseFloat(rng[1].replace(/[\u0660-\u0669]/g,AR_DIG));const b=rng[2]?parseFloat(rng[2].replace(/[\u0660-\u0669]/g,AR_DIG)):a;return a+b/1000}
  const k=t.replace(/\s+/g,'').toUpperCase();
  return SIZE_ORDER[k]||900;
}
function sortSizes(list){return (list||[]).slice().sort((a,b)=>{const d=sizeRank(a.size)-sizeRank(b.size);return d||String(a.size||'').localeCompare(String(b.size||''))})}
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
