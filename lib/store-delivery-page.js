'use strict';
// A delivery row represents one shipment, not one order: an order can have
// two independent services. Branch access is checked before any projection.
const {owns,admin}=require('./store-access');
const {eventDay}=require('./business-day');
const {matches}=require('./history-search');
const {orderSearchValues}=require('./store-order-search-values');
const {hasOpenStoreWork}=require('./store-order-scope');
const IN_PROGRESS=new Set(['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT']);
const DELIVERED=new Set(['DELIVERED','SALES_FINALIZED','CLOSED']);
function shipments(order){
 if(order.transportWorkflow===1&&order.orderType==='STORE')return Object.values(order.transportStoreTrips||{}).map((trip,index)=>{
  const shipment=Number(trip.run)===1?order.storeRunOps?.r1Shipment:order.storeRunOps?.r2Shipment;
  return {key:`${order.id}:trip:${trip.run??index}`,dispatch:{...trip,status:trip.status==='RECEIPT_CONFIRMED'?'DELIVERED':trip.status,deliveredAt:trip.storeReceiptConfirmedAt||null,shipmentItemIds:shipment?.itemIds||[],shipmentWeights:shipment?.weights||{}}};
 });
 return [...(Array.isArray(order.dispatches)?order.dispatches:[]),...(order.dispatch?[order.dispatch]:[])].filter(Boolean).map((dispatch,index)=>({key:`${order.id}:legacy:${index}:${dispatch.run??0}`,dispatch}));
}
function storeDeliveryPage(db,user,{kind='inProgress',branchNo='',q='',from='',to='',all=false,today='',offset=0,limit=10}={}){
 const searchValues=orderSearchValues(db);
 const scoped=(db.orders||[]).filter(o=>o.orderType==='STORE'&&(admin(user)?(!branchNo||String(o.branchNo)===String(branchNo)):owns(user,o)));
 const open=[],done=[];
 for(const order of scoped)for(const entry of shipments(order)){
  const d=entry.dispatch, row={order,dispatch:d,key:entry.key};
  if(IN_PROGRESS.has(d.status))open.push(row);
  else if(DELIVERED.has(d.status)){
   const day=eventDay(d.deliveredAt||d.storeReceiptConfirmedAt||'',db.meta?.businessDayActivatedAt);
   // Search the same branch/contact names users see, as well as legacy raw names.
   const values=searchValues(order,{driverName:d.driverName,driverPhone:d.driverPhone});
   values.push(order.storeName);
   if(!matches(q,values))continue;
   if(from||to){if(!day||(from&&day<from)||(to&&day>to))continue;}
   else if(!q&&!all&&day!==today&&!hasOpenStoreWork(order))continue;
   done.push({...row,day});
  }
 }
 open.sort((a,b)=>String(b.dispatch.assignedAt||b.order.updatedAt||b.order.createdAt||'').localeCompare(String(a.dispatch.assignedAt||a.order.updatedAt||a.order.createdAt||'')));
 done.sort((a,b)=>String(b.dispatch.deliveredAt||'').localeCompare(String(a.dispatch.deliveredAt||'')));
 const rows=kind==='delivered'?done:open;
 const revision=require('node:crypto').createHash('sha256').update(JSON.stringify(rows.map(r=>r.key))).digest('hex');
 return {total:rows.length,counts:{inProgress:open.length,delivered:done.length},offset,limit,revision,records:rows.slice(offset,offset+limit)};
}
module.exports={storeDeliveryPage,shipments};
