// node cloudflare/test_qbank_loader.mjs — اللودر الـhash على شرائح الريبو نفسه.
import fs from 'node:fs';
import {createQbank, qbankHash} from './scripts/qbank-loader.mjs';
const DIR=new URL('./data/qbank', import.meta.url).pathname;
let reqs=0; const seenFiles=[];
const fetchJson=async u=>{ const n=u.split('/').pop(); reqs++; seenFiles.push(n);
  const p=DIR+'/'+n; return fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):null; };
const fold = w => String(w||'').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و').replace(/[چگ]/g,'ج').replace(/ق/g,'ك').replace(/ط/g,'ت').replace(/ث/g,'س').replace(/[ذظض]/g,'ز');
const skelOf = w => fold(w).replace(/\s+/g,'').trim();
const bank=createQbank({fetchJson});
for(const q of ['بنادول 500 مجم 12 قرص','بكام شامبو هيربال','حاجة للصداع','عندك حفاضات','شيبسي']){
  reqs=0; const s=skelOf(q); await bank.ready(s); const m=bank.match(s);
  console.log(q.padEnd(24),'pile',String(qbankHash(s)).padStart(3,'0'),'reqs',reqs,'score',m?m.score:'—');
}
console.log('total requests', seenFiles.length, 'unique', new Set(seenFiles).size, 'entries', bank.size());
