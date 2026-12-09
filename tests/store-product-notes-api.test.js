'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('توضیحات محموله و اصلاح محصول فروشگاهی پس از دریافت', {timeout:90000},async()=>{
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
 const o=(await ok('POST','/api/store/orders',{storeOrderKind:'PARTIAL',storePurpose:'STOCK',items:[{productId:'p01',requestedQty:3,requestedUnit:'کیلوگرم'},{productId:'p02',requestedQty:4,requestedUnit:'کیلوگرم'}]},shop)).order;
 const url=`/api/store/orders/${o.id}/weight-corrections/1`,weight=(values)=>o.items.map((i,k)=>({itemId:i.id,deliveredKg:values[k]}));
 assert.equal((await call('POST',url,{reason:'اصلاح',items:weight([2,4])},shop)).status,409);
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
 const before=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order,edit=await ok('GET',prodUrl,null,sales);assert(edit.canEdit);assert.equal(edit.document.documentNote,'توضیح کلی آزمایشی');
 const expectedItems=edit.document.lines.map(({itemId,productId,deliveredKg})=>({itemId,productId,deliveredKg}));
 const items=expectedItems.map(({itemId,productId},i)=>({itemId,productId:i===0?'p03':productId})),body={revision:edit.revision,expectedItems,items,reason:'کالای اشتباه'};
 assert.equal((await call('PUT',prodUrl,body,shop)).status,403);assert.equal((await call('PUT',prodUrl,body,sales)).status,409);assert.equal((await call('PUT',prodUrl,body,admin)).status,409);
 const shared=`/api/store/orders/${o.id}/document-correction-requests/1`,state=await ok('GET',shared,null,shop),proposal=state.document.lines.map((x,i)=>({itemId:x.itemId,productId:i===0?'p03':x.productId,deliveredKg:x.deliveredKg}));
 const requested=(await ok('POST',shared,{revision:state.revision,expectedItems:state.document.lines,items:proposal,reason:'کالای اشتباه'},shop)).request;
 const review=`/api/sales/store-weight-corrections/${o.id}/${requested.id}`;await ok('POST',review,{decision:'APPROVE'},sales);await ok('POST',`/api/warehouse/store-weight-corrections/${o.id}/${requested.id}`,{items:proposal},wh);const result=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(result.document.lines[0].productId,'p03');assert.equal(result.document.lines[0].warehouseNote,'ردیف اول');assert.equal(result.request.status,'PENDING_RECEIPT');
 let after=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order;assert.deepEqual(after.transportHandovers,before.transportHandovers);assert.deepEqual(after.transportStoreTrips,before.transportStoreTrips);assert.deepEqual(after.items.map(x=>x.productId),before.items.map(x=>x.productId));assert.deepEqual(after.payments,before.payments);
 const read=await ok('GET',url,null,shop);assert.equal(read.document.lines[0].productId,'p03');assert.equal(read.document.documentNote,'توضیح کلی آزمایشی');
 assert.equal((await call('PUT',prodUrl,body,sales)).status,409);
 await ok('POST',`/api/store/orders/${o.id}/weight-corrections/${result.request.id}/receipt`,{confirmed:true},shop);
 const verify=await ok('GET','/api/admin/audit/verify',null,admin);assert.equal(verify.ok,true);
 // Original document issuance is the clock, even after correction.
 const {DatabaseSync}=require('node:sqlite');const raw=new DatabaseSync(path.join(dir,'baboltoyoor.db'));const record=JSON.parse(raw.prepare('SELECT payload FROM orders WHERE id=?').get(o.id).payload);record.storeRunOps.r1Shipment.sentAt='2020-01-01T00:00:00.000Z';raw.prepare('UPDATE orders SET payload=? WHERE id=?').run(JSON.stringify(record),o.id);raw.close();
 const fourDaysAgo=new Date(Date.now()-4*24*60*60*1000).toISOString();const rawWithin=new DatabaseSync(path.join(dir,'baboltoyoor.db'));const recWithin=JSON.parse(rawWithin.prepare('SELECT payload FROM orders WHERE id=?').get(o.id).payload);recWithin.storeRunOps.r1Shipment.sentAt=fourDaysAgo;rawWithin.prepare('UPDATE orders SET payload=? WHERE id=?').run(JSON.stringify(recWithin),o.id);rawWithin.close();
 const within=await ok('GET',prodUrl,null,sales);assert.equal(within.canEdit,true);assert.equal(within.expiresAt,new Date(Date.parse(fourDaysAgo)+7*24*60*60*1000).toISOString());
 const rawExpired=new DatabaseSync(path.join(dir,'baboltoyoor.db'));const recExpired=JSON.parse(rawExpired.prepare('SELECT payload FROM orders WHERE id=?').get(o.id).payload);recExpired.storeRunOps.r1Shipment.sentAt='2020-01-01T00:00:00.000Z';rawExpired.prepare('UPDATE orders SET payload=? WHERE id=?').run(JSON.stringify(recExpired),o.id);rawExpired.close();
 const expired=await ok('GET',prodUrl,null,sales);assert.equal(expired.canEdit,false);const oldExpected=expired.document.lines.map(({itemId,productId,deliveredKg})=>({itemId,productId,deliveredKg}));const again={revision:expired.revision,expectedItems:oldExpected,items:oldExpected.map(({itemId,productId},i)=>({itemId,productId:i===0?'p01':productId})),reason:'اصلاح دیرهنگام'};
 assert.equal((await call('PUT',prodUrl,again,sales)).status,409);assert((await ok('GET',prodUrl,null,admin)).canEdit);assert.equal((await call('PUT',prodUrl,again,admin)).status,409);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});

test('توضیح هر سرویس مستقل است و سند تحویل ذخیره‌شده بعداً تغییر نمی‌کند',()=>{
 const {warehouseServiceDocument,serviceDocument}=require('../lib/store-run-print');
 const item={id:'i',orderId:'o',productId:'p',requestedQty:10,requestedUnit:'کیلو',description:'ردیف سفارش اصلی',runR1:[{kg:2}],runR2:[{kg:3}]};
 const db={orders:[],orderItems:[item],payments:[]},order={id:'o',orderType:'STORE',storeOrderKind:'BULK',storeName:'شعبه',notes:'متن سفارش اصلی',storeRunOps:{r1Shipment:{run:1,itemIds:['i'],weights:{i:2},itemNotes:{i:'اول'},documentNote:'کلی اول'},r2Shipment:{run:2,itemIds:['i'],weights:{i:3},itemNotes:{i:'دوم'},documentNote:''}}};
 const product=()=>({name:'محصول'});const first=warehouseServiceDocument(db,order,1,product),second=warehouseServiceDocument(db,order,2,product);
 assert.equal(first.lines[0].warehouseNote,'اول');assert.equal(first.documentNote,'کلی اول');assert.equal(second.lines[0].warehouseNote,'دوم');assert.equal(second.documentNote,'');assert.equal(serviceDocument(db,order,2,product).lines[0].warehouseNote,'دوم');
 order.transportWorkflow=1;order.transportHandovers={'1':{document:JSON.parse(JSON.stringify(first))}};order.storeRunOps.r1Shipment.itemNotes.i='تغییر بعدی';order.storeRunOps.r1Shipment.documentNote='تغییر بعدی';
 item.description='بعداً تغییر یافت';order.notes='تغییر سفارش';const replay=warehouseServiceDocument(db,order,1,product);assert.equal(replay.lines[0].warehouseNote,'اول');assert.equal(replay.documentNote,'کلی اول');assert.equal(replay.notes,'متن سفارش اصلی');assert.equal(replay.lines[0].description,'ردیف سفارش اصلی');delete order.transportHandovers['1'].document.notes;delete order.transportHandovers['1'].document.lines[0].description;const legacy=warehouseServiceDocument(db,order,1,product);assert.equal(legacy.notes,'تغییر سفارش');assert.equal(legacy.lines[0].description,'بعداً تغییر یافت');
 assert.equal(serviceDocument(db,order,2,product).notes,'تغییر سفارش');
 delete order.transportHandovers['1'].document.lines[0].itemId;
 const ambiguous=warehouseServiceDocument(db,order,1,product);assert.equal(ambiguous.lines[0].description,'','ردیف قدیمی بدون شناسه نباید توضیح ردیف دیگری را به‌صورت حدسی بگیرد');
});
