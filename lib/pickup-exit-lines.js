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
// Settled invoices remain immutable.  Only a confirmed, exact physical return
// allows the gate to omit a line; a free-form financial note is never proof.
function returnedSettledLine(db,order,line){
 const item=(db.orderItems||[]).find(i=>i.orderId===order.id&&i.id===line.itemId);
 if(!item||item.itemStatus==='CANCELLED'||item.productId!==line.productId||Number(item.deliveredKg)!==Number(line.deliveredKg))return false;
 const rows=(order.settledLineCancellations||[]).filter(r=>r.itemId===line.itemId&&['PENDING_FINANCIAL_REVIEW','COMPLETED'].includes(r.status));
 if(rows.length!==1)return false;
 const r=rows[0],recorded=(r.snapshot?.handover?.document?.items||[]).filter(x=>x.itemId===line.itemId);
 if(JSON.stringify(r.snapshot?.handover)!==JSON.stringify(order.pickupHandover||order.warehouseHandover)||recorded.length!==1||recorded[0].productId!==line.productId||Number(recorded[0].deliveredKg)!==Number(line.deliveredKg)||r.snapshot?.documentNo!==(order.pickupHandover||order.warehouseHandover)?.document?.warehouseDocumentNo||r.confirmedReturned!==true||!r.returnId||Number(r.deliveredKg)!==Number(line.deliveredKg))return false;
 const tickets=(db.dispatchReturns||[]).filter(t=>t.id===r.returnId);
 const t=tickets[0];return tickets.length===1&&t.status==='RECEIVED'&&t.origin==='SETTLED_LINE_CANCELLATION'&&t.orderId===order.id&&t.itemId===line.itemId&&t.requestId===r.id&&Number(t.kg)===Number(line.deliveredKg);
}
const pendingPhysicalReview=order=>(order.settledLineCancellations||[]).some(r=>['PENDING_WAREHOUSE','PENDING_SALES'].includes(r.status));
function pickupExitLines(db,order){
 // Keep the signed physical handover unchanged for evidence. Once a document
 // correction is reviewed, gate verification uses its corrected product and
 // weight; return checks still refer to the original immutable evidence.
 const corrections=new Map((Array.isArray(order.warehouseDocumentCorrection)?order.warehouseDocumentCorrection:[]).map(i=>[i.itemId,i]));
 return ((order.pickupHandover||order.warehouseHandover)?.document?.items||[])
  .filter(i=>!i.outOfStock&&Number(i.deliveredKg)>0&&!returnedLine(db,order,i)&&!returnedSettledLine(db,order,i))
  .map(i=>corrections.has(i.itemId)?{...i,...corrections.get(i.itemId)}:i)
  .filter(i=>!i.outOfStock&&Number(i.deliveredKg)>0);
}
// Reject stale or inconsistent cancellation evidence instead of quietly
// restoring the returned cargo or allowing exit against an ambiguous record.
function assertExitEvidence(db,order){
 const {fail}=require('./http');
 if(pendingPhysicalReview(order))fail(409,'درخواست لغو قلم در انتظار بررسی انبار یا فروش است؛ خروج تا تأیید بازگشت متوقف است.');
 const lines=(order.pickupHandover||order.warehouseHandover)?.document?.items||[];
 for(const r of order.settledLineCancellations||[]){
  if(!['PENDING_FINANCIAL_REVIEW','COMPLETED'].includes(r.status))continue;
  const matches=lines.filter(i=>i.itemId===r.itemId);
  if(matches.length!==1||!returnedSettledLine(db,order,matches[0]))fail(409,'سابقه بازگشت قلم با سند یا رسید مطابقت ندارد؛ بررسی مدیر لازم است.');
 }
}
module.exports={returnedLine,returnedSettledLine,pendingPhysicalReview,pickupExitLines,assertExitEvidence};
