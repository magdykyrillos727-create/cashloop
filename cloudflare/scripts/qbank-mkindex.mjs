import fs from 'node:fs';
const DIR='/workspace/clnew/data/qbank3';
const files=fs.readdirSync(DIR).filter(f=>f.endsWith('.json'));
const byTwo=new Map();
let bytes=0;
for(const f of files){
  const key=f.replace(/\.json$/,'');
  if(key.startsWith('misc_')) continue;
  const parts=key.split('_');
  const two=parts.slice(0,2).join('_');
  if(!byTwo.has(two)) byTwo.set(two,[]);
  byTwo.get(two).push({k:key, d:parts.length});
}
const out={v:'qbank-v1', gen:'all-sections-2026-12-19', keys:Object.fromEntries(byTwo)};
const t=JSON.stringify(out);
fs.writeFileSync(DIR+'/index.json', t);
console.log('index KB', Math.round(Buffer.byteLength(t)/1024), 'two-char groups', byTwo.size, 'files', files.length);
