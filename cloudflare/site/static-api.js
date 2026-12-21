/* Cashloop static preview API: serves the catalogue, shelves and instant search from static files.
   The app's own screens run unchanged; only its /api calls are answered here. */
(function(){
const IMG_BASE = window.__IMG_BASE || '';   // '' = images served from this site, or an absolute origin
const origFetch = window.fetch.bind(window);
const cache = new Map();
// A file that fails once must not stay failed for the rest of the session: the failure is dropped from the
// cache so the next ask goes back to the network, and `fresh` asks for a copy no cache has seen.
// Every data request carries the build's own version, so a new build can never be answered with an old shard. The
// manifest itself is the only request without one - it is what tells us which version to use.
let DATA_V = '';
const j = async (u, fresh) => {
  let uu = u;
  if(DATA_V && u.indexOf('/data/') === 0 && u.indexOf('v=') < 0) uu = u + (u.indexOf('?') >= 0 ? '&' : '?') + 'v=' + DATA_V;
  const key = fresh ? uu + (uu.indexOf('?') >= 0 ? '&' : '?') + 'cb=' + Date.now() : uu;
  if(cache.has(key)) return cache.get(key);
  const p = origFetch(key).then(r => { if(!r.ok) throw new Error(u+' '+r.status); return r.json(); });
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
};
const manifestP = j('/data/manifest.json').then(m => { DATA_V = String((m && (m.build || m.generated || m.version)) || ''); return m; });

const QTY_WORDS = {'شريطين':2,'علبتين':2,'كيسين':2,'زجاجتين':2,'انبوبتين':2,'برطمانين':2,'كرتونتين':2};
const QTY_NUM = {'اتنين':2,'تلات':3,'تلاتة':3,'اربع':4,'اربعة':4,'خمس':5,'خمسة':5,'ست':6,'ستة':6,'سبع':7,'سبعة':7,'تمان':8,'تمانية':8,'تسع':9,'تسعة':9,'عشر':10,'عشرة':10,'حداشر':11,'اتناشر':12};
const QTY_UNIT = '(?:شرايط|شريط|علب|علبة|عبوة|اكياس|كيس|زجاجات|زجاجة|انابيب|انبوبة|براطمين|برطمان|كراتين|كرتونة)';
function qtyStrip(q){
  let t = String(q||''), qty = 0;
  t = t.replace(new RegExp('(?:' + Object.keys(QTY_WORDS).join('|') + ')', 'g'), m => { qty = QTY_WORDS[m]; return ' '; });
  t = t.replace(new RegExp('(?:' + Object.keys(QTY_NUM).join('|') + '|\\d+)\\s+' + QTY_UNIT, 'g'), m => {
    const n = /^\d+/.test(m) ? Number(m.match(/^\d+/)[0]) : QTY_NUM[m.split(/\s+/)[0]];
    if(n) qty = n; return ' ';
  });
  t = t.replace(new RegExp(QTY_UNIT + '\\s+(?:واحد|واحدة)', 'g'), () => { qty = 1; return ' '; });
  return {q: t.replace(/\s+/g,' ').trim(), qty};
}

const formShardP = {};
async function formsIds(tokens, fresh){
  let acc = null;
  for(const t of tokens){
    if(!t) continue;
    const name = t[0].codePointAt(0).toString(16);
    if(FORMS_OFF) return new Set();
    if(!formShardP[name]) formShardP[name] = j('/data/forms/' + name + '.json', fresh).catch(() => null);
    const mp = await formShardP[name];
    if(!mp) FORMS_OFF = true;
    const set = new Set((mp && (mp[t] || mp[indexForm(t)])) || []);
    if(!set.size) return new Set();
    acc = acc ? new Set([...acc].filter(x => set.has(x))) : set;
    if(!acc.size) return acc;
  }
  return acc || new Set();
}
// ---- Step 3 + 4: phonetic keys and glued-token repair (client-side, no server call) ----
let pkPMemo = null;
const pkP = () => (pkPMemo || (pkPMemo = j('/data/pk.json').catch(() => null)));
let BR_CACHE = null, HEAD = null, PURPOSE = null, HEAD_CAT = null, EXACT = null;
let SYN = null, FAM = null;
// families.json is 69 KB compressed and only a family card needs it: fetched when a search first has a family, not at boot.
let FAM_P = null;
const famReady = () => { if(!FAM_P) FAM_P = j('/data/families.json').then(m => { FAM = m || null; return FAM; }).catch(() => null); return FAM_P; };
// The seven small boot tables ship as one file, so the first answer waits for one round trip instead of seven.
// A boot.json that is missing leaves BOOT null and every table falls back to its own file, one by one.
let BOOT = null, BOOT_P = null;
function bootReady(){
  if(!BOOT_P) BOOT_P = j('/data/boot.json').then(m => {
    if(!m || typeof m !== 'object' || Array.isArray(m)) { BOOT = null; return null; }
    BOOT = m;
    if(m.synonyms) SYN = m.synonyms;
    if(m.intent) INTENT = m.intent;
    if(m.head_cat) HEAD_CAT = m.head_cat;
    if(m.head) HEAD = new Set((m.head || []).map(x => pkFold(x)));
    if(m.purpose) PURPOSE = m.purpose;
    if(m.aliases2) { ALIAS = m.aliases2; ALIAS_P_DONE = true; }
    if(m.stopwords) SW_FROM_BOOT = m.stopwords;
    return BOOT;
  }).catch(() => (BOOT = null));
  return BOOT_P;
}
manifestP.then(() => bootReady().then(b => {
  if(b) return;
  j('/data/synonyms.json').then(m => { SYN = m || null; }).catch(() => {});
}).catch(() => {}));
// purpose_words is optional and absent in every build today: it is not requested at all.
PWORDS = null;
let INTENT = null;
manifestP.then(() => bootReady().then(b => { if(b) return; j('/data/intent.json').then(m => { INTENT = m || null; }).catch(() => {}); }).catch(() => {}));
// The shelf's own names, by their first word, arrive in the background: a question that contains a name as written
// is a lookup, not a ranking problem.
manifestP.then(mf => { if(mf && mf.exact_first) return j('/data/exact_first.json').then(m => { EXACT = m || null; }).catch(() => {}); }).catch(() => {});
manifestP.then(() => bootReady().then(b => { if(b) return; j('/data/head_cat.json').then(m => { HEAD_CAT = m || null; }).catch(() => {}); }).catch(() => {}));
manifestP.then(() => bootReady().then(b => { if(b) return; j('/data/head.json').then(a => { HEAD = new Set((a||[]).map(x => pkFold(x))); }).catch(() => {}); }).catch(() => {}));
manifestP.then(() => bootReady().then(b => { if(b) return; j('/data/purpose.json').then(m => { PURPOSE = m || null; }).catch(() => {}); }).catch(() => {}));
// brands is read once and shared: the same file asked for twice (once without the version) is two downloads.
let BRANDS_P = null;
const brandsReady = () => { if(!BRANDS_P) BRANDS_P = manifestP.then(() => j('/data/brands.json')).then(m => { BR_CACHE = m || null; return BR_CACHE; }).catch(() => (BR_CACHE = null)); return BRANDS_P; };
// brands.json is 887 KB (219 KB gzipped) and used by a minority of questions: fetched when a search first needs a
// brand word, never at boot. The first question that needs it waits for it - a purpose shelf is never opened on a
// half-read brand list.

// Every word a brand is written with, folded once: a question that names a brand is a product question, whatever
// else it says, and the purpose shelf must not take it. Built on first use, never at boot.
let BRWORDS = null;
const brandWords = () => { if(BRWORDS) return BRWORDS; if(!BR_CACHE) return null; const set = new Set(); for(const k in BR_CACHE){ for(const w of tokenize(String(BR_CACHE[k] || ''))) if(w.length >= 3) set.add(w); } BRWORDS = set; return set; };let PK = null, PKL = null, TRANS_USED = null;
const pkFold = w => String(w||'')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و')
  .replace(/[چگ]/g,'ج').replace(/ق/g,'ك').replace(/ط/g,'ت').replace(/ث/g,'س').replace(/[ذظض]/g,'ز');
// الحرف «ا» جوه الكلمة إملاء مش حرف من الاسم: الكاتالوج بيكتب «بنادول» و«بانادول» لنفس الدوا،
// وفهرس الرف بيفصلهم مفتاحين. الكلمة بتتسأل تاني بكل «ا» ممكن تحملها (أول ٣ مواضع، فردي ومزدوج)،
// والصفوف اللي ورا المفاتيح دي هي نفس الصفوف. مفتاح مش موجود = صفر نتايج، مش تخمين.
// ≥٥ حروف بس: «بندق» (٤) لو اتوسّعت بقت «بنادق» — كلمة تانية خالص.
const alefForms = (t) => {
  const w = String(t || '');
  if(!/^[\u0621-\u064A]{5,}$/.test(w)) return [];
  const base = w.replace(/[اأإآ]/g, '');
  const pos = [];
  for(let i = 1; i <= Math.min(3, base.length); i++) pos.push(i);
  const out = [];
  for(const p of pos) out.push(base.slice(0, p) + 'ا' + base.slice(p));
  for(let i = 0; i < pos.length; i++) for(let j = i + 1; j < pos.length; j++){
    const a = pos[i], b = pos[j];
    out.push(base.slice(0, a) + 'ا' + base.slice(a, b) + 'ا' + base.slice(b));
  }
  return out.filter(x => x !== w);
};
function pkEd1(a,b){
  if(Math.abs(a.length-b.length)>1) return false;
  if(a===b) return true;
  let i=0,j=0,d=0;
  while(i<a.length&&j<b.length){
    if(a[i]===b[j]){i++;j++;continue}
    d++; if(d>1) return false;
    if(a.length>b.length) i++; else if(a.length<b.length) j++; else {i++;j++;}
  }
  return true;
}
// The key index ships as deltas in base64 - one to two bytes per row id instead of a JSON number with a comma -
// so the same keys cost half the bytes, and nothing is dropped.
function pkDecode(s){
  const out = []; let prev = 0, d = 0, shift = 0;
  const b = atob(String(s || ''));
  for(let i = 0; i < b.length; i++){
    const c = b.charCodeAt(i);
    d |= (c & 127) << shift;
    if(c < 128){ prev += d; out.push(prev); d = 0; shift = 0; } else shift += 7;
  }
  return out;
}
// The correction index is not needed to answer a plain question: it is started in the background the first time a
// search runs, and the search that is running reads the shelf index instead of waiting for it.
let PK_BOOT = null;
let FORMS_OFF = false;
// /data/variants.json: the spelling variants the build generates for the pharmacy brands - «كليرار» for «كلير اير»,
// «برفين» for «بروفين». It is read once with the rest of the gate and consulted only for a word the key index does
// not carry, so it can answer a question that had no answer and never overrule one that had.
let VAR = null, VAR_IDS = null, VAR_BRAND = null, VARB = null, XC = null;
// The spelling list ships split by the first letter of the word, the way the shelf index is split: a question reads
// the one or two letters it actually uses instead of the whole list. A letter with no file is an empty list, never
// an error shown to the customer.
const promoShards = new Map();
function promoBucket(w){ const f = pkFold(w); if(!f) return null; return f.codePointAt(0).toString(16); }
function promoFor(w){
  const h = promoBucket(w); if(!h) return Promise.resolve(null);
  if(!promoShards.has(h)) promoShards.set(h, j('/data/promo/' + h + '.json').then(m => {
    if(!m || !m.v || typeof m.v !== 'object') return null;
    return m;
  }).catch(() => null));
  return promoShards.get(h);
}
// The intent table: the words people actually say («حاجة للصداع») answered by the section that fits. It ships the
// same way as the spelling list, one file per first letter, and it is a plain map lookup - no model, no CPU, no cost.
let SEM = null, SEMM = null;
const semShards = new Map();
const semBucket = w => { const f = pkFold(w); if(!f) return null; return f.codePointAt(0).toString(16); };
function semFor(w){
  const h = semBucket(w); if(!h) return Promise.resolve(null);
  if(!semShards.has(h)) semShards.set(h, j('/data/sem/' + h + '.json').then(m => (m && m.v) ? m : null).catch(() => null));
  return semShards.get(h);
}
async function semReady(tokens){
  const seen = new Set();
  for(const t of tokens || []){
    const h = semBucket(t); if(!h || seen.has(h)) continue; seen.add(h);
    const sh = await semFor(t);
    if(!sh) continue;
    SEM = SEM || {}; SEMM = SEMM || {};
    for(const k in sh.v){ if(SEM[k]) continue; SEM[k] = sh.v[k]; if(sh.m && sh.m[k]) SEMM[k] = sh.m[k]; }
  }
  return SEM;
}
// Reads the shards for the words on the question and keeps them for the rest of the session. A later question with
// other letters reads its own shard: the list is per letter, so holding the first one would answer the second
// question with the first question's letters and nothing else.
const promoLoaded = new Set();
async function promoReady(tokens){
  const ids = VAR || (VAR = {}), names = VARB || (VARB = {});
  const seen = new Set();
  for(const t of tokens || []){
    const h = promoBucket(t); if(!h || seen.has(h) || promoLoaded.has(h)) continue; seen.add(h);
    const sh = await promoFor(t);
    promoLoaded.add(h);
    if(!sh) continue;
    for(const v in sh.v){ const b = sh.v[v]; const list = (sh.b && sh.b[b]) || []; if(!list.length || ids[v]) continue; ids[v] = list; names[v] = b; }
    if(sh.x) for(const v in sh.x){ if(!XC) XC = {}; if(!XC[v]) XC[v] = sh.x[v]; }
  }
  return Object.keys(ids).length ? VAR : null;
}
let ALIAS_P_DONE = false, SW_FROM_BOOT = null;
// The key index ships split by the first letter of the folded word, so a question reads only the letters it uses.
// A shard that is not there falls back to the whole packed file, so the fast path can never become a broken one.
const pkBucket = w => { const f = pkFold(w); if(!f) return null; const c = f[0]; return (c >= '0' && c <= '9') ? 'num' + c : c; };
const pkShardCache = new Map();
async function pkLoadShard(w){
  const b = pkBucket(w); if(!b) return;
  if(!pkShardCache.has(b)) pkShardCache.set(b, Promise.resolve(null));   // the split was measured and rejected: one packed file, no 404
  const m = await pkShardCache.get(b);
  if(m){ PK = PK || {}; for(const k in m) PK[k] = pkDecode(m[k]); PKL = Object.keys(PK); }
}
async function pkReady(tokens){
  if(PK) return PK;
  if(tokens && tokens.length){
    await Promise.all(tokens.map(pkLoadShard));
    if(PK && PKL.length) return PK;
  }
  if(!PK_BOOT) PK_BOOT = (async () => {
    const packed = await j('/data/pk_v.json').catch(() => null);
    if(packed){ const o = {}; for(const k in packed) o[k] = pkDecode(packed[k]); PK = Object.assign(PK || {}, o); PKL = Object.keys(PK); return PK; }
    const m = await pkP();
    PK = Object.assign(PK || {}, m || {}); PKL = Object.keys(PK); return PK;
  })().catch(() => ({}));
  return PK || {};
}
async function pkReadyBlocking(){
  if(PK) return PK;
  const packed = await j('/data/pk_v.json').catch(() => null);
  if(packed){
    PK = {};
    for(const k in packed) PK[k] = pkDecode(packed[k]);
    PKL = Object.keys(PK);
    return PK;
  }
  const m = await pkP();
  PK = m || {}; PKL = Object.keys(PK);
  return PK;
}
function pkIds(tok){
  if(!PK) return [];
  const f = pkFold(tok);
  if(f.length < 4) return [];
  if(PK[f]) return PK[f];
  // A spelling the shelf does not carry but the variant list does: answered before the letters are moved around.

  const out = [];
  for(const k of PKL){ if(k.length >= 4 && pkEd1(f,k)) out.push(...PK[k]); }
  return out;
}
let PKU = null;
function pkUnique(f){
  if(!PKU) PKU = new Map();
  if(PKU.has(f)) return PKU.get(f);
  let n = 0;
  for(const k of PKL){ if(k.length >= 4 && pkEd1(f,k)){ n++; if(n > 1) break; } }
  const v = n === 1;
  PKU.set(f, v);
  return v;
}
function pkEq(a,b){
  if(!PK) return false;
  const fa = pkFold(a), fb = pkFold(b);
  if(fa.length < 4 || fb.length < 4) return false;
  return fa === fb || pkEd1(fa,fb);
}
// A word glued to its number ("ود20", "فيفيمتونكس30") is split, then short fragments are
// joined back when the joined form is a word the catalogue knows ("انستام"+"ود" -> "انستامود").
function pkRepair(q){
  if(!PK) return q;
  const firstPass = [];
  for(const t of String(q||'').trim().split(/\s+/).filter(Boolean)){
    if(PK[pkFold(t)]){ firstPass.push(t); continue; }
    for(const part of t.replace(/([\u0621-\u064A])(\d)/g,'$1 $2').replace(/(\d)([\u0621-\u064A])/g,'$1 $2').split(/\s+/)) if(part) firstPass.push(part);
  }
  let toks = firstPass;
  {
    // A word glued to the brand ("اقراصفيمتونكس", "شرابرريفاموكس") is split when the left half is a form
    // word the shelf uses, or when the right half is a spelling the catalogue knows and no other spelling
    // is one slip away. A token the index already knows is never split.
    const pkFoldT = w => String(w||'')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و')
  .replace(/[چگ]/g,'ج').replace(/ق/g,'ك').replace(/ط/g,'ت').replace(/ث/g,'س').replace(/[ذظض]/g,'ز');
    const FORMS = ["اقراص","قرص","شراب","كبسولات","كبسوله","كبسول","كريم","قطره","قطرات","بخاخ","لبوس","تحاميل","اكياس","فيال","امبول","امبولات","مرهم","جل","نقط","فوار","سبراي"].map(pkFoldT);
    const split = [];
    for(const t of toks){
      let done = false;
      if(t.length > 5 && !PK[pkFold(t)]){
        for(let i=2;i<=t.length-2;i++){
          const head = pkFoldT(t.slice(0,i)), tail = t.slice(i);
          if((FORMS.includes(head) && PK[pkFold(tail)]) || (i>=3 && tail.length>=4 && PK[pkFold(tail)] && pkUnique(pkFold(tail)))){
            split.push(t.slice(0,i), tail); done = true; break;
          }
        }
      }
      if(!done) split.push(t);
    }
    toks = split;
  }
  const out = [];
  for(let i=0;i<toks.length;i++){
    const t = toks[i];
    const numeric = x => /^\d/.test(x) || /\d$/.test(x);
    if(i+1 < toks.length && t.length <= 4 && !numeric(t) && !numeric(toks[i+1]) && PK[pkFold(t+toks[i+1])]){ out.push(t+toks[i+1]); i++; continue; }
    if(i > 0 && t.length <= 4 && !numeric(t) && !numeric(out[out.length-1]) && PK[pkFold(out[out.length-1]+t)]){ out[out.length-1] += t; continue; }
    out.push(t);
  }
  return out.join(' ');
}


// The question, cut exactly the way the index was cut: one function for both sides.

// ── the spoken number ────────────────────────────────────────────────────────────────────────────
// A customer says «مية مل» and «سبعمية وخمسين مجم»; the shelf writes «100مل» and «750مجم». The words are
// summed the way an Egyptian says them (hundreds, then «و» and the rest) and put back on the unit that
// follows. «نص» and «ربع» are a half and a quarter - but only where a unit follows, because «نص» alone is a
// word about quantity, not a number.
const NUM_WORDS = {'مية':100,'ميتين':200,'تلتمية':300,'ربعمية':400,'خمسمية':500,'ستمية':600,'سبعمية':700,'تمنمية':800,'تسعمية':900,
  'عشرة':10,'حداشر':11,'اتناشر':12,'تلاتاشر':13,'اربعطاشر':14,'خمستاشر':15,'ستاشر':16,'سبعتاشر':17,'تمنتاشر':18,'تسعتاشر':19,
  'عشرين':20,'تلاتين':30,'اربعين':40,'خمسين':50,'ستين':60,'سبعين':70,'تمانين':80,'تسعين':90,
  'اتنين':2,'تلاتة':3,'اربع':4,'خمسة':5,'ستة':6,'سبعة':7,'تمانية':8,'تسعة':9,
  'الف':1000,'الفين':2000,'وعشرين':20,'وتلاتين':30,'وخمسين':50,'وستين':60,'خمسي':5,'تلت':3};
const HALF_WORDS = {'نص':0.5,'نصف':0.5,'ربع':0.25};
const NUM_FOLDED = (() => { const m = {}; for(const k in NUM_WORDS) m[tokFold(k)] = NUM_WORDS[k]; for(const k in HALF_WORDS) m[tokFold(k)] = HALF_WORDS[k]; return m; })();
const COUNTISH = /^(?:قرص|اقراص|كبسول|كبسوله|كبسولات|كيس|اكياس|امبول|امبولات|فيال|فيالات|شريط|شرائط|سرنجه|سرنجات|علبه|برطمان|زجاجه|حبه|حبات|لاصق|لصقات|لبوس|تحاميل|قطعه|شيت)$/u;
const unitish = w => !!w && (isUnitWord(w) || COUNTISH.test(w));
function spokenToDigits(tokens){
  if(!tokens || !tokens.length) return tokens;
  const val = (w, allowBare) => {
    if(NUM_FOLDED[w] !== undefined) return NUM_FOLDED[w];
    if(allowBare && w.length > 2 && w[0] === '\u0648' && NUM_FOLDED[w.slice(1)] !== undefined) return NUM_FOLDED[w.slice(1)];
    return undefined;
  };
  const out = [];
  let i = 0;
  while(i < tokens.length){
    // «مية في المية» is a hundred percent, and it is said that way
    if(val(tokens[i], false) === 100 && tokens[i+1] === 'في' && val(tokens[i+2], false) === 100){ out.push('100%'); i += 3; continue; }
    const v0 = val(tokens[i], false);
    if(v0 === undefined){ out.push(tokens[i]); i++; continue; }
    let sum = 0, j = i;
    while(j < tokens.length){
      const v = val(tokens[j], j > i);
      if(v === undefined) break;
      sum += v; j++;
    }
    if(sum > 0){
      const unit = tokens[j];
      const num = Number.isInteger(sum) ? String(sum) : String(sum);
      // a real unit is glued to its number («مية جم» is «100جم»); a counted name is not («تلاتين قرص» is
      // «30» and «قرص», the way the shelf writes it)
      if(unit && isUnitWord(unit)){ out.push(num + unit); i = j + 1; continue; }
      out.push(num); i = j; continue;
    }
    out.push(tokens[i]); i++;
  }
  return out;
}


// ── the words a transcriber gets wrong ───────────────────────────────────────────────────────────
// The list is built from what actually failed on the voice test, one alias per word that has a single clear
// neighbour in the catalogue. It is a separate file, loaded the first time a search runs and kept after that:
// 8,425 keys is 180KB, and the bundle itself must not grow by that.
let ALIAS = null, aliasP = null;
function aliasReady(){
  if(ALIAS) return Promise.resolve(ALIAS);
  if(!aliasP) aliasP = bootReady().then(b => { if(b && ALIAS) return ALIAS; return j('/data/aliases2.json').then(m => (ALIAS = m || {})).catch(() => (ALIAS = {})); });
  return aliasP;
}
// An alias is a guess the catalogue wrote down; a transposition of the customer's own letters is not a guess.
// «كافلير» is aliased to «كافليس» in the alias file, but «كالفير» is on the shelf with the very same letters.
const aliasTok = t => {
  if(!ALIAS || !ALIAS[t]) return t;
  if(PK && t.length >= 4 && !(PK[pkFold(t)] || []).length){
    for(let i = 0; i < t.length - 1; i++){
      if(t[i] === t[i+1]) continue;
      const sw = t.slice(0, i) + t[i+1] + t[i] + t.slice(i + 2);
      if((PK[pkFold(sw)] || []).length){ TRANS_USED = sw; return sw; }
    }
  }
  return ALIAS[t];
};

function typedTokens(q){
  const t = spokenToDigits(tokenize(q)).map(aliasTok);
  if(!t.length) return [];
  const keep = t.map(w => !FILLER.has(w));
  return keep.some(Boolean) ? t.filter((w,i)=>keep[i]) : t.slice(-1);
}
// The last resort for a word written in pieces: «في متونكس» is one brand, and «في» is only a filler word when
// nothing joins it, so here the joining happens before the filler words are dropped, and a word with its number
// on the end («نسي30») is joined to the word before it.
function rescueTokens(q){
  return joinTokens(tokenize(q), true);
}
function queryTokens(q){
  // Joined first, then the filler words are dropped: «في متونكس» is one brand written in two pieces, and «في»
  // is a filler word only when nothing joins it.
  const j = joinTokens(spokenToDigits(tokenize(q)).map(aliasTok), true);
  const t = j.length ? j : [];
  if(!t.length) return [];
  const keep = t.map(w => !FILLER.has(w));
  // Never remove the last word left: a question of «في» stays «في» instead of becoming nothing to search.
  return keep.some(Boolean) ? t.filter((w,i)=>keep[i]) : t.slice(-1);
}
const isNum = w => /^\d+(?:\.\d+)?$/.test(w);
// A word glued to its number, or two short words the shelf writes as one ("انستام"+"ود"), are joined when
// the catalogue knows the joined form. A number is never parted from its unit: that is the tokenizer's job
// and it has already been done.
function joinTokens(words, full){
  if(!PK || !words.length) return words;
  const hasNum = w => /[0-9]/.test(w);
  const out = [];
  for(let i=0;i<words.length;i++){
    const t = words[i], nxt = words[i+1];
    if(nxt && !hasNum(t)){
      // «فيمتونكس» typed as «في متونكس»: two short words the shelf writes as one
      // A word the catalogue already knows is never joined to its neighbour: a name asked as a question is made
      // of words the catalogue knows, and it must find itself. Only a word the catalogue does not carry is read
      // as a piece of the word beside it.
      const unknown = !PK[pkFold(nxt)];
      // The shelf writes «بروبوس» and the customer says «برو بوس»: the joined form wins when the shelf carries it.
      if(!hasNum(nxt) && t.length <= 4 && PK[pkFold(t+nxt)]){ out.push(t+nxt); i++; continue; }
      // «ترنسي 30» typed as «تر نسي30»: the word is joined and its number kept beside it
      const m = (full && unknown) ? /^(.*[^0-9.])([0-9]+)$/.exec(nxt) : null;
      if(m && t.length <= 6 && PK[pkFold(t+m[1])]){ out.push(t+m[1], m[2]); i++; continue; }
    }
    if(out.length && !hasNum(t) && !hasNum(out[out.length-1]) && t.length <= 4 && PK[pkFold(out[out.length-1]+t)]){ out[out.length-1] += t; continue; }
    out.push(t);
  }
  return out;
}
function pkExact(tok){
  if(!PK) return [];
  return PK[pkFold(tok)] || [];
}
// The spellings we wrote down ourselves, one per product. Only this list may produce a "did you mean".
// /data/aliases.json is the shelf's own spelling list: one row per (product, the name a customer calls it by). It is
// 3 KB, it is asked for once, and a build that does not ship it costs one 404 that is remembered.
const aliasesP = j('/data/aliases.json').then(a => Array.isArray(a) ? a : []).catch(() => []);
const norm = s => String(s||'').toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627')
  .replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647')
  .replace(/\u0624/g,'\u0648').replace(/\u0626/g,'\u064A')
  .replace(/[^\w\u0621-\u064A0-9]+/g,' ').trim();
// Letters do not have to match exactly. The owner's rule: «طبق القاعدة على الكتالوج كله في كل الأقسام».
// The same folding the Worker uses, so the shelf and the assistant agree: a leading ال is grammar, the long
// vowels ي و move, and the look-alike letters س ش ص and ض ت ط are folded together. It only proposes rows;
// nothing here decides that one product is another.
const loose = s => norm(s).split(' ')
  .map(w=>(w.length>3 && w.indexOf('ال')===0)?w.slice(2):w).join(' ')
  .replace(/[\u064A\u0648]/g,'')
  .replace(/[\u0634\u0635]/g,'\u0633')
  .replace(/[\u0636\u062A]/g,'\u0637');

// The query is cleaned before it is searched. Only the query: the index is built from the names and is
// never touched, so a product whose name carries one of these words is still reachable by it.
// Four steps, in this order - the same folding the index uses, punctuation off the ends of a word, a word
// written twice written once, then the words that say what the customer wants but not what they want.
// Two rules keep it from doing harm: the query is never emptied, and a two-letter filler word is never
// read as the start of a longer one.
let FILLER = new Set(['عايز','عاوز','عايزه','عاوزة','محتاج','محتاجه','ممكن','لو','سمحت','فضلك','من','ارسل','ارسلي','شرب','هات','اديني','عندكم','عندك','فيه','في','بليز','please','ابعت','ابعته','بتاع','بتاعة','بتاعي','دوا','دواء','علاج','حاجه','حاجة','اللي','انا','انت','هو','هي','ياريت','بقى','كمان','برضه','اسال','اسأل','سالت','على','علي','بكام','كام','يا','ريت','الله','يرحمك','سمحت','فضلك','عايزه','عاوزة','محتاجه','هات','هاتي','عندكم','بقى','كمان','برضه','بس','معلش','طب','طيب','دلوقتي','النهاردة','حاضر','تمام','شكرا']);

// One list for both readers: the bundle and the voice assistant strip the same words, and the list is built once at
// build time into data/stopwords.json. The literal below is the same 62 words, so a page that answers before the
// file lands behaves exactly as it did; when the file lands, it is the only source.
let NEXTQ = new Set(['اللي','أحسن','احسن','فيه','فيها','عندكم','ترشحلي','تنصحني','بيه']);
manifestP.then(() => bootReady().then(b => {
  const m = (b && b.stopwords) || null;
  if(m){ if(Array.isArray(m.filler) && m.filler.length) FILLER = new Set(m.filler); if(Array.isArray(m.nextQ) && m.nextQ.length) NEXTQ = new Set(m.nextQ); return; }
  return j('/data/stopwords.json').then(m2 => {
    if(m2 && Array.isArray(m2.filler) && m2.filler.length) FILLER = new Set(m2.filler);
    if(m2 && Array.isArray(m2.nextQ) && m2.nextQ.length) NEXTQ = new Set(m2.nextQ);
  }).catch(() => {});
}).catch(() => {}));// Off the ends of a word, never out of the middle of it: the point in 12.5 belongs to the number.
const EDGE_PUNCT = /^[.,!?;:،؛؟'"«»()\[\]{}\-–—_*\/\\|+=~`^%$#@&<>…]+|[.,!?;:،؛؟'"«»()\[\]{}\-–—_*\/\\|+=~`^%$#@&<>…]+$/g;
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
const foldWord = w => String(w||'').toLowerCase()
  .replace(ARABIC_DIGITS, d => String(d.charCodeAt(0) & 15))
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627')
  .replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647')
  .replace(/\u0624/g,'\u0648').replace(/\u0626/g,'\u064A');
// ONE tokenizer for the shelf index and for the question (Gemini's rule, 17 Dec 2026). The same function
// cuts a product name and cuts what the customer typed, so the two sides cannot drift apart.
// 1 fold the letters and the digits · 2 a number never parts from its unit («10جم» is one word, and a space
// between them is removed so a name and a question meet) · 3 «/» breaks a word only when both sides carry a
// number («10جم/100جم» -> two words) · 4 a bare unit after «/» is a compound unit and stays one word
// («6مجم/مل») · 5 «%» stays on its number («12%» is one word).
function tokFold(s){
  return String(s==null?'':s).toLowerCase()
    .replace(/[\u0660-\u0669]/g, function(d){ return String(d.charCodeAt(0) - 0x0660); })
    .replace(/[\u06F0-\u06F9]/g, function(d){ return String(d.charCodeAt(0) - 0x06F0); })
    .replace(/\u066A/g, '%')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A').replace(/\u0626/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0624/g, '\u0648');
}
// Every way the shelf writes a unit. A unit is read as a whole word: «مل» is not the «مل» inside «ملغ».
var TOK_UNIT = ['ميكروجرام','ميلليجرام','ملليجرام','مليجرام','ميلليمول','ميكرومول','مليمول','ميكرون','جرام','مجم','ملغ','ملجم','مكجم','ملل','مول','جم','غم','مج','مل','لتر','وحده','mcg','mg','ml','gm','kg','iu','g','l','%'];
var TOK_UNIT_SET = new Set(TOK_UNIT);
function isUnitWord(w){ return TOK_UNIT_SET.has(String(w==null?'':w)); }
// Everything that is not a letter, a digit, a point, a percent sign or a slash is a separator.
var TOK_SEP = /[^\p{L}\p{N}.%\/]+/gu;
function tokenize(text){
  // Arabic-Indic digits are the same digits: ٢٠ and 20 are one number, in the name and in the question alike.
  text = String(text == null ? '' : text).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  var raw = tokFold(text).replace(TOK_SEP, ' ').split(' ').filter(Boolean);
  var chunks = [];
  for(var i=0;i<raw.length;i++){
    var w = raw[i];
    if(w.indexOf('/') < 0){ chunks.push(w); continue; }
    var parts = w.split('/').filter(Boolean);
    if(parts.length < 2){ chunks.push(parts[0]||w); continue; }
    var cur = parts[0], curNum = /\d/.test(parts[0]);
    for(var k=1;k<parts.length;k++){
      var p = parts[k], pNum = /\d/.test(p);
      // rule 3: two numbers on the two sides are two words
      if(curNum && pNum){ chunks.push(cur); cur = p; continue; }
      // rule 4: a bare unit on the right is a compound unit, one word with its number
      if(curNum && isUnitWord(p)){ cur = cur + '/' + p; continue; }
      // neither side carries a number: it is one word either way, and it stays one word
      if(!curNum && !pNum){ cur = cur + '/' + p; continue; }
      chunks.push(cur); cur = p; curNum = pNum;
    }
    chunks.push(cur);
  }
  // rule 2 and rule 5: a number and its unit are one word, with no space between them
  var out = [];
  for(var j=0;j<chunks.length;j++){
    var c = chunks[j];
    if(/^\d+(?:\.\d+)?$/.test(c) && j+1 < chunks.length && isUnitWord(chunks[j+1])){ out.push(c + chunks[j+1]); j++; continue; }
    out.push(c);
  }
  return out;
}
// The form the shelf index carries: it is built with the point and the percent sign taken off. Only the
// lookup uses this - the token itself keeps them, so a question and a name still read the same.
function indexForm(t){ return String(t==null?'':t).replace(/[.%]/g, ''); }

function cleanQuery(q){
  const words = [];
  for(const raw of String(q||'').split(/\s+/)){
    const w = foldWord(raw).replace(EDGE_PUNCT,'');
    if(w && words[words.length-1] !== w) words.push(w);
  }
  if(!words.length) return '';
  const keep = words.map(w => !FILLER.has(w));
  // Never remove the last word left: a query of «في» stays «في» instead of becoming nothing to search.
  if(keep.some(Boolean)) return words.filter((w,i)=>keep[i]).join(' ');
  return words.slice(-1).join(' ');
}
// A two-letter word is never read as the start of a longer one: «في» must not reach «فيوسيدين». Only the
// filler words are held to this - a word the customer is still typing keeps its prefix, so the box answers
// on the second letter the way it always has.
// A prefix hit needs a real word in front of it: four letters at least (the owner's rule). Three letters is
// «رز» and «ملح», and the shelf is full of words that start with them.
const mayPrefix = t => t.length >= 4;
// A prefix hit must leave a suffix the language actually puts on a word: «صابون» is «صابونه» and «شامبو» is
// «شامبوهات», but «رز» is not «رزاز» and «ملح» is not «ملاحة». A word the shelf writes longer is the same word
// only when what is left over is an ending, never when it is the start of a different word.
const PREF_END = /^(ه|ات|ين|ون|يه|ها|هم|هن|ان|ي|تين|تان|يات|وات|هات)$/;

// The unit table: every way the shelf and the customer write a strength, and the one unit each of them is.
// «ملغ» is a milligram, and it is not «مل»: the tokenizer used to read the «مل» inside it as millilitres, so a
// 50 mg tablet was searched as a 50 ml one. A unit is read as a whole word, and every spelling of a unit is
// the same word - the shelf writes «ملغ» and the customer says «مجم», and they are asking for the same pack.
const UNIT_ALIAS = {
  'مجم':'مجم','ملجم':'مجم','ملغم':'مجم','ملغ':'مجم','مج':'مجم','مليجرام':'مجم','ملليجرام':'مجم','ميلليجرام':'مجم','mg':'مجم',
  'مل':'مل','ملل':'مل','ملي':'مل','ml':'مل',
  'جم':'جم','جرام':'جم','غم':'جم','g':'جم','gm':'جم',
  'مكجم':'مكجم','ميكروجرام':'مكجم','mcg':'مكجم',
};
const unitOf = w => UNIT_ALIAS[w] || '';
const UNIT_KEYS = Object.keys(UNIT_ALIAS);
// The strength a name or a question states: the number and the unit together, read with the table above.
// «50 ملغ» is 50 mg and never 50 ml, and «156 مجم/5 مل» states two strengths. A decimal keeps its point.
const UNIT_WORDS = UNIT_KEYS.slice().sort((a,b)=>b.length-a.length).join('|');
const STRENGTH_RE = new RegExp('(\\d+(?:[.,]\\d+)?)\\s*(' + UNIT_WORDS + ')(?![\\p{L}\\p{N}])', 'giu');
const AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
function strengths(text){
  const s = String(text||'').toLowerCase().replace(AR_DIGITS, d => String(d.charCodeAt(0) & 15)).replace(/[\u064B-\u065F\u0670]/g,'');
  const out = new Set();
  for(const m of s.matchAll(STRENGTH_RE)) out.add(unitOf(m[2]) + ':' + m[1].replace(',', '.'));
  return out;
}

const resp = (body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const img = u => { if(!u) return u; return (IMG_BASE && u.startsWith('/img/')) ? IMG_BASE+u : u; };
// Photos are served with a version tag. A phone that loaded a photo while the asset store was still answering
// 500 for it keeps that answer for the address it asked for; a different address is a different cache entry,
// so the tag is what makes a phone that was already open pick the working copy up.
const IMG_V = '?v=2';
const bust = u => (u && String(u).indexOf('/img/') === 0) ? u + IMG_V : u;
const fix = p => { const q=Object.assign({},p); q.image_url=bust(img(p.image_url)); q.image_fallback=bust(img(p.image_fallback)); return q; };

async function idxChar(mid, ch, fresh){
  const hex = ch.codePointAt(0).toString(16);
  try { return await j(`/data/idx/${mid}/${hex}.json`, fresh); } catch(e){ return null; }
}
// The same shelf index, merged across the shops: one file per letter instead of one per shop per letter. Six round
// trips for one letter became one. A letter that is not there falls back to the per-shop files.
const idxMergedCache = new Map();
async function idxMerged(ch, fresh){
  const hex = ch.codePointAt(0).toString(16);
  if(!idxMergedCache.has(hex)) idxMergedCache.set(hex, j(`/data/idx/${hex}.json`, fresh).catch(() => null));
  return idxMergedCache.get(hex);
}
// Every spelling of the same word the shelf index is built to carry. The shelf writes a strength twice - in
// Arabic letters («4مجم») and in Latin ones («4mg»), and it drops the point in the Latin form («05ml» for
// «0.5ml»). These are one word written twice, never a different word.
const UNIT_LATIN = {'مجم':['mg'],'ملغ':['mg'],'ملجم':['mg'],'مكجم':['mcg'],'مل':['ml'],'ملل':['ml'],'جم':['gm','g'],'جرام':['gm','g'],'غم':['gm','g'],'ميلليمول':['mmol'],'لتر':['l'],'وحده':['iu'],'mg':['mg'],'ml':['ml'],'g':['g'],'gm':['gm'],'mcg':['mcg'],'iu':['iu']};
function tokForms(tok){
  const out = [tok];
  const add = f => { if(f && out.indexOf(f) < 0) out.push(f); };
  const m = /^(\d+(?:\.\d+)?)(.+)$/.exec(tok);
  if(m && UNIT_LATIN[m[2]]) for(const L of UNIT_LATIN[m[2]]){ add(m[1].replace(/\./g,'') + L); add(m[1] + L); }
  return out;
}
// A number glued to its unit, cut in two. Used only when the shelf carries neither the glued word nor its
// Latin twin, because then the shelf wrote the two apart («312 مج» is «312» and «مج»).
// A word with its number on the end, cut in two.
function splitWordNum(tok){
  const m = /^(.*[^\d.])(\d+)$/.exec(tok);
  if(!m || m[1].length < 3) return null;
  return [m[1], m[2]];
}
function splitNumUnit(tok){
  const m = /^(\d+(?:\.\d+)?)([^\d].+)$/.exec(tok);
  if(!m || !unitOf(m[2])) return null;
  return [m[1], m[2]];
}

// ── two slips ─────────────────────────────────────────────────────────────────────────────────────
// One slip is the phonetic key above. Two slips is the last thing tried, and it is capped: a word that is
// still not found after two letters moved is a word the shelf does not have, and a capped list keeps the
// answer from turning into a guess.
function edLE(a, b, maxD){
  if(Math.abs(a.length - b.length) > maxD) return maxD + 1;
  let prev = [], cur = [];
  for(let j=0;j<=b.length;j++) prev[j] = j;
  for(let i=1;i<=a.length;i++){
    cur[0] = i; let best = cur[0];
    for(let j=1;j<=b.length;j++){
      const c = a[i-1] === b[j-1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j-1] + 1, prev[j-1] + c);
      if(cur[j] < best) best = cur[j];
    }
    if(best > maxD) return maxD + 1;
    const t = prev; prev = cur; cur = t;
  }
  return prev[b.length];
}
let PKB2 = null;
function pkNear2(tok){
  if(!PK) return [];
  const f = pkFold(tok);
  if(f.length < 5) return [];
  if(!PKB2){ PKB2 = new Map(); for(const k of PKL){ const b = k.length; if(!PKB2.has(b)) PKB2.set(b, []); PKB2.get(b).push(k); } }
  const out = [];
  for(let L = f.length - 2; L <= f.length + 2; L++){
    const arr = PKB2.get(L); if(!arr) continue;
    for(const k of arr){
      if(k.length < 4) continue;
      if(edLE(f, k, 2) <= 2){ out.push(k); if(out.length >= 40) return out; }
    }
  }
  return out;
}

let NEAR2_ON = false;
async function idsForToken(tok, fresh, mid, man){
  // A word that carries a number («4مجم», «500مل», «0.1%») is read from the catalogue's own key first: pk.json
  // is built from the names with this same tokenizer, so it says exactly which rows wrote that word. The shelf
  // index writes the same strength in several ways and leaves some of them out, so it is asked only after.
  if(/\d/.test(tok) && PK){
    const own = pkExact(tok);
    if(own.length) return new Set(own);
  }
  // A transposition is a certain repair, so it is tried before the shelf is asked by prefix: «كافلير» is
  // «كالفير» with two letters the other way round, and a prefix match must not answer first.
  if(PK && tok.length >= 4 && !(PK[pkFold(tok)] || []).length){
    for(let i = 0; i < tok.length - 1; i++){
      if(tok[i] === tok[i+1]) continue;
      const sw = tok.slice(0, i) + tok[i+1] + tok[i] + tok.slice(i + 2);
      const arr = PK[pkFold(sw)] || [];
      if(arr.length) return new Set(arr);
    }
  }
  const u = unitOf(tok);
  const forms = tokForms(tok);
  const exact = new Set(), pref = new Set();
  const chars = [];
  const addCh = c => { if(c && chars.indexOf(c) < 0) chars.push(c); };
  for(const f of forms) addCh(f[0]);
  if(u) for(const k of UNIT_KEYS) if(UNIT_ALIAS[k] === u) addCh(k[0]);
  // Every (merchant, letter) pair is one small file: they are asked for together, not one after another. Six round
  // trips in series was the slowest thing on the way to the first answer.
  const pairs = [];
  for(const m of man.merchants){
    if(mid && Number(m.id)!==Number(mid)) continue;
    for(const ch of chars) pairs.push([m.id, ch]);
  }
  let maps;
  if(!mid){
    const mm = await Promise.all(chars.map(ch => idxMerged(ch, fresh).catch(() => null)));
    if(mm.some(Boolean)){
      maps = [];
      for(const m of man.merchants){ if(mid && Number(m.id)!==Number(mid)) continue; for(let i = 0; i < chars.length; i++) maps.push(mm[i]); }
    } else maps = await Promise.all(pairs.map(([id, ch]) => idxChar(id, ch, fresh).catch(() => null)));
  } else maps = await Promise.all(pairs.map(([id, ch]) => idxChar(id, ch, fresh).catch(() => null)));
  for(let pi = 0; pi < pairs.length; pi++){
    {
      const mp = maps[pi];
      if(!mp) continue;
      // نفس الدوا بإملاء تاني: «بنادول» لازم تلاقي صفوف «بانادول».
      for(const v of alefForms(tok)){
        const arr = mp[v];
        if(arr) for(const id of arr) exact.add(id);
      }
      for(const k in mp){
        const ku = unitOf(k);
        let hit = false;
        for(const f of forms) if(k === f){ hit = true; break; }
        if(!hit && u && ku === u) hit = true;
        if(hit){ for(const id of mp[k]) exact.add(id); continue; }
        if(mayPrefix(tok) && !(ku && u && ku !== u)){
          for(const f of forms) if(k.startsWith(f) && PREF_END.test(k.slice(f.length))){ for(const id of mp[k]) pref.add(id); break; }
        }
      }
    }
  }
  const set = new Set([...exact, ...[...pref].filter(x=>!exact.has(x))]);
  if(set.size) return set;
  // the catalogue's own key for this word, cut by the same tokenizer the names were cut with
  for(const id of pkExact(tok)) set.add(id);
  if(set.size) return set;
  const split = splitNumUnit(tok);
  if(split){
    const a = await idsForToken(split[0], fresh, mid, man);
    if(a.size){
      const b = await idsForToken(split[1], fresh, mid, man);
      return new Set([...a].filter(x=>b.has(x)));
    }
  }
  // Two letters the other way round is one slip, not two: «كافلير» is «كالفير». The phonetic key does not see a
  // transposition, so the swap is tried on its own before the word is given up.
  if(!set.size && tok.length >= 4 && PK){
    for(let i = 0; i < tok.length - 1; i++){
      if(tok[i] === tok[i+1]) continue;
      const sw = tok.slice(0, i) + tok[i+1] + tok[i] + tok.slice(i + 2);
      const arr = PK[pkFold(sw)] || [];
      if(arr.length){ TRANS_USED = sw; for(const id of arr) set.add(id); break; }
    }
  }
  // Step 3: the word is not in the index as written - try its phonetic key
  for(const id of pkIds(tok)) set.add(id);
  // A number is never a spelling: «20» is not «200» with a letter missing. The phonetic repair is for words
  // the customer misheard, and applying it to a bare number turns the pack count into a strength.
  if(!set.size && NEAR2_ON && !/^\d+$/.test(tok)) for(const k of pkNear2(tok)) for(const id of (PK[k] || [])) set.add(id);
  return set;
}
let NUM_DROPPED = null;   // the number a question carried that the shelf never wrote down
async function searchIds(tokens, fresh, mid){
  const man = await manifestP;
  let acc = null;
  for(const tok of tokens){
    if(tok.length < 2 && tokens.some(x => x.length >= 2)) continue;   // no one-letter key exists in the index: it can only block
    const set = await idsForToken(tok, fresh, mid, man);
    // The shelf does not index every number («0.1%» and the «6» beside it are not keys at all). A number the
    // shelf never wrote down must not empty the answer: it is dropped, and the words decide.
    if(!set.size && /\d/.test(tok)){ NUM_DROPPED = tok; continue; }
    acc = acc===null ? set : new Set([...acc].filter(x=>set.has(x)));
    if(!acc.size) break;
  }
  return acc ? [...acc] : [];
}
const isAttrWord = t => FORM_WORD.test(t) || QTY_WORD.test(t) || !!unitOf(t) || /^\d+([.,]\d+)?$/.test(t) || /^\d/.test(t);
async function coverageIds(tokens, fresh, mid){
  const man = await manifestP;
  // Filler is dropped only when the shelf has never carried the word: a word the catalogue knows is a word the
  // customer may have meant.
  const toks = [];
  for(const t of tokens){
    if(t.length < 2 && tokens.some(x => x.length >= 2)) continue;
    if(FILLER.has(t) && !(PK && (PK[pkFold(t)] || []).length)) continue;
    toks.push(t);
  }
  if(!toks.length) return [];
  // minimum_should_match «3<75%»: three words or fewer, all of them; more than three, three quarters of them.
  const need = toks.length <= 3 ? toks.length : Math.ceil(toks.length * 0.75);
  const matched = new Map(), scored = new Map();
  for(const t of toks){
    const set = await idsForToken(t, fresh, mid, man);
    if(!set.size) continue;
    const arr = (PK && (PK[pkFold(t)] || []).length) ? PK[pkFold(t)].length : 0;
    const w = arr ? Math.min(Math.log(34685 / arr), 8) : 4;
    for(const id of set){ matched.set(id, (matched.get(id) || 0) + 1); scored.set(id, (scored.get(id) || 0) + w); }
  }
  if(!scored.size) return [];
  // A row has to carry at least one essential word - the brand, the product name, the ingredient. Attributes
  // (form, strength, size, pack) filter and weigh, they never stand in for the product itself.
  const ess = new Set();
  for(const t of toks){
    if(isAttrWord(t)) continue;
    const set = await idsForToken(t, fresh, mid, man);
    for(const id of set) ess.add(id);
  }
  if(ess.size) for(const id of [...matched.keys()]) if(!ess.has(id)) matched.delete(id);
  if(!matched.size) return [];
  let ids = [...matched.keys()].filter(id => matched.get(id) >= need);
  if(!ids.length){
    // relax only after the strict pass: the best coverage the shelf can offer, one word short at a time.
    let maxM = 0;
    for(const v of matched.values()) if(v > maxM) maxM = v;
    ids = [...matched.keys()].filter(id => matched.get(id) === maxM);
  }
  // A row that carries more of the question never ranks below a row that carries less, whatever the weights say.
  return ids.sort((a, b) => (matched.get(b) - matched.get(a)) || (scored.get(b) - scored.get(a)));
}
// The rows the search and the card need, in one file: 48,700 rows of six fields, one request instead of one per
// bucket. The bucket shards stay for the product page, which needs the whole row. A file that is missing or served
// as HTML falls back to the shards, so the fast path can never become a broken one.
let RROWS = null, RROWS_P = null;
const RFIELDS = ['name_ar','price_cents','image_url','category','unit','in_stock'];
// r.json ملف ٨.٥ ميجا: أول قراءة له في كل عزل بتكلّف ٥٠–١٣٠ مللي CPU (JSON.parse + ٤٨,٧٠٠ object)
// والحد ١٠ مللي. الشاردر p/<bucket>.json موجود وبيقرا ١-٣ bucket لكل طلب — نفس البيانات.
const USE_R_ROWS = false;
function rRowsReady(){
  if(!USE_R_ROWS) return Promise.resolve(null);
  if(!RROWS_P) RROWS_P = j('/data/r.json').then(m => {
    if(!m || typeof m !== 'object' || Array.isArray(m) || !Object.keys(m).length) { RROWS = null; return null; }
    const o = {};
    for(const id in m){ const a = m[id]; if(!a || !Array.isArray(a)) continue;
      o[id] = { id: Number(id), name_ar: a[0] || '', price_cents: a[1] || 0, image_url: a[2] || '',
                category: a[3] || '', unit: a[4] || '', in_stock: a[5] ? 1 : 0,
                name_en: a[6] || '', form: '', merchant_id: a[7] || 0, price: a[1] || 0 };
    }
    RROWS = Object.keys(o).length ? o : null;
    return RROWS;
  }).catch(() => (RROWS = null));
  return RROWS_P;
}
async function loadProds(ids, limit, fresh, full){
  const man = await manifestP; const NB = man.buckets;
  const take0 = ids.slice(0, limit);
  // A product page needs the whole row, not the six fields the list and the ranking read: it asks for the shard.
  const R = full ? null : await rRowsReady();
  if(R){
    return take0.map(i => R[String(i)]).filter(Boolean).map(p => {
      const n = String(p.name_ar || p.name || '');
      if(/[٠-٩]/.test(n)){ const fixed = n.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); return Object.assign({}, p, { name_ar: fixed, name: p.name_ar ? p.name : fixed }); }
      return p;
    });
  }
  const take = take0;
  const buckets = [...new Set(take.map(i=>i%NB))];
  const maps = await Promise.all(buckets.map(b=>j(`/data/p/${b}.json`, fresh).catch(() => j(`/data/p2/${b}.json`, fresh))));
  const all = Object.assign({}, ...maps);
  return take.map(i=>all[String(i)]).filter(Boolean).map(p => {
    const n = String(p.name_ar || p.name || '');
    if(/[٠-٩]/.test(n)){ const fixed = n.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); return Object.assign({}, p, { name_ar: fixed, name: p.name_ar ? p.name : fixed }); }
    return p;
  });
}
// A whole word equal to the query ranks first, then a word starting with it, then a
// match inside a word. Within a tier, the earlier the word the better, then the shorter name.
function rankFn(nq){
  const sc = s => {
    const w = s.split(' ');
    const i = w.findIndex(x=>x===nq); if(i>=0) return [0,i,s.length];
    const j = w.findIndex(x=>x.startsWith(nq)); if(j>=0) return [1,j,s.length];
    return [2,s.indexOf(nq),s.length];
  };
  return (a,b)=>{
    const A=sc(norm(a.name_ar||a.name)), B=sc(norm(b.name_ar||b.name));
    return A[0]-B[0] || A[1]-B[1] || A[2]-B[2];
  };
}
const CL_STAGE = 2;
// ────────────────────────────────────────────────────────────────────────────────────────────────
// The assistant's three steps, in the order the advisor set them (17 Dec 2026).
// CL_STAGE 1: the confirmation question · 2: the fields as a filter or a weight · 3: the ladder.
// ────────────────────────────────────────────────────────────────────────────────────────────────
const COUNT_WORD = /^(?:قرص|اقراص|كبسول|كبسوله|كبسولات|امبول|امبولات|فيال|فيالات|شريط|شرائط|سرنجه|سرنجات|كيس|اكياس|حبه|حبات|لاصق|لصقات|لبوس|تحاميل|زجاجه|علبه|شيت|ساشيه)$/u;
const SIZE_UNITS = ['جم','غم','مل','لتر','جرام'];
// The identity of a row, read from its own words with the same tokenizer the search uses.
function idFields(p){
  const nm = `${(p && (p.name_ar||p.name)) || ''} ${(p && p.unit) || ''}`;
  const toks = tokenize(nm);
  let form = '';
  for(const t of toks) if(FORM_WORD.test(t)){ form = t; break; }
  const str = strengths(nm);
  const size = new Set(), strength = new Set();
  for(const s of str){ (SIZE_UNITS.indexOf(s.split(':')[0]) >= 0 ? size : strength).add(s); }
  let pack = 0;
  for(let i=0;i<toks.length;i++){
    const t = toks[i];
    if(COUNT_WORD.test(t)){
      const prev = toks[i-1] || '';
      const m = /(\d+)$/.exec(prev);
      if(m){ pack = Number(m[1]); break; }
      continue;
    }
    const m = /^(\d+)(.+)$/.exec(t);
    if(m && COUNT_WORD.test(m[2])){ pack = Number(m[1]); break; }
  }
  return {form, strength, size, pack};
}
// What the customer wrote, in the same four fields.
function queryFields(cq){
  const toks = String(cq||'').split(' ').filter(Boolean);
  let form = '';
  for(const t of toks) if(FORM_WORD.test(t) && COUNT_WORD.test(t) === false){ form = t; break; }
  const str = strengths(cq);
  const size = new Set(), strength = new Set();
  for(const s of str){ (SIZE_UNITS.indexOf(s.split(':')[0]) >= 0 ? size : strength).add(s); }
  let pack = 0;
  for(let i=0;i<toks.length;i++){
    const t = toks[i];
    if(COUNT_WORD.test(t)){
      const prev = toks[i-1] || '';
      const m = /(\d+)$/.exec(prev);
      if(m){ pack = Number(m[1]); break; }
      continue;
    }
    const m = /^(\d+)(.+)$/.exec(t);
    if(m && COUNT_WORD.test(m[2])){ pack = Number(m[1]); break; }
  }
  return {form, strength, size, pack};
}
const numOf = s => Number(String(s).split(':')[1] || 0);
const sameUnit = (a, b) => String(a).split(':')[0] === String(b).split(':')[0];
// A size within half of the one asked for is the same shelf place, not a different product.
function nearSize(have, want){
  for(const w of want) for(const h of have){
    if(!sameUnit(h,w)) continue;
    const a = numOf(w), b = numOf(h);
    if(!a) continue;
    if(Math.abs(b-a) <= Math.max(a*0.5, 1)) return true;
  }
  return false;
}
// ── stage 2: the fields as a filter or a weight ─────────────────────────────────────────────────
// The rule: a hard filter only when the customer wrote the field, and never a filter we are not ready to
// answer with nothing. Form and strength are identity; size is a weight, and a filter only when written.
function stageFields(prods, qf, byId){
  if(CL_STAGE < 2 || !prods.length) return prods;
  if(qf.form){
    const keep = prods.filter(p => idFields(p).form === qf.form);
    if(keep.length) prods = keep;
  }
  if(qf.strength.size){
    const keep = prods.filter(p => { const f = idFields(p); return [...qf.strength].some(x=>f.strength.has(x)); });
    if(keep.length) prods = keep;
  }
  if(qf.size.size){
    const keep = prods.filter(p => { const f = idFields(p); return [...qf.size].some(x=>f.size.has(x)) || nearSize(f.size, qf.size); });
    if(keep.length) prods = keep;
  }
  // The weights 4 / 2 / 1: what the customer wrote and the row carries counts most, then the essential side
  // of the request, then the loose one. A stable pass: rows of the same weight keep the order they had.
  if(qf.form || qf.strength.size || qf.size.size || qf.pack){
    const w = new Map();
    for(const p of prods){
      const f = idFields(p); let s = 0;
      if(qf.form && f.form === qf.form) s += 4;
      if(qf.strength.size && [...qf.strength].some(x=>f.strength.has(x))) s += 4;
      if(qf.size.size && [...qf.size].some(x=>f.size.has(x))) s += 2;
      else if(qf.size.size && nearSize(f.size, qf.size)) s += 1;
      if(qf.pack && f.pack === qf.pack) s += 1;
      w.set(p, s);
    }
    prods = prods.slice().sort((a,b) => w.get(b) - w.get(a));
  }
  return prods;
}
// ── stage 1: the confirmation question ─────────────────────────────────────────────────────────
// One key match: show it. None: the ladder. Two or more: ask only when the difference is an identity field
// the customer did not write and both sides are on the shelf; a loose difference (a cheaper brand) is chosen
// and said, never asked.
function stageClarify(prods, qf, byId){
  if(CL_STAGE < 1 || prods.length < 2) return null;
  const top = prods.slice(0, 6).map(p => ({p, f: idFields(p)}));
  const first = top[0].f;
  const brand = nm => norm(nm||'').split(' ').filter(Boolean)[0] || '';
  const rows = [];
  for(const {p,f} of top){
    const diff = [];
    if(!qf.form && f.form && f.form !== first.form) diff.push('form');
    if(!qf.strength.size && f.strength.size && [...f.strength].join('+') !== [...first.strength].join('+')) diff.push('strength');
    if(diff.length && p.in_stock) rows.push({p, f, diff});
  }
  if(!rows.length) return null;
  // Two sides only, the same brand, the same form: that is the question worth asking.
  const b0 = brand(top[0].p.name_ar), b1 = brand(rows[0].p.name_ar);
  if(b0 !== b1) return {kind:'choose', chosen_id: top[0].p.id, reason:'brand'};
  const label = f => [...f.strength].map(x=>numOf(x)+unitAr(x)).join('+') || f.form || '';
  return {kind:'which', text:'تقصد ' + b0 + ' ' + label(first) + ' ولا ' + label(rows[0].f) + '؟',
    options: [{id: top[0].p.id, label: label(first)}, {id: rows[0].p.id, label: label(rows[0].f)}]};
}
const unitAr = s => { const u = String(s).split(':')[0]; return u==='مجم'?' مجم':u==='مل'?' مل':u==='جم'?' جم':u==='مكجم'?' مكجم':' ' + u; };
// The one line the order may not go out without: the name, the strength, the pack and the price.
function orderLine(p){
  if(!p) return '';
  const f = idFields(p);
  const str = [...f.strength].map(x=>numOf(x)+unitAr(x)).join(' ');
  const sz = [...f.size].map(x=>numOf(x)+unitAr(x)).join(' ');
  const pack = f.pack ? ' · ' + f.pack + ' ' + (p.unit || '') : '';
  const price = (p.price_cents ? (p.price_cents/100).toFixed(2) + ' ج.م' : 'السعر عند الطلب');
  return [p.name_ar || p.name, str, sz].filter(Boolean).join(' ') + pack + ' · ' + price;
}

// ── stage 3: the ladder ────────────────────────────────────────────────────────────────────────
// It only opens when the page cannot be filled (fewer than five rows), it closes at the first tier that
// fills it, and every row it adds says which tier it came from and what was loosened to reach it. The
// identity fields are never loosened: a strength the catalogue does not carry is "not available", not "close".
function ed(a, b, maxD){
  if(Math.abs(a.length-b.length) > maxD) return maxD+1;
  let prev = new Array(b.length+1), cur = new Array(b.length+1);
  for(let j=0;j<=b.length;j++) prev[j] = j;
  for(let i=1;i<=a.length;i++){
    cur[0] = i; let best = cur[0];
    for(let j=1;j<=b.length;j++){
      const cost = a[i-1] === b[j-1] ? 0 : 1;
      cur[j] = Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+cost);
      if(cur[j] < best) best = cur[j];
    }
    if(best > maxD) return maxD+1;
    const t = prev; prev = cur; cur = t;
  }
  return prev[b.length];
}
function pkNear(tok, maxD){
  if(!PK) return [];
  const f = pkFold(tok);
  if(f.length < 3) return [];
  const out = [];
  for(const k of PKL){ if(k.length < 3) continue; if(ed(f, k, maxD) <= maxD) out.push(k); }
  return out;
}
async function stageLadder(prods, ctx){
  const {q, tokens, qf, byId, fresh, mid} = ctx;
  const state = {products: prods, tiers: [], unavailable: null};
  if(CL_STAGE < 3 || prods.length >= 5) return state;
  const seen = new Set(prods.map(p => String(p.id)));
  const section = prods.length ? isDrugRow(prods[0], byId) : null;
  const okRow = p => {
    if(section !== null && isDrugRow(p, byId) !== section) return false;   // never «close to» across a section
    const f = idFields(p);
    if(qf.form && f.form && f.form !== qf.form) return false;              // identity is never loosened
    if(qf.strength.size && ![...qf.strength].some(x=>f.strength.has(x))) return false;
    return true;
  };
  const take = (rows, tier, loosened) => {
    let added = 0;
    for(const p of rows){
      if(prods.length >= 5) break;
      const id = String(p.id);
      if(seen.has(id) || !okRow(p)) continue;
      seen.add(id);
      const c = Object.assign({}, p);
      c.tier = tier; if(loosened) c.loosened = loosened;
      prods.push(c); added++;
    }
    if(added) state.tiers.push({tier, loosened: loosened||'', added});
    return prods.length >= 5;
  };
  // 2) one spelling slip, then two. Never three.
  const unknown = tokens.filter(t => /[^\d]/.test(t) && !pkExact(t).length && t.length >= 4);
  for(const tok of unknown){
    for(const d of [1,2]){
      const keys = pkNear(tok, d).filter(k => k !== pkFold(tok));
      if(!keys.length) continue;
      const idset = new Set();
      for(const k of keys) for(const id of (PK[k]||[])) idset.add(id);
      const rows = await loadProds([...idset].slice(0, 60), 60, fresh);
      const words = new Set(keys);
      const hit = rows.filter(p => tokenize(p.name_ar||p.name||'').some(t=>words.has(pkFold(t))));
      hit.sort(rankFn(pkFold(tok)));
      if(take(hit, 2, 'spelling:' + tok + '->' + keys.slice(0,2).join('/'))) return state;
    }
  }
  // 3) the adjectives are dropped, the product type stays: «كريم كروتاميتكس موضعي» -> «كولوديون» style words out
  const typeWords = tokens.filter(t => FORM_WORD.test(t));
  const content = tokens.filter(t => !FORM_WORD.test(t) && !/\d/.test(t) && t.length >= 3);
  if(content.length > 1){
    const keepTok = [content[0], ...typeWords];
    if(keepTok.length){
      const ids = await searchIds(keepTok, fresh, mid);
      const rows = (await loadProds(ids.slice(0, 60), 60, fresh)).filter(p => wholeDrugWords(p, keepTok, byId));
      rows.sort(rankFn(norm(keepTok.join(' '))));
      if(take(rows, 3, 'dropped:' + content.slice(1).join(','))) return state;
    }
  }
  // 4) the size is loosened by distance, never deleted
  if(qf.size.size && prods.length){
    const f0 = idFields(prods[0]);
    const want = [...qf.size][0];
    const brandTok = tokenize(prods[0].name_ar||'').filter(t=>!/\d/.test(t) && !FORM_WORD.test(t))[0];
    if(brandTok){
      const ids = new Set(pkExact(brandTok));
      const rows = (await loadProds([...ids].slice(0, 80), 80, fresh)).filter(p => {
        const f = idFields(p);
        if(f0.form && f.form !== f0.form) return false;
        if(!f.size.size) return false;
        return nearSize(f.size, qf.size);
      });
      rows.sort(rankFn(pkFold(brandTok)));
      if(take(rows, 4, 'size:' + want)) return state;
    }
  }
  // 5) the last thing, and it is capped: the folded letters the shelf already looks with.
  if(!prods.length && ctx.looseRows && ctx.looseRows.length){
    take(ctx.looseRows.slice(0, 5), 5, 'letters');
  }
  // A strength the catalogue does not carry is said plainly, never dressed as a neighbour.
  if(qf.strength.size && !prods.length) state.unavailable = {field:'strength', value:[...qf.strength].join('+')};
  return state;
}


// ── the answer, the way it is spoken ─────────────────────────────────────────────────────────────
// A preamble that says how many were found and what was understood, a short list of choices whose labels
// are told apart by ear, and a comparison that puts two or three rows in the same fields in the same order.
const unitOfField = s => String(s).split(':')[0];
const valOfField = s => String(s).split(':')[1];
function understoodText(qf){
  const parts = [];
  if(qf.form) parts.push(qf.form);
  if(qf.strength.size) parts.push([...qf.strength].map(x=>valOfField(x) + unitAr(x)).join('+'));
  if(qf.size.size) parts.push([...qf.size].map(x=>valOfField(x) + unitAr(x)).join('+'));
  if(qf.pack) parts.push(qf.pack + ' وحدة');
  return parts.join(' ');
}
function sayText(prods, qf, lad){
  const n = prods.length;
  const what = understoodText(qf);
  if(!n) return 'مفيش حاجة مطابقة' + (what ? ' لـ' + what : '') + '.';
  if(lad && lad.tiers && lad.tiers.length){
    const l = lad.tiers[0];
    return 'مفيش مطابق بالظبط' + (what ? ' لـ' + what : '') + '، دي أقرب ' + n + ' (' + l.loosened + ').';
  }
  if(n === 1) return 'لقيت واحد' + (what ? ': ' + what : '') + '.';
  return 'لقيت ' + n + (what ? ' على ' + what : '') + '.';
}
// Labels are told apart by ear: two rows whose labels read the same get the field that separates them.
function choicesOf(prods, max){
  const out = [], seen = new Set();
  for(const p of prods){
    if(out.length >= max) break;
    const f = idFields(p);
    const nm = String(p.name_ar || p.name || '');
    const ntok = tokenize(nm);
    const has = v => ntok.some(t => t.indexOf(String(v)) === 0);
    const label = [nm];
    const str = [...f.strength].map(x=>valOfField(x) + unitAr(x)).join(' ');
    if(str && !has(valOfField([...f.strength][0]))) label.push(str);
    if(f.pack && !has(f.pack)) label.push(f.pack + ' ' + (COUNT_WORD.test((p.unit||'').split(' ')[0]) ? (p.unit||'').split(' ')[0] : ''));
    let text = label.join(' · ');
    if(seen.has(text)){
      const sz = [...f.size].map(x=>valOfField(x) + unitAr(x)).join(' ');
      text = text + (sz ? ' · ' + sz : ' · ' + p.id);
    }
    if(seen.has(text)) continue;
    seen.add(text);
    out.push({id: p.id, label: text, price: p.price_cents ? (p.price_cents/100).toFixed(2) : null, in_stock: !!p.in_stock});
  }
  return out;
}
// The comparison: two or three rows, the same fields, the same order - not a paragraph about each one.
function compareTable(prods, max){
  const rows = prods.slice(0, max || 3);
  if(rows.length < 2) return null;
  const FIELDS = ['الاسم','التركيز','الحجم','العبوة','الشكل','السعر','المتوفر'];
  const cell = (p, f) => {
    const x = idFields(p);
    if(f === 'الاسم') return p.name_ar || p.name || '';
    if(f === 'التركيز') return [...x.strength].map(v=>valOfField(v) + unitAr(v)).join('+');
    if(f === 'الحجم') return [...x.size].map(v=>valOfField(v) + unitAr(v)).join('+');
    if(f === 'العبوة') return x.pack ? x.pack + ' ' + (p.unit || '') : '';
    if(f === 'الشكل') return x.form || '';
    if(f === 'السعر') return p.price_cents ? (p.price_cents/100).toFixed(2) + ' ج.م' : 'عند الطلب';
    return p.in_stock ? 'متوفر' : 'خلصان';
  };
  return {fields: FIELDS, rows: rows.map(p => FIELDS.map(f => cell(p, f)))};
}

// One sentence can hold the whole order: «عايز لبن وعيش وبيض وحاجة للصداع». Each part is a request of its own -
// a product stays a product search and a purpose takes the purpose path - and the answers are put back in the
// order the customer said them, without duplicates.
const SPLIT_RE = /\s*(?:,|،|\s+و(?=\S)|\s+وكمان\s+|\s+بعدين\s+|\s+مع\s+)\s*/;
// A quantity belongs to the item after it: «٣ علب تونة» is three tuna, not a tuna with a 3 in it.
const UNITS = ['علب','علبة','علبه','كيس','اكياس','أكياس','كرتونة','كرتونه','كيلو','كجم','عبوة','عبوه','باكو','برطمان','لتر','متر','جرام','جم','شريط','شرايط','شرائط','امبول','فيال','قطرة','زجاجة'];
const QTY_W = {'نص':0.5,'ربع':0.25,'علبتين':2,'كيسين':2,'كرتونتين':2,'شريطين':2,'كيلوين':2,'اتنين':2,'تنين':2,'تلاته':3,'تلات':3,'اربعه':4,'خمسه':5,'عشره':10};
function readQty(part){
  const t = String(part || '').trim().replace(/^(عايز|عاوز|محتاج|هاتلي|أديني|اديني|لو سمحت|ممكن|وريني)\s+/, '');
  const toks = t.split(/\s+/);
  if(toks.length < 2) return { qty: 1, text: t };
  const w0 = toks[0];
  const num = Number(String(w0).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(',', '.'));
  let q = 0;
  if(num > 0) q = num; else if(QTY_W[w0]) q = QTY_W[w0];
  if(!q) return { qty: 1, text: t };
  const rest = UNITS.indexOf(toks[1]) >= 0 ? toks.slice(2) : toks.slice(1);
  if(!rest.length) return { qty: 1, text: t };
  return { qty: q, text: rest.join(' ') };
}
function splitRequest(q){
  const t = String(q || '').trim();
  if(!t) return [t];
  const parts = t.split(SPLIT_RE).map(x => x.trim()).filter(x => x.length >= 2);
  const wantsPurpose = /حاج/.test(t);
  const allQty = parts.length >= 2 && parts.every(p => { const w = p.replace(/^(عايز|عاوز|محتاج|هاتلي|أديني|اديني|لو سمحت)\s+/, '').split(/\s+/)[0]; return /^[٠-٩0-9]/.test(w) || QTY_W[w]; });
  return ((parts.length >= 3 && wantsPurpose) || allQty) ? parts.slice(0, 4) : [t];
}
// A courtesy phrase is manners, not a shelf: «استأذنك في حاجة، محتاج سكانلوكس» asks about سكانلوكس, and the word
// «حاجة» inside the manners must not send the question down the purpose path. The phrases are cut before anything
// reads the question, so the plain search answers with the product the customer named.
let LAST_RAW = '';   // the question as the customer typed it, before any courtesy strip
const COURTESY = [
  /^\s*استأذنك\s+في\s+حاج(ه|ة)\s*[،,]?\s*/,
  /^\s*معلش\s+تعبتك\s*[،,]?\s*/,
  /\s*ومعايا\s+كام\s+حاج(ه|ة)(\s+كمان)?\s*$/,
  /^\s*لو\s+تكرمت\s+يا\s+فندم\s*/,
];
function stripCourtesy(q){
  let s = String(q || '');
  for(const re of COURTESY) s = s.replace(re, ' ');
  // Question words only - no request verbs and no «حاجة»: «إيه أحسن كريم» asks about a cream, «حاجة تنيمني» asks
  // for a purpose, and those two must not be handled the same way.
  // «ايه» is a question word only at the head of the question or right before another question word.
  // «اديني ايه سي سي ميتين مجم» is the brand ACC, and stripping it there answers with another drug.
  const _qw = s.split(/\s+/).filter(Boolean);
  const _nextQ = NEXTQ;
  // It stays only when a word follows it that is not itself a question word: that is a brand, not a question.
  s = _qw.filter((t, i) => !(/^(إيه|ايه|إية)$/.test(t) && !(i > 0 && _qw[i + 1] && !_nextQ.has(_qw[i + 1])))).join(' ');
  s = s.replace(/(^|\s)(اللي|عندكم|فيه|فيها|أحسن|احسن|ترشحلي|رشحلي|تنصحني|تنصحيني|بيه|حاجات)(?=\s|$)/g, ' ');
  // A request word is not a word of the question: «عايز سكر» asks for sugar, and searching «عايز» itself answers with
  // «جايز غسول» - a word two letters away - and cuts fifty sugars down to three. «محتاج» finds «محواج».
  s = s.replace(/(^|\s)(عايز|عاوز|عايزه|عاوزة|محتاج|محتاجه|محتاجين|اريد|أريد|ممكن|ياريت|بليز|please|هات|هاتي|اديني|ابعت|ارسلي)(?=\s|$)/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  // A question that is nothing but politeness names nothing either: «لو سمحت» · «ممكن لو تكرمت» · «يا باشا».
  // Courtesy words that were never in a pattern still leave a question with no subject in it.
  {
    const _PURE = new Set(['لو','سمحت','من','فضلك','ممكن','ياريت','بليز','please','معلش','طب','طيب','بقى','كمان','برضه','بس','شكرا','حاضر','تمام','دلوقتي','النهاردة','يا','باشا','عايز','عاوز','عايزه','عاوزة','محتاج','محتاجه','هات','هاتي','اديني','أديني','ابعت','ارسلي','استاذنك','استأذنك','تعبتك','كنت','تقدر','ينفع','هستلمه']);   // «دوا» is not politeness: it is a word for medicine, and a question made of it keeps its search.
    const _left = s.split(/\s+/).filter(Boolean);
    if(_left.length && _left.every(w => _PURE.has(w))) s = '';
  }
  // A question that was nothing but courtesy and question words comes back empty, and the caller says so: falling
  // back to the original text here is what turned «ايه اللي عندكم بيه» into a chicken pie.
  return s;
}

// كل مسار بيرد على العميل بيعدّي على الحاجز الطبي. البحث هنا جوه المتصفح، فالحاجز اللي في
// /live/search عمره ما بيتنادى منه — البوابة دي بتسأل /live/gate بقرار واحد وبس (مفيش منتجات).
let GATE_CACHE = new Map();
async function gateCheck(raw){
  const said = String(raw || '').trim().slice(0, 200);
  if (!said) return null;
  if (GATE_CACHE.has(said)) return GATE_CACHE.get(said);
  let out = null;
  try {
    const r = await fetch(API_BASE + '/live/gate?raw=' + encodeURIComponent(said), { method: 'GET' });
    const j = await r.json();
    out = (j && j.escalate) ? { escalate: true, say: j.say || 'الحالة دي محتاجة دكتور. استشير دكتور قبل أي دوا.', sid: j.sid || null } : null;
  } catch (e) { return { unknown: true }; }   // مش بنكاشي التعذّر: أول ما الشبكة ترجع، الجملة تتسأل تاني
  if (GATE_CACHE.size > 200) GATE_CACHE.clear();
  GATE_CACHE.set(said, out);
  return out;
}

async function doSearch(qRaw, mid){
  // قبل أي مطابقة: الحالة الخطرة بترد «استشير دكتور» بصفر اقتراحات، مهما كان الفهرس قريب.
  const _gate = await gateCheck(qRaw);
  if (_gate && _gate.escalate) return {products: [], escalate: true, note: _gate.say, found: 0, gate_sid: _gate.sid};
  const _out = await doSearchInner(qRaw, mid);
  // الحاجز مش راجع (شبكة واقعة): البحث بيكمل، بس من غير صفوف أدوية. الافتراضي آمن، مش مفتوح.
  if (_gate && _gate.unknown && _out && (_out.products || []).length) {
    const _keep = _out.products.filter(p => !/أدوية|ادويه|دواء/.test(String((p && p.category) || '')));
    if (_keep.length !== _out.products.length) { _out.products = _keep; _out.found = _keep.length; _out.gate_unknown = true; }
  }
  return _out;
}

async function doSearchInner(qRaw, mid){
  LAST_RAW = String(qRaw || '');
  const q = stripCourtesy(qRaw);
  // A shape is not a product: «بخاخ» alone asks which spray, it does not ask for a hundred and thirteen of them. The
  // page answers with the question the customer still has to answer.
  {
    const _t = tokenize(String(q || ''));
    if(_t.length && _t.every(t => isShape(t) || /^(و|يا|من|في|علي|على)$/.test(t))){
      // A shape on its own is a shelf and a question, never an empty screen: «بخاخ» shows the sprays that are on
      // the shelf and asks above them which one. The customer asked for something that exists, and «مفيش» is only
      // for what is really not there. The owner's rule: the page always shows something he can tap.
      const _qq = _t[0] + ' لإيه؟';
      let _ids = [];
      try { _ids = await searchIds(_t.filter(t => isShape(t)), false, mid); } catch(e) { _ids = []; }
      const _rows = _ids && _ids.length ? await loadProds(_ids.slice(0, 40), 40, false) : [];
      return {products: _rows, note: _qq, clarify: {question: _qq, kind: 'shape'}, found: _rows.length};
    }
  }
  // A question made only of courtesy and question words names nothing: «ايه اللي عندكم بيه» is not a request for
  // chicken pie. An empty question gets an empty page and says so, never a row picked at random.
  if(!String(q || '').trim() && String(qRaw || '').trim()){
    return {products: [], empty_question: true, note: 'السؤال مفيهوش اسم منتج', found: 0};
  }
  const parts = splitRequest(q);
  if(parts.length > 1){
    // A sentence is only split when it does not answer as one request: a product question that already found its
    // rows is never taken apart.
    try{
      const whole = await searchOnce(q, false, mid);
      if(whole && (whole.products || []).length >= 4) return whole;
    }catch(_){}

    const answers = [];
    const missed = [];
    for(const part of parts){
      try{
        const pq = readQty(part);
        const r = await searchOnce(pq.text, false, mid);
        const rows = (r.products || []).slice(0, 3).map(p => (pq.qty !== 1 ? Object.assign({}, p, { qty: pq.qty }) : p));
        if(rows.length) answers.push(...rows); else missed.push(pq.text);
      }catch(_){ missed.push(part); }
    }
    if(answers.length){
      const seen = new Set(), out = [];
      for(const p of answers){ const k = String(p.id); if(seen.has(k)) continue; seen.add(k); out.push(p); }
      const r = { products: out.slice(0, 12), stores: [], parts: parts.length, soft: false };
      if(missed.length) r.missing_parts = missed;
      return r;
    }
  }
  // Search answers or it says nothing was found - it never hands the screen an error. A shard that will not
  // load is asked for once more past every cache, and if it still will not come, the answer is an empty list
  // rather than a failure the customer has to read.
  // «٣ علب تونة» and «شريطين بنادول» are one item with a quantity, not a compound sentence: the quantity is read off
  // the whole question and carried on every row it answers with.
  try {
    const one = readQty(q);
    const r = await searchOnce(q, false, mid);
    if(one.qty !== 1 && r && (r.products || []).length && one.text && one.text !== String(q || '').trim()){
      const alt = await searchOnce(one.text, false, mid).catch(() => null);
      if(alt && (alt.products || []).length){
        const rows = alt.products.map(p => Object.assign({}, p, { qty: one.qty }));
        return Object.assign({}, alt, { products: rows });
      }
    }
    return r;
  }
  catch(e) {
    try { return await searchOnce(q, true, mid); } catch(_) { return { products: [], stores: [], soft: true }; }
  }
}
// The rows are 14.75 MB raw and about 1.5 MB on the wire, and every search today pays for the six buckets its
// candidates land in. They are pulled once, in the background, the moment the first search runs: after that every
// search reads from memory.
let PREFETCHED = false;
async function prefetchRows(){
  if(PREFETCHED) return; PREFETCHED = true;
  try{
    const man = await manifestP; const NB = man.buckets;
    for(let b = 0; b < NB; b++){ await j('/data/p/' + b + '.json').catch(() => null); }
  }catch(_){}
}
let out_purpose = null, out_purpose_note = null;
// One gate for the whole session. Every table the search reads - the key index, the seven boot tables, the row
// file, the aliases - is behind this promise, and every search waits on it before it reads anything. Without it a
// search that starts while the tables are still landing answers from what has arrived so far: «شاي بدون سكر»
// came back with three rows instead of twenty-six on a fresh phone, and looked like a small catalogue rather than
// a slow one. The promise is kept for the session, so only the first search waits.
let READY_P = null;
function readyAll(){
  if(!READY_P) READY_P = (async () => {
    try{
      await manifestP;
      await bootReady();
      await Promise.all([
        aliasReady().catch(() => {}),
        rRowsReady().catch(() => {}),
        pkReady(null).catch(() => {})
      ]);
      // pkReady hands back whatever is loaded and starts the packed index in the background; the gate has to wait
      // for that file itself, or the first search of a session runs with no key index at all.
      if(PK_BOOT) await PK_BOOT.catch(() => {});
    }catch(_){}
  })();
  return READY_P;
}
async function searchOnce(q, fresh, mid){
  await readyAll();
  const man = await manifestP;
  // No prefetch: loadProds already asks only for the shards the answer lives in (id % buckets), so fetching all 24
  // up front was 2.8 MB before the first word of an answer.
  await pkReady(tokenize(String(q || '')));
  await aliasReady();
  const qTyped = q;                       // the words as they arrived, before any repair
  TRANS_USED = null;
  // Every module-level word a search writes is cleared here, at the start of the search, never left for the next one:
  // a number dropped for one question is not dropped for the next, and a purpose shelf found for one is not the
  // answer to another. This is the same class of bug as INTENT staying null: state that outlives the question.
  NUM_DROPPED = null;
  VAR_IDS = null; VAR_BRAND = null;
  out_purpose = null;
  out_purpose_note = null;
  const QTY = qtyStrip(q);
  // ONE tokenizer for the shelf and the question: the words are cut the way the index was cut, so a name
  // asked as a question finds its own row.
  // A negation names what the customer does NOT want: «عايز شاي بدون سكر» is not a question about sugar, and the
  // negated word is neither a search term nor a filter on its own. Read before the tokenizer, so it never becomes one.
  const NEGATED = (() => {
    const out = [];
    const re = /(?:بدون|من\s+غير|خالي\s+من|خالى\s+من|مافيش|من\s+دون|مش\s+عايز)\s+([^\s،,.!؟]+)/g;
    let m;
    // Only a word the shelf actually carries can be negated: «فستان نسائي بدون أكمام» negates nothing, and «بدون»
    // there is part of the product's own name. «بدون سكر» negates sugar, because the shelf carries sugar.
    // A word with «ال» after «بدون» names a particular thing, not a quality of what is wanted: «بدون الجديد» is not
    // «بدون سكر». Only the bare word negates.
    while((m = re.exec(String(q || '')))){ const w = String(m[1] || '').trim(); if(!w || /^(ال|بال|لل)/.test(w)) continue; const f = pkFold(w.replace(/^(لل|بال|ال|ل|ب)/, '')); if(f && PK && (PK[f] || []).length) out.push(w); }
    return out;
  })();
  let negNote = null;   // per question, never carried to the next one
  let tokens = joinTokens(queryTokens(q));
  const qAll = tokens.slice();   // the words as typed, before any path drops one: the near flag is judged on these
  // A purpose word is never repaired away. «تنيمني» reads like the brand «يمني» to any speller, and «حاجة تنيمني»
  // then answers with coffee. If a word of the question is a purpose the data knows, it stays exactly as asked.
  const _purposeKeep = (() => { if(!INTENT) return null; for(const w0 of String(qTyped||'').split(/[\s،,.!؟]+/)){ const k0 = pkFold(String(w0).replace(/^(لل|بال|ال|ل|ب)/,'')); // A word the negation removed is not put back: «شاي بدون سكر» is not a sugar question, whatever INTENT says.
    if(k0 && INTENT[k0] && !NEGATED.some(w => pkFold(String(w).replace(/^(لل|بال|ال|ل|ب)/, '')) === k0)) return { raw: w0, key: k0 }; } return null; })();
  if(NEGATED.length) tokens = tokens.filter(t => !/^(بدون|خالي|خالى|مافيش|غير|من|دون)$/.test(t) && !NEGATED.some(w => { const f = pkFold(String(w).replace(/^(لل|بال|ال|ل|ب)/, '')); return f && (t === f || t.indexOf(f) === 0 || f.indexOf(t) === 0); }));
  if(_purposeKeep && !tokens.some(t => pkFold(String(t).replace(/^(لل|بال|ال|ل|ب)/,'')) === _purposeKeep.key)) tokens = [...tokens, _purposeKeep.raw];
  let cq = tokens.join(' ');
  // A number the question carried that did not survive into the words («20 لبوس», «60 لبوس») was dropped on the
  // way in. The rows under it are a near answer and have to say so - they are never hidden.
  const digitsInQ = (String(qTyped).match(/\d+(?:\.\d+)?/g) || []);
  if(digitsInQ.length && !tokens.some(t => /\d/.test(t))) NUM_DROPPED = digitsInQ[0];
  const stores = man.merchants.filter(m=>norm(m.name).includes(cq) || norm(m.sector_ar||'').includes(cq));
  if(!tokens.length) return {products:[],stores};
  // Step 4: the words are not a gate. A row that carries the brand and the strength is the row, even when the
  // sentence around them is «أنا عايز بعد إذنك» - the extra words add weight, they never block. Retrieval is by
  // coverage: every row scores the sum of the IDF of the words it carries, and at least one essential word
  // (brand, product name, ingredient) has to be carried. Attributes (form, strength, size, pack) add weight.
  // The strict match is the spine: a row that carries every word keeps its place at the top. Coverage is what
  // comes after it - the rows that carry most of the question, so a sentence with an extra word still lands.
  let ids = await searchIds(tokens, fresh, mid);
  // The customer's word and the shelf's word are not always the same word: «رز» is «أرز» and «فراخ» is «دواجن».
  // The shelf's word is added, never substituted - a question that already answered is left alone.
  if(ids.length < 3){
    try{
      const SYN0 = await j('/data/synonyms.json').catch(() => null);
      if(SYN0){
        const mapped = tokens.map(t => SYN0[t] || SYN0[String(t).replace(/^ال/, '')] || t);
        if(mapped.join(' ') !== tokens.join(' ')){
          const alt0 = await searchIds(mapped, fresh, mid);
          if(alt0.length > ids.length){
            const have = new Set(ids.map(String));
            for(const id of alt0) if(!have.has(String(id))){ ids.push(id); have.add(String(id)); }
          }
        }
      }
    }catch(_){}
  }
  // Coverage fills the page, it does not rewrite it: when the strict match already has rows, they keep their
  // order and the partial rows come after them; when it has nothing, coverage is the answer.
  if(!ids.length){
    const cov = await coverageIds(tokens, fresh, mid);
    if(cov.length){
      const have = new Set(ids.map(String));
      for(const id of cov) if(!have.has(String(id))){ ids.push(id); have.add(String(id)); }
    }
  }
  // The repair can join or split a word the index already carries as written ("بي دي اف" is three words,
  // not "بيدي"). When the repaired words find nothing, the words as typed are asked for once.
  if(!ids.length){
    const raw = typedTokens(qTyped);
    if(raw.length && raw.join(' ') !== tokens.join(' ')){
      const alt = await searchIds(raw, fresh, mid);
      if(alt.length){ ids = alt; tokens = raw; cq = tokens.join(' '); }   // the words as typed found rows
    }
  }
  // The old repair, kept as a last resort: a word glued to its number ("فيمتونكس3", "اقراصفيمتونك") is cut
  // the way the shelf may have written it, and the words as the shelf writes them are asked for once. It only
  // runs when the words cut by the tokenizer found nothing at all, so it can never take over a good answer.
  if(!ids.length){
    const legacy = norm(cleanQuery(pkRepair(qTyped))).split(' ').filter(t=>t.length>=1);
    if(legacy.length && legacy.join(' ') !== tokens.join(' ')){
      const alt = await searchIds(legacy, fresh, mid);
      if(alt.length){ ids = alt; tokens = legacy; cq = tokens.join(' '); }
    }
  }
  // A compound unit ("6مجم/مل") is one word here, and the shelf index carries its two halves. Nothing found
  // with the whole word: ask again with the halves.
  if(!ids.length && tokens.some(t=>t.indexOf('/') >= 0)){
    const parts = [];
    for(const t of tokens){ if(t.indexOf('/') >= 0){ for(const p of t.split('/')) if(p) parts.push(p); } else parts.push(t); }
    const alt = await searchIds(parts, fresh, mid);
    if(alt.length){ ids = alt; tokens = parts; cq = tokens.join(' '); }
  }
  // المطابقة التقريبية (مسافة حرفين) اتشالت من مسار الصفوف: «قمبص» مش «قميص»، و«عوب» مش «عوف».
  // كلمة مش موجودة بترجع صفر صفوف، والاقتراح «تقصد؟» بيفضل شغال من قائمة التصحيح — اقتراح بيتقري،
  // مش صف بيتعرض. NEAR2_ON/PKNear2 اتسابوا للاقتراح بس.
  // The fifteen forms and the shelf index answer the same question together, not one after the other:
  // a row that carries every word in one of its forms is as good a match as a row that carries them in
  // its name, and both go into the same candidate list for the ranker to order.
  let fromForms = false, nearDrop = null, out_no_brand = null, out_shape = '', out_correction = null, out_alt = null, out_question = null, out_twin = null, out_families = null, out_strength_note = null;
  // One word the shelf does not carry ends the search. The words it does carry answer instead, and the answer
  // is shown as «أقرب حاجة لـ...» - a near answer the customer can see, never a silent wrong one.
  if(!ids.length && tokens.length > 1){
    const man0 = await manifestP;
    const core = [], gone = [];
    for(const t of tokens){
      const set = await idsForToken(t, fresh, mid, man0);
      if(set.size) core.push(t); else gone.push(t);
    }
    if(core.length && gone.length){
      // A list of shapes alone is never the answer: when every word left is a shape, the brand we do not carry
      // is the whole question, and the correction below answers it or the page says we do not have it.
      const coreHasWord = core.some(t => !isShape(t) && !/^\d+$/.test(t) && t.length >= 2);
      const alt = coreHasWord ? await searchIds(core, fresh, mid) : [];
      if(alt.length){ ids = alt.slice(0, 40); tokens = core; cq = core.join(' '); nearDrop = gone; }
    }
  }
  // The fallback scores the words the shelf carries. A shape word («بخاخ») is a filter, never the question: when
  // the only words left are shapes and the brand the customer said is not in the shelf at all, the fallback does
  // not answer. It says «مفيش [البراند] عندنا دلوقتي» instead of a shelf of sprays.
  // This runs whatever the index already found: a word the shelf does not carry is the question even when the
  // fold pass has put rows on the page, because those rows are a different brand wearing the same letters.
  if(PK && tokens.length){
    const shape = tokens.filter(t => isShape(t));
    const cond = tokens.filter(t => !isShape(t) && !/^\d+$/.test(t) && t.length >= 3);
    let lost = cond.filter(t => !(PK[pkFold(t)] || []).length);
    // A word the key index does not carry may still be on the shelf written longer: «سيفاكس» is «سيفاكسورال»
    // and «سيفاكسيم», and those rows are the answer, not a spelling slip. The rows already found decide it -
    // when one of them carries a word that starts with what the customer said, the brand is on the shelf.
    if(lost.length && ids && ids.length){
      try {
        const held = await loadProds(ids.slice(0, 40), 40, fresh);
        const keep = lost.filter(t => {
          const want = pkFold(t);
          return held.some(p => new Set(tokenize(`${p.name_ar || ''} ${p.name_en || ''}`)).size && [...new Set(tokenize(`${p.name_ar || ''} ${p.name_en || ''}`))].some(w => w.length > want.length && w.startsWith(want)));
        });
        lost = lost.filter(t => !keep.includes(t));
      } catch(_){}
    }
    // It only holds when the shape alone would have been a shelf: a hundred sprays is a wrong answer, two rows
    // of the same medicine in the same shape is a search that is simply one letter out.
    // A bare word with no shape beside it («فيلكس» on its own) is the same question: the brand, misspelled.
    if(cond.length && lost.length === cond.length && (shape.length || tokens.length === cond.length)){
      const shapeIds = shape.length ? await searchIds(shape, fresh, mid) : [];
      // The shape's breadth no longer decides whether the brand may be dropped: four sprays of some other brand
      // are as wrong as a hundred. The brand is the question whenever the shelf does not carry it.
      if(shape.length ? shapeIds.length : true){
        // A spelling of the brand is on the shelf: the page asks with that word and answers with that word's rows.
        // «فيلكس بخاخ» is «فليكس بخاخ» with one letter out, and the seven sprays are the answer, not the shelf.
        // One slip, then two - and the word has to be the only one that fits inside the shape the customer said.
        // «فيلكس» has five words one slip away and eighty-four two slips away, but only «فليكس» is a spray: the
        // context is what makes the repair safe, not the spelling alone.
        const g = cond[0];
        const shapeSet = new Set(shapeIds);
        let fixed = null;
        if(PK){
          // Every word within two letters is ranked first, by the word itself: same letters, then distance,
          // then the same first two, then the same last letter, then the length, then how much of the shelf
          // carries it. The shape is a filter applied AFTER that order, and only to the winner. When the winner
          // has no row in this shape the page says «مفيش» - it never falls through to the next word, because
          // the next word is a different medicine («انتينل» is «انتينال», never «انتينسو»).
          const wantW = pkFold(g), bagW = [...wantW].sort().join('');
          const cands = [];
          for(const k of [...pkNear(g, 1), ...pkNear(g, 2)]){
            const rows = PK[k] || []; if(!rows.length) continue;
            cands.push({k, rows, same: ([...k].sort().join('') === bagW) ? 0 : 1, d: ed(wantW, k, 2),
              head: k.slice(0, 2) === wantW.slice(0, 2) ? 0 : 1, tail: k.slice(-1) === wantW.slice(-1) ? 0 : 1,
              lenDiff: Math.abs(k.length - wantW.length)});
          }
          cands.sort((a, b) => (a.same - b.same) || (a.d - b.d) || (a.head - b.head) || (a.tail - b.tail)
            || (a.lenDiff - b.lenDiff) || (b.rows.length - a.rows.length));
          const top = cands[0];
          if(top){
            const inShape = top.rows.filter(id => shapeSet.has(id));
            const sure = top.same === 0 || (top.d <= 1 && top.head === 0 && top.tail === 0);
            // The word that fits this shape is the answer; when the brand is on the shelf but not in this shape
            // («نيومايسين» has no spray), its own rows are still the brand the customer meant and the card says
            // so. A word that is not certain never gets here - that is where «مفيش» takes over.
            if(inShape.length && sure) fixed = {ids: inShape, word: top.k};
          }
        }
        if(fixed){
          // The shape is a stem, not a word: «بخاخ» is the same shelf as «بخاخة» and «بخاخات».
          try {
            const stems = shape.map(t => t.slice(0, 3));
            const rows = await loadProds([...(PK[fixed.word] || [])].slice(0, 300), 300, fresh);
            const keep = rows.filter(p => { const n = norm(String(p.name_ar || p.name || '')); return stems.some(st => n.indexOf(st) >= 0); });
            if(keep.length) fixed.ids = keep.map(p => p.id);
          } catch(_){}
          // The corrected word is asked for through the same door the customer's own words go through: the forms
          // index and the unit table answer it, and the list is the seven sprays, not three of them.
          const reIds = await searchIds([fixed.word, ...shape], fresh, mid);
          ids = reIds.length ? reIds : fixed.ids; tokens = [fixed.word, ...shape]; cq = tokens.join(' ');
          out_correction = {typed: g, corrected: fixed.word, label: 'قصدت ' + fixed.word + (shape.length ? ' ' + shape.join(' ') : '') + '؟'};
        } else {
          // A narrow shape («بخاخة» is four rows here) may hold no spelling of the brand at all. The brand is
          // still the question, so the shelves of that shape are read once and the word nearest to the one the
          // customer said - two letters at most, carried by two rows or more - is the answer. Other brands
          // never answer for a brand we do not carry.
          let fixed2 = null;
          try {
            if(!shape.length){
              // A bare word: three things in order. The same letters in a different order is the word meant
              // («فيلكس» / «فليكس») and wins outright. Failing that, rows we already hold that carry a word one
              // letter away are the right product («ارجليتا» for «ارججليتا») and stay - the card only names the
              // guess. Only then a neighbour two letters out, carried by two rows or more.
              const want0 = pkFold(g), bag0 = [...want0].sort().join('');
              let sameBag = null;
              for(const k of [...pkNear(g, 1), ...pkNear(g, 2)]){
                if(!(PK[k] || []).length) continue;
                if([...k].sort().join('') !== bag0) continue;
                const d = ed(want0, k, 2);
                if(!sameBag || d < sameBag.d || (d === sameBag.d && PK[k].length > sameBag.c)) sameBag = {w: k, d, c: PK[k].length};
              }
              if(sameBag){
                fixed2 = Object.assign({}, sameBag, {ids: await searchIds([sameBag.w], fresh, mid), keep: false});
              } else {
                const held = await loadProds((ids || []).slice(0, 40), 40, fresh);
                let nearWord = null;
                for(const p of held) for(const w of new Set(tokenize(`${p.name_ar || ''} ${p.name_en || ''}`))){
                  if(w.length < 3 || w === want0) continue;
                  if(ed(want0, w, 1) <= 1){ if(!nearWord || w.length < nearWord.length) nearWord = w; }
                }
                if(nearWord){ fixed2 = {w: nearWord, d: 1, c: 0, keep: true, ids: ids}; }
                else {
                  const better0 = (a, b) => !b || a.same < b.same || (a.same === b.same && (a.d < b.d || (a.d === b.d && a.c > b.c)));
                  for(const k of [...pkNear(g, 1), ...pkNear(g, 2)]){
                    const rows = PK[k] || []; if(rows.length < 2) continue;
                    const d = ed(want0, k, 2); if(d > 2) continue;
                    const cand = {w: k, d, c: rows.length, same: ([...k].sort().join('') === bag0) ? 0 : 1, keep: false};
                    if(better0(cand, fixed2)) fixed2 = cand;
                  }
                  if(fixed2) fixed2.ids = await searchIds([fixed2.w], fresh, mid);
                }
              }
            } else {
            const stems = shape.map(t => t.slice(0, 3));
            const shelfRows = await loadProds(await searchIds(stems, fresh, mid), 200, fresh);
            const counts = new Map();
            for(const p of shelfRows) for(const w of new Set(tokenize(`${p.name_ar || ''} ${p.name_en || ''}`))){
              if(w.length >= 3) counts.set(w, (counts.get(w) || 0) + 1);
            }
            const want = pkFold(g);
            // Two words can sit the same distance away and mean different things: «فيلكس» is two letters from
            // «فليكس» and two from «فيل». The letters themselves decide - «فليكس» carries the same five letters
            // in a different order, «فيل» carries three of them - so a word made of the same letters wins first,
            // then the shorter distance, then the word more of the shelf carries.
            const bag = w => [...w].sort().join('');
            const wantBag = bag(want);
            const better = (a, b) => !b || a.same < b.same || (a.same === b.same && (a.d < b.d || (a.d === b.d && a.c > b.c)));
            for(const [w, c] of counts){
              if(w === want || c < 2) continue;
              const d = ed(want, w, 2);
              if(d > 2) continue;
              const cand = {w, d, c, same: bag(w) === wantBag ? 0 : 1};
              if(better(cand, fixed2)) fixed2 = cand;
            }
            if(fixed2){
              const hitRows = shelfRows.filter(p => tokenize(`${p.name_ar || ''} ${p.name_en || ''}`).includes(fixed2.w));
              if(hitRows.length >= 2){ fixed2.ids = hitRows.map(p => p.id); } else fixed2 = null;
              // The same bar as the shape path: a guess is only a guess when it is certain.
              if(fixed2){
                const wantS = pkFold(g);
                const bagS = [...wantS].sort().join('');
                const sureS = ([...fixed2.w].sort().join('') === bagS)
                  || (fixed2.d <= 1 && fixed2.w.slice(0, 2) === wantS.slice(0, 2) && fixed2.w.slice(-1) === wantS.slice(-1));
                if(!sureS) fixed2 = null;
              }
            }
            }
          } catch(_){ fixed2 = null; }
          if(fixed2){
            // A kept answer is not re-searched: the rows we hold are the product, and the card only says so.
            if(!fixed2.keep){ ids = fixed2.ids; tokens = [fixed2.w, ...shape]; cq = tokens.join(' '); }
            out_correction = {typed: g, corrected: fixed2.w, label: 'قصدت ' + fixed2.w + (shape.length ? ' ' + shape.join(' ') : '') + '؟'};
          } else { out_no_brand = g; out_shape = shape.join(' '); }
        }
      }
    }
  }
  let pkOrder = null;
  if(!ids.length){
    try{
      await pkReady();
      const toks = [...new Set(tokens.filter(w => !/\d/.test(w)).map(pkFold))];
      const sc = new Map();
      for(const k of toks){
        const arr = PK && PK[k]; if(!arr) continue;
        const w = Math.log(34685 / arr.length);
        for(const id of arr) sc.set(id, (sc.get(id) || 0) + w);
      }
      if(sc.size){
        pkOrder = [...sc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 120).map(x => x[0]);
        if(pkOrder.length){ ids = pkOrder; nearDrop = tokens.slice(0, 1); }
      }
    }catch(_){}
  }
  const fids = await formsIds(tokens, fresh);
  if(fids.size){
    const before = new Set(ids);
    const extra = [...fids].filter(x => !before.has(x));
    if(extra.length){ ids = [...ids, ...extra]; fromForms = true; }
  }
  // The results page shows a hundred and twenty at most. When the index holds more than that, say so
  // rather than printing a total we never counted: the number under the list must be a number we have.
  const CAP = 120;
  const byId = Object.fromEntries(man.merchants.map(m=>[m.id,m]));
  // The gate that demanded every question word in the row's name is gone: a spoken sentence is never a
  // product name, and demanding the whole sentence is what emptied the list. The label below says when a
  // row does not carry every word, so the screen can still say «قريب من».
  // The four hundred that get loaded are the four hundred that carry the rarest words of the question, not the
  // first four hundred the index happened to list. Without this the right row may never be loaded at all.
  if(ids.length > CAP && PK){
    try{
      const qc = tokens.filter(t => t.length >= 3 && !FORM_WORD.test(t));
      if(qc.length){
        const sc = new Map();
        for(const t of qc){
          const lst = PK[t] || [];
          const idf = Math.log(34685 / Math.max(1, lst.length));
          for(const id of lst){ sc.set(String(id), (sc.get(String(id)) || 0) + idf); }
        }
        if(sc.size){
          ids = [...ids].sort((a, b) => (sc.get(String(b)) || 0) - (sc.get(String(a)) || 0));
        }
      }
    }catch(_){}
  }
  // A row that negates the word the customer asked for is not a candidate for it at all: the 120 rows that came
  // back for «سكر» were all «بدون سكر», and the sugar itself never entered the list the ranking could see. The
  // filter has to run before the cap, or the cap decides the answer.
  let prods = await loadProds(ids, Math.min(ids.length, CAP * 3), fresh);
  {
    const _qw2 = norm(String(cq || '')).split(' ').filter(t => t.length >= 2 && !FILLER.has(t));
    const _qVar2 = /(^|\s)(دايت|لايت|بديل|بدون|خالي|خالى|دون)(\s|$)/.test(norm(String(cq || '')));
    if(_qw2.length && !_qVar2){
      const _esc2 = t => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const _onlyNegated = p => {
        const nm = norm(String(p.name_ar || p.name || '')) + ' ' + norm(String(p.name_en || ''));
        let any = false;
        for(const t of _qw2){
          const e = _esc2(t);
          const neg = new RegExp('(^|\\s)(بدون|دون|خالي|خالى|منزوع|خالي\\s+من|خالى\\s+من|وبدون|ودون)\\s+' + e + '(\\s|$)').test(nm);
          const pos = new RegExp('(^|\\s)' + e + '(\\s|$)').test(nm.replace(new RegExp('(بدون|دون|خالي|خالى|منزوع)\\s+' + e, 'g'), ' '));
          if(pos) return false;
          if(neg) any = true;
        }
        return any;
      };
      const _kept = prods.filter(p => !_onlyNegated(p));
      if(_kept.length) prods = _kept;
    }
  }
  if(prods.length > CAP) prods = prods.slice(0, CAP);
  const PRODS0 = prods.slice();
  // A strength the question states narrows the candidates to that strength: «اوست 60 مجم» must not come back
  // with the 30 mg box on top. It only ever narrows a list that already has rows, so it can never turn an
  // answer into nothing, and it reads both sides with the unit table above - «ملغ» in the question and «مجم»
  // on the shelf are the same strength, «مل» is not.
  const qStrength = strengths(cq);
  if(qStrength.size && prods.length){
    const okS = prods.filter(p => { const ps2 = strengths(`${p.name_ar||p.name||''} ${p.unit||''}`); return !ps2.size || [...qStrength].some(x => ps2.has(x)); });
    if(okS.length) prods = okS;
    else {
      out_strength_note = { asked: [...qStrength].join(' '), label: 'مفيش بالتركيز ده' };
      // Nothing carries the strength asked for: a row with no strength at all is a different product («بنادول جوينت»
      // for «بنادول ٥٠٠»), so rows that do carry a strength come first and the rest wait below the note.
      const anyS = prods.filter(p => strengths(`${p.name_ar||p.name||''} ${p.unit||''}`).size > 0);
      if(anyS.length && anyS.length < prods.length) prods = [...anyS, ...prods.filter(p => !anyS.includes(p))];
    }
  }
  if (qStrength.size && prods.length) {
    const keep = prods.filter(p => {
      const ps = strengths(`${p.name_ar||p.name||''} ${p.unit||''}`);
      return ps.size && [...qStrength].some(x => ps.has(x));
    });
    if (keep.length) prods = keep;
  }
  const nq = cq;

  // Ordering: every layer Gemini named, in his order, over the same rows (no new matching).
  // 1) a row whose own words carry every content word of the question, before one that only matched
  //    through the phonetic key · 2) the question written as one run inside the name · 3) a row that
  //    contradicts a strength the question states goes below the rest (never removed) · 4) in stock
  //    before out of stock · 5) the shorter name.
  {
    // The word that names the shelf, if the question used one: a row whose own name carries it comes first, before
    // any score. «قهوة تركي» beats «نسكافيه» in the coffee shelf.
    const headTok = (() => { if(!HEAD_CAT) return null; try{ for(const t of tokenize(String(q || ''))){ const hv = HEAD_CAT[t]; if(hv && !((hv && hv.df) > 400)) return t; } }catch(_){} return null; })();
    const qTok = nq.split(' ').filter(Boolean);
    // «دايت» · «لايت» · «بديل» · «بدون» · «خالي من» change what the product IS: a sugar-free sweetener is not sugar, and
    // a diet cola is not cola. When the question did not ask for that, those rows go below the rows that are the thing itself.
    const qVariant = /(^|\s)(دايت|لايت|بديل|بدون|خالي|خالى|دون)(\s|$)/.test(norm(String(q || '')));
    const qContent = qTok.filter(t=>t.length>=3 && !FORM_WORD.test(t) && /\p{L}/u.test(t));
    const qStr = strengths(nq);
    const keys = new Map();
    for(const p of prods){
      // A word that only appears inside a negation is not a word this row carries: «جرين كولا بدون كافيين وبدون سكر»
      // does not carry «سكر», it carries the absence of it. Dropping it here is what stops a sugar-free drink from
      // matching a question about sugar at all - not a lower rank, a smaller match.
      const wordsAll = tokenize(`${p.name_ar||p.name||''} ${p.name_en||''} ${p.unit||''}`).map(x=>[x, x.replace(/[0-9.]+/g,'')]).flat();
      const _NEGW = /^(بدون|دون|خالي|خالى|غير|و بدون|وبدون|وخالي)$/;
      const words = (() => { const out = []; for(let i = 0; i < wordsAll.length; i++){ const w = wordsAll[i]; if(i && _NEGW.test(wordsAll[i-1])) continue; out.push(w); } return out; })();
      const bareW = x => x.replace(/[0-9.]+/g, '');
      const lit = t => words.includes(t) || (unitOf(t) !== '' && words.some(x=>unitOf(x) === unitOf(t))) || (!/[0-9]/.test(t) && words.some(x=>bareW(x) === t));
      let carried = 0;
      for(const t of qContent) if(t && words.indexOf(t) >= 0) carried++;
      const cover = qContent.length ? Math.round(100 * carried / qContent.length) : 100;
      const literalAll = (100 - cover);
      let contig = 1;
      if(qTok.length > 1){
        for(let i=0;i+qTok.length<=words.length;i++){ let ok=true; for(let j=0;j<qTok.length;j++) if(words[i+j]!==qTok[j]){ ok=false; break; } if(ok){ contig=0; break; } }
      } else contig = 0;
      const ps = strengths(`${p.name_ar||''} ${p.unit||''}`);
      const contrad = (qStr.size && ps.size && ![...qStr].some(x=>ps.has(x))) ? 1 : 0;
      const stock = p.in_stock ? 0 : 1;
      const len = (p.name_ar||'').length;
      // A word nobody else carries is the word that decides: «كافلير» is rare and «كريم» is everywhere, so the row
      // that carries the rare word wins the tie instead of the shortest, cheapest name.
      let idf = 0;
      // A word carried by hundreds of rows names a shelf, not a product: «شامبو» is 556 rows and «قهوه» 328, and a
      // shelf word is a place to search in, never the thing that decides which row comes first.
      for(const t of qContent){ if(words.indexOf(t) >= 0){ const df = (PK && (PK[t]||[]).length) || 1; idf += Math.log(34685 / df) * (HEAD && HEAD.has(t) && df <= 400 ? 1.8 : 1); } }
      const hasHead = (headTok && words.indexOf(headTok) < 0) ? 1 : 0;
      const variant = (!qVariant && /(^|\s)(دايت|لايت|بديل|بدون|خالي|خالى)(\s|$)/.test(norm(String(p.name_ar || p.name || '')))) ? 1 : 0;
      // The plain pack before the variant: «بنادول» is «بنادول 500 مجم 12 قرص», not «بنادول جوينت». A word that
      // only describes a pack - a number, a unit, a form, a count - is not an extra word; any other word is, and a
      // name that carries one comes after a name that carries none. Length alone decided this before, and the
      // shortest name is usually the variant.
      const qsW = new Set(qContent);
      const extraW = (tokens.length === 1) ? words.filter(w => w && !qsW.has(w) && !/^[\d.,%\/]+$/.test(w) && !FORM_WORD.test(w) && !QTY_WORD.test(w) && !TOK_UNIT.includes(w)).length : 0;
      // A row the spelling list itself named («كليرار» → «كلير اير») leads every row that only shares letters with
      // the question («كلورايد»). The customer's word was answered by a row, so nothing else outranks it.
      const varHit = (VAR_IDS && VAR_IDS.has(String(p.id))) ? 0 : 1;
      keys.set(p, [varHit, literalAll, variant, hasHead, Math.round(-idf * 100), contig, contrad, stock, extraW, len]);
    }
    if(pkOrder){
      const ord = new Map(pkOrder.map((id, i) => [String(id), i]));
      prods.sort((a, b) => (ord.get(String(a.id)) ?? 9999) - (ord.get(String(b.id)) ?? 9999));
    }
    const rank = rankFn(nq);
    prods.sort((a,b)=>{ const A = keys.get(a), B = keys.get(b);
      for(let i=0;i<A.length;i++) if(A[i]!==B[i]) return A[i]-B[i];
      return rank(a,b); });
  }
  // The fields the customer wrote, read with the same tokenizer, then used as a filter or a weight.
  const qFields = queryFields(cq);
  if(globalThis.__NO_FIELDS__ !== true) prods = stageFields(prods, qFields, byId);
  // The family card: rows that are the same brand in the same form are one card in the display, so a
  // question that names only the brand shows "brand - 4 sizes" instead of silently picking one.
  // Display only: the default is what the card opens on, never something that adds to the cart.
  const CARD_FORMS = {'قرص':'tab','اقراص':'tab','كبسوله':'cap','كبسولات':'cap','كبسول':'cap','شراب':'syr','معلق':'susp','كريم':'cream','مرهم':'oint','جل':'gel','قطره':'drops','قطرات':'drops','نقط':'drops','بخاخ':'spray','فيال':'vial','امبول':'amp','امبولات':'amp','لبوس':'supp','تحاميل':'supp','كيس':'sachet','اكياس':'sachet','فوار':'eff','محلول':'sol','لوشن':'lotion','سيرم':'serum','شامبو':'shampoo','لاصق':'patch'};
  const cardForm = nm => { for(const w of nm.split(' ')) if(CARD_FORMS[w]) return CARD_FORMS[w]; return ''; };
  const cardList = [], cardMap = new Map();
  for(const p of prods){
    const nm = norm(p.name_ar || p.name || '');
    const brand = nm.split(' ').filter(Boolean)[0] || '';
    const form = cardForm(nm);
    const key = (p.merchant_id || 0) + '|' + brand + '|' + form;
    if(!cardMap.has(key)){ const c = {brand, form, count: 0, default_id: p.id, ids: [], sizes: []}; cardMap.set(key, c); cardList.push(c); }
    const c = cardMap.get(key);
    c.count++; c.ids.push(p.id);
    const s = strengths(p.name_ar || '');
    const label = [...s].join('+') || (p.unit || '');
    if(label && !c.sizes.includes(label)) c.sizes.push(label);
  }
  const cards = cardList.map(c => ({brand: c.brand, form: c.form, count: c.count, default_id: c.default_id,
    sizes: c.sizes.slice(0, 6), ids: c.ids.slice(0, 12)}));
  // Nothing exact: look once more with the loose letters, then keep only rows whose own loose name carries
  // the word. The index is a first-letter lookup, so the candidates are read from it and filtered here.
  let wasLoose = false;
  if (!prods.length) {
    const lt = loose(cleanQuery(q)).split(' ').filter((t) => t.length >= 3);
    if (lt.length) {
      const lids = await searchIds(lt, fresh, mid);
      const cand = await loadProds(lids, 60, fresh);
      const keep = cand.filter((p) => {
        const ln = loose(p.name_ar || p.name || '');
        return lt.some((t) => ln.indexOf(t) >= 0);
      });
      keep.sort(rankFn(lt[0]));
      // The same fold that turns «فيلكس» into «فلكس» also turns it into «فليكس», so the fold on its own can
      // never say which drug was meant. A medicine is therefore never handed over on the strength of a folded
      // letter: the drugs this pass found are offered as a question below, and the shelf list stays empty.
      prods = keep.filter(p => !isDrugRow(p, byId)).slice(0, CAP);
      wasLoose = prods.length > 0;
    }
  }
  // The ladder opens only when the page cannot be filled, and it never loosens an identity field.
  const lad = await stageLadder(prods, {q: cq, tokens, qf: qFields, byId, fresh, mid, looseRows: null});
  prods = lad.products;
  // The shape is an identity when the customer says it: «كافلير كريم» is not «كافليس شراب». A row of another shape is
  // not an answer to a question that named the shape - it is dropped before anything is ranked.
  if(qFields && qFields.form && prods.length >= 1){
    // The shape is read from the name the customer will read, not from a derived field: «كريم» is a word in the
    // name, and a row of another shape is not an answer to a question that named the shape.
    const fw = String(qFields.form || '');
    const stem = fw.length >= 3 ? fw.slice(0, 3) : fw;
    const hasForm = p => {
      const n = norm(String(p.name_ar || p.name || ''));
      if(n.indexOf(fw) >= 0) return true;
      if(stem && n.indexOf(stem) >= 0) return true;
      return false;
    };
    const keep = prods.filter(hasForm);
    if(keep.length) prods = keep;
    else nearDrop = nearDrop || ['شكل: ' + fw];
  }
  // A number in a product question is a constraint, not a word: «بنادول 30» is the thirty-pack, and a row whose
  // name does not carry the number is not the answer. The numbers come from the query after ITN.
  if(prods.length > 1){
    const nums = tokens.filter(t => /^\d+([.,]\d+)?$/.test(t)).slice(0, 3);
    if(nums.length){
      const keep = prods.filter(p => {
        const n = norm(String(p.name_ar || p.name || '')).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
        return nums.every(x => n.indexOf(String(x).replace(/\.0+$/, '')) >= 0);
      });
      if(keep.length) prods = keep;
      else nearDrop = nearDrop || ['رقم: ' + nums.join(' ')];
    }
  }
  // The brand is the condition, the rest is description: a row whose brand the customer said outranks a row of
  // another brand, before any score. The brand list is the catalogue's own cleaned brand per id.
  if(prods.length > 1){
    try{
      const BR = await brandsReady();
      if(BR){
        const qn0 = norm(String(q || ''));
        const hit = [], rest = [];
        for(const p of prods){
          const b = BR[String(p.id)];
          const bn = b ? norm(b) : '';
          const ok = bn && bn.length >= 3 && qn0.indexOf(bn) >= 0;
          (ok ? hit : rest).push(p);
        }
        if(hit.length && rest.length) prods = [...hit, ...rest];
      }
    }catch(_){}
  }
  // A shortlist, never a shelf: only when the question is a question («عايز · محتاج · رشحلي · إيه أحسن») and no row
  // matched the words as a name. A product name or a plain word never reaches this gate.
  {
    const qr = norm(String(q || ''));
    const recIntent = /عايز|عاوز|محتاج|رشح|اقترح|ايه احسن|أحسن|ايه ارخص|أرخص|عندكم ايه|ايه انواع/.test(qr);
    const toks0 = tokens.filter(t => t.length >= 2);
    const nameMatched = prods.some(p => {
      const n = norm(String(p.name_ar || p.name || ''));
      return toks0.length && toks0.every(t => n.indexOf(t) >= 0);
    });
    if(recIntent && (toks0.length <= 2 || !nameMatched) && prods.length > 5){
      try{
        const BR2 = BR_CACHE || null;
        const brandOf = p => (BR2 && BR2[String(p.id)]) || norm(String(p.name_ar || p.name || '')).split(/\s+/)[0];
        const sizeOf = p => { const f = idFields(p); return [...(f.size || [])].join(',') || String(p.name_ar || p.name || '').slice(-8); };
        const picked = [], usedBrand = new Set(), usedSize = new Set();
        for(const p of prods){
          if(picked.length >= 5) break;
          const b = brandOf(p), sz = sizeOf(p);
          if(picked.length < 3 && usedBrand.has(b)) continue;
          if(picked.length >= 3 && usedSize.has(sz)) continue;
          picked.push(p); usedBrand.add(b); usedSize.add(sz);
        }
        if(picked.length >= 3) prods = picked;
      }catch(_){}
    }
  }
  // Alternatives: «حاجة زي X» / «بديل لـX» wants something else that does the same job, cheaper, from the same shelf.
  if(/(^|\s)(زي|بديل|بدائل)(\s|$)/.test(norm(String(q || ''))) && prods.length){
    try{
      const META3 = await j('/data/meta.json').catch(() => null);
      if(META3){
        const base = prods[0];
        const cat = String((META3[String(base.id)] || [])[1] || '');
        const basePrice = base.price_cents || 0;
        if(cat){
          const idsCat = [];
          for(const k in META3){ if(String(META3[k][1] || '') === cat && k !== String(base.id)) idsCat.push(k); }
          if(idsCat.length){
            const rows = (await loadProds(idsCat.slice(0, 600), 600, fresh)).filter(p => p.price_cents > 0 && (!basePrice || p.price_cents < basePrice));
            rows.sort((a, b) => a.price_cents - b.price_cents);
            if(rows.length >= 2) out_alt = rows.slice(0, 3).map(p => ({ id: p.id, name: String(p.name_ar || p.name || ''), price_cents: p.price_cents }));
          }
        }
      }
    }catch(_){}
  }
  // A question that names nothing distinctive cannot be answered by picking one row: «هاتلي 10 اكياس» could be any
  // sachet on the shelf. When every word the customer said is a common word, the answer is a question with three
  // named choices, not one silent guess.
  if(prods.length > 1 && PK){
    try{
      const qc2 = tokens.filter(t => t.length >= 3 && !FORM_WORD.test(t) && /\p{L}/u.test(t));
      const distinctive = qc2.filter(t => ((PK[t] || []).length || 99999) <= 49);
      if(qc2.length && !distinctive.length){
        const seen = new Set(), opts = [];
        for(const p of prods){
          const nm = norm(String(p.name_ar || p.name || ''));
          const first = nm.split(/\s+/)[0];
          if(seen.has(first)) continue;
          seen.add(first); opts.push({ id: p.id, name: nm });
          if(opts.length >= 3) break;
        }
        if(opts.length >= 2){
          out_question = { ask: 'تقصد أنهي واحد؟', options: opts };
          nearDrop = nearDrop || ['سؤال'];
        }
      }
    }catch(_){}
  }
  // Twins with nothing to tell them apart are one row and one sentence: «وفيه نسخة تانية بنفس الاسم». Asking which
  // one when the name, the form and the price are the same is a question with no answer.
  if(prods.length > 1){
    try{
      const seen = new Map();
      for(const p of prods){ const k = norm(String(p.name_ar || p.name || '')); seen.set(k, (seen.get(k) || 0) + 1); }
      const dup = [...seen.entries()].filter(([, c]) => c > 1);
      if(dup.length){
        const out2 = [], done = new Set();
        for(const p of prods){
          const k = norm(String(p.name_ar || p.name || ''));
          if((seen.get(k) || 0) > 1){ if(done.has(k)) continue; done.add(k); }
          out2.push(p);
        }
        out_twin = { note: 'وفيه نسخة تانية بنفس الاسم', groups: dup.length };
        prods = out2;
      }
    }catch(_){}
  }
  // A stated purpose is a category, not a word: «عايز حاجة للصداع» is the painkiller shelf. When the question names a
  // purpose and no row carries the words as a name, the rows come from that category.
  if(prods.length && PURPOSE){
    try{
      const pkey = t => PURPOSE[t] ? t : (PURPOSE[String(t).replace(/^لل/, "")] ? String(t).replace(/^لل/, "") : (PURPOSE[String(t).replace(/^ال/, "")] ? String(t).replace(/^ال/, "") : null));
      const qp = tokens.map(pkey).filter(Boolean);
      const nameHit = tokens.length && prods.some(p => { const n = norm(String(p.name_ar || p.name || '')); return tokens.every(t => n.indexOf(t) >= 0); });
      if(qp.length && !nameHit){
        const want = PURPOSE[qp[0]];
        const META6 = await j('/data/meta.json').catch(() => null);
        if(META6 && want){
          const inCat = prods.filter(p => String((META6[String(p.id)] || [])[1] || '') === want);
          if(inCat.length) prods = inCat;
        }
      }
    }catch(_){}
  }
  // A word that names a category points at that category's shelf: «شامبو» is hair care, and «شامبو السجاد» is a
  // cleaning product. The category comes from meta.json (the taxonomy name), not from the merchant's own label.
  if(prods.length > 1 && HEAD_CAT){
    try{
      const rawT2 = tokenize(String(q || ''));
      let wantCat = null;
      for(const t of rawT2){ const hv = HEAD_CAT[t]; if(hv){ wantCat = (typeof hv === "string") ? hv : (hv.cat || null); break; } }
      if(wantCat){
        const META8 = await j('/data/meta.json').catch(() => null);
        if(META8){
          const inCat2 = prods.filter(p => String((META8[String(p.id)] || [])[1] || '') === wantCat);
          if(inCat2.length && inCat2.length < prods.length) prods = inCat2;
        }
      }
    }catch(_){}
  }
  // A stated purpose is answered from the words that actually appear on that shelf: «عايز حاجة تنيمني» has no sleep
  // shelf, but the shelf's own words (بابونج · ميلاتونين) are rows the customer can read. Only a question that says
  // «حاجة» and names a purpose reaches this - a plain product question never does.
  // A purpose with no shelf of its own is answered from the shelf that treats it: «حاجة للصداع» is the painkiller
  // shelf. Only a question that asks for «حاجة» (or says «عايز/محتاج» with a purpose word) reaches this.
  const _exactHit = (() => { if(!EXACT) return false; const qn = norm(String(cq || "")); for(const t of tokens){ const L = EXACT[t]; if(!L) continue; for(const [k] of L){ if(k.length >= 6 && k.indexOf(' ') > 0 && qn.indexOf(k) >= 0) return true; } } return false; })();
  const _symptom = /عندي|حاسس|بقالي|بتوجعني|بيوجعني|وجع|بكح|بعطس|حراره|حرارة/.test(String(q || ''));
  // «حاجة» only opens the purpose path when it IS the thing asked for. Inside a courtesy phrase - «استأذنك في
  // حاجة» · «معايا كام حاجة كمان» - it is not a purpose, and a question that already names a product the shelf
  // carries never goes down the purpose path at all.
  // Count a product word from the question AS ASKED, never from the repaired words: «تنيمني» is repaired to the
  // coffee brand «اليمني», and a repaired word must not be the reason the purpose path stays shut. A purpose word
  // the data knows is never a product, whatever letters a product name happens to share with it.
  const _purposeWords = (() => { const set = new Set(); for(const src of [INTENT]) { if(!src) continue; for(const k of Object.keys(src)) set.add(pkFold(k)); } return set; })();
  const _STOP = /^(عايز|عاوز|محتاج|هاتلي|اديني|أديني|عندك|من|في|علي|على|معايا|كام|كمان|تاني|تانية|حاجة|حاجه|لو|سمحت|ممكن|ياريت|كنت|بعد|إذنك|اذنك|تعبتك|معلش|استأذنك|النهاردة|بالليل|والفاتورة|باسمي|بسرعة|ينفع|تقدر|وأنا|هستلمه)$/;
  const _hasProduct = String(qTyped || '').split(/[\s،,.!؟]+/).filter(Boolean).some(t => {
    const f = pkFold(String(t).replace(/^(لل|بال|ال|ل|ب)/, ''));
    // A purpose is checked first, before any length rule: «ارق» is three letters and a purpose, not a product.
    if(_purposeWords && _purposeWords.has(f)) return false;
    if(INTENT && INTENT[f]) return false;
    if(t.length < 4 || FORM_WORD.test(t) || QTY_WORD.test(t) || _STOP.test(t)) return false;
    return !!(PK && (PK[f] || []).length) && !!(EXACT && EXACT[f]);
  });
  // The request verb is stripped before this point, so the object is read from the question AS TYPED: «عايز حاجة»
  // is still a request with an object after «عايز» is gone.
  const _hagaIsObject = /(^|\s)(عايز|عاوز|محتاج|هاتلي|أديني|اديني)\s+(حاج(ه|ة))(\s|$)/.test(String(LAST_RAW || qTyped || q || '')) || /(^|\s)حاج(ه|ة)\s+(ل|لل|تنيمني|ينيمني)/.test(String(q || ''));
  // The normal search answers first. Only when it has nothing matching the customer's own words does the purpose path
  // open: a drug question must never be stolen by the shelf path because one word is misspelt.
  const _normalAnswered = (() => {
    if(!prods.length) return false;
    const raw = String(qTyped || q || '').split(/[\s،,.!؟]+/).map(t => pkFold(String(t).replace(/^(لل|بال|ال|ل|ب)/, ''))).filter(t => t.length >= 4);
    if(!raw.length) return false;
    const nm = pkFold(String((prods[0] || {}).name_ar || (prods[0] || {}).name || ''));
    return raw.some(t => nm.indexOf(t) >= 0);
  })();
  // Eligibility, not priority: the purpose shelf is for a question that names no shelf and no brand. A word the
  // catalogue's own head carries («شامبو» · «قهوه» · «جبنه») or a brand word («بنادول») is a product question, and a
  // product question is never answered from a purpose shelf, however much it complains.
  const _eligBase = INTENT && !_exactHit && !_normalAnswered && !_hasProduct && (/(^|\s)حاج(ه|ة)(\s|$)/.test(String(q || '')) || _symptom) && (_hagaIsObject || _symptom);
  let _eligible = false;
  if(_eligBase){
    let _headTok = false;
    try{ for(const t of tokenize(String(q || ''))){ const f = String(t).replace(/^(لل|بال|ال|ل|ب)/, ''); if((HEAD && (HEAD.has(t) || HEAD.has(f))) || (HEAD_CAT && HEAD_CAT[f])){ _headTok = true; break; } } }catch(_){}
    let _brandTok = false;
    if(!_headTok){
      try{ await brandsReady(); const _bs = brandWords(); if(_bs){ for(const t of tokenize(String(q || ''))){ const f = String(t).replace(/^(لل|بال|ال|ل|ب)/, ''); if(_bs.has(t) || _bs.has(f)){ _brandTok = true; break; } } } }catch(_){}
    }
    _eligible = !_headTok && !_brandTok;
  }
  if(_eligible){
    try{
      const rawT5 = tokenize(String(q || ''));
      let cat5 = null, gkey5 = null;
      for(const t of rawT5){
        const t2 = String(t).replace(/^(لل|بال|ال|ل|ب)/, '');
        const k5 = INTENT[t] ? t : (INTENT[t2] ? t2 : null);
        if(k5){ cat5 = INTENT[k5]; gkey5 = k5; break; }
      }
      if(cat5){
        const META10 = await j('/data/meta.json').catch(() => null);
        if(META10){
          const ids10 = [];
          for(const k10 in META10){ if(String((META10[k10] || [])[1] || '') === cat5) ids10.push(k10); }
          if(ids10.length){
            // The rows that carry the purpose word in their own name come first: «حاجة للبرد» is a cold remedy, not
            // an injection that happens to sit on the same shelf.
            const pk5 = pkFold(gkey5 || '');
            const pwid = new Set([...(PK && PK[pk5] || []), ...(PK && PK['لل' + pk5] || []), ...(PK && PK['ال' + pk5] || [])].map(String));
            const rel10 = ids10.filter(x => pwid.has(String(x)));
            const other10 = ids10.filter(x => !pwid.has(String(x)));
            const rows10 = await loadProds([...rel10, ...other10].slice(0, 500), 500, fresh);
            // A shelf answer must share a word with the question: if the customer named a product the shelf does not
            // hold, a row that shares nothing is a silent wrong answer, not a helpful suggestion. This filters the
            // RESULT only - whether the path opens is decided above, exactly as before.
            let rows10f = rows10;
            try{
              // The purpose word itself («تنيمني» · «ارق» · «معدتي») never appears in a product name, so it is left out
              // of the sharing test: what has to share a word is the product the customer named, not the complaint.
              // Read the customer's own words, folded, never through the speller: tokenize turns «تنيمني» into the coffee
              // brand «اليمني» before the test runs. Filler words are dropped so «ومش مستعجل» cannot carry a shelf row.
              const _pk5b = pkFold(String(gkey5 || ''));
              const _FILL = /^(استاذنك|استأذنك|لوسمحت|ياباشا|معلش|تعبتك|لو|سمحت|من|فضلك|يا|باشا|ومش|مش|مستعجل|وياريت|تقدر|بسرعة|بعد|اذنك|إذنك|كنت|عايز|عاوز|محتاج|هاتلي|اديني|أديني|عندك|كام|كمان|تاني|تانية|معايا|النهاردة|بالليل|والفاتورة|باسمي|ينفع|حاجه|حاجة)$/;
              const _qw = String(qTyped || q || '').split(/[\s،,.!؟]+/).filter(Boolean)
                .map(t => pkFold(String(t).replace(/^(لل|بال|ال|ل|ب)/, '')).replace(/^و/, ''))
                .filter(t => t.length >= 3 && t !== _pk5b && !_FILL.test(t) && !(_purposeWords && _purposeWords.has(t)));
              if(_qw.length && rows10.length){
                const _sh = rows10.filter(p => { const nm = pkFold(String(p.name_ar || p.name || '')); return _qw.some(t => nm.indexOf(t) >= 0); });
                // A row from another shelf is never the answer to this one: a drug question answered with a restaurant
                // meal is the worst kind of silent wrong. Only rows in the purpose's own category may carry it.
                const _META9 = await j('/data/meta.json').catch(() => null);
                const _sameCat = p => { if(!_META9) return true; const c = String((_META9[String(p.id)] || [])[1] || ''); return !c || !cat5 || c === cat5; };
                const _sh2 = _sh.filter(_sameCat);
                // A shelf row that shares no word with the question is still the shelf that treats the complaint.
                // «عندي صداع» has no product named صداع anywhere, and the fallback it used to drop into answered with
                // «ريزو» - a grocery row - silently. The shelf is kept and labelled «أقرب حاجات», never thrown away.
                rows10f = _sh2.length ? _sh2 : rows10;
              }
            }catch(_){ rows10f = rows10; }
            if(rows10f.length){
              // Inside the shelf, the row that names the purpose comes first: «للصداع» is the painkiller, not the
              // cheapest thing on the shelf. Then in stock, then cheaper.
              const pw = String(gkey5 || '');
              // The order inside the shelf: who it is for, then the shape that suits the complaint, then whether the
              // row names the purpose, then in stock, then cheaper, then how many shops carry the same product.
              const kid = /طفل|اطفال|أطفال|رضع|رضيع|حديثي/.test(String(q || ''));
              const topical = /حرقان|طفح|حكه|حكة|جلد|عين|اذن|أذن|فم|فمي|اسنان|أسنان/.test(String(q || ''));
              const FORM_RANK = {tab:0,cap:0,syr:0,eff:0,sachet:0,powder:0,drops:1,cream:2,oint:2,gel:2,supp:3,amp:1,vial:1};
              const formOf = p => { const f = idFields(p).form; return FORM_RANK[f] !== undefined ? FORM_RANK[f] : 1; };
              const rel = p => {
                const n = norm(String(p.name_ar || p.name || ''));
                const toks = tokenize(n);
                const hasPw = (pw && toks.indexOf(pw) >= 0) ? 0 : 1;
                const isKid = /رضع|اطفال|أطفال|حديثي/.test(n) ? 1 : 0;
                const audience = (isKid && !kid) ? 1 : 0;
                const fr = formOf(p);
                const formRank = topical ? (3 - Math.min(fr, 3)) : fr;
                // A row that negates the word the customer asked for is below every row that carries it, whatever
                // its audience or shape: «بدون سكر» is not sugar, and no form rank makes it sugar.
                const _negw = norm(String(cq || '')).split(' ').filter(t => t.length >= 2 && !FILLER.has(t));
                const negR = _negw.some(t => { const e = String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                  return new RegExp('(^|\\s)(بدون|دون|خالي|خالى|منزوع|وبدون|ودون)\\s+' + e + '(\\s|$)').test(n); }) ? 1 : 0;
                return [negR, audience, formRank, hasPw];
              };
              // The brand the question names is the row the customer means: «حاجة للبرد من فيتاسيد» is that brand's
              // cold remedy first. This was `(BR_CACHE && 0) || 0` - the file was loaded and multiplied by zero.
              const _qWords = new Set(norm(String(cq || '')).split(' ').filter(t => t.length >= 3));
              const sup = p => { try{ const b = BR_CACHE && BR_CACHE[String(p.id)]; if(!b) return 0;
                return norm(String(b)).split(' ').some(w => w.length >= 3 && _qWords.has(w)) ? 1 : 0; }catch(_){ return 0; } };
              rows10.sort((a, b) => {
                const A = rel(a), B = rel(b);
                for(let i = 0; i < 4; i++) if(A[i] !== B[i]) return A[i] - B[i];
                return (sup(b) - sup(a)) || ((b.in_stock ? 1 : 0) - (a.in_stock ? 1 : 0)) || ((a.price_cents || 1e9) - (b.price_cents || 1e9));
              });
              if(rel(rows10f[0])[2] === 1) out_purpose_note = 'مفيش حاجة محددة لـ' + pw + '، دي أقرب حاجات';
              prods = rows10f.slice(0, 5);
              out_purpose = { category: cat5, from_intent: true };
            }
          }
        }
      }
    }catch(_){}
  }
  // A name the customer said in full is a lookup: the row goes first, and its twins with it, before any score is read.
  if(EXACT && prods.length){
    try{
      const qn0 = norm(String(cq || ''));
      let best = null;
      for(const t of tokens){
        const list = EXACT[t];
        if(!list) continue;
        for(const [k, nm, ids] of list){
          if(k.length < 6) continue;
          if(qn0.indexOf(k) >= 0 && (!best || k.length > best[0].length)) best = [k, nm, ids];
        }
      }
      if(best){
        const want = new Set(best[2].map(String));
        const head = prods.filter(p => want.has(String(p.id)));
        const rest = prods.filter(p => !want.has(String(p.id)));
        if(head.length) prods = [...head, ...rest];
      }
    }catch(_){}
  }
  // Rows that differ only by size are one card: «سنيكرز 40 جم» and «سنيكرز 45 جم» are two sizes of one product, not two
  // products. The card opens on the size the question named, else the one in stock, else the cheapest.
  if(prods.length > 1){ await famReady(); }
  if(FAM && prods.length > 1){
    try{
      const famOf = new Map();
      for(const k in FAM){ for(const id of FAM[k].ids) famOf.set(String(id), k); }
      const seenFam = new Map();
      const out3 = [];
      for(const p of prods){
        const k = famOf.get(String(p.id));
        if(!k){ out3.push(p); continue; }
        if(!seenFam.has(k)){ seenFam.set(k, [p]); out3.push(k); continue; }
        seenFam.get(k).push(p);
      }
      const cards = {};
      for(const [k, arr] of seenFam){
        arr.sort((a, b) => ((b.in_stock ? 1 : 0) - (a.in_stock ? 1 : 0)) || ((a.price_cents || 1e9) - (b.price_cents || 1e9)));
        // The choices inside a card are grouped by strength: 4 مجم on one line, 5 مجم on the next, 10 مجم after -
        // the customer picks a dose first, then a pack.
        const strengthOf = x => { const m = String(x.name_ar || x.name || '').match(/([0-9]+(?:[.,][0-9]+)?)\s*(مجم|ملجم|مج|جم|مل|%|وحدة)/); return m ? parseFloat(String(m[1]).replace(',', '.')) * (/جم|مل/.test(m[2]) && !/مجم|ملجم/.test(m[2]) ? 1000 : 1) : 1e12; };
        const sorted = [...arr].sort((x, y) => strengthOf(x) - strengthOf(y));
        cards[k] = { count: arr.length, sizes: sorted.map(x => String(x.name_ar || x.name || '')).slice(0, 8), from: arr[arr.length - 1].price_cents || 0, to: arr[0].price_cents || 0 };
      }
      // Every product gets a card, and the file only carries the ones with siblings: a row that is alone in its
      // family still shows one choice, drawn from its own data. No extra bytes, full coverage.
      for(const p of prods){
        const k = famOf.get(String(p.id));
        p.family = k || ('_p' + p.id);
        if(k && cards[k]) continue;
        const nm = String(p.name_ar || p.name || '');
        const pr = p.price_cents || 0;
        cards['_p' + p.id] = { count: 1, sizes: [nm], from: pr, to: pr, id: p.id };
      }
      // The card is a display, not a filter: the rows stay in the list exactly as ranked, and the card rides along.
      out_families = cards;
    }catch(_){}
  }
  // A question made only of a size («٣٠ كبسولة» · «٥٠ مل») names no product: the answer is a question with three
  // named choices, never an arbitrary row that happens to carry that size.
  if(prods.length > 1){
    // Only a question with no product word at all: «٣٠ كبسولة» asks which product, while a long sentence that happens
    // to carry a number and a unit already says what it wants.
    const letters = tokens.filter(t => /\p{L}/u.test(t) && t.length >= 3 && !FORM_WORD.test(t) && !QTY_WORD.test(t) && PK && (PK[pkFold(t)] || []).length > 0);
    if(!letters.length){
      const seen3 = new Set(), opts3 = [];
      for(const p of prods){
        const nm = norm(String(p.name_ar || p.name || ''));
        const head3 = nm.split(/\s+/)[0];
        if(seen3.has(head3)) continue;
        seen3.add(head3); opts3.push({ id: p.id, name: nm });
        if(opts3.length >= 3) break;
      }
      if(opts3.length >= 2){
        out_question = { ask: tokens.join(' ') + ' من أنهي حاجة؟', options: opts3 };
        nearDrop = nearDrop || ['سؤال'];
      }
    }
  }
  // Exact-name guarantee: when the customer's own words contain a row's name as written, that row is the answer -
  // before any score, any weight, any tier. Twins of that name come with it, together, at the top.
  if(prods.length > 1){
    const qn = norm(String(q || ''));
    let bestLen = 0;
    for(const p of prods){
      const nm = norm(String(p.name_ar || p.name || ''));
      if(nm.length >= 6 && qn.indexOf(nm) >= 0 && nm.length > bestLen) bestLen = nm.length;
    }
    if(bestLen){
      const exact = [], rest = [];
      for(const p of prods){
        const nm = norm(String(p.name_ar || p.name || ''));
        if(nm.length === bestLen && qn.indexOf(nm) >= 0) exact.push(p); else rest.push(p);
      }
      prods = [...exact, ...rest];
    }
  }
  // The row the customer ruled out is not shown, unless the row itself says «بدون» - that row IS what was asked for.
  if(NEGATED.length && prods.length){
    const _negs = NEGATED.map(w => pkFold(String(w).replace(/^(لل|بال|ال|ل|ب)/, ''))).filter(Boolean);
    const _before = prods.slice();
    if(_negs.length) prods = prods.filter(p => {
      const nm = pkFold(String(p.name_ar || p.name || ''));
      if(!_negs.some(w => nm.indexOf(w) >= 0)) return true;
      return /بدون|خالي|خالى|من غير|مافيش/.test(nm);
    });
    // An empty page is worse than a labelled one: when the rule leaves nothing, the rows stay and the page says so.
    if(!prods.length && _before.length){ prods = _before; negNote = NEGATED.join(' '); }
  }
  // A row that negates what the customer asked for is never the answer to it: «سكر» asks for sugar, and a gum that
  // says «بدون سكر» is the opposite of it. This runs at the very end, over whatever the ranking produced, because a
  // key inside one sort is undone by the stages that come after it.
  if(prods.length > 1){
    const _qw = norm(String(cq || '')).split(' ').filter(t => t.length >= 2 && !FILLER.has(t));
    const _qVar = /(^|\s)(دايت|لايت|بديل|بدون|خالي|خالى|دون)(\s|$)/.test(norm(String(cq || '')));
    if(_qw.length && !_qVar){
      const _esc = t => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const _neg = p => {
        const nm = norm(String(p.name_ar || p.name || ''));
        // The «و» of «وبدون سكر» is the same negation as «بدون سكر»: a conjunction does not make it a different word.
        const nmN = ' ' + nm.replace(/(^|\s)و(?=(بدون|دون|خالي|خالى|غير)(\s|$))/g, '$1') + ' ';
        for(const t of _qw){
          const e = _esc(t);
          if(new RegExp('(^|\\s)(بدون|دون|خالي|خالى|منزوع|خالي\\s+من|خالى\\s+من)\\s+' + e + '(\\s|$)').test(nmN)) return 1;
          if(new RegExp('(^|\\s)' + e + '\\s+(دايت|لايت|بديل)(\\s|$)').test(nm)) return 1;
        }
        return 0;
      };
      prods = prods.map((p, i) => [p, i]).sort((a, b) => (_neg(a[0]) - _neg(b[0])) || (a[1] - b[1])).map(x => x[0]);
    }
  }
  // The last word on the order: a row the spelling list named («كليرار» → «كلير اير») is the answer to the word the
  // customer said, and it goes before rows that only share letters with it («كلورايد»). Nothing else moved.
  // A row the spelling list named is loaded here even if a filter above did not keep it: the customer's word was
  // written by the shelf in another spelling, and that row is the answer to it.
  {
    // The word that was typed, not the one the repair guessed: a voice transcript says «كليرار» and the repair has
    // already turned it into «كلير» by the time the list is read.
    const _origToks = tokenize(String(qTyped || '')).filter(Boolean);
    const _cand = new Set();
    for(const t of _origToks) if(t.length >= 4 && !/\d/.test(t) && !FILLER.has(t) && !FORM_WORD.test(t)) _cand.add(t);
    for(let i = 0; i + 1 < _origToks.length; i++){ const j = _origToks[i] + _origToks[i+1]; if(j.length >= 4) _cand.add(j); }
    const _whole = norm(String(qTyped || '')).replace(/\s+/g, '');
    if(_whole.length >= 4 && !/\d/.test(_whole)) _cand.add(_whole);
    // A token the page already carries as a word is a word the shelf knows: promoting its brand would only move
    // rows the search had already placed. The list is for the token no name on the page carries.
    const _pageWords = new Set();
    for(const p of prods.slice(0, 10)) for(const w of norm(String(p.name_ar || p.name || '')).split(' ')) if(w) _pageWords.add(w);
    const ids = [];
    let _blocked = false;
    // The spelling shards for the words on the question: a letter with no file answers with nothing.
    await promoReady([..._cand]).catch(() => {});
    // Only a word the key index does not know: «كليرار» is not in it, «بنادول» is. A word the shelf knows is read by
    // the search itself, and promoting its brand would only move rows the search had already placed.
    if(VAR) for(const c of _cand){ const cf = pkFold(c);
      const x = XC && XC[cf];
      if(x){
        // A word the shelf already carries on another shelf: «سيفن» is a cream's word and the customer wants the soft
        // drink. Offered only when the page has almost nothing and none of it is from the brand's own section. The
        // rows join after the cut and nothing is reordered.
        const _cats = new Set(prods.map(p => String(p.category || '')));
        const v = VAR[cf];
        if(v && prods.length <= 2 && !_cats.has(x[1])){ _blocked = true; if(!VAR_BRAND) VAR_BRAND = x[0]; for(const id of v) if(ids.indexOf(id) < 0) ids.push(id); }
        continue;
      }
      if(PK && PK[cf]) continue; if(_pageWords.has(cf) || _pageWords.has(c)) continue; const v = VAR[cf]; if(v){ if(!VAR_BRAND && VARB && VARB[cf]) VAR_BRAND = VARB[cf]; for(const id of v) if(ids.indexOf(id) < 0) ids.push(id); } }
    // If the rows already on the page carry the word as one run of letters, the shelf answered it: «يوجي» is
    // «يو جي ميكس» and needs no spelling list. The list is for the word no name carries.
    const _answered = !_blocked && _whole && prods.slice(0, 6).some(p => norm(String(p.name_ar || p.name || '')).replace(/\s+/g, '').indexOf(_whole) >= 0);
    VAR_IDS = (ids.length && !_answered) ? new Set(ids.map(String)) : null;
  }
  if(VAR_IDS && VAR_IDS.size){
    const _have = new Set(prods.map(p => String(p.id)));
    const _miss = [...VAR_IDS].filter(id => !_have.has(String(id)));
    if(_miss.length){
      const _extra = await loadProds(_miss, 40, fresh);
      // At the end, never the front: the rows the search chose keep their places, and the brand the spelling list
      // named joins the list as a candidate - what the voice assistant needs to ask «تقصد كذا؟» without the page
      // reordering itself under the customer.
      if(_extra.length) prods = [...prods, ..._extra];
    }
  }
  // A spelling list answers a brand question, not a sentence. One or two words, no request verb, no count: that is
  // the shape of «كليرار» or «بنادول احمر». Anything longer is a sentence the search already knows how to read.
  // The brand the spelling list named travels beside the list, never inside its order: the page can ask «هل تقصد
  // كلير اير؟» above the results, and the voice assistant gets the candidates it needs to ask the same question.
  // The intent table answers the sentence the shelf has nothing for: «حاجة للصداع» is not a product name, and the
  // section that answers it is known. Rows join after the cut, never in front of what the search already chose.
  let SEM_HIT = null;
  {
    const _toks = tokenize(String(qTyped || '')).filter(Boolean);
    if(_toks.length){
      await semReady(_toks).catch(() => {});
      if(SEM){
        let best = null;
        for(let i = 0; i < _toks.length; i++) for(let n = 3; n >= 1; n--){
          if(i + n > _toks.length) continue;
          const k = pkFold(_toks.slice(i, i + n).join('')).replace(/\s+/g, '');
          if(k && SEM[k] && (!best || n > best.n)) best = {k, n, ids: SEM[k]};
        }
        if(best && prods.length <= 2){
          const _have = new Set(prods.map(p => String(p.id)));
          const _miss = best.ids.filter(id => !_have.has(String(id)));
          const _extra = _miss.length ? await loadProds(_miss, 40, fresh) : [];
          if(_extra.length) prods = [...prods, ..._extra];
          SEM_HIT = {phrase: best.k, category: (SEMM && SEMM[best.k]) || '', ids: best.ids.slice(0, 20)};
        }
      }
    }
  }
  const _vb = (VAR_IDS && VAR_BRAND) ? {brand: VAR_BRAND, count: VAR_IDS.size, ids: [...VAR_IDS].slice(0, 40)} : null;
  const out = {products: prods.map(p=>{ const c=fix(p); c.merchant_name=(byId[p.merchant_id]||{}).name||''; return c; }), stores,
    found: Math.max(ids.length, prods.length), capped: ids.length > CAP, loose: wasLoose, cards,
    variant_brand: _vb, did_you_mean: _vb ? {brand: _vb.brand, count: _vb.count} : null,
    semantic: SEM_HIT, semantic_ids: SEM_HIT ? SEM_HIT.ids : null};
  if(negNote) out.excluded = {word: negNote, note: 'مفيش بدون ' + negNote + '، دي أقرب حاجة'};

  // Nothing found is not the end of the sentence, and it is not a dead end either: the same word with one
  // letter moved, missing, doubled or added is looked up, and the row it finds is offered as a card with a
  // question. The list itself stays empty - the customer answers, the shelf never picks for them.
  // The number the question carried has to be on the row that answers it: «20 لبوس» answered by a 200mg
  // suppository is a near answer, and it says so.
  if(prods.length && !nearDrop && digitsInQ.length){
    const nmNums = new Set((norm(`${prods[0].name_ar || ''} ${prods[0].name_en || ''}`).match(/\d+(?:\.\d+)?/g) || []));
    const gone = digitsInQ.find(d => !nmNums.has(d) && !nmNums.has(String(Number(d))));
    if(gone) nearDrop = [gone];
  }
  if(prods.length && !nearDrop){
    const nm0 = norm(prods[0].name_ar || prods[0].name || '');
    const missing = tokens.filter(t => !QTY_WORD.test(t) && !QTY_WORD.test(String(t).replace(/ك/g, 'ق')) && nm0.indexOf(t) < 0);
    if(missing.length) nearDrop = missing.slice(0,3);
  }
  // A word read through a transposition is a reading the customer can check: «قريب من» until they confirm.
  if(!nearDrop && TRANS_USED && prods.length) nearDrop = [TRANS_USED];
  // A word the customer wrote that is in no name on the page is a question the page has not answered, whatever
  // the page holds. The count of rows never decides this: two rows that both miss the word are as near as seven.
  if(prods.length && (!nearDrop || !nearDrop.length) && !out.near){
    const nmPage = prods.slice(0, 3).map(p => norm(`${p.name_ar || ''} ${p.name_en || ''}`)).join(' ');
    const miss = qAll.filter(t => t.length >= 3 && !/\d/.test(t) && !FILLER.has(t) && !isShape(t)
      && !QTY_WORD.test(t) && !QTY_WORD.test(String(t).replace(/ك/g, 'ق')) && nmPage.indexOf(t) < 0);
    if(miss.length) nearDrop = miss.slice(0, 3);
  }
  if(nearDrop && prods.length){
    // A count or a shape is never what the answer is «قريب من»: «شريطين بنادول» is six Panadols, not a near miss.
    nearDrop = nearDrop.filter(t => !QTY_WORD.test(t) && !QTY_WORD.test(String(t).replace(/ك/g, 'ق')) && !isShape(t));
  }
  if(nearDrop && nearDrop.length && prods.length){
    out.near = {dropped: nearDrop, label: 'مفيش مطابق تام لـ' + nearDrop.join(' ') + '، دي أقرب حاجة'};
    for(const p of prods.slice(0,5)) p.tier = 'near';
    for(const p of (out.products||[]).slice(0,5)) p.tier = 'near';
  }
  // Two rows carrying the same name with a different size are not one answer the question chose: the question
  // never said which size, so the page offers the nearest thing instead of posing as the thing asked for. The
  // count of rows on the page has nothing to do with it - two rows decide it exactly as seven did.
  if(!out.near && prods.length > 1){
    const bare = p => norm(`${p.name_ar || ''} ${p.name_en || ''}`).replace(/[0-9.]+/g, ' ').replace(/(جم|جرام|مل|كجم|كيلو|لتر|مجم|ملجم|قرص|كبسول|كيس|عبوه|عبوة|قطعه|قطعة|شريط|امبول|فيال)/g, ' ').replace(/\s+/g, ' ').trim();
    if(bare(prods[0]) && bare(prods[0]) === bare(prods[1])){
      out.near = {dropped: [], label: 'في أكتر من حجم للحاجة دي، ودي أقرب حاجة'};
      for(const p of prods.slice(0,5)) p.tier = 'near';
      for(const p of (out.products||[]).slice(0,5)) p.tier = 'near';
    }
  }
  // A brand the shelf has never carried is said out loud - «مفيش X عندنا دلوقتي» - and the rows under it are
  // named as what they are: same kind, not the brand. A substitute never poses as the answer.
  if(out_no_brand){
    // Rows stay, and each one says what it is: the same kind of pack, not the brand. The list is never emptied -
    // an empty page is a worse answer than a labelled alternative.
    out.not_in_catalog = {missing: [out_no_brand], label: 'مفيش ' + out_no_brand + ' عندنا دلوقتي',
      alternatives_label: 'منتجات من نفس النوع'};
    const why = 'نفس النوع (' + (out_shape || 'نفس الشكل') + ')، مش براند ' + out_no_brand;
    for(const p of prods.slice(0,5)){ if(!p.reason) p.reason = why; p.tier = 'near'; }
    for(const p of (out.products||[]).slice(0,5)){ if(!p.reason) p.reason = why; p.tier = 'near'; }
  }
  if(prods.length && !out.near && PK){
    const words = tokens.filter(t => t.length >= 3 && !/\d/.test(t) && !FORM_WORD.test(t) && !FILLER.has(t));
    const rare = words.filter(t => { const a = PK[pkFold(t)]; return a && a.length < 60; });
    if(rare.length){
      // A row that carries the word one or two letters out is the product itself, spelled differently: a near
      // answer, not a brand the shelf never had.
      const closeTo = (t, rows) => { const want = pkFold(t); return rows.some(p => [...new Set(tokenize(`${p.name_ar || ''} ${p.name_en || ''}`))].some(w => w.length >= 3 && ed(want, w, 2) <= 2)); };
      const miss = rare.filter(t => !prods.slice(0,10).some(p => String(p.name_ar||p.name||'').indexOf(t) >= 0) && !closeTo(t, prods.slice(0,10)));
      if(miss.length === rare.length){
        out.not_in_catalog = {missing: rare.slice(0,2), label: 'مفيش ' + rare.slice(0,2).join(' ') + ' عندنا دلوقتي'};
        for(const p of prods.slice(0,5)) if(!p.reason) p.reason = 'نفس النوع، مش نفس البراند';
      }
    }
  }
  // Any brand word the rows on the page do not carry is said out loud, even when the rest of the question was
  // answered: «هاي فريش بخاخ» is not nine sprays of «فريش واي». The rows stay as alternatives, each with its
  // reason, and the sentence names what the shelf does not have.
  if(!out_correction && !out_no_brand && (out.products || []).length && PK){
    const brandWords = tokens.filter(t => t.length >= 3 && !isShape(t) && !QTY_WORD.test(t) && !QTY_WORD.test(String(t).replace(/ك/g, 'ق')) && !/^\d+$/.test(t) && !/^\d+(\.\d+)?$/.test(t));
    const shown = (out.products || []).slice(0, 10).map(p => new Set(tokenize(`${p.name_ar || ''} ${p.name_en || ''}`)));
    // A word counts as carried when a row says it, not when a row starts with it: «هاي ماكس» does not carry
    // «هاي» for a customer who asked for «هاي فريش».
    const missing = brandWords.filter(w => !shown.some(set => set.has(pkFold(w))));
    // A brand of two words is a phrase: one row carrying «هاي ماكس» and another «فريش واي» is not «هاي فريش».
    if(!missing.length && brandWords.length >= 2){
      const names = (out.products || []).slice(0, 10).map(p => norm(`${p.name_ar || ''} ${p.name_en || ''}`));
      for(let i = 0; i + 1 < brandWords.length; i++){
        const phrase = pkFold(brandWords[i]) + ' ' + pkFold(brandWords[i + 1]);
        if(!names.some(nm => nm.indexOf(phrase) >= 0)){ missing.push(brandWords[i] + ' ' + brandWords[i + 1]); break; }
      }
    }
    if(missing.length){
      out.not_in_catalog = {missing: missing, label: 'مفيش ' + missing.join(' ') + ' عندنا دلوقتي',
        alternatives_label: 'منتجات من نفس النوع'};
      for(const p of (out.products || []).slice(0, 5)){
        if(!p.reason) p.reason = 'نفس النوع، مش براند ' + missing.join(' ');
        p.tier = 'near';
      }
    }
  }
  if(out_alt) out.alternatives = { label: 'بدائل أرخص من نفس النوع', items: out_alt };
  if(out_question) out.question = out_question;
  if(out_twin) out.twin_note = out_twin;
  if(out_families) out.families = out_families;
  if(out_strength_note) out.strength_note = out_strength_note;
  if(out_correction){
    out.correction = out_correction;
    // The repair is a guess the customer can see, so the rows are «قريب من» until they say yes.
    out.near = {corrected: out_correction.corrected, label: out_correction.label + ' دي أقرب حاجة'};
    for(const p of prods.slice(0,5)) p.tier = 'near';
    for(const p of (out.products||[]).slice(0,5)) p.tier = 'near';
  }
  // A number the question carried and the shelf never wrote down is not an exact answer: the rows stay, and
  // they say «قريب من» so a «20 لبوس» never passes for a shelf that has it.
  if(!nearDrop && NUM_DROPPED && (out.products || []).length && tokens.length <= 3) nearDrop = [NUM_DROPPED];
  // «إيه المقاسات اللي عندكم في الزيت» is not a shelf of 170 oils: it is the distinct sizes, with how many rows
  // carry each. The answer is computed from the rows the question already matched.
  if(prods.length){
    const qn = norm(String(q || ''));
    let field = null, label = null;
    if(/مقاس|احجام|أحجام|حجم|قياس|قياسات/.test(qn)){ field = 'size'; label = 'الأحجام المتاحة'; }
    else if(/مارك|براند|برند/.test(qn)){ field = 'brand'; label = 'الماركات المتاحة'; }
    else if(/انواع|أنواع|نوع/.test(qn)){ field = 'form'; label = 'الأنواع المتاحة'; }
    if(field){
      const seen = new Map();
      for(const p of prods){
        const f = idFields(p);
        let vals = [];
        if(field === 'size') vals = [...(f.size || [])];
        else if(field === 'form') vals = f.form ? [f.form] : [];
        else vals = [String(p.brand || norm(String(p.name_ar || p.name || '')).split(/\s+/)[0] || '')].filter(Boolean);
        for(const v of vals){
          const key = String(v).trim();
          if(!key) continue;
          seen.set(key, (seen.get(key) || 0) + 1);
        }
      }
      const values = [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([value, count]) => ({ value, count }));
      if(values.length >= 2) out.agg = { field, label, values, total: prods.length };
    }
  }
  // The shelf's own cleaned brand per row, when the site ships it: «ايه» and «شاي» are not brands.
  if(out.agg && out.agg.field === 'brand'){
    try{
      const BR = await brandsReady();
      if(BR){
        const seen2 = new Map();
        for(const p of prods){
          const b = BR[String(p.id)];
          if(!b) continue;
          seen2.set(b, (seen2.get(b) || 0) + 1);
        }
        const vals = [...seen2.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([value, count]) => ({ value, count }));
        if(vals.length >= 2) out.agg.values = vals;
      }
    }catch(_){}
  }
  // «إيه أرخص حاجة عندكم في اللبن» is a question about a category, not a text match: the candidates come from the
  // category itself (meta.json), then the cheapest three to five rows are the answer.
  if(/ارخص|أرخص/.test(norm(String(q || '')))){
    const qn2 = norm(String(q || ''));
    const words = qn2.split(/\s+/).filter(w => w.length >= 3 && !FILLER.has(w) && !/ارخص|أرخص|حاجه|حاجة|عندكم|فى|في/.test(w));
    const subj = words.length ? words[words.length - 1] : '';
    let catName = null;
    try{
      const SYN = await j('/data/synonyms.json').catch(() => null);
      if(SYN && subj){
        const bare = subj.replace(/^ال/, '');
        catName = SYN[subj] || SYN[bare] || null;
      }
      const META = catName ? await j('/data/meta.json').catch(() => null) : null;
      if(META){
        const idsCat = [];
        for(const k in META){ if(String(META[k][1] || '') === catName) idsCat.push(k); }
        if(idsCat.length){
          const rows = (await loadProds(idsCat.slice(0, 800), 800, fresh)).filter(p => p.price_cents > 0);
          rows.sort((a, b) => a.price_cents - b.price_cents);
          if(rows.length){
            const min = rows[0].price_cents;
            const top = rows.filter(p => p.price_cents === min).slice(0, 5);
            out.cheapest = { category: catName, price_cents: min, price: (min / 100).toFixed(2) + ' ج.م',
              items: top.map(p => ({ id: p.id, name: String(p.name_ar || p.name || ''), price_cents: p.price_cents, merchant_id: p.merchant_id })) };
          }
        }
      }
    }catch(_){}
  }
  if(pkOrder) out.fallback = 'pk_idf';
  if(QTY.qty) out.qty = QTY.qty;
  out.say = sayText(prods, qFields, lad);
  out.choices = choicesOf(prods, 5);
  const cmp = compareTable(prods, 3);
  if(cmp) out.compare = cmp;
  // When the answer already says «مفيش مطابق» («بنادول ٥٠٠»), a row that is not even the same brand is not the closest
  // thing - it is another product. Those rows go below the ones that carry the brand the customer named.
  if(prods.length > 1 && out_strength_note && qStrength.size){
    const qBrand = tokenize(String(qTyped || '')).filter(t => t.length >= 3 && !/[0-9]/.test(t) && !FORM_WORD.test(t) && PK && (PK[pkFold(t)] || []).length > 0);
    if(qBrand.length){
      const sameBrand = p => { const nm = String(p.name_ar || p.name || ''); return qBrand.some(t => nm.indexOf(t) >= 0); };
      const inBrand = prods.filter(sameBrand), other = prods.filter(p => !sameBrand(p));
      if(inBrand.length && other.length) prods = [...inBrand, ...other];
    }
  }
  const clar = stageClarify(prods, qFields, byId);
  // Two choices that are one word after folding («اقراص» / «قرص») are not a choice: do not ask.
  const CANON = {قرص:"قرص",كبسوله:"كبسوله",كيس:"كيس",شريط:"شريط",امبول:"امبول",لبوس:"لبوس",قطره:"قطره",اقراص:"قرص",اقراصه:"قرص",كبسولات:"كبسوله",اكياس:"كيس",شرايط:"شريط",امبولات:"امبول",اقراصا:"قرص",تحاميل:"لبوس",نقط:"قطره"};
  const canon = w => { const raw = String(w||"").trim(); if(CANON[raw]) return CANON[raw]; const t = pkFold(raw).replace(/^ال/,""); return CANON[t] || t; };
  if(clar && Array.isArray(clar.options) && new Set(clar.options.map(o => canon((o && o.label) || o))).size < 2) { /* one real choice */ }
  else if(clar) out.clarify = clar;
  if(prods.length) out.order_line = orderLine(prods[0]);
  if(lad.tiers.length) out.ladder = lad.tiers;
  if(lad.unavailable) out.unavailable = lad.unavailable;
  if(!out.products.length && !out.stores.length){
    const near = await nearFor(q, {fresh, byId, mid});
    if(near) out.near = near;
  }
  return out;
}
// A medicine is a pharmacy row: the drug category the shelf uses, or any row of a pharmacy.
const isDrugRow = (p, byId) => /أدوية|ادويه|دواء/.test(String((p && p.category) || ''))
  || ((byId[p.merchant_id] || {}).sector === 'pharmacy');
// The form words: «بخاخ» or «أقراص» alone says what shape the pack is, never which medicine it is, so they
// are never the word a spelling correction is built on.
// A shape word is never the question, whatever ending it wears: «بخاخ» and «بخاخة» and «بخاخات» are one shelf,
// «كبسولة» and «كبسولات» another. The stem covers the endings, the unit table covers the measures.
// A count is not a brand. «شريطين بنادول» is six Panadols, and a page that says «مفيش شريطين عندنا» beside them
// is telling the customer it did not understand a word it understood perfectly.
const QTY_WORD = /^(?:شريط|شريطين|شرايط|شرائط|علبه|علبتين|علب|تلات|تلاته|ثلاثه|اتنين|اثنين|واحد|واحده|نص|ربع|كيلو|كيلوجرام|كيلوغرام|جرام|جرامات|عبوه|عبوتين|باكت|باكيت|كرتونه|دسته|دستتين|برشامه|برشامين|امبول|امبولات|ازازه|زجاجه|كيس|اكياس|شوال|شكاره)$/u;
const SHAPE_STEM = ['بخا','كبس','اقر','قرص','شرا','حبو','كري','مره','قطر','نقط','حقن','امبو','فيال','لبو','تحا','فوا','سبر','محل','علا','دوا'];
const isShape = (t) => {
  // The tokens arrive folded («اقراص» is «اكراص» here), so the form list is read both ways.
  if(FORM_WORD.test(t) || FORM_WORD.test(String(t).replace(/ك/g, 'ق')) || FILLER.has(t)) return true;
  if(typeof unitOf === 'function' && unitOf(t)) return true;
  return SHAPE_STEM.some(st => t.startsWith(st));
};
const FORM_WORD = /^(?:بخاخ|بخاخه|بخاخات|اقراص|قرص|شراب|كريم|جل|حبوب|دوا|دواء|علاج|سبراي|محلول|انف|انفي|كبسول|كبسوله|كبسولات|مرهم|قطره|نقط|حقن|حقنه|امبول|امبولات|فيال|لبوس|تحاميل|فوار|جرعه|لوشن|لوسيون|سيرم|شامبو|مجم|ملجم|مكجم|ميكروجرام|مل|غم|جم|spray|nasal|tablet|tablets|syrup|cream|gel|capsule|capsules|drops|injection|eye|oral|mg|ml)$/u;
function wholeDrugWords(p, tokens, shops){
  if(!isDrugRow(p,shops) || !tokens.some(w=>w.length>=3&&!FORM_WORD.test(w)&&/\p{L}/u.test(w))) return true;
  const nmStr = `${p.name_ar||p.name||''} ${p.name_en||''} ${p.unit||''}`;
  const name=norm(nmStr).split(' ');
  const ntok=tokenize(nmStr);
  // A unit the customer wrote is the unit the name carries, whatever its spelling: «50 مجم» asked for a row
  // whose name says «50 ملغ» is asking for that row, and the row's own words must not be compared letter by
  // letter where the two sides are the same unit. Every other word is still compared exactly.
  const bare = x => x.replace(/[0-9.]+/g, '');
  const has = w => name.includes(w) || ntok.includes(w) || ntok.some(x=>bare(x) === w)
    || (unitOf(w) !== '' && (name.some(x=>unitOf(x) === unitOf(w)) || ntok.some(x=>unitOf(x) === unitOf(w))))
    || name.some(x=>pkEq(w,x));
  return tokens.every(has);
}
const VOWELS = ['ا', 'ي', 'و', 'ه'];
const ALIKE = {
  'ب': 'تثنمي', 'ت': 'بثنمي', 'ث': 'بتسص', 'ن': 'بتمي', 'م': 'بتن', 'ي': 'بتن',
  'ج': 'حخه', 'ح': 'جخه', 'خ': 'جح', 'ه': 'ةهجح',
  'د': 'ذض', 'ذ': 'دضز', 'ض': 'دذص',
  'ر': 'ز', 'ز': 'رذ', 'س': 'شصث', 'ش': 'سص', 'ص': 'سشض',
  'ط': 'تظ', 'ظ': 'طذ', 'ع': 'غ', 'غ': 'عق', 'ف': 'ق', 'ق': 'فغ',
};
const sameLetters = (a, b) => a.length === b.length && [...a].sort().join('') === [...b].sort().join('');
// Every spelling of one word that is a single slip away from it: the same letters in a different order, one
// letter written twice, one letter missing, one long vowel dropped. Nothing further: a correction is a
// question about the word the customer typed, not a search of the whole catalogue for something similar.
function oneEditWords(tok){
  const L = [...tok], out = [];
  if(L.length < 4) return out;
  for(let i=1;i<L.length;i++) if(L[i]===L[i-1]) out.push(L.slice(0,i).join('') + L.slice(i+1).join(''));
  for(let i=0;i<L.length-1;i++) if(L[i]!==L[i+1]) out.push(L.slice(0,i).join('') + L[i+1] + L[i] + L.slice(i+2).join(''));
  for(let i=0;i<L.length;i++) out.push(L.slice(0,i).join('') + L.slice(i+1).join(''));
  // A dropped long vowel is put back inside the word, never in front of it: the first letter is what the
  // index is read by, and a guess that changes it costs the phone another index file for nothing.
  for(const v of VOWELS) for(let i=1;i<=L.length;i++) if(L[i]!==v) out.push(L.slice(0,i).join('') + v + L.slice(i).join(''));
  // One wrong letter inside the word, as a lower-ranked preview, never an exact result.
  for(let i=1;i<L.length;i++) for(const c of (ALIKE[L[i]] || '')) out.push(L.slice(0,i).join('') + c + L.slice(i+1).join(''));
  const uniq = [...new Set(out)].filter(w => w.length >= 3 && w !== tok);
  return uniq.slice(0, 80);
}
// The whole word only, from the same per-shop index the search reads: a near miss is never a prefix guess.
async function idsForWords(words, fresh, mid){
  const man = await manifestP;
  let acc = null;
  for(const w of words){
    const set = new Set();
    for(const m of man.merchants){
      if(mid && Number(m.id) !== mid) continue;
      const mp = await idxChar(m.id, w[0], fresh);
      const hit = mp && mp[w];
      if(hit) for(const id of hit) set.add(id);
    }
    acc = acc === null ? set : new Set([...acc].filter(x => set.has(x)));
    if(!acc.size) break;
  }
  return acc ? [...acc] : [];
}
const nearScoreCmp = (a, b) => { for(let i=0;i<a.length;i++){ if(a[i]!==b[i]) return a[i]-b[i]; } return 0; };
// The row the customer probably meant, offered as a question. Three at most, and the shelf list itself is
// still empty: the card asks, «مش هو» brings the next one, and nothing is added or opened from here.
async function nearFor(q, opt){
  const fresh = !!(opt && opt.fresh), byId = (opt && opt.byId) || {};
  const mid = opt && opt.mid ? Number(opt.mid) : 0;
  const tokens = norm(cleanQuery(q)).split(' ').filter(Boolean);
  if(!tokens.length || tokens.length>6 || tokens.some(t=>t.length>32)) return null;
  const flixTypo = tokens.some(t=>/^(?:فيلكس|فيليكس)$/u.test(t));
  const validFlix = p => /(?:^| )flix nasal spray(?: |$)/.test(norm(p.name_en || ''));
  const spots = tokens.map((t, i) => (t.length >= 4 && !FORM_WORD.test(t)) ? i : -1).filter(i => i >= 0).slice(0,3);
  if(!spots.length) return null;
  const seen = new Map();
  const offer = (rows, spelling, tier, raw) => {
    const want = norm(spelling).split(' ').filter(Boolean);
    for(const p of rows){
      if((mid && Number(p.merchant_id) !== mid) || p.hidden || !p.in_stock) continue;
      if(flixTypo && !validFlix(p)) continue;
      const words = norm(`${p.name_ar || p.name || ''} ${p.name_en || ''}`).split(' ').filter(Boolean);
      if(!words.length) continue;
      if(!raw && !want.every(w => words.includes(w))) continue;   // the row's own name must carry the word
      const key = words.join(' ');
      const head = words[0] === want[want.length-1];
      // A name that reads «brand form …» is the product itself; one that carries the brand inside a longer
      // name («فليكس فري مساج كريم») is a relative. The question asks about the nearest row first.
      const formNext = head && words[1] && FORM_WORD.test(words[1]) ? 0 : 1;
      const score = [tier, head ? 0 : 1, formNext, p.in_stock ? 0 : 1, key.length];
      const prev = seen.get(key);
      if(!prev || nearScoreCmp(score, prev.score) < 0) seen.set(key, {row: p, score, spelling});
    }
  };
  // An alias must be an exact alias entry, never a fuzzy match against another alias.
  const aliases = await aliasesP.catch(()=>[]);
  for(const alias of aliases || []) if(norm(alias.a) === tokens.join(' ')) {
    offer(await loadProds([alias.p],1,fresh), alias.a, -1, true);
  }
  for(const i of spots){
    for(const alt of oneEditWords(tokens[i])){
      const words = tokens.slice(); words[i] = alt;
      const ids = await idsForWords(words, fresh, mid);
      if(!ids.length) continue;
      const rows = await loadProds(ids, 40, fresh);
      offer(rows, words.join(' '), sameLetters(tokens[i], alt) ? 0 : alt.length === tokens[i].length ? 2 : 1, false);
      // Enough to fill three cards: the rest of the variants would only cost the phone more index files.
      if(seen.size >= 12) break;
    }
    if(seen.size >= 12) break;
  }
  const items = [...seen.values()].sort((a, b) => nearScoreCmp(a.score, b.score)).slice(0, 3).map(({ row, spelling }) => {
    const c = fix(row);
    c.merchant_name = (byId[row.merchant_id] || {}).name || '';
    c.correction = spelling;   // the spelling this row was found under, so the page can show what it answered
    return c;
  });
  if(!items.length) return null;
  return { q: items[0].correction, typed: String(q), items };
}
// One edit per four letters, at most two: enough for a doubled letter or a swapped one, never enough to
// turn one drug name into another.
function editDist(a,b){
  if(a===b) return 0;
  if(Math.abs(a.length-b.length)>3) return 99;
  let prev=[]; for(let j=0;j<=b.length;j++) prev[j]=j;
  for(let i=1;i<=a.length;i++){
    const cur=[i];
    for(let j=1;j<=b.length;j++){
      cur[j]=Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+(a[i-1]===b[j-1]?0:1));
    }
    prev=cur;
  }
  return prev[b.length];
}
async function suggestFor(q){
  try{
    const list = await aliasesP;
    const nq = norm(q);
    if(!list || !list.length || nq.length < 4) return null;
    let best = null;
    for(const it of list){
      const na = norm(it.a);
      if(!na || na === nq) continue;
      const d = editDist(nq, na);
      const allow = na.length >= 7 ? 2 : 1;
      if(d <= allow && (!best || d < best.d)) best = {d, q: it.a, name: it.n || '', p: it.p};
    }
    return best ? {q: best.q, name: best.name, p: best.p} : null;
  }catch(e){ return null; }
}
// The in-shop search box asks for a filtered shelf on every keystroke. It used to call this with a `fresh`
// that the function never took, so the whole filtered branch threw before it drew anything and the box sat
// on "بيدور…" for every word he typed. It takes the flag now, and a shelf that still cannot load answers
// with an empty shelf instead of an error the screen cannot show.
async function doShelf(mid, q, cat, grid, limit, offset){
  try { return await shelf(mid, q, cat, grid, limit, offset, false); }
  catch(e) {
    try { return await shelf(mid, q, cat, grid, limit, offset, true); }
    catch(_) {
      const man = await manifestP.catch(()=>({merchants:[]}));
      const m = (man.merchants||[]).find(x=>x.id===mid) || {};
      const out = { ...m, products:[], total:0, shown:0, offset, limit, has_more:false, soft:true };
      delete out.idxChars; delete out.chunks; delete out.chunkSize;
      return out;
    }
  }
}
async function shelf(mid, q, cat, grid, limit, offset, fresh){
  const man = await manifestP;
  const m = man.merchants.find(x=>x.id===mid);
  if(!m) throw new Error('no merchant');
  const out = { ...m, products:[] };
  delete out.idxChars;
  if(out.grid) out.grid = out.grid.map(g=>Object.assign({}, g, {image: img(g.image)}));
  if(q || cat || grid){
    // filtered shelf: walk this merchant's own index (q) or its chunks (category / tile)
    let rows = [];
    if(q){
      const toks = norm(cleanQuery(q)).split(' ').filter(Boolean);
      let acc=null;
      for(const tok of toks){
        const set=new Set(); const mp=await idxChar(mid, tok[0], fresh);
        if(mp) for(const k in mp) if(mayPrefix(tok) && k.startsWith(tok) && PREF_END.test(k.slice(tok.length))) for(const id of mp[k]) set.add(id);
        acc = acc===null?set:new Set([...acc].filter(x=>set.has(x)));
      }
      rows = (await loadProds([...(acc||[])], 2000, fresh)).filter(p=>wholeDrugWords(p,toks,{[m.id]:m}));
      rows.sort(rankFn(norm(cleanQuery(q))));
    } else {
      for(let i=0;i<m.chunks;i++){
        const arr = await j(`/data/m/${mid}/${i}.json`);
        rows = rows.concat(arr);
      }
    }
    if(cat) rows = rows.filter(p=>p.category===cat);
    if(grid) rows = rows.filter(p=> (p.grid||'')===grid);
    out.total = rows.length;
    out.products = rows.slice(offset, offset+limit).map(fix);
    out.has_more = offset+limit < rows.length;
    out.shown = out.products.length; out.offset=offset; out.limit=limit;
    return out;
  }
  const first = Math.floor(offset/m.chunkSize), last = Math.floor((offset+limit-1)/m.chunkSize);
  let rows=[];
  for(let c=first;c<=last && c<m.chunks;c++){ rows = rows.concat(await j(`/data/m/${mid}/${c}.json`)); }
  const start = offset - first*m.chunkSize;
  const page = rows.slice(start, start+limit).map(fix);
  out.products=page; out.shown=page.length; out.offset=offset; out.limit=limit;
  // The total is what the shop really has. An older snapshot without it would otherwise answer
  // has_more=false on the first page and the shelf would stop at the first batch forever, which is
  // exactly what the storefront did: 40 cards and no way past them. A full page means there may be
  // more; a short page is the end.
  out.total = (typeof m.total === 'number') ? m.total : (offset + page.length + (page.length >= limit ? 1 : 0));
  out.has_more = offset + page.length < out.total;
  return out;
}
const EMPTY_ME = {id:0,name:'',wallet:0,remaining_deliveries:0,assistant_name:null,phone:''};

// The backend. Only what must be real goes there: placing the order, the customer's orders, the
// wallet. Browsing, the basket and the invoice stay in this file.
const API_BASE = 'https://cashloop-api.cashloop.workers.dev';
window.__API_BASE = API_BASE;
const DEVICE = (function(){
  let v = null;
  try { v = localStorage.getItem('cl_dev'); } catch(e){}
  if(!v){ v = 'web-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,10); try { localStorage.setItem('cl_dev', v); } catch(e){} }
  return v;
})();
window.__DEVICE = DEVICE;
// The session lives in this browser and travels as a bearer token, which is the only thing the Worker
// trusts to name a customer. The device id goes along on every call so the basket built before signing
// in is adopted by the account on sign-in, instead of being left behind.
let TOKEN = '';
// The shell keeps its session in localStorage.token and sends it as x-token; read both names so a
// signed-in customer's calls to the live API carry their session instead of going out as a guest.
try { TOKEN = localStorage.getItem('cl_token') || localStorage.getItem('token') || ''; } catch(e){ TOKEN = ''; }
function setToken(t){
  TOKEN = t || '';
  try { if (TOKEN) { localStorage.setItem('cl_token', TOKEN); localStorage.setItem('token', TOKEN); } else { localStorage.removeItem('cl_token'); localStorage.removeItem('token'); } } catch(e){}
}
async function worker(path, method, body){
  const headers = {'content-type':'application/json', 'x-device-id': DEVICE};
  if (TOKEN) headers.authorization = 'Bearer ' + TOKEN;
  const r = await origFetch(API_BASE + path, {
    method: method || 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(()=>({}));
  if(!r.ok){ const e = new Error(d.error || ('خطأ ' + r.status)); e.status = r.status; throw e; }
  return d;
}
const STATUS_AR = {placed:'placed', confirmed:'preparing', packed:'preparing', out_for_delivery:'ready', delivered:'delivered', cancelled:'cancelled', returned:'delivered'};
const orderOut = o => ({
  id: o.id, code: o.public_id, status: STATUS_AR[o.status] || o.status,
  emoji: o.emoji || '🛒', merchant_name: o.merchant_name || '',
  items: (o.items || []).map(i => ({name: i.name_snapshot, qty: i.qty, unit_price: i.unit_price_cents, line: i.line_total_cents})),
  gross: o.subtotal_cents, total: o.total_cents, subtotal: o.subtotal_cents,
  delivery_fee: o.delivery_fee_cents, cash_due: o.subtotal_cents,
  cashback: o.cashback_cents, wallet_used: 0, pass_used: false,
  placed_at: o.placed_at, merchant_count: o.merchant_count,
  returned: null, fulfilment: null, booking_at: null,
});

window.fetch = async function(u, o){
  const url = typeof u==='string' ? u : (u && u.url) || '';
  const method = ((o && o.method) || 'GET').toUpperCase();
  try { const h=(o&&o.headers)||{}; const t=h['x-token']||h['X-Token']||h.Authorization||h.authorization; if(t){ TOKEN=String(t).replace(/^Bearer\s+/i,''); } } catch(e){}
  const body = o && typeof o.body === 'string' ? JSON.parse(o.body) : (o && o.body) || null;
  if(!url.startsWith('/api/')) return origFetch(u,o);
  const [path, qs] = url.slice(5).split('?');
  const params = new URLSearchParams(qs||'');
  const man = await manifestP;
  try{
    if(path==='merchants') return resp(man.merchants.map(m=>{const c=Object.assign({},m); delete c.chunks; delete c.chunkSize; delete c.idxChars; return c;}));
    if(path==='settings') return resp(man.settings);
    // Sign-up and sign-in go to the Worker; the token it returns is what makes the rest of the app
    // belong to that customer. A signed-in "me" is the real account, a guest "me" is the empty one the
    // storefront has always answered with.
    if(path==='auth/register' && method==='POST'){
      const r = await worker('/api/auth/register','POST', body || {});
      if (r && r.token) setToken(r.token);
      // the screen stores this token itself: handing back only the user left localStorage.token
      // empty, so the session lived in memory and a reload signed the customer straight back out.
      return resp({user: r.user, token: r.token});
    }
    if(path==='auth/login' && method==='POST'){
      const r = await worker('/api/auth/login','POST', body || {});
      if (r && r.token) setToken(r.token);
      return resp({user: r.user, token: r.token});
    }
    if(path==='auth/logout' && method==='POST'){
      try { await worker('/api/auth/logout','POST',{}); } catch(e){}
      setToken('');
      return resp({ok:true});
    }
    if(path==='me'){
      if (TOKEN) {
        try {
          const who = await worker('/api/auth/me');
          const w = await worker('/api/wallet').catch(()=>({balance_cents:0}));
          return resp(Object.assign({}, EMPTY_ME, who.user, {wallet: w.balance_cents||0, signed_in:true}));
        } catch(e) { if (e && e.status === 401) setToken(''); }
      }
      try { const w = await worker('/api/wallet'); return resp(Object.assign({}, EMPTY_ME, {wallet: w.balance_cents||0, signed_in:false})); }
      catch(e){ return resp(Object.assign({}, EMPTY_ME, {signed_in:false})); }
    }
    if(path==='wallet'){
      try {
        const w = await worker('/api/wallet');
        // The ledger rows carry what the API actually knows. The screen used to receive only an
        // amount and a note, so every row fell back to "balance used", printed a minus on a credit,
        // and its running balance was NaN because balance_after was never sent at all.
        const entries=(w.entries||[]).map(e=>({
          type:e.type||null, order_id:e.order_id||null, amount:e.amount_cents,
          balance_after:(typeof e.balance_after==='number'&&isFinite(e.balance_after))?e.balance_after:null,
          note:e.note||null, at:e.created_at||null,
        }));
        // Savings are the cashback the customer actually earned, not a hardcoded zero next to a
        // balance that is not zero. Delivery savings need order data this layer does not read.
        const now=new Date(), ym=now.toISOString().slice(0,7), y=ym.slice(0,4);
        const earned=entries.filter(e=>e.type==='EARN');
        const sum=a=>a.reduce((n,e)=>n+Math.abs(Number(e.amount)||0),0);
        const inRange=f=>sum(earned.filter(f));
        const cashback=sum(earned);
        return resp({available: w.balance_cents||0, held:0,
          savings:{total:cashback,cashback,delivery:0,
            this_month:inRange(e=>String(e.at||'').slice(0,7)===ym),
            this_year:inRange(e=>String(e.at||'').slice(0,4)===y)},
          entries});
      } catch(e){ return resp({available:0,held:0,savings:{total:0,cashback:0,delivery:0,this_month:0,this_year:0},entries:[]}); }
    }
    if(/^orders\/[A-Za-z0-9-]+\/cancel$/.test(path) && method==='POST'){
      return resp(await worker('/api/' + path, 'POST', body));
    }
    // The order button: the cart lives in this browser, so the lines it is showing go to the
    // Worker's direct endpoint, which puts them in the customer's one open basket and places
    // the order in the same request. The idempotency key travels with it, so a double tap is
    // one order.
    if(path==='orders/direct' && method==='POST'){
      const b = body || {};
      const items = (b.items||[]).map(it=>({ product_id: it.product_id, merchant_id: it.merchant_id, qty: it.qty, variant_id: it.variant_id || null }));
      return resp(await worker('/api/orders/direct','POST',{
        items, address: b.address || null, payment: b.payment || 'cash',
        idem_key: b.idem_key || b.idemKey || null,
        shown_total: b.shown_total || null,
      }));
    }
    if(path==='orders' && method==='GET'){
      try { return resp((await worker('/api/orders')).map(orderOut)); } catch(e){ return resp([]); }
    }
    if(path==='pack') return resp({purchases:[],summary:{bought:0,remaining:0,used:0,last_used_at:null}});
    // the delivery pass belongs to the signed-in customer, so it is always the live API that answers
    if(path==='pass' && method==='GET') return resp(await worker('/api/pass'));
    if(path==='offers'||path==='orders'||path==='prescriptions') return resp([]);
    if(path==='consult/specialties') return resp([]);
    if(path==='search') return resp(await doSearch(params.get('q')||'', params.get('m')));
    const clean = v => { v = String(v||'').trim(); return (v==='undefined'||v==='null'||v==='all'||v==='false') ? '' : v; };
    const mm = path.match(/^merchants\/(\d+)$/);
    if(mm) return resp(await doShelf(+mm[1], clean(params.get('q')), clean(params.get('category')), clean(params.get('grid')),
        Math.min(+(params.get('limit')||24)||24, 120), Math.max(+(params.get('offset')||0)||0, 0)));
    // A product page is answered from the same bucket data the shelf is drawn from: the row, its photo and its price.
    // Only a row this snapshot does not carry goes on to the live API.
    const pm = path.match(/^p\/(\d+)\/(\d+)$/);
    if(pm){
      const rows = await loadProds([+pm[2]], 1, false, true);
      if(rows.length && String(rows[0].merchant_id) === pm[1]){
        // The page draws the shop it belongs to and decides from the shop whether to advertise cashback,
        // so the answer carries the merchant too. Without it the route read an undefined shop, threw, and
        // the page came up empty - no photo, no name, no add button. The units the row sells come with it.
        const man = await manifestP;
        const mc = Object.assign({}, (man.merchants||[]).find(x => String(x.id) === pm[1]) || {});
        delete mc.chunks; delete mc.chunkSize; delete mc.idxChars;
        return resp({ product: fix(rows[0]), merchant: mc, variants: rows[0].variants || [] });
      }
    }
    // Anything the static layer does not answer itself - the assistant, a product page, the savings
    // meter - goes to the live API, so the preview answers with the real catalogue and the real reply.
    // tts is the spoken reply: the phone asks for the answer's audio here, and it comes from the Worker
    // with the key that never reaches the browser.
    if(/^(assistant|tts|p\/|customer\/|me\/|consult)/.test(path)) return resp(await worker('/api/'+path+(qs?'?'+qs:''), method, body));
    return resp({error:'النسخة التجريبية الثابتة: الخدمة دي مش متاحة هنا'}, 503);
  }catch(e){
    // Keep the live API's own status: a 401 is 'sign in', not a broken network, and the page says so.
    return resp({error: e.message || 'تعذر تحميل البيانات'}, (e && e.status) || 500);
  }
};
window.__PREVIEW = true;
// The storefront's screens call these directly: sign in, sign up, sign out, and read who is signed in.
window.__auth = {
  signIn: (identifier, password) => window.fetch('/api/auth/login', {method:'POST', body: JSON.stringify({identifier, password})}).then(r=>r.json()),
  signUp: (phone, name, password) => window.fetch('/api/auth/register', {method:'POST', body: JSON.stringify({phone, name, password})}).then(r=>r.json()),
  signOut: () => window.fetch('/api/auth/logout', {method:'POST', body: '{}'}).then(r=>r.json()),
  whoami: () => window.fetch('/api/me').then(r=>r.json()),
  token: () => TOKEN,
};
})();
