'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('transport line cancellation before invoice preserves driver handover and charges only remaining goods',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-line-transport-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url} ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
 for(const role of ['sales','warehouse','dispatch','gate'])await ok('POST','/api/admin/users',{username:'trline-'+role,roleCode:role,fullName:role,position:'تست',password:'Changed!2345',mustChangePassword:false},admin);
 const login=async role=>(await call('POST','/api/login',{username:'trline-'+role,password:'Changed!2345'})).cookie,sales=await login('sales'),wh=await login('warehouse'),dispatch=await login('dispatch'),gate=await login('gate');
 const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده',phone:'09121112233'},dispatch)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},dispatch)).vehicle;await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},dispatch);
 for(const physical of [false,true]){
  const day=require('../lib/business-day').businessDay(new Date());
  const order=(await ok('POST','/api/orders/remote',{name:'مشتری پخش',phone:physical?'09121112234':'09121112235',dispatchPlace:'بابل',deliveryDate:day,scheduledTime:'00:00',deliveryMode:'DELIVERY',items:['p01','p02'].map(productId=>({productId,requestedQty:5,requestedUnit:'کیلوگرم'}))},sales)).order,id=order.id;
  await ok('POST',`/api/transport/plans/${id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},dispatch);await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${id}/warehouse/start-preparing`,{},wh);await ok('POST',`/api/orders/${id}/warehouse`,{physicalHandoverConfirmed:physical,items:order.items.map((i,k)=>({itemId:i.id,deliveredKg:k+2}))},wh);
  const before=(await ok('GET',`/api/orders/${id}`,null,sales)).order,item=before.items[0],body={itemId:item.id,reason:'درخواست لغو',expectedUpdatedAt:before.updatedAt,expectedDocumentNo:before.warehouseDocumentNo,expectedProductId:item.productId,expectedDeliveredKg:2};
  const url=`/api/orders/${id}/line-cancellation-request`,invoice=`/api/sales/transport-invoices/${id}`;assert.equal((await call('POST',url,body,wh)).status,403);
  const race=await Promise.all([call('POST',url,body,sales),call('POST',url,body,sales)]);assert.deepEqual(race.map(x=>x.status).sort(),[201,409]);const requestId=race.find(x=>x.status===201).data.requestId;
  assert.equal((await call('POST',invoice,{items:order.items.map(i=>({itemId:i.id,unitPrice:100}))},sales)).status,409);
  const check=`/api/warehouse/line-cancellations/${id}/${requestId}`,final=`/api/sales/line-cancellations/${id}/${requestId}/confirm`;
  assert.equal((await call('POST',check,{decision:'APPROVE'},wh)).status,400);await ok('POST',check,{decision:'APPROVE',confirmedReturned:physical,confirmedNotHandedOver:!physical},wh);await ok('POST',final,{confirmed:true},sales);
  const current=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(current.items[0].itemStatus,'CANCELLED');assert.deepEqual(current.transportHandovers||null,before.transportHandovers||null);
  const doc=(await ok('GET',`/api/warehouse/delivered/${id}`,null,wh)).order;assert.equal(doc.items.find(i=>i.itemId===item.id).cancelledAfterDocument,true);assert.equal(doc.items.find(i=>i.itemId===item.id).originalDeliveredKg,2);
  if(!physical){assert(doc.handoverToken);await ok('POST',`/api/warehouse/transport-handovers/${id}`,{physicalHandoverConfirmed:true,handoverToken:doc.handoverToken},wh);}
  const created=(await ok('POST',invoice,{items:[{itemId:order.items[1].id,unitPrice:100}]},sales)).invoice;assert.deepEqual(created.priceLines.map(x=>x.itemId),[order.items[1].id]);assert.equal(created.totalAmount,300);assert.equal((await call('POST',url,{...body,expectedUpdatedAt:current.updatedAt},sales)).status,409);
  const leaving=(await ok('GET','/api/gate/dispatch',null,gate)).leaving.find(x=>x.id===id&&x.gateTransportShipment);assert(leaving);assert.equal(leaving.items.length,1);assert.equal(leaving.items[0].deliveredKg,3);
  const tickets=(await ok('GET','/api/returns?status=RECEIVED',null,wh)).returns.filter(t=>t.orderId===id);assert.equal(tickets.length,physical?1:0);
 }
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
