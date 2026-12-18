import Database from 'better-sqlite3';
import { searchProducts as after } from './src/assistant.js';
const db=new Database('/tmp/assist_full.db');
const stmt=(sql)=>{let a=[];const st={bind(...x){a=x;return st;},async first(){return db.prepare(sql).get(...a)??null;},async all(){return{results:db.prepare(sql).all(...a)};},async run(){return{success:true,meta:db.prepare(sql).run(...a)};}};return st;};
const env={DB:{prepare:stmt},AI_SEARCH_INDEX:'0'};
const r=await after(env,'عايز زيت، إيه اللي عندكم فيه',5);
console.log(JSON.stringify(r,null,1).slice(0,1200));
