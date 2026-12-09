'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('parallel additions are independently reviewed and keep completion guarded until every request is resolved',{timeout:90000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-parallel-add-api-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const call=async(method,url,body,cookie,key)=>{const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{}),...(key?{'idempotency-key':key}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,body:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const ok=async(...args)=>{const r=await call(...args);assert(r.status>=200&&r.status<300,JSON.stringify(r));return r.body;};
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;await ok('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin);
  for(const [username,roleCode,extra] of [['sales','sales',{}],['warehouse','warehouse',{}],['shop','store',{storeName:'فروشگاه',branchNo:3}],['other','store',{storeName:'دیگر',branchNo:4}]])await ok('POST','/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra},admin);
  const login=async username=>(await call('POST','/api/login',{username,password:'Changed!2345'})).cookie,sales=await login('sales'),wh=await login('warehouse'),shop=await login('shop'),other=await login('other');
  const line=n=>({productId:'p01',requestedQty:n,requestedUnit:'کیلوگرم'});
  for(const kind of ['PARTIAL','BULK']){
   const original=(await ok('POST','/api/store/orders',{storeOrderKind:kind,...(kind==='PARTIAL'?{storePurpose:'STOCK'}:{}),items:[line(5)]},shop)).order,id=original.id;
   await ok('POST',`/api/store/orders/${id}/quick-send`,{},sales);await ok('POST',`/api/orders/${id}/warehouse/accept`,{},wh);
   const add=`/api/store/orders/${id}/addition-requests`,review=`/api/sales/store-orders/${id}/additions/review`,accept=`/api/warehouse/store-orders/${id}/additions/review`;
   const [a,b]=await Promise.all([call('POST',add,{items:[line(2)]},shop),call('POST',add,{items:[line(3)]},shop)]);assert.equal(a.status,201);assert.equal(b.status,201);assert.notEqual(a.body.request.id,b.body.request.id);
   const c=await ok('POST',add,{items:[line(4)]},shop,'repeat-key-'+kind);const duplicate=await ok('POST',add,{items:[line(4)]},shop,'repeat-key-'+kind);assert.equal(c.request.id,duplicate.request.id);
   assert.equal((await call('POST',add,{items:[line(1)]},other)).status,404);
   await ok('POST',review,{requestId:b.body.request.id,decision:'APPROVE'},sales);await ok('POST',review,{requestId:a.body.request.id,decision:'APPROVE'},sales);
   assert.equal((await call('POST',accept,{requestId:c.request.id,decision:'APPROVE'},wh)).status,409);
   const before=(await ok('GET',`/api/store/orders/${id}`,null,shop)).order;assert.equal(before.items.length,1);assert.equal(before.items[0].requestedQty,5);assert.equal(before.storeAdditionRequests.length,3);
   await ok('POST',accept,{requestId:a.body.request.id,decision:'APPROVE'},wh);await ok('POST',accept,{requestId:b.body.request.id,decision:'APPROVE'},wh);
   const after=(await ok('GET',`/api/store/orders/${id}`,null,shop)).order;assert.equal(after.storeAdditionRequests.filter(x=>x.status==='ACCEPTED').length,2);assert.equal(after.storeAdditionRequests.find(x=>x.id===c.request.id).status,'PENDING_SALES');
   if(kind==='PARTIAL')assert.equal(after.items[0].requestedQty,10);else assert.deepEqual(after.items.map(x=>x.requestedQty).sort((a,b)=>a-b),[2,3,5]);
   assert.equal((await call('POST',accept,{requestId:a.body.request.id,decision:'APPROVE'},wh)).status,409);
   assert.equal((await call('POST',`/api/orders/${id}/store-run/send-run`,{run:1},wh)).status,409);
   await ok('POST',review,{requestId:c.request.id,decision:'REJECT'},sales);
   const final=(await ok('GET',`/api/store/orders/${id}`,null,shop)).order;assert.equal(final.storeAdditionRequests.find(x=>x.id===c.request.id).status,'REJECTED_SALES');assert.equal(final.items.length,kind==='PARTIAL'?1:3);
  }
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
