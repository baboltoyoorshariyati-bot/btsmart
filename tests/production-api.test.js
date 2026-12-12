'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('production role sees only warehouse-sent orders with a nonfinancial projection and cannot use other APIs',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-production-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const call=async(method,url,body,cookie)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,body:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(...args)=>{const r=await call(...args);assert(r.status>=200&&r.status<300,JSON.stringify(r));return r.body;};
  const login=async(username,password='Changed!2345')=>(await call('POST','/api/login',{username,password})).cookie;
  const admin=await login('admin','Initial!2345');await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
  for(const [username,roleCode,extra] of [['production','production',{}],['sales','sales',{}],['warehouse','warehouse',{}],['gate','gate',{}],['shop','store',{storeName:'شعبه آزمایش',branchNo:3}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra},admin);
  const production=await login('production'),sales=await login('sales'),wh=await login('warehouse'),gate=await login('gate'),shop=await login('shop');
  const line={productId:'p01',requestedQty:7,requestedUnit:'کیلوگرم'},body={items:[line]};
  const pending=(await ok('POST','/api/store/orders',body,shop)).order;
  const scheduled=(await ok('POST','/api/store/orders',body,shop)).order;
  await ok('POST',`/api/store/orders/${scheduled.id}/approve`,{scheduledAt:'2099-01-01T08:00'},sales);
  const cancelledFuture=(await ok('POST','/api/store/orders',body,shop)).order;
  await ok('POST',`/api/store/orders/${cancelledFuture.id}/approve`,{scheduledAt:'2099-01-01T08:00'},sales);await ok('POST',`/api/sales/store-orders/${cancelledFuture.id}/cancel`,{reason:'تست'},sales);
  const sent=(await ok('POST','/api/store/orders',body,shop)).order;await ok('POST',`/api/store/orders/${sent.id}/quick-send`,{},sales);
  const remote=(await ok('POST','/api/orders/remote',{items:[line,{productId:'p02',requestedQty:3,requestedUnit:'عدد'},{...line,requestedQty:1.5}],deliveryMode:'DELIVERY',dispatchPlace:'بابل',name:'مشتری نمونه',phone:'09121112234',immediate:true},sales)).order;
  const future=(await ok('POST','/api/orders/remote',{...body,deliveryMode:'DELIVERY',dispatchPlace:'بابل',name:'مشتری آینده',phone:'09121112235',scheduledDate:'2099-01-01',scheduledAt:'2099-01-01T08:00'},sales)).order;
  const remoteFutureCancelled=(await ok('POST','/api/orders/remote',{...body,deliveryMode:'DELIVERY',dispatchPlace:'بابل',name:'مشتری آینده لغوی',phone:'09121112238',scheduledDate:'2099-01-01',scheduledAt:'2099-01-01T08:00'},sales)).order;await ok('POST',`/api/orders/${remoteFutureCancelled.id}/cancel-remote`,{},sales);
  const visit=(await ok('POST','/api/visits',{name:'مشتری حضوری',phone:'09121112236',noVehicle:true},gate)).visit;
  const onsite=(await ok('POST','/api/orders',{...body,deliveryMode:'DELIVERY',dispatchPlace:'بابل',visitId:visit.id},sales)).order;
  const cancelled=(await ok('POST','/api/orders/remote',{...body,deliveryMode:'DELIVERY',dispatchPlace:'بابل',name:'مشتری لغوی',phone:'09121112237',immediate:true},sales)).order;await ok('POST',`/api/orders/${cancelled.id}/cancel-remote`,{confirmedNoGoods:true},sales);
  await ok('POST',`/api/orders/${remote.id}/return-sales`,{reason:'اصلاح'},wh);
  const list=await ok('GET','/api/production/orders',null,production),ids=list.orders.map(o=>o.id);
  for(const id of [sent.id,remote.id,onsite.id,cancelled.id])assert(ids.includes(id),id);
  for(const id of [pending.id,scheduled.id,cancelledFuture.id,future.id,remoteFutureCancelled.id])assert(!ids.includes(id),id);
  assert.equal(list.orders.find(o=>o.id===remote.id).status,'RETURNED');assert.equal(list.orders.find(o=>o.id===cancelled.id).status,'CANCELLED');
  assert.equal(list.orders.find(o=>o.id===cancelled.id).items[0].requestedQty,7);
  for(const o of list.orders){assert.deepEqual(Object.keys(o).sort(),['id','orderNo','orderType','storeOrderKind','storeName','customerName','createdAt','scheduledAt','status','items'].sort());for(const item of o.items)assert.deepEqual(Object.keys(item).sort(),['productName','requestedQty','requestedUnit'].sort());}
  assert.doesNotMatch(JSON.stringify(list),/payment|price|amount|deposit|invoice|phone|settlement|091211122/iu);
  assert.equal((await ok('GET','/api/production/orders?q='+encodeURIComponent('مشتری نمونه'),null,production)).orders[0].id,remote.id);
  assert.equal((await ok('GET','/api/production/orders?limit=1&offset=1',null,production)).orders.length,1);
  assert.equal((await call('GET','/api/production/orders?limit=101',null,production)).status,400);
  assert.equal((await call('GET','/api/production/orders?offset=1&revision=old',null,production)).status,409);
  assert.equal((await call('GET','/api/production/orders?offset=1&revision='+list.revision,null,production)).status,200);
  const stats=await ok('GET','/api/production/today-stats',null,production),warehouse=await ok('GET','/api/warehouse/today-stats',null,wh);
  assert.deepEqual(stats,{date:warehouse.date,totals:warehouse.totals,byProduct:warehouse.byProduct});
  assert.deepEqual([stats.totals.orders,stats.totals.items,stats.totals.products,stats.totals.pending,stats.totals.done],[3,5,2,2,1]);
  assert.deepEqual(stats.totals.units,{'کیلوگرم':22.5,'عدد':3});
  const p1=stats.byProduct.find(p=>p.productId==='p01');assert.deepEqual([p1.orders,p1.lines,p1.units['کیلوگرم']],[3,4,22.5]);
  assert.deepEqual(Object.keys(stats).sort(),['date','totals','byProduct'].sort());
  assert.deepEqual(Object.keys(p1).sort(),['productId','productName','quickCode','orders','lines','units'].sort());
  assert.doesNotMatch(JSON.stringify(stats),/payment|price|amount|deposit|invoice|phone|settlement|091211122/iu);
  assert.equal((await call('GET','/api/production/today-stats',null,sales)).status,403);
  assert.equal((await call('GET','/api/production/today-stats',null,admin)).status,200);
  assert.equal((await call('GET','/api/warehouse/today-stats',null,production)).status,403);

  for(const [method,url,body] of [['GET','/api/orders',null],['GET',`/api/orders/${sent.id}`,null],['GET','/api/prices',null],['GET','/api/products',null],['GET','/api/notifications',null],['GET','/api/workload',null],['GET','/api/unit-reports/sales/sources',null],['POST','/api/unit-reports/sales/query',{}],['POST',`/api/orders/${sent.id}/warehouse/accept`,{}],['POST','/api/notifications/read',{}],['POST','/api/orders/remote',{}],['GET','/api/admin/users',null]])assert.equal((await call(method,url,body,production)).status,403,method+' '+url);
  assert.equal((await call('GET','/api/production/orders',null,sales)).status,403);
  assert.equal((await call('GET','/api/production/orders',null,admin)).status,200);
  // Simulate the scheduled instant arriving without relying on wall-clock sleeps;
  // the normal scheduler/activation code must move both orders into the queue.
  const db=new (require('node:sqlite').DatabaseSync)(path.join(dir,'baboltoyoor.db'));
  try{for(const id of [scheduled.id,future.id])db.prepare("UPDATE orders SET payload=json_set(payload, '$.scheduledAt', '2000-01-01T08:00', '$.scheduledDate', '2000-01-01') WHERE id=?").run(id);}finally{db.close();}
  await ok('GET','/api/workload',null,admin);
  const activated=(await ok('GET','/api/production/orders',null,production)).orders;
  for(const id of [scheduled.id,future.id])assert.equal(activated.find(o=>o.id===id)?.status,'WAREHOUSE_PENDING');
  assert.equal((await ok('GET','/api/production/today-stats',null,production)).totals.orders,5);
  assert.equal((await call('GET','/api/me',null,production)).status,200);
  await ok('POST','/api/account/password',{currentPassword:'Changed!2345',newPassword:'Another!2345'},production);
  const forced=(await ok('POST','/api/admin/users',{username:'prod-forced',roleCode:'production',fullName:'تولید',position:'تست',password:'Changed!2345',mustChangePassword:true},admin)).user;
  const forcedCookie=await login('prod-forced');assert.equal((await call('GET','/api/production/orders',null,forcedCookie)).body.code,'PASSWORD_CHANGE_REQUIRED');
  await ok('POST','/api/account/password',{currentPassword:'Changed!2345',newPassword:'Updated!2345'},forcedCookie);
  assert.equal((await call('GET','/api/production/orders',null,forcedCookie)).status,200);
  await ok('PUT',`/api/admin/users/${forced.id}`,{roleCode:'sales'},admin);
  assert.equal((await call('GET','/api/production/orders',null,forcedCookie)).status,401);
  const changed=await login('prod-forced','Updated!2345');assert.equal((await call('GET','/api/production/orders',null,changed)).status,403);

 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
