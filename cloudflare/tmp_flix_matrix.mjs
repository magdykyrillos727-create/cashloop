import Database from 'better-sqlite3';
import baseline from './src/.baseline-live-snapshot.mjs';
import after from './src/index.js';
const db=new Database(':memory:');db.exec("ATTACH '/tmp/audit022.db' AS snapshot");
for(const row of db.prepare("SELECT sql,name FROM snapshot.sqlite_master WHERE type='table' AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT GLOB 'products_*_*' ORDER BY CASE WHEN name='products' THEN 1 ELSE 0 END").all()){
 try{db.exec(row.sql);db.exec(`INSERT INTO main.${row.name} SELECT * FROM snapshot.${row.name}`);}catch{}
}
// Use the actual snapshot DB as read-only catalogue and the fixture only for session/log writes.
const catalog=new Database('/tmp/audit022.db',{readonly:true});
const session={id:'matrix',token:'matrix',active:1,token_issued_at:new Date().toISOString()};
const DB={prepare(sql){let args=[];const reads=/^\s*(SELECT|WITH)/i.test(sql);return {bind(...v){args=v;return this},async first(){if(/FROM users WHERE token=/.test(sql))return session;if(!reads)return null;return catalog.prepare(sql).get(...args)||null;},async all(){return {results: reads?catalog.prepare(sql).all(...args):[]};},async run(){return {success:true}}}}};
const env={DB,AI_SEARCH_INDEX:'1',SITE_ORIGIN:'https://cashloop.pages.dev',LIVE_TEST:'1',FULL_SCAN_CAP_PER_HOUR:250};
const names=['فليكس','فيلكس','فليكس بخاخ','فيلكس بخاخ','بخاخ فليكس','بخاخ فيلكس','flix','فليكسونيز'];
const sample=['بخاخ','بخاخة','شراب','كريم','كبسول','مرهم','سبراي','دواء','قطرة','محلول','حقن','فيلكسونيز','فليكسوتياد','اكزترين','فيمترا','ارموكي','بانداول','بورفين','زايرتك','فولتايرن','كسناكس','نيوفليكسون','اموفليكس بخاخ','بويل آيس بخاخ','فونتيلن بخاخ','زيراتك شراب','أجمنتين كريم','فينتولين كريم','بانادول بخاخ'];
const run=async(w,q)=>{const r=await w.fetch(new Request('https://fixture.invalid/api/live/search?q='+encodeURIComponent(q),{headers:{authorization:'Bearer matrix'}}),env);const j=await r.json();return {items:j.items?.filter(i=>i.merchant_id===3).map(i=>[i.product_id,i.name,i.approximate?'approx':'']).slice(0,6),correction:j.correction};};
const output=[];for(const q of [...names,...sample])output.push({q,before:await run(baseline,q),after:await run(after,q)});console.log(JSON.stringify({matrix:output.slice(0,names.length),sample:output.slice(names.length)},null,2));
