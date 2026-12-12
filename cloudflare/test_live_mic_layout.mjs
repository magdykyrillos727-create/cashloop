import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import puppeteer from 'puppeteer-core';

// Exercise the real page and CSS, but never mint a Live token or touch the production cart.
const root = new URL('./site/', import.meta.url);
const shell = readFileSync(new URL('index.html',root),'utf8');
const products = [1,2].map(i=>({merchant_id:1,product_id:i,name:`منتج ${i}`,shop:'هايبر',unit:'علبة',price_egp:20,in_stock:true}));
const stub = `<script>
window.fetch=async (url)=>{const p=new URL(url,location.href).pathname;
 return Response.json(p.endsWith('/live/search') ? {items:${JSON.stringify(products)}} : p==='/api/me' ? {signed_in:false} : {});};
</script>`;
const server=createServer((req,res)=>{
 const {pathname}=new URL(req.url,'http://localhost');
 try {
  if(pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(shell.replace(/<script src="\/static-api\.js[^>]*><\/script>/,stub));}
  if(pathname==='/img/fb-hyper.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end(readFileSync(new URL('../public/img/fb-hyper.svg',root)));}
  if(!/^\/[\w.-]+\.(?:js|css)$/.test(pathname)){res.writeHead(404).end();return;}
  const bytes=readFileSync(new URL(pathname.slice(1),root));
  res.setHeader('Content-Type',pathname.endsWith('.css')?'text/css':'application/javascript');res.end(bytes);
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage();
 await page.setViewport({width:390,height:844,deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/voice`);
 await page.waitForSelector('.v-mic-live');
 const css = await page.evaluate(async()=>{
  for(let i=0;i<3;i++)await liveRunTool({name:'search_products',args:{q:'بيبسي '+i}});
  const count=document.querySelectorAll('.lv-card').length;
  window.testTaps=[];window.liveVoiceToggle=()=>testTaps.push('live');window.ai2Toggle=()=>testTaps.push('normal');
  return count;
 });
 assert.equal(css,6);
 for(const mode of ['full','empty','hidden']) {
  await page.evaluate(mode=>{
   cart=mode==='full'?{m:1,i:{'1:1':1}}:{m:null,i:{}};
   window.liveRender();
   if(mode==='hidden')document.querySelector('.lv-basket-dock').replaceChildren();
  },mode);
  await page.evaluate(()=>new Promise(requestAnimationFrame));
  for(const ratio of [0,.5,.86,1]){
   const state=await page.evaluate(ratio=>{
    const max=document.documentElement.scrollHeight-innerHeight;
    scrollTo(0,Math.round(max*ratio));
    const box=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];};
    const dock=box(document.querySelector('.lv-basket-dock')), compose=box(document.querySelector('.v-compose'));
    const buttons=['.v-mic-live','.v-mic'].map(sel=>{
     const mic=document.querySelector(sel), [l,t,r,b]=box(mic), x=(l+r)/2,y=(t+b)/2;
     const hit=document.elementFromPoint(x,y);
     return {sel,x,y,hit:hit?.closest('button')?.className || null,ok:mic.contains(hit)};
    });
    return {scroll:scrollY,max,dock,compose,buttons};
   },ratio);
   assert.ok(state.max>400&&Math.abs(state.scroll-state.max*ratio)<=1,JSON.stringify(state));
   for(const b of state.buttons) {
    assert.ok(b.ok, `${mode} at ${ratio} ${b.sel}: ${JSON.stringify(state)}`);
    await page.touchscreen.tap(b.x,b.y);
   }
   if(mode!=='hidden')assert.ok(state.compose[3]<=state.dock[1],JSON.stringify(state));
  }
 }
 assert.deepEqual(await page.evaluate(()=>testTaps),Array.from({length:12},()=>['live','normal']).flat());
 if(process.env.MIC_LAYOUT_SCREENSHOT){
  await page.evaluate(()=>{cart={m:1,i:{'1:1':1}};window.liveRender();scrollTo(0,400)});
  await page.screenshot({path:process.env.MIC_LAYOUT_SCREENSHOT});
 }
 console.log('24 centre-point touch taps hit the two mic buttons at 390x844; no basket interception.');
}finally{if(browser)await browser.close();server.close();}
