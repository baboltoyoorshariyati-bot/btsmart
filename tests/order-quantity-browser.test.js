'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const exe=process.env.BT_CHROMIUM_PATH;
test('مرورگر: مقدار همه ردیف‌ها در ثبت و ویرایش الزامی و داده‌های فرم محفوظ است', {skip:!exe,timeout:120000},async()=>{
 const {chromium}=require('playwright-core');const port=await new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-order-quantity-')),base=`http://127.0.0.1:${port}`;let browser;
 const proc=spawn(process.execPath,['server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:String(port),DATA_DIR:dir,ADMIN_INITIAL_PASSWORD:'Initial!2345'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('startup timeout')),15000);proc.stdout.on('data',d=>{if(String(d).includes('"listening"')){clearTimeout(t);resolve();}});proc.once('exit',c=>reject(Error('exit '+c)));});
  browser=await chromium.launch({executablePath:exe,args:['--no-sandbox','--disable-dev-shm-usage']});const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [url,data] of [['/api/login',{username:'admin',password:'Initial!2345'}],['/api/account/password',{currentPassword:'Initial!2345',newPassword:'Changed!2345'}]])assert.equal((await ctx.request.post(base+url,{data})).status(),200);
  await page.goto(base+'/',{waitUntil:'networkidle'});
  for(const [sub,prefix,key,form] of [['remote','phone','phoneDraft','#phoneOrderFormV25'],['future','future','futureDraft','#futureOrderFormV25'],['create','store','storeDraft','#storeOrderForm']]){
   await page.evaluate(async ([sub,prefix])=>{await go(prefix==='store'?'store':'sales',sub);if(app.salesFetchPromise)await app.salesFetchPromise;clearInterval(app.timer);app.timer=null;},[sub,prefix]);
   const result=await page.evaluate(async ({prefix,key,form})=>{
    const rows=[{productId:'p01',productLabel:'اول',requestedQty:'2',requestedUnit:'عدد',description:'نگهداری'},{productId:'p02',productLabel:'دوم',requestedQty:'',requestedUnit:'عدد',description:'ردیف دوم'}];
    app[key]=rows;renderOrderLineArea(prefix,key);const el=document.querySelector(form),input=el.querySelector(`[data-op-qty="${prefix}-1"]`);
    const native={required:input.required,valid:input.checkValidity()};
    for(const [name,value] of Object.entries({name:'مشتری',phone:'09120000000',dispatchPlace:'بابل',scheduledDate:today(),deliveryDate:businessToday(),scheduledTime:'08:30',deliveryMode:'PICKUP'})){const field=el.querySelector(`[name="${name}"]`);if(field)field.value=value;}
    const original=api,calls=[];api=async(url,opts)=>{calls.push(JSON.parse(opts.body));throw Error('test capture')};
    const invoke=async()=>{if(prefix==='phone')await submitPhoneOrderV25(el);else if(prefix==='future')await submitFutureOrderV25(el);else{el.dispatchEvent(new SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:el.querySelector('[type=submit]')}));await new Promise(r=>setTimeout(r,30));}};
    try{await invoke();const blocked={calls:calls.length,focus:document.activeElement===input,qty:rows[1].requestedQty,description:rows[0].description,notes:el.querySelector('[name=notes]')?.value};input.value='۱٫۵';input.dispatchEvent(new Event('input',{bubbles:true}));await invoke();return {native,blocked,calls};}finally{api=original;}
   },{prefix,key,form});
   assert.deepEqual(result.native,{required:true,valid:false});assert.deepEqual(result.blocked,{calls:0,focus:true,qty:'',description:'نگهداری',notes:''},prefix);assert.equal(result.calls.length,1,prefix);assert.deepEqual(result.calls[0].items.map(x=>x.requestedQty),[2,1.5]);
  }
  await page.route('**/api/visits?*',route=>route.fulfill({json:{visits:[{id:'visit-test',customer:{name:'مشتری'},status:'WAITING_SALES'}]}}));
  await page.evaluate(async()=>{await go('sales','onsite');if(app.salesFetchPromise)await app.salesFetchPromise;clearInterval(app.timer);app.timer=null;await openOrder('visit-test');});
  const onsite=await page.evaluate(async()=>{app.orderDraft=[{productId:'p01',productLabel:'اول',requestedQty:'2',requestedUnit:'عدد'},{productId:'p02',productLabel:'دوم',requestedQty:'',requestedUnit:'عدد'}];renderOrderLines();const mode=document.querySelector('[data-delivery-mode]');if(mode)mode.value='PICKUP';const original=api,calls=[];api=async(url,opts)=>{calls.push(JSON.parse(opts.body));throw Error('test capture')};try{await submitOrder('visit-test');const blocked={calls:calls.length,focus:document.activeElement?.dataset.qty,rows:app.orderDraft.length};const el=document.querySelector('[data-qty="1"]');el.value='۱٫۵';el.dispatchEvent(new Event('input',{bubbles:true}));await submitOrder('visit-test');return{blocked,calls};}finally{api=original;}});
  assert.deepEqual(onsite.blocked,{calls:0,focus:'1',rows:2});assert.deepEqual(onsite.calls[0].items.map(x=>x.requestedQty),[2,1.5]);
  for(const kind of ['returned','salesStore']){
   const result=await page.evaluate(async kind=>{const rows=[{id:'i',productId:'p01',productLabel:'اول',requestedQty:'2',requestedUnit:'عدد'},{productId:'p02',productLabel:'دوم',requestedQty:'',requestedUnit:'عدد'}];if(kind==='returned'){app.returnEdit={items:rows};renderReturnedOrderEditor({id:'x',orderNo:'1',customer:{}});}else{app.salesStoreEdit={items:rows};renderSalesStoreEditor({id:'x',orderNo:'1'});}const original=api,calls=[];api=async(url,opts)=>{calls.push(JSON.parse(opts.body));throw Error('test capture')};try{const invoke=()=>kind==='returned'?saveReturnedOrder('x'):saveSalesStoreOrder('x');await invoke();const input=document.querySelector(kind==='returned'?'[data-return-qty="1"]':'[data-ss-qty="1"]'),blocked={calls:calls.length,focus:document.activeElement===input,rows:rows.length,required:input.required};input.value='۱٫۵';input.dispatchEvent(new Event('input',{bubbles:true}));await invoke();return{blocked,calls};}finally{api=original;closeModal();}},kind);
   assert.deepEqual(result.blocked,{calls:0,focus:true,rows:2,required:true});assert.deepEqual(result.calls[0].items.map(x=>x.requestedQty),[2,1.5]);
  }
  for(const kind of ['storeEdit','storeAddition','customerAddition']){
   const result=await page.evaluate(async kind=>{
    const original=api,calls=[];api=async(url,opts)=>{if(!opts)return {order:{id:'x',orderNo:'1',orderType:'REMOTE',status:kind==='customerAddition'?'WAREHOUSE_PENDING':'STORE_PENDING_SALES',items:[{id:'i',productId:'p01',product:{name:'اول'},requestedQty:2,requestedUnit:'عدد'}]}};calls.push(JSON.parse(opts.body));throw Error('test capture')};
    try{
     if(kind==='storeEdit')await openStoreOrderEdit('x');else if(kind==='storeAddition')await openStoreAddition('x');else await openCustomerAddition('x');
     const form=document.querySelector(kind==='storeEdit'?'#storeOrderEditForm':kind==='storeAddition'?'#storeAdditionForm':'#customerAdditionForm'),key=kind==='storeEdit'?'storeEditDraft':'storeAdditionDraft',prefix=kind==='storeEdit'?'storeedit':'storeaddition';
     app[key]=[{productId:'p01',productLabel:'اول',requestedQty:'2',requestedUnit:'عدد',description:'نگهداری'},{productId:'p02',productLabel:'دوم',requestedQty:'',requestedUnit:'عدد'}];renderOrderLineArea(prefix,key);
     const input=form.querySelector(`[data-op-qty="${prefix}-1"]`),button=form.querySelector('[type=submit],button:not([type])');
     const submit=async()=>{form.dispatchEvent(new SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:button}));await new Promise(r=>setTimeout(r,25));};
     await submit();const blocked={calls:calls.length,focus:document.activeElement===input,rows:app[key].length,description:app[key][0].description,required:input.required};form.querySelector('[data-action=op-remove-line][data-index="1"]').click();const afterRemoval=app[key].length;await submit();const removedItems=calls[0]?.items.length;app[key].push({productId:'p02',productLabel:'دوم',requestedQty:'',requestedUnit:'عدد'});renderOrderLineArea(prefix,key);const replacement=form.querySelector(`[data-op-qty="${prefix}-1"]`);replacement.value='۱٫۵';replacement.dispatchEvent(new Event('input',{bubbles:true}));await submit();return {blocked,calls,afterRemoval,removedItems};
    }finally{api=original;closeModal();}
   },kind);
   assert.deepEqual(result.blocked,{calls:0,focus:true,rows:2,description:'نگهداری',required:true},kind);assert.equal(result.afterRemoval,1,kind);assert.equal(result.removedItems,1,kind);assert.deepEqual(result.calls[1].items.map(x=>x.requestedQty),[2,1.5],kind);
  }
  assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();if(proc.exitCode===null&&proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill('SIGTERM');await done;}fs.rmSync(dir,{recursive:true,force:true});}
});
