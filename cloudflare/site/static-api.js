/* Cashloop static preview API: serves the catalogue, shelves and instant search from static files.
   The app's own screens run unchanged; only its /api calls are answered here. */
(function(){
const IMG_BASE = window.__IMG_BASE || '';   // '' = images served from this site, or an absolute origin
const origFetch = window.fetch.bind(window);
const cache = new Map();
// A file that fails once must not stay failed for the rest of the session: the failure is dropped from the
// cache so the next ask goes back to the network, and `fresh` asks for a copy no cache has seen.
const j = async (u, fresh) => {
  const key = fresh ? u + (u.includes('?') ? '&' : '?') + 'cb=' + Date.now() : u;
  if(cache.has(key)) return cache.get(key);
  const p = origFetch(key).then(r => { if(!r.ok) throw new Error(u+' '+r.status); return r.json(); });
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
};
const manifestP = j('/data/manifest.json');
// The spellings we wrote down ourselves, one per product. Only this list may produce a "did you mean".
const aliasesP = j('/data/aliases.json').catch(() => []);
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
const FILLER = new Set(['عايز','عاوز','عايزه','عاوزة','محتاج','محتاجه','ممكن','لو','سمحت','فضلك','من','ارسل','ارسلي','شرب','هات','اديني','عندكم','عندك','فيه','في','بليز','please','ابعت','ابعته','بتاع','بتاعة','بتاعي','دوا','دواء','علاج','حاجه','حاجة','اللي','انا','انت','هو','هي','ياريت','بقى','كمان','برضه']);
// Off the ends of a word, never out of the middle of it: the point in 12.5 belongs to the number.
const EDGE_PUNCT = /^[.,!?;:،؛؟'"«»()\[\]{}\-–—_*\/\\|+=~`^%$#@&<>…]+|[.,!?;:،؛؟'"«»()\[\]{}\-–—_*\/\\|+=~`^%$#@&<>…]+$/g;
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
const foldWord = w => String(w||'').toLowerCase()
  .replace(ARABIC_DIGITS, d => String(d.charCodeAt(0) & 15))
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[\u0623\u0625\u0622\u0671]/g,'\u0627')
  .replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647')
  .replace(/\u0624/g,'\u0648').replace(/\u0626/g,'\u064A');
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
const mayPrefix = t => t.length >= 3 || !FILLER.has(t);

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
async function searchIds(tokens, fresh, mid){
  const man = await manifestP;
  const chars = [...new Set(tokens.map(t=>t[0]))];
  let acc = null;
  for(const tok of tokens){
    // a whole word that is the query beats a word that merely starts with it:
    // searching "لبن" must find milk before "خبز لبناني".
    const exact = new Set(), pref = new Set();
    const u = unitOf(tok);
    // A unit is looked up under every first letter its spellings start with ("مجم" and "mg"), and the
    // word a customer is still typing still answers as a prefix - but a prefix never crosses into a unit of
    // another kind: "مل" must not reach "ملغ", which is a milligram.
    const chars = u ? [...new Set([tok[0], ...UNIT_KEYS.filter(k=>UNIT_ALIAS[k]===u).map(k=>k[0])])] : [tok[0]];
    for(const m of man.merchants){
      if(mid && Number(m.id)!==Number(mid)) continue;
      for(const ch of chars){
        const mp = await idxChar(m.id, ch, fresh);
        if(!mp) continue;
        for(const k in mp){
          const ku = unitOf(k);
          if(k===tok || (u && ku===u)){ for(const id of mp[k]) exact.add(id); }
          else if(mayPrefix(tok) && k.startsWith(tok) && !(ku && ku!==u)){ for(const id of mp[k]) pref.add(id); }
        }
      }
    }
    const set = new Set([...exact, ...[...pref].filter(x=>!exact.has(x))]);
    acc = acc===null ? set : new Set([...acc].filter(x=>set.has(x)));
    if(!acc.size) break;
  }
  return acc ? [...acc] : [];
}
async function loadProds(ids, limit, fresh){
  const man = await manifestP; const NB = man.buckets;
  const take = ids.slice(0, limit);
  const buckets = [...new Set(take.map(i=>i%NB))];
  const maps = await Promise.all(buckets.map(b=>j(`/data/p/${b}.json`, fresh)));
  const all = Object.assign({}, ...maps);
  return take.map(i=>all[String(i)]).filter(Boolean);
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
async function doSearch(q, mid){
  // Search answers or it says nothing was found - it never hands the screen an error. A shard that will not
  // load is asked for once more past every cache, and if it still will not come, the answer is an empty list
  // rather than a failure the customer has to read.
  try { return await searchOnce(q, false, mid); }
  catch(e) {
    try { return await searchOnce(q, true, mid); } catch(_) { return { products: [], stores: [], soft: true }; }
  }
}
async function searchOnce(q, fresh, mid){
  const man = await manifestP;
  const cq = norm(cleanQuery(q));
  const tokens = cq.split(' ').filter(t=>t.length>=1);
  const stores = man.merchants.filter(m=>norm(m.name).includes(cq) || norm(m.sector_ar||'').includes(cq));
  if(!tokens.length) return {products:[],stores};
  const ids = await searchIds(tokens, fresh, mid);
  // The results page shows a hundred and twenty at most. When the index holds more than that, say so
  // rather than printing a total we never counted: the number under the list must be a number we have.
  const CAP = 120;
  const byId = Object.fromEntries(man.merchants.map(m=>[m.id,m]));
  let prods = (await loadProds(ids, CAP, fresh)).filter(p=>wholeDrugWords(p,tokens,byId));
  // A strength the question states narrows the candidates to that strength: «اوست 60 مجم» must not come back
  // with the 30 mg box on top. It only ever narrows a list that already has rows, so it can never turn an
  // answer into nothing, and it reads both sides with the unit table above - «ملغ» in the question and «مجم»
  // on the shelf are the same strength, «مل» is not.
  const qStrength = strengths(cq);
  if (qStrength.size && prods.length) {
    const keep = prods.filter(p => {
      const ps = strengths(`${p.name_ar||p.name||''} ${p.unit||''}`);
      return ps.size && [...qStrength].some(x => ps.has(x));
    });
    if (keep.length) prods = keep;
  }
  const nq = cq;
  prods.sort(rankFn(nq));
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
  const out = {products: prods.map(p=>{ const c=fix(p); c.merchant_name=(byId[p.merchant_id]||{}).name||''; return c; }), stores,
    found: ids.length, capped: ids.length > CAP, loose: wasLoose};
  // Nothing found is not the end of the sentence, and it is not a dead end either: the same word with one
  // letter moved, missing, doubled or added is looked up, and the row it finds is offered as a card with a
  // question. The list itself stays empty - the customer answers, the shelf never picks for them.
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
const FORM_WORD = /^(?:بخاخ|بخاخه|بخاخات|اقراص|قرص|شراب|كريم|جل|حبوب|دوا|دواء|علاج|سبراي|محلول|انف|انفي|كبسول|كبسوله|كبسولات|مرهم|قطره|نقط|حقن|حقنه|امبول|امبولات|فيال|لبوس|تحاميل|فوار|جرعه|مجم|ملجم|مكجم|ميكروجرام|مل|غم|جم|spray|nasal|tablet|tablets|syrup|cream|gel|capsule|capsules|drops|injection|eye|oral|mg|ml)$/u;
function wholeDrugWords(p, tokens, shops){
  if(!isDrugRow(p,shops) || !tokens.some(w=>w.length>=3&&!FORM_WORD.test(w)&&/\p{L}/u.test(w))) return true;
  const name=norm(`${p.name_ar||p.name||''} ${p.name_en||''} ${p.unit||''}`).split(' ');
  // A unit the customer wrote is the unit the name carries, whatever its spelling: «50 مجم» asked for a row
  // whose name says «50 ملغ» is asking for that row, and the row's own words must not be compared letter by
  // letter where the two sides are the same unit. Every other word is still compared exactly.
  const has = w => name.includes(w) || (unitOf(w) !== '' && name.some(x=>unitOf(x) === unitOf(w)));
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
        if(mp) for(const k in mp) if(mayPrefix(tok) && k.startsWith(tok)) for(const id of mp[k]) set.add(id);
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
      const rows = await loadProds([+pm[2]], 1);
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
