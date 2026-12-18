import { readFileSync, writeFileSync } from 'node:fs';
import Database from 'better-sqlite3';
import { searchProducts as after } from './src/assistant.js';
import { searchProducts as before } from './src/tmp_assist_before.js';
const db = new Database('/tmp/assist_full.db');
const stmt = (sql) => { let a=[]; const st={ bind(...x){a=x;return st;}, async first(){return db.prepare(sql).get(...a)??null;}, async all(){return {results: db.prepare(sql).all(...a)};}, async run(){return {success:true, meta: db.prepare(sql).run(...a)};} }; return st; };
const env = { DB: { prepare: stmt }, AI_SEARCH_INDEX: '0' };
const QS = JSON.parse(readFileSync('/tmp/rec40_v229.json','utf8'));
const VAR = { 'زيت':['زيت','زيوت'], 'لبن':['لبن'], 'شاي':['شاي'], 'سكر':['سكر'], 'ارز':['ارز','أرز'], 'مكرونة':['مكرون','معكرون'], 'جبنة':['جبن'], 'مياه':['مياه','ميه'], 'بيض':['بيض'], 'شامبو':['شامبو'], 'مناديل':['مناديل'], 'شيبسي':['شيبس','شيبسي'], 'نسكافيه':['نسكافيه'], 'قهوة':['قهو'], 'حفاضات':['حفاض'], 'شوكولاتة':['شوكول'], 'عصير':['عصير'], 'دقيق':['دقيق'], 'سمنة':['سمن'], 'زيتون':['زيتون'], 'مخلل':['مخلل'], 'تمر':['تمر'], 'مكسرات':['مكسر'], 'بهارات':['بهار'], 'توابل':['توابل'], 'صابون':['صابون'], 'معجون':['معجون'], 'مسحوق':['مسحوق'], 'تونة':['تونة','تونه'], 'معلبات':['معلب','تونة'] };
function anyHit(names, cat){ const vs=VAR[cat]||[cat]; return names.some(n=>vs.some(v=>n.includes(v))); }
async function run(fn,q){ try{ const r=await fn(env,q,5); return Array.isArray(r)?r:[]; }catch(e){ return []; } }
let b5=0,a5=0,b1=0,a1=0,bE=0,aE=0;
const rows=[];
for(const o of QS){
  const rb=await run(before,o.q), ra=await run(after,o.q);
  const nb=rb.slice(0,5).map(x=>String(x.name_ar||'')), na=ra.slice(0,5).map(x=>String(x.name_ar||''));
  if(!nb.length) bE++; if(!na.length) aE++;
  const hb=anyHit(nb,o.cat), ha=anyHit(na,o.cat);
  if(hb) b5++; if(ha) a5++;
  if(nb[0]&&anyHit([nb[0]],o.cat)) b1++; if(na[0]&&anyHit([na[0]],o.cat)) a1++;
  rows.push({q:o.q,cat:o.cat,namesB:nb,namesA:na,hb,ha});
}
console.log('=== 40 سؤال — مسار المساعد (D1، 48,673 منتج) ===');
console.log('قبل: أول 5 فيها الكلمة المطلوبة', b5+'/40 | أول نتيجة', b1+'/40 | فاضي', bE);
console.log('بعد: أول 5 فيها الكلمة المطلوبة', a5+'/40 | أول نتيجة', a1+'/40 | فاضي', aE);
const better=rows.filter(r=>!r.hb&&r.ha), worse=rows.filter(r=>r.hb&&!r.ha);
console.log('اتحسن:',better.length,'| اتدهور:',worse.length);
console.log('\n=== خمسة أمثلة ===');
for(const r of rows.slice(0,5)){ console.log('\n•',r.q,'| متوقع:',r.cat); console.log('  قبل:',(r.namesB.slice(0,3).join(' / ')||'(فاضي)')); console.log('  بعد:',(r.namesA.slice(0,3).join(' / ')||'(فاضي)')); }
console.log('\n=== اللي اتحسن ===');
for(const r of better.slice(0,6)){ console.log('•',r.q); console.log('  قبل:',(r.namesB.slice(0,2).join(' / ')||'(فاضي)')); console.log('  بعد:',(r.namesA.slice(0,2).join(' / '))); }
writeFileSync('/tmp/sw40.json',JSON.stringify(rows,null,1));
