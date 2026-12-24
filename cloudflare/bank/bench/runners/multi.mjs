import fs from 'node:fs';
import path from 'node:path';
const DB='/tmp/bench.db', DATA='/tmp/cl/cloudflare/site/out/data';
const BANK=process.argv[2]||'/downloads/multi-item-bank-50-803bd408.json';
const OUT=process.argv[3]||'/tmp/multi_out.json';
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
const bank=JSON.parse(fs.readFileSync(BANK,'utf8'));
const rows=bank.sentences||bank.rows||bank;
const norm=s=>String(s||'').replace(/[\u064B-\u0652\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/^ال/,'').trim();
let ok=0; const per={}; const detail=[];
for(const it of rows){
  const req=new Request('https://x/api/assistant',{method:'POST',headers:{'content-type':'application/json','x-device-id':'bench-1'},body:JSON.stringify({q:it.text})});
  let j={}; try{ const res=await worker.fetch(req,env,{waitUntil(){},passThroughOnException(){}}); j=await res.json(); }catch(e){}
  const lines=[...(j.items||[]),...(j.held||[])];
  const names=lines.map(l=>norm(l.name||''));
  const missing=(it.expect||[]).filter(e=>!names.some(n=>n.includes(norm(e))));
  let qtyOk=true;
  if(it.qty!=null){ const q=lines.map(l=>Number(l.qty)).filter(n=>Number.isFinite(n)); qtyOk=q.length>0 && q.every(x=>x===Number(it.qty)); }
  const good=missing.length===0 && qtyOk;
  if(good) ok++;
  const b=per[it.note]||(per[it.note]={n:0,ok:0}); b.n++; if(good) b.ok++;
  detail.push({id:it.id,text:it.text,note:it.note,expect:it.expect,qty:it.qty??null,got:lines.map(l=>`${l.name}x${l.qty}`),missing,qtyOk,good});
}
fs.writeFileSync(OUT,JSON.stringify({n:rows.length,ok,per,detail},null,1));
console.log(JSON.stringify({n:rows.length,ok,pct:+(100*ok/rows.length).toFixed(1)}));
for(const k in per) console.log(' ',k,per[k].ok+'/'+per[k].n);
