import fs from 'node:fs';
import {boot} from '/tmp/kit/harness.mjs';
const from=Number(process.argv[2]||0), to=Number(process.argv[3]||1000), out=process.argv[4]||'/tmp/page.jsonl';
const set=JSON.parse(fs.readFileSync('/tmp/kit/voice_full.json','utf8'));
const search=boot('static-api.js');
const fd=fs.openSync(out,'a');
for(let i=from;i<Math.min(to,set.length);i++){
  const it=set[i]; const j=await search(it.q);
  const ids=(j.products||[]).map(x=>String(x.id)); const k=ids.indexOf(String(it.exp_id));
  const isNear=!!j.near;
  fs.writeSync(fd, JSON.stringify({i, id:String(it.exp_id), rank:k, n:ids.length, near:isNear, top:ids.slice(0,3)})+'\n');
}
fs.closeSync(fd);
console.log('done',from,to);
