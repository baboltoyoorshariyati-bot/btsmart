'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('رد اتمیک ردیف بدون مقدار در ثبت، ویرایش و افزودن سفارش', {timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-quantity-api-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${url} ${r.status} ${JSON.stringify(r.data)}`);return r.data;};
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
  await ok('POST','/api/admin/users',{username:'qty-store',roleCode:'store',fullName:'فروشگاه',position:'فروشگاه',password:'Changed!2345',mustChangePassword:false,storeName:'فروشگاه'},admin);
  const shop=(await call('POST','/api/login',{username:'qty-store',password:'Changed!2345'})).cookie;
  const line=(productId,requestedQty)=>({productId,requestedQty,requestedUnit:'عدد'}),valid=[line('p01',2),line('p02',3)],bad=[line('p01',2),line('p02','')];
  const visit=(await ok('POST','/api/visits',{name:'مشتری',phone:'09121112233',noVehicle:true},admin)).visit;
  for(const qty of ['',null,0,'3abc'])assert.equal((await call('POST','/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',items:[valid[0],line('p02',qty)]},admin)).status,400);
  const onsite=(await ok('POST','/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',items:valid},admin)).order;assert.equal(onsite.items.length,2);
  const remote={name:'دوم',phone:'09121112234',deliveryMode:'PICKUP',deliveryDate:new Date().toISOString().slice(0,10),scheduledTime:'00:00',items:bad};assert.equal((await call('POST','/api/orders/remote',remote,admin)).status,400);
  const customerAdd=`/api/sales/customer-orders/${onsite.id}/additions`;assert.equal((await call('POST',customerAdd,{items:bad},admin)).status,400);let check=(await ok('GET',`/api/orders/${onsite.id}`,null,admin)).order;assert.equal((check.customerAdditionRequests||[]).length,0);assert.equal(check.items.length,2);const ca=await ok('POST',customerAdd,{items:valid},admin);assert.equal(ca.request.items.length,2);
  assert.equal((await call('POST','/api/store/orders',{storeOrderKind:'BULK',items:bad},shop)).status,400);
  const store=(await ok('POST','/api/store/orders',{storeOrderKind:'BULK',items:valid},shop)).order;
  for(const url of [`/api/store/orders/${store.id}`,`/api/store/orders/${store.id}/sales-edit`]){assert.equal((await call('PUT',url,{items:bad,notes:'نباید ذخیره شود'},url.endsWith('sales-edit')?admin:shop)).status,400);check=(await ok('GET',`/api/store/orders/${store.id}`,null,shop)).order;assert.deepEqual(check.items.filter(x=>x.itemStatus!=='CANCELLED').map(x=>x.requestedQty),[2,3]);assert.notEqual(check.notes,'نباید ذخیره شود');}
  await ok('POST',`/api/store/orders/${store.id}/quick-send`,{},admin);
  const add=`/api/store/orders/${store.id}/addition-requests`;assert.equal((await call('POST',add,{items:bad},shop)).status,400);check=(await ok('GET',`/api/store/orders/${store.id}`,null,shop)).order;assert.equal((check.storeAdditionRequests||[]).length,0);const sa=await ok('POST',add,{items:valid},shop);assert.equal(sa.request.items.length,2);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
