// The bank split into 256 equal piles by a hash of the question's key. No index and no fallback: the pile number is
// computed, so a question costs exactly one request and the piles are all the same size.
import fs from 'node:fs'; import zlib from 'node:zlib';
const SRC='/workspace/clnew/data/qbank';
const OUT='/workspace/clnew/data/qbankh';
const N=256;
export const hashOf = s => { let h = 0; for(let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100000; return h % N; };
const piles = new Map();
for(let i = 0; i < N; i++) piles.set(i, {});
for(const f of fs.readdirSync(SRC)){
  const s = JSON.parse(fs.readFileSync(SRC+'/'+f,'utf8'));
  for(const k in s.q) piles.get(hashOf(k))[k] = s.q[k];
}
fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT,{recursive:true});
let raw=0, gz=0; const sizes=[];
for(const [i, q] of piles){
  const name = String(i).padStart(3,'0');
  const t = JSON.stringify({v:'qbank-v1', gen:'all-sections-2026-12-19', q});
  fs.writeFileSync(OUT+'/'+name+'.json', t);
  const b=Buffer.byteLength(t), g=zlib.gzipSync(t).length; raw+=b; gz+=g; sizes.push([name,b,g,Object.keys(q).length]);
}
sizes.sort((a,b)=>b[1]-a[1]);
const avg = Math.round(raw/sizes.length/1024);
console.log(JSON.stringify({files:sizes.length, records:sizes.reduce((a,b)=>a+b[3],0), rawMB:+(raw/1048576).toFixed(2), gzMB:+(gz/1048576).toFixed(2),
  largest:sizes[0][0]+' '+Math.round(sizes[0][1]/1024)+'K/'+Math.round(sizes[0][2]/1024)+'g', smallestKB:Math.round(sizes[sizes.length-1][1]/1024),
  avgKB:avg, avgGzKB:Math.round(gz/sizes.length/1024), medianKB:Math.round(sizes[Math.floor(sizes.length/2)][1]/1024)}, null, 1));
