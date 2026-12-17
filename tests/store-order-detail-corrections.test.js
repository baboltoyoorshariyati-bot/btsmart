'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
const c={esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),qty:String};vm.createContext(c);const ui=fs.readFileSync(path.join(__dirname,'../ui-src/ui2/01-sales-orders.js'),'utf8');vm.runInContext(ui.slice(ui.indexOf('function salesStoreRun2Display('),ui.indexOf('function salesStoreSavedWeight(')),c);vm.runInContext(source.slice(source.indexOf('function salesStoreChangedItems('),source.indexOf('async function openOrderDetails(')),c);
const make=()=>({storeOrderKind:'BULK',storeRunOps:{r2Shipment:{itemIds:['a','b','c'],itemNotes:{c:'یادداشت انبار <ویژه>'},documentNote:'یادداشت کلی'}},transportHandovers:{'2':{document:{lines:[{itemId:'a',productId:'p1',productName:'اول',deliveredKg:2},{itemId:'b',productId:'p2',productName:'دوم',deliveredKg:3},{itemId:'c',productId:'p3',productName:'سوم',deliveredKg:4}]}}},items:[]});
test('در توضیحات سرویس فقط ردیف تغییرکرده و ردیف دارای توضیح معتبر می‌آیند',()=>{
 const o=make();o.storeDocumentCorrections={'2':[{itemId:'a',productId:'p1',productName:'اول',deliveredKg:2},{itemId:'b',productId:'p4',productName:'محصول <اصلاح>',deliveredKg:3},{itemId:'c',productId:'p3',productName:'سوم',deliveredKg:4}]};const html=c.salesStoreDocumentNotes(o);
 assert(!html.includes('<li>اول'));assert(html.includes('محصول &lt;اصلاح&gt; (سند اصلاح‌شده)'));assert(html.includes('سوم — یادداشت انبار &lt;ویژه&gt;</li>'));assert(!html.includes('سوم — یادداشت انبار &lt;ویژه&gt; (سند اصلاح‌شده)'));assert(html.includes('یادداشت کلی'));
});
test('تغییر وزن و تاریخچهٔ قدیمی معتبرند ولی درخواست ناتمام باعث علامت اصلاح نمی‌شود',()=>{
 const o=make();delete o.transportHandovers;o.storeWeightCorrections=[{run:2,originalItems:[{itemId:'a',productId:'p1',productName:'اول',deliveredKg:2},{itemId:'b',productId:'p2',productName:'دوم',deliveredKg:3}],correctedItems:[{itemId:'a',productId:'p1',productName:'اول',deliveredKg:2.5},{itemId:'b',productId:'p2',productName:'دوم',deliveredKg:3}]},{run:1,originalItems:[{itemId:'b',deliveredKg:1}],correctedItems:[{itemId:'b',deliveredKg:2}]},{run:2,originalItems:[{itemId:'b',deliveredKg:3}],proposedItems:[{itemId:'b',deliveredKg:4}]}];
 o.items=[{id:'a',product:{name:'اول'}},{id:'b',product:{name:'دوم'}},{id:'c',product:{name:'سوم'}}];let html=c.salesStoreDocumentNotes(o);assert(html.includes('اول (سند اصلاح‌شده)'));assert(!html.includes('<li>دوم'));assert(html.includes('سوم — یادداشت انبار'));
 o.storeWeightCorrections=[];o.payment={id:'pay',deliveryRun:2};o.warehouseDocumentEditHistory=[{paymentId:'pay',before:[{itemId:'b',deliveredKg:3}],after:[{itemId:'b',deliveredKg:4}]}];html=c.salesStoreDocumentNotes(o);assert(html.includes('دوم (سند اصلاح‌شده)'));assert(!html.includes('<li>اول'));
});
test('نبود شواهد تغییر و اسناد سرویس دیگر، نام جعلی تولید نمی‌کنند',()=>{
 const o=make();o.storeRunOps.r2Shipment.itemNotes={};o.storeRunOps.r2Shipment.documentNote='';o.storeDocumentCorrections={'2':[{itemId:'a',productId:'p1',productName:'اول',deliveredKg:2},{itemId:'b',productId:'p2',productName:'دوم',deliveredKg:3},{itemId:'c',productId:'p3',productName:'سوم',deliveredKg:4}]};assert.equal(c.salesStoreDocumentNotes(o),'');
});
