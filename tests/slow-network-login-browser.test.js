'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('ورود منتظر پاسخ کند شمارنده اعلان نمی‌ماند و بعداً به‌روز می‌شود',{skip:!exe,timeout:60000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-slow-')),base=`http://127.0.0.1:${port}`;let browser,release;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const admin=await browser.newContext();const post=async(url,data)=>{const r=await admin.request.post(base+url,{data});assert(r.ok(),`${url} ${r.status()} ${await r.text()}`);return r.json();};
  await post('/api/login',{username:'admin',password:'Initial!2345'});await post('/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'});await post('/api/admin/users',{username:'slow-sales',roleCode:'sales',fullName:'فروش',position:'آزمون',password:'Changed!2345',mustChangePassword:false});
  const ctx=await browser.newContext(),page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));let started;const seen=new Promise(r=>{started=r}),blocked=new Promise(r=>{release=r});let count=0;
  await page.route('**/api/notifications',async route=>{count++;started();await blocked;await route.continue();});
  await page.goto(base,{waitUntil:'networkidle'});await page.locator('#username').fill('slow-sales');await page.locator('#password').fill('Changed!2345');await page.locator('#loginForm [type=submit]').click();await seen;
  await page.waitForFunction(()=>app.page==='sales'&&document.querySelector('#content .sd-shell'),null,{timeout:5000}).catch(async()=>{await page.waitForFunction(()=>app.page==='sales'&&document.querySelector('#content')?.children.length>0,null,{timeout:5000});});
  assert.equal(count,1);release();release=null;await page.waitForFunction(()=>!!app.notifSnapshot,null,{timeout:5000});assert.deepEqual(errors,[]);await ctx.close();await admin.close();
 }finally{if(release)release();if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
