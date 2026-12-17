'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('مدیر سوابق زمان کارتابل و تغییر مستند روز تحویل را می‌بیند',{skip:!process.env.BT_CHROMIUM_PATH,timeout:60000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-due-browser-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:process.env.BT_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),shop=await browser.newContext(),sales=await browser.newContext(),wh=await browser.newContext();
  const post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode,extra] of [['shop','store',{storeName:'فروشگاه'}],['sales','sales',{}],['warehouse','warehouse',{}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [ctx,username] of [[shop,'shop'],[sales,'sales'],[wh,'warehouse']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
  const order=(await post(shop,'/api/store/orders',{storeOrderKind:'BULK',items:[{productId:'p01',requestedQty:3,requestedUnit:'کیلوگرم'}]})).order,id=order.id;
  await post(sales,`/api/store/orders/${id}/quick-send`,{});await post(wh,`/api/orders/${id}/warehouse/accept`,{});
  const page=await admin.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('orders-history'));await page.evaluate(id=>openSalesHistory(id),id);
  await page.locator('[data-history-section=cartables] > summary').click();assert.match(await page.locator('#modal').innerText(),/شروع دوره پس از دریافت سفارش در انبار/);assert.match(await page.locator('#modal').innerText(),/فروش/);assert.match(await page.locator('#modal').innerText(),/انبار/);
  await page.locator('[data-history-shipping-day]').click();const form=page.locator('#shippingDayForm');await form.waitFor();const tomorrow=await page.evaluate(()=>{const d=new Date(businessToday()+'T12:00:00');d.setDate(d.getDate()+1);return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`});const jalali=await page.evaluate(day=>isoToJalali(day),tomorrow);await form.locator('[data-target=businessDay]').fill(jalali);await form.locator('[name=reason]').fill('تغییر برنامه آزمون');const response=page.waitForResponse(r=>r.url().endsWith('/shipping-day')&&r.request().method()==='PUT');await form.locator('[type=submit]').click();assert.equal((await response).status(),200);await page.locator('[data-history-section=cartables] > summary').click();await page.locator('[data-history-section=timeline] > summary').click();assert.match(await page.locator('#modal').innerText(),/تغییر تاریخ تحویل/);assert((await (await admin.request.get(base+`/api/orders/${id}`)).json()).order.shipmentBusinessDay===tomorrow);
  const pending=(await post(shop,'/api/store/orders',{storeOrderKind:'BULK',items:[{productId:'p01',requestedQty:3,requestedUnit:'کیلوگرم'}]})).order;
  await post(sales,`/api/store/orders/${pending.id}/quick-send`,{});
  const sp=await sales.newPage();sp.on('pageerror',e=>errors.push(e.message));await sp.goto(base,{waitUntil:'networkidle'});await sp.evaluate(()=>go('sales','stores'));
  await sp.evaluate(id=>openOrderDetails(id),pending.id);await sp.locator('#modal [data-action=edit-returned-order]').click();
  await sp.locator('[data-return-qty="0"]').fill('۹');await sp.locator('#preWarehouseNotes').fill('ویرایش آزمون');
  const edited=sp.waitForResponse(r=>r.url().endsWith('/pre-warehouse-edit')&&r.request().method()==='PUT');await sp.locator('[data-action=save-returned-order]').click();assert.equal((await edited).status(),200);
  const saved=(await (await sales.request.get(base+`/api/orders/${pending.id}`)).json()).order;assert.equal(saved.notes,'ویرایش آزمون');assert.equal(saved.items[0].requestedQty,9);
  await sp.evaluate(id=>openOrderDetails(id),id);await sp.locator('#modal [data-shipping-day]').waitFor();await sp.locator('#modal [data-shipping-day]').click();assert.match(await sp.locator('#shippingDayForm').innerText(),/ساعت ۱۷/);assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
