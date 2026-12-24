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
  assert.equal(await page.locator('#productionSearch button').count(),3);assert.equal(await page.locator('#productionResults [data-production-details]').count(),2);for(const asset of ['/production-orders.css','/order-history.css','/action-availability.css']){const response=await page.request.get(base+asset);assert.equal(response.status(),200,asset);assert.match(response.headers()['content-type'],/text\/css/);}assert.equal(await page.locator('#productionResults article').first().evaluate(el=>getComputedStyle(el).display),'grid');assert.equal(await page.locator('#productionSearch').evaluate(el=>getComputedStyle(el).display),'grid');
  for(const width of [320,768,1024,1366]){
   await page.setViewportSize({width,height:850});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`document overflow ${width}`);
   const card=page.locator('#productionResults article').first(),button=card.locator('[data-production-details]');assert.equal(await button.isVisible(),true);assert.equal(await card.locator('li').count(),0);const boxes=await card.evaluate(el=>{const c=el.getBoundingClientRect();return [...el.querySelectorAll(':scope > *')].map(x=>{const r=x.getBoundingClientRect();return [r.left>=c.left-1,r.right<=c.right+1]})});assert(boxes.every(x=>x.every(Boolean)),`card overflow ${width}`);
   await button.click();const details=page.locator('#modal .production-detail');await details.waitFor();assert.match(await details.innerText(),/اقلام و مقدار درخواستی/);assert.match(await details.innerText(),/۱۱|۷/);assert.match(await details.innerText(),/کیلوگرم/);assert.doesNotMatch(await details.innerText(),/قیمت|پرداخت|ریال/);assert.equal(await details.locator('table tbody tr').count(),1);assert.equal(await details.locator('button:not([data-action=close-modal])').count(),0);assert.equal(await page.locator('#modal [role=dialog]').getAttribute('aria-modal'),'true');
   await page.evaluate(()=>productionRefresh());assert.equal(await details.isVisible(),true);await details.locator('[data-action=close-modal]').click();assert.equal(await page.locator('#modal.open').count(),0);
  }
  // Detail renders the entire production projection safely, without requesting a wider API.
  await page.evaluate(()=>{const o={id:'safe-detail',orderNo:'123',orderType:'REMOTE',customerName:'<img src=x onerror=alert(1)>',status:'WAREHOUSE_PENDING',createdAt:'2026-11-01T10:00:00Z',warehouseEntryByDeliveryDay:true,deliveryDate:'2026-11-03',items:[{productName:'<نمونه>',requestedQty:2.5,requestedUnit:'کیلوگرم'},{productName:'محصول دوم',requestedQty:3,requestedUnit:'بسته'}]};app.productionState.rows=[o];productionPaint();});
  await page.locator('[data-production-details=safe-detail]').click();const safe=page.locator('#modal .production-detail');assert.equal(await safe.locator('img').count(),0);assert.match(await safe.innerText(),/<img/);assert.match(await safe.innerText(),/<نمونه>/);assert.match(await safe.innerText(),/محصول دوم/);assert.match(await safe.innerText(),/روز کاری ورود به انبار/);assert.equal(await safe.locator('tbody tr').count(),2);await safe.locator('[data-action=close-modal]').click();
  await page.fill('#productionQuery','پیدا نشد');await page.click('#productionSearch button[type=submit]');await page.getByText('سفارشی یافت نشد.').waitFor();
  await page.fill('#productionQuery','');await page.click('#productionSearch button[type=submit]');await page.locator('#productionResults article').first().waitFor();
  const ap=await admin.newPage();ap.on('pageerror',e=>errors.push(e.message));await ap.goto(base,{waitUntil:'networkidle'});await ap.locator('[data-admin-cartable=production]').click();await ap.locator('[data-production-products] tr').first().waitFor();assert.equal(await ap.locator('[data-production-total-orders]').innerText(),'۲');
  await ap.locator('#content [data-cartable=orders]').click();await ap.locator('#productionResults article').first().waitFor();assert.equal(await ap.locator('#productionResults article').count(),2);
  await ap.locator('[data-admin-home]').click();await ap.locator('[data-page=users]').click();await ap.locator('[data-adm=\"user-new\"]').click();await ap.locator('#admUserForm select[name=roleCode]').selectOption('production');assert.equal(await ap.locator('#admUserForm select[name=roleCode]').inputValue(),'production');
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
