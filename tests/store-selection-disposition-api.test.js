'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('تصمیم قلم محدود به ردیف انتخابی و بررسی تعارض',{timeout:90000},async()=>{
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
 const getOrder=async id=>(await ok('GET',`/api/orders/${id}`,null,sales)).order;
 async function request(o,ids){const url=`/api/sales/store-document-selection/${o.id}/1`,state=await ok('GET',url,null,sales);return (await ok('POST',url,{revision:state.revision,expectedItems:state.document.lines,selection:ids.map(id=>({itemId:id})),reason:'اصلاح ردیف'},sales)).request;}
 {
  const o=await setup(),before=await getOrder(o.id),r=await request(o,[o.items[0].id]),entry=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`;
  assert.deepEqual(entry.decisionTargets.map(x=>x.itemId),[o.items[0].id]);const {productName,...expectedTarget}=entry.decisionTargets[0],items=[{itemId:o.items[0].id,deliveredKg:2.25}];
  assert.equal((await call('POST',url,{items,itemDecision:{itemId:o.items[1].id,action:'MOVE',scope:'REMAINDER'},expectedTarget},wh)).status,400);
  assert.equal((await call('POST',url,{items,itemDecision:{itemId:o.items[0].id,action:'MOVE',scope:'REMAINDER'},expectedTarget:{...expectedTarget,r1Kg:99}},wh)).status,409);
  await ok('POST',url,{items,itemDecision:{itemId:o.items[0].id,action:'MOVE',scope:'REMAINDER'},expectedTarget},wh);assert.deepEqual((await getOrder(o.id)).items,before.items);
  const result=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(result.request.status,'PENDING_RECEIPT');assert.equal(result.document.lines[0].deliveredKg,2.25);assert.equal(result.document.lines[1].deliveredKg,1);
  const after=await getOrder(o.id);assert(after.items[0].movedToR2);assert.deepEqual(after.items[1],before.items[1]);assert.deepEqual(after.transportHandovers,before.transportHandovers);
 }
 {
  const o=await setup(),r=await request(o,[o.items[0].id,o.items[1].id]),entry=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,target=entry.decisionTargets.find(x=>x.itemId===o.items[1].id),{productName,...expectedTarget}=target;
  await ok('POST',url,{items:entry.originalItems.map(x=>({itemId:x.itemId,deliveredKg:x.deliveredKg})),itemDecision:{itemId:o.items[1].id,action:'COMPLETE',scope:'REMAINDER'},expectedTarget},wh);
  await ok('POST',`/api/orders/${o.id}/store-run/move`,{itemId:o.items[1].id},wh);const before=await getOrder(o.id);assert.equal((await ok('POST',review,{decision:'APPROVE'},sales)).request.status,'PENDING_MANAGER');assert.deepEqual((await getOrder(o.id)).items,before.items);
 }
 {
  const o=await setup(),before=await getOrder(o.id),r=await request(o,[o.items[0].id]),entry=(await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.find(x=>x.id===r.id),url=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,review=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,target=entry.decisionTargets[0],{productName,...expectedTarget}=target;
  await ok('POST',url,{items:[{itemId:o.items[0].id,deliveredKg:2}],itemDecision:{itemId:o.items[0].id,action:'MOVE',scope:'WHOLE'},expectedTarget},wh);
  const result=await ok('POST',review,{decision:'APPROVE'},sales);assert.equal(result.document.lines[0].deliveredKg,0);assert.equal(result.document.lines[0].deferred,true);assert.equal(result.document.lines[1].deliveredKg,1);assert.deepEqual((await getOrder(o.id)).transportHandovers,before.transportHandovers);
 }
 {
  const o=await setup();await ok('POST',`/api/transport/plans/${o.id}/assign`,{run:2,driverId:driver.id,vehicleId:vehicle.id},admin);await ok('POST',`/api/orders/${o.id}/store-run/move`,{itemId:o.items[0].id},wh);await ok('POST',`/api/orders/${o.id}/store-run/weights`,{run:2,items:[{itemId:o.items[0].id,deliveredKg:3}]},wh);await ok('POST',`/api/orders/${o.id}/store-run/send-run`,{run:2,physicalHandoverConfirmed:true},wh);
  const state=await ok('GET',`/api/sales/store-document-selection/${o.id}/1`,null,sales),r=(await ok('POST',`/api/sales/store-document-selection/${o.id}/1`,{revision:state.revision,expectedItems:state.document.lines,selection:[{itemId:o.items[0].id,productId:'p03'}],reason:'اصلاح محصول'},sales)).request;
  await ok('POST',`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,{items:[{itemId:o.items[0].id,deliveredKg:2}]},wh);const before=await getOrder(o.id),doc2=(await ok('GET',`/api/warehouse/store-documents/${o.id}/2`,null,wh)).document,result=await ok('POST',`/api/sales/store-weight-corrections/${o.id}/${r.id}`,{decision:'APPROVE'},sales);assert.equal(result.request.status,'PENDING_RECEIPT');assert.equal(result.document.lines[0].productId,'p03');const after=await getOrder(o.id);assert.deepEqual(after.items,before.items);assert.deepEqual(after.transportHandovers,before.transportHandovers);assert.deepEqual(after.transportStoreTrips,before.transportStoreTrips);assert.deepEqual((await ok('GET',`/api/warehouse/store-documents/${o.id}/2`,null,wh)).document,doc2);
 }
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
