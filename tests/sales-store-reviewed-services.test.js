'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../public/ui2.js'),'utf8'),context={badge:s=>`<span>${s}</span>`,esc:s=>String(s)};vm.createContext(context);vm.runInContext(source.slice(source.indexOf('function salesStoreReviewedRuns('),source.indexOf('function renderSalesStoresV41(')),context);
test('only physically handed-over and sales-reviewed services move; remaining work stays in processing',()=>{
 const order={transportWorkflow:1,storeOrderKind:'BULK',status:'WAREHOUSE_PREPARING',transportHandovers:{1:{},2:{}},transportStoreReviews:{1:{}},storeRunOps:{finalizedAt:'now'}};
 assert.deepEqual([...context.salesStoreReviewedRuns(order)],[1]);assert(context.salesStoreStillProcessing(order));
 order.transportStoreReviews[2]={};assert.deepEqual([...context.salesStoreReviewedRuns(order)],[1,2]);assert(!context.salesStoreStillProcessing(order));
 order.storeRunOps.finalizedAt=null;assert(context.salesStoreStillProcessing(order),'unfinished warehouse work remains visible');
 order.storeRunOps.finalizedAt='now';order.status='RETURNED_TO_SALES';assert(context.salesStoreStillProcessing(order),'returned work remains actionable');
 assert.equal(context.salesStoreStillProcessing({...order,status:'CLOSED'}),false);
 assert.deepEqual([...context.salesStoreReviewedRuns({...order,transportWorkflow:0})],[]);
 assert.deepEqual([...context.salesStoreReviewedRuns({...order,transportHandovers:{},transportStoreReviews:{1:{}}})],[],'review without handover is not a shipment');
 const partial={...order,status:'WAREHOUSE_PREPARING',storeOrderKind:'PARTIAL',transportHandovers:{1:{}},transportStoreReviews:{1:{}},storeRunOps:{finalizedAt:'now'}};
 assert.deepEqual([...context.salesStoreReviewedRuns(partial)],[1]);assert(!context.salesStoreStillProcessing(partial));
});
test('sales review, gate exit and store receipt show distinct service stages',()=>{
 const o={transportStoreTrips:{}};assert.match(context.salesStoreReviewedStatus(o,1),/منتظر خروج نگهبانی/);o.transportStoreTrips[1]={departedAt:'now',status:'IN_TRANSIT'};assert.match(context.salesStoreReviewedStatus(o,1),/در حال ارسال/);o.transportStoreTrips[1].storeReceiptConfirmedAt='now';assert.match(context.salesStoreReviewedStatus(o,1),/دریافت فروشگاه تأیید شد/);
});

test('store progress separates warehouse remainder from each shipment, including legacy delivery',()=>{
 const o={storeOrderKind:'BULK',transportWorkflow:1,status:'WAREHOUSE_PREPARING',storeRunOps:{r1Shipment:{},finalizedAt:null},transportHandovers:{1:{}},transportStoreReviews:{},transportStoreTrips:{}};
 assert.match(context.salesStoreProgressHtml(o),/سرویس اول: تحویل به راننده ثبت شد؛ منتظر بررسی فروش/);
 assert.match(context.salesStoreProgressHtml(o),/باقی سفارش: در حال آماده‌سازی انبار/);
 o.transportStoreReviews[1]={};assert.match(context.salesStoreProgressHtml(o),/سرویس اول: تأیید فروش؛ منتظر خروج نگهبانی/);
 o.transportStoreTrips[1]={status:'IN_TRANSIT',departedAt:'now'};assert.match(context.salesStoreProgressHtml(o),/سرویس اول: در حال ارسال به فروشگاه/);
 o.storeRunOps.r2Shipment={};o.transportHandovers[2]={};assert.match(context.salesStoreProgressHtml(o),/سرویس دوم: تحویل به راننده ثبت شد؛ منتظر بررسی فروش/);
 o.storeRunOps.finalizedAt='now';assert.doesNotMatch(context.salesStoreProgressHtml(o),/آماده‌سازی/);
 o.transportStoreTrips[1]={status:'CLOSED',storeReceiptConfirmedAt:'now'};assert.match(context.salesStoreProgressHtml(o),/سرویس اول: دریافت فروشگاه تأیید شد/);
 const partial={...o,storeOrderKind:'PARTIAL',transportStoreTrips:{1:{status:'IN_TRANSIT'}},storeRunOps:{r1Shipment:{},finalizedAt:'now'}};
 assert.match(context.salesStoreProgressHtml(partial),/محموله: در حال ارسال به فروشگاه/);assert.doesNotMatch(context.salesStoreProgressHtml(partial),/آماده‌سازی|سرویس دوم/);
 const old={storeOrderKind:'BULK',status:'WAREHOUSE_PREPARING',storeRunOps:{r1Shipment:{},finalizedAt:'now'},dispatchRuns:[{run:1,status:'IN_TRANSIT'}]};
 assert.match(context.salesStoreProgressHtml(old),/سرویس اول: در حال ارسال به فروشگاه/);assert.doesNotMatch(context.salesStoreProgressHtml(old),/آماده‌سازی/);
 old.dispatchRuns[0].status='DELIVERED';assert.match(context.salesStoreProgressHtml(old),/تحویل راننده ثبت شد؛ منتظر تأیید فروش/);
 old.dispatchRuns[0].status='SALES_FINALIZED';assert.match(context.salesStoreProgressHtml(old),/منتظر تأیید دریافت فروشگاه/);
 old.dispatchRuns[0].storeReceiptConfirmedAt='now';assert.match(context.salesStoreProgressHtml(old),/دریافت فروشگاه تأیید شد/);
 const unnumbered={status:'WAREHOUSE_PREPARING',storeRunOps:{finalizedAt:'now'},dispatch:{status:'IN_TRANSIT'}};
 assert.match(context.salesStoreProgressHtml(unnumbered),/محموله قدیمی \(بدون شماره سرویس\): در حال ارسال/);assert.doesNotMatch(context.salesStoreProgressHtml(unnumbered),/سرویس اول|آماده‌سازی/);
 unnumbered.dispatch.status='DELIVERED';unnumbered.storeReceiptConfirmedAt='now';assert.match(context.salesStoreProgressHtml(unnumbered),/دریافت فروشگاه تأیید شد/);
 assert.equal(context.salesStoreServiceStage({storeRunOps:{r1Shipment:{}}},1),'ارسال انبار ثبت شد؛ منتظر اقدام فروش');
 assert.equal(context.salesStoreProgressHtml({status:'WAREHOUSE_PENDING'}),'<span>WAREHOUSE_PENDING</span>');
});
