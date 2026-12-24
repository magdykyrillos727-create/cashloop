import fs from 'node:fs'; import path from 'node:path';
const DB='/tmp/bench.db', DATA='/tmp/cl/cloudflare/site/out/data';
const realFetch=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{const u=String(url&&url.url?url.url:url);const m=/\/data\/([^?#]+)/.exec(u);
 if(m){const p=path.join(DATA,decodeURIComponent(m[1]));if(fs.existsSync(p))return new Response(fs.readFileSync(p),{status:200,headers:{'content-type':'application/json'}});return new Response('{}',{status:404});}
 return realFetch(url,opts);};
const {default:worker}=await import('/tmp/cl/cloudflare/src/index.js');
const {DatabaseSync}=await import('node:sqlite');
const sqlite=new DatabaseSync(DB,{readOnly:true});
const stmt=(sql)=>{let a=[];const st={bind(...x){a=x;return st;},async first(){return sqlite.prepare(sql).get(...a)??null;},async all(){return{results:sqlite.prepare(sql).all(...a)};},async run(){return{success:true,meta:{changes:0}};}};return st;};
const kv=()=>({get:async()=>null,put:async()=>{},delete:async()=>{},list:async()=>({keys:[]})});
const env={DB:{prepare:stmt,batch:async()=>[],exec:async()=>{}},SEARCH_CORE:'1',AI_SEARCH_INDEX:'1',MULTI_ITEMS:'1',SITE_ORIGIN:'https://cashloop.pages.dev',TTS_ENABLED:'1',LIVE_TEST:'1',CACHE:kv(),KV:kv(),SESSIONS:kv(),CASHLOOP_BANK:kv(),BANK:kv(),BUCKET:kv(),ASSETS:kv()};
for (const q of process.argv.slice(2)) {
  const req=new Request('https://x/api/assistant/voice',{method:'POST',headers:{'content-type':'application/json','x-device-id':'bench-1'},body:JSON.stringify({q})});
  const res=await worker.fetch(req,env,{waitUntil(){},passThroughOnException(){}}); const j=await res.json();
  console.log('Q',q);
  for (const k of ['multi','items','held','cart_lines','wanted','matched','suggestions','results']) if(j[k]!==undefined) console.log('  ',k,JSON.stringify(j[k]).slice(0,220));
  console.log('   answer',String(j.answer||j.spoken||'').slice(0,90));
}
