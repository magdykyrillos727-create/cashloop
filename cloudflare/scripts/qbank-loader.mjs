// The question bank loader. One file per question, cached for the session, and never the same file twice: the index
// says which file holds a question's key, so a question costs one small request instead of a guess and a 404.
//
//   const bank = createQbank({ fetchJson: j, base: '/data/qbank' });
//   await bank.ready('بنادول');              // loads the shard that could hold this word
//   const hit = bank.match('بنادول 500');     // {filter, score, ambiguous} or null
//
export function createQbank({ fetchJson, base = '/data/qbank', version = 'qbank-v1' } = {}){
  const files = new Map();       // filename -> promise
  const byTwo = new Map();       // two-letter prefix -> [file keys]
  let index = null, indexP = null;
  const map = new Map();         // skel -> record
  const hex = ch => ch.codePointAt(0).toString(16);
  const prefix = (skel, n) => [...skel].slice(0, n).map(hex).join('_');

  function loadIndex(){
    if(!indexP) indexP = fetchJson(base + '/index.json').then(m => {
      if(!m || m.v !== version || !m.keys) return null;
      index = m;
      for(const two in m.keys) byTwo.set(two, m.keys[two].map(x => x.k).sort((a, b) => b.split('_').length - a.split('_').length));
      return m;
    }).catch(() => null);
    return indexP;
  }
  function loadFile(name){
    if(!files.has(name)) files.set(name, fetchJson(base + '/' + name + '.json').then(m => {
      if(!m || m.v !== version || !m.q) return null;
      for(const k in m.q) if(!map.has(k)) map.set(k, m.q[k]);
      return m;
    }).catch(() => null));
    return files.get(name);
  }
  // The files that could hold this word: the longest prefix the index knows, the misc pile for its first letter, and
  // the plain two-letter file for very short words.
  function filesFor(skel){
    const out = [];
    if(!skel) return out;
    const two = prefix(skel, 2);
    const candidates = byTwo.get(two) || [];
    const p = prefix(skel, 3);
    const hit = candidates.find(k => p === k || p.startsWith(k + '_'));
    if(hit) out.push(hit);
    const first = hex([...skel][0] || '0');
    out.push('misc_' + first);
    if(!hit) out.push(two);
    return out;
  }
  async function ready(word){
    await loadIndex();
    for(const name of filesFor(word)) await loadFile(name);
    return map.size;
  }
  function tri(a, b){
    const g = s => { const out = new Set(); const t = '  ' + s + '  '; for(let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3)); return out; };
    const A = g(a), B = g(b); if(!A.size || !B.size) return 0;
    let hit = 0; for(const x of A) if(B.has(x)) hit++;
    return (2 * hit) / (A.size + B.size);
  }
  function match(skel){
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
  return {ready, match, size: () => map.size, filesLoaded: () => files.size};
}
