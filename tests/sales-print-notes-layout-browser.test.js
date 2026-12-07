'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const executablePath=process.env.BT_CHROMIUM_PATH;
test('چیدمان توضیحات چاپ در همه ترکیب‌ها، متن بلند و صفحات A4', {skip:!executablePath,timeout:60000},async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../ui-src/app/09-settlement.js'),'utf8');
 const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const ctx=vm.createContext({esc});vm.runInContext(source.slice(source.indexOf('function salesPrintNotesHtml('),source.indexOf('async function salesPrintNotesGet(')),ctx);
 const css=fs.readFileSync(path.join(__dirname,'../public/invoice-compact.css'),'utf8');
 const browser=await require('playwright-core').chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:794,height:1123}});await page.emulateMedia({media:'print'});
  const snapshot={orderText:'کلی سفارش',warehouseText:'کلی انبار',rows:[{productName:'مرغ <۱>',orderText:'ردیف سفارش',warehouseText:'ردیف انبار'}]};
  for(let mask=0;mask<8;mask++){
   const settings={order:!!(mask&1),warehouse:!!(mask&2),sales:!!(mask&4),salesText:'فروش <script> متنی'};
   const html=ctx.salesPrintNotesHtml({settings,snapshot});
   await page.setContent(`<!doctype html><html lang="fa" dir="rtl"><head><style>${css}@page{size:A4;margin:12mm}body{font-family:Tahoma,sans-serif}</style></head><body><main>${html}</main></body></html>`);
   const text=await page.locator('main').innerText();assert.equal(text.includes('کلی سفارش'),settings.order);assert.equal(text.includes('کلی انبار'),settings.warehouse);assert.equal(text.includes('ردیف انبار'),false);assert.equal(text.includes('فروش <script> متنی'),settings.sales);assert.equal(await page.locator('main script').count(),0);
   for(const group of await page.locator('.sales-print-note-group').all())assert((await group.boundingBox()).height<100,'short note box must remain compact');
  }
  const many={...snapshot,rows:Array.from({length:120},(_,i)=>({productName:'محصول '+i,orderText:'توضیح'+('طولانی'.repeat(30)),warehouseText:'انبار'}))};
  const markup=ctx.salesPrintNotesHtml({settings:{order:true,warehouse:true,sales:true,salesText:'پایان'},snapshot:many});
  await page.setContent(`<!doctype html><html dir="rtl"><head><style>${css}@page{size:A4;margin:12mm}body{font-family:Tahoma,sans-serif}</style></head><body><main>${markup}</main></body></html>`);
  const layout=await page.locator('main').evaluate(root=>({scroll:root.scrollWidth,width:root.clientWidth,items:root.querySelectorAll('li').length}));assert.equal(layout.items,0);assert(layout.scroll<=layout.width+1,JSON.stringify(layout));
  const pdf=await page.pdf({format:'A4',preferCSSPageSize:true});assert((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length>=1);
 }finally{await browser.close();}
});
