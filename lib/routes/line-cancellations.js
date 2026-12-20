'use strict';
// Customer cancellation between the warehouse document and settlement.
// Physical handovers and the original warehouse audit are immutable.
const {atomicRoute:route,fail}=require('../http');
const store=require('../store'),validate=require('../validate'),tx=require('../transport-transaction');
const {createNotification,getProduct}=require('../domain');
const clone=x=>JSON.parse(JSON.stringify(x));
function find(db,id){const o=db.orders.find(o=>o.id===id);if(!o)fail(404,'سفارش پیدا نشد.');return o;}
function snapshot(db,o){
 const doc=require('./orders').warehouseDeliveredDocuments(db,{includePendingEdits:true,onlyIds:new Set([o.id])})[0];
 if(!doc||!o.warehouseDocumentNo||!Array.isArray(doc.items)||!doc.items.length)fail(409,'سند انبار معتبر در دسترس نیست؛ بررسی مدیر لازم است.');
 return {documentNo:o.warehouseDocumentNo,lines:doc.items,items:db.orderItems.filter(i=>i.orderId===o.id),handover:o.pickupHandover||o.warehouseHandover||(o.deliveryMode==='DELIVERY'?o.transportHandovers?.['0']:null)||null,correction:o.warehouseDocumentCorrection||null,payments:db.payments.filter(p=>p.orderId===o.id),deposit:o.deposit||null,...(o.deliveryMode==='DELIVERY'?{transportAssignment:o.transportAssignments?.['0']||null,transportInvoice:o.transportInvoice||null,transportDeparture:o.transportDeparture||null,transportReturn:o.transportReturn||null}: {})};
}
function eligibility(db,o){
 const delivery=o.deliveryMode==='DELIVERY';
 if(!['ONSITE','REMOTE'].includes(o.orderType)||(o.orderType==='REMOTE'&&!['PICKUP','DELIVERY'].includes(o.deliveryMode))||(delivery&&o.transportWorkflow!==1)||o.dispatch||(o.dispatches||[]).length||o.transportInvoice||o.transportDeparture||o.transportReturn||Object.keys(o.transportHandovers||{}).some(key=>!delivery||key!=='0')||o.payment||db.payments.some(p=>p.orderId===o.id)||o.pickupCancellation||o.cancellation||o.settlementCancellation||(o.documentEdits||[]).some(e=>['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(e.status)))fail(409,'این مسیر فقط برای مشتریِ بدون فاکتور پخش یا تسویه و بدون درخواست متناقض مجاز است.');
 require('../customer-order-additions').assertNoPending(o);
 const h=o.pickupHandover||o.warehouseHandover||(delivery?o.transportHandovers?.['0']:null);
 if(h&&(h.physicalHandoverConfirmed!==true||!Array.isArray(h.document?.items)||h.document.warehouseDocumentNo!==o.warehouseDocumentNo))fail(409,'سابقه تحویل فیزیکی نیازمند بررسی مدیر است.');
 if(!h&&db.audit.some(a=>a.entityType==='order'&&a.entityId===o.id&&['WAREHOUSE_PHYSICAL_HANDOVER','PICKUP_PHYSICAL_HANDOVER','TRANSPORT_WAREHOUSE_HANDOVER'].includes(a.action)))fail(409,'سابقه تحویل بدون تصویر معتبر سند ثبت شده است؛ بررسی مدیر لازم است.');
}
function pending(o,id,status){const r=(o.lineCancellationRequests||[]).find(r=>r.id===id);if(!r||r.status!==status||o.status!=='LINE_CANCEL_PENDING')fail(409,'درخواست در این مرحله نیست یا قبلاً تعیین تکلیف شده است.');return r;}
function verify(db,o,r){eligibility(db,o);if(JSON.stringify(snapshot(db,o))!==JSON.stringify(r.snapshot))fail(409,'سند، پرداخت یا اقلام از زمان درخواست تغییر کرده است؛ بررسی مدیر لازم است.');}
function audit(ctx,o,action,details){store.audit(ctx.user,action,'order',o.id,details,ctx);store.save();}
route('POST','/api/orders/:id/line-cancellation-request',{roles:['sales'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(db,ctx.params.id);if(o.status!=='SETTLEMENT_PENDING')fail(409,'سفارش در مرحله پیش از تسویه نیست.');
 if(ctx.body?.expectedUpdatedAt!==o.updatedAt||!Object.hasOwn(ctx.body||{},'expectedUpdatedAt'))fail(409,'سفارش تغییر کرده است؛ دوباره آن را باز کنید.');
 eligibility(db,o);const snap=snapshot(db,o),active=snap.items.filter(i=>i.itemStatus!=='CANCELLED');
 if(active.length<=1)fail(409,'این آخرین قلم فعال است؛ از مسیر لغو کل سفارش استفاده کنید.');
 const item=active.find(i=>i.id===ctx.body?.itemId),line=snap.lines.find(x=>x.itemId===item?.id&&!x.cancelledAfterDocument);
 if(!item||!line||ctx.body?.expectedDocumentNo!==snap.documentNo||ctx.body?.expectedProductId!==item.productId||typeof ctx.body?.expectedDeliveredKg!=='number'||ctx.body.expectedDeliveredKg!==Number(line.deliveredKg)||!(Number(line.deliveredKg)>0)||Number(item.deliveredKg)!==Number(line.deliveredKg))fail(409,'قلم انتخاب‌شده یا سند تغییر کرده است؛ دوباره سفارش را باز کنید.');
 if(snap.handover){const physical=snap.handover.document.items.find(x=>x.itemId===item.id);if(!physical||physical.outOfStock||Number(physical.deliveredKg)!==Number(line.deliveredKg)||(physical.productId&&physical.productId!==item.productId))fail(409,'قلم یا وزن سند فعلی با سند تحویل فیزیکی یکسان نیست؛ بررسی مدیر لازم است.');}
 if(!active.some(i=>i.id!==item.id&&i.warehouseStatus!=='OUT_OF_STOCK'&&Number(i.deliveredKg)>0))fail(409,'پس از لغو، کالای قابل تسویه باقی نمی‌ماند؛ از مسیر لغو کل سفارش استفاده کنید.');
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل درخواست',max:300,required:true}),now=store.nowIso();
 const r={id:store.uid(),itemId:item.id,productName:line.productName||getProduct(item.productId)?.name||'—',deliveredKg:Number(line.deliveredKg),reason,status:'PENDING_WAREHOUSE',physicalHandover:!!snap.handover,requestedAt:now,requestedBy:ctx.user.id,snapshot:clone(snap)};
 o.lineCancellationRequests=[...(o.lineCancellationRequests||[]),r];o.status='LINE_CANCEL_PENDING';o.updatedAt=now;
 audit(ctx,o,'LINE_CANCEL_REQUESTED',{requestId:r.id,itemId:item.id,reason,warehouseDocumentNo:snap.documentNo,physicalHandover:r.physicalHandover});
 createNotification('warehouse','LINE_CANCEL_REQUESTED','order',o.id,`درخواست لغو یک قلم سفارش ${o.orderNo||'—'} در انتظار بررسی انبار است.`);store.save();return {status:201,body:{requestId:r.id}};
}));
function queue(db,status){return db.orders.flatMap(o=>(o.lineCancellationRequests||[]).filter(r=>r.status===status&&o.status==='LINE_CANCEL_PENDING').map(r=>({orderId:o.id,orderNo:o.orderNo||'',requestId:r.id,itemId:r.itemId,productName:r.productName,deliveredKg:r.deliveredKg,reason:r.reason,physicalHandover:r.physicalHandover,warehouseDocumentNo:r.snapshot.documentNo,requestedAt:r.requestedAt,warehouseReviewedAt:r.warehouseReviewedAt||null})));}
route('GET','/api/warehouse/line-cancellations',{roles:['warehouse','admin']},()=>({body:{requests:queue(store.get(),'PENDING_WAREHOUSE')}}));
route('GET','/api/sales/line-cancellations',{roles:['sales','admin']},()=>({body:{requests:queue(store.get(),'PENDING_SALES_FINAL')}}));
route('POST','/api/warehouse/line-cancellations/:id/:requestId',{roles:['warehouse'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(db,ctx.params.id),r=pending(o,ctx.params.requestId,'PENDING_WAREHOUSE');
 if(ctx.body?.decision==='REJECT'){
  eligibility(db,o);
  const reason=validate.text(ctx.body?.reason||'',{field:'دلیل رد',max:300,required:true});
  Object.assign(r,{status:'REJECTED_WAREHOUSE',warehouseReason:reason,warehouseReviewedAt:store.nowIso(),warehouseReviewedBy:ctx.user.id});o.status='SETTLEMENT_PENDING';o.updatedAt=store.nowIso();
  audit(ctx,o,'LINE_CANCEL_WAREHOUSE_REJECTED',{requestId:r.id,reason});createNotification('sales','LINE_CANCEL_REVIEW','order',o.id,`انبار درخواست لغو قلم سفارش ${o.orderNo||'—'} را رد کرد.`);store.save();return {body:{status:r.status}};
 }
 if(ctx.body?.decision!=='APPROVE')fail(400,'تصمیم انبار معتبر نیست.');verify(db,o,r);
 if(r.physicalHandover?ctx.body?.confirmedReturned!==true:ctx.body?.confirmedNotHandedOver!==true)fail(400,r.physicalHandover?'بازگشت کامل کالا به انبار باید تأیید شود.':'نبود تحویل فیزیکی این قلم باید تأیید شود.');
 const now=store.nowIso(),returnId=r.physicalHandover?store.uid():null;Object.assign(r,{status:'PENDING_SALES_FINAL',warehouseReviewedAt:now,warehouseReviewedBy:ctx.user.id,confirmedReturned:r.physicalHandover,confirmedNotHandedOver:!r.physicalHandover,...(returnId?{returnId}:{})});o.updatedAt=now;
 if(r.physicalHandover){const ticket={id:returnId,orderId:o.id,orderNo:o.orderNo||'—',customerName:require('../domain').enrichOrder(o).customer?.name||'—',driverName:r.snapshot.handover?.driverName||'',driverPlate:r.snapshot.handover?.vehiclePlate||'',itemId:r.itemId,productName:r.productName,kg:r.deliveredKg,reason:r.reason,fullOrder:false,status:'RECEIVED',origin:'LINE_CANCELLATION',createdAt:now,deliveredAt:null,salesReferredAt:null,salesReferredBy:'',warehouseReceivedAt:now,warehouseReceivedBy:ctx.user.username,requestId:r.id};db.dispatchReturns.push(ticket);}
 audit(ctx,o,'LINE_CANCEL_WAREHOUSE_REVIEWED',{requestId:r.id,itemId:r.itemId,confirmedReturned:r.confirmedReturned,confirmedNotHandedOver:r.confirmedNotHandedOver,returnId:r.returnId||null});
 createNotification('sales','LINE_CANCEL_REVIEW','order',o.id,`انبار درخواست لغو قلم سفارش ${o.orderNo||'—'} را بررسی کرد؛ تأیید نهایی فروش لازم است.`);store.save();return {body:{status:r.status}};
}));
route('POST','/api/sales/line-cancellations/:id/:requestId/confirm',{roles:['sales'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(db,ctx.params.id),r=pending(o,ctx.params.requestId,'PENDING_SALES_FINAL');verify(db,o,r);
 if(ctx.body?.confirmed!==true)fail(400,'تأیید نهایی لغو الزامی است.');
 const item=db.orderItems.find(i=>i.orderId===o.id&&i.id===r.itemId&&i.itemStatus!=='CANCELLED');if(!item)fail(409,'قلم دیگر فعال نیست.');
 if(r.physicalHandover){const receipt=db.dispatchReturns.find(t=>t.id===r.returnId);if(!r.confirmedReturned||!receipt||receipt.status!=='RECEIVED'||receipt.orderId!==o.id||receipt.itemId!==r.itemId||Number(receipt.kg)!==r.deliveredKg||receipt.requestId!==r.id)fail(409,'رسید بازگشت فیزیکی معتبر نیست؛ بررسی مدیر لازم است.');}
 else if(!r.confirmedNotHandedOver)fail(409,'نبود تحویل فیزیکی توسط انبار تأیید نشده است.');
 const now=store.nowIso();Object.assign(item,{itemStatus:'CANCELLED',deletedAt:now,deletedBy:ctx.user.id,returnReason:r.reason,finalAmount:0});
 Object.assign(r,{status:'COMPLETED',salesReviewedAt:now,salesReviewedBy:ctx.user.id});o.status='SETTLEMENT_PENDING';o.updatedAt=now;
 o.postDocumentLineCancellations=[...(o.postDocumentLineCancellations||[]),{requestId:r.id,itemId:r.itemId,originalDeliveredKg:r.deliveredKg,originalLine:clone(r.snapshot.lines.find(line=>line.itemId===r.itemId)),reason:r.reason,physicalHandover:r.physicalHandover,returnId:r.returnId||null,completedAt:now}];
 audit(ctx,o,'LINE_CANCEL_CONFIRMED',{requestId:r.id,itemId:r.itemId,warehouseDocumentNo:r.snapshot.documentNo,returnId:r.returnId||null});
 createNotification('warehouse','LINE_CANCEL_CONFIRMED','order',o.id,`فروش لغو قلم سفارش ${o.orderNo||'—'} را نهایی کرد؛ سند فیزیکی اصلی محفوظ است.`);store.save();return {body:{status:r.status}};
}));
