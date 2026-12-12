'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('settlement API is restricted and returns only a page of enriched records',{timeout:60000},async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-settlement-page-')),cwd=path.join(__dirname,'..'),env={...process.env,DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345',PORT:String(port),HOST:'127.0.0.1'};
 const seed=spawnSync(process.execPath,['-e',`const s=require('./lib/store');s.init();const d=s.get();d.customers.push({id:'buyer',name:'خریدار',phone:'09121112222'});for(let i=0;i<23;i++)d.orders.push({id:'o'+i,orderNo:'R'+i,orderType:'REMOTE',customerId:'buyer',status:'SETTLEMENT_PENDING',createdAt:new Date().toISOString()});s.save();`],{cwd,env,encoding:'utf8'});assert.equal(seed.status,0,seed.stderr);
 const proc=spawn(process.execPath,['server.js'],{cwd,env,stdio:['ignore','pipe','pipe']}),base=`http://127.0.0.1:${port}`;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  async function call(method,url,body,cookie=''){const r=await fetch(base+url,{method,headers:{...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};}
  assert.equal((await call('GET','/api/sales/settlement')).status,401);
  const admin=(await call('POST','/api/login',{username:'admin',password:'Initial!2345'})).cookie;
  assert.equal((await call('POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'},admin)).status,200);
  for(const role of ['sales','warehouse'])assert.equal((await call('POST','/api/admin/users',{username:'page-'+role,roleCode:role,fullName:role,position:'تست',password:'Changed!2345',mustChangePassword:false},admin)).status,201);
  const sales=(await call('POST','/api/login',{username:'page-sales',password:'Changed!2345'})).cookie,warehouse=(await call('POST','/api/login',{username:'page-warehouse',password:'Changed!2345'})).cookie;
  assert.equal((await call('GET','/api/sales/settlement',null,warehouse)).status,403);
  const first=await call('GET','/api/sales/settlement?limit=200',null,sales),second=await call('GET','/api/sales/settlement?offset=10',null,sales),third=await call('GET','/api/sales/settlement?offset=20',null,sales);
  assert.equal(first.status,200);assert.equal(first.data.total,23);assert.deepEqual([first.data.records.length,second.data.records.length,third.data.records.length],[10,10,3]);
  const batch=await call('GET','/api/sales/settlement?limit=200&refreshBatch=1',null,sales);assert.equal(batch.data.limit,50);assert.equal(batch.data.records.length,23);assert.deepEqual(batch.data.records.map(r=>r.order.id),[...first.data.records,...second.data.records,...third.data.records].map(r=>r.order.id));
  assert.equal((await call('GET','/api/sales/settlement?limit=50&refreshBatch=1',null,warehouse)).status,403);
  assert.equal(new Set([...first.data.records,...second.data.records,...third.data.records].map(r=>r.order.id)).size,23);assert.equal(first.data.records[0].order.customer.name,'خریدار');
  assert.equal((await call('GET','/api/sales/settlement?kind=invalid',null,sales)).status,400);
  assert.equal((await call('GET','/api/sales/settlement?offset=10&revision=stale',null,sales)).status,409);
  assert.equal((await call('GET','/api/sales/settlement?offset=10&revision='+first.data.revision,null,sales)).status,200);
  assert.equal((await call('GET','/api/sales/cartable-page?kind=remote',null,warehouse)).status,403);
  const queue=await call('GET','/api/sales/cartable-page?kind=remote&limit=200',null,sales);assert.equal(queue.status,200);assert.equal(queue.data.total,23);assert.equal(queue.data.rows.length,10);
  const batchQueue=await call('GET','/api/sales/cartable-page?kind=remote&limit=200&refreshBatch=1',null,sales);assert.equal(batchQueue.data.limit,50);assert.equal(batchQueue.data.rows.length,23);assert.equal((await call('GET','/api/sales/cartable-page?kind=remote&limit=50&refreshBatch=1',null,warehouse)).status,403);
  assert.equal((await call('GET','/api/sales/cartable-page?kind=remote&offset=10&revision=old',null,sales)).status,409);
  assert.equal((await call('GET','/api/sales/cartable-page?kind=other',null,sales)).status,400);
 }finally{if(proc.exitCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
