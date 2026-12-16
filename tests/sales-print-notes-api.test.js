'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('ذخیره اتمی، دسترسی، تعارض و پایداری توضیحات فاکتور پس از راه‌اندازی مجدد',{timeout:60000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-print-notes-')),base=`http://127.0.0.1:${port}`;let proc,stderr='';
 const start=async()=>{stderr='';proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});proc.stderr.on('data',d=>stderr+=d);await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('startup '+stderr)),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(timer);resolve();}});proc.once('exit',c=>{clearTimeout(timer);reject(Error('server exit '+c+' '+stderr));});});};
 const stop=async()=>{if(proc&&proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}};
 const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body!==undefined?{'content-type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});const text=await r.text();let json;try{json=JSON.parse(text);}catch{json={text};}return {status:r.status,json,cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
 const ok=async(method,url,body,cookie)=>{const r=await call(method,url,body,cookie);assert(r.status>=200&&r.status<300,`${url}: ${r.status} ${JSON.stringify(r.json)}`);return r.json;};
 try{
  await start();const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
  for(const [username,roleCode] of [['sales','sales'],['warehouse','warehouse'],['gate','gate']])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'آزمون',password:'Changed!2345',mustChangePassword:false},admin);
  const login=async user=>(await call('POST','/api/login',{username:user,password:'Changed!2345'})).cookie;let sales=await login('sales'),wh=await login('warehouse'),gate=await login('gate');
  const visit=(await ok('POST','/api/visits',{name:'مشتری',phone:'09121112233',noVehicle:true},admin)).visit;
  const order=(await ok('POST','/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',notes:'یادداشت سفارش',items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم',description:'توضیح سفارش'}]},sales)).order;
  const url=`/api/sales/orders/${order.id}/print-notes/invoice`;
  await ok('POST',`/api/orders/${order.id}/warehouse/accept`,{},wh);
  await ok('POST',`/api/orders/${order.id}/warehouse`,{physicalHandoverConfirmed:true,documentNote:'یادداشت انبار',items:[{itemId:order.items[0].id,deliveredKg:2,note:'توضیح انبار'}]},wh);
  const whDoc=(await ok('GET',`/api/warehouse/delivered/${order.id}`,undefined,wh)).order;assert.equal(whDoc.items[0].warehouseNote,'توضیح انبار');assert.equal(whDoc.items[0].description,'توضیح سفارش');
  assert.equal((await call('PUT',url,{expectedRevision:0,settings:{sales:true}},sales)).status,409);
  assert.equal((await call('GET',url,undefined,wh)).status,403);assert.equal((await call('GET',url,undefined,gate)).status,403);
  const invalid={items:[{itemId:order.items[0].id,unitPrice:1000}],settlementMethods:[{type:'CASH',amount:2000}],printNotes:{order:true,warehouse:true,sales:true,salesText:'x'.repeat(1001)}};
  assert.equal((await call('POST',`/api/orders/${order.id}/settle`,invalid,sales)).status,400);assert.equal((await ok('GET',`/api/orders/${order.id}`,undefined,sales)).order.payment??null,null);
  const created=await ok('POST',`/api/orders/${order.id}/settle`,{...invalid,printNotes:{order:true,warehouse:true,sales:true,rows:false,noPrice:true,salesText:'متن فروش'}},sales);assert.equal(created.order.payment.totalAmount,2000);assert(!Object.hasOwn(created.order,'salesPrintDocuments'));
  const first=(await ok('GET',url,undefined,sales)).printNotes;assert.equal(first.revision,1);assert.equal(first.settings.rows,false);assert.equal(first.settings.noPrice,true);assert.equal(first.snapshot.orderText,'یادداشت سفارش');assert.equal(first.snapshot.warehouseText,'یادداشت انبار');assert.equal(first.snapshot.rows[0].orderText,'توضیح سفارش');assert.equal(first.snapshot.rows[0].warehouseText,'توضیح انبار');
  await stop();await start();sales=await login('sales');wh=await login('warehouse');gate=await login('gate');assert.deepEqual((await ok('GET',url,undefined,sales)).printNotes,first);
  const race=await Promise.all([false,true].map(salesFlag=>call('PUT',url,{expectedRevision:1,settings:{sales:salesFlag}},sales)));assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
  const current=(await ok('GET',url,undefined,sales)).printNotes;assert.equal(current.revision,2);assert.equal(current.settings.salesText,'متن فروش');assert.equal(current.settings.rows,false);assert.equal(current.settings.noPrice,true);
  assert.equal((await call('PUT',url,{expectedRevision:2,settings:{order:'yes'}},sales)).status,400);assert.deepEqual((await ok('GET',url,undefined,sales)).printNotes,current);
  assert.equal((await call('PUT',url,{expectedRevision:2,settings:{rows:'false'}},sales)).status,400);
  assert.equal((await call('PUT',url,{expectedRevision:2,settings:{noPrice:'true'}},sales)).status,400);
  const enabled=(await ok('PUT',url,{expectedRevision:2,settings:{rows:true}},sales)).printNotes;assert.equal(enabled.settings.rows,true);assert.deepEqual(enabled.snapshot,current.snapshot);
  await stop();await start();sales=await login('sales');wh=await login('warehouse');gate=await login('gate');
  assert.deepEqual((await ok('GET',url,undefined,sales)).printNotes,enabled);assert.equal((await call('PUT',url,{expectedRevision:3,settings:{sales:true}},wh)).status,403);assert.equal((await call('GET',url,undefined,gate)).status,403);
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
});
