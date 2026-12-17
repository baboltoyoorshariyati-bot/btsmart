'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('ui-src/app/09-settlement.js','utf8'),ui=fs.readFileSync('ui-src/ui2/08-transport-invoices.js','utf8'),legacy=fs.readFileSync('ui-src/app/03-legacy-sales-admin.js','utf8');
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function setup(){const c={esc,fa:String,qty:String,money:x=>`MONEY${x}`,dt:String,n:Number,dateLabel:String,settlementMethodLabel:x=>x.type};vm.createContext(c);for(const [s,a,b] of [[app,'function salesPrintNotesHtml(','async function salesPrintNotesGet('],[ui,'function storeRunInvoiceLines(','async function transportDraftPreview('],[ui,'function transportShipmentNoteHtml(','async function transportShipmentNotePrint('],[ui,'function invoiceHtml(o,paySel){','async function printInvoice(']])vm.runInContext(s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a))),c);return c;}
test('خروجی سه سند بدون هیچ داده مالی در HTML و با حفظ وزن و توضیحات است',()=>{
 const c=setup(),notes={settings:{noPrice:true,order:true,warehouse:true,sales:true,salesText:'یادداشت فروش',rows:true},snapshot:{orderText:'یادداشت کلی سفارش',warehouseText:'یادداشت کلی انبار',rows:[{itemId:'a',orderText:'درخواست <خطر>',warehouseText:'یادداشت انبار'}]}};
 const line={id:'a',itemId:'a',product:{name:'مرغ <تازه>'},productName:'مرغ <تازه>',deliveredKg:4,unitPrice:98765431,amount:98765432,finalAmount:98765432};
 const invoice={priceLines:[line],invoiceNumber:'111',customerName:'مشتری',customerPhone:'09120000000',totalAmount:98765433,discountAmount:98765434,additionsAmount:98765435,deposit:{type:'CASH',amount:98765436},settlementMethods:[{type:'CASH',amount:98765437}]};
 const order={id:'o',orderType:'REMOTE',orderNo:'222',dispatchPlace:'شهر',scheduledBusinessDay:'1405-01-01',customer:{name:'مشتری'},items:[line],payment:invoice,transportWorkflow:1,transportInvoice:invoice,transportHandovers:{'0':{driverName:'راننده',document:{items:[line],sealNumbers:['پلمپ']}}},_salesPrintNotes:notes,deposit:{status:'RECEIVED',amount:98765438}};
 const before=JSON.stringify(order);const docs=[c.invoiceHtml(order),c.transportDraftInvoiceHtml(order,invoice,notes),c.transportShipmentNoteHtml(order,notes)];
 for(const html of docs){assert.match(html,/data-price-free-document/);assert.match(html,/مرغ &lt;تازه&gt;/);assert.match(html,/درخواست &lt;خطر&gt;/);assert.match(html,/یادداشت انبار/);assert.match(html,/یادداشت فروش/);assert.match(html,/4 کیلوگرم/);assert.doesNotMatch(html,/9876543|MONEY|<script|<خطر>|<تازه>|روش‌های تسویه|بیعانه|<th>فی<\/th>|<th>مبلغ<\/th>|inv38-total-box|tr-shipment-totals/);assert.match(html,/اینجانب <strong>مشتری<\/strong> اقلام فوق را صحیح و سالم تحویل گرفته و اقلام تحویلی به صورت امانت تا زمان پرداخت مبلغی ریالی آن نزد اینجانب می‌باشد/);}
 const normal={...notes,settings:{...notes.settings,noPrice:false}}, priced=[c.invoiceHtml({...order,_salesPrintNotes:normal}),c.transportDraftInvoiceHtml(order,invoice,normal),c.transportShipmentNoteHtml(order,normal)];
 for(let i=0;i<docs.length;i++){
  const part=(html,re)=>html.match(re)?.[0];
  assert.equal(part(docs[i],i===2?/<div class="tr-shipment-meta">[\s\S]*?<\/div><\/div>/:/<div class="inv38-head[\s\S]*?<section class="inv38-order-dates"/),part(priced[i],i===2?/<div class="tr-shipment-meta">[\s\S]*?<\/div><\/div>/:/<div class="inv38-head[\s\S]*?<section class="inv38-order-dates"/));
  assert.equal(part(docs[i],/<p(?: class="inv38-delivery-declaration")?>اینجانب[\s\S]*?<\/p>/),part(priced[i],/<p(?: class="inv38-delivery-declaration")?>اینجانب[\s\S]*?<\/p>/));
  assert.match(priced[i],/MONEY9876543/);
 }
 assert.equal(JSON.stringify(order),before);
 // Legacy renderer must also fail closed when this setting is active.
 vm.runInContext(legacy.slice(legacy.indexOf('function invoiceHtml(o,paySel){'),legacy.indexOf('async function printInvoice(',legacy.indexOf('function invoiceHtml(o,paySel){'))),c);
 assert.doesNotMatch(c.invoiceHtml(order),/9876543|MONEY/);
});
test('تنظیم برای اسناد قدیمی به طور پیش‌فرض خاموش و فقط بولی است',()=>{const n=require('../lib/sales-print-notes');assert.equal(n.clean({}, {rows:true}).noPrice,false);assert.equal(n.clean({noPrice:true}).noPrice,true);assert.throws(()=>n.clean({noPrice:'true'}),e=>e.status===400);});
