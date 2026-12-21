import Database from 'better-sqlite3';
import worker from '/tmp/cl/cloudflare/src/index.js';
const db = new Database('/tmp/bench.db', { readonly: true });
class Stmt { constructor(d,sql,args=[]){this.d=d;this.sql=sql;this.args=args;}
  bind(...a){return new Stmt(this.d,this.sql,a.map(v=>v===undefined?null:v));}
  async first(){const r=this.d.prepare(this.sql).get(...this.args);return r===undefined?null:r;}
  async all(){return {results:this.d.prepare(this.sql).all(...this.args)};}
  async run(){const r=this.d.prepare(this.sql).run(...this.args);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}};}
  _raw(){return this.d.prepare(this.sql).run(...this.args);} }
const kv=()=>({get:async()=>null,put:async()=>{},delete:async()=>{},list:async()=>({keys:[]})});
const env={DB:{prepare:(s)=>new Stmt(db,s),batch:async()=>[],exec:async(s)=>db.exec(s)},SEARCH_CORE:'0',PHONE_REQUIRED:'0',GATE_MODE:'off',MULTI_ITEMS:'1',FTS_DEBUG:'1',DEBUG:'1'};
for(const k of ['CACHE','KV','SESSIONS','CASHLOOP_BANK','BANK','BUCKET','R2','ASSETS']) env[k]=kv();
const text=process.argv[2];
const req=new Request('https://x/assistant/voice',{method:'POST',headers:{'content-type':'application/json',origin:'https://cashloop.pages.dev','user-agent':'Mozilla/5.0 one'},body:JSON.stringify({text})});
const body=await (await worker.fetch(req,env,{waitUntil(){},passThroughOnException(){}})).json();
for (const m of body.multi||[]) console.log(JSON.stringify({q:m.q,cart:m.cart_product&&m.cart_product.name_ar,why:m.match_reason,pick:m._pick,dbg:m._dbg}));
