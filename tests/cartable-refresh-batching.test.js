'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('ui-src/ui2/06-store-services.js','utf8');
test('refresh batches only previously loaded pages, retains data on revision conflict',async()=>{
 const root={isConnected:true},host={isConnected:true,parentElement:null,scrollTop:0,innerHTML:'',querySelectorAll:()=>[]},pages={isConnected:true,innerHTML:''};
 let revision='r1',records=Array.from({length:150},(_,i)=>({id:String(i)})),calls=[],changeAfterFirst=false;
 const c={app:{storePager:null},document:{activeElement:null},window:{addEventListener(){},scrollY:0},qty:String,esc:String,Element:class {},innerHeight:800,URLSearchParams,api:async url=>{const q=new URLSearchParams(url),offset=Number(q.get('offset')),limit=Number(q.get('limit')),requested=q.get('revision');calls.push({offset,limit,revision:requested});if(requested&&requested!==revision)throw Error('revision changed');const response={orders:records.slice(offset,offset+limit),total:records.length,revision};if(changeAfterFirst&&offset===0)revision='r2';return response;}};
 vm.createContext(c);vm.runInContext(source.slice(source.indexOf('function storePagerCreate('),source.indexOf('async function renderStoreRegistered()')),c);
 const pager=c.storePagerCreate({root,host,pages,current:()=>true,url:(offset,r,limit=10)=>new URLSearchParams({offset:String(offset),limit:String(limit),...(r?{revision:r}:{})}).toString(),empty:()=>'',renderRows:()=>'',refreshLimit:100});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(c.app.storePager.offset,10);assert.equal(calls[0].limit,10);
 const s=c.app.storePager;s.offset=130;s.rows=records.slice(0,130);s.total=150;s.loaded=true;calls=[];await pager.refresh();
 assert.deepEqual(calls,[{offset:0,limit:100,revision:null},{offset:100,limit:30,revision:'r1'}]);assert.equal(s.rows.length,130);assert.equal(s.offset,130);
 const before=JSON.stringify(s.rows);changeAfterFirst=true;calls=[];await pager.refresh();assert.equal(s.error,'revision changed');assert.equal(JSON.stringify(s.rows),before);assert.deepEqual(calls,[{offset:0,limit:100,revision:null},{offset:100,limit:30,revision:'r1'}]);
 changeAfterFirst=false;s.error='';revision='r2';records=records.slice(0,24);s.offset=23;calls=[];await pager.refresh();assert.deepEqual(calls,[{offset:0,limit:30,revision:null}]);assert.equal(s.offset,24);assert.equal(s.rows.length,24);
});
