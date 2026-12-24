'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('انبار: یادداشت و توضیحات واقعی در سفارش مشتری، فروشگاه و جزئی خوانا و کامل هستند',{skip:!exe,timeout:120000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-wh-notes-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('server exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),wh=await browser.newContext(),sales=await browser.newContext(),shop=await browser.newContext();
  const post=async(c,url,data)=>{const r=await c.request.post(base+url,{data});assert(r.ok(),`${url} ${r.status()} ${await r.text()}`);return r.json();};
  const get=async(c,url)=>{const r=await c.request.get(base+url);assert(r.ok(),`${url} ${r.status()}`);return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode,extra] of [['notes-wh','warehouse',{}],['notes-sales','sales',{}],['notes-shop','store',{storeName:'فروشگاه آزمایشی'}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [c,username] of [[wh,'notes-wh'],[sales,'notes-sales'],[shop,'notes-shop']])await post(c,'/api/login',{username,password:'Changed!2345'});
  const note='مهم: سفارش را با دقت آماده کنید.\nخط دوم <آزمایش> بدون حذف متن.';
  const description='توضیح مهم: محصول بسته‌بندی جداگانه داشته باشد و حتماً پیش از تحویل بررسی شود. متن طولانی برای خواندن کامل روی موبایل <نمونه>.';
  const items=[{productId:'p01',requestedQty:4,requestedUnit:'کیلوگرم',description},{productId:'p02',requestedQty:3,requestedUnit:'کیلوگرم'}];
  const day=require('../lib/business-day').businessDay(new Date());
  const remote=(await post(sales,'/api/orders/remote',{name:'مشتری انبار',phone:'09121112233',deliveryDate:day,scheduledTime:'00:00',dispatchPlace:'بابل',deliveryMode:'PICKUP',notes:note,items})).order;
  const daily=(await post(shop,'/api/store/orders',{notes:note,items})).order;
  const partial=(await post(shop,'/api/store/orders',{storeOrderKind:'PARTIAL',storePurpose:'STOCK',notes:note,items})).order;
  for(const order of [daily,partial])await post(sales,`/api/store/orders/${order.id}/quick-send`,{});
  const page=await wh.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('warehouse','incoming'));
  const check=async(locator,text,width,min=15)=>{
   await locator.scrollIntoViewIfNeeded();assert.equal(await locator.textContent(),text);assert.equal(await locator.locator('نمونه,آزمایش').count(),0,'escaped text must not become markup');
   const v=await locator.evaluate(el=>{const c=getComputedStyle(el),r=el.getBoundingClientRect();return {font:parseFloat(c.fontSize),weight:parseInt(c.fontWeight),color:c.color,whiteSpace:c.whiteSpace,overflow:c.overflow,scrollHeight:el.scrollHeight,clientHeight:el.clientHeight,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,left:r.left,right:r.right,viewport:innerWidth,doc:document.documentElement.scrollWidth};});
   assert(v.font>=min&&v.weight>=700,`font ${width}: ${JSON.stringify(v)}`);assert(v.scrollHeight<=v.clientHeight+1&&v.scrollWidth<=v.clientWidth+1,`clipped ${width}: ${JSON.stringify(v)}`);assert(v.left>=-1&&v.right<=v.viewport+1&&v.doc<=v.viewport+1,`outside viewport ${width}: ${JSON.stringify(v)}`);assert.notEqual(v.whiteSpace,'nowrap');
  };
  // Shared customer order detail shows both the order-level note and each line.
  await page.evaluate(id=>openOrderDetails(id),remote.id);
  for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});await check(page.locator('#modal .is-warehouse-detail .warehouse-order-note p'),note,width,16);await check(page.locator('#modal .is-warehouse-detail .warehouse-order-description'),description,width);}
  await page.evaluate(()=>closeModal());
  // Store incoming detail uses the same emphasis, without changing empty rows.
  await page.evaluate(id=>wh38StoreDetails(id),daily.id);
  for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});await check(page.locator('#modal .whd35-note p'),note,width,16);await check(page.locator('#modal .whd23-desc.has-order-description b'),description,width);assert.equal(await page.locator('#modal .whd23-desc.has-order-description').count(),1);}
  await page.evaluate(()=>closeModal());
  for(const order of [remote,daily,partial]){await post(wh,`/api/orders/${order.id}/warehouse/accept`,{});await post(wh,`/api/orders/${order.id}/warehouse/start-preparing`,{});}
  await page.evaluate(()=>go('warehouse','preparing'));const remoteFull=(await get(wh,`/api/orders/${remote.id}`)).order;await page.evaluate(o=>wh38Sheet(o),remoteFull);
  for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});await check(page.locator('.wh38-sheet>.whd-order-notes div'),note,width,16);await check(page.locator('.wh-prep-table .has-order-description'),description,width);assert.equal(await page.locator('.wh-prep-table .wh38-prep-desc:not(.has-order-description)').count(),1);const field=page.locator('[data-wh38-note]').first();assert(await field.isEditable());assert(await field.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=15));}
  // Editing and saving warehouse notes still persists the original value.
  await page.locator('[data-wh38-note]').first().fill('یادداشت واقعی انبار');await page.locator('[data-wh38-weight]').first().fill('2');await page.locator('[data-wh38-weight]').nth(1).fill('1');const saved=page.waitForResponse(r=>r.url().includes('/warehouse/draft')&&r.request().method()==='POST');await page.locator('[data-action=wh38-save-draft]').click();assert((await saved).ok());assert.equal((await get(wh,`/api/orders/${remote.id}`)).order.warehouseWeightDraft.items[0].note,'یادداشت واقعی انبار');
  for(const order of [daily,partial]){
   await page.evaluate(()=>go('warehouse','stores'));const full=(await get(wh,`/api/orders/${order.id}`)).order;await page.evaluate(o=>sr38Sheet(o),full);
   for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});await check(page.locator('.wh38-sheet>.whd-order-notes div'),note,width,16);await check(page.locator('.sr318-table .has-order-description').first(),description,width);assert.equal(await page.locator('.sr318-table .has-order-description').count(),1);assert(await page.locator('[data-sr-note-item]').first().isEditable());}
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
