'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{createRequire}=require('node:module');
const source=fs.readFileSync('lib/routes/core.js','utf8'),localRequire=createRequire(path.join(process.cwd(),'lib/routes/core.js'));
test('visit pages project only selected records and preserve search, business-day and role scope',()=>{
 const db={meta:{businessDayActivatedAt:'2025-01-01T00:00:00Z'},orders:[],visits:[],customers:[]};
 for(let i=0;i<50;i++){db.visits.push({id:'v'+i,customerId:'c'+i,status:i%2?'WAITING_SALES':'EXITED',createdAt:'2026-01-01T12:00:00Z',exitedAt:'2026-01-01T14:00:00Z'});db.customers.push({id:'c'+i,name:'مشتری '+i,phone:'0912'+i});db.orders.push({id:'o'+i,visitId:'v'+i,orderNo:'R'+i,status:'SETTLED',createdAt:'2026-01-01T12:00:00Z'});}
 let lookups=0;const c={store:{get:()=>db},repo:{repos:{visits:{all:()=>db.visits.slice()}},lookups:{customerOf:id=>{lookups++;return db.customers.find(x=>x.id===id)||{};}}},roleOf:u=>u.roleCode,isGateExitAvailable:localRequire('../gate-exit-availability'),normalizePlate:localRequire('../domain').normalizePlate,businessToday:()=>'2026-01-01',fail:(status,msg)=>{throw Object.assign(Error(msg),{status});},require:localRequire,route:(m,u,o,fn)=>c.handler=fn};
 vm.createContext(c);vm.runInContext(source.slice(source.indexOf("route('GET', '/api/visits'"),source.indexOf('// ---------- گزارش مدیریتی')),c);
 const call=(query,role='gate')=>c.handler({query:new URLSearchParams(query),user:{roleCode:role}}).body;
 let result=call({view:'daily',limit:'10',offset:'0'});assert.equal(result.total,50);assert.equal(result.visits.length,10);assert.equal(lookups,10);assert.equal(result.visits[0].id,'v49');assert.equal(result.visits[0].order.orderNo,'R49');
 lookups=0;result=call({view:'daily',status:'WAITING_SALES',limit:'10',offset:'10'},'sales');assert.equal(result.total,25);assert.equal(result.visits.length,10);assert.equal(lookups,10);assert(result.visits.every(v=>v.status==='WAITING_SALES'));
 result=call({view:'daily',q:'R42',limit:'10'});assert.equal(result.total,1);assert.equal(result.visits[0].id,'v42');
 assert.throws(()=>call({view:'daily',revision:'stale'}),{status:409});assert.throws(()=>call({view:'daily',from:'2026-02-30'}),{status:400});
});
