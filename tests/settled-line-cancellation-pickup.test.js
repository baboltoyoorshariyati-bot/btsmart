'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('settled pickup line: confirmed actual return and separate financial review preserve the payment',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-settled-line-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url} ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
 for(const role of ['sales','gate','warehouse'])await ok('POST','/api/admin/users',{username:'settledline-'+role,roleCode:role,fullName:role,position:'تست',password:'Changed!2345',mustChangePassword:false},admin);
 const login=async role=>(await call('POST','/api/login',{username:'settledline-'+role,password:'Changed!2345'})).cookie,sales=await login('sales'),wh=await login('warehouse'),gate=await login('gate');
 for(const [reasonType,suffix] of [['REAL_RETURN','10'],['MISTAKE','11']]){
  const visit=(await ok('POST','/api/visits',{name:'مشتری',phone:'091211122'+suffix,noVehicle:true},gate)).visit,o=(await ok('POST','/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',items:['p01','p02'].map(productId=>({productId,requestedQty:5,requestedUnit:'کیلوگرم'}))},sales)).order,id=o.id;
  await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${id}/warehouse/start-preparing`,{},wh);await ok('POST',`/api/orders/${id}/warehouse`,{physicalHandoverConfirmed:true,items:o.items.map((i,k)=>({itemId:i.id,deliveredKg:k+2}))},wh);
  await ok('POST',`/api/orders/${id}/settle`,{items:o.items.map(i=>({itemId:i.id,unitPrice:100})),settlementMethods:[{type:'CASH',amount:500}]},sales);const ready=(await ok('GET',`/api/orders/${id}`,null,sales)).order;await ok('POST',`/api/orders/${id}/gate-release`,{expectedUpdatedAt:ready.updatedAt},sales);await ok('POST',`/api/orders/${id}/exit`,{checkedItems:o.items.map(i=>i.id)},gate);
  const before=(await ok('GET',`/api/orders/${id}`,null,sales)).order,first=before.items[0],url=`/api/sales/orders/${id}/settled-line-cancellations`,body={itemId:first.id,reasonType,reason:'درخواست مشتری',expectedUpdatedAt:before.updatedAt,expectedStatus:before.status,expectedDocumentNo:before.warehouseDocumentNo,expectedInvoiceNumber:before.payment.invoiceNumber,expectedProductId:first.productId,expectedDeliveredKg:2};
  assert.equal((await call('POST',url,body,wh)).status,403);assert.equal((await call('POST',url,{...body,reasonType:'BAD'},sales)).status,400);assert.equal((await call('POST',url,{...body,expectedDeliveredKg:10},sales)).status,409);
  const results=await Promise.all([call('POST',url,body,sales),call('POST',url,body,sales)]);assert.deepEqual(results.map(x=>x.status).sort(),[201,409]);const rid=results.find(x=>x.status===201).data.requestId;
  const review=`/api/warehouse/settled-line-cancellations/${id}/${rid}`,confirm=`/api/sales/settled-line-cancellations/${id}/${rid}/confirm`,financial=`/api/sales/settled-line-cancellations/${id}/${rid}/financial-review`;
  assert.equal((await call('POST',review,{decision:'APPROVE'},wh)).status,400);assert.equal((await call('POST',confirm,{confirmed:true},sales)).status,409);
  assert.equal((await call('POST',`/api/sales/orders/${id}/invoices/${before.payment.id}/warehouse-edit`,{reason:'همزمان'},sales)).status,409);
  await ok('POST',review,{decision:'APPROVE',confirmedReturned:true},wh);await ok('POST',confirm,{confirmed:true},sales);assert.equal((await call('POST',financial,{confirmed:true},sales)).status,400);
  assert((await ok('GET','/api/sales/settled-line-cancellations',null,sales)).requests.some(r=>r.requestId===rid&&r.status==='PENDING_FINANCIAL_REVIEW'));
  await ok('POST',financial,{confirmed:true,note:'بررسی دستی انجام شد؛ بدون پرداخت خودکار'},sales);assert.equal((await call('POST',financial,{confirmed:true,note:'تکرار'},sales)).status,409);
  const after=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(after.status,'EXITED');assert.deepEqual(after.payment,before.payment);assert.deepEqual(after.items,before.items);assert.deepEqual(after.warehouseHandover,before.warehouseHandover);assert.equal(after.settledLineCancellations[0].status,'COMPLETED');assert.equal(after.settledLineCancellations[0].reasonType,reasonType);
  const receipt=(await ok('GET','/api/returns?status=RECEIVED',null,wh)).returns.find(t=>t.requestId===rid);assert(receipt);assert.equal(receipt.kg,2);
  const last=after.items[1];assert.equal((await call('POST',url,{...body,itemId:last.id,expectedProductId:last.productId,expectedDeliveredKg:3,expectedUpdatedAt:after.updatedAt},sales)).status,409);
 }
 assert.equal((await ok('GET','/api/admin/audit/verify',null,admin)).ok,true);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
