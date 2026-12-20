'use strict';
// Explicit allow-list: the gate verifies cargo, never prices, payments or signatures.
module.exports=function gateOrderView(o,db){
 const filtered=db&&(o.settledLineCancellations||[]).some(r=>['PENDING_FINANCIAL_REVIEW','COMPLETED'].includes(r.status))?new Set(require('./pickup-exit-lines').pickupExitLines(db,o).map(i=>i.itemId)):null;
 const customer=o.customer||{},visit=o.visit||{},storeName=o.orderType==='STORE'?require('./store-name').storeDisplayName(o.storeName,o.branchNo):o.storeName;
 return {id:o.id,orderNo:o.orderNo,orderType:o.orderType,status:o.status,createdAt:o.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:o.scheduledBusinessDay||null,updatedAt:o.updatedAt,exitedAt:o.exitedAt,warehouseCompletedAt:o.warehouseCompletedAt,storeName,storeOrderKind:o.storeOrderKind,
 sealNumbers:require('./warehouse-seal-view')(o,o.dispatch?.run),
 customer:{name:customer.name,phone:customer.phone,plate:customer.plate},visit:{id:visit.id,status:visit.status,recipient:visit.recipient},
 items:(o.items||[]).filter(i=>!filtered||filtered.has(i.id)).map(i=>({id:i.id,itemStatus:i.itemStatus,product:{name:i.product?.name||i.productName||'—'},deliveredKg:i.deliveredKg})),
 dispatch:o.dispatch?{run:o.dispatch.run,status:o.dispatch.status,driverName:o.dispatch.driverName,driverPhone:o.dispatch.driverPhone,driverPlate:o.dispatch.driverPlate,vehicleType:o.dispatch.vehicleType,driverExitAt:o.dispatch.driverExitAt,gateExitAt:o.dispatch.gateExitAt,gateExitBy:o.dispatch.gateExitBy}:null};
};
