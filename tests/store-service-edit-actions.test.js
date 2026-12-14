'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),ui=fs.readFileSync(path.join(root,'ui-src/ui2/02-invoice-edits.js'),'utf8'),store=fs.readFileSync(path.join(root,'ui-src/ui2/06-store-services.js'),'utf8');
const c={esc:x=>String(x??''),app:{user:{roleCode:'store'}}};vm.createContext(c);
vm.runInContext(ui.slice(ui.indexOf('function storeProductCorrectionButtons('),ui.indexOf('async function openStoreProductCorrection(')),c);
vm.runInContext(store.slice(store.indexOf('function storeDeliveredCorrectionActions('),store.indexOf('function st38DeliveredRow(')),c);
test('فروش فقط یک دکمه ویرایش برای هر سرویس قابل اصلاح دارد',()=>{
 const order={id:'o',orderType:'STORE',status:'WAREHOUSE_PREPARING',storeOrderKind:'BULK',items:[{itemStatus:'ACTIVE'}],storeRun:{items:[{r1Kg:2,r2Kg:4}]},storeRunOps:{r1Shipment:{itemIds:['a']},r2Shipment:{itemIds:['a']}},transportHandovers:{1:{document:{lines:[{itemId:'a'}]}},2:{document:{lines:[{itemId:'a'}]}}}};
 const html=c.storeProductCorrectionButtons(order);
 assert.equal((html.match(/data-store-product-edit=/g)||[]).length,2);
 assert.equal((html.match(/data-store-product-edit="1"/g)||[]).length,1);assert.equal((html.match(/data-store-product-edit="2"/g)||[]).length,1);
 assert.match(html,/>ویرایش سرویس اول</);assert.match(html,/>ویرایش سرویس دوم</);assert.doesNotMatch(html,/>[^<]*(?:اصلاح وزن|ویرایش محصول)/);
 const partial=c.storeProductCorrectionButtons({...order,storeOrderKind:'PARTIAL'});assert.equal((partial.match(/data-store-product-edit=/g)||[]).length,1);assert.match(partial,/>ویرایش محموله</);
});
test('فروشگاه فقط یک گزینه ویرایش در همان محموله دارد و سرویس نامشخص حدس زده نمی‌شود',()=>{
 const order={id:'o',orderType:'STORE',storeOrderKind:'BULK',transportWorkflow:1};
 const html=c.storeDeliveredCorrectionActions(order,{run:2,storeReceiptConfirmedAt:'2026-01-01'});
 assert.equal((html.match(/<button/g)||[]).length,1);assert.match(html,/data-run="2"/);assert.match(html,/>ویرایش<\/button>/);
 assert.doesNotMatch(c.storeDeliveredCorrectionActions(order,{run:0,storeReceiptConfirmedAt:'yes'}),/<button/);
 assert.equal(c.storeDeliveredCorrectionActions(order,{run:1}), '');
});
test('فروشگاه پیش از دریافت نیز فقط سرویس‌های در دسترس را ویرایش می‌کند',()=>{
 const o={id:'o',orderType:'STORE',storeOrderKind:'BULK',status:'WAREHOUSE_PENDING',transportWorkflow:1,items:[{id:'a',itemStatus:'ACTIVE'}]};
 let html=c.storeInProgressCorrectionActions(o);assert.equal((html.match(/data-store-weight-open/g)||[]).length,1);assert.match(html,/data-run="1"/);assert.doesNotMatch(html,/data-run="2"/);
 o.status='SCHEDULED_REMOTE';assert.match(c.storeInProgressCorrectionActions(o),/data-run="1"/);
 o.status='WAREHOUSE_PREPARING';o.items[0].movedToR2={};o.storeRunOps={r1Shipment:{itemIds:['a']}};o.transportStoreTrips={'1':{storeReceiptConfirmedAt:'2026-01-01'}};
 html=c.storeInProgressCorrectionActions(o);assert.doesNotMatch(html,/data-run="1"/);assert.match(html,/data-run="2"/);
 assert.equal(c.storeInProgressCorrectionActions({...o,status:'CANCELLED'}),'');c.app.user.roleCode='sales';assert.equal(c.storeInProgressCorrectionActions(o),'');c.app.user.roleCode='store';
});
