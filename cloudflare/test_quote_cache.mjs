import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const requests = [], timers = new Map();
let now=10_000, serial=0, token='a';
const env={localStorage:{getItem:k=>k==='token'?token:''}, Date:{now:()=>now}, AbortController,
 setTimeout(fn,delay){timers.set(++serial,{fn,delay});return serial;}, clearTimeout(i){timers.delete(i);},
 fetch:(url,opt)=>new Promise(resolve=>requests.push({body:JSON.parse(opt.body),resolve}))};
env.window=env;
vm.runInNewContext(readFileSync(new URL('./site/quote.js',import.meta.url),'utf8'),env);
const a=[{merchant_id:3,product_id:16811,qty:1}], b=[{...a[0],qty:2}], Q=env.basketQuote;
const answer=(i,c)=>requests[i].resolve(Response.json({stores:[],cash_to_pay:c}));
// The debounce the cache uses, whatever it is set to: a hardcoded 150 stopped matching the moment the wait was
// shortened, and the test then measured a request that was never meant to have gone out yet.
const due=()=>{for(const [k,v] of timers)if(v.delay<=1000){timers.delete(k);v.fn();}};
const settle=()=>new Promise(r=>setTimeout(r,0));
Q.warm(a,false); Q.warm(b,false); due();
assert.equal(requests.length,1); assert.equal(requests[0].body.items[0].qty,2);
const same=Q.get(b,false); assert.equal(requests.length,1);
const other=Q.get(a,false); answer(1,9600); await other; answer(0,17200); await same;
assert.equal(Q.peek(a,false).cash_to_pay,9600);
assert.equal(Q.peek(b,false).cash_to_pay,17200);
assert.equal(Q.peek(a,true),null);
token='b'; assert.equal(Q.peek(a,false),null); token='a';
now+=31_000; assert.equal(Q.peek(a,false),null);
const fail=Q.get(a,false,true); requests[2].resolve(Response.json({stores:[],cash_to_pay:9600,_local:true}));
await assert.rejects(fail); assert.equal(Q.peek(a,false),null);
const pending=Q.get(a,false); Q.invalidate(); answer(3,9600); await pending; await settle();
assert.equal(Q.peek(a,false),null);
console.log('ALL PASS');
