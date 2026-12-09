'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('وضعیت درخواست افزودن در فهرست فروشگاه با تمرکز روی سفارش یا فرم به‌روز می‌شود',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core');
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-addition-live-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),shop=await browser.newContext(),sales=await browser.newContext(),wh=await browser.newContext();
  const post=async(ctx,url,data={})=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode,extra] of [['shop','store',{storeName:'فروشگاه',branchNo:3}],['sales','sales',{}],['whuser','warehouse',{}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [ctx,username] of [[shop,'shop'],[sales,'sales'],[wh,'whuser']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
  const order=(await post(shop,'/api/store/orders',{storeOrderKind:'BULK',items:[{productId:'p01',requestedQty:5,requestedUnit:'کیلوگرم'}]})).order,id=order.id;
  await post(sales,`/api/store/orders/${id}/quick-send`);await post(wh,`/api/orders/${id}/warehouse/accept`);
  const req=(await post(shop,`/api/store/orders/${id}/addition-requests`,{items:[{productId:'p02',requestedQty:2,requestedUnit:'کیلوگرم'}]})).request;
  const daily=await shop.newPage(),registered=await shop.newPage(),errors=[];for(const p of [daily,registered]){p.on('pageerror',e=>errors.push(e.message));await p.goto(base,{waitUntil:'networkidle'});}
  await daily.evaluate(()=>go('store','daily'));await registered.evaluate(()=>go('store','registered'));
  const row=p=>p.locator(`[data-store-order-id="${id}"]`);
  for(const p of [daily,registered]){await row(p).waitFor();assert.match(await row(p).innerText(),/افزودن محصول در انتظار فروش/);}
  await row(daily).locator('[data-action=store-order-details]').focus();await row(registered).locator('[data-action=store-order-details]').focus();
  await post(sales,`/api/sales/store-orders/${id}/additions/review`,{requestId:req.id,decision:'APPROVE'});
  const has=(p,text)=>p.waitForFunction(({id,text})=>document.querySelector(`[data-store-order-id="${id}"]`)?.textContent.includes(text),{id,text},{timeout:12000});
  await Promise.all([has(daily,'افزودن محصول در انتظار انبار'),has(registered,'افزودن محصول در انتظار انبار')]);
  assert.equal(await daily.evaluate(()=>document.activeElement?.dataset.action),'store-order-details');assert.equal(await registered.evaluate(()=>document.activeElement?.dataset.action),'store-order-details');
  const result=await post(wh,`/api/warehouse/store-orders/${id}/additions/review`,{requestId:req.id,decision:'APPROVE'});assert.equal(result.request.status,'ACCEPTED');
  for(const p of [daily,registered]){await has(p,'افزودن محصول تأیید انبار شد');assert.equal(await p.evaluate(()=>document.activeElement?.dataset.action),'store-order-details');}
  const api=await (await shop.request.get(base+`/api/store/orders/${id}`)).json();assert.equal(api.order.storeAdditionRequests[0].status,'ACCEPTED');assert.equal(api.order.items.length,2);
  const second=(await post(shop,`/api/store/orders/${id}/addition-requests`,{items:[{productId:'p03',requestedQty:1,requestedUnit:'کیلوگرم'}]})).request;
  await post(sales,`/api/sales/store-orders/${id}/additions/review`,{requestId:second.id,decision:'APPROVE'});await has(daily,'افزودن محصول در انتظار انبار');
  // Input focus and an unfinished draft must not prevent or be lost on list refresh.
  const input=daily.locator('#storeOrderForm [name=notes]');await input.fill('پیش‌نویس حفظ شود');await input.focus();
  const rejected=await post(wh,`/api/warehouse/store-orders/${id}/additions/review`,{requestId:second.id,decision:'REJECT'});assert.equal(rejected.request.status,'REJECTED_WAREHOUSE');
  await has(daily,'افزودن محصول توسط انبار رد شد');assert.equal(await input.inputValue(),'پیش‌نویس حفظ شود');assert.equal(await input.evaluate(el=>document.activeElement===el),true);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const stopped=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await stopped;}fs.rmSync(dir,{recursive:true,force:true});}
});
