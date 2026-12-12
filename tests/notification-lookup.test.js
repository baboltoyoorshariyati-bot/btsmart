'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{createRequire}=require('node:module');
const source=fs.readFileSync('lib/routes/core.js','utf8'),localRequire=createRequire(path.join(process.cwd(),'lib/routes/core.js'));
test('indexed notification visibility and navigation match legacy lookups, per request and branch',()=>{
 const db={orders:[{id:'o1',orderType:'STORE',branchNo:2,status:'WAREHOUSE_PENDING'},{id:'o1',orderType:'STORE',branchNo:3,status:'CLOSED'},{id:'o2',orderType:'REMOTE',status:'SETTLEMENT_PENDING'},{id:NaN,orderType:'STORE',branchNo:2}],visits:[{id:'v',status:'WAITING_SALES'},{id:'v',status:'ORDERED'},{id:NaN,status:'WAITING_SALES'}],storeTransfers:[{id:'t'}]};
 const ctx={store:{get:()=>db},normalizeRole:x=>x,require:localRequire};vm.createContext(ctx);vm.runInContext(source.slice(source.indexOf('const roleOf'),source.indexOf('// ---------- اعلان‌ها'))+'\nthis.visibleNotifFor=visibleNotifFor;',ctx);
 const lookup=ctx.notificationLookups(db),users=[{id:'a',roleCode:'admin'},{id:'b',roleCode:'store',branchNo:2},{id:'c',roleCode:'store',branchNo:3},{id:'s',roleCode:'sales'},{id:'g',roleCode:'gate'}];
 const events=[{targetRole:'store',entityType:'order',entityId:'o1',type:'STORE_DELIVERY_UPDATE'},{targetRole:'store',entityType:'order',entityId:'missing'}, {targetRole:'sales',entityType:'order',entityId:'o2',type:'WAREHOUSE_DONE'}, {targetRole:'sales',entityType:'visit',entityId:'v',type:'NEW_VISIT'}, {targetRole:'gate',entityType:'visit',entityId:'v',type:'ONSITE_CANCELLATION_EXIT'}, {targetRole:'sales',entityType:'store_transfer',entityId:'t'}, {targetRole:'sales',entityType:'visit',entityId:NaN,type:'NEW_VISIT'}];
 for(const n of events){assert.equal(ctx.notificationSection(n,lookup),ctx.notificationSection(n));for(const u of users)assert.equal(ctx.visibleNotifFor(n,u,lookup),ctx.visibleNotifFor(n,u));}
 assert.equal(ctx.visibleNotifFor(events[0],users[1],lookup),true);assert.equal(ctx.visibleNotifFor(events[0],users[2],lookup),false);
 db.orders.unshift({id:'o1',orderType:'STORE',branchNo:3,status:'CLOSED'});const fresh=ctx.notificationLookups(db);assert.equal(ctx.visibleNotifFor(events[0],users[2],fresh),true);assert.equal(ctx.visibleNotifFor(events[0],users[1],fresh),false);
});
