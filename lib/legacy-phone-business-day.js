'use strict';
// Old telephone orders used midnight as an activation sentinel. Repair only
// open, never-finalized records for which the creation audit corroborates the
// sentinel and there has been no later schedule/deadline edit. The caller owns
// a SQLite write transaction and persists the audit and order together.
const dates=require('./business-day');
const {canChange}=require('./shipping-deadline');
function candidate(order,events,activation){
 if(!order || order.orderType!=='REMOTE' || order.source!=='SALES_REMOTE' || !['WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(order.status))return null;
 if(order.businessDueDay || order.shippingDueBusinessDay || order.scheduleSetAt || order.approvedAt || order.warehouseCompletedAt || order.warehouseDocumentNo || order.transportInvoice || order.exitedAt || order.completedAt || order.pickupHandover || order.warehouseHandover || order.transportDeparture || order.dispatch || (order.dispatches||[]).length || Object.keys(order.transportHandovers||{}).length || Object.keys(order.transportStoreTrips||{}).length)return null;
 const created=Date.parse(order.createdAt), start=Date.parse(activation);
 if(!order.createdAt || !activation || !Number.isFinite(created) || !Number.isFinite(start) || created<start)return null;
 const date=dates.localDay(order.createdAt), corrected=dates.businessDay(order.createdAt);
 if(!date || corrected===date || order.scheduledDate!==date || order.scheduledAt!==`${date}T00:00`)return null;
 if(!canChange(order,events))return null;
 const creates=events.filter(e=>e.action==='CREATE_REMOTE_ORDER');
 if(creates.length!==1 || creates[0].details?.scheduledAt!==order.scheduledAt || creates[0].details?.scheduledDate!==date)return null;
 if(events.some(e=>['UPDATE_REMOTE_ORDER','ORDER_SHIPPING_DAY_CHANGED','WAREHOUSE_FINALIZE','PICKUP_PHYSICAL_HANDOVER','WAREHOUSE_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER','FINAL_SETTLEMENT','FINAL_EXIT','PICKUP_GOODS_EXIT','SEND_TO_DISPATCH','DISPATCH_DRIVER_EXIT','DISPATCH_GATE_EXIT','DISPATCH_FINAL_EXIT','DISPATCH_DELIVERED','TRANSPORT_DEPARTURE'].includes(e.action)))return null;
 return corrected;
}
function recover(db,audit){
 const events=new Map();
 for(const event of db.audit||[]){
  if(event.entityType!=='order')continue;
  if(!events.has(event.entityId))events.set(event.entityId,[]);
  events.get(event.entityId).push(event);
 }
 // A stale status is not proof that an invoice or delivered item is absent.
 const protectedIds=new Set((db.payments||[]).map(p=>p.orderId));
 for(const item of db.orderItems||[])if(item.itemStatus==='DELIVERED' || Number(item.deliveredKg)>0)protectedIds.add(item.orderId);
 let count=0;
 for(const order of db.orders||[]){
  if(protectedIds.has(order.id))continue;
  const after=candidate(order,events.get(order.id)||[],db.meta?.businessDayActivatedAt);
  if(!after)continue;
  const before=dates.orderScheduledDay(order,db.meta?.businessDayActivatedAt);
  order.businessDueDay=after;
  audit(order,{before,after,reason:'اصلاح خودکار موعد سفارش تلفنی قدیمی بر اساس ساعت واقعی ثبت',scheduledAt:order.scheduledAt,createdAt:order.createdAt});
  count++;
 }
 return count;
}
module.exports={candidate,recover};
