'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH,assertActionLayout=require('./helpers/assert-action-layout');
test('چاپ بلافاصله پس از اصلاح محصول و وزن سند دریافت در انبار، بدون ثبت تحویل یا تسویه مجدد',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-corrected-print-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(timer);resolve();}});proc.once('exit',c=>reject(Error('server exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),sales=await browser.newContext(),warehouse=await browser.newContext(),gate=await browser.newContext();
  const req=async(ctx,method,url,data)=>{const response=await ctx.request.fetch(base+url,{method,...(data?{data}:{})});assert(response.ok(),`${method} ${url}: ${response.status()} ${await response.text()}`);return response.json();};
  await req(admin,'POST','/api/login',{username:'admin',password:'Initial!2345'});await req(admin,'POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [ctx,role] of [[sales,'sales'],[warehouse,'warehouse'],[gate,'gate']]){await req(admin,'POST','/api/admin/users',{username:'print-'+role,roleCode:role,fullName:role,position:'تست',password:'Changed!2345',mustChangePassword:false});await req(ctx,'POST','/api/login',{username:'print-'+role,password:'Changed!2345'});}
  const day=require('../lib/business-day').businessDay(new Date());
  const order=(await req(sales,'POST','/api/orders/remote',{name:'مشتری چاپ',phone:'09121112233',deliveryMode:'PICKUP',deliveryDate:day,scheduledTime:'00:00',notes:'یادداشت سفارش',items:[{productId:'p01',requestedQty:4,requestedUnit:'کیلوگرم'}]})).order;
  await req(warehouse,'POST',`/api/orders/${order.id}/warehouse/accept`,{});await req(gate,'POST',`/api/pickup/${order.id}/entry`,{name:'تحویل گیرنده',phone:'09121112244',noVehicle:true});
  await req(warehouse,'POST',`/api/pickup/${order.id}/handover`,{physicalHandoverConfirmed:true,items:[{itemId:order.items[0].id,deliveredKg:2}]});
  const before=(await req(sales,'POST',`/api/orders/${order.id}/settle`,{items:[{itemId:order.items[0].id,unitPrice:100}],settlementMethods:[{type:'CASH',amount:200}]})).order;
  await req(sales,'POST',`/api/sales/orders/${order.id}/invoices/${before.payment.id}/warehouse-edit`,{reason:'اصلاح وزن و محصول'});
  const page=await warehouse.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('warehouse','document-edits'));
  await page.locator(`[data-action=warehouse-document-edit][data-id="${order.id}"]`).click();const form=page.locator('#warehouseDocumentEditForm');await form.waitFor();
  await assertActionLayout(page,'#warehouseDocumentEditForm .bt-standard-actions');const checkbox=await form.locator('[data-wh-print-order]').boundingBox();assert(checkbox.width>=16&&checkbox.width<=22&&checkbox.height>=16&&checkbox.height<=22);
  let writes=0;page.on('request',r=>{if(r.method()==='PUT'&&r.url().endsWith(`/api/warehouse/document-edits/${order.id}/${before.payment.id}`))writes++;});
  const select=form.locator('[data-wh-edit-product]');const product=await select.locator('option[value=p02]').innerText();await select.selectOption('p02');await form.locator('[data-wh-edit-weight]').fill('0');await form.locator('[type=submit]').click();assert.equal(writes,0);assert.equal(await page.locator('iframe[title="سند آماده چاپ"]').count(),0);assert(await form.isVisible());
  await form.locator('[data-wh-edit-weight]').fill('3.5');await form.locator('[data-wh-print-order]').check();
  const response=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith(`/api/warehouse/document-edits/${order.id}/${before.payment.id}`));await form.locator('[type=submit]').click();const saved=await response;assert.equal(saved.status(),200,await saved.text());
  const payload=await saved.json();assert.equal(payload.warehouseDocument.correctedDocument,true);assert.equal(payload.warehouseDocument.items[0].productId,'p02');assert.equal(payload.warehouseDocument.items[0].deliveredKg,3.5);
  const frame=page.frameLocator('iframe[title="سند آماده چاپ"]');await frame.locator('.whd-doc').waitFor();const text=await frame.locator('.whd-doc').innerText();assert(text.includes(payload.warehouseDocument.items[0].productName.trim()),JSON.stringify({product,text}));assert.match(text,/۳٫۵/);assert.match(text,/یادداشت سفارش/);assert.match(text,/نسخه اصلاح‌شده/);assert.match(text,/بازبینی فروش هنوز در انتظار است/);assert.match(text,/تحویل گیرنده/);assert.equal(writes,1);
  const after=(await req(sales,'GET',`/api/orders/${order.id}`)).order;assert.equal(after.status,'SETTLED');assert.deepEqual(after.pickupHandover,before.pickupHandover);assert.deepEqual(after.payment.settlementMethods,before.payment.settlementMethods);assert.equal(after.payment.settlementReviewRequired,true);
  await page.locator('iframe[title="سند آماده چاپ"]').evaluate(f=>f.contentWindow.dispatchEvent(new Event('afterprint')));await page.locator('iframe[title="سند آماده چاپ"]').waitFor({state:'detached'});assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(resolve=>proc.once('exit',resolve));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
