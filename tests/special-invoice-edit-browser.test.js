'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('مرورگر: ویرایش بن و مصرفی با مبلغ فعلی و محدودیت روش صفر', {skip:!process.env.BT_CHROMIUM_PATH,timeout:90000}, async()=>{
 const {chromium}=require('playwright-core');
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-edit-special-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:process.env.BT_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});const ctx=await browser.newContext();
  for(const [url,data] of [['/api/login',{username:'admin',password:'Initial!2345'}],['/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'}]]){const r=await ctx.request.post(base+url,{data});assert(r.ok(),await r.text());}
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/',{waitUntil:'networkidle'});
  await page.evaluate(()=>{
   if(app.timer)clearInterval(app.timer);app.page='test';window.__edits=[];
   window.api=async(url,opts)=>{if(opts?.method==='PUT'){window.__edits.push(JSON.parse(opts.body));return {}};if(url==='/api/payment-devices')return {devices:[]};return {canEdit:true,voucherAmount:7000,order:{id:'o',orderNo:'123',customerName:'آزمایشی'},payment:{id:'p',invoiceNumber:'F1',settlementMethods:[{type:'EMPLOYEE_VOUCHER',amount:4000},{type:'CASH',amount:6000}],discountAmount:0,additionsAmount:0,depositAmount:0},lines:[{itemId:'i',productName:'کالا',deliveredKg:10,unitPrice:1000,amount:10000}]};};
   window.fetchSalesCache=async()=>({});window.refreshIndicators=async()=>{};
   return salesInvoiceEditOpen('o','p');
  });
  let form=page.locator('#salesInvoiceEditForm'),rows=form.locator('[data-doc-method-row]');await form.waitFor();
  assert.equal(await rows.first().locator('[data-doc-method-type]').inputValue(),'EMPLOYEE_VOUCHER');
  assert.equal(await rows.first().locator('[data-doc-method-amount]').inputValue(),'۷٬۰۰۰');
  assert.equal(await rows.first().locator('[data-doc-method-amount]').getAttribute('readonly'),'');
  assert.match(await form.locator('[data-doc-voucher-hint]').innerText(),/تنظیم فعلی مدیر/);
  await rows.first().locator('[data-doc-method-type]').selectOption('CONSUMPTION');
  assert(await form.locator('[type=submit]').isDisabled(),'مصرفی نمی‌تواند با روش دیگر باشد');
  await rows.last().locator('[data-doc-remove-method]').click();
  assert.equal(await rows.first().locator('[data-doc-method-amount]').inputValue(),'۰');
  assert(await form.locator('[type=submit]').isEnabled());
  await form.locator('[data-doc-unit-price]').fill('1200');
  assert.match(await form.locator('[data-doc-writeoff]').innerText(),/۱۲٬۰۰۰/);
  await form.locator('[type=submit]').click();await page.waitForFunction(()=>window.__edits.length===1);
  assert.deepEqual(await page.evaluate(()=>window.__edits[0].settlementMethods.map(({type,amount})=>({type,amount}))),[{type:'CONSUMPTION',amount:0}]);
  assert.equal(await page.evaluate(()=>window.__edits[0].expectedVoucherAmount),7000);
  await page.evaluate(()=>salesInvoiceEditOpen('o','p'));form=page.locator('#salesInvoiceEditForm');await form.waitFor();
  await form.locator('[data-doc-unit-price]').fill('500');
  assert.equal(await form.locator('[data-doc-method-amount]').first().inputValue(),'۵٬۰۰۰');
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
