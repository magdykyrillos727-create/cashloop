import { staffRoute } from '/tmp/cl/cloudflare/src/staff.js';
import Database from 'better-sqlite3';
const db=new Database('/tmp/cashloop-staff-stats.db');
const env={DB:{prepare:(sql)=>{const st=db.prepare(sql);return{bind:(...a)=>({first:async()=>st.get(...a),all:async()=>({results:st.all(...a)}),run:async()=>st.run(...a)}),first:async()=>st.get(),all:async()=>({results:st.all()}),run:async()=>st.run()};}}};
for(const p of ['/staff/stats','/staff/stats?merchant=2','/staff/orders?limit=1']){
  const req=new Request('https://x'+p,{headers:{authorization:'Bearer admin1'}});
  const res=await staffRoute(req,env,new URL('https://x'+p),p);
  console.log(p,res.status,JSON.stringify(await res.json()).slice(0,150));
}
