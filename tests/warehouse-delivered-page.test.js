'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {warehouseDeliveredPage,pendingHandover}=require('../lib/warehouse-delivered-page');
test('daily warehouse docs keep old pending handovers and paginate/filter actual history',()=>{
 const at=(day,h)=>new Date(2026,10,day,h).toISOString(),db={meta:{businessDayActivatedAt:'2020-01-01T00:00:00Z'},orders:[],audit:[],customers:[{id:'c',name:'علی کاظمی'}],products:[{id:'p',name:'محصول ویژه'}],orderItems:[]};
 for(let i=0;i<23;i++){const id='today'+i;db.orders.push({id,orderNo:String(100000+i),orderType:'REMOTE',customerId:'c',status:'SETTLED',warehouseCompletedAt:at(18,10),warehouseHandover:{physicalHandoverConfirmed:true}});db.orderItems.push({id:'i'+i,orderId:id,productId:'p',warehouseStatus:'DELIVERED'});}
 db.orders.push({id:'pending',orderType:'REMOTE',deliveryMode:'DELIVERY',status:'SETTLEMENT_PENDING',warehouseCompletedAt:at(15,10)});
 db.orders.push({id:'pending-pickup',orderType:'REMOTE',deliveryMode:'PICKUP',status:'SETTLED',warehouseCompletedAt:at(15,10)});
 db.orders.push({id:'old',orderType:'REMOTE',status:'EXITED',warehouseCompletedAt:at(15,10),warehouseHandover:{physicalHandoverConfirmed:true}});
 db.orders.push({id:'after17',orderType:'REMOTE',status:'EXITED',warehouseCompletedAt:at(17,18)});
 db.orders.push({id:'excluded',orderType:'STORE',status:'EXITED',warehouseCompletedAt:at(18,10)});
 const one=warehouseDeliveredPage(db,{today:'2026-11-18'}),two=warehouseDeliveredPage(db,{today:'2026-11-18',offset:10});assert.equal(one.total,26);assert.equal(one.ids.length,10);assert.equal(two.ids.length,10);assert.equal(one.revision,two.revision);
 const all=warehouseDeliveredPage(db,{today:'2026-11-18',limit:100});assert(all.ids.includes('pending'));assert(all.ids.includes('pending-pickup'));assert(all.ids.includes('after17'));assert(!all.ids.includes('old'));
 assert.deepEqual(warehouseDeliveredPage(db,{today:'2026-11-18',q:'محصول ویژه',limit:50}).ids.length,23);assert.equal(warehouseDeliveredPage(db,{today:'2026-11-18',q:'علي كاظمی',limit:50}).total,23);
 assert(warehouseDeliveredPage(db,{today:'2026-11-18',from:'2026-11-15',to:'2026-11-15',limit:100}).ids.includes('old'));
 assert.equal(pendingHandover({deliveryMode:'DELIVERY',status:'CLOSED'}),false);db.orders[0].status='WAREHOUSE_PREPARING';assert.notEqual(warehouseDeliveredPage(db,{today:'2026-11-18'}).revision,one.revision);
});
