'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('کارتابل تولید مستقل است و فقط اقلام غیرمالی سفارش‌های ارسالی را نمایش می‌دهد',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-prod-browser-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),prod=await browser.newContext(),shop=await browser.newContext(),sales=await browser.newContext();
  const post=async(ctx,url,data={})=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode,extra] of [['prod','production',{}],['shop','store',{storeName:'شعبه تست',branchNo:3}],['sales','sales',{}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [ctx,username] of [[shop,'shop'],[sales,'sales']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
  const a=(await post(shop,'/api/store/orders',{items:[{productId:'p01',requestedQty:7,requestedUnit:'کیلوگرم'}]})).order;
  await post(sales,`/api/store/orders/${a.id}/quick-send`);
  const pending=(await post(shop,'/api/store/orders',{items:[{productId:'p01',requestedQty:11,requestedUnit:'کیلوگرم'}]})).order;
  const errors=[],page=await prod.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.fill('#username','prod');await page.fill('#password','Changed!2345');await page.click('#loginForm button[type=submit]');
  await page.locator('[data-production-products] tr').first().waitFor();assert.match(await page.locator('#pageTitle').innerText(),/داشبورد تولید/);
  assert.equal(await page.locator('[data-production-total-orders]').innerText(),'۱');assert.match(await page.locator('[data-production-products]').innerText(),/۷/);
  assert.equal(await page.locator('#bell').isVisible(),false);assert.doesNotMatch(await page.locator('#content').innerText(),/قیمت|پرداخت|تسویه|ریال/);
  assert.equal((await page.evaluate(async()=>fetch('/api/orders').then(r=>r.status))),403);
  // On a failed refresh the last good values stay visible.
  await page.route('**/api/production/today-stats',r=>r.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'تست'})}));
  await page.evaluate(()=>refreshProductionDashboard(document.querySelector('#productionDashboard'),document.querySelector('#productionDashboardError')));
  assert.equal(await page.locator('[data-production-total-orders]').innerText(),'۱');assert.equal(await page.locator('#productionDashboardError').isVisible(),true);await page.unroute('**/api/production/today-stats');
  await post(sales,`/api/store/orders/${pending.id}/quick-send`);
  await page.waitForFunction(()=>document.querySelector('[data-production-total-orders]')?.textContent==='۲',null,{timeout:22000});
  assert.equal(await page.locator('[data-production-total-orders]').innerText(),'۲');assert.match(await page.locator('[data-production-products]').innerText(),/۱۸/);assert.equal(await page.locator('#productionDashboardError').isVisible(),false);
  await page.setViewportSize({width:375,height:800});assert.equal(await page.locator('[data-production-products] tr').count(),1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.locator('#content [data-cartable=orders]').click();await page.locator('#productionResults article').first().waitFor();assert.equal(await page.locator('#productionResults article').count(),2);
  assert.equal(await page.locator('#productionSearch button').count(),3);assert.equal(await page.locator('#productionResults button').count(),0);
  await page.fill('#productionQuery','پیدا نشد');await page.click('#productionSearch button[type=submit]');await page.getByText('سفارشی یافت نشد.').waitFor();
  await page.fill('#productionQuery','');await page.click('#productionSearch button[type=submit]');await page.locator('#productionResults article').first().waitFor();
  const ap=await admin.newPage();ap.on('pageerror',e=>errors.push(e.message));await ap.goto(base,{waitUntil:'networkidle'});await ap.locator('[data-admin-cartable=production]').click();await ap.locator('[data-production-products] tr').first().waitFor();assert.equal(await ap.locator('[data-production-total-orders]').innerText(),'۲');
  await ap.locator('#content [data-cartable=orders]').click();await ap.locator('#productionResults article').first().waitFor();assert.equal(await ap.locator('#productionResults article').count(),2);
  await ap.locator('[data-admin-home]').click();await ap.locator('[data-page=users]').click();await ap.locator('[data-adm=\"user-new\"]').click();await ap.locator('#admUserForm select[name=roleCode]').selectOption('production');assert.equal(await ap.locator('#admUserForm select[name=roleCode]').inputValue(),'production');
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
