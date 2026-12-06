'use strict';
process.env.BT_EXPERIMENTAL_TRANSPORT_WORKFLOW='0';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),crypto=require('node:crypto');
test('employee voucher and zero-value gift/consumption settlement are validated, audited and reported', {timeout:60000}, async()=>{
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{let p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-special-pay-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345',BT_EXPERIMENTAL_TRANSPORT_WORKFLOW:'0'},stdio:['ignore','pipe','pipe']});
 async function call(method,url,cookie,body){const headers={};if(cookie)headers.Cookie=cookie;if(body!==undefined){headers['Content-Type']='application/json';headers['Idempotency-Key']=crypto.randomUUID();}const r=await fetch(base+url,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});const json=await r.json();return {status:r.status,json,cookie:r.headers.get('set-cookie')?.match(/sid=[^;]+/)?.[0]};}
 const ok=async(method,url,cookie,body)=>{const r=await call(method,url,cookie,body);assert.ok(r.status>=200&&r.status<300,`${method} ${url}: ${r.status} ${JSON.stringify(r.json)}`);return r.json;};
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  const admin=(await call('POST','/api/login',null,{username:'admin',password:'Initial!2345'})).cookie;
  await ok('POST','/api/account/password',admin,{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [name,roleCode] of [['sales1','sales'],['wh1','warehouse']])await ok('POST','/api/admin/users',admin,{username:name,fullName:name,position:name,roleCode,password:'Changed!2345',mustChangePassword:false});
  const sales=(await call('POST','/api/login',null,{username:'sales1',password:'Changed!2345'})).cookie,wh=(await call('POST','/api/login',null,{username:'wh1',password:'Changed!2345'})).cookie;
  assert.equal((await call('PUT','/api/admin/settlement/voucher-settings',sales,{amount:4000})).status,403);
  assert.equal((await call('PUT','/api/admin/settlement/voucher-settings',admin,{amount:-1})).status,400);
  assert.equal((await call('PUT','/api/admin/settlement/voucher-settings',admin,{amount:'a10'})).status,400);
  await ok('PUT','/api/admin/settlement/voucher-settings',admin,{amount:4000});assert.equal((await ok('GET','/api/settlement/voucher-settings',sales)).amount,4000);
  const product=(await ok('GET','/api/products',sales)).products.find(p=>p.isActive),d=new Date(),pad=n=>String(n).padStart(2,'0'),day=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  let serial=0;
  async function prepare(deposit){
   const n=++serial,order=(await ok('POST','/api/orders/remote',sales,{name:'مشتری '+n,phone:'0912'+String(n).padStart(7,'0'),scheduledDate:day,scheduledTime:'00:00',dispatchPlace:'بابل',items:[{productId:product.id,requestedQty:10,requestedUnit:'کیلوگرم'}],...(deposit?{deposit:{type:'CASH',amount:deposit}}:{})})).order;
   await ok('POST',`/api/orders/${order.id}/warehouse/accept`,wh,{});
   await ok('POST',`/api/orders/${order.id}/warehouse`,wh,{items:[{itemId:order.items[0].id,deliveredKg:10}]});
   return order;
  }
  const body=(o,methods,expectedVoucherAmount=4000)=>({items:[{itemId:o.items[0].id,unitPrice:1000}],settlementMethods:methods,expectedVoucherAmount});
  const v={type:'EMPLOYEE_VOUCHER',amount:4000}, cash={type:'CASH',amount:6000};
  const o=await prepare();
  assert.equal((await call('POST',`/api/orders/${o.id}/settle`,sales,body(o,[v,cash],3999))).status,409);
  assert.equal((await call('POST',`/api/orders/${o.id}/settle`,sales,body(o,[{...v,amount:3000},{type:'CASH',amount:7000}]))).status,400);
  assert.equal((await call('POST',`/api/orders/${o.id}/settle`,sales,body(o,[v,v,{type:'CASH',amount:2000}]))).status,400);
  assert.equal((await ok('GET',`/api/orders/${o.id}`,sales)).order.status,'SETTLEMENT_PENDING');
  const paid=(await ok('POST',`/api/orders/${o.id}/settle`,sales,body(o,[v,cash]))).order.payment;
  assert.equal(paid.totalAmount,10000);assert.equal(paid.amountDue,10000);assert.equal(paid.employeeVoucherConfiguredAmount,4000);assert.equal(paid.settlementMethods[0].amount,4000);
  const depVoucher=await prepare(1000);
  const depPay=(await ok('POST',`/api/orders/${depVoucher.id}/settle`,sales,body(depVoucher,[v,{type:'CASH',amount:5000}]))).order.payment;
  assert.equal(depPay.depositAmount,1000);assert.equal(depPay.amountDue,9000);assert.equal(depPay.settlementMethods[0].amount,4000);
  await ok('PUT','/api/admin/settlement/voucher-settings',admin,{amount:20000});
  assert.equal((await ok('GET',`/api/orders/${o.id}`,sales)).order.payment.employeeVoucherConfiguredAmount,4000,'past voucher remains unchanged');
  const capped=await prepare();const capPay=(await ok('POST',`/api/orders/${capped.id}/settle`,sales,body(capped,[{type:'EMPLOYEE_VOUCHER',amount:10000}],20000))).order.payment;
  assert.equal(capPay.employeeVoucherConfiguredAmount,20000);assert.equal(capPay.settlementMethods[0].amount,10000);
  for(const type of ['GIFT','CONSUMPTION']){
   const x=await prepare();assert.equal((await call('POST',`/api/orders/${x.id}/settle`,sales,body(x,[{type,amount:0},{type:'CASH',amount:10000}],20000))).status,400);
   const p=(await ok('POST',`/api/orders/${x.id}/settle`,sales,body(x,[{type,amount:0}],20000))).order.payment;
   assert.equal(p.totalAmount,0);assert.equal(p.amountDue,0);assert.equal(p.subtotalAmount,10000);assert.equal(p.grossAmount,10000);assert.equal(p.writeOffAmount,10000);assert.equal(p.writeOffType,type);assert.equal(p.settlementMethods[0].type,type);
   assert.equal((await call('PUT',`/api/sales/orders/${x.id}/invoices/${p.id}`,sales,{items:[{itemId:x.items[0].id,unitPrice:1000}]})).status,409);
  }
  const dep=await prepare(1000);
  assert.equal((await call('POST',`/api/orders/${dep.id}/settle`,sales,body(dep,[{type:'GIFT',amount:0}],20000))).status,400,'deposit cannot disappear');
  await ok('POST',`/api/orders/${dep.id}/deposit-partial-refund`,sales,{amount:1000,reference:'استرداد واقعی',expectedRefundedAmount:0});
  const free=(await ok('POST',`/api/orders/${dep.id}/settle`,sales,body(dep,[{type:'GIFT',amount:0}],20000))).order.payment;assert.equal(free.totalAmount,0);assert.equal(free.deposit.refundedAmount,1000);
  const chart=await ok('GET','/api/dashboard/products?days=1',admin);assert.equal(chart.sales.totalAmount,30000);assert.equal(chart.sales.totalKg,60);
  const daily=await ok('GET','/api/sales/daily-products',sales);assert.equal(daily.sales.total,30000);assert.equal(daily.sales.adjustments,0);
 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
