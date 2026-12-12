'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('dispatch pages preserve legacy order, counts, old open work and service runs',()=>{
 const now='2026-11-18',orders=[];
 for(let i=0;i<23;i++)orders.push({id:'o'+i,orderNo:String(i),orderType:'REMOTE',dispatch:{status:'ASSIGNED',sentAt:`2025-01-${String(i+1).padStart(2,'0')}`,driverId:'d'}});
 orders.push({id:'store',orderType:'STORE',storeName:'فروشگاه',dispatches:[{status:'ASSIGNED',sentAt:'2024-01-01',run:1,driverId:'d'}],dispatch:{status:'ASSIGNED',sentAt:'2024-01-02',run:2,driverId:'d'}});
 orders.push({id:'done-old',dispatch:{status:'CLOSED',sentAt:'2024-01-01',deliveredAt:'2025-01-01'}});orders.push({id:'done-today',dispatch:{status:'CLOSED',sentAt:'2026-11-18',deliveredAt:'2026-11-18'}});
 const db={orders,drivers:[{id:'d',fullName:'راننده',isActive:true}]},routes=[];
 const dispatch={todayKey:()=>now,localDay:s=>String(s||'').slice(0,10),OPEN_STATUSES:['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT','PENDING_ASSIGN'],dispatchViews:o=>[...(o.dispatches||[]).map(d=>({order:o,dispatch:d,archived:true})),...(o.dispatch?[{order:o,dispatch:o.dispatch,archived:false}]:[])],publicOrder:o=>({...o,dispatch:{...o.dispatch}})};
 const req=p=>p==='../http'?{atomicRoute:(method,url,opts,handler)=>routes.push({url,opts,handler}),fail:(status,msg)=>{throw Object.assign(Error(msg),{status});}}:p==='../store'?{get:()=>db}:p==='../dispatch'?dispatch:p==='../pickup-legacy-guard'?{}:p==='../store-name'?{storeDisplayName:s=>s}:require(p);
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/routes/dispatch.js'),'utf8'),{require:req});
 const route=routes.find(r=>r.url==='/api/dispatch/orders');assert.deepEqual(Array.from(route.opts.roles),['dispatch','admin']);
 const call=q=>route.handler({query:new URLSearchParams(q)}).body,legacy=call({status:'assigned'}),pages=[0,10,20].map(offset=>call({view:'page',status:'assigned',offset:String(offset),limit:'10'}));
 assert.equal(legacy.orders.length,25);assert.deepEqual(pages.map(p=>p.orders.length),[10,10,5]);assert.deepEqual(JSON.parse(JSON.stringify(pages.flatMap(p=>p.orders))),JSON.parse(JSON.stringify(legacy.orders)));
 assert.equal(pages[0].counts.assigned,25);assert.equal(pages[0].drivers[0].activeOrderCount,25);assert(pages[2].orders.some(o=>o.id==='store'&&o.dispatch.run===1));assert(pages[2].orders.some(o=>o.id==='store'&&o.dispatch.run===2));
 assert.equal(call({view:'page',status:'assigned',id:'store',run:'2'}).orders[0].dispatch.run,2);assert.equal(call({view:'page',status:'assigned',id:'store',run:'0'}).total,0);assert.equal(call({view:'page',status:'delivered'}).total,1);assert.throws(()=>call({view:'page',status:'assigned',revision:'old'}),{status:409});assert.throws(()=>call({view:'page',limit:'-1'}),{status:400});
 const rev=pages[0].revision;db.orders[0].dispatch.status='DELIVERED';assert.throws(()=>call({view:'page',status:'assigned',revision:rev}),{status:409});
});
