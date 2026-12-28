'use strict';
// Pickup routes are available by default. An emergency rollback cannot hide
// the workflow while a managed order or a pickup visit is still in flight.
const { atomicRoute: route,fail,normalizeRole}=require('../http');
const store=require('../store');
const {normalizePlate}=require('../domain');
const service=require('../pickup-transaction-service');
function staged(){if(!require('../pickup-feature').enabled())fail(404,'مسیر API پیدا نشد.');}
// Service responses for gate and warehouse contain identifiers, visits and
// immutable documents only, never the raw order with its financial fields.
route('GET','/api/pickup/orders',{roles:['gate']},ctx=>{
 staged();const q=normalizePlate(String(ctx.query.get('q')||'').trim().slice(0,80));
 const entryList=ctx.query.get('view')==='entry',reviewList=ctx.query.get('view')==='review',paged=entryList||reviewList;
 const id=String(ctx.query.get('id')||'').trim();if(id.length>200)fail(400,'شناسه سفارش معتبر نیست.');
 if(!paged&&!id&&q.length<2)return {body:{orders:[]}};
 const db=store.get(),open=new Set(['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES']),now=store.nowIso(),today=require('../business-day').localDay(now);
 const rows=db.orders.filter(o=>o.orderType==='REMOTE'&&o.deliveryMode==='PICKUP'&&!o.dispatch&&open.has(o.status)&&(!o.warehouseCompletedAt||reviewList)&&!o.pickupCancellation&&!o.pickupHandover).map(o=>{
  const c=db.customers.find(x=>x.id===o.customerId),visit=db.visits.find(v=>v.orderId===o.id&&v.status==='PICKUP_PRESENT');
  return {id:o.id,orderNo:o.orderNo,orderType:o.orderType,remoteEntryMode:o.remoteEntryMode||null,createdAt:o.createdAt,scheduledAt:o.scheduledAt||null,scheduledBusinessDay:require('../business-day').orderScheduledDay(o,db.meta?.businessDayActivatedAt),customerName:c?.name||'',customerPhone:c?.phone||'',customerPlate:c?.plate||'',customerVehicleType:c?.vehicleType||'',customerCarType:c?.carType||'',deliveryDate:o.deliveryDate||null,entryDateBasis:require('../pickup-workflow').entryUsesBusinessDay(o)?'BUSINESS_DAY':'CALENDAR_DAY',entryAllowedNow:require('../pickup-workflow').entryAllowedToday(o,today,now),entryBlockedByLegacy:!!o.warehouseCompletedAt,status:o.status,hasOpenVisit:!!visit};
 });
 const matches=o=>[o.orderNo,o.customerName,o.customerPhone].some(v=>normalizePlate(String(v||'')).includes(q));
 const eligible=o=>o.entryAllowedNow&&!o.entryBlockedByLegacy&&!o.hasOpenVisit;
 const filtered=id?rows.filter(o=>o.id===id):entryList?rows.filter(o=>eligible(o)&&(!q||matches(o))):reviewList?rows.filter(o=>!eligible(o)&&(!q||matches(o))):rows.filter(matches);
 filtered.reverse();
 const limit=paged?50:20,offset=paged?Math.max(0,Number.parseInt(ctx.query.get('offset'),10)||0):0;
 const page=filtered.slice(offset,offset+limit);
 const ids=new Set(page.map(o=>o.id)),products=new Map(db.products.map(p=>[p.id,p.name])),items=new Map();
 for(const item of db.orderItems){if(!ids.has(item.orderId)||item.itemStatus==='CANCELLED')continue;const list=items.get(item.orderId)||[];list.push({productName:products.get(item.productId)||'—',requestedQty:item.requestedQty,requestedUnit:item.requestedUnit||'',itemStatus:item.itemStatus});items.set(item.orderId,list);}
 return {body:{orders:page.map(o=>({...o,items:items.get(o.id)||[]})),...(paged?{offset,limit,total:filtered.length}: {})}};
});
// Operational incoming queue: all unfinished remote warehouse pickups, including
// future appointments, visitors already present and orders awaiting final exit.
// Project explicitly: customer/order/item notes are visible, financial data is not.
route('GET','/api/gate/incoming-pickups',{roles:['gate']},ctx=>{
 staged();const db=store.get(),{limit,offset}=require('../order-search').pagination(ctx.query,100,10);
 const id=String(ctx.query.get('id')||'').trim();if(id.length>200)fail(400,'شناسه سفارش معتبر نیست.');
 const q=normalizePlate(String(ctx.query.get('q')||'').trim().slice(0,80));
 const customers=new Map(db.customers.map(c=>[c.id,c])),visits=new Map(db.visits.filter(v=>v.status==='PICKUP_PRESENT').map(v=>[v.id,v]));
 const open=new Set(['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING','RETURNED_TO_SALES','SETTLEMENT_PENDING','SETTLED','CANCEL_RETURN_PENDING']);
 let rows=db.orders.filter(o=>o.orderType==='REMOTE'&&o.deliveryMode==='PICKUP'&&!o.dispatch&&open.has(o.status));
 if(id)rows=rows.filter(o=>o.id===id);
 if(q)rows=rows.filter(o=>{const c=customers.get(o.customerId)||{};return [o.orderNo,c.name,c.phone].some(value=>normalizePlate(String(value||'')).includes(q));});
 rows=rows.slice().reverse();
 const revision=require('node:crypto').createHash('sha256').update(JSON.stringify(rows.map(o=>o.id))).digest('hex');
 if(ctx.query.get('revision')&&ctx.query.get('revision')!==revision)fail(409,'فهرست تغییر کرده است؛ دوباره آن را دریافت کنید.');
 const page=rows.slice(offset,offset+limit),ids=new Set(page.map(o=>o.id)),products=new Map(db.products.map(p=>[p.id,p.name])),items=new Map();
 for(const item of db.orderItems){if(!ids.has(item.orderId))continue;const list=items.get(item.orderId)||[];list.push(item);items.set(item.orderId,list);}
 const now=store.nowIso(),today=require('../business-day').localDay(now),business=require('../business-day');
 const orders=page.map(o=>{
  const customer=customers.get(o.customerId)||{},visit=visits.get(o.visitId),doc=o.pickupHandover?.document||{},docItems=new Map((doc.items||[]).map(i=>[i.itemId,i]));
  const person=visit?.orderId===o.id?visit.recipient:null;
  return {id:o.id,orderNo:o.orderNo,orderType:o.orderType,status:o.status,remoteEntryMode:o.remoteEntryMode||null,createdAt:o.createdAt,updatedAt:o.updatedAt,createdByName:o.createdByName||'',scheduledBusinessDay:business.orderScheduledDay(o,db.meta?.businessDayActivatedAt),deliveryDate:o.deliveryDate||null,shipmentBusinessDay:require('../shipping-deadline').dueDay(o,db.meta?.businessDayActivatedAt),customerName:doc.customerName||customer.name||'',customerPhone:doc.customerPhone||customer.phone||'',notes:doc.notes??o.notes??'',warehouseDocumentNote:doc.documentNote??o.warehouseDocumentNote??'',warehouseDocumentNo:o.warehouseDocumentNo||'',warehouseCompletedAt:o.warehouseCompletedAt||null,cancellation:o.pickupCancellation?{status:o.pickupCancellation.status,reason:o.pickupCancellation.reason||''}:null,hasOpenVisit:!!visit&&visit.orderId===o.id,enteredAt:visit?.orderId===o.id?visit.createdAt:null,recipient:person?{name:person.name||'',phone:person.phone||'',vehicleType:person.vehicleType||'',carType:person.carType||'',plate:person.plate||''}:null,entryAllowedNow:require('../pickup-workflow').entryAllowedToday(o,today,now),entryBlockedByLegacy:!!o.warehouseCompletedAt&&!o.pickupHandover,items:(items.get(o.id)||[]).map(i=>{const saved=docItems.get(i.id)||{};return {id:i.id,productName:saved.productName||products.get(i.productId)||'—',requestedQty:saved.requestedQty??i.requestedQty,requestedUnit:saved.requestedUnit??i.requestedUnit??'',description:saved.description??i.description??'',warehouseNote:i.warehouseNote||'',deliveredKg:i.deliveredKg??null,itemStatus:i.itemStatus||''};})};
 });
 return {body:{orders,total:rows.length,offset,limit,revision}};
});

// Search actual past recipients separately from buyer profiles. Names/phones are
// only suggestions; the gate operator explicitly chooses a person.
route('GET','/api/pickup/recipients',{roles:['gate']},ctx=>{
 staged();const raw=String(ctx.query.get('q')||'').trim().slice(0,80),q=normalizePlate(raw);if(q.length<2)return {body:{recipients:[]}};
 const latest=new Map();
 for(const visit of [...store.get().visits].reverse()){
  const r=visit.recipient;if(!r?.name||!r?.phone)continue;
  const key=require('../customer-core').nameKey(r.name)+'|'+require('../customer-core').phoneKey(r.phone);
  if(latest.has(key)){const current=latest.get(key);if(!current.plate&&r.plate)Object.assign(current,{plate:r.plate,vehicleType:r.vehicleType||'',carType:r.carType||''});continue;}latest.set(key,{name:r.name,phone:r.phone,plate:r.plate||'',vehicleType:r.vehicleType||'',carType:r.carType||''});
 }
 const recipients=[...latest.values()].filter(r=>[r.name,r.phone,r.plate].some(v=>normalizePlate(String(v||'')).includes(q))).slice(0,20);
 return {body:{recipients}};
});
route('GET','/api/pickup/active',{roles:['gate','warehouse','sales']},ctx=>{
 staged();
 const db=store.get(),offset=Math.max(0,Number.parseInt(ctx.query.get('offset'),10)||0),limit=100;
 const customers=new Map(db.customers.map(c=>[c.id,c]));
 const visits=new Map(db.visits.filter(v=>v.status==='PICKUP_PRESENT').map(v=>[v.id,v]));
 const id=ctx.query.get('id');
 const orders=db.orders.filter(o=>o.orderType==='REMOTE'&&o.deliveryMode==='PICKUP'&&o.visitId&&(!id||o.id===id))
  .map(o=>({order:o,visit:visits.get(o.visitId)}))
  .filter(({order,visit})=>visit&&visit.orderId===order.id)
  .filter(({order})=>normalizeRole(ctx.user.roleCode)!=='gate'||order.status!=='SETTLED'||order.pickupCancellation?.status==='EXIT_APPROVED'||require('../gate-release').ready(order,db))
  .map(({order,visit})=>require('../pickup-active-view').pickupActiveView(db,order,visit,customers));
 return {body:{orders:orders.slice(offset,offset+limit),offset,limit,total:orders.length}};
});
route('PUT','/api/pickup/:id/delivery-date',{roles:['sales']},ctx=>{staged();if(!Object.hasOwn(ctx.body,'deliveryDate'))fail(400,'تاریخ تحویل باید صریحاً ارسال شود.');return {body:{order:service.changeDate(ctx.params.id,ctx.body.deliveryDate,ctx)}};});
route('POST','/api/pickup/:id/entry',{roles:['gate'],idempotent:true},ctx=>{staged();return {status:201,body:service.entry(ctx.params.id,ctx.body,ctx)};});
route('POST','/api/pickup/:id/cancellation',{roles:['warehouse'],idempotent:true},ctx=>{staged();return {body:service.requestCancellation(ctx.params.id,ctx.body,ctx)};});
route('POST','/api/pickup/:id/cancellation-approval',{roles:['sales'],idempotent:true},ctx=>{staged();return {body:service.approveCancellation(ctx.params.id,ctx)};});
route('POST','/api/pickup/:id/cancellation-exit',{roles:['gate'],idempotent:true},ctx=>{staged();return {body:service.cancellationExit(ctx.params.id,ctx)};});
route('POST','/api/pickup/:id/handover',{roles:['warehouse'],idempotent:true},ctx=>{staged();return {body:service.finalizeHandover(ctx.params.id,ctx.body,ctx)};});
route('POST','/api/pickup/:id/goods-exit',{roles:['gate'],idempotent:true},ctx=>{staged();return {body:service.goodsExit(ctx.params.id,ctx.body,ctx)};});
