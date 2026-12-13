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
  const specials=[];
  for(const type of ['GIFT','CONSUMPTION']){
   const x=await prepare();assert.equal((await call('POST',`/api/orders/${x.id}/settle`,sales,body(x,[{type,amount:0},{type:'CASH',amount:10000}],20000))).status,400);
   const p=(await ok('POST',`/api/orders/${x.id}/settle`,sales,body(x,[{type,amount:0}],20000))).order.payment;
   assert.equal(p.totalAmount,0);assert.equal(p.amountDue,0);assert.equal(p.subtotalAmount,10000);assert.equal(p.grossAmount,10000);assert.equal(p.writeOffAmount,10000);assert.equal(p.writeOffType,type);assert.equal(p.settlementMethods[0].type,type);
   specials.push({order:x,payment:p});
  }
  const dep=await prepare(1000);
  assert.equal((await call('POST',`/api/orders/${dep.id}/settle`,sales,body(dep,[{type:'GIFT',amount:0}],20000))).status,400,'deposit cannot disappear');
  await ok('POST',`/api/orders/${dep.id}/deposit-partial-refund`,sales,{amount:1000,reference:'استرداد واقعی',expectedRefundedAmount:0});
  const free=(await ok('POST',`/api/orders/${dep.id}/settle`,sales,body(dep,[{type:'GIFT',amount:0}],20000))).order.payment;assert.equal(free.totalAmount,0);assert.equal(free.deposit.refundedAmount,1000);
  const chart=await ok('GET','/api/dashboard/products?days=1',admin);assert.equal(chart.sales.totalAmount,30000);assert.equal(chart.sales.totalKg,60);
  const daily=await ok('GET','/api/sales/daily-products',sales);assert.equal(daily.sales.total,30000);assert.equal(daily.sales.adjustments,0);
  // The editor can correct special payments, retaining an audit snapshot and
  // using the currently configured voucher, not the historic issue-time value.
  const url=(order,payment)=>`/api/sales/orders/${order.id}/invoices/${payment.id}`;
  const editBody=(order,methods,unitPrice=1000,expectedVoucherAmount=20000)=>({items:[{itemId:order.items[0].id,unitPrice}],settlementMethods:methods,expectedVoucherAmount});
  const voucherUrl=url(o,paid), editor=await ok('GET',voucherUrl+'/edit',sales);
  assert.equal(editor.canEdit,true);assert.equal(editor.voucherAmount,20000);
  assert.equal((await call('PUT',voucherUrl,sales,editBody(o,[{type:'EMPLOYEE_VOUCHER',amount:10000}],1000,4000))).status,409);
  assert.equal((await call('PUT',voucherUrl,sales,editBody(o,[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:6000}]))).status,400);
  let edited=(await ok('PUT',voucherUrl,sales,editBody(o,[{type:'EMPLOYEE_VOUCHER',amount:10000}]))).order.payment;
  assert.equal(edited.employeeVoucherConfiguredAmount,20000);assert.equal(edited.settlementMethods[0].amount,10000);
  assert.equal(edited.documentEditHistory.at(-1).before.employeeVoucherConfiguredAmount,4000);
  const {order:consOrder,payment:consPay}=specials[1],consUrl=url(consOrder,consPay);
  assert.equal((await ok('GET',consUrl+'/edit',sales)).payment.settlementMethods[0].type,'CONSUMPTION');
  assert.equal((await call('PUT',consUrl,sales,editBody(consOrder,[{type:'CONSUMPTION',amount:0},{type:'CASH',amount:1}]))).status,400);
  edited=(await ok('PUT',consUrl,sales,editBody(consOrder,[{type:'CONSUMPTION',amount:0}],1200))).order.payment;
  assert.equal(edited.totalAmount,0);assert.equal(edited.writeOffAmount,12000);assert.equal(edited.writeOffType,'CONSUMPTION');
  assert.equal(edited.documentEditHistory.at(-1).before.writeOffAmount,10000);
  edited=(await ok('PUT',consUrl,sales,editBody(consOrder,[{type:'CASH',amount:12000}],1200))).order.payment;
  assert.equal(edited.totalAmount,12000);assert.equal(edited.writeOffType,undefined);assert.equal(edited.writeOffAmount,undefined);
  edited=(await ok('PUT',consUrl,sales,editBody(consOrder,[{type:'GIFT',amount:0}],1200))).order.payment;
  assert.equal(edited.writeOffType,'GIFT');assert.equal(edited.writeOffAmount,12000);
  assert.equal((await call('PUT',url(depVoucher,depPay),sales,editBody(depVoucher,[{type:'CONSUMPTION',amount:0}]))).status,409);
  await ok('PUT','/api/admin/settlement/voucher-settings',admin,{amount:4000});
  assert.equal((await call('PUT',consUrl,sales,editBody(consOrder,[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:8000}],1200,20000))).status,409,'stale setting is rejected');
  edited=(await ok('PUT',consUrl,sales,editBody(consOrder,[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:8000}],1200,4000))).order.payment;
  assert.equal(edited.writeOffType,undefined);assert.equal(edited.totalAmount,12000);assert.equal(edited.employeeVoucherConfiguredAmount,4000);
  assert.equal(edited.documentEditHistory.at(-1).before.writeOffType,'GIFT');
  edited=(await ok('PUT',consUrl,sales,editBody(consOrder,[{type:'CONSUMPTION',amount:0}],1200,4000))).order.payment;
  assert.equal(edited.writeOffAmount,12000);assert.equal(edited.employeeVoucherConfiguredAmount,undefined);
  assert.equal((await call('GET',consUrl+'/edit',wh)).status,403);
  assert.equal((await ok('GET',`/api/orders/${depVoucher.id}`,sales)).order.payment.depositAmount,1000,'failed edit preserves deposit');
  // Physical weight corrections go through the existing warehouse referral
  // and sales review without silently changing any recorded cash receipt.
  const weightVoucher=await prepare(),weightVoucherPay=(await ok('POST',`/api/orders/${weightVoucher.id}/settle`,sales,body(weightVoucher,[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:6000}],4000))).order.payment;
  const wUrl=url(weightVoucher,weightVoucherPay),wItems=[{itemId:weightVoucher.items[0].id,unitPrice:1000}];
  const oldDoc=(await ok('GET',`/api/warehouse/delivered/${weightVoucher.id}`,wh)).order;
  assert.equal((await call('POST',wUrl+'/warehouse-edit',wh,{reason:'نقش نامعتبر'})).status,403);
  const wr=await ok('POST',wUrl+'/warehouse-edit',sales,{reason:'تصحیح وزن'});assert.equal(wr.edit.status,'PENDING_WAREHOUSE');
  assert.equal((await call('PUT',wUrl,sales,{items:wItems,settlementMethods:[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:6000}],expectedVoucherAmount:4000})).status,409);
  const q=await ok('GET',`/api/warehouse/document-edits/${weightVoucher.id}/${weightVoucherPay.id}`,wh);assert.equal(q.edit.items[0].deliveredKg,10);assert(!JSON.stringify(q).includes('settlementMethods'));
  assert.equal((await call('PUT',`/api/warehouse/document-edits/${weightVoucher.id}/${weightVoucherPay.id}`,sales,{items:[{itemId:weightVoucher.items[0].id,deliveredKg:12}]})).status,403);
  const wDone=await ok('PUT',`/api/warehouse/document-edits/${weightVoucher.id}/${weightVoucherPay.id}`,wh,{items:[{itemId:weightVoucher.items[0].id,deliveredKg:12}]});assert.equal(wDone.edit.status,'PENDING_SALES_REVIEW');assert(!('payment' in wDone));
  let pending=(await ok('GET',`/api/orders/${weightVoucher.id}`,sales)).order;
  assert.equal(pending.payment.totalAmount,10000);assert.deepEqual(pending.payment.settlementMethods.map(x=>[x.type,x.amount]),[['EMPLOYEE_VOUCHER',4000],['CASH',6000]]);assert.equal(pending.payment.settlementReviewRequired,true);
  const wEdit=await ok('GET',wUrl+'/edit',sales);assert.equal(wEdit.lines[0].deliveredKg,12);
  await ok('PUT','/api/admin/settlement/voucher-settings',admin,{amount:5000});
  assert.equal((await call('PUT',wUrl,sales,{items:wItems,settlementMethods:[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:6000}],expectedVoucherAmount:4000})).status,409,'stale voucher setting rejected');
  assert.equal((await call('PUT',wUrl,sales,{items:wItems,settlementMethods:[{type:'EMPLOYEE_VOUCHER',amount:5000},{type:'CASH',amount:7000}],expectedVoucherAmount:5000})).status,409,'cash receipt must not change');
  assert.equal((await call('PUT',wUrl,sales,{items:wItems,settlementMethods:[{type:'CASH',amount:6000}],expectedVoucherAmount:5000})).status,409,'existing voucher cannot disappear during review');
  let reviewed=(await ok('PUT',wUrl,sales,{items:wItems,settlementMethods:[{type:'EMPLOYEE_VOUCHER',amount:5000},{type:'CASH',amount:6000}],expectedVoucherAmount:5000})).order;
  assert.equal(reviewed.payment.totalAmount,12000);assert.equal(reviewed.payment.employeeVoucherConfiguredAmount,5000);assert.deepEqual(reviewed.payment.settlementMethods.map(x=>[x.type,x.amount]),[['EMPLOYEE_VOUCHER',5000],['CASH',6000]]);
  assert.equal(reviewed.payment.debtAccount.adjustment,1000);assert.equal(reviewed.payment.settlementReviewRequired,false);assert.equal(reviewed.documentEdits.at(-1).status,'COMPLETED');
  assert.equal(reviewed.warehouseDocumentEditHistory.at(-1).before[0].deliveredKg,10);assert.equal(reviewed.warehouseDocumentEditHistory.at(-1).after[0].deliveredKg,12);
  assert.equal(reviewed.warehouseDocumentNo,oldDoc.warehouseDocumentNo);
  await ok('POST',wUrl+'/warehouse-edit',sales,{reason:'اصلاح مجدد وزن'});
  await ok('PUT',`/api/warehouse/document-edits/${weightVoucher.id}/${weightVoucherPay.id}`,wh,{items:[{itemId:weightVoucher.items[0].id,deliveredKg:3}]});
  reviewed=(await ok('PUT',wUrl,sales,{items:wItems,settlementMethods:[{type:'EMPLOYEE_VOUCHER',amount:3000},{type:'CASH',amount:6000}],expectedVoucherAmount:5000})).order;
  assert.equal(reviewed.payment.totalAmount,3000);assert.equal(reviewed.payment.settlementMethods[0].amount,3000,'voucher is capped at the corrected amount due');
  assert.equal(reviewed.payment.settlementMethods[1].amount,6000,'cash is never automatically refunded');assert.equal(reviewed.payment.debtAccount.adjustment,-6000,'overpayment is tracked without a refund');

  const freeOrder=await prepare(),freePay=(await ok('POST',`/api/orders/${freeOrder.id}/settle`,sales,body(freeOrder,[{type:'CONSUMPTION',amount:0}],5000))).order.payment,freeUrl=url(freeOrder,freePay);
  await ok('POST',freeUrl+'/warehouse-edit',sales,{reason:'اصلاح وزن مصرفی'});
  await ok('PUT',`/api/warehouse/document-edits/${freeOrder.id}/${freePay.id}`,wh,{items:[{itemId:freeOrder.items[0].id,deliveredKg:12}]});
  pending=(await ok('GET',`/api/orders/${freeOrder.id}`,sales)).order;assert.equal(pending.payment.writeOffAmount,10000);assert.equal(pending.payment.totalAmount,0);
  assert.equal((await call('PUT',freeUrl,sales,{items:[{itemId:freeOrder.items[0].id,unitPrice:1000}],settlementMethods:[{type:'GIFT',amount:0}]})).status,409,'write-off type cannot change in warehouse review');
  reviewed=(await ok('PUT',freeUrl,sales,{items:[{itemId:freeOrder.items[0].id,unitPrice:1000}],settlementMethods:[{type:'CONSUMPTION',amount:0}]})).order;
  assert.equal(reviewed.payment.writeOffType,'CONSUMPTION');assert.equal(reviewed.payment.writeOffAmount,12000);assert.equal(reviewed.payment.totalAmount,0);assert.equal(reviewed.payment.amountDue,0);assert.equal(reviewed.payment.settlementReviewRequired,false);
  await ok('PUT','/api/admin/settlement/voucher-settings',admin,{amount:4000});
  const cheque={type:'CHECK',amount:6000,bank:'بانک',checkNumber:'TEST123',dueDate:'2030-01-01'};
  const checked=await prepare(),checkedPay=(await ok('POST',`/api/orders/${checked.id}/settle`,sales,body(checked,[{type:'EMPLOYEE_VOUCHER',amount:4000},cheque],4000))).order.payment,checkedUrl=url(checked,checkedPay);
  await ok('POST',checkedUrl+'/warehouse-edit',sales,{reason:'اصلاح وزن با چک'});
  await ok('PUT',`/api/warehouse/document-edits/${checked.id}/${checkedPay.id}`,wh,{items:[{itemId:checked.items[0].id,deliveredKg:5}]});
  assert.equal((await call('PUT',checkedUrl,sales,{items:[{itemId:checked.items[0].id,unitPrice:1000}],settlementMethods:[{type:'EMPLOYEE_VOUCHER',amount:4000},cheque],expectedVoucherAmount:4000})).status,409,'pending cheque cannot exceed the adjusted balance');
  const chequePending=(await ok('GET',`/api/orders/${checked.id}`,sales)).order.payment;
  assert.equal(chequePending.totalAmount,10000);assert.equal(chequePending.settlementReviewRequired,true);assert.equal(chequePending.settlementMethods[1].checkStatus,'PENDING');



 }finally{if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
