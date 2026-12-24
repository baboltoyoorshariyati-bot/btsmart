'use strict';
// Geometric smoke audit of each main navigation destination, with real roles.
// Detailed populated rows and modal workflows have their own browser tests.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const executablePath=process.env.BT_CHROMIUM_PATH;
test('مرورگر: بررسی صفحه‌های اصلی نقش‌ها در عرض موبایل، تبلت و دسکتاپ',{skip:!executablePath,timeout:240000},async(t)=>{
 const {chromium}=require('playwright-core');
 const port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-responsive-sweep-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('server exit '+c)));});
  browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
  const admin=await browser.newContext(),post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),`${url}: ${r.status()} ${await r.text()}`);return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  const roles=['gate','sales','warehouse','production','store','dispatch'],contexts={admin};
  for(const role of roles){
   await post(admin,'/api/admin/users',{username:'sweep-'+role,roleCode:role,fullName:'کاربر آزمایش',position:'آزمایش',password:'Changed!2345',mustChangePassword:false,...(role==='store'?{storeName:'فروشگاه آزمایش',branchNo:1}:{})});
   contexts[role]=await browser.newContext();await post(contexts[role],'/api/login',{username:'sweep-'+role,password:'Changed!2345'});
  }
  // Populate representative sales, warehouse, store, transport and production queues.
  const storeOrder=(await post(contexts.store,'/api/store/orders',{items:[{productId:'p01',requestedQty:7,requestedUnit:'کیلوگرم'},{productId:'p02',requestedQty:3,requestedUnit:'کیلوگرم'}]})).order;
  await post(contexts.sales,`/api/store/orders/${storeOrder.id}/quick-send`,{});
  const now=new Date(),day=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  await post(contexts.sales,'/api/orders/remote',{name:'مشتری نمونه با نام نسبتاً طولانی',phone:'09121112233',dispatchPlace:'بابل',scheduledDate:day,scheduledTime:'00:00',deliveryMode:'DELIVERY',items:[{productId:'p01',requestedQty:4,requestedUnit:'کیلوگرم'}]});
  await post(contexts.gate,'/api/visits',{name:'مراجعه‌کننده نمونه',phone:'09121112234',noVehicle:true,vehicleType:'بدون وسیله',purpose:'خرید'});
  const issues=[],errors=[];let checked=0;
  const measure=async(page,scope)=>{
   for(const [width,height] of [[320,568],[390,844],[568,320],[768,1024],[1024,768],[1280,900],[1920,1080]]){
    await page.setViewportSize({width,height});
    const result=await page.evaluate(()=>{
     const content=document.querySelector('#content');
     const overflow=document.documentElement.scrollWidth-innerWidth;
     const bad=[...content.querySelectorAll('button,input:not([type=hidden]),select,textarea')].filter(el=>{
      if(!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')return false;
      let parent=el.parentElement;while(parent&&parent!==content){const style=getComputedStyle(parent);if(['auto','scroll'].includes(style.overflowX)&&parent.scrollWidth>parent.clientWidth+1)return false;parent=parent.parentElement;}
      const r=el.getBoundingClientRect();return r.width>0&&(r.left< -1||r.right>innerWidth+1);
     }).slice(0,4).map(el=>({tag:el.tagName,action:el.getAttribute('data-action')||el.name||el.textContent.trim().slice(0,35),rect:{left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right)}}));
     return {overflow,bad,content:content.textContent.trim().length};
    });
    checked++;if(result.overflow>1||result.bad.length||!result.content)issues.push({scope,width,height,...result});
   }
  };
  for(const role of roles){
   const page=await contexts[role].newPage();page.on('pageerror',e=>errors.push(`${role}: ${e.message}`));await page.goto(base,{waitUntil:'networkidle'});
   await page.evaluate(()=>{const original=window.go;window.__sweepNavigation=Promise.resolve();window.go=(...args)=>{window.__sweepNavigation=original(...args);return window.__sweepNavigation;};});
   const keys=await page.locator('#railNav [data-cartable]').evaluateAll(xs=>xs.map(x=>x.dataset.cartable));assert(keys.length,role);
   for(const key of keys){
    await page.evaluate(async key=>{const button=document.querySelector(`#railNav [data-cartable="${key}"]`);if(!button)throw Error('missing navigation '+key);button.click();await window.__sweepNavigation;},key);
    await page.waitForFunction(key=>document.querySelector(`#railNav [data-cartable="${key}"]`)?.classList.contains('active'),key,{timeout:10000});
    await page.waitForFunction(()=>document.querySelector('#content')?.textContent.trim().length>0,null,{timeout:10000});
    await measure(page,role+'/'+key);
   }
   await page.close();
  }
  const page=await admin.newPage();page.on('pageerror',e=>errors.push('admin: '+e.message));await page.goto(base,{waitUntil:'networkidle'});
  for(const destination of ['dashboard','reports','customers','users','store-branches','payment-devices','orders-history','activity','backups','admin']){
   await page.evaluate(destination=>go(destination),destination);await measure(page,'admin/'+destination);
  }
  t.diagnostic(`${checked} role/screen/viewport combinations inspected`);
  assert(checked>=300,`only ${checked} viewport checks`);assert.deepEqual(issues,[],'responsive geometry '+JSON.stringify(issues));assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
