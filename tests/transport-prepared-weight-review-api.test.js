'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('issued unpaid transport invoice waits for sales review without making a payment',{timeout:90000},async()=>{
 const port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'prepared-weight-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345',BT_EXPERIMENTAL_TRANSPORT_WORKFLOW:'1'},stdio:['ignore','pipe','pipe']});
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie,status=200)=>{const r=await call(method,url,body,cookie);assert.equal(r.status,status,`${method} ${url} ${JSON.stringify(r.body)}`);return r.body;};
 try{
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(timer);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie,pass='Changed!2345';await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:pass},admin);
 for(const [username,roleCode] of [['sales1','sales'],['ware1','warehouse'],['trans1','dispatch'],['gate1','gate']])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'test',password:pass,mustChangePassword:false},admin,201);
 const login=async username=>(await call('POST','/api/login',{username,password:pass})).cookie,sales=await login('sales1'),wh=await login('ware1'),tr=await login('trans1'),gate=await login('gate1');
 const driver=(await ok('POST','/api/transport/drivers',{fullName:'راننده',phone:'09121112233'},tr,201)).driver,vehicle=(await ok('POST','/api/transport/vehicles',{vehicleType:'وانت',plate:'12ب34567'},tr,201)).vehicle;
 await ok('PUT',`/api/transport/drivers/${driver.id}/resources`,{vehicleId:vehicle.id,paymentDeviceId:''},tr);
 const now=new Date(),day=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 const order=(await ok('POST','/api/orders/remote',{name:'مشتری آزمایش',phone:'09121112234',dispatchPlace:'بابل',scheduledDate:day,scheduledAt:day+'T00:00',transportWorkflow:true,deliveryMode:'DELIVERY',items:[{productId:'p01',requestedQty:4,requestedUnit:'کیلوگرم'}]},sales,201)).order,id=order.id,item=order.items[0].id;
 await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);await ok('POST',`/api/orders/${id}/warehouse`,{items:[{itemId:item,deliveredKg:2}]},wh);await ok('POST',`/api/transport/plans/${id}/assign`,{driverId:driver.id,vehicleId:vehicle.id},tr);
 const doc=(await ok('GET',`/api/warehouse/delivered/${id}`,null,wh)).order;await ok('POST',`/api/warehouse/transport-handovers/${id}`,{signedPaperConfirmed:true,handoverToken:doc.handoverToken},wh);
 await ok('POST',`/api/sales/transport-invoices/${id}`,{items:[{itemId:item,unitPrice:1000}],discountAmount:100,additionsAmount:0},sales,201);
 await ok('POST',`/api/gate/transport-shipments/${id}/depart`,{departureConfirmed:true},gate);
 const before=(await ok('GET',`/api/orders/${id}`,null,sales)).order, invoice=before.transportInvoice;
 const url=`/api/sales/orders/${id}/invoices/transport-prepared/warehouse-edit`;await ok('POST',url,{reason:'اشتباه وزن'},sales);
 assert.equal((await call('POST',`/api/sales/transport-invoices/${id}/close`,{settlementMethods:[]},sales)).status,409);
 const whUrl=`/api/warehouse/document-edits/${id}/transport-prepared`;const edit=await ok('GET',whUrl,null,wh);assert.equal(edit.weightOnly,true);
 assert.equal((await call('PUT',whUrl,{items:[{itemId:item,productId:'p02',deliveredKg:3}]},wh)).status,409);
 await ok('PUT',whUrl,{items:[{itemId:item,productId:'p01',deliveredKg:3}]},wh);
 const interim=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.deepEqual(interim.transportInvoice,invoice);assert.deepEqual(interim.transportHandovers,before.transportHandovers);assert.equal(interim.payments.length,0);assert.equal((await ok('GET',`/api/warehouse/delivered/${id}`,null,wh)).order.items[0].deliveredKg,3);
 assert.equal((await call('POST',`/api/sales/transport-invoices/${id}/close`,{settlementMethods:[]},sales)).status,409);
 const info=await ok('GET',`/api/sales/orders/${id}/invoices/transport-prepared/edit`,null,sales);assert.equal(info.lines[0].deliveredKg,3);assert.equal(info.edit.status,'PENDING_SALES_REVIEW');
 assert.equal((await call('POST',`/api/sales/orders/${id}/transport-weight-review`,{editId:info.edit.id,confirmed:true},wh)).status,403);
 assert.equal((await call('POST',`/api/sales/orders/${id}/transport-weight-review`,{editId:'stale',confirmed:true},sales)).status,409);
 await ok('POST',`/api/sales/orders/${id}/transport-weight-review`,{editId:info.edit.id,confirmed:true},sales);
 const after=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(after.transportInvoice.totalAmount,2900);assert.equal(after.payments.length,0);assert.deepEqual(after.transportDeparture,before.transportDeparture);assert.equal(after.documentEdits.at(-1).invoiceBefore.totalAmount,1900);
 await ok('POST',`/api/sales/transport-invoices/${id}/close`,{settlementMethods:[{type:'CASH',amount:2900}]},sales);const closed=(await ok('GET',`/api/orders/${id}`,null,sales)).order;assert.equal(closed.payment.totalAmount,2900);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
