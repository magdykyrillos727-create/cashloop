import fs from 'node:fs';
import path from 'node:path';
const DB='/tmp/bench.db', DATA='/tmp/cl/cloudflare/site/out/data';
const from=Number(process.argv[2]||0), to=Number(process.argv[3]||50), out=process.argv[4]||'/tmp/w200.json';
const realFetch=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{const u=String(url&&url.url?url.url:url);const m=/\/data\/([^?#]+)/.exec(u);
 if(m){const p=path.join(DATA,decodeURIComponent(m[1]));if(fs.existsSync(p))return new Response(fs.readFileSync(p),{status:200,headers:{'content-type':'application/json'}});return new Response('{}',{status:404});}
 return realFetch(url,opts);};
const {default:worker}=await import('/tmp/cl/cloudflare/src/index.js');
const {DatabaseSync}=await import('node:sqlite');
const sqlite=new DatabaseSync(DB,{readOnly:true});
const stmt=(sql)=>{let a=[];const st={bind(...x){a=x;return st;},async first(){return sqlite.prepare(sql).get(...a)??null;},async all(){return{results:sqlite.prepare(sql).all(...a)};},async run(){return{success:true,meta:{changes:0}};}};return st;};
const kv=()=>({get:async()=>null,put:async()=>{},delete:async()=>{},list:async()=>({keys:[]})});
const env={DB:{prepare:stmt,batch:async()=>[],exec:async()=>{}},SEARCH_CORE:'1',AI_SEARCH_INDEX:'1',SITE_ORIGIN:'https://cashloop.pages.dev',TTS_ENABLED:'1',LIVE_TEST:'1',CACHE:kv(),KV:kv(),SESSIONS:kv(),CASHLOOP_BANK:kv(),BANK:kv(),BUCKET:kv(),ASSETS:kv()};
const set=JSON.parse(fs.readFileSync('/tmp/kit/voice_full.json','utf8'));
let n=0,top1=0,top5=0,zero=0,silent=0,near=0,nearWrong=0;
const misses=[]; const recs=[];
for(let i=from;i<Math.min(to,set.length);i++){
  const it=set[i];
  const req=new Request('https://x/api/assistant',{method:'POST',headers:{'content-type':'application/json','x-device-id':'bench-1'},body:JSON.stringify({q:it.q})});
  let j={}; try{ const res=await worker.fetch(req,env,{waitUntil(){},passThroughOnException(){}}); j=await res.json(); }catch(e){ j={results:[]}; }
  const ids=(j.results||[]).map(x=>String(x.product_id));
  const ans=String(j.answer||'');
  const isNear=/قريب|تقصد/.test(ans)||(Array.isArray(j.options)&&j.options.length>0);
  const k=ids.indexOf(String(it.exp_id)); n++;
  if(!ids.length){zero++; if(!ans) silent++; continue;}
  if(k===0){top1++;top5++;continue;}
  if(k>0&&k<5) top5++;
  if(isNear){near++; if(k<0) nearWrong++;} else if(k<0) silent++;
  if(k<0) misses.push(it.q+' | rank '+k+' | '+it.name.slice(0,30));
  recs.push({i, id:String(it.exp_id), rank:k, n:ids.length, near:isNear, ans:ans.slice(0,120), zero:!ids.length, q:it.q});
}
const res={from,to,n,top1,top5,zero,silent,near,nearWrong};
fs.writeFileSync(out,JSON.stringify(res));
fs.writeFileSync(out+'.jsonl', recs.map(r=>JSON.stringify(r)).join('\n')+'\n');
console.log(JSON.stringify(res));
console.log(misses.slice(0,5).join('\n'));
