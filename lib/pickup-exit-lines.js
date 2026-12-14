'use strict';
// A completed pre-settlement cancellation does not rewrite the signed handover.
// A line may be omitted from the gate cargo list only if its exact physical
// return and sales approval are recorded against the original line.
function returnedLine(db,order,line){
 const item=(db.orderItems||[]).find(i=>i.orderId===order.id&&i.id===line.itemId);
 if(!item||item.itemStatus!=='CANCELLED'||item.productId!==line.productId||Number(item.deliveredKg)!==Number(line.deliveredKg))return false;
 const records=(order.postDocumentLineCancellations||[]).filter(c=>c.itemId===line.itemId);
 if(records.length!==1)return false;
 const c=records[0],r=(order.lineCancellationRequests||[]).find(x=>x.id===c.requestId&&x.itemId===line.itemId&&x.status==='COMPLETED');
 if(!r||c.physicalHandover!==true||r.physicalHandover!==true||r.confirmedReturned!==true||!r.returnId||c.returnId!==r.returnId||Number(c.originalDeliveredKg)!==Number(line.deliveredKg)||Number(r.deliveredKg)!==Number(line.deliveredKg))return false;
 const ticket=(db.dispatchReturns||[]).find(t=>t.id===r.returnId);
 return !!ticket&&ticket.status==='RECEIVED'&&ticket.origin==='LINE_CANCELLATION'&&ticket.orderId===order.id&&ticket.itemId===line.itemId&&ticket.requestId===r.id&&Number(ticket.kg)===Number(line.deliveredKg);
}
function pickupExitLines(db,order){
 return (order.pickupHandover?.document?.items||[]).filter(i=>!i.outOfStock&&Number(i.deliveredKg)>0&&!returnedLine(db,order,i));
}
module.exports={returnedLine,pickupExitLines};
