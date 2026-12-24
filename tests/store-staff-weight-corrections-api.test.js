'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('اصلاح سرویس اول پس از تحویل راننده توسط فروش یا انبار بدون تغییر تحویل و سرویس دوم', {timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-weight-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url}: ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
 for(const [username,roleCode,extra] of [['weight-sales','sales',{}],['weight-transport','dispatch',{}],['weight-wh','warehouse',{}],['weight-store','store',{storeName:'شعبه ۱ حمزه کلا'}],['weight-other','store',{storeName:'فروشگاه دیگر'}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:pass,mustChangePassword:false,...extra},admin);
 const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('weight-sales'),tr=await login('weight-transport'),wh=await login('weight-wh'),shop=await login('weight-store'),other=await login('weight-other');
 const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده',phone:'09121112233'},tr)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},tr)).vehicle;
 await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},tr);
 const o=(await ok('POST','/api/store/orders',{items:[{productId:'p01',requestedQty:10,requestedUnit:'کیلوگرم'}]},shop)).order,id=o.id,item=o.items[0].id;
 await ok('POST',`/api/store/orders/${id}/quick-send`,{},sales);await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${id}/warehouse/start-preparing`,{},wh);
 for(const run of [1,2])await ok('POST',`/api/transport/plans/${id}/assign`,{run,driverId:driver.id,vehicleId:vehicle.id},tr);
 const staff=`/api/staff/store-weight-corrections/${id}/1`,make=(kg)=>[{itemId:item,deliveredKg:kg}];
 assert.equal((await call('GET',staff,null,shop)).status,403);assert.equal((await call('GET',staff,null,wh)).status,409,'before handover is not eligible');
 await ok('POST',`/api/orders/${id}/store-run/weights`,{run:1,items:make(2)},wh);await ok('POST',`/api/orders/${id}/store-run/move`,{itemId:item},wh);
 await ok('POST',`/api/orders/${id}/store-run/send-run`,{run:1,physicalHandoverConfirmed:true},wh);
 const before=(await ok('GET',`/api/orders/${id}`,null,sales)).order;
 const data=await ok('GET',staff,null,sales);assert.equal(data.document.lines[0].deliveredKg,2);assert.equal(data.pending,false);
 assert.equal((await call('POST',staff,{reason:'بدون نسخه قبلی',items:make(3)},sales)).status,409);
 assert.equal((await call('POST',staff,{reason:'',expectedItems:data.document.lines,items:make(3)},sales)).status,400);
 assert.equal((await call('POST',staff,{reason:'نامعتبر',expectedItems:data.document.lines,items:make(3.0001)},sales)).status,400);
 const r=(await ok('POST',staff,{reason:'اشتباه سرویس اول',expectedItems:data.document.lines,items:make(3.5)},sales)).request;
 assert.equal(r.status,'PENDING_WAREHOUSE');assert.equal(r.run,1);assert.equal((await call('POST',staff,{reason:'تکراری',expectedItems:data.document.lines,items:make(4)},wh)).status,409);
 assert.equal((await call('POST',`/api/store/orders/${id}/weight-corrections/${r.id}/receipt`,{confirmed:true},shop)).status,409,'receipt must not precede physical store receipt');
 assert.equal((await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id).proposedItems[0].deliveredKg,3.5);
 for(const forbidden of [sales,shop])assert.equal((await call('POST',`/api/warehouse/store-weight-corrections/${id}/${r.id}`,{items:make(3)},forbidden)).status,403,'only warehouse can set the corrected weight');
 const result=(await ok('POST',`/api/warehouse/store-weight-corrections/${id}/${r.id}`,{items:make(3)},wh)).request;assert.equal(result.status,'PENDING_RECEIPT');
 let after=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.deepEqual(after.transportHandovers,before.transportHandovers);assert.deepEqual(after.storeRunOps.r1Shipment,before.storeRunOps.r1Shipment);assert.equal(after.items[0].deliveredKg,3);assert.equal(after.payments.length,0);
 const corrected=(await ok('GET',`/api/warehouse/store-documents/${id}/1`,null,wh)).document;assert.equal(corrected.lines[0].deliveredKg,3);assert.equal(corrected.correctedDocument,true);assert.equal(result.originalItems[0].deliveredKg,2);assert.equal(result.proposedItems[0].deliveredKg,3.5);assert.equal(result.correctedItems[0].deliveredKg,3);
 // The unchanged original handover remains the physical departure snapshot.
 await ok('POST',`/api/sales/store-transport/${id}/1/review`,{reviewConfirmed:true},sales);const depart=await ok('POST',`/api/gate/store-shipments/${id}/1/depart`,{departureConfirmed:true},admin);assert.equal(depart.service.lines[0].deliveredKg,2);
 await ok('POST',`/api/store/orders/${id}/confirm-receipt`,{run:1},shop);await ok('POST',`/api/store/orders/${id}/weight-corrections/${r.id}/receipt`,{confirmed:true},shop);
 await ok('POST',`/api/orders/${id}/store-run/weights`,{run:2,items:make(4)},wh);await ok('POST',`/api/orders/${id}/store-run/send-run`,{run:2,physicalHandoverConfirmed:true},wh);
 const beforeSecond=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(beforeSecond.items[0].deliveredKg,7);
 const latest=await ok('GET',staff,null,wh);const request=(await ok('POST',staff,{reason:'اصلاح ثبت انبار',expectedItems:latest.document.lines,items:make(2.5)},wh)).request;assert.equal(request.status,'PENDING_SALES');
 assert.equal((await call('POST',`/api/warehouse/store-weight-corrections/${id}/${request.id}`,{items:make(2.5)},wh)).status,409);
 await ok('POST',`/api/sales/store-weight-corrections/${id}/${request.id}`,{decision:'APPROVE'},sales);await ok('POST',`/api/warehouse/store-weight-corrections/${id}/${request.id}`,{items:make(2.5)},wh);
 after=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(after.items[0].deliveredKg,6.5);assert.deepEqual(after.transportHandovers,beforeSecond.transportHandovers);assert.deepEqual(after.storeRunOps.r2Shipment,beforeSecond.storeRunOps.r2Shipment);assert.deepEqual(after.transportStoreTrips,beforeSecond.transportStoreTrips);
 assert.equal((await ok('GET',`/api/warehouse/store-documents/${id}/2`,null,wh)).document.lines[0].deliveredKg,4);
 assert.equal((await call('POST',staff,{reason:'نسخه قدیمی',expectedItems:data.document.lines,items:make(5)},sales)).status,409);
 // Legacy financial documents must never have their recorded payments or
 // totals rewritten by a warehouse-only weight correction.
 await ok('POST',`/api/store/orders/${id}/weight-corrections/${request.id}/receipt`,{confirmed:true},shop);
 assert.equal((await call('POST',staff,{reason:'نسخه قدیمی',expectedItems:data.document.lines,items:make(5)},sales)).status,409,'stale form cannot overwrite a later correction');
 const inject=`const s=require('./lib/store'),db=s.init();db.payments.push({id:'legacy-store-payment',orderId:process.env.ORDER_ID,deliveryRun:1,invoiceNumber:'T-legacy',totalAmount:7000,subtotalAmount:7000,settlementMethods:[{type:'CASH',amount:7000}],priceLines:[{itemId:process.env.ITEM_ID,deliveredKg:2.5,unitPrice:2800,amount:7000,returnKg:1,shortageKg:0.5}],verifiedAt:s.nowIso()});s.save();`;
 const injected=spawnSync(process.execPath,['-e',inject],{cwd:path.join(__dirname,'..'),env:{...process.env,DATA_DIR:dir,ORDER_ID:id,ITEM_ID:item,ADMIN_INITIAL_PASSWORD:'Initial!2345'},encoding:'utf8'});assert.equal(injected.status,0,injected.stderr);
 const financialBefore=(await ok('GET',`/api/orders/${id}`,null,sales)).order.payments.find(p=>p.id==='legacy-store-payment');assert(financialBefore);
 const baseDoc=await ok('GET',staff,null,sales);assert.equal((await call('POST',staff,{reason:'کمتر از مرجوعی',expectedItems:baseDoc.document.lines,items:make(1.4)},sales)).status,409);const financialRequest=(await ok('POST',staff,{reason:'اصلاح سند دارای سابقه مالی',expectedItems:baseDoc.document.lines,items:make(2.75)},sales)).request;assert.equal(financialRequest.financialReviewRequired,true);
 const financialEdit=`/api/warehouse/store-weight-corrections/${id}/${financialRequest.id}`;
 assert.equal((await call('POST',financialEdit,{items:[{itemId:item,deliveredKg:2.5,weighings:[{grossKg:4,rackKg:1}]}]},wh)).status,400);
 const financialResult=(await ok('POST',financialEdit,{items:[{itemId:item,deliveredKg:2.5,weighings:[{grossKg:3.5,rackKg:1}]}]},wh)).request;assert.equal(financialResult.financialReviewRequired,true);assert.equal(financialResult.correctedItems[0].weighings[0].rackKg,1);assert.equal(financialResult.originalItems[0].deliveredKg,financialResult.correctedItems[0].deliveredKg);
 assert.equal((await ok('GET',`/api/warehouse/store-documents/${id}/1`,null,wh)).document.lines[0].weighings[0].rackKg,1);
 const financialAfter=(await ok('GET',`/api/orders/${id}`,null,sales)).order.payments.find(p=>p.id==='legacy-store-payment');assert.deepEqual(financialAfter,financialBefore);
 const notice=(await ok('GET','/api/notifications',null,sales)).notifications.find(n=>n.entityId===id&&n.message.includes('سابقه مبلغ یا روش پرداخت غیرمنتظره'));assert(notice);

 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
