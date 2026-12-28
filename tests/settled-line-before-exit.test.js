'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('تسویه پیش از خروج: بازگشت قلم، کنترل بار باقیمانده و حفظ پرداخت برای هر دو مسیر حضوری',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-settled-exit-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url} ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
 for(const role of ['sales','gate','warehouse'])await ok('POST','/api/admin/users',{username:'ex-'+role,roleCode:role,fullName:role,position:'تست',password:'Changed!2345',mustChangePassword:false},admin);
 const login=async role=>(await call('POST','/api/login',{username:'ex-'+role,password:'Changed!2345'})).cookie,sales=await login('sales'),wh=await login('warehouse'),gate=await login('gate'),items=['p01','p02'].map(productId=>({productId,requestedQty:5,requestedUnit:'کیلوگرم'}));
 for(const remote of [false,true]){
  let o;if(remote){const day=require('../lib/business-day').businessDay(new Date());o=(await ok('POST','/api/orders/remote',{name:'مشتری',phone:'09121112244',deliveryDate:day,scheduledTime:'00:00',deliveryMode:'PICKUP',items},sales)).order;}else{const visit=(await ok('POST','/api/visits',{name:'مشتری',phone:'09121112233',noVehicle:true},gate)).visit;o=(await ok('POST','/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',items},sales)).order;}
  const id=o.id;await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${id}/warehouse/start-preparing`,{},wh);
  if(remote)await ok('POST',`/api/pickup/${id}/entry`,{name:'مشتری',phone:'09121112244',noVehicle:true},gate);
  await ok('POST',remote?`/api/pickup/${id}/handover`:`/api/orders/${id}/warehouse`,{physicalHandoverConfirmed:true,items:o.items.map((i,k)=>({itemId:i.id,deliveredKg:k+2}))},wh);
  await ok('POST',`/api/orders/${id}/settle`,{items:o.items.map(i=>({itemId:i.id,unitPrice:100})),settlementMethods:[{type:'CASH',amount:500}]},sales);
  const initially=(await ok('GET',`/api/orders/${id}`,null,sales)).order;await ok('POST',`/api/orders/${id}/gate-release`,{expectedUpdatedAt:initially.updatedAt},sales);
  assert.equal((await ok('GET',`/api/gate/exit-page?id=${id}`,null,gate)).total,1);
  const before=(await ok('GET',`/api/orders/${id}`,null,sales)).order,first=before.items[0],url=`/api/sales/orders/${id}/settled-line-cancellations`,exit=remote?`/api/pickup/${id}/goods-exit`:`/api/orders/${id}/exit`;
  const body={itemId:first.id,reasonType:'REAL_RETURN',reason:'بازگشت',expectedUpdatedAt:before.updatedAt,expectedStatus:before.status,expectedDocumentNo:before.warehouseDocumentNo,expectedInvoiceNumber:before.payment.invoiceNumber,expectedProductId:first.productId,expectedDeliveredKg:2};
  const rid=(await ok('POST',url,body,sales)).requestId;
  assert.equal((await ok('GET',`/api/gate/exit-page?id=${id}`,null,gate)).total,0);
  const pending=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal((await call('POST',`/api/orders/${id}/gate-release`,{expectedUpdatedAt:pending.updatedAt},sales)).status,409);
  assert.equal((await call('POST',exit,{checkedItems:o.items.map(i=>i.id)},gate)).status,409);
  await ok('POST',`/api/warehouse/settled-line-cancellations/${id}/${rid}`,{decision:'APPROVE',confirmedReturned:true},wh);
  assert.equal((await call('POST',exit,{checkedItems:[o.items[1].id]},gate)).status,409);
  await ok('POST',`/api/sales/settled-line-cancellations/${id}/${rid}/confirm`,{confirmed:true},sales);
  assert.equal((await ok('GET',`/api/gate/exit-page?id=${id}`,null,gate)).total,0,'پس از اصلاح، ارسال دوباره لازم است');
  const releaseOrder=(await ok('GET',`/api/orders/${id}`,null,sales)).order;await ok('POST',`/api/orders/${id}/gate-release`,{expectedUpdatedAt:releaseOrder.updatedAt},sales);
  const page=await ok('GET',`/api/gate/exit-page?id=${id}`,null,gate),view=page.rows[0].value;
  assert.equal(view.items.length,1);assert.equal(view.items[0].itemId||view.items[0].id,o.items[1].id);assert.equal(Object.hasOwn(view,'payment'),false);assert.equal(Object.hasOwn(view,'settledLineCancellations'),false);
  assert.equal((await call('POST',exit,{checkedItems:o.items.map(i=>i.id)},gate)).status,400);
  await ok('POST',exit,{checkedItems:[o.items[1].id]},gate);
  await ok('POST',`/api/sales/settled-line-cancellations/${id}/${rid}/financial-review`,{confirmed:true,note:'بررسی دستی بدون پرداخت خودکار'},sales);
  const after=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(after.status,'EXITED');assert.deepEqual(after.payment,before.payment);assert.deepEqual(after.items,before.items);assert.deepEqual(after.pickupHandover||after.warehouseHandover,before.pickupHandover||before.warehouseHandover);assert.equal(after.settledLineCancellations[0].status,'COMPLETED');
 }
 // A simultaneous gate exit and sales request must never both succeed.
 const visit=(await ok('POST','/api/visits',{name:'رقابت',phone:'09121112333',noVehicle:true},gate)).visit;
 const raceOrder=(await ok('POST','/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',items},sales)).order,raceId=raceOrder.id;
 await ok('POST',`/api/orders/${raceId}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${raceId}/warehouse/start-preparing`,{},wh);
 await ok('POST',`/api/orders/${raceId}/warehouse`,{physicalHandoverConfirmed:true,items:raceOrder.items.map((i,k)=>({itemId:i.id,deliveredKg:k+2}))},wh);
 await ok('POST',`/api/orders/${raceId}/settle`,{items:raceOrder.items.map(i=>({itemId:i.id,unitPrice:100})),settlementMethods:[{type:'CASH',amount:500}]},sales);
 const releaseRace=(await ok('GET',`/api/orders/${raceId}`,null,sales)).order;await ok('POST',`/api/orders/${raceId}/gate-release`,{expectedUpdatedAt:releaseRace.updatedAt},sales);
 const raceBefore=(await ok('GET',`/api/orders/${raceId}`,null,sales)).order,raceFirst=raceBefore.items[0];
 const [requestResult,exitResult]=await Promise.all([call('POST',`/api/sales/orders/${raceId}/settled-line-cancellations`,{itemId:raceFirst.id,reasonType:'REAL_RETURN',reason:'بازگشت',expectedUpdatedAt:raceBefore.updatedAt,expectedStatus:raceBefore.status,expectedDocumentNo:raceBefore.warehouseDocumentNo,expectedInvoiceNumber:raceBefore.payment.invoiceNumber,expectedProductId:raceFirst.productId,expectedDeliveredKg:2},sales),call('POST',`/api/orders/${raceId}/exit`,{checkedItems:raceOrder.items.map(i=>i.id)},gate)]);
 assert((requestResult.status===201&&exitResult.status===409)||(requestResult.status===409&&exitResult.status===200),JSON.stringify([requestResult.status,exitResult.status]));
 assert.equal((await ok('GET','/api/admin/audit/verify',null,admin)).ok,true);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
