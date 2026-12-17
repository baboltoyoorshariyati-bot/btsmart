'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('فروش لغو تک ردیف فروشگاه و مشتری را پیش از سند ثبت می‌کند',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-line-ui-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
 browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),sales=await browser.newContext(),wh=await browser.newContext(),shop=await browser.newContext(),gate=await browser.newContext();const post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
 await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});for(const [username,roleCode,extra] of [['line-sales','sales',{}],['line-wh','warehouse',{}],['line-gate','gate',{}],['line-shop','store',{storeName:'شعبه ۱ حمزه کلا'}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});for(const [ctx,username] of [[sales,'line-sales'],[wh,'line-wh'],[gate,'line-gate'],[shop,'line-shop']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
 const items=['p01','p02'].map(productId=>({productId,requestedQty:5,requestedUnit:'کیلوگرم'})),day=require('../lib/business-day').businessDay(new Date());
 const customer=(await post(sales,'/api/orders/remote',{name:'مشتری',phone:'09121112233',deliveryDate:day,scheduledTime:'00:00',deliveryMode:'PICKUP',items})).order,store=(await post(shop,'/api/store/orders',{items})).order;await post(sales,`/api/store/orders/${store.id}/quick-send`,{});for(const o of [customer,store]){await post(wh,`/api/orders/${o.id}/warehouse/accept`,{});await post(wh,`/api/orders/${o.id}/warehouse/start-preparing`,{});}
 const page=await sales.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('sales','flow'));
 for(const o of [customer,store]){await page.evaluate(id=>openOrderDetails(id),o.id);const b=page.locator('#modal [data-cancel-order-line]');await b.waitFor();await b.click();const form=page.locator('#cancelOrderLine');await form.locator('[name=itemId]').selectOption(o.items[0].id);await form.locator('[name=reason]').fill('اشتباه در ثبت محصول');const response=page.waitForResponse(r=>r.url().endsWith(`/api/orders/${o.id}/items/${o.items[0].id}/cancel-before-document`)&&r.request().method()==='POST');await form.locator('[type=submit]').click();assert.equal((await response).status(),200);await page.locator('#modal .row-cancelled').waitFor();const updated=await (await sales.request.get(base+`/api/orders/${o.id}`)).json();assert.equal(updated.order.items.find(i=>i.id===o.items[0].id).itemStatus,'CANCELLED');assert.notEqual(updated.order.items.find(i=>i.id===o.items[1].id).itemStatus,'CANCELLED');await page.evaluate(()=>closeModal());}
 // The last customer line opens the whole-order workflow, not another line deletion.
 const stale=await sales.request.post(base+`/api/orders/${customer.id}/cancel-remote`,{data:{reason:'تست',confirmedNoGoods:true,lastItemCancellation:true,expectedOrderId:customer.id,expectedItemId:customer.items[1].id,expectedUpdatedAt:'stale'}});assert.equal(stale.status(),409);
 await page.evaluate(id=>openOrderDetails(id),customer.id);await page.locator('#modal [data-cancel-order-line]').click();
 const last=page.locator('#lastItemWholeOrder');await last.locator('[name=reason]').fill('انصراف مشتری');await last.locator('[name=confirmedNoGoods]').check();
 const wholeResponse=page.waitForResponse(r=>r.url().endsWith(`/api/orders/${customer.id}/cancel-remote`)&&r.request().method()==='POST');await last.locator('[type=submit]').click();assert.equal((await wholeResponse).status(),200);
 const cancelled=await (await sales.request.get(base+`/api/orders/${customer.id}`)).json();assert.equal(cancelled.order.status,'CANCELLED');
 // A store order still at sales goes through its existing whole-order cancellation.
 const shopOrder=(await post(shop,'/api/store/orders',{items:[items[0]]})).order;
 await page.evaluate(id=>openOrderDetails(id),shopOrder.id);await page.locator('#modal [data-cancel-order-line]').click();
 const shopForm=page.locator('#lastItemWholeOrder');await shopForm.locator('[name=reason]').fill('انصراف فروشگاه');await shopForm.locator('[name=confirmedNoGoods]').check();
 const shopResponse=page.waitForResponse(r=>r.url().endsWith(`/api/sales/store-orders/${shopOrder.id}/cancel`)&&r.request().method()==='POST');await shopForm.locator('[type=submit]').click();assert.equal((await shopResponse).status(),200);
 assert.equal((await (await sales.request.get(base+`/api/orders/${shopOrder.id}`)).json()).order.status,'CANCELLED');
 // A last store line at warehouse enters the existing return-to-sales and
 // whole-order cancellation flow; it must not leave the order merely referred.
 await page.evaluate(id=>openOrderDetails(id),store.id);await page.locator('#modal [data-cancel-order-line]').click();
 const warehouseForm=page.locator('#lastItemWholeOrder');await warehouseForm.locator('[name=reason]').fill('انصراف فروشگاه');await warehouseForm.locator('[name=confirmedNoGoods]').check();
 const referred=page.waitForResponse(r=>r.url().endsWith(`/api/orders/${store.id}/return-sales`)&&r.request().method()==='POST');
 const warehouseCancelled=page.waitForResponse(r=>r.url().endsWith(`/api/sales/store-orders/${store.id}/cancel`)&&r.request().method()==='POST');
 await warehouseForm.locator('[type=submit]').click();assert.equal((await referred).status(),200);assert.equal((await warehouseCancelled).status(),200);
 assert.equal((await (await sales.request.get(base+`/api/orders/${store.id}`)).json()).order.status,'CANCELLED');
 // Onsite whole cancellation retains the gate's no-goods exit workflow.
 const visit=(await post(gate,'/api/visits',{name:'مشتری حضوری',phone:'09121112244',noVehicle:true})).visit;
 const onsite=(await post(sales,'/api/orders',{visitId:visit.id,deliveryMode:'PICKUP',items:[items[0]]})).order;
 await page.evaluate(id=>openOrderDetails(id),onsite.id);await page.locator('#modal [data-cancel-order-line]').click();
 const onsiteForm=page.locator('#lastItemWholeOrder');await onsiteForm.locator('[name=reason]').fill('انصراف');await onsiteForm.locator('[name=confirmedNoGoods]').check();
 const onsiteResponse=page.waitForResponse(r=>r.url().endsWith(`/api/visits/${visit.id}/cancel-onsite`)&&r.request().method()==='POST');await onsiteForm.locator('[type=submit]').click();assert.equal((await onsiteResponse).status(),200);
 assert.equal((await (await sales.request.get(base+`/api/orders/${onsite.id}`)).json()).order.status,'CANCELLED');
 assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
