'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const executablePath=process.env.BT_CHROMIUM_PATH;
test('production requests ten records, loads more and searches the entire data set',{skip:!executablePath,timeout:90000},async()=>{
 const {chromium}=require('playwright-core'),port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-production-pages-')),cwd=path.join(__dirname,'..'),env={...process.env,DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345',PORT:String(port),HOST:'127.0.0.1'};
 const seed=spawnSync(process.execPath,['-e',`const s=require('./lib/store');s.init();const d=s.get();for(let i=0;i<23;i++){d.customers.push({id:'c'+i,name:'تولید مشتری '+i});d.orders.push({id:'o'+i,orderNo:String(100000+i),orderType:'REMOTE',customerId:'c'+i,status:'WAREHOUSE_PENDING',createdAt:'2026-11-01T10:00:00Z'});}s.save();`],{cwd,env,encoding:'utf8'});assert.equal(seed.status,0,seed.stderr);
 const proc=spawn(process.execPath,['server.js'],{cwd,env,stdio:['ignore','pipe','pipe']}),base=`http://127.0.0.1:${port}`;let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});const context=await browser.newContext(),post=async(url,data)=>{const r=await context.request.post(base+url,{data});assert(r.ok(),url+' '+await r.text());};
  await post('/api/login',{username:'admin',password:'Initial!2345'});await post('/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});await post('/api/admin/users',{username:'prod-pages',roleCode:'production',fullName:'تولید',position:'تست',password:'Changed!2345',mustChangePassword:false});await post('/api/login',{username:'prod-pages',password:'Changed!2345'});
  const page=await context.newPage(),urls=[],errors=[];page.on('request',r=>urls.push(r.url()));page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/',{waitUntil:'networkidle'});urls.length=0;
  await page.locator('#railNav [data-cartable=orders]').click();await page.waitForFunction(()=>app.productionState.loaded&&!app.productionState.loading);assert.equal(await page.locator('#productionResults article').count(),10);assert.equal(await page.evaluate(()=>app.productionState.total),23);
  assert.equal(urls.filter(u=>u.includes('/api/production/orders?')).length,1);assert(urls.some(u=>u.includes('limit=10')));
  await page.locator('#productionPages button').evaluate(el=>el.click());await page.waitForFunction(()=>app.productionState.offset===20);assert.equal(await page.locator('#productionResults article').count(),20);
  await page.locator('#productionPages').evaluate(el=>{el.scrollIntoView();window.dispatchEvent(new Event('scroll'));});await page.waitForFunction(()=>app.productionState.offset===23);assert.equal(await page.locator('#productionResults article').count(),23);
  urls.length=0;await page.evaluate(()=>productionRefresh());const refreshed=urls.filter(u=>u.includes('/api/production/orders?'));assert.equal(refreshed.length,1);assert.equal(new URL(refreshed[0]).searchParams.get('limit'),'30');assert.equal(await page.locator('#productionResults article').count(),23);
  await page.locator('#productionQuery').fill('تولید مشتری 0');await page.locator('#productionSearch button[type=submit]').click();await page.waitForFunction(()=>app.productionState.query==='تولید مشتری 0'&&app.productionState.loaded&&!app.productionState.loading);assert.equal(await page.locator('#productionResults article').count(),1);
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
