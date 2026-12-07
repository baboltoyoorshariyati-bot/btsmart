'use strict';
// Read-only references to current data; never change signed historical details
// or claim that today's product name was recorded at the time of the event.
function auditContext(db, entry){
 const details=entry.details||{};
 const itemId=entry.entityType==='order_item'?entry.entityId:details.itemId;
 const item=(db.orderItems||[]).find(row=>row.id===itemId);
 const orderId=entry.entityType==='order'?entry.entityId:(details.orderId||item?.orderId);
 const order=(db.orders||[]).find(row=>row.id===orderId);
 const productId=entry.entityType==='product'?entry.entityId:(details.productId||item?.productId);
 const product=(db.products||[]).find(row=>row.id===productId);
 return {orderNo:order?.orderNo||null,productName:product?.name||null};
}
module.exports={auditContext};
