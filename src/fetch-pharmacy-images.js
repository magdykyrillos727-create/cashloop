// Downloads the pharmacy product photos that are still remote into public/img/pharmacy, and rewrites the row
// to the local path. Re-runnable: it only picks up rows whose image_url is still an http URL.
const fs=require('fs'), path=require('path'), Database=require('better-sqlite3');
const args=process.argv.slice(2);
const arg=(n,d=null)=>{const i=args.indexOf('--'+n);return i>=0?(args[i+1]&&!args[i+1].startsWith('--')?args[i+1]:true):d;};
const LIMIT=+arg('limit',600), CONC=+arg('concurrency',8);
const DB_FILE=arg('db')||path.join(__dirname,'..','data','cashloop.db');
const DIR=path.join(__dirname,'..','public','img','pharmacy');
const db=new Database(DB_FILE); fs.mkdirSync(DIR,{recursive:true});
const rows=db.prepare("SELECT id,sku,image_url FROM products WHERE image_url LIKE 'http%' AND image_kind='real' LIMIT ?").all(LIMIT);
const upd=db.prepare('UPDATE products SET image_url=? WHERE id=?');
let ok=0,fail=0; const errors=[];
const one=async r=>{
  try{
    const res=await fetch(r.image_url,{headers:{'user-agent':'CashloopCatalogue/1.0'},signal:AbortSignal.timeout(25000)});
    if(!res.ok) throw new Error('HTTP '+res.status);
    const buf=Buffer.from(await res.arrayBuffer());
    if(buf.length<800) throw new Error('too small');
    const ext=(r.image_url.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z]/g,'').slice(0,4)||'jpg';
    const file=r.sku.replace(/[^A-Za-z0-9._-]/g,'_')+'.'+ext;
    fs.writeFileSync(path.join(DIR,file),buf);
    upd.run('/img/pharmacy/'+file,r.id); ok++;
  }catch(e){fail++; if(errors.length<6) errors.push(r.sku+': '+e.message);}
};
(async()=>{
  for(let i=0;i<rows.length;i+=CONC) await Promise.all(rows.slice(i,i+CONC).map(one));
  const left=db.prepare("SELECT COUNT(*) n FROM products WHERE image_url LIKE 'http%' AND image_kind='real'").get().n;
  console.log(JSON.stringify({tried:rows.length,ok,fail,left_remote:left,errors}));
})();
