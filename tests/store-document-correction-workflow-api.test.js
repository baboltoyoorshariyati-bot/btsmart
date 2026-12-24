'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('گردش مشترک اصلاح محصول و وزن: فروشگاه، فروش، انبار، فروش، فروشگاه', {timeout:90000},async()=>{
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
 const u=`/api/store/orders/${o.id}/document-correction-requests/1`,initial=await ok('GET',u,null,shop),original=initial.document.lines;
 const items=original.map((x,i)=>({itemId:x.itemId,productId:i===0?'p03':x.productId,deliveredKg:i===0?2.5:x.deliveredKg})),payload={revision:initial.revision,expectedItems:original,items,reason:'اشتباه محصول و وزن'};
 assert.equal((await call('GET',u,null,other)).status,404);assert.equal((await call('POST',u,payload,other)).status,404);
 assert.equal((await call('POST',u,{...payload,revision:99},shop)).status,409);assert.equal((await call('POST',u,{...payload,items:items.map(x=>({...x,deliveredKg:''}))},shop)).status,400);assert.equal((await call('POST',u,{...payload,items:items.map(x=>({...x,price:1}))},shop)).status,400);
 assert.equal((await call('POST',u,{...payload,items:original.map(x=>({itemId:x.itemId,productId:x.productId,deliveredKg:x.deliveredKg}))},shop)).status,400);
 const r=(await ok('POST',u,payload,shop)).request;assert.equal(r.status,'PENDING_SALES');assert.equal(r.kind,'DOCUMENT');
 const salesUrl=`/api/sales/store-weight-corrections/${o.id}/${r.id}`,warehouseUrl=`/api/warehouse/store-weight-corrections/${o.id}/${r.id}`,receipt=`/api/store/orders/${o.id}/weight-corrections/${r.id}/receipt`;
 assert.equal((await call('POST',receipt,{confirmed:true},shop)).status,409);assert.equal((await call('POST',warehouseUrl,{items},wh)).status,409);assert.equal((await call('POST',salesUrl,{decision:'APPROVE'},shop)).status,403);
 assert.deepEqual((await ok('GET',u,null,shop)).document.lines,original);
 assert.equal((await ok('POST',salesUrl,{decision:'APPROVE'},sales)).request.status,'PENDING_WAREHOUSE');assert.equal((await call('POST',receipt,{confirmed:true},shop)).status,409);
 assert.deepEqual((await ok('GET',u,null,shop)).document.lines,original);assert((await ok('GET','/api/warehouse/store-weight-corrections',null,wh)).requests.some(x=>x.id===r.id));
 assert.equal((await call('POST',warehouseUrl,{items:items.map((x,i)=>i?x:{...x,weighings:[{grossKg:100,basket18:1}]})},wh)).status,400);
 const corrected=items.map((x,i)=>({...x,...(i===0?{productId:'p04',deliveredKg:2.75,weighings:[{grossKg:3.75,rackKg:1}]}:{})}));
 assert.equal((await ok('POST',warehouseUrl,{items:corrected},wh)).request.status,'PENDING_SALES_FINAL');assert.equal((await call('POST',receipt,{confirmed:true},shop)).status,409);
 assert.deepEqual((await ok('GET',u,null,shop)).document.lines,original,'warehouse draft is not a published document');
 assert.equal((await call('GET',`/api/sales/store-documents/${o.id}/1`,null,sales)).status,409);
 assert.equal((await call('POST',salesUrl,{decision:'REJECT'},sales)).status,400);
 assert.equal((await ok('POST',salesUrl,{decision:'REJECT',reason:'کنترل مجدد'},sales)).request.status,'PENDING_WAREHOUSE');assert.equal((await call('POST',receipt,{confirmed:true},shop)).status,409);
 assert.equal((await ok('POST',warehouseUrl,{items:corrected},wh)).request.status,'PENDING_SALES_FINAL');
 assert((await ok('GET','/api/sales/store-weight-corrections',null,sales)).requests.some(x=>x.id===r.id&&x.status==='PENDING_SALES_FINAL'));
 assert.equal((await call('POST',salesUrl,{decision:'APPROVE',items:items.map(x=>({...x,deliveredKg:9}))},sales)).status,400,'sales cannot alter warehouse values at final review');
 const result=await ok('POST',salesUrl,{decision:'APPROVE'},sales);assert.equal(result.request.status,'PENDING_RECEIPT');assert.equal(result.document.lines[0].productId,'p04');assert.equal(result.document.lines[0].deliveredKg,2.75);assert.equal(result.document.lines[0].weighings[0].rackKg,1);assert.equal((await call('POST',u,{...payload,revision:1,expectedItems:result.document.lines,items:result.document.lines.map(x=>({itemId:x.itemId,productId:x.productId,deliveredKg:Number(x.deliveredKg)+1}))},shop)).status,409);
 const after=(await ok('GET',`/api/orders/${o.id}`,null,sales)).order;assert.deepEqual(after.transportHandovers,before.transportHandovers);assert.deepEqual(after.transportStoreTrips,before.transportStoreTrips);assert.deepEqual(after.payments,before.payments);assert.deepEqual(after.items,before.items);
 assert.equal((await call('POST',salesUrl,{decision:'APPROVE'},sales)).status,409);assert.equal((await call('POST',receipt,{confirmed:true},other)).status,404);
 assert.equal((await ok('POST',receipt,{confirmed:true},shop)).request.status,'COMPLETED');
 // The same form/API also supports product-only and weight-only requests.
 for(const type of ['product','weight']){
  const current=await ok('GET',u,null,shop),proposal=current.document.lines.map(x=>({itemId:x.itemId,productId:type==='product'?'p02':x.productId,deliveredKg:type==='weight'?Number(x.deliveredKg)+0.25:x.deliveredKg}));
  const next=(await ok('POST',u,{revision:current.revision,expectedItems:current.document.lines,items:proposal,reason:'اصلاح '+type},shop)).request,review=`/api/sales/store-weight-corrections/${o.id}/${next.id}`,edit=`/api/warehouse/store-weight-corrections/${o.id}/${next.id}`,confirmReceipt=`/api/store/orders/${o.id}/weight-corrections/${next.id}/receipt`;
  assert.equal((await call('POST',confirmReceipt,{confirmed:true},shop)).status,409);await ok('POST',review,{decision:'APPROVE'},sales);await ok('POST',edit,{items:proposal},wh);assert.equal((await call('POST',confirmReceipt,{confirmed:true},shop)).status,409);await ok('POST',review,{decision:'APPROVE'},sales);await ok('POST',confirmReceipt,{confirmed:true},shop);
 }
 // Sales can request correction of exactly one problematic row; warehouse
 // must not change any other row or its weight.
 const salesProduct=`/api/sales/store-product-correction-requests/${o.id}/1`,state=await ok('GET',`/api/sales/store-product-corrections/${o.id}/1`,null,sales),old=state.document.lines;
 const one=old.map((x,i)=>({itemId:x.itemId,productId:i===0?'p03':x.productId})),both=old.map((x,i)=>({itemId:x.itemId,productId:i===0?'p03':'p04'})),requestBody={revision:state.revision,expectedItems:old,items:one,reason:'فقط یک ردیف اشتباه است'};
 assert.equal((await call('POST',salesProduct,{...requestBody,items:both},sales)).status,400);
 const single=(await ok('POST',salesProduct,requestBody,sales)).request;assert.equal(single.editableItemId,old[0].itemId);
 const singleWarehouse=`/api/warehouse/store-weight-corrections/${o.id}/${single.id}`,singleReview=`/api/sales/store-weight-corrections/${o.id}/${single.id}`;
 assert.equal((await call('POST',singleWarehouse,{items:both},wh)).status,400);
 assert.equal((await ok('POST',singleWarehouse,{items:one},wh)).request.status,'PENDING_SALES_FINAL');
 const published=(await ok('POST',singleReview,{decision:'APPROVE'},sales)).document.lines;assert.equal(published[0].productId,'p03');assert.equal(published[0].deliveredKg,old[0].deliveredKg);assert.deepEqual(published[1],old[1]);
 await ok('POST',`/api/store/orders/${o.id}/weight-corrections/${single.id}/receipt`,{confirmed:true},shop);
 const secondState=await ok('GET',`/api/sales/store-product-corrections/${o.id}/1`,null,sales),secondLines=secondState.document.lines,secondItems=secondLines.map((x,i)=>({itemId:x.itemId,productId:i===1?'p04':x.productId}));
 const secondRequest=(await ok('POST',salesProduct,{revision:secondState.revision,expectedItems:secondLines,items:secondItems,reason:'ردیف دوم'},sales)).request;assert.equal(secondRequest.editableItemId,secondLines[1].itemId);
 const alteredFirst=secondItems.map((x,i)=>({...x,productId:i===0?'p01':x.productId}));assert.equal((await call('POST',`/api/warehouse/store-weight-corrections/${o.id}/${secondRequest.id}`,{items:alteredFirst},wh)).status,400);
 await ok('POST',`/api/warehouse/store-weight-corrections/${o.id}/${secondRequest.id}`,{items:secondItems},wh);const secondFinal=(await ok('POST',`/api/sales/store-weight-corrections/${o.id}/${secondRequest.id}`,{decision:'APPROVE'},sales)).document.lines;assert.deepEqual(secondFinal[0],secondLines[0]);assert.equal(secondFinal[1].productId,'p04');assert.equal(secondFinal[1].deliveredKg,secondLines[1].deliveredKg);await ok('POST',`/api/store/orders/${o.id}/weight-corrections/${secondRequest.id}/receipt`,{confirmed:true},shop);
 assert.equal((await ok('GET','/api/admin/audit/verify',null,admin)).ok,true);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
