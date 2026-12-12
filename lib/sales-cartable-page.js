'use strict';
// Non-store sales queues. Return identifiers only here; the route enriches just
// the requested page, keeping the existing order projection and permissions.
const {orderScheduledDay}=require('./business-day');
const {normalize}=require('./history-search');
const crypto=require('node:crypto');
function salesCartablePage(db,{kind,q='',offset=0,limit=10}={}){
 let rows;
 if(kind==='onsite'){
  const customers=new Map((db.customers||[]).map(c=>[c.id,c])),term=normalize(q);
  rows=(db.visits||[]).filter(v=>v.status==='WAITING_SALES').filter(v=>{
   const c=customers.get(v.customerId);return !term||[c?.name,c?.phone,c?.plate].some(x=>normalize(x).includes(term));
  }).slice().reverse();
 }else if(kind==='remote'){
  rows=(db.orders||[]).filter(o=>o.orderType==='REMOTE'&&['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES','SETTLEMENT_PENDING'].includes(o.status)&&!(o.transportWorkflow===1&&o.deliveryMode==='DELIVERY'&&['PREPARED','CLOSED'].includes(o.transportInvoice?.status))&&!['DELIVERED','SALES_FINALIZED','CLOSED'].includes(o.dispatch?.status)).slice().reverse();
 }else if(kind==='flow'){
  rows=(db.orders||[]).filter(o=>o.orderType!=='STORE'&&['WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES'].includes(o.status)).sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
 }else if(kind==='future'){
  // Pending scheduled orders remain actionable even when activation is blocked
  // (for example, a cancellation awaits sales) or a legacy date is missing.
  rows=(db.orders||[]).filter(o=>o.orderType==='REMOTE'&&o.status==='SCHEDULED_REMOTE').sort((a,b)=>String(a.scheduledAt||'').localeCompare(String(b.scheduledAt||'')));
 }else throw Error('Invalid sales cartable');
 const revision=crypto.createHash('sha256').update(JSON.stringify(rows.map(o=>o.id))).digest('hex');
 return {total:rows.length,offset,limit,revision,rows:rows.slice(offset,offset+limit)};
}
function futureOverdue(order,today,activatedAt){
 const day=orderScheduledDay(order,activatedAt)||order.scheduledDate||'';
 return !!day&&!!today&&day<today;
}
module.exports={salesCartablePage,futureOverdue};
