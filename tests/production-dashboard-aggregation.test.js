'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {incomingToday}=require('../lib/warehouse-incoming-today');
const {businessDay,eventDay}=require('../lib/business-day');
test('production aggregation includes every eligible order, groups by product and distinct order, and never combines units',()=>{
 const day='2026-10-19',orders=[],orderItems=[];
 for(let n=0;n<35;n++){
  orders.push({id:'o'+n,status:n===0?'RETURNED_TO_SALES':'WAREHOUSE_PENDING',orderType:n%2?'STORE':'REMOTE',createdAt:day+'T10:00:00'});
  orderItems.push({orderId:'o'+n,productId:'p',requestedQty:0.125,requestedUnit:'کیلوگرم'});
 }
 orderItems.push({orderId:'o0',productId:'p',requestedQty:2,requestedUnit:'عدد'}, {orderId:'o0',productId:'p',requestedQty:999,requestedUnit:'عدد',itemStatus:'CANCELLED'});
 for(const [id,status,date,type] of [['cancel','CANCELLED',day,'STORE'],['pending','STORE_PENDING_SALES',day,'STORE'],['future','SCHEDULED_REMOTE',day,'REMOTE'],['old','CLOSED','2026-10-18','REMOTE'],['other','WAREHOUSE_PENDING',day,'UNKNOWN']]){
  orders.push({id,status,orderType:type,createdAt:date+'T10:00:00'});orderItems.push({orderId:id,productId:'p',requestedQty:100,requestedUnit:'عدد'});
 }
 // Activation time, not registration time, defines the warehouse entry day.
 orders.push({id:'activated',status:'WAREHOUSE_PENDING',orderType:'STORE',createdAt:'2026-10-18T10:00:00',activatedAt:day+'T10:00:00'});
 orderItems.push({orderId:'activated',productId:'p2',requestedQty:4,requestedUnit:'عدد'});
 const db={orders,orderItems,products:[{id:'p',name:'مرغ',quickCode:'01',price:999},{id:'p2',name:'ران',quickCode:'02'}],meta:{}};
 const result=incomingToday(db,day,{orderTypes:['STORE','REMOTE','ONSITE']});
 assert.deepEqual(result.totals,{orders:36,items:37,products:2,pending:35,preparing:0,done:1,units:{'کیلوگرم':4.375,'عدد':6}});
 assert.deepEqual(result.byProduct[0],{productId:'p',productName:'مرغ',quickCode:'01',orders:35,lines:36,units:{'کیلوگرم':4.375,'عدد':2}});
 assert.deepEqual(result.byProduct[1].units,{'عدد':4});assert.doesNotMatch(JSON.stringify(result),/price|999/);
});
test('shared aggregation observes the configured business-day activation boundary',()=>{
 const at='2026-10-19T18:00:00',activation='2026-10-19T12:00:00',day=businessDay(at);
 const db={orders:[{id:'o',orderType:'ONSITE',status:'WAREHOUSE_PENDING',createdAt:at}],orderItems:[],products:[],meta:{businessDayActivatedAt:activation}};
 assert.equal(incomingToday(db,day).totals.orders,1);
 assert.equal(incomingToday(db,eventDay(at,null)).totals.orders,day===eventDay(at,null)?1:0);
});
