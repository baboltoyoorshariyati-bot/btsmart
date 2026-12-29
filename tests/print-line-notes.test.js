'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('ui-src/app/09-settlement.js','utf8'),ui=fs.readFileSync('ui-src/ui2/08-transport-invoices.js','utf8'),wh=fs.readFileSync('ui-src/ui2/05-warehouse.js','utf8');
const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function ctx(){const c={esc,fa:String,qty:String,money:String,dt:String,n:Number,dateLabel:String,settlementMethodLabel:x=>x.type,groupStorePrintLines:require('../public/store-document-group.js')};vm.createContext(c);for(const [s,a,b] of [[app,'function salesPrintNotesHtml(', 'async function salesPrintNotesGet('],[ui,'function storeRunInvoiceLines(', 'async function transportDraftPreview('],[ui,'function transportShipmentNoteHtml(', 'async function transportShipmentNotePrint('],[ui,'function invoiceHtml(o,paySel){','async function printInvoice('],[wh,'function whDocumentTares(', 'function whDeliveredDocument(']])vm.runInContext(s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a))),c);return c;}
const state={settings:{order:true,warehouse:true,sales:false},snapshot:{rows:[{itemId:'a',productName:'مرغ',orderText:'سفارش <الف>',warehouseText:'انبار الف'},{itemId:'b',productName:'مرغ',orderText:'سفارش ب',warehouseText:'انبار ب'}]}};
test('warehouse print has independent columns and safely merges same-name line notes',()=>{
 const c=ctx(),lines=[{itemId:'a',productName:'مرغ',description:'سفارش <الف>',warehouseNote:'انبار الف',deliveredKg:1},{itemId:'b',productName:'مرغ',description:'سفارش ب',warehouseNote:'انبار ب',deliveredKg:2}];
 const html=c.whDocumentProducts(c.whCustomerGroupedLines(lines),true);assert.match(html,/<th>توضیحات انبار<\/th><th>توضیحات سفارش<\/th>/);assert.match(html,/انبار الف\nانبار ب/);assert.match(html,/سفارش &lt;الف&gt;\nسفارش ب/);assert.doesNotMatch(html,/<الف>/);assert.match(html,/جمع کل خالص/);assert.match(html,/<strong>3 کیلوگرم/);
});
test('invoice and dispatch documents match notes by item id and honor saved choices',()=>{
 const c=ctx(),invoice={priceLines:[{itemId:'b',productName:'مرغ',deliveredKg:1,unitPrice:2,amount:2},{itemId:'a',productName:'مرغ',deliveredKg:2,unitPrice:3,amount:6}]};
 const draft=c.transportDraftInvoiceHtml({},invoice,state),shipping=c.transportShipmentNoteHtml({transportInvoice:invoice,transportHandovers:{'0':{document:{items:[]}}}},state);
 for(const html of [draft,shipping]){assert.match(html,/<th>توضیحات انبار<\/th><th>توضیحات سفارش<\/th>/);assert.match(html,/انبار ب[\s\S]*سفارش ب[\s\S]*انبار الف[\s\S]*سفارش &lt;الف&gt;/);assert.doesNotMatch(html,/<الف>/);}
 const order={orderType:'REMOTE',transportWorkflow:1,transportInvoice:invoice,_salesPrintNotes:state,payment:{},items:[]};assert.match(c.invoiceHtml(order),/انبار ب[\s\S]*سفارش ب[\s\S]*انبار الف[\s\S]*سفارش &lt;الف&gt;/);
 const store={orderType:'STORE',_salesPrintNotes:state,items:[],payment:{deliveryRun:1,priceLines:invoice.priceLines}};assert.match(c.invoiceHtml(store),/انبار ب[\s\S]*سفارش ب/);assert.doesNotMatch(c.invoiceHtml(store),/روش‌های تسویه/);
 const hidden={...state,settings:{...state.settings,order:false,warehouse:false}};assert.match(c.salesPrintLineCells(invoice.priceLines[0],hidden),/انبار ب[\s\S]*سفارش ب/);
 assert.doesNotMatch(c.salesPrintLineCells({itemId:'missing',description:'تغییر جدید'},state),/تغییر جدید|انبار الف/,'missing historical id must not borrow current or similarly named data');
});

test('توضیحات کلی اختیاری است ولی ردیف‌های سند انبار مشتری و فروشگاه مستقل می‌مانند',()=>{
 const c=ctx();Object.assign(c,{formatDateTime24:String,whSealDocument:()=>'',storeRequestRowsHtml:()=>''});
 vm.runInContext(wh.slice(wh.indexOf('function whDeliveredDocument('),wh.indexOf('async function whDeliveredDetails(')),c);
 vm.runInContext(wh.slice(wh.indexOf('function whStoreDocument('),wh.indexOf('async function whStoreDocumentDetails(')),c);
 const row={itemId:'a',productName:'مرغ',description:'درخواست ردیف',warehouseNote:'انبار ردیف',deliveredKg:2};
 const base={customerName:'مشتری',storeName:'فروشگاه',orderNo:'1',notes:'متن کلی سفارش',documentNote:'متن کلی انبار',items:[row],lines:[row]};
 for(const order of [false,true])for(const warehouse of [false,true]){
  for(const fn of ['whDeliveredDocument','whStoreDocument']){
   const html=c[fn]({...base,_printGeneralNotes:{order,warehouse}},true,false);
   assert.equal(html.includes('متن کلی سفارش'),order);assert.equal(html.includes('متن کلی انبار'),warehouse);assert.match(html,/انبار ردیف[\s\S]*درخواست ردیف/);
  }
  const saved={settings:{order,warehouse,sales:false},snapshot:{orderText:base.notes,warehouseText:base.documentNote,rows:[{itemId:'a',orderText:'ثبت ردیف سفارش',warehouseText:'ثبت ردیف انبار'}]}};
  const html=c.whStoreDocument({...base,_salesPrintNotes:saved},true,false);
  assert.match(html,/ثبت ردیف انبار[\s\S]*ثبت ردیف سفارش/);assert.doesNotMatch(html,/درخواست ردیف|انبار ردیف/);assert.equal(html.includes('متن کلی سفارش'),order);assert.equal(html.includes('متن کلی انبار'),warehouse);
 }
 const partial=c.whStoreDocument({...base,storeOrderKind:'PARTIAL',requestRows:[{itemId:'a',productName:'مرغ',description:'درخواست افزوده',source:'ADDITION'},{itemId:'other',productName:'مرغ',description:'نامرتبط',source:'ADDITION'}],_salesPrintNotes:{settings:{order:false,warehouse:false},snapshot:{rows:[]}}},true,false);assert.doesNotMatch(partial,/whd-request-notes|نامرتبط/);assert.match(partial,/<td class="whd-note" dir="auto">درخواست افزوده<\/td>/);
 const missing=c.whStoreDocument({...base,_salesPrintNotes:{...state,snapshot:{rows:[]}}},true,false);assert.doesNotMatch(missing,/درخواست ردیف|انبار ردیف/);
});

test('فاکتور: هیچ توضیح ردیفی در کادر کلی تکرار نمی‌شود، مستقل از تنظیمات و نام یکسان کالا',()=>{
 const c=ctx();
 const lines=[{itemId:'a',productName:'مرغ',deliveredKg:1,unitPrice:2,amount:2},{itemId:'b',productName:'مرغ',deliveredKg:2,unitPrice:3,amount:6}];
 const saved={snapshot:{orderText:'فقط کلی سفارش',warehouseText:'فقط کلی انبار',rows:[{itemId:'a',productName:'مرغ',orderText:'فقط سفارش الف',warehouseText:'فقط انبار الف'},{itemId:'b',productName:'مرغ',orderText:'فقط سفارش ب',warehouseText:'فقط انبار ب'}]},settings:{salesText:'فقط کلی فروش'}};
 for(let mask=0;mask<8;mask++){
  const state={...saved,settings:{...saved.settings,order:!!(mask&1),warehouse:!!(mask&2),sales:!!(mask&4)}};
  const invoice=c.transportDraftInvoiceHtml({}, {priceLines:lines},state),table=invoice.match(/<tbody>([\s\S]*?)<\/tbody>/)[1],notes=c.salesPrintNotesHtml(state);
  assert.match(table,/فقط انبار الف[\s\S]*فقط سفارش الف[\s\S]*فقط انبار ب[\s\S]*فقط سفارش ب/);
  assert.doesNotMatch(table,/فقط کلی/);assert.doesNotMatch(notes,/فقط سفارش الف|فقط سفارش ب|فقط انبار الف|فقط انبار ب/);
  assert.equal(notes.includes('فقط کلی سفارش'),state.settings.order);assert.equal(notes.includes('فقط کلی انبار'),state.settings.warehouse);assert.equal(notes.includes('فقط کلی فروش'),state.settings.sales);
 }
});

test('تیک ردیف‌ها همهٔ اسناد فروش را کنترل می‌کند، نه سند اصلی انبار یا متن کلی',()=>{
 const c=ctx();Object.assign(c,{formatDateTime24:String,whSealDocument:()=>'',storeRequestRowsHtml:()=>''});
 vm.runInContext(wh.slice(wh.indexOf('function whStoreDocument('),wh.indexOf('async function whStoreDocumentDetails(')),c);
 const row={itemId:'a',productName:'مرغ',description:'درخواست اولیه',warehouseNote:'یادداشت اولیه',deliveredKg:2};
 const choice={settings:{order:true,warehouse:true,sales:true,salesText:'یادداشت فروش',rows:false},snapshot:{orderText:'متن کلی سفارش',warehouseText:'متن کلی انبار',rows:[{itemId:'a',orderText:'ثبت ردیف سفارش',warehouseText:'ثبت ردیف انبار'}]}};
 const inv={priceLines:[{itemId:'a',productName:'مرغ',deliveredKg:2,unitPrice:10,amount:20}]};
 const base={orderType:'STORE',storeName:'فروشگاه',orderNo:'1',items:[row],lines:[row],requestRows:[{itemId:'a',source:'ADDITION',description:'درخواست افزوده'}],_salesPrintNotes:choice};
 const sheets=[c.transportDraftInvoiceHtml({},inv,choice),c.transportShipmentNoteHtml({transportInvoice:inv,transportHandovers:{'0':{document:{items:[row]}}}},choice),c.invoiceHtml({...base,payment:{deliveryRun:1,priceLines:inv.priceLines}}),c.whStoreDocument(base,true,false)];
 for(const html of sheets){assert.doesNotMatch(html,/ثبت ردیف سفارش|ثبت ردیف انبار|درخواست افزوده|درخواست اولیه|یادداشت اولیه/);assert.match(html,/متن کلی سفارش/);assert.match(html,/متن کلی انبار/);assert.match(html,/یادداشت فروش/);}
 assert.match(c.whStoreDocument({...base,_salesPrintNotes:undefined},true,false),/درخواست افزوده/);
 const enabled={...choice,settings:{...choice.settings,rows:true}};assert.match(c.whStoreDocument({...base,_salesPrintNotes:enabled},true,false),/ثبت ردیف سفارش/);
 assert.match(c.transportDraftInvoiceHtml({},inv,{...choice,settings:{}}),/ثبت ردیف سفارش/,'legacy document settings must retain old behavior');
});

test('گزینه‌های مستقل چاپ سند انبار برای توضیحات ردیف و کلی، مشتری و فروشگاه',()=>{
 const c=ctx();Object.assign(c,{formatDateTime24:String,whSealDocument:()=>'',storeRequestRowsHtml:()=>''});
 vm.runInContext(wh.slice(wh.indexOf('function whDeliveredDocument('),wh.indexOf('async function whDeliveredDetails(')),c);
 vm.runInContext(wh.slice(wh.indexOf('function whStoreDocument('),wh.indexOf('async function whStoreDocumentDetails(')),c);
 const lines=[{itemId:'a',productName:'مرغ',description:'متن ردیف سفارش',warehouseNote:'متن ردیف انبار',deliveredKg:2},{itemId:'b',productName:'مرغ',description:'ردیف سفارش دوم',warehouseNote:'ردیف انبار دوم',deliveredKg:3}];
 const base={customerName:'مشتری',storeName:'فروشگاه',orderNo:'1',notes:'متن کلی سفارش',documentNote:'متن کلی انبار',items:lines,lines};
 const original=JSON.stringify(base);
 for(let mask=0;mask<16;mask++)for(const merge of [false,true])for(const print of [false,true])for(const fn of ['whDeliveredDocument','whStoreDocument']){
  const opt={rowOrder:!!(mask&1),rowWarehouse:!!(mask&2),order:!!(mask&4),warehouse:!!(mask&8)};
  const html=c[fn]({...base,_printGeneralNotes:opt},print,merge);
  for(const [value,expected] of [['متن ردیف سفارش',opt.rowOrder],['ردیف سفارش دوم',opt.rowOrder],['متن ردیف انبار',opt.rowWarehouse],['ردیف انبار دوم',opt.rowWarehouse],['متن کلی سفارش',opt.order],['متن کلی انبار',opt.warehouse]])assert.equal(html.includes(value),expected,`${fn}, mask ${mask}, print ${print}, merge ${merge}: ${value}`);
  const columnCount=3+Number(opt.rowOrder)+Number(opt.rowWarehouse)+Number(!print);
  assert.match(html,new RegExp(`colspan="${columnCount-1}" class="whd-total-label"`));assert.match(html,/<strong>5 کیلوگرم<\/strong>/);
 }
 assert.equal(JSON.stringify(base),original,'print options must not change source data');
 const controls=c.whGeneralPrintControls();assert.match(controls,/توضیحات ردیف/);assert.match(controls,/توضیحات کلی/);assert.equal((controls.match(/type="checkbox"/g)||[]).length,4);assert.match(controls,/data-wh-print-row-order checked/);assert.match(controls,/data-wh-print-row-warehouse checked/);assert.match(controls,/data-wh-print-order checked/);assert.match(controls,/data-wh-print-warehouse checked/);const deselected=c.whGeneralPrintControls({order:false,warehouse:false});assert.doesNotMatch(deselected,/data-wh-print-order checked/);assert.doesNotMatch(deselected,/data-wh-print-warehouse checked/);
});
