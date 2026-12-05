'use strict';
const SR=require('./store-runs');
// Close only after warehouse completion and store receipt of every actual
// service. Never create a payment or a debt for a store order.
function canClose(db,order){
 if(order.transportWorkflow!==1||order.orderType!=='STORE'||!order.storeRunOps?.finalizedAt)return false;
 const items=db.orderItems.filter(i=>i.orderId===order.id&&SR.ACTIVE(i));
 if(!items.length||items.some(i=>SR.itemBlocksClose(order,i)))return false;
 const shipments=[1,2].filter(run=>SR.runShipmentOf(order,run));
 return shipments.length>0&&shipments.every(run=>order.transportStoreTrips?.[String(run)]?.status==='CLOSED');
}
function closeIfReady(db,order,now){
 if(!canClose(db,order)||order.status==='CLOSED')return false;
 Object.assign(order,{status:'CLOSED',transportClosedAt:now,updatedAt:now});return true;
}
// Reconcile receipts recorded under the former documents-return workflow.
// Historical document-return fields are retained, and no return is invented.
// Caller holds the shared transaction and excludes experimental stock members.
function reconcileConfirmed(db,now,audit,lockedIds=new Set()){
 let count=0;
 for(const order of db.orders){
  if(order.orderType!=='STORE'||order.transportWorkflow!==1||!['WAREHOUSE_PREPARING','SETTLEMENT_PENDING','CLOSED'].includes(order.status)||lockedIds.has(order.id))continue;
  const trips=order.transportStoreTrips||{},updated={...trips},runs=[];
  for(const [key,trip] of Object.entries(trips)){
   if(trip?.status!=='RECEIPT_CONFIRMED'||!trip.storeReceiptConfirmedAt||!SR.runShipmentOf(order,Number(key)))continue;
   updated[key]={...trip,status:'CLOSED',closedAt:now};runs.push(Number(key));
  }
  if(!runs.length)continue;
  order.transportStoreTrips=updated;order.updatedAt=now;
  closeIfReady(db,order,now);
  audit(order,{runs,orderClosed:order.status==='CLOSED'});count++;
 }
 return count;
}
module.exports={canClose,closeIfReady,reconcileConfirmed};
