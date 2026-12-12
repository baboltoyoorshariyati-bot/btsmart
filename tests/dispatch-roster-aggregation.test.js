'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('dispatch per-driver aggregation preserves historical badge and roster semantics',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../lib/routes/dispatch.js'),'utf8'),routes=[];
 const db={orders:[],drivers:[]},today='2026-11-18';
 const dispatch={todayKey:()=>today,localDay:v=>String(v||'').slice(0,10),OPEN_STATUSES:['PENDING_ASSIGN','ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT','DELIVERED'],dispatchViews:o=>[...(o.dispatches||[]).map(d=>({order:o,dispatch:d,archived:true})),...(o.dispatch?[{order:o,dispatch:o.dispatch,archived:false}]:[])],publicOrder:o=>({...o,customer:{name:'name-'+o.id},scheduledBusinessDay:'2026-11-18',dispatch:{...o.dispatch}})};
 const req=p=>p==='../http'?{atomicRoute:(m,u,o,h)=>routes.push({u,h}),fail:(status,msg)=>{throw Object.assign(Error(msg),{status});}}:p==='../store'?{get:()=>db}:p==='../dispatch'?dispatch:p==='../pickup-legacy-guard'?{}:p==='../store-name'?{storeDisplayName:(name,branch)=>`${name}:${branch}`}:require(p);
 vm.runInNewContext(source,{require:req});const route=routes.find(r=>r.u==='/api/dispatch/orders');
 const activeStates=['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT'],doneStates=['DELIVERED','SALES_FINALIZED','CLOSED'];
 const clean=x=>JSON.parse(JSON.stringify(x));
 for(let seed=0;seed<40;seed++){
  db.orders=[];db.drivers=[{id:'d1',isActive:true,fullName:'first'},{id:'d2',isActive:true,fullName:'second',plate:'12'},{id:'d3',isActive:false},{isActive:true,fullName:'legacy'}];
  const statuses=['PENDING_ASSIGN','ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT','DELIVERED','SALES_FINALIZED','CLOSED','UNKNOWN'];
  for(let i=0;i<85;i++){
   const d=n=>({status:statuses[(i*7+seed+n)%statuses.length],driverId:[undefined,'d1','d2','nobody'][(i+seed+n)%4],sentAt:'2026-11-18T08:00:00Z',deliveredAt:(i+seed+n)%3?'2026-11-18T12:00:00Z':'2026-11-17T12:00:00Z',run:n||null});
   db.orders.push({id:'o'+i,orderNo:String(i),orderType:i%3?'REMOTE':'STORE',storeName:'store',branchNo:2,createdAt:'2025-01-01',updatedAt:i%5?'2026-11-18T09:00:00Z':'',dispatch:d(0),...(i%4===0?{dispatches:[d(1),d(2)]}:{})});
  }
  const views=db.orders.flatMap(o=>dispatch.dispatchViews(o)),isToday=v=>dispatch.localDay(v.dispatch.deliveredAt||v.dispatch.sentAt)===today,count=f=>views.filter(f).length;
  const expectedCounts={pending:count(v=>v.dispatch.status==='PENDING_ASSIGN'),assigned:count(v=>activeStates.includes(v.dispatch.status)),waitingGate:count(v=>v.dispatch.status==='DRIVER_EXIT_REPORTED'),inTransit:count(v=>v.dispatch.status==='IN_TRANSIT'),delivered:count(v=>doneStates.includes(v.dispatch.status)&&isToday(v))};
  const expectedDrivers=db.drivers.filter(d=>d.isActive).map(driver=>{
   const mine=views.filter(v=>v.dispatch.driverId===driver.id),active=mine.filter(v=>activeStates.includes(v.dispatch.status)),doneToday=mine.filter(v=>doneStates.includes(v.dispatch.status)&&isToday(v));
   const liveOrders=[...active,...doneToday].sort((a,b)=>String(b.order.updatedAt||b.dispatch?.deliveredAt||'').localeCompare(String(a.order.updatedAt||a.dispatch?.deliveredAt||''))).slice(0,5).map(v=>{const o=v.order,e=dispatch.publicOrder({...o,dispatch:v.dispatch});return{id:o.id,orderNo:o.orderNo||'—',customerName:o.orderType==='STORE'?`${o.storeName}:${o.branchNo}`:(e.customer?.name||o.storeName||'—'),status:v.dispatch.status,createdAt:o.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:e.scheduledBusinessDay||null,updatedAt:o.updatedAt||v.dispatch.updatedAt||v.dispatch.sentAt,deliveredAt:v.dispatch.deliveredAt||null};});
   return{id:driver.id,fullName:driver.fullName,plate:driver.plate||'',vehicleType:driver.vehicleType||'',phone:driver.phone||'',posTerminal:driver.posTerminal||'',posBank:driver.posBank||'',isActive:true,activeOrderCount:active.length,waitingGateCount:active.filter(o=>o.dispatch.status==='DRIVER_EXIT_REPORTED').length,inTransitCount:active.filter(o=>o.dispatch.status==='IN_TRANSIT').length,deliveredTodayCount:doneToday.length,liveOrders};
  });
  for(const status of ['open','pending','assigned','delivered']){const result=route.h({query:new URLSearchParams({view:'page',status,limit:'10'})}).body;assert.deepEqual(clean(result.counts),clean(expectedCounts));assert.deepEqual(clean(result.drivers),clean(expectedDrivers));}
 }
});
