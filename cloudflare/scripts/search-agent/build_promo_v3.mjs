import fs from 'node:fs'; import zlib from 'node:zlib';
const ROOT='/workspace/clnew/data';
const fold = w => String(w||'')
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و')
  .replace(/[چگ]/g,'ج').replace(/ق/g,'ك').replace(/ط/g,'ت').replace(/ث/g,'س').replace(/[ذظض]/g,'ز');
const v=JSON.parse(fs.readFileSync('/workspace/clvar/catalogue_variants.json','utf8'));
const INS=JSON.parse(fs.readFileSync('/workspace/clvar/catalogue_insert.json','utf8'));
const pk=JSON.parse(fs.readFileSync(ROOT+'/pk_v.json','utf8'));
const rows=JSON.parse(fs.readFileSync(ROOT+'/r.json','utf8'));
const wc=new Map(), wcats=new Map(), brandN=new Map(), brandCat=new Map();
for(const id in rows){
  const name=String(rows[id][0]||''), cat=rows[id][3]||'';
  const toks=[...new Set(name.split(/\s+/).filter(Boolean))];
  for(const w of toks){ wc.set(w,(wc.get(w)||0)+1); if(!wcats.has(w)) wcats.set(w,new Map()); const m=wcats.get(w); m.set(cat,(m.get(cat)||0)+1); }
  const t=name.split(/\s+/)[0]; if(t){ brandN.set(t,(brandN.get(t)||0)+1); if(!brandCat.has(t)) brandCat.set(t,new Map()); const m=brandCat.get(t); m.set(cat,(m.get(cat)||0)+1); }
}
const topCat=m=>[...m.entries()].sort((a,b)=>b[1]-a[1])[0][0];
const ed=(a,b,maxD)=>{ if(Math.abs(a.length-b.length)>maxD) return maxD+1; let prev=[]; for(let j=0;j<=b.length;j++) prev[j]=j;
  for(let i=1;i<=a.length;i++){ const cur=[i]; let best=cur[0]; for(let j=1;j<=b.length;j++){ const c=a[i-1]===b[j-1]?0:1; cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+c); if(cur[j]<best)best=cur[j]; } if(best>maxD) return maxD+1; prev=cur; } return prev[b.length]; };
const shards=new Map();
const add=(brand, f)=>{
  if(!f) return; const h=f.codePointAt(0).toString(16);
  if(!shards.has(h)) shards.set(h,{v:{},b:{},x:{}});
  const sh=shards.get(h);
  if(!sh.b[brand]) sh.b[brand]=v.brands[brand]||[];
  sh.v[f]=brand;
};
let kept=0;
for(const key in v.variants){
  const brand=v.variants[key]; const b0=brand.split(' ')[0];
  const f=fold(key); if(!f) continue;
  if(pk[f]) continue;
  if((wc.get(key)||0) > 20) continue;
  if(Math.min(ed(key,b0,2), ed(key,brand,2)) > 2) continue;
  add(brand,f); kept++;
}
// The insertions: only a word the shelf already knows, and only when the brand lives in another section - «سيفن» is
// a cream's word and the customer meant the soft drink. Everything else is noise.
let insKept=0;
for(const cand in INS){
  const brand=INS[cand]; const b0=brand.split(' ')[0];
  const f=fold(cand); if(!f || !pk[f]) continue;
  if((brandN.get(b0)||0) < 3) continue;
  const bc=brandCat.has(b0)?topCat(brandCat.get(b0)):null; const cats=wcats.get(cand);
  if(!bc || !cats) continue;
  const total=[...cats.values()].reduce((a,b)=>a+b,0);
  if((cats.get(bc)||0)/total > 0.5) continue;
  add(brand,f);
  // The shelf's own word for another section: kept apart because it may only be offered when the rows on the page
  // come from a different section, and the section travels with it.
  const h=f.codePointAt(0).toString(16); shards.get(h).x[f]=[brand,bc]; insKept++;
}
fs.rmSync(ROOT+'/promo3',{recursive:true,force:true}); fs.mkdirSync(ROOT+'/promo3',{recursive:true});
let raw=0,gz=0,list=[];
for(const [h,sh] of [...shards].sort()){
  const s=JSON.stringify(sh); fs.writeFileSync(ROOT+'/promo3/'+h+'.json', s);
  const r=Buffer.byteLength(s), g=zlib.gzipSync(s).length; raw+=r; gz+=g;
  list.push({file:h+'.json',raw:r,gz:g,variants:Object.keys(sh.v).length});
}
list.sort((a,b)=>b.raw-a.raw);
console.log('shards',list.length,'variants',kept,'+ insertions',insKept);
console.log('total raw KB',Math.round(raw/1024),'gz KB',Math.round(gz/1024));
console.log('top3',list.slice(0,3).map(x=>`${x.file} ${Math.round(x.raw/1024)}K/${Math.round(x.gz/1024)}g`).join(' · '));
const sh=JSON.parse(fs.readFileSync(ROOT+'/promo3/633.json','utf8'));
console.log('سيفن ->', sh.v['سيفن']||'—','| سفن cat:', sh.c['سفن'], '| ids', (sh.b['سفن']||[]).length);
fs.writeFileSync('/workspace/clvar/promo3_list.json',JSON.stringify(list,null,1));
