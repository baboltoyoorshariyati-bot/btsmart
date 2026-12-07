'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('شمارندهٔ زنده و تفکیک ورودی و تأییدشدهٔ جابجایی در فروش و انبار',{skip:!exe,timeout:120000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-transfer-tabs-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});
  const admin=await browser.newContext(),source=await browser.newContext(),dest=await browser.newContext(),sales=await browser.newContext(),warehouse=await browser.newContext();
  const post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  const get=async(ctx,url)=>{const r=await ctx.request.get(base+url);assert(r.ok());return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  const a=(await post(admin,'/api/admin/store-branches',{name:'فرستنده',branchNo:2})).branch,b=(await post(admin,'/api/admin/store-branches',{name:'مقصد',branchNo:3})).branch;
  for(const [username,roleCode,extra] of [['src','store',{branchId:a.id}],['dst','store',{branchId:b.id}],['sale','sales',{}],['wh-user','warehouse',{}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [ctx,username] of [[source,'src'],[dest,'dst'],[sales,'sale'],[warehouse,'wh-user']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
  const sp=await sales.newPage(),wp=await warehouse.newPage(),errors=[];for(const p of [sp,wp]){p.on('pageerror',e=>errors.push(e.message));await p.goto(base,{waitUntil:'networkidle'});}
  await sp.evaluate(()=>go('sales','stores'));await wp.evaluate(()=>go('warehouse','stores'));
  const salesBadge=sp.locator('[data-store-subtab=transfers] [data-transfer-work-count=sales]'),whBadge=wp.locator('[data-wh38-store-tab=transfers] [data-transfer-work-count=warehouse]');
  await salesBadge.waitFor();await whBadge.waitFor();assert.equal(await salesBadge.innerText(),'۰');assert.equal(await whBadge.innerText(),'۰');
  const t=(await post(source,'/api/store/transfers',{destinationBranchId:b.id,sendDate:'2026-11-18',items:[{productId:'p01',kg:1,price:1000}]})).transfer;
  await post(dest,`/api/store/transfers/${t.id}/review`,{decision:'APPROVE',revision:1,physicalReceipt:true});
  await sp.waitForFunction(()=>document.querySelector('[data-store-subtab=transfers] [data-transfer-work-count=sales]')?.textContent==='۱',null,{timeout:15000});
  assert.equal((await get(sales,'/api/workload')).counts.salesTransferIncoming,1);assert.equal((await get(warehouse,'/api/workload')).counts.warehouseTransferIncoming,0);
  await sp.locator('#railNav [data-cartable=stores] .nav-badge').waitFor({timeout:15000});
  await sp.locator('[data-store-subtab=transfers]').click();await sp.locator(`[data-transfer-open="${t.id}"]`).waitFor();
  assert.equal(await sp.locator('[data-transfer-tab=incoming]').getAttribute('aria-selected'),'true');
  for(const page of [sp,wp]){if(page===wp){await wp.locator('[data-wh38-store-tab=transfers]').click();await wp.locator('[data-transfer-tab=incoming]').waitFor();}for(const width of [1280,390,320]){await page.setViewportSize({width,height:900});const g=await page.locator('.transfer-role-tabs').evaluate(el=>{const b=[...el.querySelectorAll('button')].map(x=>x.getBoundingClientRect());return {orientation:el.getAttribute('aria-orientation'),direction:getComputedStyle(el).flexDirection,first:b[0].toJSON(),second:b[1].toJSON(),overflow:document.documentElement.scrollWidth-innerWidth};});assert.equal(g.orientation,'horizontal');assert.equal(g.direction,'row');assert(Math.abs(g.second.top-g.first.top)<=1,JSON.stringify(g));assert(g.second.right<=g.first.left+1||g.first.right<=g.second.left+1,JSON.stringify(g));assert(g.overflow<=1,JSON.stringify(g));}await page.setViewportSize({width:1280,height:900});}
  await sp.setViewportSize({width:1280,height:900});await sp.locator(`[data-transfer-open="${t.id}"]`).click();sp.once('dialog',d=>d.accept());
  const approve=sp.waitForResponse(r=>r.url().endsWith(`/api/sales/transfers/${t.id}/review`)&&r.request().method()==='POST');await sp.locator('[data-tr-modal=approve]').click();assert.equal((await approve).status(),200);
  await sp.waitForFunction(()=>document.querySelector('[data-store-subtab=transfers] [data-transfer-work-count=sales]')?.textContent==='۰');
  assert.equal(await sp.locator(`[data-transfer-open="${t.id}"]`).count(),0);await sp.locator('[data-transfer-tab=approved]').click();await sp.locator(`[data-transfer-open="${t.id}"]`).waitFor();
  await wp.waitForFunction(()=>document.querySelector('[data-wh38-store-tab=transfers] [data-transfer-work-count=warehouse]')?.textContent==='۱',null,{timeout:15000});
  assert.equal((await get(warehouse,'/api/workload')).counts.warehouseTransferIncoming,1);await wp.locator('#railNav [data-cartable=stores] .nav-badge').waitFor({timeout:15000});
  await wp.locator('[data-wh38-store-tab=transfers]').click();await wp.locator(`[data-transfer-open="${t.id}"]`).waitFor();
  assert.equal(await wp.locator('[data-transfer-tab=incoming]').getAttribute('aria-selected'),'true');assert.equal(await wp.locator('.transfer-role-tabs').evaluate(el=>getComputedStyle(el).flexDirection),'row');
  await wp.locator(`[data-transfer-open="${t.id}"]`).click();wp.once('dialog',d=>d.accept());const final=wp.waitForResponse(r=>r.url().endsWith(`/api/warehouse/transfers/${t.id}/review`)&&r.request().method()==='POST');await wp.locator('[data-tr-modal=approve]').click();assert.equal((await final).status(),200);
  await wp.waitForFunction(()=>document.querySelector('[data-wh38-store-tab=transfers] [data-transfer-work-count=warehouse]')?.textContent==='۰');assert.equal(await wp.locator(`[data-transfer-open="${t.id}"]`).count(),0);
  await wp.locator('[data-transfer-tab=approved]').click();await wp.locator(`[data-transfer-open="${t.id}"]`).click();await wp.locator('#modal [data-tr-modal=print]').waitFor();
  assert.equal((await get(warehouse,'/api/workload')).counts.warehouseTransferIncoming,0);
  // Completed notifications open the approved tab, not an empty incoming list.
  const notices=(await get(sales,'/api/notifications')).notifications,notice=notices.find(n=>n.entityId===t.id&&n.type==='STORE_TRANSFER_COMPLETED');assert(notice);
  await sp.evaluate(()=>closeModal());await sp.locator('[data-transfer-tab=incoming]').click();assert(await sp.evaluate(n=>openNotificationTarget(n.id,n.type,n.targetRole,n.entityType,n.entityId),notice));await sp.locator('#modal [data-tr-modal=print]').waitFor();assert.equal(await sp.locator('[data-transfer-tab=approved]').getAttribute('aria-selected'),'true');
  // An approval on an old revision must not classify the corrected document as approved.
  const customer=(await post(source,'/api/store/transfers',{destinationType:'CUSTOMER',customerName:'مشتری آزمایشی',sendDate:'2026-11-18',items:[{productId:'p01',kg:2,price:1000}]})).transfer;
  const pendingNotice=(await get(sales,'/api/notifications')).notifications.find(n=>n.entityId===customer.id&&n.type==='STORE_TRANSFER_CUSTOMER_PENDING');assert(pendingNotice);
  await post(sales,'/api/notifications/read',{id:pendingNotice.id});assert.equal((await get(sales,'/api/workload')).counts.salesTransferIncoming,1);
  assert.equal((await get(admin,'/api/workload')).counts.salesTransferIncoming,1);
  await post(sales,`/api/sales/transfers/${customer.id}/review`,{decision:'APPROVE',revision:1});
  assert.equal((await get(admin,'/api/workload')).counts.warehouseTransferIncoming,1);
  await post(warehouse,`/api/warehouse/transfers/${customer.id}/review`,{decision:'RETURN',reason:'اصلاح مقدار',revision:1});
  const revise=await source.request.put(base+`/api/store/transfers/${customer.id}`,{data:{revision:1,customerName:'مشتری آزمایشی',sendDate:'2026-11-18',items:[{productId:'p01',kg:3,price:1000}]}});assert(revise.ok(),await revise.text());assert.equal((await revise.json()).transfer.revision,2);
  assert.equal((await get(admin,'/api/workload')).counts.salesTransferIncoming,1);assert.equal((await get(admin,'/api/workload')).counts.warehouseTransferIncoming,0);
  await sp.evaluate(async()=>{closeModal();await document.querySelector('[data-transfer-panel]')._transferRefresh();});
  await sp.locator('[data-transfer-tab=approved]').click();assert.equal(await sp.locator(`[data-transfer-open="${customer.id}"]`).count(),0);
  await sp.locator('[data-transfer-tab=incoming]').click();await sp.locator(`[data-transfer-open="${customer.id}"]`).click();await sp.locator('#modal [data-tr-modal=approve]').waitFor();
  await wp.evaluate(async()=>{closeModal();await document.querySelector('[data-transfer-panel]')._transferRefresh();});
  await wp.locator('[data-transfer-tab=approved]').click();assert.equal(await wp.locator(`[data-transfer-open="${customer.id}"]`).count(),0);
  await wp.locator('[data-transfer-tab=incoming]').click();await wp.locator(`[data-transfer-open="${customer.id}"]`).click();assert.equal(await wp.locator('#modal [data-tr-modal=approve]').count(),0);
  const adminPage=await admin.newPage();adminPage.on('pageerror',e=>errors.push(e.message));await adminPage.goto(base,{waitUntil:'networkidle'});
  const adminNotice=(await get(admin,'/api/notifications')).notifications.find(n=>n.entityId===customer.id&&n.type==='STORE_TRANSFER_CUSTOMER_PENDING');assert(adminNotice);
  assert(await adminPage.evaluate(n=>openNotificationTarget(n.id,n.type,n.targetRole,n.entityType,n.entityId),adminNotice));await adminPage.locator('#modal [data-tr-modal=approve]').waitFor();assert.equal(await adminPage.locator('[data-transfer-tab=incoming]').getAttribute('aria-selected'),'true');
  const adminStoreNotice=(await get(admin,'/api/notifications')).notifications.find(n=>n.entityId===customer.id&&n.type==='STORE_TRANSFER_RETURNED');assert(adminStoreNotice);
  assert(await adminPage.evaluate(n=>openNotificationTarget(n.id,n.type,n.targetRole,n.entityType,n.entityId),adminStoreNotice));await adminPage.locator('#modal').waitFor();assert.match(await adminPage.locator('#modal').innerText(),/نسخه ۲/);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
