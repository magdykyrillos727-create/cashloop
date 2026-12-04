const $=s=>document.querySelector(s);
const AR=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const num=v=>{const [i,f]=(Math.round(v*100)/100).toFixed(2).split('.');return AR(i.replace(/\B(?=(\d{3})+$)/g,'٬'))+(+f?'٫'+AR(f.replace(/0$/,'')):'')};
const fmt=c=>'<bdi>'+num(c/100)+' ج</bdi>';
const pc=bp=>'<bdi>'+num(bp/100)+'٪</bdi>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dt=s=>s?new Date(s).toLocaleString('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'short',timeStyle:'short'}):'';
const dday=s=>s?new Date(s).toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'}):'';
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.append(d);setTimeout(()=>d.remove(),2600)}
async function apiCall(p,o={},hdr={}){const h={'content-type':'application/json',...hdr};
 const r=await fetch('/api'+p,{...o,headers:h,body:o.body?JSON.stringify(o.body):undefined});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'خطأ'),{status:r.status});return j}
async function download(p,hdr,name){const r=await fetch('/api'+p,{headers:hdr});if(!r.ok)return toast('تعذر التنزيل');const b=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click()}
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});

// Arabic name is the primary line, the Latin name and strength a smaller second line.
const ARABIC=/[\u0600-\u06FF]/;
function splitName(n){
  const s=String(n||'').trim();
  if(s.includes('|')){const [a,...b]=s.split('|');return {ar:a.trim(),en:b.join('|').trim()}}
  const m=s.match(/[A-Za-z]/);
  if(ARABIC.test(s)&&m){const i=s.indexOf(m[0]);return {ar:s.slice(0,i).trim().replace(/[\-–—,|]+$/,'').trim(),en:s.slice(i).trim()}}
  return ARABIC.test(s)?{ar:s,en:''}:{ar:'',en:s};
}
function nameHtml(n, ar, en){
  const f=splitName(n);
  const A=(ar!==undefined&&ar!==null&&ar!=='')?ar:f.ar;
  const E=(en!==undefined&&en!==null&&en!=='')?en:f.en;
  if(!A) return `<b class="nm" dir="ltr">${esc(E||n||'')}</b>`;
  return `<b class="nm">${esc(A)}</b>`+(E?`<span class="nm-en">${esc(E)}</span>`:'');
}
function applyFont(){
  const q=new URLSearchParams(location.search).get('font')||localStorage.font||'cairo';
  document.documentElement.dataset.font=q==='tajawal'?'tajawal':'cairo';
}
applyFont();
