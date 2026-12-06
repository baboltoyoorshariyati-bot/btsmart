'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');

test('ثبت واقعی سفارش‌های فوری پس از ۱۷ در تهران موعد صحیح دارد و تحویل روز کاری مجاز است',{timeout:60000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-cutoff-api-')),clock=path.join(dir,'clock.js'),base=`http://127.0.0.1:${port}`;
 // ۱۴ آذر ۱۴۰۵، ساعت ۲۰:۲۰ تهران. Freeze only the child test server.
 fs.writeFileSync(clock,"const NativeDate=Date; const instant=Date.parse('2026-12-05T16:50:00.000Z'); global.Date=class extends NativeDate {constructor(...a){super(...(a.length?a:[instant]));} static now(){return instant;} };\n");
 let proc;
 const start=async()=>{proc=spawn(process.execPath,['--require',clock,'server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,TZ:'Asia/Tehran',HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,SQLITE_FILE:path.join(dir,'test.sqlite'),ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('server startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(timer);resolve();}});proc.once('exit',c=>{clearTimeout(timer);reject(Error('server exited '+c));});});};
 const stop=async()=>{if(proc&&proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}};
 try{
  await start();
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,json:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${url}: ${r.status} ${JSON.stringify(r.json)}`);return r.json;};
  let admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
  for(const [username,roleCode,extra] of [['sales','sales',{}],['warehouse','warehouse',{}],['shop','store',{storeName:'فروشگاه'}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'آزمون',password:'Changed!2345',mustChangePassword:false,...extra},admin);
  const login=async username=>(await call('POST','/api/login',{username,password:'Changed!2345'})).cookie;let sales=await login('sales'),wh=await login('warehouse'),shop=await login('shop');
  assert.equal((await ok('GET','/api/server-time')).tzOffsetMinutes,210);
  const item={productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'},day='2026-12-06';
  // The immediate path uses the server's real registration minute, not the
  // browser's clock or the old midnight sentinel. Future orders stay scheduled.
  const immediateBody={name:'تلفنی فوری',phone:'09121112237',deliveryMode:'DELIVERY',dispatchPlace:'بابل',immediate:true,items:[item]};
  const immediate=(await ok('POST','/api/orders/remote',immediateBody,sales)).order;
  assert.equal(immediate.status,'WAREHOUSE_PENDING');assert.equal(immediate.scheduledDate,'2026-12-05');assert.equal(immediate.scheduledAt,'2026-12-05T20:20');assert.equal(immediate.createdAt,'2026-12-05T16:50:00.000Z');assert.equal(immediate.shipmentBusinessDay,day);assert.equal(immediate.remoteEntryMode,'IMMEDIATE');
  const immediatePickup=(await ok('POST','/api/orders/remote',{...immediateBody,name:'فوری حضوری تحویل',phone:'09121112238',deliveryMode:'PICKUP',dispatchPlace:''},sales)).order;
  assert.equal(immediatePickup.status,'WAREHOUSE_PENDING');assert.equal(immediatePickup.scheduledAt,'2026-12-05T20:20');assert.equal(immediatePickup.shipmentBusinessDay,day);
  const scheduled=(await ok('POST','/api/orders/remote',{...immediateBody,immediate:false,scheduledDate:'2026-12-06',scheduledAt:'2026-12-06T10:00'},sales)).order;
  assert.equal(scheduled.status,'SCHEDULED_REMOTE');assert.equal(scheduled.scheduledAt,'2026-12-06T10:00');
  assert.equal((await call('POST','/api/orders/remote',{...immediateBody,scheduledAt:'2026-12-06T10:00'},sales)).status,400);
  assert.equal((await call('POST','/api/orders/remote',{...immediateBody,immediate:'true'},sales)).status,400);
  const inbox=(await ok('GET','/api/orders?status=WAREHOUSE_PENDING&limit=100',undefined,wh)).orders;
  assert(inbox.some(o=>o.id===immediate.id));assert(inbox.some(o=>o.id===immediatePickup.id));assert(!inbox.some(o=>o.id===scheduled.id));
  const notices=(await ok('GET','/api/notifications',undefined,wh)).notifications;assert(notices.some(n=>n.entityId===immediate.id&&n.type==='NEW_REMOTE_ORDER'));assert(!notices.some(n=>n.entityId===scheduled.id&&n.type==='NEW_REMOTE_ORDER'));
  const initialHistory=await ok('GET',`/api/admin/orders/${immediate.id}/history`,undefined,admin);assert(initialHistory.events.some(e=>e.action==='CREATE_REMOTE_ORDER'&&e.details.remoteEntryMode==='IMMEDIATE'&&e.details.scheduledAt==='2026-12-05T20:20'));
  const visit=(await ok('POST','/api/visits',{name:'آزمون',phone:'09121112233',noVehicle:true},admin)).visit;
  const onsite=(await ok('POST','/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',items:[item]},sales)).order;
  const remote=(await ok('POST','/api/orders/remote',{name:'آزمون دوم',phone:'09121112234',deliveryMode:'PICKUP',scheduledDate:'2026-12-05',scheduledAt:'2026-12-05T00:00',items:[item]},sales)).order;
  const delivery=(await ok('POST','/api/orders/remote',{name:'نمونه پخش',phone:'09121112235',deliveryMode:'DELIVERY',dispatchPlace:'بابل',scheduledDate:'2026-12-05',scheduledTime:'00:00',transportWorkflow:true,items:[item]},sales)).order;
  const store=(await ok('POST','/api/store/orders',{storeOrderKind:'BULK',items:[item]},shop)).order;
  const sent=(await ok('POST',`/api/store/orders/${store.id}/quick-send`,{},sales)).order;
  for(const order of [onsite,remote,delivery,sent]){
   assert.equal(order.createdAt,'2026-12-05T16:50:00.000Z');assert.equal(order.shipmentBusinessDay,day);assert.equal(order.scheduledBusinessDay,day);
  }
  // Simulate pre-upgrade records, which had no businessDueDay. This updates
  // only a temporary test database and retains the original timestamps.
  const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(path.join(dir,'test.sqlite'));
  const load=db.prepare('SELECT payload FROM orders WHERE id=?'),save=db.prepare('UPDATE orders SET payload=? WHERE id=?');
  for(const order of [remote,delivery]){const raw=JSON.parse(load.get(order.id).payload);delete raw.businessDueDay;delete raw.deliveryDatePolicy;delete raw.remoteEntryMode;raw.deliveryDate='2026-12-05';save.run(JSON.stringify(raw),order.id);}
  const before=load.get(remote.id).payload;
  const legacy=(await ok('GET',`/api/orders/${remote.id}`,undefined,sales)).order;
  assert.equal(legacy.shipmentBusinessDay,'2026-12-05');assert.equal(legacy.scheduledBusinessDay,'2026-12-05');assert.equal(load.get(remote.id).payload,before,'reading must not modify historical data');
  db.close();
  const queue=(await ok('GET','/api/orders?status=WAREHOUSE_PENDING&limit=100',undefined,wh)).orders;
  for(const order of [onsite,sent])assert.equal(queue.find(o=>o.id===order.id)?.scheduledBusinessDay,day);
  assert.equal(queue.find(o=>o.id===remote.id)?.scheduledBusinessDay,'2026-12-05');
  assert.equal(queue.find(o=>o.id===delivery.id)?.scheduledBusinessDay,'2026-12-05');
  await ok('POST',`/api/orders/${delivery.id}/warehouse/accept`,{},wh);
  const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده آزمون',phone:'09121112236'},admin)).driver;
  const vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},admin)).vehicle;
  await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},admin);
  await ok('POST',`/api/transport/plans/${delivery.id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},admin);
  const send={physicalHandoverConfirmed:true,items:[{itemId:delivery.items[0].id,deliveredKg:2}]};
  const denied=await call('POST',`/api/orders/${delivery.id}/warehouse`,send,wh);
  assert.equal(denied.status,409);assert.equal(denied.json.code,'DELIVERY_DAY_MISMATCH');
  const unchanged=(await ok('GET',`/api/orders/${delivery.id}`,undefined,sales)).order;
  assert.equal(unchanged.status,'WAREHOUSE_PREPARING');assert.equal(unchanged.items[0].deliveredKg,null);assert(!unchanged.transportHandovers?.['0']);
  // Restart simulates deploying the repair to a persisted old database.
  await stop();await start();admin=await login('admin');sales=await login('sales');wh=await login('warehouse');
  const repaired=(await ok('GET',`/api/orders/${delivery.id}`,undefined,sales)).order;
  assert.equal(repaired.businessDueDay,day);assert.equal(repaired.scheduledBusinessDay,day);assert.equal(repaired.createdAt,delivery.createdAt);assert.equal(repaired.scheduledAt,delivery.scheduledAt);
  const updatedQueue=(await ok('GET','/api/orders?status=WAREHOUSE_PREPARING&limit=100',undefined,wh)).orders;
  assert.equal(updatedQueue.find(o=>o.id===delivery.id)?.scheduledBusinessDay,day);

  const dispatched=await ok('POST',`/api/orders/${delivery.id}/warehouse`,send,wh);
  assert(dispatched.handover.physicalHandoverConfirmed);assert.equal(dispatched.handover.document.scheduledBusinessDay,day);
  assert.equal(dispatched.order.canChangeShippingDay,false);
  const history=await ok('GET',`/api/admin/orders/${delivery.id}/history`,undefined,admin);
  assert.equal(history.events.filter(e=>e.action==='LEGACY_PHONE_BUSINESS_DAY_REPAIRED'&&e.details.before==='2026-12-05'&&e.details.after===day).length,1);assert.equal((await ok('GET','/api/admin/audit/verify',undefined,admin)).ok,true);
  await ok('POST',`/api/orders/${remote.id}/warehouse/accept`,{},wh);
  await ok('POST',`/api/orders/${remote.id}/warehouse/start-preparing`,{},wh);
  await ok('POST',`/api/pickup/${remote.id}/entry`,{name:'تحویل‌گیرنده',phone:'09121112234',noVehicle:true},admin);
  const handover={physicalHandoverConfirmed:true,items:[{itemId:remote.items[0].id,deliveredKg:2}]};
  const pickup=await ok('POST',`/api/pickup/${remote.id}/handover`,handover,wh);
  assert.equal(pickup.handover.document.scheduledBusinessDay,day);const delivered=(await ok('GET',`/api/orders/${remote.id}`,undefined,sales)).order;assert.equal(delivered.shipmentBusinessDay,day);assert.equal(delivered.businessDueDay,day);assert(delivered.pickupHandover);
  await ok('POST',`/api/orders/${onsite.id}/warehouse/accept`,{},wh);
  const done=await ok('POST',`/api/orders/${onsite.id}/warehouse`,{physicalHandoverConfirmed:true,items:[{itemId:onsite.items[0].id,deliveredKg:2}]},wh);
  assert.equal(done.handover.physicalHandoverConfirmed,true);assert.equal(done.order.shipmentBusinessDay,day);
  await stop();await start();admin=await login('admin');sales=await login('sales');
  const again=await ok('GET',`/api/admin/orders/${delivery.id}/history`,undefined,admin);assert.equal(again.events.filter(e=>e.action==='LEGACY_PHONE_BUSINESS_DAY_REPAIRED').length,1);assert.equal((await ok('GET',`/api/orders/${delivery.id}`,undefined,sales)).order.shipmentBusinessDay,day);
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
});
