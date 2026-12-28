'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('customer line cancellation after document requires warehouse then sales and preserves physical history',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-line-after-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url} ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
 for(const role of ['sales','gate','warehouse'])await ok('POST','/api/admin/users',{username:'line-'+role,roleCode:role,fullName:role,position:'تست',password:'Changed!2345',mustChangePassword:false},admin);
 const login=async role=>(await call('POST','/api/login',{username:'line-'+role,password:'Changed!2345'})).cookie,sales=await login('sales'),wh=await login('warehouse'),gate=await login('gate');
 const make=async(physical,n)=>{const v=(await ok('POST','/api/visits',{name:'مشتری',phone:'091211122'+n,noVehicle:true},gate)).visit,o=(await ok('POST','/api/orders',{visitId:v.id,deliveryMode:'PICKUP',items:['p01','p02'].map(productId=>({productId,requestedQty:5,requestedUnit:'کیلوگرم'}))},sales)).order;await ok('POST',`/api/orders/${o.id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${o.id}/warehouse/start-preparing`,{},wh);await ok('POST',`/api/orders/${o.id}/warehouse`,{physicalHandoverConfirmed:physical,items:o.items.map((i,k)=>({itemId:i.id,deliveredKg:k+2}))},wh);return (await ok('GET',`/api/orders/${o.id}`,null,sales)).order;};
 for(const [physical,n] of [[false,'10'],[true,'11']]){
  const order=await make(physical,n),id=order.id,item=order.items[0],requestUrl=`/api/orders/${id}/line-cancellation-request`,body={itemId:item.id,reason:'لغو',expectedUpdatedAt:order.updatedAt,expectedDocumentNo:order.warehouseDocumentNo,expectedProductId:item.productId,expectedDeliveredKg:Number(item.deliveredKg)};
  const saved=JSON.stringify(order.warehouseHandover||null),doc=(await ok('GET',`/api/warehouse/delivered/${id}`,null,wh)).order;
  assert.equal((await call('POST',`/api/orders/${id}/settle`,{items:[{itemId:item.id,cancelled:true},{itemId:order.items[1].id,unitPrice:100}],settlementMethods:[{type:'CASH',amount:300}]},sales)).status,409);
  assert.equal((await call('POST',requestUrl,body,wh)).status,403);assert.equal((await call('POST',requestUrl,{...body,expectedUpdatedAt:'old'},sales)).status,409);
  assert.equal((await call('POST',requestUrl,{...body,expectedDeliveredKg:99},sales)).status,409);
  const concurrent=await Promise.all([call('POST',requestUrl,body,sales),call('POST',requestUrl,body,sales)]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[201,409]);const r=concurrent.find(x=>x.status===201).data,whUrl=`/api/warehouse/line-cancellations/${id}/${r.requestId}`,final=`/api/sales/line-cancellations/${id}/${r.requestId}/confirm`;
  assert.equal((await call('POST',`/api/orders/${id}/settle`,{items:[]},sales)).status,409);assert((await ok('GET','/api/warehouse/line-cancellations',null,wh)).requests.some(x=>x.requestId===r.requestId));
  assert.equal((await call('POST',final,{confirmed:true},sales)).status,409);assert.equal((await call('POST',whUrl,{decision:'APPROVE'},wh)).status,400);
  await ok('POST',whUrl,{decision:'APPROVE',confirmedReturned:physical,confirmedNotHandedOver:!physical},wh);
  assert((await ok('GET','/api/sales/line-cancellations',null,sales)).requests.some(x=>x.requestId===r.requestId));assert.equal((await call('POST',final,{},sales)).status,400);
  await ok('POST',final,{confirmed:true},sales);assert.equal((await call('POST',final,{confirmed:true},sales)).status,409);
  const after=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(after.status,'SETTLEMENT_PENDING');assert.equal(after.lineCancellationRequests.at(-1).status,'COMPLETED');if(physical){assert(after.lineCancellationRequests.at(-1).returnId);assert.equal(after.postDocumentLineCancellations.at(-1).returnId,after.lineCancellationRequests.at(-1).returnId);}assert.equal(after.items[0].itemStatus,'CANCELLED');assert.equal(after.items[0].deliveredKg,2);assert.equal(JSON.stringify(after.warehouseHandover||null),saved);assert.equal(after.warehouseDocumentNo,order.warehouseDocumentNo);
  const current=(await ok('GET',`/api/warehouse/delivered/${id}`,null,wh)).order;assert.equal(current.items.find(i=>i.itemId===item.id).deliveredKg,0);assert.equal(current.items.find(i=>i.itemId===item.id).originalDeliveredKg,2);assert.equal(doc.items.find(i=>i.itemId===item.id).deliveredKg,2);
  const tickets=(await ok('GET','/api/returns?status=RECEIVED',null,wh)).returns.filter(t=>t.orderId===id);assert.equal(tickets.length,physical?1:0);if(physical)assert.equal(tickets[0].status,'RECEIVED');
  const settled=(await ok('POST',`/api/orders/${id}/settle`,{items:[{itemId:order.items[0].id,cancelled:true,unitPrice:0},{itemId:order.items[1].id,unitPrice:100}],settlementMethods:[{type:'CASH',amount:300}]},sales)).order;assert.equal(settled.status,'SETTLED');assert.equal(settled.payment.totalAmount,300);
  const editUrl=`/api/sales/orders/${id}/invoices/${settled.payment.id}/warehouse-edit`;await ok('POST',editUrl,{reason:'بررسی ردیف دیگر'},sales);const edit=await ok('GET',`/api/warehouse/document-edits/${id}/${settled.payment.id}`,null,wh);assert.deepEqual(edit.edit.items.map(i=>i.itemId),[order.items[1].id]);await ok('PUT',`/api/warehouse/document-edits/${id}/${settled.payment.id}`,{items:[{itemId:order.items[1].id,productId:order.items[1].productId,deliveredKg:3.5}]},wh);const editedDoc=(await ok('GET',`/api/warehouse/delivered/${id}`,null,wh)).order;assert.equal(editedDoc.items.find(i=>i.itemId===item.id).cancelledAfterDocument,true);assert.equal(editedDoc.items.find(i=>i.itemId===item.id).originalDeliveredKg,2);
 }
 // Remote pickup keeps the signed handover snapshot while settlement accepts
 // only the row whose warehouse return and sales approval were completed.
 const day=require('../lib/business-day').businessDay(new Date()),remote=(await ok('POST','/api/orders/remote',{name:'تحویل حضوری',phone:'09121112244',deliveryDate:day,scheduledTime:'00:00',deliveryMode:'PICKUP',items:['p01','p02'].map(productId=>({productId,requestedQty:5,requestedUnit:'کیلوگرم'}))},sales)).order;
 await ok('POST',`/api/orders/${remote.id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${remote.id}/warehouse/start-preparing`,{},wh);await ok('POST',`/api/pickup/${remote.id}/entry`,{name:'مشتری',phone:'09121112244',noVehicle:true},admin);await ok('POST',`/api/pickup/${remote.id}/handover`,{physicalHandoverConfirmed:true,items:remote.items.map((i,k)=>({itemId:i.id,deliveredKg:k+2}))},wh);
 const pickup=(await ok('GET',`/api/orders/${remote.id}`,null,sales)).order,physicalSnapshot=JSON.stringify(pickup.pickupHandover),pitem=pickup.items[0];
 const pq=await ok('POST',`/api/orders/${remote.id}/line-cancellation-request`,{itemId:pitem.id,reason:'بازگشت',expectedUpdatedAt:pickup.updatedAt,expectedDocumentNo:pickup.warehouseDocumentNo,expectedProductId:pitem.productId,expectedDeliveredKg:2},sales);await ok('POST',`/api/warehouse/line-cancellations/${remote.id}/${pq.requestId}`,{decision:'APPROVE',confirmedReturned:true},wh);await ok('POST',`/api/sales/line-cancellations/${remote.id}/${pq.requestId}/confirm`,{confirmed:true},sales);
 const pickupAfter=(await ok('GET',`/api/orders/${remote.id}`,null,sales)).order;assert.equal(JSON.stringify(pickupAfter.pickupHandover),physicalSnapshot);assert.equal(pickupAfter.items[0].itemStatus,'CANCELLED');
 assert.equal((await ok('POST',`/api/orders/${remote.id}/settle`,{items:[{itemId:pitem.id,cancelled:true,unitPrice:0},{itemId:pickup.items[1].id,unitPrice:100}],settlementMethods:[{type:'CASH',amount:300}]},sales)).order.payment.totalAmount,300);
 const ready=(await ok('GET',`/api/orders/${remote.id}`,null,sales)).order;await ok('POST',`/api/orders/${remote.id}/gate-release`,{expectedUpdatedAt:ready.updatedAt},sales);
 const exitItems=(await ok('GET',`/api/pickup/active?id=${remote.id}`,null,gate)).orders[0].items;
 assert.deepEqual(exitItems.map(i=>i.itemId),[pickup.items[1].id]);assert(!JSON.stringify(exitItems).includes('unitPrice'));
 assert.equal((await call('POST',`/api/pickup/${remote.id}/goods-exit`,{checkedItems:[pitem.id,pickup.items[1].id]},gate)).status,400);
 assert.equal((await call('POST',`/api/pickup/${remote.id}/goods-exit`,{checkedItems:[]},gate)).status,400);
 await ok('POST',`/api/pickup/${remote.id}/goods-exit`,{checkedItems:[pickup.items[1].id]},gate);
 const exited=(await ok('GET',`/api/orders/${remote.id}`,null,sales)).order;assert.equal(exited.status,'EXITED');assert.equal(JSON.stringify(exited.pickupHandover),physicalSnapshot);

 const rejectedOrder=await make(false,'12'),rejectBody={itemId:rejectedOrder.items[0].id,reason:'درخواست',expectedUpdatedAt:rejectedOrder.updatedAt,expectedDocumentNo:rejectedOrder.warehouseDocumentNo,expectedProductId:rejectedOrder.items[0].productId,expectedDeliveredKg:2},requested=await ok('POST',`/api/orders/${rejectedOrder.id}/line-cancellation-request`,rejectBody,sales);
 await ok('POST',`/api/warehouse/line-cancellations/${rejectedOrder.id}/${requested.requestId}`,{decision:'REJECT',reason:'رد'},wh);const rejected=(await ok('GET',`/api/orders/${rejectedOrder.id}`,null,sales)).order;assert.equal(rejected.status,'SETTLEMENT_PENDING');assert.equal(rejected.items[0].itemStatus,'DELIVERED');
 const racing=await make(false,'13'),raceBody={itemId:racing.items[0].id,reason:'درخواست',expectedUpdatedAt:racing.updatedAt,expectedDocumentNo:racing.warehouseDocumentNo,expectedProductId:racing.items[0].productId,expectedDeliveredKg:2};
 const results=await Promise.all([call('POST',`/api/orders/${racing.id}/line-cancellation-request`,raceBody,sales),call('POST',`/api/orders/${racing.id}/settle`,{items:racing.items.map(i=>({itemId:i.id,unitPrice:100})),settlementMethods:[{type:'CASH',amount:500}]},sales)]);assert.equal(results.filter(r=>r.status===200||r.status===201).length,1,JSON.stringify(results));assert.equal(results.filter(r=>r.status===409).length,1,JSON.stringify(results));
 // After one physical line has already been returned, the last-line
 // shortcut requests whole-order cancellation without returning that line twice.
 const last=await make(true,'14'),firstItem=last.items[0],lastItem=last.items[1];
 const firstRequest=await ok('POST',`/api/orders/${last.id}/line-cancellation-request`,{itemId:firstItem.id,reason:'بازگشت ردیف اول',expectedUpdatedAt:last.updatedAt,expectedDocumentNo:last.warehouseDocumentNo,expectedProductId:firstItem.productId,expectedDeliveredKg:2},sales);
 await ok('POST',`/api/warehouse/line-cancellations/${last.id}/${firstRequest.requestId}`,{decision:'APPROVE',confirmedReturned:true},wh);
 await ok('POST',`/api/sales/line-cancellations/${last.id}/${firstRequest.requestId}/confirm`,{confirmed:true},sales);
 const afterFirst=(await ok('GET',`/api/orders/${last.id}`,null,sales)).order;
 const shortcut={reason:'لغو آخرین قلم',lastItemCancellation:true,expectedOrderId:last.id,expectedUpdatedAt:afterFirst.updatedAt,expectedItemId:lastItem.id};
 const whole=`/api/orders/${last.id}/settlement-cancellation`,warehouseWhole=`/api/warehouse/settlement-cancellations/${last.id}/confirm`;
 assert.equal((await call('POST',whole,{...shortcut,expectedUpdatedAt:'stale'},sales)).status,409);
 assert.equal((await call('POST',whole,{...shortcut,expectedItemId:firstItem.id},sales)).status,409);
 await ok('POST',whole,shortcut,sales);
 const queue=(await ok('GET','/api/warehouse/settlement-cancellations',null,wh)).orders.find(x=>x.id===last.id);
 assert.equal(queue.items.find(x=>x.itemId===firstItem.id).itemStatus,'CANCELLED');
 assert.equal((await call('POST',warehouseWhole,{returnedItems:[firstItem.id,lastItem.id],confirmedNoGoods:true},wh)).status,400);
 await ok('POST',warehouseWhole,{returnedItems:[lastItem.id],confirmedNoGoods:true},wh);
 const finalOrder=(await ok('GET',`/api/orders/${last.id}`,null,sales)).order;
 assert.equal(finalOrder.status,'CANCELLED');assert.deepEqual(finalOrder.settlementCancellation.returnedItems,[lastItem.id]);
 assert.deepEqual(finalOrder.warehouseHandover,afterFirst.warehouseHandover);
 const oldReceipts=(await ok('GET','/api/returns?status=RECEIVED',null,wh)).returns.filter(t=>t.orderId===last.id&&t.itemId===firstItem.id);assert.equal(oldReceipts.length,1);
 assert.equal((await ok('GET','/api/admin/audit/verify',null,admin)).ok,true);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
