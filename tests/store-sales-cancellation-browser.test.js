'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('sales cancels incoming and warehouse-returned store orders from details',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-store-sales-cancel-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),shop=await browser.newContext(),sales=await browser.newContext(),wh=await browser.newContext();
  const post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),url+' '+r.status()+' '+await r.text());return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode,extra] of [['cancel-shop','store',{storeName:'فروشگاه'}],['cancel-sales','sales',{}],['cancel-wh','warehouse',{}]])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false,...extra});
  for(const [ctx,username] of [[shop,'cancel-shop'],[sales,'cancel-sales'],[wh,'cancel-wh']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
  const make=async()=> (await post(shop,'/api/store/orders',{items:[{productId:'p01',requestedQty:3,requestedUnit:'کیلوگرم'}]})).order;
  const incoming=await make(),returned=await make();await post(sales,`/api/store/orders/${returned.id}/quick-send`,{});await post(wh,`/api/orders/${returned.id}/warehouse/accept`,{});await post(wh,`/api/orders/${returned.id}/return-sales`,{reason:'ارجاع'});
  const page=await sales.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('sales','stores'));
  for(const [order,section] of [[incoming,'incoming'],[returned,'processing']]){
   await page.locator(`[data-store-subtab="${section}"]`).click();await page.locator(`[data-store-section="${section}"] [data-store-summary-id="${order.id}"] [data-action=store-order-details-v25]`).click();
   const btn=page.locator('#modal [data-action=sales-cancel-store-order]');await btn.waitFor();let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.accept(d.type()==='prompt'?'درخواست فروشگاه':undefined);});
   const res=page.waitForResponse(r=>r.url().endsWith(`/api/sales/store-orders/${order.id}/cancel`)&&r.request().method()==='POST');await btn.click();assert.equal((await res).status(),200);await page.locator('#modal.open').waitFor({state:'detached'});assert.equal(dialogs,2);page.removeAllListeners('dialog');
   await page.locator('[data-store-subtab=history]').click();await page.locator(`[data-store-section=history] [data-store-summary-id="${order.id}"]`).waitFor();
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
