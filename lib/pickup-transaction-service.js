'use strict';
// Internal building blocks. HTTP routes remain disabled by default and must not
// be enabled for production before parallel paths, UI, documents and end-to-end
// checks are complete.
const store = require('./store');
const workflow = require('./pickup-workflow');
const transaction = require('./transport-transaction');
const { today, createNotification, getProduct } = require('./domain');
const validate = require('./validate');
const { fail } = require('./http');

function current(id) {
  const order = store.get().orders.find(o => o.id === id);
  if (!order) fail(404, 'سفارش یافت نشد.');
  return order;
}
function visitOf(order) { return store.get().visits.find(v => v.id === order.visitId); }
function itemsOf(order) { return store.get().orderItems.filter(i => i.orderId === order.id); }
function openVisit(order) { return store.get().visits.find(v => v.orderId === order.id && v.status === 'PICKUP_PRESENT'); }
function update(order, next) { Object.assign(order, next, {updatedAt:store.nowIso()}); }
function audit(ctx, action, order, details) { store.audit(ctx.user, action, 'order', order.id, details, ctx); }

function changeDate(id, value, ctx) {
 return transaction(() => {
  const order=current(id), before=order.deliveryDate || null;
  const deadline=require('./shipping-deadline'), beforeDue=deadline.dueDay(order,store.get().meta?.businessDayActivatedAt);
  if(order.deliveryDatePolicy===2 && !deadline.canChange(order,store.get().audit)) fail(409,'پس از تحویل فیزیکی تغییر تاریخ مجاز نیست.');
  const next=workflow.changeDeliveryDate(order,value,ctx.user,today(),openVisit(order));
  update(order,{...next,pickupWorkflow:1});
  const afterDue=deadline.dueDay(order,store.get().meta?.businessDayActivatedAt);
  audit(ctx,'PICKUP_DELIVERY_DATE_CHANGED',order,{before,after:next.deliveryDate,beforeDue,afterDue});
  if(beforeDue!==afterDue) createNotification('warehouse','ORDER_SHIPPING_DAY_CHANGED','order',order.id,`موعد کاری سفارش ${order.orderNo||'—'} تغییر کرد.`);
  return {id:order.id,deliveryDate:order.deliveryDate,scheduledBusinessDay:afterDue};
 });
}
function entry(id, body, ctx) {
 return transaction(() => {
  const order=current(id), now=store.nowIso();
  if(body?.recipientIsBuyer===true){
   const customer=store.get().customers.find(c=>c.id===order.customerId);
   if(!customer?.name || !customer?.phone) fail(409,'مشخصات صاحب سفارش ناقص است؛ فروش ابتدا آن را اصلاح کند.');
   if(body.name!==customer.name || body.phone!==customer.phone) fail(409,'مشخصات صاحب سفارش تغییر کرده است؛ سفارش را دوباره جست‌وجو و انتخاب کنید.');
   body={...body,name:customer.name,phone:customer.phone};
  }
  const next=workflow.createEntry(order,body,ctx.user,require('./business-day').localDay(now),now,store.uid(),openVisit(order));
  const person=next.visit.recipient;
  if(body?.recipientIsBuyer===true){
   const customer=store.get().customers.find(c=>c.id===order.customerId);
   if(person.plate)customer.plate=person.plate;customer.vehicleType=person.vehicleType;customer.carType=person.carType;customer.lastVisitAt=now;
  }else{
   const db=store.get(),core=require('./customer-core'),owners=core.phoneOwners(db,person.phone);
   const compatible=owners.length===0||(owners.length===1&&require('./customer-links').members(db,owners[0].id).some(c=>core.namesCompatible(person.name,c.name)));
   // A shared phone is not proof of identity. Preserve the visit even if a
   // different existing person owns it, but never overwrite that profile.
   if(body.customerId||body.customerCode||compatible){
    const recipientCustomer=require('./customers').upsertCustomer(db,{customerId:body.customerId||undefined,customerCode:body.customerCode||undefined,name:person.name,phone:person.phone,plate:person.plate,vehicleType:person.vehicleType,carType:person.carType});
    next.visit.recipientCustomerId=recipientCustomer.id;
   }
  }
  update(order,{...next.order,pickupWorkflow:1});store.get().visits.push(next.visit);
  createNotification('warehouse','PICKUP_ENTRY','order',order.id,`تحویل‌گیرنده سفارش ${order.orderNo || '—'} وارد شد.`);
  audit(ctx,'PICKUP_ENTRY',order,{visitId:next.visit.id,recipient:next.visit.recipient});
  return {orderId:order.id,visit:next.visit};
 });
}
function requestCancellation(id, body, ctx) {
 return transaction(() => {
  const order=current(id),visit=visitOf(order),now=store.nowIso();
  require('./customer-order-additions').assertNoPending(order);
  const next=workflow.requestCancellation(order,visit,ctx.user,now,body?.reason,body?.confirmedNoGoods,itemsOf(order));
  update(order,next);
  createNotification('sales','PICKUP_CANCELLATION_REQUESTED','order',order.id,`انبار انصراف سفارش ${order.orderNo || '—'} را برای بررسی ثبت کرد.`);
  audit(ctx,'PICKUP_CANCELLATION_REQUESTED',order,{visitId:visit.id,reason:next.pickupCancellation.reason});
  return {orderId:order.id,cancellation:next.pickupCancellation};
 });
}
function approveCancellation(id, ctx) {
 return transaction(() => {
  const order=current(id),visit=visitOf(order),now=store.nowIso();
  const next=workflow.approveCancellation(order,visit,ctx.user,now,itemsOf(order));
  update(order,next);
  createNotification('gate','PICKUP_CANCELLATION_APPROVED','order',order.id,`انصراف سفارش ${order.orderNo || '—'} تأیید شد؛ کنترل خروج انجام شود.`);
  audit(ctx,'PICKUP_CANCELLATION_APPROVED',order,{visitId:visit.id,depositStatus:next.deposit?.status || null});
  return {orderId:order.id,cancellation:next.pickupCancellation};
 });
}
function cancellationExit(id, ctx) {
 return transaction(() => {
  const order=current(id),visit=visitOf(order),now=store.nowIso();
  if(order.settlementCancellation?.status==='CONFIRMED' && ctx.body?.confirmedNoGoods!==true) fail(400,'نگهبانی باید خروج بدون کالا را تأیید کند.');
  const next=workflow.cancellationExit(order,visit,ctx.user,now);
  update(order,next.order);Object.assign(visit,next.visit);
  audit(ctx,'PICKUP_CANCELLATION_EXIT',order,{visitId:visit.id,...(order.settlementCancellation?.status==='CONFIRMED'?{confirmedNoGoods:true}:{})});
  return {orderId:order.id,visitId:visit.id};
 });
}
// Record weights and the actual physical handover together. This remains an
// committed atomically with the document, notification and audit records.
function finalizeHandover(id, body, ctx) {
 return transaction(() => {
  const db=store.get(),order=current(id),visit=visitOf(order),now=store.nowIso();
  require('./customer-order-additions').assertNoPending(order);
  // Check authorization, visit and order state before parsing the item data.
  // The validation result is not persisted and does not record a handover.
  workflow.recordHandover(order,visit,ctx.user,now,true);
  require('./warehouse-weight-draft').checkRevision(order,body?.draftRevision,!!order.warehouseWeightDraft);
  if (order.warehouseCompletedAt) fail(409,'وزن نهایی قبلاً ثبت شده است؛ ابتدا سند و کالا بررسی شود.');
  const active=itemsOf(order).filter(i=>i.itemStatus!=='CANCELLED');
  const inputs=Array.isArray(body?.items)?body.items:[];
  const byId=new Map();
  for(const item of inputs) {
   if(!item || typeof item.itemId!=='string' || byId.has(item.itemId)) fail(400,'اقلام وزن‌کشی نامعتبر یا تکراری است.');
   byId.set(item.itemId,item);
  }
  if(!active.length || byId.size!==active.length) fail(400,'وزن همهٔ اقلام فعال باید ثبت شود.');
  const plan=active.map(item=>{
   const data=byId.get(item.id);
   if(!data) fail(400,'وزن همهٔ اقلام فعال باید ثبت شود.');
   const product=getProduct(item.productId);
   if(!product) fail(409,'محصول سفارش یافت نشد.');
   const note=require('./warehouse-item-note').normalize(data.note);
   if(data.outOfStock===true) return {item,status:'OUT_OF_STOCK',kg:0,weighings:null,productName:product.name,note};
   const weighed=require('./warehouse-weighing').weighingsFor(data.weighings);
   const kg=weighed ? weighed.netKg : validate.number(data.deliveredKg,{field:'وزن تحویلی',min:0.001,max:validate.MAX_QTY});
   return {item,status:'DELIVERED',kg,weighings:weighed?.rows||null,productName:product.name,note};
  });
  if(!plan.some(p=>p.kg>0)) {
   require('./warehouse-no-goods').returnUnavailable(order,plan,ctx,now);
   return {orderId:order.id,allUnavailable:true,handover:null};
  }
  const sealNumbers=require('./warehouse-seals').fromBody(body,order.warehouseWeightDraft?.sealNumbers||[]);
  const documentNote=require('./warehouse-weight-draft').documentNote(body,order.warehouseWeightDraft?.documentNote||'');
  const next=workflow.recordHandover(order,visit,ctx.user,now,body?.physicalHandoverConfirmed);
  require('./shipping-deadline').assertHandoverDay(order,db.meta?.businessDayActivatedAt);
  const customer=db.customers.find(c=>c.id===order.customerId);
  if(!customer?.name || !customer?.phone) fail(409,'مشخصات صاحب سفارش ناقص است.');
  const documentNo=require('./warehouse-document-numbers').assignWarehouseDocumentNumber(db,order);
  const lines=plan.map(p=>({itemId:p.item.id,productId:p.item.productId,productName:p.productName,requestedQty:p.item.requestedQty,requestedUnit:p.item.requestedUnit,description:p.item.description||'',warehouseNote:p.note,deliveredKg:p.kg,weighings:p.weighings,outOfStock:p.status==='OUT_OF_STOCK'}));
  const document={id:order.id,warehouseDocumentNo:documentNo,orderNo:order.orderNo||'—',orderType:order.orderType,deliveryMode:'PICKUP',createdAt:order.createdAt,scheduledBusinessDay:require('./business-day').orderScheduledDay(order,db.meta?.businessDayActivatedAt),completedAt:now,completedBy:ctx.user.fullName||ctx.user.username||'',customerName:customer.name,customerPhone:customer.phone,recipient:JSON.parse(JSON.stringify(visit.recipient)),deliveryDate:order.deliveryDate,notes:order.notes||'',sealNumbers,documentNote,items:lines,deliveredKg:+lines.reduce((sum,i)=>sum+i.deliveredKg,0).toFixed(3)};
  for(const p of plan) { Object.assign(p.item,{itemStatus:p.status,deliveredKg:p.kg,returnReason:'',warehouseStatus:p.status,warehouseWeighings:p.weighings}); require('./warehouse-item-note').record(p.item,p.note,ctx.user,now); }
  update(order,{...next,status:'SETTLEMENT_PENDING',warehouseDocumentNo:documentNo,warehouseCompletedAt:now,warehouseCompletedBy:ctx.user.id,warehouseWeightDraft:null,warehouseSealNumbers:sealNumbers,warehouseDocumentNote:documentNote,pickupHandover:{...next.pickupHandover,document}});
  createNotification('sales','WAREHOUSE_DONE','order',order.id,`تحویل واقعی و وزن نهایی سفارش ${order.orderNo||'—'} ثبت شد؛ تسویه انجام شود.`);
  audit(ctx,'WAREHOUSE_FINALIZE',order,{warehouseDocumentNo:documentNo,sealNumbers,documentNote,items:plan.map(p=>({itemId:p.item.id,status:p.status,deliveredKg:p.kg,weighings:p.weighings,productName:p.productName,requestedQty:p.item.requestedQty,requestedUnit:p.item.requestedUnit,description:p.item.description||'',note:p.note})),pickupVisitId:visit.id,physicalHandoverConfirmed:true});
  audit(ctx,'PICKUP_PHYSICAL_HANDOVER',order,{visitId:visit.id,recipient:document.recipient,warehouseDocumentNo:documentNo});
  return {orderId:order.id,handover:JSON.parse(JSON.stringify(order.pickupHandover))};
 });
}

// Complete exit only after the registered physical handover, a real settlement,
// and exact acknowledgement of every physically delivered document line.
function goodsExit(id, body, ctx) {
 return transaction(() => {
  const db=store.get(),order=current(id),visit=visitOf(order),now=store.nowIso();
  if(!require('./gate-release').ready(order,db))fail(409,'سفارش هنوز برای کنترل خروج توسط فروش ارسال نشده یا تغییر کرده است.');
  const next=workflow.goodsExit(order,visit,ctx.user,now);
  const document=order.pickupHandover?.document;
  if(!document || !Array.isArray(document.items)) fail(409,'سند ثابت تحویل یافت نشد.');
  if(!db.payments.some(p=>p.orderId===order.id && p.invoiceNumber && p.verifiedAt)) fail(409,'فاکتور تسویه‌شدهٔ این سفارش یافت نشد.');
  const exitLines=require('./pickup-exit-lines');exitLines.assertExitEvidence(db,order);
  const lines=exitLines.pickupExitLines(db,order);
  const checked=Array.isArray(body?.checkedItems)?body.checkedItems:[];
  if(!lines.length || checked.length!==lines.length || checked.some(id=>typeof id!=='string') || new Set(checked).size!==checked.length || lines.some(i=>!checked.includes(i.itemId))) fail(400,'همهٔ اقلام تحویلی باید با بار تطبیق داده شوند.');
  const actual=new Map(itemsOf(order).map(i=>[i.id,i]));
  if(lines.some(i=>!actual.has(i.itemId)||actual.get(i.itemId).itemStatus==='CANCELLED'||actual.get(i.itemId).productId!==i.productId||Number(actual.get(i.itemId).deliveredKg)!==Number(i.deliveredKg)) || [...actual.values()].some(i=>i.itemStatus!=='CANCELLED' && Number(i.deliveredKg)>0 && !lines.some(line=>line.itemId===i.id) && !(order.pickupHandover?.document?.items||[]).some(line=>line.itemId===i.id&&exitLines.returnedSettledLine(db,order,line)))) fail(409,'اقلام تحویل‌شده با فاکتور مطابقت ندارند؛ ابتدا در فروش تعیین تکلیف شوند.');
  update(order,next.order);Object.assign(visit,next.visit);
  audit(ctx,'PICKUP_GOODS_EXIT',order,{visitId:visit.id,checkedItems:checked,warehouseDocumentNo:document.warehouseDocumentNo});
  return {orderId:order.id,visitId:visit.id};
 });
}
module.exports={changeDate,entry,requestCancellation,approveCancellation,cancellationExit,finalizeHandover,goodsExit};
