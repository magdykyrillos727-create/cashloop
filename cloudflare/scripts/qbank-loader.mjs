// The question bank loader. The bank is split into 256 equal piles by a hash of the question's key, so the pile
// number is computed, not looked up: one request per question, no index, no fallback, no 404.
//
//   const bank = createQbank({ fetchJson: j });        // fetchJson('/data/qbankh/177.json') -> object
//   await bank.ready('بنادول 500');                     // loads the one pile that could hold it
//   const hit = bank.match('بنادول 500');               // {filter, score, ambiguous, rec} or null
//
export const QBANK_PILES = 256;
export function qbankHash(skel, piles = QBANK_PILES){
  let h = 0;
  for(let i = 0; i < skel.length; i++) h = (h * 31 + skel.charCodeAt(i)) % 100000;
  return h % piles;
}
// The key is the question with its spaces taken out: «بنادول 500» and «بنادول500» are the same question.
export function keyOf(text){ return String(text||'').replace(/\s+/g,''); }
export function createQbank({ fetchJson, base = '/data/qbankh', version = 'qbank-v1', piles = QBANK_PILES } = {}){
  const loaded = new Map();     // pile number -> promise
  const map = new Map();        // skel -> record
  const fileName = n => String(n).padStart(3, '0') + '.json';

  function loadPile(n){
    if(!loaded.has(n)) loaded.set(n, fetchJson(base + '/' + fileName(n)).then(m => {
      if(!m || m.v !== version || !m.q) return null;
      for(const k in m.q) if(!map.has(k)) map.set(k, m.q[k]);
      return m;
    }).catch(() => null));
    return loaded.get(n);
  }
  async function ready(skel){
    skel = keyOf(skel);
    if(!skel) return 0;
    await loadPile(qbankHash(skel, piles));
    return map.size;
  }
  function tri(a, b){
    const g = s => { const out = new Set(); const t = '  ' + s + '  '; for(let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3)); return out; };
    const A = g(a), B = g(b); if(!A.size || !B.size) return 0;
    let hit = 0; for(const x of A) if(B.has(x)) hit++;
    return (2 * hit) / (A.size + B.size);
  }
  function match(raw){
    const skel = keyOf(raw);
    if(!skel || !map.size) return null;
    if(map.has(skel)) return {filter: map.get(skel).filter, score: 1, ambiguous: false, rec: map.get(skel)};
    const sorted = k => k.split(' ').sort().join(' ');
    const target = sorted(skel);
    for(const [k, v] of map) if(sorted(k) === target) return {filter: v.filter, score: 0.9, ambiguous: false, rec: v};
    let best = null;
    for(const [k, v] of map){
      if(Math.abs(k.length - skel.length) > 6) continue;
      const s = tri(k, skel);
      if(s >= 0.8 && (!best || s > best.score)) best = {filter: v.filter, score: +s.toFixed(3), ambiguous: false, rec: v};
    }
    return best;
  }
  return {ready, match, size: () => map.size, pilesLoaded: () => loaded.size};
}
