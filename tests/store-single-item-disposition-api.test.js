'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('تصمیم انبار برای یک قلم سرویس اول با حفظ تحویل و ارجاع موارد قفل‌شده به مدیر',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-disposition-')),base=`http://127.0.0.1:${port}`,pass='Changed!2345';
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${method} ${url}: ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
 for(const [username,roleCode,extra] of [['one-sales','sales',{}],['one-wh','warehouse',{}],['one-store','store',{storeName:'شعبه ۱ حمزه کلا'}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:pass,mustChangePassword:false,...extra},admin);
 const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('one-sales'),wh=await login('one-wh'),shop=await login('one-store');
 const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده',phone:'09121112233'},admin)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},admin)).vehicle;await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},admin);
 async function setup(secondQty=10){
  const o=(await ok('POST','/api/store/orders',{items:[{productId:'p01',requestedQty:10,requestedUnit:'کیلوگرم'},{productId:'p02',requestedQty:secondQty,requestedUnit:'کیلوگرم'}]},shop)).order,id=o.id;
  await ok('POST',`/api/store/orders/${id}/quick-send`,{},sales);await ok('POST',`/api/transport/plans/${id}/assign`,{run:1,driverId:driver.id,vehicleId:vehicle.id},admin);await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${id}/warehouse/start-preparing`,{},wh);
  await ok('POST',`/api/orders/${id}/store-run/weights`,{run:1,items:o.items.map((x,i)=>({itemId:x.id,deliveredKg:i===0?2:1}))},wh);await ok('POST',`/api/orders/${id}/store-run/send-run`,{run:1,physicalHandoverConfirmed:true},wh);
  await ok('POST',`/api/sales/store-transport/${id}/1/review`,{reviewConfirmed:true},sales);await ok('POST',`/api/gate/store-shipments/${id}/1/depart`,{departureConfirmed:true},admin);await ok('POST',`/api/store/orders/${id}/confirm-receipt`,{run:1},shop);return o;
 }
 async function makeRequest(o){
  const id=o.id,state=await ok('GET',`/api/sales/store-product-corrections/${id}/1`,null,sales),items=state.document.lines.map((x,i)=>({itemId:x.itemId,productId:i?'p02':'p03'}));
  const r=(await ok('POST',`/api/sales/store-product-correction-requests/${id}/1`,{revision:state.revision,expectedItems:state.document.lines,items,reason:'محصول اشتباه'},sales)).request;
  const entry=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id),target=entry.decisionTargets.find(x=>x.itemId===o.items[0].id),{productName,...expectedTarget}=target;
  return {r,items,expectedTarget};
 }
 const getOrder=async id=>(await ok('GET',`/api/orders/${id}`,null,sales)).order;
 for(const action of ['MOVE','OUT_OF_STOCK']){
  const o=await setup(),before=await getOrder(o.id),{r,items,expectedTarget}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`;
  const decision={itemId:o.items[0].id,action,scope:'REMAINDER'},body={items,itemDecision:decision,expectedTarget};
  assert.equal((await call('POST',url,body,sales)).status,403);assert.equal((await call('POST',url,{...body,expectedEditable:{...expectedTarget,r1Kg:99}},wh)).status,409);assert.equal((await call('POST',url,{...body,expectedTarget:{...expectedTarget,r1Kg:99}},wh)).status,409);assert.equal((await call('POST',url,{...body,itemDecision:{...decision,action:'BAD'}},wh)).status,400);
  assert.equal((await ok('POST',url,body,wh)).request.status,'PENDING_SALES_FINAL');assert.deepEqual((await getOrder(o.id)).items,before.items,'proposal must not mutate order');
  const result=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(result.request.status,'PENDING_RECEIPT');assert.equal(result.document.lines[0].productId,'p03');assert.equal(result.document.lines[0].deliveredKg,2);
  const saved=await getOrder(o.id),v=saved.storeRun.items.find(x=>x.itemId===o.items[0].id);assert.equal(v.fulfilledKg,0);assert.equal(v.r1Kg,2);assert.deepEqual(saved.transportHandovers,before.transportHandovers);assert.deepEqual(saved.items[1],before.items[1]);assert.deepEqual(saved.items[0].runR1,before.items[0].runR1);
  if(action==='MOVE'){assert(saved.items[0].movedToR2);await ok('POST',`/api/orders/${o.id}/store-run/weights`,{run:2,items:[{itemId:o.items[0].id,deliveredKg:4}]},wh);assert.equal((await getOrder(o.id)).storeRun.items[0].fulfilledKg,4);}else{assert(saved.items[0].shortageClosed);assert.equal(v.shortageKg,10);}
  await ok('POST',`/api/store/orders/${o.id}/weight-corrections/${r.id}/receipt`,{confirmed:true},shop);
 }
 // The selected row alone can be reweighed; another row's weight stays locked.
 {
  const o=await setup(),before=await getOrder(o.id),{r,items,expectedTarget}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,weighted=items.map((x,i)=>({...x,deliveredKg:i===0?2.75:1}));
  assert.equal((await call('POST',url,{items:weighted.map((x,i)=>({...x,deliveredKg:i===1?9:x.deliveredKg}))},wh)).status,400);
  await ok('POST',url,{items:weighted,itemDecision:{itemId:o.items[0].id,action:'MOVE',scope:'REMAINDER'},expectedTarget},wh);const result=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(result.document.lines[0].deliveredKg,2.75);assert.equal(result.document.lines[1].deliveredKg,1);assert.deepEqual((await getOrder(o.id)).transportHandovers,before.transportHandovers);
 }
 // Completion is also a proposal: only sales applies it, and only to the selected order item.
 {
  const o=await setup(),before=await getOrder(o.id),{r,items}=await makeRequest(o),entry=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id),{productName,...expectedTarget}=entry.decisionTargets.find(x=>x.itemId===o.items[1].id),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,body={items,itemDecision:{itemId:o.items[1].id,action:'COMPLETE',scope:'REMAINDER'},expectedTarget};
  assert.equal((await call('POST',url,{...body,itemDecision:{...body.itemDecision,scope:'WHOLE'}},wh)).status,400);
  await ok('POST',url,body,wh);assert.deepEqual((await getOrder(o.id)).items,before.items);
  await ok('POST',review,{decision:'REJECT',reason:'نیاز به بازبینی'},sales);assert.deepEqual((await getOrder(o.id)).items,before.items);
  const reopened=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id);assert.equal(reopened.itemDecision.action,'COMPLETE');
  await ok('POST',url,body,wh);assert.equal((await ok('POST',review,{decision:'APPROVE'},sales)).request.status,'PENDING_RECEIPT');
  const after=await getOrder(o.id);assert(after.items[1].runCompleted);assert.deepEqual(after.items[0],before.items[0]);assert.deepEqual(after.transportHandovers,before.transportHandovers);
 }
 // Completing the last open item closes the order only after final sales approval.
 {
  const o=await setup(1),before=await getOrder(o.id),{r,items,expectedTarget}=await makeRequest(o),unchanged=items.map((x,i)=>({...x,productId:i?'p02':'p01'})),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`;
  await ok('POST',url,{items:unchanged,itemDecision:{itemId:o.items[0].id,action:'COMPLETE',scope:'REMAINDER'},expectedTarget},wh);assert.equal((await getOrder(o.id)).status,'WAREHOUSE_PREPARING');assert.equal((await ok('POST',review,{decision:'APPROVE'},sales)).request.status,'PENDING_RECEIPT');const closed=await getOrder(o.id);assert.equal(closed.status,'CLOSED');assert(closed.items[0].runCompleted);assert.deepEqual(closed.transportHandovers,before.transportHandovers);
 }
 // Breakdown is validated server-side and preserved as a new document version.
 {
  const o=await setup(),before=await getOrder(o.id),{r,items}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,rows=items.map((x,i)=>({...x,deliveredKg:i?1:2.7,...(!i?{weighings:[{grossKg:4.5,basket18:1}]}:{})}));
  assert.equal((await call('POST',url,{items:rows.map((x,i)=>i?x:{...x,deliveredKg:3})},wh)).status,400);
  assert.equal((await call('POST',url,{items:rows.map((x,i)=>i?{...x,weighings:[{grossKg:1}]}:x)},wh)).status,400);
  await ok('POST',url,{items:rows},wh);assert.deepEqual((await getOrder(o.id)).items,before.items);
  const result=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(result.document.lines[0].deliveredKg,2.7);assert.equal(result.document.lines[0].weighings[0].netKg,2.7);assert.deepEqual((await getOrder(o.id)).transportHandovers,before.transportHandovers);
 }
 // An edited item's operational state changing after the warehouse proposal goes to the manager.
 {
  const o=await setup(),{r,items}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`;
  await ok('POST',url,{items},wh);await ok('POST',`/api/orders/${o.id}/store-run/move`,{itemId:o.items[0].id},wh);const before=await getOrder(o.id);
  assert.equal((await ok('POST',review,{decision:'APPROVE'},sales)).request.status,'PENDING_MANAGER');assert.deepEqual((await getOrder(o.id)).items,before.items);
 }
 // Closing the last unresolved shortage follows the normal warehouse close path.
 {
  const o=await setup(1),{r,items,expectedTarget}=await makeRequest(o);await ok('POST',`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,{items,itemDecision:{itemId:o.items[0].id,action:'OUT_OF_STOCK',scope:'WHOLE'},expectedTarget},wh);await ok('POST',`/api/sales/store-weight-corrections/${o.id}/${r.id}`,{decision:'APPROVE'},sales);
  const closed=await getOrder(o.id);assert.equal(closed.status,'CLOSED');assert.equal(closed.items[0].deliveredKg,0);assert.equal(closed.items[0].itemStatus,'OUT_OF_STOCK');assert.equal(closed.items[1].deliveredKg,1);await ok('POST',`/api/store/orders/${o.id}/weight-corrections/${r.id}/receipt`,{confirmed:true},shop);
 }
 // Concurrent warehouse decisions are never silently overwritten.
 {
  const o=await setup(),{r,items,expectedTarget}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,body={items,itemDecision:{itemId:o.items[0].id,action:'MOVE',scope:'REMAINDER'},expectedTarget};
  await ok('POST',url,body,wh);await ok('POST',`/api/orders/${o.id}/store-run/move`,{itemId:o.items[0].id},wh);const before=await getOrder(o.id);assert.equal((await ok('POST',`/api/sales/store-weight-corrections/${o.id}/${r.id}`,{decision:'APPROVE'},sales)).request.status,'PENDING_MANAGER');assert.deepEqual((await getOrder(o.id)).items,before.items);
 }
 // Entire row can be marked deferred without modifying the physical handover.
 {
  const o=await setup(),before=await getOrder(o.id),{r,items,expectedTarget}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,unchanged=items.map((x,i)=>({...x,productId:i?'p02':'p01'}));
  await ok('POST',url,{items:unchanged,itemDecision:{itemId:o.items[0].id,action:'MOVE',scope:'WHOLE'},expectedTarget},wh);
  const result=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(result.document.lines[0].deliveredKg,0);assert.equal(result.document.lines[0].deferred,true);assert.equal(result.document.lines[1].deliveredKg,1);assert.deepEqual((await getOrder(o.id)).transportHandovers,before.transportHandovers);
  assert.equal((await ok('GET',`/api/store/orders/${o.id}/document-correction-requests/1`,null,shop)).document.lines[0].deliveredKg,0);
 }
 // If the second service has been issued, nothing is rewritten; an admin must
 // record a manual review or rejection rather than reopening the order.
 {
  const o=await setup();await ok('POST',`/api/transport/plans/${o.id}/assign`,{run:2,driverId:driver.id,vehicleId:vehicle.id},admin);await ok('POST',`/api/orders/${o.id}/store-run/move`,{itemId:o.items[0].id},wh);await ok('POST',`/api/orders/${o.id}/store-run/weights`,{run:2,items:[{itemId:o.items[0].id,deliveredKg:3}]},wh);await ok('POST',`/api/orders/${o.id}/store-run/send-run`,{run:2,physicalHandoverConfirmed:true},wh);
  const before=await getOrder(o.id),{r,items,expectedTarget}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`;
  await ok('POST',url,{items,itemDecision:{itemId:o.items[0].id,action:'MOVE',scope:'WHOLE'},expectedTarget},wh);assert.equal((await ok('POST',review,{decision:'APPROVE'},sales)).request.status,'PENDING_MANAGER');const after=await getOrder(o.id);assert.deepEqual(after.items,before.items);assert.deepEqual(after.transportHandovers,before.transportHandovers);assert.deepEqual(after.storeDocumentCorrections,before.storeDocumentCorrections);
  const manager=`/api/admin/store-correction-manager-review/${o.id}/${r.id}`;assert.equal((await call('POST',manager,{decision:'REVIEWED',reason:'بررسی شد'},sales)).status,403);assert.equal((await ok('POST',manager,{decision:'REVIEWED',reason:'نیازمند رسیدگی دستی'},admin)).request.status,'MANUAL_REVIEWED');assert.deepEqual((await getOrder(o.id)).items,before.items);
 }
 // An order finalized after the warehouse proposal is never reopened.
 {
  const o=await setup(1),{r,items}=await makeRequest(o),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`;
  await ok('POST',url,{items},wh);await ok('POST',`/api/orders/${o.id}/store-run/complete`,{itemId:o.items[0].id},wh);const before=await getOrder(o.id);assert.equal(before.status,'CLOSED');assert.equal((await ok('POST',review,{decision:'APPROVE'},sales)).request.status,'PENDING_MANAGER');const after=await getOrder(o.id);assert.equal(after.status,'CLOSED');assert.deepEqual(after.items,before.items);assert.deepEqual(after.transportHandovers,before.transportHandovers);
 }
 // Issued second service also blocks product-only correction with no decision.
 {
  const o=await setup();await ok('POST',`/api/transport/plans/${o.id}/assign`,{run:2,driverId:driver.id,vehicleId:vehicle.id},admin);await ok('POST',`/api/orders/${o.id}/store-run/move`,{itemId:o.items[0].id},wh);await ok('POST',`/api/orders/${o.id}/store-run/weights`,{run:2,items:[{itemId:o.items[0].id,deliveredKg:3}]},wh);await ok('POST',`/api/orders/${o.id}/store-run/send-run`,{run:2,physicalHandoverConfirmed:true},wh);
  const {r,items}=await makeRequest(o);await ok('POST',`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,{items},wh);const before=await getOrder(o.id),result=await ok('POST',`/api/sales/store-weight-corrections/${o.id}/${r.id}`,{decision:'APPROVE'},sales);assert.equal(result.request.status,'PENDING_MANAGER');const after=await getOrder(o.id);assert.deepEqual(after.items,before.items);assert.deepEqual(after.transportHandovers,before.transportHandovers);assert.deepEqual(after.storeDocumentCorrections,before.storeDocumentCorrections);
 }
 assert.equal((await ok('GET','/api/admin/audit/verify',null,admin)).ok,true);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
