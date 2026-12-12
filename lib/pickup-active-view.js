'use strict';
// The pickup projection is shared by the legacy active list and the gate queue.
function pickupActiveView(db,o,visit,customers){
 const c=customers.get(o.customerId);
return {id:o.id,orderNo:o.orderNo,orderType:o.orderType,remoteEntryMode:o.remoteEntryMode||null,status:o.status,createdAt:o.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:require('./business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt),deliveryDate:o.deliveryDate||null,customerName:c?.name||'',customerPhone:c?.phone||'',recipient:visit.recipient,enteredAt:visit.createdAt,cancellation:o.pickupCancellation?{status:o.pickupCancellation.status,reason:o.pickupCancellation.reason,returnedGoods:o.settlementCancellation?.status==='CONFIRMED'}:null,handover:!!o.pickupHandover,sealNumbers:require('./warehouse-seal-view')(o),items:(o.pickupHandover?.document?.items||[]).filter(i=>!i.outOfStock&&Number(i.deliveredKg)>0).map(i=>({itemId:i.itemId,productName:i.productName,deliveredKg:i.deliveredKg}))};
}
module.exports={pickupActiveView};
