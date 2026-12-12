'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('admin creates and adds goods to one branch without exposing it to another branch',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-admin-branch-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),same=await browser.newContext(),other=await browser.newContext();
  const post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  const get=async(ctx,url)=>{const r=await ctx.request.get(base+url);assert(r.ok(),url+' '+r.status());return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  const users=[];for(const [name,branchNo] of [['shop2a',2],['shop2b',2],['shop2c',2],['shop3',3]])users.push((await post(admin,'/api/admin/users',{username:name,roleCode:'store',fullName:name,position:'تست',password:'Changed!2345',mustChangePassword:false,storeName:branchNo===2?'امیرکبیر':'شعبه دیگر',branchNo})).user);
  await post(same,'/api/login',{username:'shop2b',password:'Changed!2345'});await post(other,'/api/login',{username:'shop3',password:'Changed!2345'});
  const otherOrder=(await post(other,'/api/store/orders',{items:[{productId:'p01',requestedQty:1,requestedUnit:'کیلوگرم'}]})).order;
  const page=await admin.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('store','create'));
  await page.locator('#adminStoreBranch').selectOption('2');await page.locator('#adminStoreOwner option').nth(3).waitFor({state:'attached'});
  const options=await page.locator('#adminStoreOwner option').evaluateAll(nodes=>nodes.slice(1).map(x=>({value:x.value,text:x.textContent})));assert.equal(options.length,3);assert.equal(new Set(options.map(x=>x.text)).size,3,'account usernames distinguish same-branch options');for(const user of users.slice(0,3))assert(options.some(x=>x.value===user.id&&x.text.includes(user.username)));assert.match(await page.locator('#storeOrderForm').innerText(),/حساب‌های یک شعبه/);
  await page.locator('#adminStoreOwner').selectOption(users[0].id);const search=page.locator('[data-op-product-search="store-0"]');await search.fill('01');await page.locator('[data-op-suggest="store-0"] button').first().waitFor();await search.press('ArrowDown');await search.press('Enter');await page.locator('[data-op-qty="store-0"]').fill('3');
  const posted=page.waitForResponse(r=>r.url().endsWith('/api/store/orders')&&r.request().method()==='POST');await page.locator('#storeOrderForm [type=submit]').click();const response=await posted;assert.equal(response.status(),201);const order=(await response.json()).order;assert.equal(order.branchNo,2);assert.equal(order.storeId,users[0].id);assert.notEqual(order.id,otherOrder.id);
  await page.locator(`[data-store-order-id="${order.id}"]`).waitFor();assert.equal(await page.locator(`[data-store-order-id="${otherOrder.id}"]`).count(),0);
  assert((await get(same,'/api/store/orders')).orders.some(o=>o.id===order.id));assert(!(await get(other,'/api/store/orders')).orders.some(o=>o.id===order.id));assert.equal((await other.request.get(base+`/api/store/orders/${order.id}`)).status(),404);
  await post(admin,`/api/store/orders/${order.id}/quick-send`,{});
  const request=await post(admin,`/api/store/orders/${order.id}/addition-requests`,{items:[{productId:'p02',requestedQty:4,requestedUnit:'کیلوگرم'}]});await post(admin,`/api/sales/store-orders/${order.id}/additions/review`,{requestId:request.request.id,decision:'APPROVE'});await post(admin,`/api/warehouse/store-orders/${order.id}/additions/review`,{requestId:request.request.id,decision:'APPROVE'});
  const selected=(await get(same,`/api/store/orders/${order.id}`)).order,unrelated=(await get(other,`/api/store/orders/${otherOrder.id}`)).order;assert(selected.items.some(i=>i.productId==='p02'));assert(!unrelated.items.some(i=>i.productId==='p02'));
  await page.locator('#adminStoreBranch').selectOption('3');await page.locator(`[data-store-order-id="${otherOrder.id}"]`).waitFor();assert.equal(await page.locator(`[data-store-order-id="${order.id}"]`).count(),0);assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
