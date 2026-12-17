'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const executablePath=process.env.BT_CHROMIUM_PATH;
test('متن تحویل مشتری در فاکتورها و برگه ارسال به‌طور کامل روی A4 چاپ می‌شود',{skip:!executablePath,timeout:45000},async()=>{
 const app=fs.readFileSync('public/app.js','utf8'),ui=fs.readFileSync('public/ui2.js','utf8'),css=fs.readFileSync('public/design.css','utf8')+'\n'+fs.readFileSync('public/invoice-compact.css','utf8');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ctx=vm.createContext({esc,n:Number,fa:String,qty:String,money:x=>String(x)+' ریال',dt:()=> '۱۴۰۵/۰۹/۰۱ • ۱۰:۳۰'});
 for(const [src,a,b] of [[app,'function settlementMethodLabel(', '// Shared compact'],[ui,'function transportDeliverySignatureHtml(', 'async function transportDraftPreview('],[ui,'function transportShipmentNoteHtml(', 'async function transportShipmentNotePrint('],[ui,'function invoiceHtml(o,paySel){','async function printInvoice(']])vm.runInContext(src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a))),ctx);
 const pay={invoiceNumber:'123456',totalAmount:2000,settlementMethods:[{type:'CASH',amount:2000}]},items=[{id:'item',product:{name:'محصول'},deliveredKg:2,unitPrice:1000,finalAmount:2000}];
 const base={orderNo:'123',customer:{name:'صاحب سفارش',phone:'09121112233'},items,payment:pay};
 const pickup={...base,orderType:'REMOTE',deliveryMode:'PICKUP',pickupHandover:{document:{customerName:'صاحب سفارش',customerPhone:'09121112233',recipient:{name:'نماینده تحویل',phone:'09121112234'},items:[]}}};
 const inv={invoiceNumber:'123456',customerName:'مشتری پخش',customerPhone:'09121112233',priceLines:[{productName:'محصول',deliveredKg:2,unitPrice:1000,amount:2000}],totalAmount:2000};
 const values=[{html:ctx.invoiceHtml(pickup),name:'نماینده تحویل'},{html:ctx.invoiceHtml(base),name:'صاحب سفارش'},{html:ctx.transportDraftInvoiceHtml({orderNo:'123',dispatchPlace:'بابل'},inv),name:'مشتری پخش'},{html:ctx.transportShipmentNoteHtml({orderNo:'123',transportInvoice:inv,transportHandovers:{'0':{driverName:'راننده',document:{items:[]}}}}),name:'مشتری پخش'}];
 const browser=await require('playwright-core').chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{const page=await browser.newPage({viewport:{width:794,height:1123}});await page.emulateMedia({media:'print'});
  for(const {html,name} of values){await page.setContent(`<!doctype html><html dir="rtl"><head><style>${css}\n@page{size:A4;margin:12mm}body{margin:0;font-family:Tahoma,sans-serif}</style></head><body>${html}</body></html>`);
   const declaration=page.locator('.inv38-delivery-declaration, .tr-shipment-signature p');assert.equal(await declaration.count(),1);
   assert.equal((await declaration.innerText()).replace(/\s+/g,' ').trim(),`اینجانب ${name} اقلام فوق را صحیح و سالم تحویل گرفته و اقلام تحویلی به صورت امانت تا زمان پرداخت مبلغی ریالی آن نزد اینجانب می‌باشد.`);
   const m=await declaration.evaluate(el=>{const r=el.getBoundingClientRect();return {scroll:el.scrollWidth,client:el.clientWidth,left:r.left,right:r.right,viewport:innerWidth};});assert(m.scroll<=m.client+1&&m.left>=0&&m.right<=m.viewport,JSON.stringify(m));
   const pdf=await page.pdf({format:'A4',preferCSSPageSize:true,printBackground:true});assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,1);
  }
 }finally{await browser.close();}
});

test('فاکتور بدون قیمت قالب، سربرگ، مشخصات گیرنده و متن تحویل فاکتور عادی را حفظ می‌کند',{skip:!executablePath,timeout:60000},async()=>{
 const app=fs.readFileSync('public/app.js','utf8'),ui=fs.readFileSync('public/ui2.js','utf8'),css=fs.readFileSync('public/design.css','utf8')+'\n'+fs.readFileSync('public/invoice-compact.css','utf8');
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ctx=vm.createContext({esc,n:Number,fa:String,qty:String,money:x=>String(x)+' ریال',dt:()=> '۱۴۰۵/۰۹/۰۱',dateLabel:String});
 for(const [src,a,b] of [[app,'function settlementMethodLabel(', '// Shared compact'],[app,'function salesPrintNotesHtml(', 'async function salesPrintNotesGet('],[ui,'function transportDeliverySignatureHtml(', 'async function transportDraftPreview('],[ui,'function transportShipmentNoteHtml(', 'async function transportShipmentNotePrint('],[ui,'function invoiceHtml(o,paySel){','async function printInvoice(']])vm.runInContext(src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a))),ctx);
 const line={id:'a',itemId:'a',productName:'گوشت مرغ',product:{name:'گوشت مرغ'},deliveredKg:5.2,unitPrice:9712345,amount:9756789,finalAmount:9756789},inv={invoiceNumber:'777',customerName:'مراد فلاح',customerPhone:'09371234567',createdAt:'2026-11-18',priceLines:[line],totalAmount:9756789,settlementMethods:[{type:'CASH',amount:9756789}]};
 const order={orderType:'REMOTE',orderNo:'849',dispatchPlace:'بابلسر',scheduledBusinessDay:'2026-11-18',customer:{name:'مراد فلاح',phone:'09371234567'},items:[line],payment:inv,transportInvoice:inv,deliveryMode:'DELIVERY',transportWorkflow:1,transportHandovers:{'0':{driverName:'راننده',document:{items:[line],sealNumbers:['AB-123']}}}};
 const pickup={...order,deliveryMode:'PICKUP',transportWorkflow:0,pickupHandover:{document:{customerName:'مراد فلاح',customerPhone:'09371234567',recipient:{name:'نماینده تحویل',phone:'09121234567'},items:[line]}}};
 const notes=noPrice=>({settings:{noPrice,rows:true},snapshot:{rows:[{itemId:'a',warehouseText:'یادداشت انبار',orderText:'یادداشت سفارش'}]}});
 const pairs=[['draft',()=>ctx.transportDraftInvoiceHtml(order,inv,notes(false)),()=>ctx.transportDraftInvoiceHtml(order,inv,notes(true))],['settled',()=>ctx.invoiceHtml({...order,_salesPrintNotes:notes(false)}),()=>ctx.invoiceHtml({...order,_salesPrintNotes:notes(true)})],['pickup',()=>ctx.invoiceHtml({...pickup,_salesPrintNotes:notes(false)}),()=>ctx.invoiceHtml({...pickup,_salesPrintNotes:notes(true)})],['shipment',()=>ctx.transportShipmentNoteHtml(order,notes(false)),()=>ctx.transportShipmentNoteHtml(order,notes(true))]];
 const browser=await require('playwright-core').chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{const page=await browser.newPage();for(const [name,priced,free] of pairs){
  let baseline;
  for(const [mode,html] of [['priced',priced()],['free',free()]]){for(const [media,width] of [['screen',1280],['screen',390],['print',794]]){
   await page.setViewportSize({width,height:1123});await page.emulateMedia({media});await page.setContent(`<!doctype html><html dir="rtl"><head><style>${css}\n@page{size:A4;margin:12mm}body{margin:0;font-family:Tahoma,sans-serif}</style></head><body>${html}</body></html>`);
   const data=await page.evaluate(()=>{const sheet=document.querySelector('.inv38-sheet,.tr-shipment-note'),head=sheet.querySelector('.inv38-head,.tr-shipment-meta'),statement=sheet.querySelector('.inv38-delivery-declaration,.tr-shipment-signature p'),sign=sheet.querySelector('.inv38-verify,.tr-shipment-signature');const rect=e=>e.getBoundingClientRect().toJSON();return {header:head.innerText,headerHtml:head.innerHTML,statement:statement.innerText,sign:sign.innerText,columns:[...sheet.querySelectorAll('thead th')].map(x=>x.innerText),rows:[...sheet.querySelectorAll('tbody tr:first-child td')].map(x=>x.innerText),headRect:rect(head),signRect:rect(sign),statementRect:rect(statement),statementClient:statement.clientWidth,statementScroll:statement.scrollWidth,total:!!sheet.querySelector('.inv38-total,.tr-shipment-totals,.inv38-payment-box'),body:sheet.innerText,overflow:document.documentElement.scrollWidth};});
   const msg=`${name}/${mode}/${media}/${width} ${JSON.stringify(data)}`;
   assert.match(data.statement,/اقلام فوق را صحیح و سالم تحویل گرفته و اقلام تحویلی به صورت امانت تا زمان پرداخت مبلغی ریالی/);assert.match(data.sign,name==='pickup'?/نماینده تحویل/:/مراد فلاح/);assert(data.statementScroll<=data.statementClient+1,msg);assert(data.statementRect.left>=data.signRect.left-1&&data.statementRect.right<=data.signRect.right+1,msg);assert.equal(data.total,mode==='priced',msg);
   if(width>=794)assert(data.overflow<=width+1,msg);
   if(media==='screen'&&width===1280){if(mode==='priced')baseline=data;else{assert.equal(data.headerHtml,baseline.headerHtml,msg);assert.equal(data.statement,baseline.statement,msg);assert.deepEqual(data.columns,baseline.columns.slice(0,5),msg);assert.deepEqual(data.rows,baseline.rows.slice(0,5),msg);assert.doesNotMatch(data.body,/۹۷۱۲۳۴۵|۹۷۵۶۷۸۹|9712345|9756789/);}}
   if(media==='print'){const pdf=await page.pdf({format:'A4',preferCSSPageSize:true});assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,1,msg);}
  }}
 }}finally{await browser.close();}
});
