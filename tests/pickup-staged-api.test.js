'use strict';
const businessToday=()=>require('../lib/business-day').businessDay(new Date());
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('staged pickup API: roles, recipient, physical delivery, cancellation and legacy guards',{timeout:60000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-pickup-api-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345',BT_PICKUP_STAGING:'true'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  async function call(method,url,body,cookie=''){const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};}
  async function ok(method,url,body,cookie){const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url}: ${r.status} ${JSON.stringify(r.data)}`);return r.data;}
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
  for(const role of ['gate','warehouse','sales'])await ok('POST','/api/admin/users',{username:'pickup-'+role,roleCode:role,fullName:role,position:'تست',password:'Changed!2345',mustChangePassword:false},admin);
  const cookies={};for(const role of ['gate','warehouse','sales'])cookies[role]=(await call('POST','/api/login',{username:'pickup-'+role,password:'Changed!2345'})).cookie;
  const {gate,warehouse:wh,sales}=cookies;const d=new Date(),day=businessToday();
  const create=async(phone,deposit)=> (await ok('POST','/api/orders/remote',{name:'مالک سفارش',phone,deliveryMode:'PICKUP',scheduledTime:'00:00',deliveryDate:day,notes:'توضیح کلی سفارش <آزمون>',items:[{productId:'p01',requestedQty:5,requestedUnit:'کیلوگرم',description:'توضیح ردیف <آزمون>'}],...(deposit?{deposit:{type:'CASH',amount:100}}:{})},sales)).order;
  const order=await create('09121112233',false),other=await create('09121112234',true),race=await create('09121112235',false);
  const notice=(await ok('GET','/api/notifications',null,gate)).notifications.find(n=>n.type==='NEW_PICKUP_ORDER'&&n.entityId===other.id);assert(notice&&!notice.isRead);assert.equal(notice.navSection,'incoming-orders');
  const idLookup=await ok('GET',`/api/pickup/orders?id=${other.id}`,null,gate);assert.equal(idLookup.orders.length,1);assert.equal(idLookup.orders[0].id,other.id);assert.doesNotMatch(JSON.stringify(idLookup),/deposit|payment|unitPrice/);assert.equal((await call('GET',`/api/pickup/orders?id=${other.id}`,null,sales)).status,403);
  await ok('POST','/api/notifications/read',{id:notice.id},gate);assert((await ok('GET','/api/notifications',null,gate)).notifications.find(n=>n.id===notice.id).isRead);
  const incoming=await ok('GET',`/api/gate/incoming-pickups?id=${other.id}`,null,gate);assert.equal(incoming.orders.length,1);assert.equal(incoming.orders[0].notes,'توضیح کلی سفارش <آزمون>');assert.equal(incoming.orders[0].items[0].description,'توضیح ردیف <آزمون>');assert.doesNotMatch(JSON.stringify(incoming),/deposit|payment|unitPrice|finalAmount|100/);assert.equal((await call('GET','/api/gate/incoming-pickups',null,sales)).status,403);assert.equal((await call('GET','/api/gate/incoming-pickups',null,wh)).status,403);
  assert.equal((await call('GET','/api/pickup/orders?view=entry',null,wh)).status,403);
  let eligible=await ok('GET','/api/pickup/orders?view=entry',null,gate);
  assert(eligible.orders.some(x=>x.id===order.id));assert(eligible.orders.some(x=>x.id===other.id));assert.equal(eligible.total,3);assert.equal(eligible.limit,50);
  assert(!JSON.stringify(eligible).includes('deposit'));assert(!JSON.stringify(eligible).includes('unitPrice'));
  const filtered=await ok('GET','/api/pickup/orders?view=entry&q='+encodeURIComponent(order.orderNo),null,gate);assert.equal(filtered.total,1);assert.equal(filtered.orders[0].id,order.id);assert(!(await ok('GET','/api/pickup/orders?view=entry&q=ناموجود',null,gate)).orders.length);
  assert.equal((await ok('GET','/api/pickup/orders?view=entry&offset=50',null,gate)).orders.length,0);
  await ok('POST',`/api/orders/${order.id}/warehouse/accept`,{},wh);
  assert.equal((await call('POST',`/api/orders/${order.id}/warehouse`,{items:[{itemId:order.items[0].id,deliveredKg:5}]},wh)).status,409,'new managed order cannot be finalized before entry');
  const person={name:'راننده مشتری',phone:'09121112244',vehicleType:'خودرو',carType:'تریلی یخچال',plate:'12ب34567'};
  // A separate process uses the new entry service while HTTP uses the old
  // cancellation endpoint. Only one may commit, regardless of lock order.
  const workerCode=`const s=require('./lib/store'),p=require('./lib/pickup-transaction-service');s.sql.init();s.reloadFromSql({skipRepair:true});process.send({ready:true});process.on('message',m=>{try{p.entry(m.id,m.person,{user:{id:'gate',roleCode:'gate'}});process.send({ok:true});}catch(e){process.send({ok:false,status:e.status});}process.disconnect();});`;
  const worker=spawn(process.execPath,['-e',workerCode],{cwd:path.join(__dirname,'..'),env:{...process.env,DATA_DIR:dir},stdio:['ignore','pipe','pipe','ipc']});
  try{
   await new Promise((resolve,reject)=>{worker.once('message',resolve);worker.once('exit',code=>reject(Error('pickup worker exited '+code)));});
   const newEntry=new Promise(resolve=>worker.once('message',resolve));worker.send({id:race.id,person});
   const [legacyResult,newResult]=await Promise.all([call('POST',`/api/orders/${race.id}/cancel-remote`,{reason:'انصراف',confirmedNoGoods:true},sales),newEntry]);
   assert.equal(Number(legacyResult.status===200)+Number(newResult.ok),1,JSON.stringify({legacyResult,newResult}));
   assert.equal(legacyResult.status===200?newResult.status:legacyResult.status,409);
  }finally{if(worker.exitCode===null)worker.kill();}
  assert.equal((await call('GET','/api/pickup/orders?q=مالک',null,wh)).status,403);
  const found=(await ok('GET','/api/pickup/orders?q=مالک',null,gate)).orders;assert(found.some(x=>x.id===order.id));assert(!JSON.stringify(found).includes('deposit'));assert(!JSON.stringify(found).includes('payment'));const searched=found.find(x=>x.id===order.id);assert.equal(searched.items.length,1);assert.equal(searched.items[0].requestedQty,5);assert.equal(searched.items[0].requestedUnit,'کیلوگرم');assert(searched.items[0].productName);assert(!JSON.stringify(searched).includes('unitPrice'));assert(!JSON.stringify(searched).includes('finalAmount'));
  assert.equal((await call('PUT',`/api/pickup/${order.id}/delivery-date`,{deliveryDate:day},gate)).status,403);
  const tomorrow=new Date(day+'T12:00');tomorrow.setDate(tomorrow.getDate()+1);const next=[tomorrow.getFullYear(),String(tomorrow.getMonth()+1).padStart(2,'0'),String(tomorrow.getDate()).padStart(2,'0')].join('-');
  await ok('PUT',`/api/pickup/${order.id}/delivery-date`,{deliveryDate:next},sales);assert.equal((await ok('GET',`/api/orders/${order.id}`,null,sales)).order.scheduledAt,order.scheduledAt);
  assert(!(await ok('GET','/api/pickup/orders?view=entry',null,gate)).orders.some(x=>x.id===order.id),'future pickup excluded');
  assert.equal((await call('POST',`/api/pickup/${order.id}/entry`,person,gate)).status,409,'gate entry is forbidden outside delivery date');
  await ok('PUT',`/api/pickup/${order.id}/delivery-date`,{deliveryDate:day},sales);
  const entryResponse=await ok('POST',`/api/pickup/${order.id}/entry`,person,gate);assert(!JSON.stringify(entryResponse).includes('deposit'));const entered=entryResponse.visit;assert.equal(entered.recipient.name,person.name);assert.notEqual(entered.status,'WAITING_SALES');
  assert(!(await ok('GET','/api/pickup/orders?view=entry',null,gate)).orders.some(x=>x.id===order.id),'open visit excluded');
  assert.equal((await ok('GET','/api/pickup/orders?view=entry&q='+encodeURIComponent(order.orderNo),null,gate)).total,0,'list search cannot include an open visit');
  assert.equal((await call('POST',`/api/pickup/${order.id}/entry`,person,gate)).status,409);
  assert.equal((await call('PUT',`/api/pickup/${order.id}/delivery-date`,{deliveryDate:day},sales)).status,409);
  assert.equal((await call('POST',`/api/orders/${order.id}/warehouse`,{items:[{itemId:order.items[0].id,deliveredKg:5}]},wh)).status,409);
  const result=await ok('POST',`/api/pickup/${order.id}/handover`,{physicalHandoverConfirmed:true,sealNumbers:['P-001','AB-02'],items:[{itemId:order.items[0].id,deliveredKg:5,note:'توضیح انبار ردیف'}]},wh);
  assert.equal(result.handover.document.items[0].warehouseNote,'توضیح انبار ردیف');assert.equal(result.handover.document.customerName,'مالک سفارش');assert.equal(result.handover.document.recipient.name,person.name);
  // A recipient is not the buyer; later the recipient can order under their own phone.
  const own=await ok('POST','/api/orders/remote',{name:person.name,phone:person.phone,deliveryMode:'PICKUP',scheduledTime:'00:00',deliveryDate:day,items:[{productId:'p01',requestedQty:1,requestedUnit:'کیلوگرم'}]},sales);
  assert.notEqual(own.order.customerId,order.customerId);
  assert.equal(own.order.customer.name,person.name);
  const recipientProfile=await ok('GET',`/api/customers/${own.order.customerId}`,null,sales);
  assert(!recipientProfile.orders.some(o=>o.id===order.id));
  assert.equal((await ok('GET',`/api/customers/${order.customerId}`,null,sales)).customer.name,'مالک سفارش');
  assert.equal((await call('POST','/api/orders/remote',{name:person.name,phone:'09121112233',deliveryMode:'PICKUP',scheduledTime:'00:00',deliveryDate:day,items:[{productId:'p01',requestedQty:1,requestedUnit:'کیلوگرم'}]},sales)).status,409);

  const active=(await ok('GET','/api/pickup/active',null,gate)).orders;assert.deepEqual(active.find(x=>x.id===order.id).sealNumbers,['P-001','AB-02']);assert(!JSON.stringify(active).includes('deposit'));
  const doc=(await ok('GET',`/api/warehouse/delivered/${order.id}`,null,wh)).order;assert.equal(doc.recipient.name,person.name);assert.equal(doc.customerName,'مالک سفارش');assert.equal(doc.items[0].warehouseNote,'توضیح انبار ردیف');
  await ok('PUT',`/api/customers/${order.customerId}`,{name:'نام ویرایش‌شده'},sales);
  const archived=(await ok('GET',`/api/warehouse/delivered/${order.id}`,null,wh)).order;assert.equal(archived.customerName,'مالک سفارش');assert.equal(archived.recipient.name,person.name);assert.equal(archived.warehouseDocumentNo,doc.warehouseDocumentNo);
  assert.equal((await call('POST',`/api/pickup/${order.id}/cancellation`,{reason:'انصراف',confirmedNoGoods:true},wh)).status,409);
  await ok('POST',`/api/orders/${order.id}/settle`,{items:[{itemId:order.items[0].id,unitPrice:100}]},sales);
  assert.equal((await call('POST',`/api/orders/${order.id}/exit`,{checkedItems:[order.items[0].id]},gate)).status,409);
  assert.equal((await call('POST',`/api/pickup/${order.id}/goods-exit`,{checkedItems:[order.items[0].id]},gate)).status,409);
  assert.equal((await ok('GET',`/api/gate/exit-page?id=${order.id}`,null,gate)).total,0);
  assert.equal((await ok('GET',`/api/pickup/active?id=${order.id}`,null,gate)).total,0);
  assert(!(await ok('GET','/api/notifications',null,gate)).notifications.some(n=>n.entityId===order.id&&n.type==='SETTLEMENT_DONE'));
  const ready=(await ok('GET',`/api/orders/${order.id}`,null,sales)).order;await ok('POST',`/api/orders/${order.id}/gate-release`,{expectedUpdatedAt:ready.updatedAt},sales);
  assert.equal((await ok('GET',`/api/gate/exit-page?id=${order.id}`,null,gate)).total,1);
  assert.equal((await ok('GET',`/api/pickup/active?id=${order.id}`,null,gate)).total,1);
  assert((await ok('GET','/api/notifications',null,gate)).notifications.some(n=>n.entityId===order.id&&n.type==='SETTLEMENT_DONE'));
  assert.equal((await call('POST',`/api/pickup/${order.id}/goods-exit`,{checkedItems:[]},gate)).status,400);
  // The existing release pauses during correction and resumes on review, with
  // corrected cargo shown at the gate while the signed handover is preserved.
  const invoice=(await ok('GET',`/api/orders/${order.id}`,null,sales)).order.payment;
  await ok('POST',`/api/sales/orders/${order.id}/invoices/${invoice.id}/warehouse-edit`,{reason:'اصلاح سند'},sales);
  assert.equal((await ok('GET',`/api/gate/exit-page?id=${order.id}`,null,gate)).total,0);
  await ok('PUT',`/api/warehouse/document-edits/${order.id}/${invoice.id}`,{items:[{itemId:order.items[0].id,productId:'p02',deliveredKg:6}]},wh);
  assert.equal((await call('POST',`/api/pickup/${order.id}/goods-exit`,{checkedItems:[order.items[0].id]},gate)).status,409);
  await ok('PUT',`/api/sales/orders/${order.id}/invoices/${invoice.id}`,{items:[{itemId:order.items[0].id,unitPrice:100}],settlementMethods:[{type:'CASH',amount:500}]},sales);
  const corrected=(await ok('GET',`/api/gate/exit-page?id=${order.id}`,null,gate)).rows[0].value;
  assert.equal(corrected.items[0].deliveredKg,6);assert.notEqual(corrected.items[0].productName,result.handover.document.items[0].productName);
  assert.equal((await ok('GET',`/api/orders/${order.id}`,null,sales)).order.pickupHandover.document.items[0].deliveredKg,5);
  await ok('POST',`/api/pickup/${order.id}/goods-exit`,{checkedItems:[order.items[0].id]},gate);
  assert.equal((await ok('GET',`/api/orders/${order.id}`,null,sales)).order.status,'EXITED');
  const owner={recipientIsBuyer:true,name:'مالک سفارش',phone:'09121112234',noVehicle:true};
  assert.equal((await call('POST',`/api/pickup/${other.id}/entry`,{...owner,name:'نام نادرست'},gate)).status,409);
  await ok('PUT',`/api/customers/${other.customerId}`,{name:'مالک تازه'},sales);
  assert.equal((await call('POST',`/api/pickup/${other.id}/entry`,owner,gate)).status,409,'stale buyer data must be refreshed');owner.name='مالک تازه';
  const secondEntry=await ok('POST',`/api/pickup/${other.id}/entry`,owner,gate);assert(!JSON.stringify(secondEntry).includes('deposit'));assert.equal(secondEntry.visit.recipient.name,owner.name);assert.equal(secondEntry.visit.recipient.phone,owner.phone);
  assert.equal((await ok('GET',`/api/orders/${other.id}`,null,sales)).order.customerId,other.customerId);
  assert.equal((await call('POST',`/api/pickup/${other.id}/cancellation-approval`,{},sales)).status,409);
  const cancellation=await ok('POST',`/api/pickup/${other.id}/cancellation`,{reason:'انصراف',confirmedNoGoods:true},wh);assert(!JSON.stringify(cancellation).includes('deposit'));
  assert.equal((await call('POST',`/api/orders/${other.id}/warehouse/accept`,{},wh)).status,409);
  assert.equal((await call('POST',`/api/pickup/${other.id}/cancellation-exit`,{},gate)).status,409);
  await ok('POST',`/api/pickup/${other.id}/cancellation-approval`,{},sales);await ok('POST',`/api/pickup/${other.id}/cancellation-exit`,{},gate);
  const final=(await ok('GET',`/api/orders/${other.id}`,null,sales)).order;assert.equal(final.status,'CANCELLED');assert.equal(final.deposit.status,'REFUND_REQUIRED');assert.equal(final.visit.exitReason,'CANCELLATION');
  assert.equal((await ok('GET',`/api/gate/incoming-pickups?id=${order.id}`,null,gate)).total,0);assert.equal((await ok('GET',`/api/gate/incoming-pickups?id=${other.id}`,null,gate)).total,0);
  // All eligible records remain reachable after the first page, and filtering
  // is applied before pagination rather than only to the displayed page.
  let last;for(let i=0;i<51;i++)last=await create('09121118888',false);
  const first=await ok('GET','/api/pickup/orders?view=entry',null,gate),second=await ok('GET','/api/pickup/orders?view=entry&offset=50',null,gate);
  assert(first.total>=51);assert.equal(first.orders.length,50);assert.equal(second.orders.length,first.total-50);assert(!first.orders.some(a=>second.orders.some(b=>a.id===b.id)));
  const exact=await ok('GET','/api/pickup/orders?view=entry&q='+encodeURIComponent(last.orderNo),null,gate);assert.equal(exact.total,1);assert.equal(exact.orders[0].id,last.id);
  const inFirst=await ok('GET','/api/gate/incoming-pickups?limit=10',null,gate),inSecond=await ok('GET',`/api/gate/incoming-pickups?limit=10&offset=10&revision=${inFirst.revision}`,null,gate);assert.equal(inFirst.orders.length,10);assert.equal(inSecond.orders.length,10);assert(!inFirst.orders.some(a=>inSecond.orders.some(b=>a.id===b.id)));const inSearch=await ok('GET','/api/gate/incoming-pickups?q='+encodeURIComponent(last.orderNo),null,gate);assert.equal(inSearch.total,1);assert.equal(inSearch.orders[0].id,last.id);await create('09121118888',false);assert.equal((await call('GET',`/api/gate/incoming-pickups?limit=10&offset=10&revision=${inFirst.revision}`,null,gate)).status,409);

 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
