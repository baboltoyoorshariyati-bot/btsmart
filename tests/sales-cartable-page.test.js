'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {salesCartablePage}=require('../lib/sales-cartable-page');
test('sales queues have independent ten-record server pages and correct membership',()=>{
 const db={customers:[{id:'c',name:'علی کاظمی',phone:'0912',plate:'۱۲۳'}],visits:[],orders:[]};
 for(let i=0;i<23;i++){db.visits.push({id:'v'+i,status:'WAITING_SALES',customerId:'c'});db.orders.push({id:'o'+i,orderType:'REMOTE',status:'WAREHOUSE_PENDING',updatedAt:'2026-11-'+String(i+1).padStart(2,'0')});}
 db.orders.push({id:'store',orderType:'STORE',status:'WAREHOUSE_PENDING'},{id:'issued',orderType:'REMOTE',status:'SETTLEMENT_PENDING',transportWorkflow:1,deliveryMode:'DELIVERY',transportInvoice:{status:'PREPARED'}},{id:'future',orderType:'REMOTE',status:'SCHEDULED_REMOTE',scheduledDate:'2999-01-01',scheduledAt:'2999-01-01T08:00'});
 for(const kind of ['onsite','remote','flow']){const first=salesCartablePage(db,{kind}),last=salesCartablePage(db,{kind,offset:20});assert.equal(first.total,23,kind);assert.equal(first.rows.length,10);assert.equal(last.rows.length,3);assert.equal(first.revision,last.revision);}
 assert.equal(salesCartablePage(db,{kind:'onsite',q:'علي كاظمی'}).total,23);assert.equal(salesCartablePage(db,{kind:'onsite',q:'غیرموجود'}).total,0);
 assert.equal(salesCartablePage(db,{kind:'future'}).total,1);
 const first=salesCartablePage(db,{kind:'remote'});db.orders[0].status='CANCELLED';assert.notEqual(first.revision,salesCartablePage(db,{kind:'remote'}).revision);
});

test('scheduled orders remain visible when overdue, blocked, or missing a legacy date',()=>{
 const db={orders:[
  {id:'old',orderType:'REMOTE',status:'SCHEDULED_REMOTE',scheduledDate:'2020-01-01',pickupCancellation:{status:'PENDING_SALES'}},
  {id:'missing',orderType:'REMOTE',status:'SCHEDULED_REMOTE'},
  {id:'future',orderType:'REMOTE',status:'SCHEDULED_REMOTE',scheduledDate:'2999-01-01'},
  {id:'finished',orderType:'REMOTE',status:'CANCELLED',scheduledDate:'2020-01-01'},
  {id:'store',orderType:'STORE',status:'SCHEDULED_REMOTE',scheduledDate:'2020-01-01'}]};
 const rows=salesCartablePage(db,{kind:'future'}).rows;assert.deepEqual(new Set(rows.map(o=>o.id)),new Set(['old','missing','future']));
});

test('overdue warning uses the system business day and retains legacy scheduling semantics',()=>{
 const {futureOverdue}=require('../lib/sales-cartable-page');
 const {businessDay}=require('../lib/business-day');
 const stamp=(day,hour,minute=0)=>new Date(2026,10,day,hour,minute).toISOString();
 const order={scheduledAt:stamp(18,18),createdAt:stamp(18,10)};
 const activated=stamp(1,10);
 assert.equal(futureOverdue(order,businessDay(stamp(18,16,59)),activated),false);
 assert.equal(futureOverdue(order,businessDay(stamp(18,17)),activated),false);
 assert.equal(futureOverdue(order,businessDay(stamp(19,17)),activated),true);
 assert.equal(futureOverdue(order,'2026-11-19',stamp(20,0)),true);
 assert.equal(futureOverdue({scheduledDate:'2026-11-17'},'2026-11-18',activated),true);
 assert.equal(futureOverdue({},'2026-11-18',activated),false);
});
