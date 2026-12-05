'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {businessDay}=require('../lib/business-day'),{dueDay,assertHandoverDay,canChange}=require('../lib/shipping-deadline');
const {cartableHistory}=require('../lib/order-cartable-history');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('مرز ۱۷، تاریخ موعد، سفارش حضوری و تاریخ نامشخص برای تحویل',()=>{
 const activation='2020-01-01T00:00:00Z';
 const order={orderType:'REMOTE',createdAt:'2026-04-01T09:00:00',scheduledAt:'2026-04-01T20:00'};
 assert.equal(dueDay(order,activation),'2026-04-02');
 assertHandoverDay(order,activation,new Date(2026,3,1,17));assertHandoverDay(order,activation,new Date(2026,3,2,16,59));
 assert.throws(()=>assertHandoverDay(order,activation,new Date(2026,3,1,16,59)),e=>e.code==='DELIVERY_DAY_MISMATCH');
 assert.throws(()=>assertHandoverDay(order,activation,new Date(2026,3,2,17)),e=>e.code==='DELIVERY_DAY_MISMATCH');
 assert.equal(dueDay({orderType:'ONSITE',createdAt:'2026-04-01T20:00:00'},activation),'2026-04-02');
 assert.equal(dueDay({orderType:'STORE'},activation),null);
 assert.throws(()=>assertHandoverDay({orderType:'STORE'},activation,new Date(2026,3,2,10)),e=>e.code==='DELIVERY_DAY_MISSING');
 assert.equal(dueDay({...order,shippingDueBusinessDay:'2026-04-03'},activation),'2026-04-03');
});

test('ثبت تحویل هر دو سرویس فروشگاه بیرون روز کاری موعد مشترک ممنوع است',()=>{
 const {record}=require('../lib/store-send-handover'),today=businessDay(new Date()),date=new Date(today+'T12:00:00');
 const shift=n=>{const d=new Date(date);d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 for(const run of [1,2])for(const offset of [-1,1]){
  const order={id:'store',orderType:'STORE',transportWorkflow:1,shippingDueBusinessDay:shift(offset),transportHandovers:run===2?{'1':{physicalHandoverConfirmed:true}}:{}};
  const before=JSON.stringify(order);
  assert.throws(()=>record({meta:{}},order,run,{body:{physicalHandoverConfirmed:true},user:{id:'wh'}},{}),e=>e.code==='DELIVERY_DAY_MISMATCH');
  assert.equal(JSON.stringify(order),before);
  if(run===2)assert.equal(canChange(order),false);
 }
});

test('قفل موعد فقط پس از تحویل فیزیکی یا خروج قطعی است، نه تخصیص یا تأیید انبار',()=>{
 const order={id:'o',status:'WAREHOUSE_PREPARING',warehouseAcceptedAt:'2026-01-01',transportAssignments:{1:{driverId:'d'}}};
 assert.equal(canChange(order),true);
 for(const patch of [{warehouseHandover:{}},{pickupHandover:{}},{transportHandovers:{1:{}}},{transportStoreTrips:{1:{}}},{dispatch:{status:'IN_TRANSIT'}}]) assert.equal(canChange({...order,...patch}),false);
 assert.equal(canChange({...order,dispatch:{status:'ASSIGNED'}}),true);
 assert.equal(canChange(order,[{entityType:'order',entityId:'o',action:'TRANSPORT_WAREHOUSE_HANDOVER'}]),false);
 assert.equal(canChange(order,[{entityType:'order',entityId:'other',action:'TRANSPORT_WAREHOUSE_HANDOVER'}]),true);
});
test('ورودها و اقدام‌های درخواست افزوده با شناسه صحیح و فاصله واقعی تطبیق می‌شوند',()=>{
 const order={id:'o',visitId:'v'},n=[{id:'n',entityType:'order',entityId:'o',targetRole:'sales',type:'STORE_ADDITION_REQUESTED',requestId:'r2',createdAt:'2026-04-01T10:00:00Z'}, {id:'x',entityType:'order',entityId:'different',targetRole:'sales',type:'STORE_ORDER_PENDING',createdAt:'2026-04-01T10:00:00Z'}];
 const events=[{seq:1,action:'STORE_ADDITION_SALES_REVIEWED',createdAt:'2026-04-01T10:02:00Z',details:{requestId:'r1'},actor:{name:'کاربر دیگر'}},{seq:2,action:'STORE_ADDITION_SALES_REVIEWED',createdAt:'2026-04-01T10:05:00Z',details:{requestId:'r2'},actor:{name:'فروش'}},{seq:3,action:'WAREHOUSE_ACCEPT_ORDER',createdAt:'2026-04-01T10:10:00Z'},{seq:4,action:'STORE_RUN_R1_SEND',createdAt:'2026-04-01T10:30:00Z',details:{}}];
 const rows=cartableHistory(order,n,events);assert.equal(rows.length,2);assert.equal(rows[0].elapsedMs,300000);assert.equal(rows[0].action.actor.name,'فروش');assert.equal(rows[1].elapsedMs,1200000);assert.equal(rows[1].action.action,'STORE_RUN_R1_SEND');
 assert.equal(cartableHistory(order,n,events.slice(0,1))[0].action,null);
});
test('تغییر موعد با ثبت سابقه و جلوگیری اتمی از ارسال پیش از روز مجاز؛ خروج بعد از تحویل آزاد است',{timeout:60000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-deadline-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,json:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,url+' '+r.status+' '+JSON.stringify(r.json));return r.json;};
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
  for(const [username,roleCode,extra] of [['sales','sales',{}],['warehouse','warehouse',{}],['shop','store',{storeName:'فروشگاه'}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:pass,mustChangePassword:false,...extra},admin);
  const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('sales'),wh=await login('warehouse'),shop=await login('shop');
  const futureDate=new Date();futureDate.setDate(futureDate.getDate()+2);const futureCalendar=[futureDate.getFullYear(),String(futureDate.getMonth()+1).padStart(2,'0'),String(futureDate.getDate()).padStart(2,'0')].join('-'),futureEntry=futureCalendar+'T20:00';
  const futureRemote=(await ok('POST','/api/orders/remote',{name:'مشتری آتی',phone:'09121112243',deliveryMode:'PICKUP',deliveryDate:futureCalendar,scheduledDate:futureCalendar,scheduledAt:futureEntry,items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'}]},sales)).order;
  assert.equal(futureRemote.scheduledAt,futureEntry);assert.equal(futureRemote.shipmentBusinessDay,businessDay(futureEntry));assert.equal(futureRemote.status,'SCHEDULED_REMOTE');
  const remoteEditUrl=`/api/orders/${futureRemote.id}/pre-warehouse-edit`,remoteEdit={expectedUpdatedAt:futureRemote.updatedAt,notes:'یادداشت غیرحضوری',items:[{id:futureRemote.items[0].id,productId:'p01',requestedQty:4,requestedUnit:'کیلوگرم'}]};
  const editedRemote=(await ok('PUT',remoteEditUrl,remoteEdit,sales)).order;assert.equal(editedRemote.items[0].requestedQty,4);assert.equal(editedRemote.items[0].id,futureRemote.items[0].id);assert.equal((await call('PUT',remoteEditUrl,remoteEdit,sales)).status,409);
  const futureStore=(await ok('POST','/api/store/orders',{storeOrderKind:'BULK',items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'}]},shop)).order;
  const approved=(await ok('POST',`/api/store/orders/${futureStore.id}/approve`,{scheduledAt:futureEntry},sales)).order;
  assert.equal(approved.scheduledAt,futureEntry);assert.equal(approved.shipmentBusinessDay,businessDay(futureEntry));assert.equal(approved.status,'SCHEDULED_REMOTE');
  const item=productId=>({productId,requestedQty:5,requestedUnit:'کیلوگرم'});
  const editStore=(await ok('POST','/api/store/orders',{storeOrderKind:'BULK',items:[item('p01'),item('p02')]},shop)).order;
  const sentForEdit=(await ok('POST',`/api/store/orders/${editStore.id}/quick-send`,{},sales)).order;
  const editUrl=`/api/orders/${editStore.id}/pre-warehouse-edit`,editBody={expectedUpdatedAt:sentForEdit.updatedAt,notes:'یادداشت فروش',items:[{...item('p01'),id:editStore.items[0].id,requestedQty:7},item('p03')]};
  assert.equal((await call('PUT',editUrl,editBody,wh)).status,403);
  const changed=(await ok('PUT',editUrl,editBody,sales)).order;
  assert.equal(changed.notes,'یادداشت فروش');assert.equal(changed.items.find(i=>i.id===editStore.items[0].id).requestedQty,7);assert.equal(changed.items.find(i=>i.id===editStore.items[1].id).itemStatus,'CANCELLED');
  assert.equal((await call('PUT',editUrl,editBody,sales)).status,409);
  await ok('POST',`/api/orders/${editStore.id}/warehouse/accept`,{},wh);
  assert.equal((await call('PUT',editUrl,{...editBody,expectedUpdatedAt:changed.updatedAt},sales)).status,409);
  const racing=(await ok('POST','/api/store/orders',{storeOrderKind:'BULK',items:[item('p01')]},shop)).order;
  const ready=(await ok('POST',`/api/store/orders/${racing.id}/quick-send`,{},sales)).order;
  const [racingEdit,racingAccept]=await Promise.all([
   call('PUT',`/api/orders/${racing.id}/pre-warehouse-edit`,{expectedUpdatedAt:ready.updatedAt,items:[{...item('p01'),id:racing.items[0].id,requestedQty:11}]},sales),
   call('POST',`/api/orders/${racing.id}/warehouse/accept`,{},wh)
  ]);
  assert.equal(racingAccept.status,200);assert([200,409].includes(racingEdit.status));
  const raced=(await ok('GET',`/api/orders/${racing.id}`,null,sales)).order;
  assert.equal(raced.items[0].requestedQty,racingEdit.status===200?11:5);assert.equal(raced.status,'WAREHOUSE_PREPARING');

  const o=(await ok('POST','/api/store/orders',{storeOrderKind:'BULK',items:[item('p01'),item('p02')]},shop)).order,id=o.id;
  await ok('POST',`/api/store/orders/${id}/quick-send`,{},sales);await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);
  const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده تست',phone:'09121112233'},admin)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},admin)).vehicle;
  await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},admin);await ok('POST',`/api/transport/plans/${id}/assign`,{run:1,driverId:driver.id,vehicleId:vehicle.id},admin);await ok('POST',`/api/orders/${id}/store-run/weights`,{run:1,items:[{itemId:o.items[0].id,deliveredKg:5}]},wh);
  const current=(await ok('GET',`/api/orders/${id}`,null,wh)).order,day=current.shipmentBusinessDay,date=new Date(day+'T12:00:00');date.setDate(date.getDate()+1);const future=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-'),url=`/api/orders/${id}/shipping-day`;
  assert.equal(day,businessDay(new Date()));assert.equal((await call('PUT',url,{businessDay:future,expectedDueDay:day,reason:'آزمون'},wh)).status,403);
  assert.equal((await call('PUT',url,{businessDay:'2026-02-30',expectedDueDay:day,reason:'آزمون'},sales)).status,400);
  await ok('PUT',url,{businessDay:future,expectedDueDay:day,reason:'تغییر برنامه'},sales);
  assert.equal((await call('PUT',url,{businessDay:day,expectedDueDay:day,reason:'نسخه قدیمی'},sales)).status,409);
  const blocked=await call('POST',`/api/orders/${id}/store-run/send-run`,{run:1,physicalHandoverConfirmed:true},wh);assert.equal(blocked.status,409);assert.equal(blocked.json.code,'DELIVERY_DAY_MISMATCH');
  let view=(await ok('GET',`/api/orders/${id}`,null,wh)).order;assert(!view.transportHandovers?.['1']);assert(!view.storeRunOps?.r1Shipment);assert.equal(view.items.find(i=>i.id===o.items[0].id).runR1[0].kg,5);
  await ok('PUT',url,{businessDay:day,expectedDueDay:future,reason:'ارسال امروز'},sales);const sent=(await ok('POST',`/api/orders/${id}/store-run/send-run`,{run:1,physicalHandoverConfirmed:true},wh)).order;const snapshot=JSON.stringify(sent.transportHandovers['1'].document);
  assert.equal((await call('PUT',url,{businessDay:future,expectedDueDay:day,reason:'موعد سرویس بعد'},sales)).status,409,'پس از تحویل اولین سرویس موعد مشترک قفل است');
  const retry=await ok('POST',`/api/orders/${id}/store-run/send-run`,{run:1,physicalHandoverConfirmed:true},wh);assert.equal(JSON.stringify(retry.order.transportHandovers['1'].document),snapshot);
  await ok('POST',`/api/sales/store-transport/${id}/1/review`,{reviewConfirmed:true},sales);await ok('POST',`/api/gate/store-shipments/${id}/1/depart`,{departureConfirmed:true},admin);
  const history=await ok('GET',`/api/admin/orders/${id}/history`,null,admin);assert.equal(history.events.filter(e=>e.action==='ORDER_SHIPPING_DAY_CHANGED').length,2);assert(history.events.some(e=>e.action==='TRANSPORT_WAREHOUSE_HANDOVER'));assert(history.cartables.some(e=>e.type==='STORE_ORDER_PENDING'));assert(history.cartables.some(e=>e.type==='WAREHOUSE_PREPARATION'));assert.equal(JSON.stringify((await ok('GET',`/api/orders/${id}`,null,wh)).order.transportHandovers['1'].document),snapshot);
  // On-site defaults to the registration business day and the combined
  // warehouse handover is atomic even when a later date is chosen.
  const visit=(await ok('POST','/api/visits',{name:'مشتری',phone:'09121112241',noVehicle:true},admin)).visit;
  const onsite=(await ok('POST','/api/orders',{visitId:visit.id,items:[item('p01')],deliveryMode:'PICKUP'},sales)).order;
  assert.equal(onsite.shipmentBusinessDay,day);
  const onsiteEdited=(await ok('PUT',`/api/orders/${onsite.id}/pre-warehouse-edit`,{expectedUpdatedAt:onsite.updatedAt,notes:'یادداشت حضوری',items:[{...item('p01'),id:onsite.items[0].id,requestedQty:6}]},sales)).order;
  assert.equal(onsiteEdited.items[0].id,onsite.items[0].id);assert.equal(onsiteEdited.items[0].requestedQty,6);
  await ok('POST',`/api/orders/${onsite.id}/warehouse/accept`,{},wh);
  const onsiteUrl=`/api/orders/${onsite.id}/shipping-day`;await ok('PUT',onsiteUrl,{businessDay:future,expectedDueDay:day,reason:'آزمون'},sales);
  const physical={physicalHandoverConfirmed:true,items:[{itemId:onsite.items[0].id,deliveredKg:2}]};
  const denied=await call('POST',`/api/orders/${onsite.id}/warehouse`,physical,wh);assert.equal(denied.status,409);assert.equal(denied.json.code,'DELIVERY_DAY_MISMATCH');
  const unchanged=(await ok('GET',`/api/orders/${onsite.id}`,null,wh)).order;assert.equal(unchanged.status,'WAREHOUSE_PREPARING');assert(!unchanged.warehouseHandover);assert.equal(unchanged.items[0].deliveredKg,null);
  await ok('PUT',onsiteUrl,{businessDay:day,expectedDueDay:future,reason:'تحویل حضوری امروز'},sales);const done=await ok('POST',`/api/orders/${onsite.id}/warehouse`,physical,wh);assert(done.handover.physicalHandoverConfirmed);assert.equal(done.order.canChangeShippingDay,false);assert.equal((await call('PUT',onsiteUrl,{businessDay:future,expectedDueDay:day,reason:'پس از تحویل'},sales)).status,409);
  // Separately recorded transport handover is also protected.
  const v2=(await ok('POST','/api/visits',{name:'مشتری دوم',phone:'09121112242',noVehicle:true},admin)).visit;
  const normal=(await ok('POST','/api/orders',{visitId:v2.id,items:[item('p02')],deliveryMode:'DELIVERY'},sales)).order;
  await ok('POST',`/api/orders/${normal.id}/warehouse/accept`,{},wh);await ok('POST',`/api/transport/plans/${normal.id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},admin);
  await ok('POST',`/api/orders/${normal.id}/warehouse`,{items:[{itemId:normal.items[0].id,deliveredKg:3}]},wh);
  const doc=(await ok('GET',`/api/warehouse/delivered/${normal.id}`,null,wh)).order;assert(doc.handoverToken);
  const normalUrl=`/api/orders/${normal.id}/shipping-day`;await ok('PUT',normalUrl,{businessDay:future,expectedDueDay:day,reason:'برنامه بعدی'},sales);
  const payload={physicalHandoverConfirmed:true,handoverToken:doc.handoverToken};
  assert.equal((await call('POST',`/api/warehouse/transport-handovers/${normal.id}`,payload,wh)).json.code,'DELIVERY_DAY_MISMATCH');
  assert(!(await ok('GET',`/api/orders/${normal.id}`,null,sales)).order.transportHandovers?.['0']);
  await ok('PUT',normalUrl,{businessDay:day,expectedDueDay:future,reason:'ارسال امروز'},sales);
  // A changed due day changes the projected document, so obtain a fresh token.
  const freshDoc=(await ok('GET',`/api/warehouse/delivered/${normal.id}`,null,wh)).order;
  assert((await ok('POST',`/api/warehouse/transport-handovers/${normal.id}`,{...payload,handoverToken:freshDoc.handoverToken},wh)).handover.physicalHandoverConfirmed);assert.equal((await call('PUT',normalUrl,{businessDay:future,expectedDueDay:day,reason:'پس از تحویل'},admin)).status,409);assert.equal((await ok('GET',`/api/admin/orders/${normal.id}/history`,null,admin)).order.canChangeShippingDay,false);

 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
