'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const release=require('../lib/gate-release');
const {counts}=require('../lib/workload-queues');

test('legacy settlements remain visible while new settlements require a current explicit release',()=>{
 const old={id:'old',orderType:'ONSITE',status:'SETTLED'};
 const order={id:'new',orderType:'ONSITE',status:'SETTLED',deliveryMode:'PICKUP',gateRelease:{required:true}};
 const db={orders:[old,order],visits:[],orderItems:[{id:'i',orderId:'new',productId:'p',deliveredKg:2}],payments:[{id:'pay',orderId:'new',invoiceNumber:'123',verifiedAt:'2026-01-01',totalAmount:200,settlementMethods:[{type:'CASH',amount:200}]}]};
 assert.equal(release.ready(old,db),true);assert.equal(release.ready(order,db),false);assert.equal(counts(db).gateExit,1);
 order.gateRelease.version=2;order.gateRelease.digest=release.fingerprint(order,db);
 assert.equal(release.ready(order,db),true);assert.equal(counts(db).gateExit,2);
 db.payments[0].totalAmount=300;db.orderItems[0].deliveredKg=3;assert.equal(release.ready(order,db),true);assert.equal(counts(db).gateExit,2);
 order.gateRelease.digest=release.fingerprint(order,db);order.documentEdits=[{status:'PENDING_WAREHOUSE'}];assert.match(release.blocked(order,db),/اصلاح/);assert.equal(release.ready(order,db),false);
 order.documentEdits=[{status:'COMPLETED'}];assert.equal(release.ready(order,db),true);db.payments[0].settlementReviewRequired=true;assert.match(release.blocked(order,db),/بازبینی/);
 db.payments[0].settlementReviewRequired=false;order.settledLineCancellations=[{status:'COMPLETED'}];assert.equal(release.ready(order,db),false,'returning goods still needs a new release');order.gateRelease.digest=release.fingerprint(order,db);assert.equal(release.ready(order,db),true);delete order.gateRelease.version;order.gateRelease.digest='legacy-digest';assert.equal(release.ready(order,db),true,'previously released records remain released');db.payments[0].archived=true;assert.match(release.blocked(order,db),/فاکتور/);
});
