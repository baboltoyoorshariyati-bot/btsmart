'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const executablePath=process.env.BT_CHROMIUM_PATH;
test('جستجو و بازه تاریخ فاکتورهای صادرشده، مستقل از صف آماده تسویه و تازه‌سازی زنده', {skip:!executablePath,timeout:90000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(resolve=>{const server=net.createServer().listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-issued-filter-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('server exit '+c)));});
  browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});const context=await browser.newContext(),post=async(url,data)=>{const r=await context.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  await post('/api/login',{username:'admin',password:'Initial!2345'});await post('/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});await post('/api/admin/users',{username:'sales-filter',roleCode:'sales',fullName:'فروش',position:'تست',password:'Changed!2345',mustChangePassword:false});await post('/api/login',{username:'sales-filter',password:'Changed!2345'});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/',{waitUntil:'networkidle'});await page.locator('#railNav [data-cartable=settlement]').click();await page.locator('#salesIssuedFilter').waitFor();
  await page.evaluate(async()=>{
   if(app.salesFetchPromise)await app.salesFetchPromise;
   if(app.timer){clearInterval(app.timer);app.timer=null;}
   const payment=(id,number,run)=>({id,invoiceNumber:number,deliveryRun:run,totalAmount:1000,verifiedAt:'2026-11-19T10:00:00Z'});
   const a=payment('p1','100001',1),b=payment('p2','100002',2),hidden=payment('ph','100003',3),c=payment('p3','200001');
   const orders=[{id:'alpha',orderType:'ONSITE',status:'SETTLED',orderNo:'000101',customer:{name:'علی کاظمی',phone:'09121112233'},scheduledBusinessDay:'2026-11-19',createdAt:'2026-11-18T10:00:00Z',payment:a,payments:[a,b,hidden],documentEdits:[{paymentId:'ph',status:'PENDING_WAREHOUSE'}],items:[]},
    {id:'beta',orderType:'REMOTE',status:'EXITED',orderNo:'000202',customer:{name:'بهرام مرادی',phone:'09125556677'},scheduledBusinessDay:'2026-11-20',payment:c,payments:[c],items:[]},
    {id:'trans',orderType:'REMOTE',status:'SETTLED',transportWorkflow:1,deliveryMode:'DELIVERY',orderNo:'000303',customer:{name:'مشتری پخش',phone:'09123334455'},scheduledBusinessDay:'2026-11-20',transportInvoice:{status:'CLOSED',invoiceNumber:'300001',totalAmount:3000},items:[]},
    {id:'unknown',orderType:'ONSITE',status:'SETTLED',orderNo:'000404',customer:{name:'بدون تاریخ',phone:'09124445566'},payment:payment('p4','400001'),items:[]},
    {id:'pending',orderType:'ONSITE',status:'SETTLEMENT_PENDING',orderNo:'000505',customer:{name:'صف باز'},items:[]}];
   app.salesCache={orders,visits:[],fetchedAt:Date.now()};paintSalesPaneV29('settlement',app.salesCache);
  });
  const form=page.locator('#salesIssuedFilter'),list=page.locator('.v26-invoice-list'),rows=list.locator('tbody tr');
  assert.equal(await rows.count(),5);assert.equal(await page.locator('.stl-queue-table tbody tr').count(),1);assert.equal((await page.locator('[data-issued-invoice-count]').innerText()).trim(),'۵');
  await form.locator('[name=q]').fill('١٠٠٠٠٢');await form.locator('[type=submit]').click();assert.equal(await rows.count(),1);assert.match(await rows.innerText(),/۱۰۰۰۰۲/);assert.equal(await rows.locator('[data-action=print-invoice][data-run="2"]').count(),1);assert.equal(await page.locator('.stl-queue-table tbody tr').count(),1);
  await page.evaluate(()=>paintSalesPaneV29('settlement',app.salesCache));assert.equal(await rows.count(),1);assert.equal(await form.locator('[name=q]').inputValue(),'١٠٠٠٠٢');
  await form.locator('[name=q]').fill('علي كاظمی');await form.locator('[type=submit]').click();assert.equal(await rows.count(),2);
  await form.locator('[name=q]').fill('09125556677');await form.locator('[type=submit]').click();assert.equal(await rows.count(),1);assert.match(await rows.innerText(),/بهرام/);
  await form.locator('[data-issued-clear]').click();assert.equal(await rows.count(),5);
  const from=page.locator('[data-target=issuedFrom]'),to=page.locator('[data-target=issuedTo]');const day=await page.evaluate(()=>isoToJalali('2026-11-20'));await from.fill(day);await to.fill(day);await form.locator('[type=submit]').click();assert.equal(await rows.count(),2);assert.match(await list.innerText(),/بهرام/);assert.match(await list.innerText(),/مشتری پخش/);assert.doesNotMatch(await list.innerText(),/بدون تاریخ|علی/);
  await form.locator('[name=q]').fill('۳۰۰۰۰۱');await form.locator('[type=submit]').click();assert.equal(await rows.count(),1);assert.equal(await rows.locator('[data-action=transport-shipment-print]').count(),1);
  await page.evaluate(()=>paintSalesPaneV29('settlement',app.salesCache));assert.equal(await rows.count(),1);assert.equal(await from.inputValue(),day);
  await form.locator('[name=q]').fill('هیچ');await form.locator('[type=submit]').click();assert.match(await list.innerText(),/نتیجه‌ای برای فیلتر/);assert.equal((await page.locator('[data-issued-invoice-count]').innerText()).trim(),'۰');
  await from.fill('1405/13/01');await form.locator('[type=submit]').click();assert.match(await form.locator('[data-issued-error]').innerText(),/معتبر/);assert.match(await list.innerText(),/نتیجه‌ای برای فیلتر/);
  await from.fill(await page.evaluate(()=>isoToJalali('2026-11-21')));await to.fill(day);await form.locator('[type=submit]').click();assert.match(await form.locator('[data-issued-error]').innerText(),/شروع/);
  await form.locator('[data-issued-clear]').click();assert.equal(await rows.count(),5);assert.equal(await from.inputValue(),'');assert.equal(await to.inputValue(),'');assert.equal(await form.locator('[name=q]').inputValue(),'');
  for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page overflow at '+width);assert(await form.locator('[type=submit]').isVisible());}
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
