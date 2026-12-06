'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('browser: dismiss individual and all alerts for this account only',{skip:!exe,timeout:90000},async()=>{
 const {chromium}=require('playwright-core');
 const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-notif-dismiss-')),base=`http://127.0.0.1:${port}`;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});let browser;
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext(),gate=await browser.newContext(),sales=await browser.newContext(),other=await browser.newContext();
  const post=async(ctx,url,data)=>{const r=await ctx.request.post(base+url,{data});assert(r.ok(),`${url}: ${r.status()} ${await r.text()}`);return r.json();};
  await post(admin,'/api/login',{username:'admin',password:'Initial!2345'});await post(admin,'/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});
  for(const [username,roleCode] of [['gate','gate'],['sales','sales'],['sales2','sales']])await post(admin,'/api/admin/users',{username,roleCode,fullName:username,position:'تست',password:'Changed!2345',mustChangePassword:false});
  for(const [ctx,username] of [[gate,'gate'],[sales,'sales'],[other,'sales2']])await post(ctx,'/api/login',{username,password:'Changed!2345'});
  await post(gate,'/api/visits',{name:'اعلان اول',phone:'09121112233',noVehicle:true});await post(gate,'/api/visits',{name:'اعلان دوم',phone:'09121112234',noVehicle:true});
  const page=await sales.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/',{waitUntil:'networkidle'});await page.locator('#bell').click();await page.locator('.notification-row').first().waitFor();
  assert.equal(await page.locator('.notification-row').count(),2);assert.equal(await page.locator('#bellCount').innerText(),'۲');
  const dismiss=page.locator('[data-action=dismiss-notification]').first(),removed=await dismiss.getAttribute('data-id');
  let unblock,hit;const blocked=new Promise(r=>unblock=r),seen=new Promise(r=>hit=r);let once=true;
  await page.route('**/api/notifications',async route=>{if(!once)return route.continue();once=false;const r=await route.fetch();hit();await blocked;await route.fulfill({response:r});});
  await page.evaluate(()=>{void refreshIndicators()});await seen;
  const response=page.waitForResponse(r=>r.url().endsWith('/api/notifications/dismiss'));await dismiss.click();assert.equal((await response).status(),200);await page.waitForFunction(()=>document.querySelectorAll('.notification-row').length===1);assert.equal(await page.locator('#bellCount').innerText(),'۱');assert.equal(await page.locator('#modal.open').count(),0);assert.equal(await page.locator('#notificationPanel.hidden').count(),0);
  unblock();await page.waitForTimeout(300);assert.equal(await page.locator('.notification-row').count(),1);assert.equal(await page.locator('#bellCount').innerText(),'۱');await page.unroute('**/api/notifications');
  assert((await (await other.request.get(base+'/api/notifications')).json()).notifications.some(n=>n.id===removed));
  for(const width of [1280,768,390,320]){await page.setViewportSize({width,height:900});const g=await page.locator('.notification-row').evaluate(e=>{const r=e.getBoundingClientRect(),b=e.querySelector('.notification-dismiss').getBoundingClientRect();return {left:r.left,right:r.right,buttonLeft:b.left,buttonRight:b.right,page:document.documentElement.scrollWidth,width:innerWidth};});assert(g.left>=-1&&g.right<=width+1&&g.buttonLeft>=g.left-1&&g.buttonRight<=g.right+1&&g.page<=g.width+1,JSON.stringify(g));}
  page.once('dialog',d=>d.dismiss());await page.locator('[data-action=dismiss-all-notifications]').click();assert.equal(await page.locator('.notification-row').count(),1);
  page.once('dialog',d=>d.accept());const all=page.waitForResponse(r=>r.url().endsWith('/api/notifications/dismiss'));await page.locator('[data-action=dismiss-all-notifications]').click();assert.equal((await all).status(),200);await page.locator('.notification-empty').waitFor();assert(await page.locator('#bellCount').evaluate(e=>e.classList.contains('hidden')));assert.equal((await (await other.request.get(base+'/api/notifications')).json()).unread,2);
  await page.reload({waitUntil:'networkidle'});await page.locator('#bell').click();await page.locator('.notification-empty').waitFor();assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
