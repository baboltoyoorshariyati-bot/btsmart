'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {canClose,closeIfReady,reconcileConfirmed}=require('../lib/store-transport');
function fixture(){
 const order={id:'o',orderType:'STORE',transportWorkflow:1,status:'WAREHOUSE_PREPARING',storeRunOps:{r1Shipment:{itemIds:['i']},r2Shipment:{itemIds:['i']},finalizedAt:'warehouse'},transportStoreTrips:{'1':{status:'RECEIPT_CONFIRMED',storeReceiptConfirmedAt:'first',storeReceiptConfirmedBy:'shop',lines:[{itemId:'i'}]},'2':{status:'IN_TRANSIT'}}};
 const db={orders:[order],orderItems:[{id:'i',orderId:'o',runR1:[{kg:1}],runR2:[{kg:2}],sentRun1:true,sentRun2:true,requestedQty:3}]};return {db,order};
}
test('reconciliation preserves historic receipts and only closes when every service and warehouse are done',()=>{
 const {db,order}=fixture(),audit=[];assert.equal(reconcileConfirmed(db,'now',(o,d)=>audit.push(d)),1);assert.equal(order.transportStoreTrips['1'].status,'CLOSED');assert.equal(order.transportStoreTrips['1'].storeReceiptConfirmedAt,'first');assert.equal(order.transportStoreTrips['1'].documentsReturnedAt,undefined);assert.equal(order.status,'WAREHOUSE_PREPARING');assert.deepEqual(audit,[{runs:[1],orderClosed:false}]);assert.equal(reconcileConfirmed(db,'later',()=>assert.fail()),0);
 order.transportStoreTrips['2']={status:'RECEIPT_CONFIRMED',storeReceiptConfirmedAt:'second'};delete order.storeRunOps.finalizedAt;assert.equal(reconcileConfirmed(db,'later',(o,d)=>audit.push(d)),1);assert.equal(order.status,'WAREHOUSE_PREPARING');assert.equal(canClose(db,order),false);
 order.storeRunOps.finalizedAt='later';assert.equal(closeIfReady(db,order,'final'),true);assert.equal(order.status,'CLOSED');assert.equal(order.transportClosedAt,'final');assert.equal(closeIfReady(db,order,'again'),false);
});
test('reconciliation skips locked, invalid and unconfirmed orders without creating receipt events',()=>{
 const {db,order}=fixture();assert.equal(reconcileConfirmed(db,'now',()=>assert.fail(),new Set(['o'])),0);assert.equal(order.transportStoreTrips['1'].status,'RECEIPT_CONFIRMED');
 delete order.transportStoreTrips['1'].storeReceiptConfirmedAt;assert.equal(reconcileConfirmed(db,'now',()=>assert.fail()),0);order.transportStoreTrips['1'].storeReceiptConfirmedAt='first';delete order.storeRunOps.r1Shipment;assert.equal(reconcileConfirmed(db,'now',()=>assert.fail()),0);
 order.storeRunOps.r1Shipment={};order.status='CANCELLED';assert.equal(reconcileConfirmed(db,'now',()=>assert.fail()),0);
});
