'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('admin sets voucher and sales issues voucher, gift and consumption invoices in the browser',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-voucher-ui-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345',BT_EXPERIMENTAL_TRANSPORT_WORKFLOW:'0'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),sales=await browser.newContext(),wh=await browser.newContext();
  const req=async(ctx,method,url,data)=>{const r=await ctx.request.fetch(base+url,{method,...(data?{data}:{})});assert.ok(r.ok(),`${url}: ${r.status()} ${await r.text()}`);return r.json();};
  await req(admin,'POST','/api/login',{username:'admin',password:'Initial!2345'});await req(admin,'POST','/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [name,roleCode] of [['sales1','sales'],['wh1','warehouse']])await req(admin,'POST','/api/admin/users',{username:name,fullName:name,position:name,roleCode,password:'Changed!2345',mustChangePassword:false});
  await req(sales,'POST','/api/login',{username:'sales1',password:'Changed!2345'});await req(wh,'POST','/api/login',{username:'wh1',password:'Changed!2345'});
  const ap=await admin.newPage(),sp=await sales.newPage(),errors=[];ap.on('pageerror',e=>errors.push(e.message));sp.on('pageerror',e=>errors.push(e.message));
  await ap.goto(base,{waitUntil:'networkidle'});await ap.evaluate(()=>go('admin'));await ap.locator('[data-settings-tab=products]').click();
  const settings=ap.locator('#employeeVoucherSettings');await settings.locator('[name=amount]').fill('۴٬۰۰۰');let wait=ap.waitForResponse(r=>r.url().endsWith('/api/admin/settlement/voucher-settings')&&r.request().method()==='PUT');await settings.locator('button').click();assert.equal((await wait).status(),200);
  const product=(await req(sales,'GET','/api/products')).products.find(p=>p.isActive),date=new Date(),pad=n=>String(n).padStart(2,'0'),day=`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
  await req(admin,'POST','/api/admin/prices',{productId:product.id,price:1000});
  async function prepare(n){const o=(await req(sales,'POST','/api/orders/remote',{name:'مشتری '+n,phone:'0912'+String(n).padStart(7,'0'),scheduledDate:day,scheduledTime:'00:00',dispatchPlace:'بابل',items:[{productId:product.id,requestedQty:10,requestedUnit:'کیلوگرم'}]})).order;await req(wh,'POST',`/api/orders/${o.id}/warehouse/accept`,{});await req(wh,'POST',`/api/orders/${o.id}/warehouse`,{items:[{itemId:o.items[0].id,deliveredKg:10}]});return o;}
  const orders=[await prepare(1),await prepare(2),await prepare(3)];await sp.goto(base,{waitUntil:'networkidle'});await sp.evaluate(()=>go('sales','settlement'));
  async function open(o){await sp.locator(`[data-stl=select][data-id="${o.id}"]`).click();await sp.locator('#stlPayments [data-paytype]').first().waitFor();}
  async function submit(o){const response=sp.waitForResponse(r=>r.url().endsWith(`/api/orders/${o.id}/settle`)&&r.request().method()==='POST');await sp.locator('#stlSubmitBtn').click();const r=await response;assert.equal(r.status(),200,await r.text());return (await req(sales,'GET',`/api/orders/${o.id}`)).order.payment;}
  await open(orders[0]);await sp.locator('[data-paytype]').first().selectOption('EMPLOYEE_VOUCHER');
  assert.equal(await sp.locator('[data-payamount]').first().inputValue(),'۴٬۰۰۰');assert.equal(await sp.locator('[data-payamount]').first().getAttribute('readonly'),'');
  assert.match(await sp.locator('#stlPayBalance').innerText(),/۶٬۰۰۰/);await sp.locator('[data-payadd]').click();assert.equal(await sp.locator('[data-payamount]').nth(1).inputValue(),'۶٬۰۰۰');assert.equal(await sp.locator('[data-payamount]').nth(1).getAttribute('readonly'),null);
  const voucher=await submit(orders[0]);assert.deepEqual(voucher.settlementMethods.map(x=>[x.type,x.amount]),[['EMPLOYEE_VOUCHER',4000],['CASH',6000]]);await sp.locator('#modal.open .inv38-sheet').waitFor();assert.match(await sp.locator('#modal.open').innerText(),/بن پرسنل/);await sp.locator('#modal .modal-close').click();
  for(const [i,type,label] of [[1,'GIFT','اهدائی'],[2,'CONSUMPTION','مصرفی']]){
   await open(orders[i]);await sp.locator('[data-paytype]').first().selectOption(type);assert.match(await sp.locator('#stlTotalAmount').innerText(),/۰ ریال/);assert.match(await sp.locator('#stlWriteOffAmount').innerText(),/۱۰٬۰۰۰/);
   const p=await submit(orders[i]);assert.equal(p.totalAmount,0);assert.equal(p.writeOffType,type);
   await sp.locator('#modal.open .inv38-sheet').waitFor();const text=await sp.locator('#modal.open').innerText();assert.match(text,new RegExp(label));assert.match(text,/کسر/);assert.match(text,/۱۰٬۰۰۰/);await sp.locator('#modal .modal-close').click();
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
