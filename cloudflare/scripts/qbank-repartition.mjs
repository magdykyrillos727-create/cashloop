// Shards sized for the phone: a question must never pull a 16 MB file to answer. The key is the first three letters
// of the question's key, and a shard that is still too big splits by the next letter until it fits.
import fs from 'node:fs'; import zlib from 'node:zlib';
const SRC='/workspace/clnew/data/qbank';
const OUT='/workspace/clnew/data/qbank3';
const CAP=250*1024, TINY=8*1024;
const recs=[];
for(const f of fs.readdirSync(SRC)){
  const s=JSON.parse(fs.readFileSync(SRC+'/'+f,'utf8'));
  for(const k in s.q) recs.push([k, s.q[k]]);
}
const hexOf = ch => ch.codePointAt(0).toString(16);
const keyFor = (skel, n) => [...skel].slice(0,n).map(hexOf).join('_');
function group(list, n){
  const m=new Map();
  for(const [k,v] of list){ const key=keyFor(k,n); if(!m.has(key)) m.set(key,[]); m.get(key).push([k,v]); }
  return m;
}
const final=new Map();   // filename -> records
function place(list, n){
  const g=group(list,n);
  for(const [key, items] of g){
    const size=Buffer.byteLength(JSON.stringify(Object.fromEntries(items.map(([k,v])=>[k,v]))));
    if(size>CAP && n<8){ place(items, n+1); }
    else final.set(key, items);
  }
}
place(recs, 3);
// Tiny shards go into one misc file per first letter, so a phone never asks for a thousand little files.
const tiny=[];
for(const [key, items] of [...final]){
  const size=Buffer.byteLength(JSON.stringify(Object.fromEntries(items.map(([k,v])=>[k,v]))));
  if(size < TINY){ tiny.push(...items); final.delete(key); }
}
for(const [key, items] of group(tiny, 1)){
  const size=Buffer.byteLength(JSON.stringify(Object.fromEntries(items.map(([k,v])=>[k,v]))));
  if(size>CAP) place(items, 3);            // a pile of small shards can still be a big file: split it like the rest
  else final.set('misc_'+key, items);
}
fs.rmSync(OUT,{recursive:true,force:true}); fs.mkdirSync(OUT,{recursive:true});
let raw=0, gz=0; const sizes=[];
for(const [key, items] of final){
  const body={v:'qbank-v1', gen:'all-sections-2026-12-19', q:Object.fromEntries(items)};
  const t=JSON.stringify(body); fs.writeFileSync(OUT+'/'+key+'.json', t);
  const b=Buffer.byteLength(t); raw+=b; gz+=zlib.gzipSync(t).length; sizes.push([key,b]);
}
sizes.sort((a,b)=>b[1]-a[1]);
const med=sizes[Math.floor(sizes.length/2)][1];
console.log(JSON.stringify({files:sizes.length, records:recs.length, rawMB:+(raw/1048576).toFixed(2), gzMB:+(gz/1048576).toFixed(2),
  largestKB:Math.round(sizes[0][1]/1024), largest:sizes[0][0], medianKB:Math.round(med/1024), smallestKB:Math.round(sizes[sizes.length-1][1]/1024),
  overCap:sizes.filter(s=>s[1]>CAP).length, top5:sizes.slice(0,5).map(s=>s[0]+':'+Math.round(s[1]/1024)+'K')}, null, 1));
