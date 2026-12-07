'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const executablePath=process.env.BT_CHROMIUM_PATH;

test('انبار: کادر پیش‌نمایش شعبه حذف است و سفارش‌های جزئی جداگانه در دسترس می‌مانند',{skip:!executablePath,timeout:90000},async()=>{
 const {chromium}=require('playwright-core');
 const port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-stock-preview-ui-')),base=`http://127.0.0.1:${port}`;let browser;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',code=>reject(Error('server exit '+code)));});
  browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
  const admin=await browser.newContext(),wh=await browser.newContext({viewport:{width:390,height:850}}),sales=await browser.newContext(),shop=await browser.newContext(),other=await browser.newContext();
  const post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),`${url} ${r.status()} ${await r.text()}`);return r.json();};
  const get=async(ctx,url)=>{const r=await ctx.request.get(base+url);assert(r.ok(),`${url} ${r.status()} ${await r.text()}`);return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode,extra] of [['wh1','warehouse',{}],['sales1','sales',{}],['shop1','store',{storeName:'شعبه یک'}],['shop2','store',{storeName:'شعبه دو',branchNo:2}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [context,username] of [[wh,'wh1'],[sales,'sales1'],[shop,'shop1'],[other,'shop2']])await post(context,'/api/login',{username,password:'Changed!2345'});
  const create=async(ctx,qty,unit='کیلوگرم',purpose='STOCK',description='')=>(await post(ctx,'/api/store/orders',{storeOrderKind:'PARTIAL',storePurpose:purpose,...(purpose==='CUSTOMER'?{name:'مشتری خصوصی',phone:'09121112234'}:{}),items:[{productId:'p01',requestedQty:qty,requestedUnit:unit,description}]})).order;
  const a=await create(shop,50,'کیلوگرم','STOCK','<img src=x>'),b=await create(shop,30),c=await create(shop,10,'عدد'),customer=await create(shop,7,'عدد','CUSTOMER'),different=await create(other,3);
  for(const order of [a,b,c,customer,different])await post(sales,`/api/store/orders/${order.id}/quick-send`,{});
  await post(wh,`/api/orders/${a.id}/warehouse/accept`,{});await post(wh,`/api/orders/${a.id}/store-run/weights`,{run:1,items:[{itemId:a.items[0].id,deliveredKg:50}]});
  const beforeA=(await get(sales,`/api/orders/${a.id}`)).order,beforeB=(await get(sales,`/api/orders/${b.id}`)).order;
  const page=await wh.newPage(),errors=[],previewRequests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(/store-stock-consolidation/.test(req.url()))previewRequests.push(req.method());});
  await page.goto(base+'/',{waitUntil:'networkidle'});await page.evaluate(()=>go('warehouse','stores'));
  async function noPreview(){assert.equal(await page.locator('[data-action=wh-stock-preview],.wh-stock-preview-links,.wh-stock-preview').count(),0);assert.doesNotMatch(await page.locator('#wh38Body').innerText(),/پیش‌نمایش درخواست‌های تکمیل فروشگاه|پیش‌نمایش شعبه/);}
  await page.locator(`.wh38-store-incoming [data-store-order="${b.id}"]`).waitFor();await noPreview();
  for(const o of [b,c,customer,different])assert.equal(await page.locator(`.wh38-store-incoming [data-store-order="${o.id}"] [data-action=wh38-store-details]`).count(),1);
  for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:850});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`page overflow at ${width}`);}
  await page.locator('[data-wh38-store-tab=preparing]').click();await page.locator(`.wh38-store-preparing [data-store-order="${a.id}"]`).waitFor();await noPreview();
  assert.deepEqual((await get(sales,`/api/orders/${a.id}`)).order,beforeA);assert.deepEqual((await get(sales,`/api/orders/${b.id}`)).order,beforeB);assert.deepEqual(previewRequests,[]);
  await page.locator(`.wh38-store-preparing [data-store-order="${a.id}"] [data-action=wh38-start]`).click();await page.locator('#wh38Body h3').getByText('آماده‌سازی سفارش جزئی').waitFor();assert.match(await page.locator('#wh38Body').innerText(),/۵۰/);assert.equal(await page.locator('[data-sr38-merge]').count(),1);await page.locator('[data-action=sr38-back]').click();await page.locator(`.wh38-store-preparing [data-store-order="${a.id}"]`).waitFor();await noPreview();
  const after=(await get(sales,`/api/orders/${a.id}`)).order;assert.equal(after.items[0].runR1[0].kg,50);assert.deepEqual(previewRequests,[]);assert.deepEqual(errors,[]);
  await Promise.all([admin.close(),wh.close(),sales.close(),shop.close(),other.close()]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(resolve=>proc.once('exit',resolve));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
