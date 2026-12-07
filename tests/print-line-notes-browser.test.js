'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('ستون‌های توضیحات بلند در چاپ A4 چندصفحه‌ای بریده یا سرریز نمی‌شوند',{skip:!process.env.BT_CHROMIUM_PATH,timeout:60000},async()=>{
 const app=fs.readFileSync('ui-src/app/09-settlement.js','utf8'),ui=fs.readFileSync('ui-src/ui2/08-transport-invoices.js','utf8'),wh=fs.readFileSync('ui-src/ui2/05-warehouse.js','utf8');
 const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const c={esc,fa:String,qty:String,money:String,dt:String,n:Number,dateLabel:String,settlementMethodLabel:x=>x.type};vm.createContext(c);
 for(const [s,a,b] of [[app,'function salesPrintNotesHtml(', 'async function salesPrintNotesGet('],[ui,'function storeRunInvoiceLines(', 'async function transportDraftPreview('],[ui,'function transportShipmentNoteHtml(', 'async function transportShipmentNotePrint('],[ui,'function invoiceHtml(o,paySel){','async function printInvoice('],[wh,'function whDocumentTares(', '// Order notes are distinct']])vm.runInContext(s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a))),c);
 const text='شرح‌طولانی'.repeat(25)+' پایان',lines=Array.from({length:25},(_,i)=>({id:'i'+i,itemId:'i'+i,productName:'محصول '+i,product:{name:'محصول '+i},deliveredKg:2,unitPrice:100,finalAmount:200,amount:200,warehouseNote:text,description:text}));
 const state={settings:{order:false,warehouse:false,sales:false},snapshot:{rows:lines.map(x=>({itemId:x.id,orderText:x.description,warehouseText:x.warehouseNote}))}};
 const invoice={priceLines:lines,totalAmount:5000},documents=[`<div class="whd-doc">${c.whDocumentProducts(lines,true)}</div>`,c.transportShipmentNoteHtml({transportInvoice:invoice,transportHandovers:{'0':{document:{items:lines}}}},state),c.invoiceHtml({orderType:'REMOTE',transportWorkflow:1,transportInvoice:invoice,_salesPrintNotes:state,payment:{totalAmount:5000},items:lines})];
 const css=['public/design.css','public/invoice-compact.css','public/warehouse-document.css'].map(p=>fs.readFileSync(p,'utf8')).join('\n');
 const browser=await require('playwright-core').chromium.launch({executablePath:process.env.BT_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{const page=await browser.newPage({viewport:{width:794,height:1123}});await page.emulateMedia({media:'print'});for(const html of documents){
  await page.setContent(`<!doctype html><html lang="fa" dir="rtl"><head><style>${css}\n@page{size:A4;margin:12mm}body{margin:0;font-family:Tahoma,sans-serif}</style></head><body>${html}</body></html>`);
  const result=await page.evaluate(()=>{const table=document.querySelector('table'),r=table.getBoundingClientRect(),cells=[...table.querySelectorAll('tbody td')];return {tableWidth:r.width,bodyWidth:document.body.clientWidth,overflow:cells.filter(x=>x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1).length,notes:cells.filter(x=>x.textContent.includes('پایان')).length};});
  assert.equal(result.notes,50,JSON.stringify(result));assert.equal(result.overflow,0,JSON.stringify(result));assert(result.tableWidth<=result.bodyWidth+1,JSON.stringify(result));const pdf=await page.pdf({format:'A4',preferCSSPageSize:true});assert((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length>1);
 }}finally{await browser.close();}
});
