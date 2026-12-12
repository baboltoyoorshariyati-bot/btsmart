'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {storeDeliveryPage}=require('../lib/store-delivery-page');
const db=()=>({meta:{businessDayActivatedAt:'2020-01-01T00:00:00Z'},customers:[],orders:[]});
test('delivery pages preserve each shipment, branch isolation, unfinished orders and business-day history',()=>{
 const d=db(),user={roleCode:'store',id:'u',branchNo:2},other={roleCode:'store',id:'x',branchNo:3};
 const when=(day,h)=>new Date(2026,10,day,h).toISOString();
 for(let i=0;i<23;i++)d.orders.push({id:'o'+i,orderNo:String(420000+i),orderType:'STORE',branchNo:2,transportWorkflow:1,transportStoreTrips:{1:{run:1,status:'IN_TRANSIT',driverName:'راننده '+i}},createdAt:when(1,10)});
 d.orders.push({id:'double',status:'CLOSED',orderType:'STORE',branchNo:2,transportWorkflow:1,transportStoreTrips:{1:{run:1,status:'CLOSED',storeReceiptConfirmedAt:when(17,18),driverName:'مهدی'},2:{run:2,status:'CLOSED',storeReceiptConfirmedAt:when(18,10),driverName:'علی'}}});
 d.orders.push({id:'old',status:'CLOSED',orderType:'STORE',branchNo:2,transportWorkflow:1,transportStoreTrips:{1:{run:1,status:'CLOSED',storeReceiptConfirmedAt:when(16,10),driverName:'قدیمی'}}});
 d.orders.push({id:'pending-correction',status:'CLOSED',orderType:'STORE',branchNo:2,transportWorkflow:1,storeWeightCorrections:[{run:1,status:'PENDING_RECEIPT'}],transportStoreTrips:{1:{run:1,status:'CLOSED',storeReceiptConfirmedAt:when(16,10),driverName:'نیازمند تأیید'}}});
 d.orders.push({id:'elsewhere',orderType:'STORE',branchNo:3,transportWorkflow:1,transportStoreTrips:{1:{run:1,status:'IN_TRANSIT'}}});
 const open=storeDeliveryPage(d,user,{today:'2026-11-18'});assert.equal(open.total,23);assert.equal(open.records.length,10);assert.equal(open.counts.delivered,3);assert.equal(storeDeliveryPage(d,other,{today:'2026-11-18'}).total,1);
 const second=storeDeliveryPage(d,user,{today:'2026-11-18',offset:10});assert.equal(second.records.length,10);assert.equal(second.revision,open.revision);assert.equal(storeDeliveryPage(d,user,{kind:'delivered',today:'2026-11-18'}).total,3);assert(storeDeliveryPage(d,user,{kind:'delivered',today:'2026-11-18'}).records.some(r=>r.order.id==='pending-correction'));
 assert.equal(storeDeliveryPage(d,user,{kind:'delivered',q:'قدیمی',today:'2026-11-18'}).total,1);
 assert.equal(storeDeliveryPage(d,user,{kind:'delivered',from:'2026-11-16',to:'2026-11-16',today:'2026-11-18'}).total,2);
 assert.equal(storeDeliveryPage(d,user,{kind:'delivered',all:true,today:'2026-11-18'}).total,4);
 assert.equal(storeDeliveryPage(d,{roleCode:'admin'},{branchNo:'3',today:'2026-11-18'}).total,1);
 d.orders[0].transportStoreTrips['1'].status='CLOSED';assert.notEqual(storeDeliveryPage(d,user,{today:'2026-11-18'}).revision,open.revision);
});

test('delivery history searches displayed branch names, raw legacy names, and the displayed contact',()=>{
 const d=db();d.customers.push({id:'c',name:'مشتری اصلی',phone:'09120000000'});d.visits=[{id:'v',customerId:'c'}];
 d.orders.push({id:'o',status:'CLOSED',orderType:'STORE',branchNo:2,storeName:'مرکزی',visitId:'v',transportWorkflow:1,transportStoreTrips:{1:{run:1,status:'CLOSED',storeReceiptConfirmedAt:'2026-11-18T10:00:00Z',driverName:'راننده'}}});
 const user={roleCode:'store',branchNo:2},find=q=>storeDeliveryPage(d,user,{kind:'delivered',q,today:'2026-11-18'}).total;
 assert.equal(find('شعبه ۲'),1);assert.equal(find('مرکزی'),1);assert.equal(find('مشتری اصلی'),1);assert.equal(find('۰۹۱۲۰۰۰۰۰۰۰'),1);assert.equal(find('راننده'),1);assert.equal(find('شعبه ۳'),0);
});
