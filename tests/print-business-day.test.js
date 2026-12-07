'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {serviceDocument,warehouseServiceDocument}=require('../lib/store-run-print');
const db={meta:{businessDayActivatedAt:'2026-11-01T00:00:00Z'},payments:[],orderItems:[{id:'i',orderId:'o',productId:'p',requestedQty:4,requestedUnit:'کیلوگرم',runR2:[{kg:4}]}]};
const order={id:'o',orderNo:'1',orderType:'STORE',storeName:'فروشگاه',createdAt:'2026-11-18T10:00:00Z',scheduledAt:'2026-11-18T20:00:00Z',transportWorkflow:1,transportAssignments:{'2':{driverName:'راننده'}},storeRunOps:{r2Shipment:{itemIds:['i'],weights:{i:4},sentAt:'2026-11-18T21:00:00Z'}}};
const product=()=>({name:'مرغ'});
test('store documents use the appointment business day, including historical snapshots without a stored day',()=>{
 const previous=process.env.TZ;process.env.TZ='UTC';try{
 for(const sample of [order,{...order,transportHandovers:{'2':{document:{createdAt:order.createdAt,lines:[{itemId:'i',productName:'مرغ',deliveredKg:4}]}}}}]){
  const original=JSON.stringify(sample),wh=warehouseServiceDocument(db,sample,2,product),sales=serviceDocument(db,sample,2,product);
  assert.equal(wh.scheduledBusinessDay,'2026-11-19');assert.equal(sales.scheduledBusinessDay,'2026-11-19');assert.equal(wh.createdAt,order.createdAt);assert.equal(JSON.stringify(sample),original);
 }
 const old={...order,createdAt:'2026-10-30T10:00:00Z'};assert.equal(warehouseServiceDocument(db,old,2,product).scheduledBusinessDay,'2026-11-18');
 const missing={...order,scheduledAt:null};assert.equal(warehouseServiceDocument(db,missing,2,product).scheduledBusinessDay,null);assert.equal(serviceDocument(db,missing,2,product).scheduledBusinessDay,null);
 const saved={...order,transportHandovers:{'2':{document:{scheduledBusinessDay:'2026-11-20',lines:[{itemId:'i',productName:'مرغ',deliveredKg:4}]}}}};assert.equal(warehouseServiceDocument(db,saved,2,product).scheduledBusinessDay,'2026-11-20');assert.equal(serviceDocument(db,saved,2,product).scheduledBusinessDay,'2026-11-20');
 }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
test('printed store and customer documents show date only from due day, not registration time',()=>{
 const src=fs.readFileSync('public/ui2.js','utf8');const ctx={groupStorePrintLines:require('../public/store-document-group'),esc:String,fa:String,qty:String,dateLabel:x=>'DAY-'+x,formatDateTime24:x=>'TIME-'+x,whDocumentProducts:()=>'',whCustomerGroupedLines:x=>x,whSealDocument:()=>'',storeRequestRowsHtml:()=>''};vm.createContext(ctx);
 vm.runInContext(src.slice(src.indexOf('function whOrderNotes('),src.indexOf('function whCustomerGroupedLines('))+src.slice(src.indexOf('function whDeliveredDocument('),src.indexOf('\nfunction whCanRegisterHandover'))+src.slice(src.indexOf('function whStoreDocument('),src.indexOf('\nasync function whStoreDocumentDetails')),ctx);
 for(const html of [ctx.whStoreDocument({...order,run:2,scheduledBusinessDay:'2026-11-19',driverName:'راننده',lines:[]},true),ctx.whDeliveredDocument({...order,orderType:'ONSITE',scheduledBusinessDay:'2026-11-19',items:[]},true),ctx.whDeliveredDocument({...order,orderType:'REMOTE',scheduledBusinessDay:'2026-11-19',items:[]},true)]){
  assert.match(html,/تاریخ:/);assert.match(html,/DAY-2026-11-19/);assert.doesNotMatch(html,/تاریخ ثبت سفارش|TIME-2026-11-18T10:00:00Z/);
 }
 const noDate=ctx.whStoreDocument({...order,run:2,scheduledBusinessDay:null,driverName:'راننده',lines:[]},true);assert.match(noDate,/تعیین نشده/);assert.doesNotMatch(noDate,/DAY-2026-11-18/);
});
