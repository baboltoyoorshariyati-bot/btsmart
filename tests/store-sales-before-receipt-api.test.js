'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('فروش پیش از دریافت محصول را ویرایش و وزن را به انبار ارجاع می‌کند',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'store-stages-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url} ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
 for(const [username,roleCode,extra] of [['stg-sales','sales',{}],['stg-wh','warehouse',{}],['stg-store','store',{storeName:'شعبه ۱ حمزه کلا'}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:pass,mustChangePassword:false,...extra},admin);
 const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('stg-sales'),wh=await login('stg-wh'),shop=await login('stg-store');
 const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده',phone:'09121112233'},admin)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},admin)).vehicle;await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},admin);
 const o=(await ok('POST','/api/store/orders',{items:[{productId:'p01',requestedQty:20,requestedUnit:'کیلوگرم'}]},shop)).order,id=o.id,item=o.items[0].id,make=kg=>[{itemId:item,deliveredKg:kg}],staff=run=>`/api/staff/store-weight-corrections/${id}/${run}`;
 await ok('POST',`/api/store/orders/${id}/quick-send`,{},sales);await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${id}/warehouse/start-preparing`,{},wh);
 for(const run of [1,2])await ok('POST',`/api/transport/plans/${id}/assign`,{run,driverId:driver.id,vehicleId:vehicle.id},admin);
 const weigh=(run,kg)=>ok('POST',`/api/orders/${id}/store-run/weights`,{run,items:make(kg)},wh),send=(run,physical)=>ok('POST',`/api/orders/${id}/store-run/send-run`,{run,physicalHandoverConfirmed:physical},wh);
 const getOrder=async()=>(await ok('GET',`/api/orders/${id}`,null,sales)).order;
 async function request(run,kg,user){const state=await ok('GET',staff(run),null,user);return (await ok('POST',staff(run),{reason:'اشتباه وزن',expectedItems:state.document.lines,items:make(kg)},user)).request;}
 async function approve(r){await ok('POST',`/api/sales/store-weight-corrections/${id}/${r.id}`,{decision:'APPROVE'},sales);}
 async function complete(r,kg){return (await ok('POST',`/api/warehouse/store-weight-corrections/${id}/${r.id}`,{items:make(kg)},wh)).request;}
 const getProduct=`/api/sales/store-product-edit-before-receipt/${id}/1`,putProduct=`/api/sales/store-product-corrections/${id}/1`;
 const early=await ok('GET',getProduct,null,sales);assert.equal(early.document.lines[0].deliveredKg,0);assert.equal(early.canEdit,true);
 const earlyEdit=await ok('PUT',putProduct,{revision:early.revision,expectedItems:early.document.lines,items:[{itemId:item,productId:'p03'}],reason:'اصلاح پیش از ارسال'},sales);assert.equal(earlyEdit.request.status,'COMPLETED');const whNotice=(await ok('GET','/api/notifications',null,wh)).notifications.find(n=>n.entityId===id&&n.type==='STORE_PRODUCT_CORRECTED');assert.equal(whNotice.navSection,'stores');const storeNotice=(await ok('GET','/api/notifications',null,shop)).notifications.find(n=>n.entityId===id&&n.type==='STORE_ORDER_UPDATE'&&n.message.includes('محصول سرویس'));assert.equal(storeNotice.navSection,'registered');
 await weigh(1,2);await weigh(1,0.25);assert.equal((await ok('GET',getProduct,null,sales)).document.lines[0].deliveredKg,2.25,'later weighing must not be frozen by product-only correction');
 await ok('POST',`/api/orders/${id}/store-run/move`,{itemId:item},wh);await send(1,false);assert.equal((await ok('GET',getProduct,null,sales)).document.lines[0].productId,'p03');
 let state=await ok('GET',getProduct,null,sales),proposal={revision:state.revision,expectedItems:state.document.lines,items:[{itemId:item,productId:'p02'}],reason:'محصول اشتباه'};
 assert.equal((await call('GET',getProduct,null,shop)).status,403);assert.equal((await call('PUT',putProduct,proposal,shop)).status,403);assert.equal((await call('PUT',putProduct,{...proposal,revision:99},sales)).status,409);assert.equal((await call('PUT',putProduct,{...proposal,expectedItems:[null]},sales)).status,409);
 assert.equal((await call('PUT',putProduct,{...proposal,items:[{itemId:item,productId:'p02',deliveredKg:8}]},sales)).status,400,'cannot change weight directly');
 assert.equal((await call('PUT',putProduct,{...proposal,reason:''},sales)).status,400);
 const first=await ok('PUT',putProduct,proposal,sales);assert.equal(first.document.lines[0].productId,'p02');assert.equal(first.document.lines[0].deliveredKg,2.25);assert.equal(first.request.status,'COMPLETED');assert.equal((await call('PUT',putProduct,proposal,sales)).status,409);
 assert.equal((await call('POST',`/api/store/orders/${id}/weight-corrections/${first.request.id}/receipt`,{confirmed:true},shop)).status,409);
 const staffDoc=await ok('GET',staff(1),null,sales);assert.equal(staffDoc.document.lines[0].productId,'p02');
 const weight=(await ok('POST',staff(1),{expectedItems:staffDoc.document.lines,items:make(2.6),reason:'وزن اشتباه'},sales)).request;assert.equal(weight.status,'PENDING_WAREHOUSE');
 state=await ok('GET',getProduct,null,sales);assert.equal(state.pending,true);const blocked={revision:state.revision,expectedItems:state.document.lines,items:[{itemId:item,productId:'p03'}],reason:'اصلاح دوباره'};assert.equal((await call('PUT',putProduct,blocked,sales)).status,409);
 assert.equal((await call('POST',`/api/warehouse/store-weight-corrections/${id}/${weight.id}`,{items:make(2.5)},sales)).status,403);
 assert.equal((await ok('POST',`/api/warehouse/store-weight-corrections/${id}/${weight.id}`,{items:make(2.5)},wh)).request.status,'COMPLETED');
 const warehouseDoc=(await ok('GET',`/api/warehouse/store-documents/${id}/1`,null,wh)).document;assert.equal(warehouseDoc.lines[0].productId,'p02');assert.equal(warehouseDoc.lines[0].deliveredKg,2.5);
 await ok('POST',`/api/warehouse/transport-handovers/${id}`,{run:1,physicalHandoverConfirmed:true,handoverToken:warehouseDoc.handoverToken},wh);const handover=(await getOrder()).transportHandovers;
 state=await ok('GET',getProduct,null,sales);const second=await ok('PUT',putProduct,{revision:state.revision,expectedItems:state.document.lines,items:[{itemId:item,productId:'p03'}],reason:'اصلاح پیش از دریافت'},sales);assert.equal(second.document.lines[0].productId,'p03');assert.equal(second.document.lines[0].deliveredKg,2.5);assert.deepEqual((await getOrder()).transportHandovers,handover);
 await ok('POST',`/api/sales/store-transport/${id}/1/review`,{reviewConfirmed:true},sales);await ok('POST',`/api/gate/store-shipments/${id}/1/depart`,{departureConfirmed:true},admin);
 assert.equal((await call('POST',`/api/sales/store-product-correction-requests/${id}/1`,{},sales)).status,409);
 const beforeReceipt=await ok('GET',getProduct,null,sales),stale={revision:beforeReceipt.revision,expectedItems:beforeReceipt.document.lines,items:[{itemId:item,productId:'p01'}],reason:'درخواست دیرهنگام'};
 await ok('POST',`/api/store/orders/${id}/confirm-receipt`,{run:1},shop);assert.equal((await call('PUT',putProduct,stale,sales)).status,409);assert.equal((await call('PUT',putProduct,stale,admin)).status,409);assert.equal((await call('GET',getProduct,null,sales)).status,409);
 assert.equal((await ok('POST',`/api/store/orders/${id}/weight-corrections/${second.request.id}/receipt`,{confirmed:true},shop)).request.status,'COMPLETED');
 const final=(await ok('GET',`/api/store/orders/${id}/document-correction-requests/1`,null,shop)).document;assert.equal(final.lines[0].productId,'p03');assert.equal(final.lines[0].deliveredKg,2.5);assert.deepEqual((await getOrder()).transportHandovers,handover);
 // Sales starts a product-only request after the store has received service one.
 await weigh(2,4);await send(2,true);
 const beforeSecondDocument=(await ok('GET',`/api/warehouse/store-documents/${id}/2`,null,wh)).document;
 const beforeCorrection=await getOrder(),url=`/api/sales/store-product-correction-requests/${id}/1`,getReceived=`/api/sales/store-product-corrections/${id}/1`,received=await ok('GET',getReceived,null,sales);
 const payload={revision:received.revision,expectedItems:received.document.lines,items:[{itemId:item,productId:'p01'}],reason:'محصول سرویس اول اشتباه است'};
 assert.equal((await call('POST',url,payload,wh)).status,403);assert.equal((await call('POST',url,payload,shop)).status,403);
 assert.equal((await call('POST',url,{...payload,revision:99},sales)).status,409);assert.equal((await call('POST',url,{...payload,expectedItems:[null]},sales)).status,409);
 assert.equal((await call('POST',url,{...payload,items:[{...payload.items[0],deliveredKg:99}]},sales)).status,400);
 const correction=(await ok('POST',url,payload,sales)).request;assert.equal(correction.status,'PENDING_WAREHOUSE');assert.equal(correction.kind,'PRODUCT');assert.equal(correction.proposedItems[0].deliveredKg,2.5);
 assert.equal((await call('POST',url,payload,sales)).status,409);assert.equal((await ok('GET',getReceived,null,sales)).pending,true);
 const warehouse=`/api/warehouse/store-weight-corrections/${id}/${correction.id}`,review=`/api/sales/store-weight-corrections/${id}/${correction.id}`,receipt=`/api/store/orders/${id}/weight-corrections/${correction.id}/receipt`;
 assert.equal((await call('POST',receipt,{confirmed:true},shop)).status,409);
 assert.equal((await call('POST',warehouse,{items:[{itemId:item,productId:'p01',deliveredKg:-1}]},wh)).status,400);
 assert.equal((await ok('POST',warehouse,{items:payload.items},wh)).request.status,'PENDING_SALES_FINAL');
 assert.equal((await ok('GET',getReceived,null,sales)).document.lines[0].productId,'p03');
 const applied=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(applied.request.status,'PENDING_MANAGER');assert.equal((await call('POST',receipt,{confirmed:true},shop)).status,409);
 assert.equal((await call('POST',url,payload,sales)).status,409);await ok('POST',`/api/admin/store-correction-manager-review/${id}/${correction.id}`,{decision:'REVIEWED',reason:'بررسی دستی'},admin);
 const afterCorrection=await getOrder();assert.deepEqual((await ok('GET',`/api/warehouse/store-documents/${id}/2`,null,wh)).document,beforeSecondDocument);assert.deepEqual(afterCorrection.transportHandovers,beforeCorrection.transportHandovers);assert.deepEqual(afterCorrection.transportStoreTrips,beforeCorrection.transportStoreTrips);assert.deepEqual(afterCorrection.storeRunOps,beforeCorrection.storeRunOps);assert.deepEqual(afterCorrection.items,beforeCorrection.items);assert.deepEqual(afterCorrection.payments,beforeCorrection.payments);
 // Expired corrections require an admin at request and final approval.
 const {DatabaseSync}=require('node:sqlite'),raw=new DatabaseSync(path.join(dir,'baboltoyoor.db'));const old=JSON.parse(raw.prepare('SELECT payload FROM orders WHERE id=?').get(id).payload);old.storeRunOps.r1Shipment.sentAt='2020-01-01T00:00:00.000Z';raw.prepare('UPDATE orders SET payload=? WHERE id=?').run(JSON.stringify(old),id);raw.close();
 const expiredState=await ok('GET',getReceived,null,sales);assert.equal(expiredState.canEdit,false);const expiredPayload={revision:expiredState.revision,expectedItems:expiredState.document.lines,items:[{itemId:item,productId:'p02'}],reason:'اصلاح پس از مهلت'};
 assert.equal((await call('POST',url,expiredPayload,sales)).status,403);const expired=(await ok('POST',url,expiredPayload,admin)).request;await ok('POST',`/api/warehouse/store-weight-corrections/${id}/${expired.id}`,{items:expiredPayload.items},wh);
 assert.equal((await ok('POST',`/api/sales/store-weight-corrections/${id}/${expired.id}`,{decision:'APPROVE'},sales)).request.status,'PENDING_MANAGER');await ok('POST',`/api/admin/store-correction-manager-review/${id}/${expired.id}`,{decision:'REVIEWED',reason:'بررسی دستی پس از مهلت'},admin);
 assert.equal((await ok('GET','/api/admin/audit/verify',null,admin)).ok,true);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
