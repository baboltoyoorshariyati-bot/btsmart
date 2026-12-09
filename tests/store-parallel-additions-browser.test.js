'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('درخواست‌های هم‌زمان افزودن محصول مستقل در فروشگاه، فروش و انبار پیگیری می‌شوند',{skip:!exe,timeout:120000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-parallel-add-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),shop=await browser.newContext(),sales=await browser.newContext(),wh=await browser.newContext();
  const post=async(ctx,url,data={})=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode,extra] of [['shop','store',{storeName:'فروشگاه',branchNo:3}],['sales','sales',{}],['warehouse','warehouse',{}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [ctx,username] of [[shop,'shop'],[sales,'sales'],[wh,'warehouse']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
  const order=(await post(shop,'/api/store/orders',{storeOrderKind:'PARTIAL',storePurpose:'STOCK',items:[{productId:'p01',requestedQty:3,requestedUnit:'کیلوگرم'}]})).order,id=order.id,add=`/api/store/orders/${id}/addition-requests`;
  await post(sales,`/api/store/orders/${id}/quick-send`);await post(wh,`/api/orders/${id}/warehouse/accept`);await post(wh,`/api/orders/${id}/store-run/weights`,{run:1,items:[{itemId:order.items[0].id,deliveredKg:2}]});
  const first=(await post(shop,add,{items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'}]})).request;
  const errors=[],page=await shop.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('store','registered'));await page.locator(`[data-store-order-id="${id}"]`).waitFor();await page.evaluate(id=>openStoreOrderDetails(id),id);
  const modal=page.locator('#modal'),addButton=modal.locator('[data-action=store-request-addition]');assert.equal(await addButton.isEnabled(),true);assert.match(await modal.locator('[data-store-addition-history]').innerText(),/در انتظار فروش/);
  await addButton.click();const search=modal.locator('[data-op-product-search="storeaddition-0"]');await search.fill('02');await modal.locator('[data-op-suggest="storeaddition-0"] button').first().waitFor();await search.press('ArrowDown');await search.press('Enter');await modal.locator('[data-op-qty="storeaddition-0"]').fill('4');const posted=page.waitForResponse(r=>r.url().endsWith('/addition-requests')&&r.request().method()==='POST');await modal.locator('#storeAdditionForm [type=submit]').click();const response=await posted;assert.equal(response.status(),201);const second=(await response.json()).request;
  const third=(await post(shop,add,{items:[{productId:'p03',requestedQty:1,requestedUnit:'کیلوگرم'}]})).request;
  await page.evaluate(id=>openStoreOrderDetails(id),id);assert.equal(await modal.locator('[data-store-addition-history] tbody tr').count(),3);assert.equal(await modal.locator('[data-action=store-request-addition]').isEnabled(),true);await page.locator('#modal .modal-close').click();
  const sp=await sales.newPage();sp.on('pageerror',e=>errors.push(e.message));sp.on('dialog',d=>d.accept());await sp.goto(base,{waitUntil:'networkidle'});await sp.evaluate(()=>go('sales','stores'));
  const salesRows=sp.locator(`[data-store-addition-sales="${id}"]`);await salesRows.first().waitFor();assert.equal(await salesRows.count(),3);
  const salesRow=rid=>sp.locator(`[data-store-addition-sales="${id}"][data-request="${rid}"]`);
  await sp.evaluate(()=>refreshIndicators());const notice=(await (await sales.request.get(base+'/api/notifications')).json()).notifications.find(n=>n.type==='STORE_ADDITION_REQUESTED'&&n.entityId===id&&n.requestId===second.id);assert(notice);
  assert.equal(await sp.evaluate(n=>openNotificationTarget(n.id,n.type,'sales',n.entityType,n.entityId),notice),true);assert.equal(await salesRow(second.id).evaluate(el=>el.classList.contains('notif-target-highlight')),true);
  async function review(p,row,decision){await row.locator('[data-action=store-addition-open]').click();await p.locator('#modal .store-addition-review').waitFor();const response=p.waitForResponse(r=>r.url().endsWith('/additions/review')&&r.request().method()==='POST');await p.locator(`#modal [data-addition-decision=${decision}]`).click();assert.equal((await response).status(),200);await p.locator('#modal .store-addition-review').waitFor({state:'detached'});}
  await review(sp,salesRow(second.id),'APPROVE');await review(sp,salesRow(third.id),'APPROVE');assert.equal(await salesRow(first.id).count(),1);
  const blocked=await wh.request.post(base+`/api/orders/${id}/store-run/send-run`,{data:{run:1}});assert.equal(blocked.status(),409);
  const wp=await wh.newPage();wp.on('pageerror',e=>errors.push(e.message));wp.on('dialog',d=>d.accept());await wp.goto(base,{waitUntil:'networkidle'});await wp.evaluate(()=>go('warehouse','stores'));
  const warehouseRows=wp.locator(`[data-store-addition-warehouse="${id}"]`);await warehouseRows.first().waitFor();assert.equal(await warehouseRows.count(),2);
  const whRow=rid=>wp.locator(`[data-store-addition-warehouse="${id}"][data-request="${rid}"]`);
  await wp.evaluate(()=>refreshIndicators());const whNotice=(await (await wh.request.get(base+'/api/notifications')).json()).notifications.find(n=>n.type==='STORE_ADDITION_APPROVED'&&n.entityId===id&&n.requestId===third.id);assert(whNotice);
  assert.equal(await wp.evaluate(n=>openNotificationTarget(n.id,n.type,'warehouse',n.entityType,n.entityId),whNotice),true);assert.equal(await whRow(third.id).evaluate(el=>el.classList.contains('notif-target-highlight')),true);
  await review(wp,whRow(third.id),'REJECT');await review(wp,whRow(second.id),'APPROVE');
  let saved=(await (await shop.request.get(base+`/api/store/orders/${id}`)).json()).order;assert.deepEqual(saved.storeAdditionRequests.map(r=>r.status),['PENDING_SALES','ACCEPTED','REJECTED_WAREHOUSE']);assert.equal(saved.items.length,2);assert.equal(saved.items[0].runR1[0].kg,2);
  const stillBlocked=await wh.request.post(base+`/api/orders/${id}/store-run/send-run`,{data:{run:1}});assert.equal(stillBlocked.status(),409);
  await review(sp,salesRow(first.id),'REJECT');saved=(await (await shop.request.get(base+`/api/store/orders/${id}`)).json()).order;assert.deepEqual(saved.storeAdditionRequests.map(r=>r.status),['REJECTED_SALES','ACCEPTED','REJECTED_WAREHOUSE']);
  await page.evaluate(id=>openStoreOrderDetails(id),id);const history=modal.locator('[data-store-addition-history]');assert.match(await history.locator(`[data-addition-request="${first.id}"]`).innerText(),/رد توسط فروش/);assert.match(await history.locator(`[data-addition-request="${second.id}"]`).innerText(),/تأیید انبار شد/);assert.match(await history.locator(`[data-addition-request="${third.id}"]`).innerText(),/رد توسط انبار/);assert.equal(await modal.locator('[data-action=store-request-addition]').isEnabled(),true);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const stopped=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await stopped;}fs.rmSync(dir,{recursive:true,force:true});}
});
