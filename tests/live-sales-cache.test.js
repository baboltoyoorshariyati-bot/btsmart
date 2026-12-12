'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../ui-src/app',n),'utf8');
test('successful writes invalidate cached cartables; reads and failed writes do not',async()=>{
 const source=read('02-shell-gate.js'),c={app:{salesCache:{fetchedAt:123}},window:{},WRITES_IN_FLIGHT:new Set(),WRITE_KEYS:new Map(),newIdempotencyKey:()=> 'key',fetch:async()=>({ok:true,status:200,json:async()=>({ok:true})})};
 vm.createContext(c);vm.runInContext(source.slice(source.indexOf('async function api('),source.indexOf('function openModal(')),c);
 await c.api('/api/orders');assert.equal(c.app.salesCache.fetchedAt,123);
 await c.api('/api/store/orders/o/approve',{method:'POST',body:'{}'});assert.equal(c.app.salesCache.fetchedAt,0);assert.equal(c.app.dataRevision,1);
 c.app.salesCache.fetchedAt=456;c.fetch=async()=>({ok:false,status:409,json:async()=>({error:'blocked'})});await assert.rejects(c.api('/api/orders/o',{method:'PUT',body:'{}'}));assert.equal(c.app.salesCache.fetchedAt,456);
});
test('forced refresh waits for an older in-flight read then obtains post-write data',async()=>{
 let release,calls=0;
 const first=new Promise(r=>{release=r;}),c={app:{},fetchPagedList:async(url,key)=>{if(key==='orders'){calls++;if(calls===1)await first;return {orders:[{id:calls===1?'old':'new'}]};}return {visits:[]};},api:async()=>({})};
 vm.createContext(c);const source=read('08-sales-cache-navigation.js');vm.runInContext(source.slice(source.indexOf('async function fetchSalesCache'),source.indexOf('function salesFlowRows')),c);
 const pending=c.fetchSalesCache(true);c.app.dataRevision=1;const fresh=c.fetchSalesCache(true);release();await pending;const data=await fresh;assert.equal(data.orders[0].id,'new');assert.equal(calls,2);assert(data.fetchedAt>0);
});
test('slow live refresh does not queue overlapping forced refreshes',async()=>{
 let tick,finish,calls=0;const pending=new Promise(r=>{finish=r;});
 const c={app:{page:'sales',sub:{sales:'delivery'},salesV29:{},salesFetchPromise:null},SALES_PAGED_QUEUES:['onsite','remote','flow','future'],setInterval:fn=>(tick=fn,1),clearInterval:()=>{},fetchSalesCache:async()=>{calls++;c.app.salesFetchPromise=pending;await pending;c.app.salesFetchPromise=null;return {orders:[]}},paintSalesPaneV29:()=>{},salesRefreshWarning:()=>{},refreshSalesLiveWeightModal:()=>{}};
 vm.createContext(c);const src=read('08-sales-cache-navigation.js');vm.runInContext(src.slice(src.indexOf('function startSalesLiveTimerV29'),src.indexOf('function renderSales(')),c);c.startSalesLiveTimerV29();const first=tick();await Promise.resolve();await tick();await tick();assert.equal(calls,1);finish();await first;assert.equal(c.app.salesFetchPromise,null);
});
