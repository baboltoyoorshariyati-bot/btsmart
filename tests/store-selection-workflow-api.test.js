'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('انتخاب ردیفی فروش و فروشگاه؛ وزن فقط انبار و سند مستقل', {timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-weight-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url}: ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
 for(const [username,roleCode,extra] of [['weight-sales','sales',{}],['weight-transport','dispatch',{}],['weight-wh','warehouse',{}],['weight-store','store',{storeName:'شعبه ۱ حمزه کلا'}],['weight-other','store',{storeName:'فروشگاه دیگر',branchNo:2}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:pass,mustChangePassword:false,...extra},admin);
 const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('weight-sales'),tr=await login('weight-transport'),wh=await login('weight-wh'),shop=await login('weight-store'),other=await login('weight-other');
 const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده',phone:'09121112233'},tr)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},tr)).vehicle;
 await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},tr);
 const o=(await ok('POST','/api/store/orders',{storeOrderKind:'PARTIAL',storePurpose:'STOCK',items:[{productId:'p01',requestedQty:3,requestedUnit:'کیلوگرم'},{productId:'p02',requestedQty:4,requestedUnit:'کیلوگرم'}]},shop)).order;
 const url=`/api/store/orders/${o.id}/weight-corrections/1`,weight=(values)=>o.items.map((i,k)=>({itemId:i.id,deliveredKg:values[k]}));
 assert.equal((await call('POST',url,{reason:'اصلاح',items:weight([2,4])},shop)).status,409);
 assert.equal((await call('GET',`/api/store/orders/${o.id}/product-correction-requests/1`,null,shop)).status,409);
 await ok('POST',`/api/store/orders/${o.id}/quick-send`,{},sales);await ok('POST',`/api/transport/plans/${o.id}/assign`,{run:1,driverId:driver.id,vehicleId:vehicle.id},tr);
 await ok('POST',`/api/orders/${o.id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${o.id}/warehouse/start-preparing`,{},wh);

 const notesUrl=`/api/orders/${o.id}/store-run/notes`,noteBody={run:1,revision:0,enabled:true,note:'توضیح کلی آزمایشی',items:[{itemId:o.items[0].id,note:'ردیف اول'},{itemId:o.items[1].id,note:'ردیف دوم'}]};
 assert.equal((await call('POST',notesUrl,noteBody,sales)).status,403);
 await ok('POST',notesUrl,noteBody,wh);assert.equal((await call('POST',notesUrl,noteBody,wh)).status,409);
 for(const [k,kg] of [2,4].entries())await ok('POST',`/api/orders/${o.id}/store-run/weights`,{run:1,items:[{itemId:o.items[k].id,deliveredKg:kg}]},wh);
 assert.equal((await call('POST',`/api/orders/${o.id}/store-run/send-run`,{run:1,noteRevision:0,physicalHandoverConfirmed:true},wh)).status,409);
 await ok('POST',`/api/orders/${o.id}/store-run/send-run`,{run:1,noteRevision:1,physicalHandoverConfirmed:true},wh);
 const doc=(await ok('GET',`/api/sales/store-documents/${o.id}/1`,null,sales)).document;assert.equal(doc.documentNote,'توضیح کلی آزمایشی');assert.equal(doc.lines[0].warehouseNote,'ردیف اول');
 const prodUrl=`/api/sales/store-product-corrections/${o.id}/1`;
 assert.equal((await call('GET',prodUrl,null,sales)).status,409);
 await ok('POST',`/api/sales/store-transport/${o.id}/1/review`,{reviewConfirmed:true},sales);await ok('POST',`/api/gate/store-shipments/${o.id}/1/depart`,{departureConfirmed:true},admin);await ok('POST',`/api/store/orders/${o.id}/confirm-receipt`,{run:1},shop);
 const before=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order;
 const u=`/api/store/orders/${o.id}/document-correction-requests/1`,create=`/api/store/orders/${o.id}/document-selection/1`,state=await ok('GET',u,null,shop),original=state.document.lines;
 const payload={revision:state.revision,expectedItems:original,selection:[{itemId:original[0].itemId,productId:'p03'}],reason:'اصلاح انتخابی'};
 assert.equal((await call('POST',create,payload,other)).status,404);
 assert.equal((await call('POST',create,{...payload,revision:99},shop)).status,409);
 assert.equal((await call('POST',create,{...payload,selection:[]},shop)).status,400);
 assert.equal((await call('POST',create,{...payload,selection:[{itemId:original[0].itemId,deliveredKg:100}]},shop)).status,400);
 assert.equal((await call('POST',create,{...payload,selection:[{itemId:'outside'}]},shop)).status,400);
 const r=(await ok('POST',create,payload,shop)).request,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,warehouse=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`;
 assert.equal(r.status,'PENDING_SALES');await ok('POST',review,{decision:'APPROVE'},sales);
 const listed=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id);assert.deepEqual(listed.originalItems.map(x=>x.itemId),[original[0].itemId]);assert.deepEqual(listed.proposedItems.map(x=>x.itemId),[original[0].itemId]);
 const weights=[{itemId:original[0].itemId,deliveredKg:2.75}];
 assert.equal((await call('POST',warehouse,{items:[...weights,{itemId:original[1].itemId,deliveredKg:9}]},wh)).status,400);
 assert.equal((await call('POST',warehouse,{items:[{...weights[0],productId:'p04'}]},wh)).status,400);
 const prepared=(await ok('POST',warehouse,{items:weights},wh)).request;assert.equal(prepared.status,'PENDING_SALES_FINAL');assert.deepEqual(prepared.correctedItems.map(x=>x.itemId),[original[0].itemId]);
 assert.deepEqual((await ok('GET',u,null,shop)).document.lines,original);
 assert.equal((await call('POST',review,{decision:'APPROVE',items:weights},sales)).status,400);
 assert.equal((await ok('POST',review,{decision:'APPROVE'},sales)).request.status,'PENDING_RECEIPT');
 const final=(await ok('GET',u,null,shop)).document.lines;assert.equal(final[0].productId,'p03');assert.equal(final[0].deliveredKg,2.75);assert.deepEqual(final[1],original[1]);
 const after=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order;assert.deepEqual(after.transportHandovers,before.transportHandovers);assert.deepEqual(after.transportStoreTrips,before.transportStoreTrips);assert.deepEqual(after.payments,before.payments);assert.deepEqual(after.items,before.items);
 await ok('POST',`/api/store/orders/${o.id}/weight-corrections/${r.id}/receipt`,{confirmed:true},shop);
 const salesUrl=`/api/sales/store-document-selection/${o.id}/1`,salesState=await ok('GET',salesUrl,null,sales),rows=salesState.document.lines;
 const salesRequest=(await ok('POST',salesUrl,{revision:salesState.revision,expectedItems:rows,selection:rows.map(x=>({itemId:x.itemId,productId:x.productId})),reason:'دو ردیف'},sales)).request;
 const queue=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===salesRequest.id);assert.equal(queue.originalItems.length,2);
 const w2=`/api/warehouse/store-weight-corrections/${o.id}/${salesRequest.id}`,r2=`/api/sales/store-weight-corrections/${o.id}/${salesRequest.id}`;
 await ok('POST',w2,{items:rows.map(x=>({itemId:x.itemId,deliveredKg:Number(x.deliveredKg)+0.25}))},wh);await ok('POST',r2,{decision:'APPROVE'},sales);
 const next=(await ok('GET',u,null,shop)).document.lines;assert.deepEqual(next.map(x=>x.deliveredKg),[3,4.25]);
 // The store can request a correction before weighing and while the same
 // shipment is in transit, without recording an early physical receipt.
 const early=(await ok('POST','/api/store/orders',{items:[{productId:'p01',requestedQty:8,requestedUnit:'کیلوگرم'},{productId:'p02',requestedQty:8,requestedUnit:'کیلوگرم'}]},shop)).order;
 await ok('POST',`/api/store/orders/${early.id}/quick-send`,{},sales);await ok('POST',`/api/transport/plans/${early.id}/assign`,{run:1,driverId:driver.id,vehicleId:vehicle.id},tr);await ok('POST',`/api/orders/${early.id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${early.id}/warehouse/start-preparing`,{},wh);
 const eurl=`/api/store/orders/${early.id}/document-correction-requests/1`,ecreate=`/api/store/orders/${early.id}/document-selection/1`,estate=await ok('GET',eurl,null,shop);assert.equal(estate.beforeHandover,true);assert.equal(estate.document.lines[0].deliveredKg,0);assert.equal((await call('GET',eurl,null,other)).status,404);
 const er=(await ok('POST',ecreate,{revision:estate.revision,expectedItems:estate.document.lines,selection:[{itemId:early.items[0].id,productId:'p03'}],reason:'خطای محصول پیش از وزن‌کشی'},shop)).request;assert.equal(er.status,'PENDING_SALES');
 await ok('POST',`/api/sales/store-weight-corrections/${early.id}/${er.id}`,{decision:'APPROVE'},sales);await ok('POST',`/api/warehouse/store-weight-corrections/${early.id}/${er.id}`,{items:[{itemId:early.items[0].id,deliveredKg:0}]},wh);assert.equal((await ok('POST',`/api/sales/store-weight-corrections/${early.id}/${er.id}`,{decision:'APPROVE'},sales)).request.status,'COMPLETED');
 let eorder=(await ok('GET',`/api/orders/${early.id}`,null,sales)).order;assert.equal(eorder.items[0].productId,'p01');assert.equal(eorder.storeDocumentCorrections['1'][0].productId,'p03');
 await ok('POST',`/api/orders/${early.id}/store-run/weights`,{run:1,items:[{itemId:early.items[0].id,deliveredKg:2}]},wh);await ok('POST',`/api/orders/${early.id}/store-run/send-run`,{run:1,physicalHandoverConfirmed:true},wh);await ok('POST',`/api/sales/store-transport/${early.id}/1/review`,{reviewConfirmed:true},sales);await ok('POST',`/api/gate/store-shipments/${early.id}/1/depart`,{departureConfirmed:true},admin);
 const transit=await ok('GET',eurl,null,shop);assert.equal(transit.beforeHandover,false);assert.equal(transit.delivered,false);assert.equal(transit.document.lines[0].productId,'p03');const er2=(await ok('POST',ecreate,{revision:transit.revision,expectedItems:transit.document.lines,selection:[{itemId:early.items[0].id}],reason:'اصلاح پیش از دریافت'},shop)).request;
 await ok('POST',`/api/sales/store-weight-corrections/${early.id}/${er2.id}`,{decision:'APPROVE'},sales);await ok('POST',`/api/warehouse/store-weight-corrections/${early.id}/${er2.id}`,{items:[{itemId:early.items[0].id,deliveredKg:2.5}]},wh);assert.equal((await ok('POST',`/api/sales/store-weight-corrections/${early.id}/${er2.id}`,{decision:'APPROVE'},sales)).request.status,'PENDING_RECEIPT');
 assert.equal((await call('POST',`/api/store/orders/${early.id}/weight-corrections/${er2.id}/receipt`,{confirmed:true},shop)).status,409);await ok('POST',`/api/store/orders/${early.id}/confirm-receipt`,{run:1},shop);await ok('POST',`/api/store/orders/${early.id}/weight-corrections/${er2.id}/receipt`,{confirmed:true},shop);assert.equal((await ok('GET',eurl,null,shop)).document.lines[0].deliveredKg,2.5);
 const scheduled=(await ok('POST','/api/store/orders',{items:[{productId:'p01',requestedQty:3,requestedUnit:'کیلوگرم'}]},shop)).order;const future=new Date(Date.now()+3*86400000).toISOString().slice(0,10)+'T12:00';await ok('POST',`/api/store/orders/${scheduled.id}/approve`,{scheduledAt:future},sales);
 const scheduledUrl=`/api/store/orders/${scheduled.id}/document-correction-requests/1`,scheduledDoc=await ok('GET',scheduledUrl,null,shop),scheduledReq=(await ok('POST',`/api/store/orders/${scheduled.id}/document-selection/1`,{revision:scheduledDoc.revision,expectedItems:scheduledDoc.document.lines,selection:[{itemId:scheduled.items[0].id,productId:'p02'}],reason:'اصلاح پیش از آماده‌سازی'},shop)).request;
 await ok('POST',`/api/sales/store-weight-corrections/${scheduled.id}/${scheduledReq.id}`,{decision:'APPROVE'},sales);await ok('POST',`/api/warehouse/store-weight-corrections/${scheduled.id}/${scheduledReq.id}`,{items:[{itemId:scheduled.items[0].id,deliveredKg:0}]},wh);assert.equal((await ok('POST',`/api/sales/store-weight-corrections/${scheduled.id}/${scheduledReq.id}`,{decision:'APPROVE'},sales)).request.status,'COMPLETED');const scheduledAfter=(await ok('GET',`/api/orders/${scheduled.id}`,null,sales)).order;assert.equal(scheduledAfter.status,'SCHEDULED_REMOTE');assert.equal(scheduledAfter.storeDocumentCorrections['1'][0].productId,'p02');
 assert.equal((await ok('GET','/api/admin/audit/verify',null,admin)).ok,true);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});

test('گردش انتخابی به‌صورت پیش‌فرض فعال است', {timeout:30000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-selection-gate-')),base=`http://127.0.0.1:${port}`;
 const env={...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'};
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env,stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const login=await call('POST','/api/login',{username:'admin',password:'Initial!2345'}),admin=login.cookie;
  assert.equal((await call('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin)).status,200);
  assert.equal((await call('POST','/api/admin/users',{username:'test-store',roleCode:'store',fullName:'فروشگاه',position:'تست',password:'Changed!2345',mustChangePassword:false,storeName:'شعبه ۱ حمزه کلا'},admin)).status,201);
  const shop=(await call('POST','/api/login',{username:'test-store',password:'Changed!2345'})).cookie;
  const order=(await call('POST','/api/store/orders',{items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'}]},shop)).data.order;
  assert.equal((await call('POST',`/api/store/orders/${order.id}/quick-send`,{},admin)).status,200);
  assert.equal((await call('POST',`/api/orders/${order.id}/warehouse/accept`,{},admin)).status,200);
  assert.equal((await call('POST',`/api/orders/${order.id}/warehouse/start-preparing`,{},admin)).status,200);
  const url=`/api/sales/store-document-selection/${order.id}/1`,state=await call('GET',url,null,admin);
  assert.equal(state.status,200);
  const result=await call('POST',url,{revision:state.data.revision,expectedItems:state.data.document.lines,selection:[{itemId:order.items[0].id}],reason:'تست'},admin);
  assert.equal(result.status,201);assert.equal(result.data.request.selectionVersion,1);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
