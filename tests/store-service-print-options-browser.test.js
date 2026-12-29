'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const exe=process.env.BT_CHROMIUM_PATH;
test('چاپ سرویس فروشگاه چهار گزینه مستقل دارد و انتخاب‌های URL و صفحه را رعایت می‌کند',{skip:!exe,timeout:60000},async()=>{
 const {chromium}=require('playwright-core'),browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});
 const root=path.join(__dirname,'..','public'),document={orderNo:'100',storeName:'فروشگاه',notes:'یادداشت کلی سفارش',documentNote:'یادداشت کلی انبار',lines:[{itemId:'a',productName:'مرغ',warehouseNote:'یادداشت ردیف انبار',description:'یادداشت ردیف سفارش',deliveredKg:3}],requestRows:[]};
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.pathname.startsWith('/api/'))return route.fulfill({status:200,json:{document}});const file=path.join(root,path.basename(u.pathname));if(fs.existsSync(file)&&fs.statSync(file).isFile()){const ext=path.extname(file);return route.fulfill({status:200,contentType:ext==='.html'?'text/html':ext==='.js'?'application/javascript':ext==='.css'?'text/css':'application/octet-stream',body:fs.readFileSync(file)});}return route.abort();});
  await page.goto('https://example.test/store-service-print.html?id=x&run=1&rowWarehouse=0&orderNote=1&warehouseNote=0');await page.locator('.service-sheet').waitFor({state:'visible'});
  const table=page.locator('.service-table'),cell=i=>table.locator('tbody tr').first().locator('td').nth(i);
  assert.equal(await page.locator('.service-tools [type=checkbox]').count(),4);assert.equal(await cell(2).isVisible(),false);assert.equal(await cell(3).isVisible(),true);assert.equal(await page.locator('#service-order-note').isVisible(),true);assert.equal(await page.locator('#service-document-note').isVisible(),false);
  await page.locator('#service-print-row-order').uncheck();await page.locator('#service-print-row-warehouse').check();await page.locator('#service-print-order').uncheck();await page.locator('#service-print-warehouse').check();
  assert.equal(await cell(2).isVisible(),true);assert.match(await cell(2).innerText(),/یادداشت ردیف انبار/);assert.equal(await cell(3).isVisible(),false);assert.equal(await page.locator('#service-order-note').isVisible(),false);assert.match(await page.locator('#service-document-note').innerText(),/یادداشت کلی انبار/);
  await page.goto('https://example.test/store-service-print.html?id=x&run=1');await page.locator('.service-sheet').waitFor({state:'visible'});assert(await page.locator('#service-print-order').isChecked());assert(await page.locator('#service-print-warehouse').isChecked());assert.match(await page.locator('#service-order-note').innerText(),/یادداشت کلی سفارش/);assert.match(await page.locator('#service-document-note').innerText(),/یادداشت کلی انبار/);await page.locator('#service-print-order').uncheck();await page.locator('#service-print-warehouse').uncheck();assert(await page.locator('#service-order-note').isHidden());assert(await page.locator('#service-document-note').isHidden());await page.locator('#service-print-row-order').uncheck();
  await page.emulateMedia({media:'print'});assert.equal(await cell(2).isVisible(),true);assert.equal(await cell(3).isVisible(),false);assert((await page.pdf({format:'A4'})).length>1000);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
