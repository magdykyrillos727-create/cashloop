const fs=require('fs'), path=require('path');
const dir='/tmp/site';
global.window={__IMG_BASE:''};
window.fetch=async (u)=>({ok:true, json: async()=>JSON.parse(fs.readFileSync(path.join(dir, String(u)),'utf8'))});
require('/tmp/site/static-api.js');
(async()=>{
  const r=await window.fetch('/api/quote',{method:'POST',body:JSON.stringify({use_wallet:false,items:[{merchant_id:1,product_id:1,qty:2},{merchant_id:3,product_id:3349,qty:1}]})});
  const q=await r.json();
  console.log('stores', q.stores.length, 'subtotal', q.subtotal, 'delivery', q.delivery_fee, 'cashback', q.new_cashback, 'cash', q.cash_to_pay);
  console.log('per store', q.stores.map(s=>s.name+': gross '+s.gross+' cb '+s.cashback).join(' | '));
  const r2=await window.fetch('/api/quote',{method:'POST',body:JSON.stringify({items:[{product_id:3349,qty:2}]})});
  const q2=await r2.json();
  console.log('single store', q2.stores.length, q2.subtotal, q2.delivery_fee, q2.cash_to_pay);
})();
