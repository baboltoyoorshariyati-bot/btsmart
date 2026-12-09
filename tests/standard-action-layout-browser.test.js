'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {startIsolated}=require('../lib/isolated-server'),{seedDatabase}=require('../lib/synthetic-fixture');
const assertActionLayout=require('./helpers/assert-action-layout');
test('مرورگر: دکمه‌های داشبورد و محصولات در نقش مدیر و فروش مرتب و قابل استفاده‌اند', {skip:!process.env.BT_CHROMIUM_PATH,timeout:90000},async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bt-standard-actions-'));let server,browser;
 try{
  const password='Synthetic!Audit2026',database=seedDatabase({dataDir:root,orders:3,password});server=await startIsolated({dataDir:root,database,env:{ADMIN_INITIAL_PASSWORD:password}});
  browser=await require('playwright-core').chromium.launch({executablePath:process.env.BT_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  const admin=await browser.newContext({viewport:{width:1280,height:900}}),login=async(ctx,username)=>{const r=await ctx.request.post(server.base+'/api/login',{data:{username,password}});assert(r.ok(),await r.text());};await login(admin,'admin');
  const make=await admin.request.post(server.base+'/api/admin/users',{data:{username:'action-sales',roleCode:'sales',fullName:'کاربر فروش آزمایشی',position:'تست',password,mustChangePassword:false}});assert(make.ok(),await make.text());
  const sales=await browser.newContext({viewport:{width:1280,height:900}});await login(sales,'action-sales');const errors=[];
  const page=await admin.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(server.base,{waitUntil:'networkidle'});await page.evaluate(()=>go('dashboard'));await page.locator('.dashboard-hero-actions').waitFor();
  await assertActionLayout(page,'.dashboard-hero-actions');await page.locator('.dashboard-hero-actions [data-page=reports]').click();await page.locator('#repSource').waitFor();await page.evaluate(()=>go('dashboard'));await page.locator('.dashboard-hero-actions [data-page=admin]').click();await page.locator('#settings-tab-products').waitFor();
  for(const [ctx,role] of [[admin,'admin'],[sales,'sales']]){
   const p=role==='admin'?page:await ctx.newPage();if(role==='sales'){p.on('pageerror',e=>errors.push(e.message));await p.goto(server.base,{waitUntil:'networkidle'});}
   await p.evaluate(()=>go('products'));await p.locator('.catalog-actions').waitFor();assert.equal(await p.locator('.catalog-actions > button').count(),4);await assertActionLayout(p,'.catalog-actions',{minButtons:4});
   await p.locator('#admProdSearch').fill('01');assert.notEqual((await p.locator('#admList').innerText()).trim(),'');await p.locator('#admProdSearch').fill('');
   await p.locator('[data-adm=prod-new]').click();await p.locator('#admProductForm').waitFor();await p.locator('#modal .modal-close').click();
   await p.locator('[data-adm=prod-print]').click();await p.locator('#modal .price-pick').waitFor();await p.locator('#modal .modal-close').click();
   const chooser=p.waitForEvent('filechooser');await p.locator('[data-adm=prod-import]').click();assert(await chooser);
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(server)await server.stop();fs.rmSync(root,{recursive:true,force:true});}
});
