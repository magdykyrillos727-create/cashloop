// node cloudflare/test_qbank_loader.mjs — اللودر على شرائح الريبو نفسه (مش على جهاز وكيل البحث).
import fs from 'node:fs';
import {createQbank} from './scripts/qbank-loader.mjs';
const DIR=new URL('./data/qbank', import.meta.url).pathname;
const cache=new Map(); let reqs=0; const dupes=[];
const fetchJson=async u=>{
  const name=u.replace('/data/qbank/','').replace(/\.json$/,'');
  reqs++;
  if(cache.has(name)) dupes.push(name);
  if(cache.has(name)) return cache.get(name);
  const p=DIR+'/'+name+'.json';
  const v=fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):null;
  cache.set(name,v); return v;
};
const fold = w => String(w||'').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و').replace(/[چگ]/g,'ج').replace(/ق/g,'ك').replace(/ط/g,'ت').replace(/ث/g,'س').replace(/[ذظض]/g,'ز');
const skelOf = w => fold(w).replace(/\s+/g,' ').trim();
const bank=createQbank({fetchJson});
const qs=['بنادول 500 مجم 12 قرص','شامبو هيربال','عندك حفاضات','بكام شيبسي','حاجة للصداع','كليرار','لبن جهينة كيلو','شاي ليبتون','بيبسي 1 لتر','مياه نستله'];
for(const q of qs){
  reqs=0;
  await bank.ready(skelOf(q));
  const m=bank.match(skelOf(q));
  console.log(q.padEnd(28), 'reqs', reqs, 'score', m?m.score:'—', m?(m.filter.category||''):'');
}
console.log('duplicate requests:', dupes.length, '| entries in memory', bank.size(), '| files', bank.filesLoaded());
