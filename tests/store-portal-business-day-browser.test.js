'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
test('فروشگاه: تاریخ سفارش‌ها، تحویل و جزئیات از روز کاری موعد است',{skip:!process.env.BT_CHROMIUM_PATH,timeout:60000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-store-date-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(timer);resolve();}});proc.once('exit',c=>reject(Error('server exit '+c)));});
  browser=await chromium.launch({executablePath:process.env.BT_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});const context=await browser.newContext(),page=await context.newPage();
  const login=await context.request.post(base+'/api/login',{data:{username:'admin',password:'Initial!2345'}});assert(login.ok());const password=await context.request.post(base+'/api/account/password',{data:{currentPassword:'Initial!2345',newPassword:'Changed!2345'}});assert(password.ok());
  await page.goto(base+'/',{waitUntil:'networkidle'});
  const result=await page.evaluate(async()=>{
   const baseOrder={id:'synthetic',orderNo:'100',orderType:'STORE',storeOrderKind:'BULK',storeName:'فروشگاه آزمون',status:'WAREHOUSE_PREPARING',createdAt:'2026-11-18T09:00:00',scheduledDate:'2026-11-18',scheduledAt:'2026-11-18T20:00:00',scheduledBusinessDay:'2026-11-19',items:[]};
   const original=JSON.stringify(baseOrder),dt=dateLabel('2026-11-19'),calendar=dateLabel('2026-11-18');
   function contents(html){const box=document.createElement('div');box.innerHTML=html;return box;}
   function table(order,delivered=false){const d=delivered?{run:2,status:'DELIVERED',lines:[]}:{run:2,status:'IN_TRANSIT',lines:[]};const dom=contents(stDeliveryTable([{...order,dispatch:d}],delivered));return {heading:[...dom.querySelectorAll('th')].map(x=>x.textContent),cell:dom.querySelector('[data-label="تاریخ"]')?.textContent};}
   const registered=contents(stRegisteredTable([baseOrder]));const legacy=contents(storeOrderRowsV22([baseOrder]));
   const transit=contents(st38TransitDetails({...baseOrder,dispatch:{run:2,status:'IN_TRANSIT',lines:[]}}));const delivered=contents(st38DeliveredDetails({...baseOrder,dispatch:{run:2,status:'DELIVERED',lines:[]}}));
   const absent={...baseOrder,id:'unknown',scheduledAt:null,scheduledDate:null,scheduledBusinessDay:null};
   const missing=contents(stRegisteredTable([absent])).querySelector('[data-label="تاریخ"]').textContent;
   const oldApi=api;api=async()=>({order:baseOrder});let detail,unknownDetail;
   try{await openStoreOrderDetails('synthetic');detail=document.querySelector('#modal .detail-modal-grid').innerText;closeModal();api=async()=>({order:absent});await openStoreOrderDetails('unknown');unknownDetail=document.querySelector('#modal .detail-modal-grid').innerText;closeModal();}finally{api=oldApi;}
   return {dt,calendar,originalUnchanged:original===JSON.stringify(baseOrder),registered:registered.querySelector('[data-label="تاریخ"]')?.textContent,headers:[...registered.querySelectorAll('th')].map(x=>x.textContent),moving:table(baseOrder),deliveredTable:table(baseOrder,true),transit:transit.textContent,delivered:delivered.textContent,legacy:legacy.textContent,missing,detail,unknownDetail};
  });
  assert(result.originalUnchanged);assert.notEqual(result.dt,result.calendar);assert(result.headers.includes('تاریخ'));assert.equal(result.registered,result.dt);assert.equal(result.moving.cell,result.dt);assert.equal(result.deliveredTable.cell,result.dt);assert(result.moving.heading.includes('تاریخ'));assert(result.deliveredTable.heading.includes('تاریخ'));
  for(const name of ['transit','delivered','legacy','detail'])assert(result[name].includes(result.dt),`${name} باید روز کاری موعد را نشان دهد`);
  assert(result.detail.includes('زمان واقعی ورود به انبار'));assert(result.detail.includes(result.calendar));assert.equal(result.missing,'تعیین نشده');assert(result.unknownDetail.includes('تعیین نشده'));assert(!result.unknownDetail.includes(result.calendar));
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
