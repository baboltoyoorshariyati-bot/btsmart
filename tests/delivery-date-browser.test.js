'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const executablePath=process.env.BT_CHROMIUM_PATH;
test('مرورگر: ثبت فقط با تاریخ تحویل و نمایش صحیح بدون ساعت ساختگی', {skip:!executablePath,timeout:120000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-delivery-browser-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});const ctx=await browser.newContext({viewport:{width:390,height:850},timezoneId:'Asia/Tehran'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const post=async(url,data)=>{const r=await ctx.request.post(base+url,{data});assert.ok(r.ok(),`${url}: ${r.status()} ${await r.text()}`);return r.json();};
  await post('/api/login',{username:'admin',password:'Initial!2345'});await post('/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  await page.goto(base+'/',{waitUntil:'networkidle'});await page.evaluate(()=>go('sales','future'));const form=page.locator('#futureOrderFormV25');await form.waitFor();
  const date=form.locator('[data-target=deliveryDate]');assert.notEqual(await date.getAttribute('required'),null);
  assert.equal(await form.locator('[name=scheduledDate]').count(),0);assert.equal(await form.locator('[name=scheduledTime]').count(),0);
  await date.fill('۱۴۰۵/۹۹/۹۹');assert.equal(await date.evaluate(el=>el.validity.valid),false);
  await date.click();await page.locator('#jalaliCalendarPopover .jalali-cal-day[data-iso]').first().waitFor();
  await page.locator('#jalaliCalendarPopover [data-cal=next]').click();const choice=page.locator('#jalaliCalendarPopover .jalali-cal-day[data-iso]').first();const chosen=await choice.getAttribute('data-iso');await choice.click();
  assert.equal(await form.locator('[name=deliveryDate]').inputValue(),chosen);
  await form.locator('[name=name]').fill('مشتری تحویل');await form.locator('[name=phone]').fill('09121112233');await form.locator('[data-delivery-mode]').selectOption('PICKUP');assert.equal(await form.locator('[name=dispatchPlace]').isVisible(),false);
  const search=page.locator('[data-op-product-search="future-0"]');await search.fill('01');await page.locator('[data-op-suggest="future-0"] button').first().waitFor();await search.press('ArrowDown');await search.press('Enter');await page.locator('[data-op-qty="future-0"]').fill('2');
  let response=page.waitForResponse(r=>r.url().endsWith('/api/orders/remote')&&r.request().method()==='POST');await form.locator('[type=submit]').click();response=await response;assert.equal(response.status(),201,await response.text());const order=(await response.json()).order;assert.equal(order.deliveryDate,chosen);assert.equal(order.scheduledAt,`${chosen}T08:00`);assert.equal(order.warehouseEntryByDeliveryDay,true);assert.equal(order.status,'SCHEDULED_REMOTE');
  await page.evaluate(id=>openSalesHistory(id),order.id);
  const history=page.locator('#modal .sales-history-detail');await history.waitFor();
  const delivery=history.locator('.sales-history-overview-grid > div').filter({has:page.locator('small', {hasText:'تاریخ تحویل'})});
  assert.equal((await delivery.locator('b').innerText()).trim(),await page.evaluate(date=>dateLabel(date),chosen));
  assert.doesNotMatch(await delivery.innerText(),/۰۳:۳۰|03:30/);
  await history.locator('[data-history-section=order] > summary').click();assert.match(await history.innerText(),/روز کاری ورود به انبار/);
  await page.locator('#modal [data-action=close-modal]').first().click();
  const row=page.locator(`#futureOrderListV25 .fx-table-row[data-order="${order.id}"]`);await row.waitFor();assert.equal((await row.locator('[data-label="تاریخ تحویل"]').innerText()).trim(),await page.evaluate(date=>dateLabel(date),chosen));assert.equal((await row.locator('[data-label="موعد کاری"]').innerText()).trim(),await page.evaluate(date=>dateLabel(date),chosen));
  await row.locator('[data-action=order-details]').click();await page.locator('#modal [data-future-detail=edit]').click();const edit=page.locator('#remoteFullEdit');await edit.waitFor();assert.equal(await edit.locator('[name=deliveryDate]').inputValue(),chosen);assert.equal(await edit.locator('[name=scheduledDate]').count(),0);
  const underlyingBefore=await page.locator('#futureOrderFormV25 [name=deliveryDate]').inputValue();await edit.locator('[data-target=deliveryDate]').click();await page.locator('#jalaliCalendarPopover [data-cal=next]').click();const another=page.locator(`#jalaliCalendarPopover .jalali-cal-day[data-iso]:not([data-iso="${chosen}"])`).first();const changed=await another.getAttribute('data-iso');await another.click();assert.equal(await edit.locator('[name=deliveryDate]').inputValue(),changed);assert.equal(await page.locator('#futureOrderFormV25 [name=deliveryDate]').inputValue(),underlyingBefore);
  response=page.waitForResponse(r=>r.url().endsWith(`/api/orders/${order.id}/remote`)&&r.request().method()==='PUT');await edit.locator('[type=submit]').click();response=await response;assert.equal(response.status(),200);const edited=(await response.json()).order;assert.equal(edited.deliveryDate,changed);assert.equal(edited.scheduledBusinessDay,changed);
  const day=await page.evaluate(()=>today());const due=(await post('/api/orders/remote',{name:'مشتری انبار',phone:'09125556677',dispatchPlace:'بابل',deliveryMode:'PICKUP',scheduledDate:day,scheduledAt:`${day}T00:00`,deliveryDate:changed,items:[{productId:'p01',requestedQty:2,requestedUnit:'کیلوگرم'}]})).order;
  await page.evaluate(()=>go('warehouse','incoming'));const incoming=page.locator('.wh-orders-table tbody tr').filter({has:page.locator(`[data-id="${due.id}"]`)});await incoming.waitFor();assert.match(await page.locator('.wh-orders-table thead').innerText(),/موعد کاری/);assert.match(await page.locator('.wh-orders-table thead').innerText(),/تاریخ ثبت/);assert.doesNotMatch(await page.locator('.wh-orders-table thead').innerText(),/تاریخ تحویل/);assert.ok((await incoming.locator('td').nth(3).innerText()).trim().length>0,'ستون تاریخ ثبت خالی است');assert.equal(await incoming.locator('[data-action=wh38-accept]').count(),0);await incoming.locator('[data-action=wh38-order-details]').click();await page.locator('[data-wh-accept-order]').click();await page.locator('#modal.open').waitFor({state:'detached'});
  await page.evaluate(()=>go('warehouse','preparing'));const preparing=page.locator('.wh-orders-table tbody tr').filter({has:page.locator(`[data-id="${due.id}"]`)});await preparing.waitFor();assert.ok((await preparing.locator('td').nth(3).innerText()).trim().length>0,'ستون تاریخ ثبت خالی است');await preparing.locator('[data-action=wh38-start]').click();await page.locator('.wh38-sheet').waitFor();assert.equal(await page.locator('.wh38-sheet-delivery-date').count(),0);
  const rendered=await page.evaluate(()=>{
   const o={id:'legacy-date',createdAt:'2026-12-05T09:00:00Z',scheduledBusinessDay:'2026-12-07',scheduledDate:'2026-12-05',deliveryDate:'2026-12-05'};
   const el=document.createElement('div');el.innerHTML=wh38OrdersTable([o],'preparing');
   const future={...o,orderType:'REMOTE',remoteEntryMode:'FUTURE',deliveryDate:null,items:[]};
   return {due:el.querySelector('[data-label="موعد کاری"]').innerText,registered:el.querySelector('[data-label="تاریخ ثبت"]').innerText,hasDelivery:!!el.querySelector('[data-label="تاریخ تحویل"]'),expected:dateLabel('2026-12-07'),saved:o.deliveryDate,missing:futureOrderRowsV25([future]),selected:futureOrderRowsV25([{...future,deliveryDate:'2026-12-07'}])};
  });
  assert.equal(rendered.due.trim(),rendered.expected);assert(rendered.registered);assert.equal(rendered.hasDelivery,false);assert.equal(rendered.saved,'2026-12-05');assert.doesNotMatch(rendered.missing,/تاریخ تحویل/);assert.match(rendered.selected,/تاریخ تحویل/);
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const stopped=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await stopped;}fs.rmSync(dir,{recursive:true,force:true});}
});
