'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('dashboard charts show exact amounts and open complete product lists with mouse and keyboard', {skip:!exe,timeout:60000}, async()=>{
 const {chromium}=require('playwright-core');
 const port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-dbc-detail-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('server exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});
  const ctx=await browser.newContext({viewport:{width:1500,height:900}});
  const req=async(url,data)=>{const r=await ctx.request.post(base+url,{data});assert.ok(r.ok(),`${url}: ${r.status()} ${await r.text()}`);};
  await req('/api/login',{username:'admin',password:'Initial!2345'});
  await req('/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  const settlement=days=>({totals:{CASH:days===1?150:123456789,POS:20,CREDIT:30,CHECK:40,CARD_TRANSFER:50,EMPLOYEE_VOUCHER:60,GIFT:70,CONSUMPTION:80},other:0,missingMethods:1,invalidRows:0,invoices:3});
  const data=days=>{
   const sales=Array.from({length:12},(_,i)=>({productId:`p${i}`,productName:i===11?'محصول دوازدهم <ویژه>':`محصول ${i+1}`,amount:i===0?8877123456:1000000+i,kg:i+1,orders:i+1}));
   const orders=sales.map((r,i)=>({productId:r.productId,productName:r.productName,orders:i+1,lines:i+2,units:{'کیلوگرم':i+0.5}}));
   const warehouse=sales.map((r,i)=>({productId:r.productId,productName:r.productName,kg:i===11?0:i+2,orders:i,outOfStock:i===11?1:0}));
   if(days===90)return {days,settlements:settlement(days),from:'2026-08-01',to:'2026-11-01',sales:{rows:[],totalAmount:0,totalKg:0,invoices:0},orders:{rows:[],totalOrders:0,totalLines:0},warehouse:{rows:[],totalKg:0,orders:0,outOfStock:0}};
   return {days,settlements:settlement(days),from:'2026-11-01',to:days===1?'2026-11-01':'2026-11-30',sales:{rows:sales,totalAmount:sales.reduce((s,r)=>s+r.amount,0),totalKg:78,invoices:5},orders:{rows:orders,totalOrders:14,totalLines:31},warehouse:{rows:warehouse,totalKg:99,orders:12,outOfStock:1}};
  };
  await ctx.route('**/api/dashboard/products?*',async route=>{const days=Number(new URL(route.request().url()).searchParams.get('days'));if(days===7)await new Promise(r=>setTimeout(r,300));return route.fulfill({json:data(days)});});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/',{waitUntil:'networkidle'});
  const sales=page.locator('[data-dbc-detail="sales"]');await sales.waitFor();
  const fmt=n=>new Intl.NumberFormat('fa-IR').format(n);
  const payments=page.locator('.t-settlements:not(.is-loading)');await payments.waitFor();assert.equal(await payments.locator('tbody tr').count(),8);assert.match(await payments.innerText(),new RegExp(fmt(123456789)));for(const label of ['نقدی','پوز','معوق','چک','کارت‌به‌کارت','بن پرسنل','اهدائی','مصرفی'])assert.match(await payments.innerText(),new RegExp(label));assert.match(await payments.innerText(),/نه گزارش گردش حساب/);assert.match(await payments.innerText(),/بدون روش پرداخت/);
  assert.match(await sales.locator('.dbc-total b').innerText(),new RegExp(fmt(data(30).sales.totalAmount)));
  assert.match(await sales.locator('.dbc-bar').first().innerText(),new RegExp(fmt(8877123456)));
  assert.doesNotMatch(await sales.innerText(),/میلیون|میلیارد/);
  assert.equal(await sales.locator('.dbc-bar').count(),8,'overview must retain top seven plus other');
  await sales.locator('.dbc-bar').last().click();
  let modal=page.locator('#modal.open');await modal.waitFor();
  assert.equal(await modal.locator('tbody tr').count(),12);
  assert.match(await modal.innerText(),/محصول دوازدهم <ویژه>/);
  assert.match(await modal.innerText(),new RegExp(fmt(8877123456)));
  assert.equal(await modal.locator('tbody tr').last().locator('td').count(),5);
  await modal.locator('.modal-actions [data-action="close-modal"]').click();
  const orders=page.locator('[data-dbc-detail="orders"]');await orders.focus();await page.keyboard.press('Enter');
  modal=page.locator('#modal.open');await modal.waitFor();assert.equal(await modal.locator('tbody tr').count(),12);
  assert.match(await modal.innerText(),/مقدار درخواستی/);assert.match(await modal.innerText(),/۱۱٫۵ کیلوگرم/);
  await modal.locator('.modal-actions [data-action="close-modal"]').click();
  const warehouse=page.locator('[data-dbc-detail="warehouse"]');await warehouse.focus();await page.keyboard.press('Space');
  modal=page.locator('#modal.open');await modal.waitFor();assert.equal(await modal.locator('tbody tr').count(),12);
  assert.match(await modal.innerText(),/ناموجود/);assert.match(await modal.locator('tbody tr').last().innerText(),/محصول دوازدهم <ویژه>/);
  await modal.locator('.modal-actions [data-action="close-modal"]').click();
  await page.locator('[data-dbc-days="7"]').click();await page.locator('[data-dbc-days="1"]').click();await page.waitForFunction(()=>document.querySelector('#dbcRangeText')?.textContent.includes('روز کاری'));
  await page.waitForTimeout(400);assert.match(await page.locator('#dbcRangeText').innerText(),/روز کاری/,'slow old range must not replace the current one');assert.match(await page.locator('.t-settlements').innerText(),new RegExp(fmt(150)));assert.doesNotMatch(await page.locator('.t-settlements').innerText(),new RegExp(fmt(123456789)));
  await sales.click();modal=page.locator('#modal.open');await modal.waitFor();assert.equal(await modal.locator('tbody tr').count(),12);
  await modal.locator('.modal-actions [data-action="close-modal"]').click();
  for(const width of [320,360,768,1440]){
   await page.setViewportSize({width,height:800});await sales.scrollIntoViewIfNeeded();
   const overflow=await sales.evaluate(el=>{const card=el.getBoundingClientRect();return [...el.querySelectorAll('.dbc-total b,.dbc-val,.dbc-name')].some(x=>{const r=x.getBoundingClientRect();return r.left<card.left-1||r.right>card.right+1||x.scrollWidth>x.clientWidth+1;});});
   assert.equal(overflow,false,`full values and names must fit inside the card at ${width}px`);
   const settlementLayout=await page.locator('.t-settlements:not(.is-loading)').evaluate(el=>({left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,scroll:el.scrollWidth,client:el.clientWidth,table:el.querySelector('table').innerText}));assert.ok(settlementLayout.left>=-1&&settlementLayout.right<=width+1,`payment card fits ${width}px`);assert.ok(settlementLayout.scroll<=settlementLayout.client+1,`payment card does not overflow at ${width}px`);assert.match(settlementLayout.table,new RegExp(fmt(150)));
  }
  await page.setViewportSize({width:360,height:800});await sales.click();modal=page.locator('#modal.open');await modal.waitFor();assert.equal(await modal.locator('tbody tr').count(),12);
  await modal.locator('.modal-actions [data-action="close-modal"]').click();
  await page.locator('[data-dbc-days="90"]').click();await sales.waitFor();await sales.click();modal=page.locator('#modal.open');await modal.waitFor();
  assert.match(await modal.innerText(),/داده‌ای در این بازه نیست/);assert.equal(await modal.locator('tbody tr').count(),1);assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
