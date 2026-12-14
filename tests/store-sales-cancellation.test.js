'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('sales cancels only store orders in sales custody, preserving history and blocking shipped orders',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-store-cancel-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,url+' '+r.status+' '+JSON.stringify(r.data));return r.data;};
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
  for(const [username,roleCode,extra] of [['sales','sales',{}],['warehouse1','warehouse',{}],['shop','store',{storeName:'فروشگاه'}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:pass,mustChangePassword:false,...extra},admin);
  const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('sales'),wh=await login('warehouse1'),shop=await login('shop');
  const create=async()=> (await ok('POST','/api/store/orders',{storeOrderKind:'BULK',items:[{productId:'p01',requestedQty:5,requestedUnit:'کیلوگرم'}]},shop)).order;
  const url=o=>`/api/sales/store-orders/${o.id}/cancel`, b={reason:'درخواست فروشگاه'};
  const first=await create();assert.equal((await call('POST',url(first),b,shop)).status,403);assert.equal((await call('POST',url(first),{},sales)).status,400);
  const cancelled=(await ok('POST',url(first),b,sales)).order;assert.equal(cancelled.status,'CANCELLED');assert.equal(cancelled.approvalStatus,'CANCELLED');assert.equal(cancelled.items[0].itemStatus,'CANCELLED');assert.equal(cancelled.cancelReason,b.reason);assert(cancelled.cancelledAt&&cancelled.cancelledBy);assert.equal((await call('POST',url(first),b,sales)).status,409);
  const scheduled=await create(),future=new Date(Date.now()+3*86400000).toISOString().slice(0,10)+'T12:00';await ok('POST',`/api/store/orders/${scheduled.id}/approve`,{scheduledAt:future},sales);assert.equal((await ok('POST',url(scheduled),b,sales)).order.status,'CANCELLED');
  const returned=await create();await ok('POST',`/api/store/orders/${returned.id}/quick-send`,{},sales);await ok('POST',`/api/orders/${returned.id}/warehouse/accept`,{},wh);
  assert.equal((await call('POST',url(returned),b,sales)).status,409);
  await ok('POST',`/api/orders/${returned.id}/store-run/weights`,{run:1,items:[{itemId:returned.items[0].id,deliveredKg:5}]},wh);
  await ok('POST',`/api/orders/${returned.id}/return-sales`,{reason:'اصلاح'},wh);
  const req=(await ok('POST',`/api/store/orders/${returned.id}/cancellation-request`,{reason:'نیاز نیست'},shop)).request;
  const done=(await ok('POST',url(returned),b,sales)).order;assert.equal(done.status,'CANCELLED');assert.equal(done.items[0].runR1[0].kg,5);assert.equal(done.storeCancellationRequests.find(x=>x.id===req.id).status,'REVIEWED');
  assert.equal((await call('POST',`/api/orders/${returned.id}/resubmit`,{},sales)).status!==200,true);
  const notifications=(await ok('GET','/api/notifications',null,admin)).notifications;assert(notifications.some(n=>n.entityId===returned.id&&n.targetRole==='warehouse'));
  const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده تست',phone:'09121112233'},admin)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},admin)).vehicle;
  await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},admin);
  const sent=await create();await ok('POST',`/api/store/orders/${sent.id}/quick-send`,{},sales);await ok('POST',`/api/orders/${sent.id}/warehouse/accept`,{},wh);await ok('POST',`/api/transport/plans/${sent.id}/assign`,{run:1,driverId:driver.id,vehicleId:vehicle.id},admin);await ok('POST',`/api/orders/${sent.id}/store-run/weights`,{run:1,items:[{itemId:sent.items[0].id,deliveredKg:5}]},wh);await ok('POST',`/api/orders/${sent.id}/store-run/send-run`,{run:1,physicalHandoverConfirmed:true},wh);assert.equal((await call('POST',url(sent),b,sales)).status,409);const sentNow=(await ok('GET',`/api/orders/${sent.id}`,null,sales)).order;assert.equal((await call('POST',`/api/orders/${sent.id}/return-sales`,{reason:'تست',confirmedNoGoods:true,lastItemCancellation:true,expectedOrderId:sent.id,expectedItemId:sent.items[0].id,expectedUpdatedAt:sentNow.updatedAt},sales)).status,409);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
