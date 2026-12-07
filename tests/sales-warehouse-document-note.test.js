'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
test('فروش فقط توضیح نهایی سند عادی را می‌بیند و اصلاح در انتظار چاپ ندارد',()=>{
 const source=read('ui-src/app/06-warehouse-documents.js'),ctx=vm.createContext({esc,fa:String});
 vm.runInContext(source.slice(source.indexOf('function salesWarehouseDocumentNoteHtml('),source.indexOf('async function salesWarehouseDocumentPrint(')),ctx);
 const o={id:'a"<',orderType:'REMOTE',status:'SETTLEMENT_PENDING',warehouseCompletedAt:'now',warehouseDocumentNote:'متن <test>\nسطر دوم',warehouseWeightDraft:{documentNote:'پیش نویس'},items:[{warehouseNote:'یادداشت داخلی'}]};
 const html=ctx.salesWarehouseDocumentNoteHtml(o);assert.match(html,/متن &lt;test&gt;\nسطر دوم/);assert.match(html,/a&quot;&lt;/);assert.match(html,/data-sales-warehouse-print/);assert.doesNotMatch(html,/پیش نویس|یادداشت داخلی/);
 assert.equal(ctx.salesWarehouseDocumentNoteHtml({...o,warehouseCompletedAt:null}), '');assert.equal(ctx.salesWarehouseDocumentNoteHtml({...o,orderType:'STORE'}),'');assert.equal(ctx.salesWarehouseDocumentNoteHtml({...o,warehouseDocumentNote:'  '}),'');assert.equal(ctx.salesWarehouseDocumentNoteHtml({...o,status:'WAREHOUSE_PREPARING'}),'');
 const seals=ctx.salesWarehouseDocumentNoteHtml({...o,warehouseDocumentNote:'',warehouseSealNumbers:['001','<seal>']});assert.match(seals,/شماره پلمپ/);assert.match(seals,/001/);assert.match(seals,/&lt;seal&gt;/);assert.match(seals,/data-sales-warehouse-print/);assert.doesNotMatch(seals,/<seal>/);
 const pending=ctx.salesWarehouseDocumentNoteHtml({...o,documentEdits:[{status:'PENDING_WAREHOUSE'}]});assert.match(pending,/در صف اصلاح/);assert.doesNotMatch(pending,/data-sales-warehouse-print/);
 assert.match(ctx.salesWarehouseDocumentNoteHtml({...o,pickupHandover:{document:{documentNote:'متن سند اصلی'}}}),/متن سند اصلی/);
});
test('برگه ارسال پخش فقط توضیح عمومی snapshot را با حفظ متن و ایمن چاپ می‌کند',()=>{
 const source=read('ui-src/ui2/08-transport-invoices.js'),ctx=vm.createContext({esc,fa:String,qty:String,money:String,dt:()=> 'تاریخ'});
 const helper=read('ui-src/app/09-settlement.js');vm.runInContext(helper.slice(helper.indexOf('function salesPrintNotesHtml('),helper.indexOf('async function salesPrintNotesGet(')),ctx);
 vm.runInContext(source.slice(source.indexOf('function transportShipmentNoteHtml('),source.indexOf('async function transportShipmentNotePrint(')),ctx);
 const order={warehouseDocumentNote:'متن دیگر',transportHandovers:{'0':{document:{documentNote:'<script>\nسطر دوم',sealNumbers:['001','<seal>'],items:[{productName:'کالا',deliveredKg:2,warehouseNote:'محرمانه'}]}}}};
 const html=ctx.transportShipmentNoteHtml(order);assert.doesNotMatch(html,/&lt;script&gt;|<script>|<seal>|متن دیگر/);assert.match(html,/محرمانه/);const selected=ctx.transportShipmentNoteHtml(order,{settings:{warehouse:true},snapshot:{warehouseText:'<script>\nسطر دوم',rows:[]}});assert.match(selected,/&lt;script&gt;\nسطر دوم/);assert.doesNotMatch(selected,/<script>/);assert.match(html,/001/);assert.match(html,/&lt;seal&gt;/);assert.doesNotMatch(ctx.transportShipmentNoteHtml({}),/tr-shipment-document-note/);
});
