'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const executablePath=process.env.BT_CHROMIUM_PATH;
test('چیدمان عملیات فروشگاه در تأیید شده و سوابق',{skip:!executablePath,timeout:90000},async()=>{
 const {chromium}=require('playwright-core');
 const port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-store-actions-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>{clearTimeout(t);reject(Error('exit '+c));});});
  browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});const context=await browser.newContext();
  const post=async(url,data)=>{const r=await context.request.post(base+url,{data});assert(r.ok(),url+' '+await r.text());return r.json();};
  await post('/api/login',{username:'admin',password:'Initial!2345'});await post('/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>go('sales','stores'));await page.locator('.sales-store-pane-v43').waitFor();
  await page.evaluate(()=>{
   const common={orderType:'STORE',storeName:'فروشگاه شعبه ۳ با نام طولانی آزمایشی برای بررسی نمایش کامل',orderNo:'BF30098',scheduledBusinessDay:'2026-11-19',createdAt:'2026-11-18T10:00:00Z',items:[{id:'i',requestedQty:2}],storeRun:{items:[{r1Kg:2,r2Kg:3}]}};
   const orders=[{...common,id:'reviewed',status:'WAREHOUSE_PREPARING',transportWorkflow:1,transportHandovers:{'1':{at:'2026-11-18T12:00:00Z',document:{lines:[{}]}}},transportStoreReviews:{'1':{at:'2026-11-18T13:00:00Z'}}},
    {...common,id:'pending',status:'WAREHOUSE_PREPARING',storeOrderKind:'PARTIAL',transportWorkflow:1,transportHandovers:{'1':{at:'2026-11-18T12:00:00Z',document:{lines:[{}]}}}},
    {...common,id:'scheduled',status:'SCHEDULED_REMOTE'},
    {...common,id:'history-normal',status:'CLOSED'},
    {...common,id:'history',status:'CLOSED',hasReturnedGoods:true,dispatchRuns:[{run:1,status:'DELIVERED',storeReceiptConfirmedAt:'2026-11-18T12:00:00Z'},{run:2,status:'DELIVERED',storeReceiptConfirmedAt:'2026-11-18T13:00:00Z'}]}];
   app.salesStoreTab='approved';document.querySelector('#content').innerHTML=renderSalesStoresV41(orders,{});
  });
  for(const section of ['approved','history']){
   await page.evaluate(section=>{document.querySelectorAll('[data-store-section]').forEach(e=>e.hidden=e.dataset.storeSection!==section);},section);
   const rows=page.locator(`[data-store-section=${section}] tr[data-store-summary-id]`);assert((await rows.count())>=1);
   if(section==='approved'){assert.equal(await page.locator('[data-store-section=approved] [data-store-summary-id=reviewed] .store-action-buttons button').count(),3);assert.equal(await page.locator('[data-store-section=approved] [data-store-summary-id=pending] .store-action-buttons button').count(),3);assert.equal(await page.locator('[data-store-section=approved] [data-store-summary-id=scheduled] .store-action-buttons button').count(),2);}
   else{const row=page.locator('[data-store-section=history] [data-store-summary-id=history]');assert.equal(await row.locator('.store-action-buttons button').count(),4);assert.equal(await page.locator('[data-store-section=history] [data-store-summary-id=history-normal] .store-action-buttons button').count(),3);assert.equal(await row.locator('[data-label=وضعیت] .store-receipt-summary .badge').count(),2);}
   for(const width of [1920,1600,1280,1024,901,900,768,390,320]){
    await page.setViewportSize({width,height:900});
    const metrics=await rows.evaluateAll(els=>els.map(row=>{const table=row.closest('table'),cell=row.querySelector('.bt-col-actions'),wrap=cell.querySelector('.store-action-buttons');const rect=e=>e.getBoundingClientRect().toJSON();return {page:document.documentElement.scrollWidth,viewport:innerWidth,table:rect(table),cells:[...row.cells].map(rect),wrapper:rect(wrap),buttons:[...wrap.querySelectorAll('button')].map(e=>({rect:rect(e),scroll:e.scrollWidth,client:e.clientWidth,height:e.clientHeight,scrollHeight:e.scrollHeight})),names:[...row.querySelectorAll('.bt-cell-main,.bt-cell-sub')].map(e=>({scroll:e.scrollHeight,client:e.clientHeight}))};}));
    for(const m of metrics){const msg=`${section}/${width} ${JSON.stringify(m)}`;assert(m.page<=m.viewport+1,msg);assert(m.buttons.every(b=>b.rect.left>=-1&&b.rect.right<=width+1&&b.scroll<=b.client+1&&b.scrollHeight<=b.height+1),msg);assert(m.buttons.every(b=>b.rect.left>=m.wrapper.left-1&&b.rect.right<=m.wrapper.right+1),msg);assert(m.names.every(n=>n.scroll<=n.client+1),msg);if(width>900){assert(m.cells[5].width>m.cells[1].width*2,msg);assert(m.cells[5].width>m.cells[4].width*2,msg);}if(width>=1280&&m.buttons.length===3)assert(m.buttons.every(b=>Math.abs(b.rect.top-m.buttons[0].rect.top)<2),msg);}
   }
  }
  assert.deepEqual(errors,[]);await context.close();
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
