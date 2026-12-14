'use strict';
// Customer pickup after settlement and actual exit. Historical payment and
// handover remain immutable; physical and financial reviews are separate.
const {atomicRoute:route,fail}=require('../http');
const store=require('../store'),validate=require('../validate'),tx=require('../transport-transaction');
const {createNotification}=require('../domain');
const clone=x=>JSON.parse(JSON.stringify(x));
const OPEN=new Set(['PENDING_WAREHOUSE','PENDING_SALES','PENDING_FINANCIAL_REVIEW']);
function find(db,id){const o=db.orders.find(x=>x.id===id);if(!o)fail(404,'سفارش پیدا نشد.');return o;}
function snapshot(db,o,excludeRequest){
 if(!['ONSITE','REMOTE'].includes(o.orderType)||!['SETTLED','EXITED'].includes(o.status)||o.deliveryMode==='DELIVERY'||o.dispatch||(o.dispatches||[]).length||o.transportInvoice||o.transportDeparture||Object.keys(o.transportHandovers||{}).length||o.cancellation||o.pickupCancellation||o.settlementCancellation||(o.documentEdits||[]).some(e=>['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(e.status)))fail(409,'این مسیر فقط برای مشتری دریافت حضوری تسویه‌شده، بدون درخواست اصلاح باز، مجاز است.');
 const h=o.pickupHandover||o.warehouseHandover;
 if(!h||h.physicalHandoverConfirmed!==true||h.document?.warehouseDocumentNo!==o.warehouseDocumentNo||!Array.isArray(h.document?.items))fail(409,'سند تحویل فیزیکی معتبر نیست؛ بررسی مدیر لازم است.');
 const payments=db.payments.filter(p=>p.orderId===o.id);if(payments.length!==1||!payments[0].invoiceNumber||!payments[0].verifiedAt)fail(409,'فاکتور تسویه‌شده یکتا و معتبر نیست؛ بررسی مدیر لازم است.');
 return {documentNo:o.warehouseDocumentNo,handover:h,items:db.orderItems.filter(i=>i.orderId===o.id),payment:payments[0],correction:o.warehouseDocumentCorrection||null,returns:db.dispatchReturns.filter(r=>r.orderId===o.id&&(!excludeRequest||r.requestId!==excludeRequest))};
}
function request(o,id,status){const r=(o.settledLineCancellations||[]).find(x=>x.id===id);if(!r||r.status!==status)fail(409,'درخواست در این مرحله نیست یا قبلاً تعیین تکلیف شده است.');return r;}
function verify(db,o,r){if(JSON.stringify(snapshot(db,o,r.id))!==JSON.stringify(r.snapshot))fail(409,'سند، پرداخت یا اقلام از زمان درخواست تغییر کرده است؛ بررسی مدیر لازم است.');}
function audit(ctx,o,action,r,details={}){o.updatedAt=store.nowIso();store.audit(ctx.user,action,'order',o.id,{requestId:r.id,itemId:r.itemId,...details},ctx);store.save();}
function queue(db,statuses){return db.orders.flatMap(o=>(o.settledLineCancellations||[]).filter(r=>statuses.includes(r.status)).map(r=>({orderId:o.id,orderNo:o.orderNo||'',requestId:r.id,itemId:r.itemId,productName:r.productName,deliveredKg:r.deliveredKg,reasonType:r.reasonType,reason:r.reason,status:r.status,invoiceNumber:r.snapshot.payment.invoiceNumber,warehouseDocumentNo:r.snapshot.documentNo,returnId:r.returnId||null})));}
route('POST','/api/sales/orders/:id/settled-line-cancellations',{roles:['sales'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(db,ctx.params.id);if(!Object.hasOwn(ctx.body||{},'expectedUpdatedAt')||ctx.body.expectedUpdatedAt!==o.updatedAt||ctx.body?.expectedStatus!==o.status)fail(409,'سفارش تغییر کرده است؛ دوباره باز کنید.');
 if((o.settledLineCancellations||[]).some(r=>OPEN.has(r.status)))fail(409,'ابتدا درخواست قبلی لغو قلم تعیین تکلیف شود.');
 const snap=snapshot(db,o),done=new Set((o.settledLineCancellations||[]).filter(r=>r.status==='COMPLETED').map(r=>r.itemId));
 const active=snap.items.filter(i=>i.itemStatus!=='CANCELLED'&&i.itemStatus!=='OUT_OF_STOCK'&&i.warehouseStatus!=='OUT_OF_STOCK'&&Number(i.deliveredKg)>0&&!done.has(i.id));if(active.length<=1)fail(409,'این آخرین قلم فعال است؛ مسیر لغو کل سفارش پس از تسویه لازم است.');
 const item=active.find(i=>i.id===ctx.body?.itemId),line=snap.handover.document.items.find(i=>i.itemId===item?.id);
 if(!item||!line||line.outOfStock||!(Number(line.deliveredKg)>0)||line.productId!==item.productId||Number(line.deliveredKg)!==Number(item.deliveredKg)||ctx.body?.expectedDocumentNo!==snap.documentNo||ctx.body?.expectedInvoiceNumber!==snap.payment.invoiceNumber||ctx.body?.expectedProductId!==item.productId||typeof ctx.body?.expectedDeliveredKg!=='number'||ctx.body.expectedDeliveredKg!==Number(line.deliveredKg))fail(409,'قلم، سند یا فاکتور تغییر کرده یا با تحویل مطابقت ندارد؛ بررسی مدیر لازم است.');
 if(snap.returns.some(r=>r.itemId===item.id))fail(409,'برای این قلم سابقه مرجوعی وجود دارد؛ بررسی مدیر لازم است.');
 if(Array.isArray(snap.payment.priceLines)&&!snap.payment.priceLines.some(l=>l.itemId===item.id&&Number(l.deliveredKg)===Number(line.deliveredKg)))fail(409,'قلم با فاکتور تسویه‌شده مطابقت ندارد؛ بررسی مدیر لازم است.');
 if(!['MISTAKE','REAL_RETURN'].includes(ctx.body?.reasonType))fail(400,'نوع علت را انتخاب کنید.');
 const reason=validate.text(ctx.body?.reason||'',{field:'شرح درخواست',max:300,required:true}),now=store.nowIso();
 const r={id:store.uid(),itemId:item.id,productName:line.productName||'—',deliveredKg:Number(line.deliveredKg),reasonType:ctx.body.reasonType,reason,status:'PENDING_WAREHOUSE',requestedAt:now,requestedBy:ctx.user.id,snapshot:clone(snap)};
 o.settledLineCancellations=[...(o.settledLineCancellations||[]),r];audit(ctx,o,'SETTLED_LINE_CANCEL_REQUESTED',r,{reasonType:r.reasonType,reason,invoiceNumber:snap.payment.invoiceNumber});
 createNotification('warehouse','SETTLED_LINE_CANCEL_REQUESTED','order',o.id,`درخواست لغو قلم تسویه‌شده سفارش ${o.orderNo||'—'} در انتظار بررسی بازگشت واقعی است.`);store.save();return {status:201,body:{requestId:r.id}};
}));
route('GET','/api/warehouse/settled-line-cancellations',{roles:['warehouse','admin']},()=>({body:{requests:queue(store.get(),['PENDING_WAREHOUSE'])}}));
route('GET','/api/sales/settled-line-cancellations',{roles:['sales','admin']},()=>({body:{requests:queue(store.get(),['PENDING_SALES','PENDING_FINANCIAL_REVIEW'])}}));
route('POST','/api/warehouse/settled-line-cancellations/:id/:requestId',{roles:['warehouse'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(db,ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_WAREHOUSE');
 if(ctx.body?.decision==='REJECT'){const reason=validate.text(ctx.body?.reason||'',{field:'دلیل رد',max:300,required:true});Object.assign(r,{status:'REJECTED',warehouseReason:reason,warehouseReviewedAt:store.nowIso(),warehouseReviewedBy:ctx.user.id});audit(ctx,o,'SETTLED_LINE_CANCEL_REJECTED',r,{reason});createNotification('sales','SETTLED_LINE_CANCEL_REVIEW','order',o.id,`انبار درخواست لغو قلم سفارش ${o.orderNo||'—'} را رد کرد.`);store.save();return {body:{status:r.status}};}
 if(ctx.body?.decision!=='APPROVE'||ctx.body?.confirmedReturned!==true)fail(400,'بازگشت کامل و واقعی همین کالا به انبار باید تأیید شود.');verify(db,o,r);
 const now=store.nowIso(),id=store.uid();Object.assign(r,{returnId:id,status:'PENDING_SALES',warehouseReviewedAt:now,warehouseReviewedBy:ctx.user.id,confirmedReturned:true});
 db.dispatchReturns.push({id,orderId:o.id,orderNo:o.orderNo||'—',customerName:require('../domain').enrichOrder(o).customer?.name||'—',driverName:'',driverPlate:'',itemId:r.itemId,productName:r.productName,kg:r.deliveredKg,reason:r.reason,fullOrder:false,status:'RECEIVED',origin:'SETTLED_LINE_CANCELLATION',createdAt:now,deliveredAt:null,salesReferredAt:null,salesReferredBy:'',warehouseReceivedAt:now,warehouseReceivedBy:ctx.user.username,requestId:r.id});
 audit(ctx,o,'SETTLED_LINE_CANCEL_WAREHOUSE_REVIEWED',r,{returnId:id});createNotification('sales','SETTLED_LINE_CANCEL_REVIEW','order',o.id,`بازگشت قلم سفارش ${o.orderNo||'—'} ثبت شد؛ تأیید فروش لازم است.`);store.save();return {body:{status:r.status}};
}));
route('POST','/api/sales/settled-line-cancellations/:id/:requestId/confirm',{roles:['sales'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(db,ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_SALES');verify(db,o,r);
 const t=db.dispatchReturns.find(x=>x.id===r.returnId);if(!r.confirmedReturned||!t||t.origin!=='SETTLED_LINE_CANCELLATION'||t.status!=='RECEIVED'||t.orderId!==o.id||t.itemId!==r.itemId||t.requestId!==r.id||Number(t.kg)!==r.deliveredKg)fail(409,'رسید بازگشت معتبر نیست؛ بررسی مدیر لازم است.');
 if(ctx.body?.confirmed!==true)fail(400,'تأیید نهایی لغو لازم است.');
 Object.assign(r,{status:'PENDING_FINANCIAL_REVIEW',salesReviewedAt:store.nowIso(),salesReviewedBy:ctx.user.id});audit(ctx,o,'SETTLED_LINE_CANCEL_CONFIRMED',r,{returnId:r.returnId,financialReviewRequired:true});
 createNotification('sales','SETTLED_LINE_CANCEL_REVIEW','order',o.id,`لغو قلم سفارش ${o.orderNo||'—'} ثبت شد؛ اختلاف مالی به بررسی دستی نیاز دارد.`);store.save();return {body:{status:r.status}};
}));
route('POST','/api/sales/settled-line-cancellations/:id/:requestId/financial-review',{roles:['sales'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(db,ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_FINANCIAL_REVIEW');verify(db,o,r);
 if(ctx.body?.confirmed!==true)fail(400,'تأیید نتیجه بررسی دستی لازم است.');
 const note=validate.text(ctx.body?.note||'',{field:'نتیجه بررسی دستی',max:500,required:true});Object.assign(r,{status:'COMPLETED',financialReviewNote:note,financialReviewedAt:store.nowIso(),financialReviewedBy:ctx.user.id});
 audit(ctx,o,'SETTLED_LINE_CANCEL_FINANCIAL_REVIEWED',r,{note,automaticRefund:false});return {body:{status:r.status}};
}));
