const path=require('path');
const core=require('./src/core.js');
const a=require('./src/assistant.js');
const Database=require('better-sqlite3');
const db=new Database(path.join('/tmp/cl','data','cashloop.db'),{readonly:true});
const QS=['شريطين بنادول','عايز ٣ علب تونة و٢ كيس رز','حاجة للصداع','عايز لبن وعيش','حاجة تنيمني','بنادول ٥٠٠','عايز حاجة تظبط معدتي','أرز بسمتي','حاجة للحرقان','شامبو'];
(async()=>{
  console.log('mode', a.SEARCH_MODE);
  for(const q of QS){
    const t=Date.now();
    try{
      const r=await a.respond(db,q,{key:'',models:[]});
      const items=(r.items||[]).map(i=>`${i.name}×${i.qty}`).slice(0,3).join(' · ');
      console.log(`${Date.now()-t}ms | «${q}» mode=${r.mode||'-'} items=${(r.items||[]).length} ${items.slice(0,70)}`);
    }catch(e){ console.log(`${Date.now()-t}ms | «${q}» ERROR ${e.message.slice(0,60)}`); }
  }
})();
