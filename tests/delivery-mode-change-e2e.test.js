'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const businessToday=()=>require('../lib/business-day').businessDay(new Date());
test('تغییر روش تا سند انبار و تسویه پخش با بستانکاری اضافه‌بیعانه', {timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-mode2-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url}: ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
  const cookies={};for(const role of ['sales','gate','dispatch','warehouse','store']){await ok('POST','/api/admin/users',{username:'dm-'+role,roleCode:role,fullName:role,position:'آزمون',password:pass,mustChangePassword:false,...(role==='store'?{storeName:'شعبه ۱'}:{})},admin);cookies[role]=(await call('POST','/api/login',{username:'dm-'+role,password:pass})).cookie;}
  const {sales,gate,dispatch,warehouse,store}=cookies;
  const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده',phone:'09121112233'},dispatch)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},dispatch)).vehicle;
  await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},dispatch);
  let seq=0;const create=async(extra={})=>(await ok('POST','/api/orders/remote',{name:'مشتری '+(++seq),phone:'0912666'+String(seq).padStart(4,'0'),scheduledTime:'00:00',deliveryDate:businessToday(),deliveryMode:'PICKUP',items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'}],...extra},sales)).order;
  const load=async id=>(await ok('GET',`/api/orders/${id}`,null,sales)).order;
  const change=(o,mode,cookie=sales)=>call('PUT',`/api/orders/${o.id}/delivery-mode`,{deliveryMode:mode,dispatchPlace:'بابل',expectedDeliveryMode:o.deliveryMode||'',expectedUpdatedAt:o.updatedAt},cookie);
  let o=await create({deposit:{amount:100,type:'CASH'}});
  assert.equal((await change(o,'DELIVERY',gate)).status,403);
  await ok('POST',`/api/orders/${o.id}/warehouse/accept`,{},warehouse);await ok('POST',`/api/orders/${o.id}/warehouse/start-preparing`,{},warehouse);
  await ok('POST',`/api/orders/${o.id}/warehouse/draft`,{revision:0,items:[{itemId:o.items[0].id,deliveredKg:1}]},warehouse);o=await load(o.id);
  const switched=await change(o,'DELIVERY');assert.equal(switched.status,200,JSON.stringify(switched.data));assert.equal(switched.data.order.deposit.amount,100);assert.equal(switched.data.order.warehouseWeightDraft.items[0].deliveredKg,1);
  assert.equal((await change(o,'DELIVERY')).status,409,'stale editor');o=switched.data.order;
  assert.equal((await call('POST',`/api/pickup/${o.id}/entry`,{name:'گیرنده',phone:'09121112244',noVehicle:true},gate)).status,409);
  await ok('POST',`/api/transport/plans/${o.id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},dispatch);o=await load(o.id);
  let back=await change(o,'PICKUP');assert.equal(back.status,200,JSON.stringify(back.data));o=back.data.order;assert.deepEqual(o.transportAssignments,{});assert.equal(o.transportAssignmentHistory.at(-1).driverId,driver.id);assert.equal(o.transportAssignmentHistory.at(-1).reason,'DELIVERY_MODE_CHANGED');
  assert(!(await ok('GET','/api/transport/plans',null,dispatch)).orders.some(x=>x.id===o.id));assert((await ok('GET','/api/notifications',null,dispatch)).notifications.some(n=>n.entityId===o.id&&n.type==='ORDER_DELIVERY_MODE_CHANGED'));
  o=(await change(o,'DELIVERY')).data.order;await ok('POST',`/api/transport/plans/${o.id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},dispatch);
  await ok('POST',`/api/orders/${o.id}/warehouse`,{draftRevision:1,items:[{itemId:o.items[0].id,deliveredKg:2}]},warehouse);o=await load(o.id);assert.equal((await change(o,'PICKUP')).status,409,'document issued');
  const doc=(await ok('GET',`/api/warehouse/delivered/${o.id}`,null,warehouse)).order;await ok('POST',`/api/warehouse/transport-handovers/${o.id}`,{physicalHandoverConfirmed:true,handoverToken:doc.handoverToken},warehouse);
  await ok('POST',`/api/sales/transport-invoices/${o.id}`,{items:[{itemId:o.items[0].id,unitPrice:100}]},sales);
  assert.equal((await ok('GET',`/api/sales/transport-invoices/${o.id}`,null,sales)).deposit.amount,100);
  await ok('POST',`/api/gate/transport-shipments/${o.id}/depart`,{},gate);
  const closed=await ok('POST',`/api/sales/transport-invoices/${o.id}/close`,{returns:[{itemId:o.items[0].id,returnKg:2}],settlementMethods:[]},sales);
  assert.equal(closed.payment.totalAmount,0);assert.equal(closed.payment.depositAmount,100);assert.equal(closed.payment.depositExcessAmount,100);assert.equal(closed.payment.amountDue,0);
  let debts=await ok('GET',`/api/customers/${o.customerId}/debts`,null,sales);assert.equal(debts.credit,100);assert.equal(debts.balance,0);assert.equal(debts.invoices[0].credit,100);
  // A partial return with a positive remaining charge deducts deposit only once.
  let second=await create({deposit:{amount:70,type:'CASH'}});second=(await change(second,'DELIVERY')).data.order;
  await ok('POST',`/api/orders/${second.id}/warehouse/accept`,{},warehouse);await ok('POST',`/api/orders/${second.id}/warehouse`,{items:[{itemId:second.items[0].id,deliveredKg:2}]},warehouse);
  await ok('POST',`/api/transport/plans/${second.id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},dispatch);const doc2=(await ok('GET',`/api/warehouse/delivered/${second.id}`,null,warehouse)).order;
  await ok('POST',`/api/warehouse/transport-handovers/${second.id}`,{physicalHandoverConfirmed:true,handoverToken:doc2.handoverToken},warehouse);await ok('POST',`/api/sales/transport-invoices/${second.id}`,{items:[{itemId:second.items[0].id,unitPrice:100}]},sales);await ok('POST',`/api/gate/transport-shipments/${second.id}/depart`,{},gate);
  assert.equal((await call('POST',`/api/sales/transport-invoices/${second.id}/close`,{returns:[{itemId:second.items[0].id,returnKg:0.5}],settlementMethods:[{type:'CASH',amount:150}]},sales)).status,400);
  const partial=await ok('POST',`/api/sales/transport-invoices/${second.id}/close`,{returns:[{itemId:second.items[0].id,returnKg:0.5}],settlementMethods:[{type:'CASH',amount:80}]},sales);assert.equal(partial.payment.totalAmount,150);assert.equal(partial.payment.amountDue,80);assert.equal(partial.payment.depositExcessAmount,0);
  // Partial return where deposit exceeds the net invoice creates an exact credit.
  let third=await create({deposit:{amount:175,type:'CASH'}});third=(await change(third,'DELIVERY')).data.order;
  await ok('POST',`/api/orders/${third.id}/warehouse/accept`,{},warehouse);await ok('POST',`/api/orders/${third.id}/warehouse`,{items:[{itemId:third.items[0].id,deliveredKg:2}]},warehouse);
  await ok('POST',`/api/transport/plans/${third.id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},dispatch);const doc3=(await ok('GET',`/api/warehouse/delivered/${third.id}`,null,warehouse)).order;
  await ok('POST',`/api/warehouse/transport-handovers/${third.id}`,{physicalHandoverConfirmed:true,handoverToken:doc3.handoverToken},warehouse);await ok('POST',`/api/sales/transport-invoices/${third.id}`,{items:[{itemId:third.items[0].id,unitPrice:100}]},sales);await ok('POST',`/api/gate/transport-shipments/${third.id}/depart`,{},gate);
  const excess=await ok('POST',`/api/sales/transport-invoices/${third.id}/close`,{returns:[{itemId:third.items[0].id,returnKg:1}],settlementMethods:[]},sales);assert.equal(excess.payment.depositExcessAmount,75);assert.equal(excess.payment.totalAmount,100);
  assert.equal((await ok('GET',`/api/customers/${third.customerId}/debts`,null,sales)).credit,75);
  // The pickup entry and route switch are serialized by the same transaction.
  const race=await create();const [routed,entered]=await Promise.all([change(race,'DELIVERY'),call('POST',`/api/pickup/${race.id}/entry`,{name:'گیرنده',phone:'09121112255',noVehicle:true},gate)]);
  assert.equal(Number(routed.status===200)+Number(entered.status===201),1,JSON.stringify({routed,entered}));assert([routed.status,entered.status].includes(409));
  // If dispatch assigns concurrently, pickup wins cleanly whether assignment
  // committed first or was rejected after the switch; no active resource leaks.
  const assignmentRace=await create({deliveryMode:'DELIVERY',dispatchPlace:'بابل'});
  const [toPickup,assignment]=await Promise.all([change(assignmentRace,'PICKUP'),call('POST',`/api/transport/plans/${assignmentRace.id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},dispatch)]);
  assert.equal(toPickup.status,200,JSON.stringify({toPickup,assignment}));assert([200,409].includes(assignment.status),JSON.stringify(assignment));
  const raceState=await load(assignmentRace.id);assert.equal(raceState.deliveryMode,'PICKUP');assert.deepEqual(raceState.transportAssignments,{});if(assignment.status===200)assert.equal(raceState.transportAssignmentHistory.at(-1).driverId,driver.id);
  // An explicit selection can migrate a safe legacy order; no mode is guessed.
  let legacy=await create();const {DatabaseSync}=require('node:sqlite');const raw=new DatabaseSync(path.join(dir,'baboltoyoor.db'));raw.prepare("UPDATE orders SET payload=json_remove(payload,'$.transportWorkflow','$.deliveryMode','$.pickupWorkflow') WHERE id=?").run(legacy.id);raw.close();legacy=await load(legacy.id);assert.equal(legacy.deliveryMode,undefined);
  const migrated=await change(legacy,'DELIVERY');assert.equal(migrated.status,200,JSON.stringify(migrated.data));assert.equal(migrated.data.order.transportWorkflow,1);
  let visit=await create();await ok('POST',`/api/pickup/${visit.id}/entry`,{name:'گیرنده',phone:'09121112255',noVehicle:true},gate);visit=await load(visit.id);assert.equal((await change(visit,'DELIVERY')).status,409);
  const onsiteVisit=(await ok('POST','/api/visits',{name:'حضوری',phone:'09121112288',noVehicle:true},gate)).visit;let onsite=(await ok('POST','/api/orders',{visitId:onsiteVisit.id,deliveryMode:'PICKUP',items:[{productId:'p01',requestedQty:1,requestedUnit:'کیلوگرم'}]},sales)).order;
  await ok('POST',`/api/orders/${onsite.id}/warehouse/accept`,{},warehouse);onsite=await load(onsite.id);const onsiteChange=await change(onsite,'DELIVERY');assert.equal(onsiteChange.status,200,JSON.stringify(onsiteChange.data));assert.equal(onsiteChange.data.order.visitId,onsiteVisit.id);
  const shop=(await ok('POST','/api/store/orders',{name:'فروشگاه',phone:'09121112238',items:[{productId:'p01',requestedQty:1,requestedUnit:'کیلوگرم'}]},store)).order;assert.equal((await change(shop,'PICKUP')).status,409);
  const logs=await ok('GET','/api/admin/audit?action=ORDER_DELIVERY_MODE_CHANGED&entityId='+o.id,null,admin);assert(logs.audit.length>=3);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
