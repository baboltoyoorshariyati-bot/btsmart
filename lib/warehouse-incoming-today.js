'use strict';
// Shared, read-only aggregation for orders that entered the warehouse on the
// current business day. Quantities of different units are never combined.
const {eventDay}=require('./business-day');
const ENTERED_STATUSES = new Set(['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','SETTLEMENT_PENDING','SETTLED','EXITED','RETURNED_TO_SALES','DELIVERED','CLOSED','OUT_OF_STOCK']);
function incomingToday(db,day,{orderTypes}={}){
 const totals={orders:0,items:0,products:0,pending:0,preparing:0,done:0,units:{}};
 const products=new Map((db.products||[]).map(p=>[p.id,p]));
 const selected=new Map();
 for(const o of db.orders||[]){
  if(!ENTERED_STATUSES.has(o.status)||(orderTypes&&!orderTypes.includes(o.orderType)))continue;
  if(eventDay(o.activatedAt||o.createdAt,db.meta?.businessDayActivatedAt)!==day)continue;
  selected.set(o.id,o);totals.orders++;
  if(o.status==='WAREHOUSE_PENDING')totals.pending++;else if(o.status==='WAREHOUSE_PREPARING')totals.preparing++;else totals.done++;
 }
 const groups=new Map(),itemsByOrder=new Map(),round=n=>+Number(n||0).toFixed(3);
 for(const it of db.orderItems||[]){
  if(!selected.has(it.orderId)||it.itemStatus==='CANCELLED')continue;
  if(!itemsByOrder.has(it.orderId))itemsByOrder.set(it.orderId,[]);
  itemsByOrder.get(it.orderId).push(it);
 }
 // Keep the original warehouse iteration and rounding order for legacy data.
 for(const orderId of selected.keys()){
  const seen=new Set();
  for(const it of itemsByOrder.get(orderId)||[]){
   totals.items++;
   const unit=it.requestedUnit||'کیلوگرم',quantity=Number(it.requestedQty||0);
   totals.units[unit]=round((totals.units[unit]||0)+quantity);
   let row=groups.get(it.productId);
   if(!row){const p=products.get(it.productId);row={productId:it.productId,productName:p?.name||'کالای حذف‌شده',quickCode:p?.quickCode||'',orders:0,lines:0,units:{}};groups.set(it.productId,row);}
   row.lines++;row.units[unit]=round((row.units[unit]||0)+quantity);
   if(!seen.has(it.productId)){row.orders++;seen.add(it.productId);}
  }
 }
 totals.products=groups.size;
 const byProduct=[...groups.values()].sort((a,b)=>Number(b.units['کیلوگرم']||0)-Number(a.units['کیلوگرم']||0)||b.orders-a.orders||a.productName.localeCompare(b.productName,'fa'));
 return {date:day,totals,byProduct};
}
module.exports={incomingToday};
