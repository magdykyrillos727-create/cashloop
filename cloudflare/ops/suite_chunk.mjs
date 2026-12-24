import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync, appendFileSync } from 'node:fs';
const here='/tmp/cl/cloudflare';
const files=readdirSync(here).filter(f=>/^test_.*\.mjs$/.test(f)).sort();
const start=Number(process.argv[2]||0);
const budgetMs=Number(process.argv[3]||85000);
const known=new Set(readFileSync(here+'/ops/known-red.txt','utf8').split('\n').map(l=>l.split('#')[0].trim()).filter(Boolean));
const t0=Date.now(); let i=start;
for(; i<files.length; i++){
  if(Date.now()-t0>budgetMs) break;
  const f=files[i]; const s=Date.now();
  const r=spawnSync(process.execPath,[f],{cwd:here,encoding:'utf8'});
  const ms=Date.now()-s; const ok=r.status===0;
  const line=`${ok?'PASS':'FAIL'}\t${f}\t${ms}ms\t${known.has(f)?'known-red':''}`;
  appendFileSync('/tmp/suite.log', line+'\n');
  console.log(line);
}
console.log('NEXT', i, 'of', files.length);
