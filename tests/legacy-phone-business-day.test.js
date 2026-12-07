'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {candidate,recover}=require('../lib/legacy-phone-business-day');

test('legacy midnight repair requires creation evidence and protects explicit or historical records',()=>{
 const old=process.env.TZ;process.env.TZ='Asia/Tehran';try{
  const activation='2026-11-01T00:00:00Z';
  const order={id:'one',orderType:'REMOTE',source:'SALES_REMOTE',status:'WAREHOUSE_PREPARING',createdAt:'2026-12-05T16:50:00Z',scheduledDate:'2026-12-05',scheduledAt:'2026-12-05T00:00'};
  const create={entityType:'order',entityId:'one',action:'CREATE_REMOTE_ORDER',details:{scheduledDate:order.scheduledDate,scheduledAt:order.scheduledAt}};
  assert.equal(candidate(order,[create],activation),'2026-12-06');
  for(const fields of [
   {orderType:'STORE'},{source:'OTHER'},{status:'SETTLEMENT_PENDING'},{status:'CLOSED'},
   {businessDueDay:'2026-12-05'},{shippingDueBusinessDay:'2026-12-05'},{scheduleSetAt:'2026-12-05T17:00:00Z'},
   {warehouseCompletedAt:'x'},{warehouseDocumentNo:'12'},{transportInvoice:{}},{exitedAt:'x'},{completedAt:'x'},{pickupHandover:{}},{warehouseHandover:{}},
   {transportDeparture:{}},{transportHandovers:{0:{}}},{transportStoreTrips:{1:{}}},{dispatch:{}},{dispatches:[{}]},
   {scheduledAt:'2026-12-05T08:00'},{scheduledAt:'2026-12-06T00:00'},{scheduledDate:'2026-12-06'},
   {createdAt:'2026-12-05T13:29:00Z'},{createdAt:'invalid'}
  ])assert.equal(candidate({...order,...fields},[create],activation),null,JSON.stringify(fields));
  assert.equal(candidate(order,[],activation),null);assert.equal(candidate(order,[create,create],activation),null);
  assert.equal(candidate(order,[{...create,details:{...create.details,scheduledAt:'2026-12-05T08:00'}}],activation),null);
  for(const action of ['UPDATE_REMOTE_ORDER','ORDER_SHIPPING_DAY_CHANGED','WAREHOUSE_FINALIZE','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER','FINAL_SETTLEMENT','FINAL_EXIT','DISPATCH_DELIVERED'])assert.equal(candidate(order,[create,{entityType:'order',entityId:'one',action}],activation),null,action);
  assert.equal(candidate(order,[create],null),null);assert.equal(candidate(order,[create],'2026-12-06T00:00:00Z'),null);
  for(const collection of [{payments:[{orderId:'one'}]},{orderItems:[{orderId:'one',itemStatus:'DELIVERED'}]},{orderItems:[{orderId:'one',deliveredKg:1}]}]){
   const blocked={orders:[{...order}],audit:[create],meta:{businessDayActivatedAt:activation},...collection};
   assert.equal(recover(blocked,()=>assert.fail('history must not change')),0);
  }
  const db={orders:[order],audit:[create],meta:{businessDayActivatedAt:activation}},records=[];
  const timestamps=JSON.stringify({createdAt:order.createdAt,scheduledAt:order.scheduledAt,scheduledDate:order.scheduledDate});
  assert.equal(recover(db,(o,details)=>records.push({id:o.id,...details})),1);
  assert.equal(order.businessDueDay,'2026-12-06');assert.equal(JSON.stringify({createdAt:order.createdAt,scheduledAt:order.scheduledAt,scheduledDate:order.scheduledDate}),timestamps);
  assert.equal(records[0].before,'2026-12-05');assert.equal(records[0].after,'2026-12-06');assert.equal(recover(db,()=>assert.fail('must be idempotent')),0);
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});

test('repair and audit roll back together if writing the audit fails',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-legacy-due-transaction-'));
 try{
  const code=`const assert=require('node:assert/strict'),store=require('./lib/store'),tx=require('./lib/transport-transaction');store.init();
   store.get().meta.businessDayActivatedAt='2026-11-01T00:00:00Z';
   const order={id:'legacy',orderType:'REMOTE',source:'SALES_REMOTE',status:'WAREHOUSE_PREPARING',createdAt:'2026-12-05T16:50:00Z',scheduledDate:'2026-12-05',scheduledAt:'2026-12-05T00:00'};
   store.get().orders.push(order);store.audit(null,'CREATE_REMOTE_ORDER','order',order.id,{scheduledAt:order.scheduledAt,scheduledDate:order.scheduledDate});
   const length=store.get().audit.length;
   assert.throws(()=>tx(()=>require('./lib/legacy-phone-business-day').recover(store.get(),(o,d)=>{store.audit(null,'LEGACY_PHONE_BUSINESS_DAY_REPAIRED','order',o.id,d);throw Error('forced failure');})),/forced failure/);
   assert.equal(store.get().orders.find(o=>o.id==='legacy').businessDueDay,undefined);assert.equal(store.get().audit.length,length);assert.equal(store.verifyAuditChain().ok,true);
   tx(()=>require('./lib/legacy-phone-business-day').recover(store.get(),(o,d)=>store.audit(null,'LEGACY_PHONE_BUSINESS_DAY_REPAIRED','order',o.id,d)));
   assert.equal(store.get().orders.find(o=>o.id==='legacy').businessDueDay,'2026-12-06');assert.equal(store.get().audit.length,length+1);assert.equal(store.verifyAuditChain().ok,true);store.sql.close();`;
  const p=spawnSync(process.execPath,['-e',code],{cwd:path.join(__dirname,'..'),env:{...process.env,TZ:'Asia/Tehran',DATA_DIR:dir,SQLITE_FILE:path.join(dir,'db.sqlite'),ADMIN_INITIAL_PASSWORD:'Initial!2345'},encoding:'utf8'});
  assert.equal(p.status,0,p.stderr+'\n'+p.stdout);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
