'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('store correction panel flags anomalous legacy payment without presenting settlement as a store workflow',()=>{
 const source=fs.readFileSync('ui-src/ui2/06-store-services.js','utf8');
 const start=source.indexOf('function storeWeightSalesPanel('),end=source.indexOf('function storeWeightWarehousePanel(',start);
 assert(start>=0&&end>start);
 const context={esc:String,fa:String,storeItemDecisionSummary:()=>'',storeCorrectionSummary:()=>'',normalizeRole:x=>x,app:{user:{roleCode:'sales'}}};
 vm.runInNewContext(source.slice(start,end),context);
 const request={orderId:'o',id:'r',storeName:'فروشگاه',run:1,reason:'اصلاح',status:'PENDING_SALES'};
 const ordinary=context.storeWeightSalesPanel([request],false);
 assert.doesNotMatch(ordinary,/مبلغ|پرداخت|مالی|تسویه/);
 const unusual=context.storeWeightSalesPanel([{...request,financialReviewRequired:true}],false);
 assert.match(unusual,/مبلغ یا روش پرداخت غیرمنتظره/);
 assert.match(unusual,/بررسی دستی مدیر/);
 assert.doesNotMatch(unusual,/اختلاف مالی|تسویه/);
 assert.match(unusual,/data-weight-review/);
});
