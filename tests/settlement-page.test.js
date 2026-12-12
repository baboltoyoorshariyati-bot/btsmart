'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {settlementPage}=require('../lib/settlement-page');
const db=()=>({orders:[],payments:[],orderItems:[],customers:[],visits:[],meta:{}});

test('settlement pages contain ten records, with pending/no-goods and store exclusions',()=>{
 const d=db();
 for(let i=0;i<23;i++)d.orders.push({id:`o${i}`,orderType:'REMOTE',status:'SETTLEMENT_PENDING',updatedAt:`2026-11-${String(i+1).padStart(2,'0')}`});
 d.orders.push({id:'store',orderType:'STORE',status:'SETTLEMENT_PENDING'},{id:'empty',orderType:'REMOTE',status:'SETTLEMENT_PENDING'});
 d.orderItems.push({orderId:'empty',itemStatus:'OUT_OF_STOCK',warehouseStatus:'OUT_OF_STOCK',deliveredKg:0});
 const a=settlementPage(d,{offset:0,limit:10}),b=settlementPage(d,{offset:10,limit:10}),c=settlementPage(d,{offset:20,limit:10});
 assert.equal(a.total,23);assert.deepEqual([a.records.length,b.records.length,c.records.length],[10,10,3]);
 assert.equal(new Set([...a.records,...b.records,...c.records].map(r=>r.order.id)).size,23);
 assert.deepEqual(settlementPage(d,{kind:'no-goods'}).records.map(r=>r.order.id),['empty']);
 assert.equal(a.revision,b.revision);d.orders[0].status='CANCELLED';assert.notEqual(settlementPage(d).revision,a.revision);
});

test('issued invoices are individually paged and filtered by normalized text and scheduled day',()=>{
 const d=db();d.customers.push({id:'c',name:'علی کاظمی',phone:'09125556677'});
 d.orders.push({id:'a',orderType:'ONSITE',status:'SETTLED',orderNo:'100',customerId:'c',shippingDueBusinessDay:'2026-11-20',documentEdits:[{paymentId:'hidden',status:'PENDING_WAREHOUSE'}]},{id:'b',orderType:'REMOTE',status:'SETTLEMENT_PENDING',transportWorkflow:1,deliveryMode:'DELIVERY',shippingDueBusinessDay:'2026-11-20',transportInvoice:{status:'PREPARED',invoiceNumber:'300001'}});
 d.payments.push({id:'p1',orderId:'a',invoiceNumber:'100001'},{id:'p2',orderId:'a',invoiceNumber:'100002'},{id:'hidden',orderId:'a',invoiceNumber:'100003'});
 const page=settlementPage(d,{kind:'issued'});assert.equal(page.total,3);assert.equal(page.records[0].transport,true);
 assert.deepEqual(settlementPage(d,{kind:'issued',q:'١٠٠٠٠٢'}).records.map(r=>r.paymentId),['p2']);
 assert.equal(settlementPage(d,{kind:'issued',q:'علي كاظمی'}).total,2);
 assert.equal(settlementPage(d,{kind:'issued',from:'2026-11-21'}).total,0);
 assert.equal(settlementPage(d,{kind:'issued',from:'2026-11-20',to:'2026-11-20'}).total,3);
 assert.equal(settlementPage(d,{kind:'pending'}).total,0);
});
