import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-dev-shm-usage']});
const p = await b.newPage();
await p.setViewport({width:390,height:900,deviceScaleFactor:2});
const reqs=[];
p.on('request', r=>{ const u=r.url(); if(u.includes('/api/')||u.includes('/data/')) reqs.push(u.replace('https://cashloop.pages.dev','')); });
const errs=[];
p.on('pageerror', e=>errs.push(String(e.message).slice(0,120)));
p.on('console', m=>{ if(m.type()==='error') errs.push('console: '+m.text().slice(0,120)); });
await p.goto('https://cashloop.pages.dev',{waitUntil:'networkidle2',timeout:60000});
await new Promise(r=>setTimeout(r,2500));
const cards = await p.$$eval('a,button,div[onclick]', els=>els.map(e=>e.textContent.trim().slice(0,40)).filter(Boolean).slice(0,25));
console.log('نص الصفحة الأولى:', JSON.stringify(cards.slice(0,12)));
// جرّب فتح أول كارت منتج
const clicked = await p.evaluate(()=>{
  const els=[...document.querySelectorAll('[onclick]')].filter(e=>/product|\/p\//.test(e.getAttribute('onclick')||''));
  if(els.length){ els[0].click(); return els[0].getAttribute('onclick').slice(0,80); }
  const a=[...document.querySelectorAll('a')].find(a=>/\/p\//.test(a.getAttribute('href')||''));
  if(a){ a.click(); return 'a:'+a.getAttribute('href'); }
  return null;
});
await new Promise(r=>setTimeout(r,3000));
console.log('اتضغط:', clicked);
console.log('الهاش:', await p.evaluate(()=>location.hash));
console.log('طلبات /api و /data:', [...new Set(reqs)].slice(0,20));
console.log('أخطاء:', errs.slice(0,5));
await p.screenshot({path:'/downloads/pdp-live-390.png', fullPage:false});
console.log('صورة: /downloads/pdp-live-390.png');
await b.close();
