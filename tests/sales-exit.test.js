'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const exit=require('../lib/sales-exit'),release=require('../lib/gate-release');

test('customer referral requires one unambiguous linked or matching open visit',()=>{
 const o={id:'o',customerId:'c',orderType:'REMOTE',deliveryMode:'DELIVERY',status:'SETTLEMENT_PENDING',transportInvoice:{status:'PREPARED',invoiceNumber:'1'}};
 const db={orders:[o],customers:[{id:'c'},{id:'old',mergedInto:'c'}],visits:[],payments:[]};
 assert.match(exit.state(o,db).reason,/ورود/);
 db.visits.push({id:'v',customerId:'old',status:'WAITING_SALES'});
 assert.deepEqual(exit.state(o,db),{available:true,visitId:'v',visitIsUnlinked:true});
 db.visits.push({id:'v2',customerId:'c',status:'WAITING_SALES'});assert.match(exit.state(o,db).reason,/چند مراجعه/);
 db.visits.pop();o.visitId='v';db.visits[0].status='ORDERED';assert.equal(exit.state(o,db).available,true);
 db.orders.push({id:'other',visitId:'v'});assert.equal(exit.state(o,db).available,false);db.orders.pop();
 db.visits[0].customerId='different';assert.equal(exit.state(o,db).available,false);
});

test('correction pauses an existing customer referral; a returned line invalidates it',()=>{
 const o={id:'o',visitId:'v',customerId:'c',orderType:'ONSITE',deliveryMode:'DELIVERY',transportInvoice:{status:'PREPARED',invoiceNumber:'1'}};
 const db={orders:[o],visits:[{id:'v',orderId:'o',customerId:'c',status:'ORDERED'}],payments:[]};
 o.customerExit={status:'PENDING',visitId:'v',version:2,digest:release.fingerprint(o)};
 assert(exit.customerPending(o,db));o.documentEdits=[{status:'PENDING_WAREHOUSE'}];assert(!exit.customerPending(o,db));
 o.documentEdits[0].status='COMPLETED';assert(exit.customerPending(o,db));
 o.settledLineCancellations=[{status:'COMPLETED'}];assert(!exit.customerPending(o,db));assert(exit.state(o,db).available);
 o.customerExit.digest=release.fingerprint(o);assert(exit.customerPending(o,db));
});
