'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('admin sets voucher and sales issues voucher, gift and consumption invoices in the browser',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-voucher-ui-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345',BT_EXPERIMENTAL_TRANSPORT_WORKFLOW:'0'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),sales=await browser.newContext(),wh=await browser.newContext();
  const req=async(ctx,method,url,data)=>{const r=await ctx.request.fetch(base+url,{method,...(data?{data}:{})});assert.ok(r.ok(),`${url}: ${r.status()} ${await r.text()}`);return r.json();};
  await req(admin,'POST','/api/login',{username:'admin',password:'Initial!2345'});await req(admin,'POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [name,roleCode] of [['sales1','sales'],['wh1','warehouse']])await req(admin,'POST','/api/admin/users',{username:name,fullName:name,position:name,roleCode,password:'Changed!2345',mustChangePassword:false});
  await req(sales,'POST','/api/login',{username:'sales1',password:'Changed!2345'});await req(wh,'POST','/api/login',{username:'wh1',password:'Changed!2345'});
  const ap=await admin.newPage(),sp=await sales.newPage(),errors=[];ap.on('pageerror',e=>errors.push(e.message));sp.on('pageerror',e=>errors.push(e.message));
  await ap.goto(base,{waitUntil:'networkidle'});await ap.evaluate(()=>go('admin'));await ap.locator('[data-settings-tab=products]').click();
  const settings=ap.locator('#employeeVoucherSettings');await settings.locator('[name=amount]').fill('۴٬۰۰۰');let wait=ap.waitForResponse(r=>r.url().endsWith('/api/admin/settlement/voucher-settings')&&r.request().method()==='PUT');await settings.locator('button').click();assert.equal((await wait).status(),200);
  const product=(await req(sales,'GET','/api/products')).products.find(p=>p.isActive),date=new Date(),pad=n=>String(n).padStart(2,'0'),day=`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
  await req(admin,'POST','/api/admin/prices',{productId:product.id,price:1000});
  async function prepare(n){const o=(await req(sales,'POST','/api/orders/remote',{name:'مشتری '+n,phone:'0912'+String(n).padStart(7,'0'),scheduledDate:day,scheduledTime:'00:00',dispatchPlace:'بابل',notes:'شرح سفارش نمونه',items:[{productId:product.id,requestedQty:10,requestedUnit:'کیلوگرم'}]})).order;await req(wh,'POST',`/api/orders/${o.id}/warehouse/accept`,{});await req(wh,'POST',`/api/orders/${o.id}/warehouse`,{items:[{itemId:o.items[0].id,deliveredKg:10}]});return o;}
  const orders=[await prepare(1),await prepare(2),await prepare(3)];await sp.goto(base,{waitUntil:'networkidle'});await sp.evaluate(()=>go('sales','settlement'));
  async function open(o){await sp.locator(`[data-stl=select][data-id="${o.id}"]`).click();await sp.locator('#stlPayments [data-paytype]').first().waitFor();}
  async function submit(o){const response=sp.waitForResponse(r=>r.url().endsWith(`/api/orders/${o.id}/settle`)&&r.request().method()==='POST');await sp.locator('#stlSubmitBtn').click();const r=await response;assert.equal(r.status(),200,await r.text());return (await req(sales,'GET',`/api/orders/${o.id}`)).order.payment;}
  await open(orders[0]);await sp.locator('[data-paytype]').first().selectOption('EMPLOYEE_VOUCHER');
  assert.equal(await sp.locator('[data-payamount]').first().inputValue(),'۴٬۰۰۰');assert.equal(await sp.locator('[data-payamount]').first().getAttribute('readonly'),'');
  assert.match(await sp.locator('#stlPayBalance').innerText(),/۶٬۰۰۰/);await sp.locator('[data-payadd]').click();assert.equal(await sp.locator('[data-payamount]').nth(1).inputValue(),'۶٬۰۰۰');assert.equal(await sp.locator('[data-payamount]').nth(1).getAttribute('readonly'),null);
  const voucher=await submit(orders[0]);assert.deepEqual(voucher.settlementMethods.map(x=>[x.type,x.amount]),[['EMPLOYEE_VOUCHER',4000],['CASH',6000]]);await sp.locator('#modal.open .inv38-sheet').waitFor();assert.match(await sp.locator('#modal.open').innerText(),/بن پرسنل/);await sp.locator('#modal .modal-close').click();
  for(const [i,type,label] of [[1,'GIFT','اهدائی'],[2,'CONSUMPTION','مصرفی']]){
   await open(orders[i]);await sp.locator('[data-paytype]').first().selectOption(type);assert.match(await sp.locator('#stlTotalAmount').innerText(),/۰ ریال/);assert.match(await sp.locator('#stlWriteOffAmount').innerText(),/۱۰٬۰۰۰/);
   const p=await submit(orders[i]);assert.equal(p.totalAmount,0);assert.equal(p.writeOffType,type);
   await sp.locator('#modal.open .inv38-sheet').waitFor();const text=await sp.locator('#modal.open').innerText();assert.match(text,new RegExp(label));assert.match(text,/کسر/);assert.match(text,/۱۰٬۰۰۰/);await sp.locator('#modal .modal-close').click();
  }
  // Open the actual sales editor against the real API for both special types.
  const consumption=(await req(sales,'GET',`/api/orders/${orders[2].id}`)).order.payment;
  await sp.evaluate(([id,payment])=>salesInvoiceEditOpen(id,payment),[orders[2].id,consumption.id]);
  let editor=sp.locator('#salesInvoiceEditForm');await editor.waitFor();
  assert.equal(await editor.locator('[data-doc-method-type]').inputValue(),'CONSUMPTION');
  await editor.locator('[data-doc-method-type]').selectOption('CASH');
  await editor.locator('[data-doc-method-amount]').fill('10000');
  wait=sp.waitForResponse(r=>r.url().endsWith(`/api/sales/orders/${orders[2].id}/invoices/${consumption.id}`)&&r.request().method()==='PUT');
  await editor.locator('[type=submit]').click();assert.equal((await wait).status(),200);
  let edited=(await req(sales,'GET',`/api/orders/${orders[2].id}`)).order.payment;
  assert.equal(edited.totalAmount,10000);assert.equal(edited.writeOffType,undefined);assert.equal(edited.settlementMethods[0].type,'CASH');
  await sp.evaluate(([id,payment])=>salesInvoiceEditOpen(id,payment),[orders[0].id,voucher.id]);editor=sp.locator('#salesInvoiceEditForm');await editor.waitFor();
  assert.equal(await editor.locator('[data-doc-method-type]').first().inputValue(),'EMPLOYEE_VOUCHER');
  await editor.locator('[data-doc-remove-method]').last().click();
  await editor.locator('[data-doc-method-type]').selectOption('CONSUMPTION');
  wait=sp.waitForResponse(r=>r.url().endsWith(`/api/sales/orders/${orders[0].id}/invoices/${voucher.id}`)&&r.request().method()==='PUT');
  await editor.locator('[type=submit]').click();assert.equal((await wait).status(),200);
  edited=(await req(sales,'GET',`/api/orders/${orders[0].id}`)).order.payment;
  assert.equal(edited.writeOffType,'CONSUMPTION');assert.equal(edited.writeOffAmount,10000);assert.equal(edited.totalAmount,0);
  // Issue two fresh special invoices and exercise the real warehouse referral,
  // weight editor and sales review end-to-end through the browser.
  const vOrder=await prepare(4),cOrder=await prepare(5),payBody=(order,methods)=>({items:[{itemId:order.items[0].id,unitPrice:1000}],settlementMethods:methods,expectedVoucherAmount:4000});
  const vPay=(await req(sales,'POST',`/api/orders/${vOrder.id}/settle`,payBody(vOrder,[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:6000}]))).order.payment;
  const cPay=(await req(sales,'POST',`/api/orders/${cOrder.id}/settle`,payBody(cOrder,[{type:'CONSUMPTION',amount:0}]))).order.payment;
  const wp=await wh.newPage();wp.on('pageerror',e=>errors.push(e.message));await wp.goto(base,{waitUntil:'networkidle'});
  async function correctWeight(order,pay,weight,failPrint=false){
   await sp.evaluate(([id,pid])=>salesWarehouseEditRequestOpen(id,pid),[order.id,pay.id]);
   let form=sp.locator('#warehouseDocumentRequestForm');await form.waitFor();await form.locator('[name=reason]').fill('اصلاح وزن');
   let response=sp.waitForResponse(r=>r.url().endsWith(`/api/sales/orders/${order.id}/invoices/${pay.id}/warehouse-edit`)&&r.request().method()==='POST');await form.locator('[type=submit]').click();assert.equal((await response).status(),200);await form.waitFor({state:'hidden'});
   await wp.evaluate(([id,pid])=>warehouseDocumentEditOpen(id,pid),[order.id,pay.id]);form=wp.locator('#warehouseDocumentEditForm');await form.waitFor();await form.locator('[data-wh-edit-weight]').fill(String(weight));
   assert.equal(await form.locator('[data-wh-print-row-order]').isChecked(),true);await form.locator('[data-wh-print-order]').check();
   if(failPrint)await wp.evaluate(()=>{window.__savedCorrectionPrinter=BTPrintFrame.html;BTPrintFrame.html=()=>false;});
   let saves=0;const onRequest=r=>{if(r.url().endsWith(`/api/warehouse/document-edits/${order.id}/${pay.id}`)&&r.method()==='PUT')saves++;};wp.on('request',onRequest);
   response=wp.waitForResponse(r=>r.url().endsWith(`/api/warehouse/document-edits/${order.id}/${pay.id}`)&&r.request().method()==='PUT');await form.locator('[type=submit]').click();const saved=await response;assert.equal(saved.status(),200);const payload=await saved.json();assert.equal(payload.warehouseDocument.items[0].deliveredKg,weight);assert.equal(payload.warehouseDocument.correctedDocument,true);await form.waitFor({state:'hidden'});
   const status=wp.locator('#modal [data-wh-corrected-print-status]');await status.waitFor();
   if(failPrint){assert.match(await status.innerText(),/اصلاح ثبت شد، اما چاپ باز نشد/);assert.equal(await wp.locator('iframe[title="سند آماده چاپ"]').count(),0);await wp.evaluate(()=>{BTPrintFrame.html=window.__savedCorrectionPrinter;});await wp.locator('#modal [data-wh-corrected-print]').click();}
   const frame=wp.frameLocator('iframe[title="سند آماده چاپ"]');await frame.locator('.whd-doc').waitFor();assert.match(await frame.locator('.whd-doc').innerText(),/نسخه اصلاح‌شده/);assert.match(await frame.locator('.whd-doc').innerText(),/بازبینی فروش هنوز در انتظار است/);assert.match(await frame.locator('.whd-doc').innerText(),/شرح سفارش نمونه/);assert.match(await frame.locator('.whd-products').innerText(),new RegExp(String(weight).replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)])));assert.equal(saves,1);
   await wp.locator('iframe[title="سند آماده چاپ"]').evaluate(f=>f.contentWindow.dispatchEvent(new Event('afterprint')));await wp.locator('iframe[title="سند آماده چاپ"]').waitFor({state:'detached'});await wp.locator('#modal .modal-close').click();wp.off('request',onRequest);
  }
  await correctWeight(vOrder,vPay,12);
  assert((await admin.request.put(base+'/api/admin/settlement/voucher-settings',{data:{amount:5000}})).ok());
  await sp.evaluate(([id,pid])=>salesInvoiceEditOpen(id,pid),[vOrder.id,vPay.id]);editor=sp.locator('#salesInvoiceEditForm');await editor.waitFor();
  let vr=editor.locator('[data-doc-method-row]').first();assert.equal(await vr.locator('[data-doc-method-type]').inputValue(),'EMPLOYEE_VOUCHER');assert.equal(await vr.locator('[data-doc-method-amount]').inputValue(),'۵٬۰۰۰');assert(await vr.locator('[data-doc-method-amount]').isDisabled());
  assert.equal(await editor.locator('[data-doc-method-amount]').nth(1).inputValue(),'۶٬۰۰۰');
  wait=sp.waitForResponse(r=>r.url().endsWith(`/api/sales/orders/${vOrder.id}/invoices/${vPay.id}`)&&r.request().method()==='PUT');await editor.locator('[type=submit]').click();assert.equal((await wait).status(),200);await editor.waitFor({state:'hidden'});
  edited=(await req(sales,'GET',`/api/orders/${vOrder.id}`)).order.payment;assert.equal(edited.totalAmount,12000);assert.deepEqual(edited.settlementMethods.map(x=>[x.type,x.amount]),[['EMPLOYEE_VOUCHER',5000],['CASH',6000]]);
  await correctWeight(cOrder,cPay,8,true);
  await sp.evaluate(([id,pid])=>salesInvoiceEditOpen(id,pid),[cOrder.id,cPay.id]);editor=sp.locator('#salesInvoiceEditForm');await editor.waitFor();assert.equal(await editor.locator('[data-doc-method-type]').inputValue(),'CONSUMPTION');assert.match(await editor.locator('[data-doc-writeoff]').innerText(),/۸٬۰۰۰/);
  wait=sp.waitForResponse(r=>r.url().endsWith(`/api/sales/orders/${cOrder.id}/invoices/${cPay.id}`)&&r.request().method()==='PUT');await editor.locator('[type=submit]').click();assert.equal((await wait).status(),200);await editor.waitFor({state:'hidden'});
  edited=(await req(sales,'GET',`/api/orders/${cOrder.id}`)).order.payment;assert.equal(edited.writeOffType,'CONSUMPTION');assert.equal(edited.writeOffAmount,8000);assert.equal(edited.totalAmount,0);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
