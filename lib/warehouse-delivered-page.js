'use strict';
const {eventDay}=require('./business-day');
const {matches}=require('./history-search');
const crypto=require('node:crypto');
// Never hide older work awaiting physical handover merely because weighing is done.
function pendingHandover(order){
 if(['CANCELLED','EXITED','CLOSED','OUT_OF_STOCK'].includes(order.status))return false;
 if(order.deliveryMode==='DELIVERY')return !order.transportHandovers?.['0']?.physicalHandoverConfirmed;
 return !order.pickupHandover?.physicalHandoverConfirmed&&!order.warehouseHandover?.physicalHandoverConfirmed;
}
function completedAt(order){return order.pickupHandover?.document?.completedAt||order.transportHandovers?.['0']?.document?.completedAt||order.warehouseCompletedAt||'';}
function warehouseDeliveredPage(db,{today='',q='',from='',to='',all=false,offset=0,limit=10}={}){
 const latest=new Map();for(const e of db.audit||[])if(e.entityType==='order'&&['WAREHOUSE_FINALIZE','WAREHOUSE_DOCUMENT_EDITED','REOPEN_WAREHOUSE_PREPARING'].includes(e.action))latest.set(e.entityId,e);
 // Contacts, product names and item groupings are needed only by search.
 // The default daily queue can select documents without materializing them.
 const customers=q?new Map((db.customers||[]).map(c=>[c.id,c])):null,items=q?new Map():null;
 if(q)for(const item of db.orderItems||[]){const list=items.get(item.orderId)||[];list.push(item);items.set(item.orderId,list);}
 const products=q?new Map((db.products||[]).map(p=>[p.id,p])):null;
 const rows=[];
 for(const order of db.orders||[]){
  if(order.orderType==='STORE'||!order.warehouseCompletedAt||(order.documentEdits||[]).some(e=>e.status==='PENDING_WAREHOUSE')||['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES'].includes(order.status))continue;
  const event=latest.get(order.id);if(event?.action==='REOPEN_WAREHOUSE_PREPARING')continue;
  const saved=order.pickupHandover?.document||order.transportHandovers?.['0']?.document;
  const at=completedAt(order),day=eventDay(at,db.meta?.businessDayActivatedAt);
  if(from||to){if(!day||(from&&day<from)||(to&&day>to))continue;}
  else if(!q&&!all&&day!==today&&!pendingHandover(order))continue;
  if(q){
   const original=items.get(order.id)||[],byId=new Map(original.map(i=>[i.id,i])),recorded=['WAREHOUSE_FINALIZE','WAREHOUSE_DOCUMENT_EDITED'].includes(event?.action)&&Array.isArray(event.details?.items)?event.details.items:null;
   const source=saved?.items||(recorded||original.filter(i=>['DELIVERED','OUT_OF_STOCK'].includes(i.warehouseStatus||i.itemStatus)).map(i=>({itemId:i.id,status:i.warehouseStatus||i.itemStatus})));
   const corrections=new Map((Array.isArray(order.warehouseDocumentCorrection)?order.warehouseDocumentCorrection:[]).map(line=>[line.itemId,line]));
   const names=source.filter(line=>saved?!line.outOfStock:line.status!=='OUT_OF_STOCK'&&(byId.get(line.itemId)?.warehouseStatus||byId.get(line.itemId)?.itemStatus)!=='OUT_OF_STOCK').map(line=>saved?({...line,...corrections.get(line.itemId)}).productName:(line.productName||products.get(byId.get(line.itemId)?.productId)?.name||'—'));
   const customer=customers.get(order.customerId),number=saved?saved.orderNo:order.orderNo,docNo=saved?saved.warehouseDocumentNo:order.warehouseDocumentNo;
   if(!matches(q,[number,docNo,saved?saved.customerName:(customer?.name||'—'),saved?saved.customerPhone:customer?.phone,...names]))continue;
  }
  rows.push({id:order.id,at});
 }
 rows.sort((a,b)=>String(b.at).localeCompare(String(a.at))||String(a.id).localeCompare(String(b.id)));
 const revision=crypto.createHash('sha256').update(JSON.stringify(rows.map(r=>r.id))).digest('hex');
 return {ids:rows.slice(offset,offset+limit).map(x=>x.id),total:rows.length,offset,limit,revision};
}
module.exports={warehouseDeliveredPage,pendingHandover};
