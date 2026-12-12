'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const search=require('../lib/history-search');
test('normalizes Persian and Arabic digits and letters',()=>{assert(search.matches('۱۲٣ كریم',['123 کریم']));assert(search.matches('كريم',['کریم']));assert(!search.matches('xyz',['123']));});
test('delivery and driver history search across pages without exposing other drivers',async()=>{
 const orders=[];for(let i=0;i<145;i++)orders.push({id:'id'+i,orderNo:String(1000+i),customer:{name:i===0?'کریم هدف':'مشتری'},dispatch:{status:'SALES_FINALIZED',driverId:i===1?'other':'mine',driverName:'علی',deliveredAt:`2025-01-${String(i%28+1).padStart(2,'0')}`}});
 const db={orders,drivers:[{id:'mine',fullName:'راننده'}]},routes=[];
 const mock={dispatchViews:o=>[{order:o,dispatch:o.dispatch}],publicOrder:o=>o,todayKey:()=>'',localDay:()=>''};
 const req=p=>p==='../http'?{atomicRoute:(method,url,opts,handler)=>routes.push({method,url,handler}),fail:(code,msg)=>{throw Error(code+msg);}}:p==='../store'?{get:()=>db}:p==='../dispatch'?mock:p==='../history-search'?search:p==='../store-order-search-values'?{orderSearchValues:()=>search.orderValues}:p==='../pickup-legacy-guard'?{}:require(p);
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../lib/routes/dispatch.js'),'utf8'),{require:req,URLSearchParams});
 const sales=routes.find(r=>r.url==='/api/sales/dispatch-deliveries'),driver=routes.find(r=>r.url==='/api/driver/orders');
 let result=(await sales.handler({query:new URLSearchParams({historyOffset:'60',historyQ:'۱۰۰۰'})})).body;assert.equal(result.finalizedTotal,1);assert.equal(result.finalizedOffset,0);assert.equal(result.finalized[0].id,'id0');
 result=(await driver.handler({user:{roleCode:'driver',driverId:'mine'},query:new URLSearchParams({historyQ:'كريم هدف'})})).body;assert.equal(result.historyTotal,1);assert.equal(result.history[0].id,'id0');
 result=(await driver.handler({user:{roleCode:'driver',driverId:'mine'},query:new URLSearchParams({historyQ:'1001'})})).body;assert.equal(result.historyTotal,0);
});
