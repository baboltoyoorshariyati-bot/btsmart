'use strict';
// Corrections are document versions, never a replay of physical delivery.
const {atomicRoute:route,fail,normalizeRole}=require('../http');
const store=require('../store'),validate=require('../validate');
const {documentEditExpiry,withinDocumentEditWindow}=require('../document-edit-window');
const {getProduct,createNotification,notifyStore}=require('../domain');
const tx=require('../transport-transaction');
const clone=x=>JSON.parse(JSON.stringify(x));
const OPEN=new Set(['PENDING_SALES','PENDING_WAREHOUSE','PENDING_RECEIPT']);
function find(id){const o=store.get().orders.find(x=>x.id===id);if(!o||o.orderType!=='STORE')fail(404,'سفارش فروشگاه یافت نشد.');return o;}
function scope(user,o){if(!require('../store-access').owns(user,o))fail(404,'سفارش فروشگاه یافت نشد.');}
function runOf(o,value){const run=Number(value);if(!require('../store-order-kind').allowedRuns(o).includes(run))fail(400,'محموله معتبر نیست.');return run;}
function delivered(o,run){
 if(o.transportWorkflow===1)return !!o.transportStoreTrips?.[String(run)]?.storeReceiptConfirmedAt;
 const d=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run&&['DELIVERED','SALES_FINALIZED','CLOSED'].includes(x.status));
 return !!d;
}
function document(o,run){
 const doc=require('../store-run-print').warehouseServiceDocument(store.get(),o,run,getProduct);
 if(!doc||!doc.lines?.length||doc.lines.some(x=>!x.itemId||!Number.isFinite(Number(x.deliveredKg))||Number(x.deliveredKg)<=0))fail(409,'سند قابل اصلاح با شناسه و وزن معتبر برای همه اقلام موجود نیست؛ بررسی مدیر لازم است.');
 return doc;
}
function pending(o,run){return (o.storeWeightCorrections||[]).find(r=>r.run===run&&OPEN.has(r.status));}
function legacyPending(o,run){const ids=new Set(store.get().payments.filter(p=>p.orderId===o.id&&Number(p.deliveryRun)===run).map(p=>p.id));return (o.documentEdits||[]).some(e=>ids.has(e.paymentId)&&['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(e.status));}
function request(o,id,status){const r=(o.storeWeightCorrections||[]).find(x=>x.id===id);if(!r||r.status!==status)fail(409,'درخواست در این مرحله نیست یا قبلاً تعیین تکلیف شده است.');return r;}
function lines(input,base){
 if(!Array.isArray(input)||input.length!==base.length)fail(400,'وزن همه اقلام سند را وارد کنید.');
 const map=new Map();for(const row of input){if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(key=>!['itemId','deliveredKg'].includes(key)))fail(400,'فقط وزن اقلام سند قابل اصلاح است.');const id=String(row?.itemId||'');if(!id||map.has(id)||!base.some(x=>x.itemId===id))fail(400,'اقلام تکراری یا نامعتبر هستند.');
  if(row.deliveredKg==null||String(row.deliveredKg).trim()==='')fail(400,'وزن هر قلم الزامی است.');
  const kg=validate.number(row.deliveredKg,{field:'وزن خالص',min:0.001,max:validate.MAX_QTY});
  if(Math.abs(kg*1000-Math.round(kg*1000))>1e-7)fail(400,'وزن حداکثر سه رقم اعشار دارد.');map.set(id,kg);
 }
 return base.map(x=>({...clone(x),deliveredKg:map.get(x.itemId)}));
}
function same(a,b){return a.length===b.length&&a.every((x,i)=>x.itemId===b[i].itemId&&x.productId===b[i].productId&&Number(x.deliveredKg)===Number(b[i].deliveredKg));}
function assertReturns(o,run,rows){const d=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run);for(const row of rows){const line=(d?.lines||[]).find(x=>x.itemId===row.itemId);if(line&&Number(row.deliveredKg)<Number(line.returnKg||0)+Number(line.shortageKg||0))fail(409,'وزن اصلاح‌شده نمی‌تواند از مجموع مرجوعی و کسری ثبت‌شده کمتر باشد.');}}
function audit(ctx,o,action,r,extra={}){o.updatedAt=store.nowIso();store.audit(ctx.user,action,'order',o.id,{requestId:r.id,run:r.run,...extra},ctx);store.save();}
// Product correction is a new version of a received service document, never
// an alteration of its physical handover or of another service's order item.
function productEditInfo(o,run,user){
 if(!delivered(o,run))fail(409,'اصلاح محصول فقط پس از دریافت محموله امکان‌پذیر است.');
 const sh=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment;
 const dispatch=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run);
 const baseAt=sh?.sentAt||o.transportHandovers?.[String(run)]?.handedOverAt||dispatch?.sentAt||dispatch?.deliveredAt||'';
 const expiresAt=documentEditExpiry(baseAt);
 return {baseAt,expiresAt,canEdit:normalizeRole(user.roleCode)==='admin'||withinDocumentEditWindow(baseAt)};
}
route('GET','/api/sales/store-product-corrections/:id/:run',{roles:['sales','admin']},ctx=>{
 const o=find(ctx.params.id),run=runOf(o,ctx.params.run),info=productEditInfo(o,run,ctx.user),doc=document(o,run);
 return {body:{...info,document:doc,revision:o.storeProductCorrectionRevisions?.[String(run)]||0,products:store.get().products.filter(p=>p.isActive).map(({id,name,quickCode})=>({id,name,quickCode}))}};
});
route('PUT','/api/sales/store-product-corrections/:id/:run',{roles:['sales','admin']},ctx=>tx(()=>{
 const db=store.get(),o=find(ctx.params.id),run=runOf(o,ctx.params.run),info=productEditInfo(o,run,ctx.user);
 if(!info.canEdit)fail(403,'مهلت ۷ روزه از صدور سند گذشته یا زمان سند نامشخص است؛ فقط مدیر سیستم می‌تواند اصلاح کند.');
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این محموله درخواست اصلاح باز وجود دارد.');
 const revision=o.storeProductCorrectionRevisions?.[String(run)]||0;
 if(!Number.isSafeInteger(ctx.body?.revision)||ctx.body.revision!==revision)fail(409,'سند تغییر کرده است؛ دوباره باز کنید.');
 const doc=document(o,run),original=clone(doc.lines),input=ctx.body?.items;
 if(!Array.isArray(ctx.body?.expectedItems)||!same(original,ctx.body.expectedItems))fail(409,'سند از زمان باز شدن تغییر کرده است؛ دوباره باز کنید.');
 if(!Array.isArray(input)||input.length!==original.length)fail(400,'محصول همه ردیف‌ها را ارسال کنید.');
 const map=new Map();for(const row of input){if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!['itemId','productId'].includes(k)))fail(400,'فقط محصول هر ردیف قابل اصلاح است.');
  const id=String(row.itemId||''),old=original.find(x=>x.itemId===id);if(!old||map.has(id))fail(400,'ردیف تکراری یا نامعتبر است.');
  const pid=String(row.productId||''),product=db.products.find(p=>p.id===pid&&(p.isActive||pid===old.productId));if(!product)fail(400,'محصول انتخاب‌شده معتبر یا فعال نیست.');
  map.set(id,{...old,productId:pid,productName:pid===old.productId?old.productName:product.name});
 }
 const corrected=original.map(row=>map.get(row.itemId));if(same(original,corrected))fail(400,'حداقل یک محصول باید تغییر کند.');
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),now=store.nowIso();
 o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(run)]:clone(corrected)};
 o.storeProductCorrectionRevisions={...(o.storeProductCorrectionRevisions||{}),[String(run)]:revision+1};
 const payment=db.payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run);
 const financialReviewRequired=!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0);
 const r={id:store.uid(),kind:'PRODUCT',run,status:'PENDING_RECEIPT',reason,requestedAt:now,requestedBy:ctx.user.id,requestedByName:ctx.user.fullName||ctx.user.username,warehouseDocumentNo:doc.warehouseDocumentNo||'',originalItems:original,correctedItems:clone(corrected),financialReviewRequired,baseAt:info.baseAt,expiresAt:info.expiresAt};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];
 // Monetary records and original handover remain untouched. A financial legacy
 // document is explicitly flagged for separate review, never paid or refunded.
 o.storeProductCorrectionHistory=[...(o.storeProductCorrectionHistory||[]),clone(r)];
 audit(ctx,o,'STORE_PRODUCT_CORRECTED',r,{reason,orderNo:o.orderNo,before:original,after:corrected,financialReviewRequired});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`سند اصلاح‌شده سفارش ${o.orderNo||'—'} برای تأیید دریافت به فروشگاه ارسال شد.`,run);
 createNotification('warehouse','STORE_PRODUCT_CORRECTED','order',o.id,`محصول سند سرویس ${run} سفارش ${o.orderNo||'—'} توسط فروش اصلاح شد.`,{run});store.save();
 return {body:{request:clone(r),document:document(o,run)}};
}));

route('GET','/api/store/orders/:id/weight-corrections/:run',{roles:['store']},ctx=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run);if(!delivered(o,run))fail(409,'اصلاح فقط پس از تحویل محموله امکان‌پذیر است.');
 return {body:{document:document(o,run),requests:clone((o.storeWeightCorrections||[]).filter(r=>r.run===run))}};
});
route('POST','/api/store/orders/:id/weight-corrections/:run',{roles:['store'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run);if(!delivered(o,run))fail(409,'اصلاح فقط پس از تحویل محموله امکان‌پذیر است.');
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این محموله درخواست اصلاح باز وجود دارد.');
 const doc=document(o,run),original=clone(doc.lines),proposed=lines(ctx.body?.items,original);
 if(same(original,proposed))fail(400,'حداقل یک وزن باید تغییر کند.');assertReturns(o,run,proposed);
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),now=store.nowIso();
 const r={id:store.uid(),run,status:'PENDING_SALES',reason,requestedAt:now,requestedBy:ctx.user.id,warehouseDocumentNo:doc.warehouseDocumentNo||'',originalItems:original,proposedItems:proposed};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];audit(ctx,o,'STORE_WEIGHT_CORRECTION_REQUESTED',r,{reason,originalItems:original,proposedItems:proposed});
 createNotification('sales','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`درخواست اصلاح وزن سفارش ${o.orderNo||'—'}، سرویس ${run} در انتظار بررسی فروش است.`,{run,requestId:r.id});store.save();return {status:201,body:{request:clone(r)}};
}));
route('GET','/api/sales/store-weight-corrections',{roles:['sales','admin']},()=>({body:{requests:store.get().orders.filter(o=>o.orderType==='STORE').flatMap(o=>(o.storeWeightCorrections||[]).filter(r=>r.status==='PENDING_SALES').map(r=>({orderId:o.id,orderNo:o.orderNo,storeName:require('../store-name').storeDisplayName(o.storeName,o.branchNo),...clone(r)})))}}));
route('POST','/api/sales/store-weight-corrections/:id/:requestId',{roles:['sales','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_SALES'),decision=ctx.body?.decision;
 if(!['APPROVE','REJECT'].includes(decision))fail(400,'نتیجه بررسی معتبر نیست.');
 if(decision==='APPROVE'&&(legacyPending(o,r.run)||!same(document(o,r.run).lines,r.originalItems)))fail(409,'سند از زمان درخواست تغییر کرده است؛ درخواست را رد کنید و درخواست تازه ثبت شود.');
 Object.assign(r,{status:decision==='APPROVE'?'PENDING_WAREHOUSE':'REJECTED_SALES',salesReviewedAt:store.nowIso(),salesReviewedBy:ctx.user.id});
 audit(ctx,o,'STORE_WEIGHT_CORRECTION_SALES_REVIEWED',r,{decision});
 if(decision==='APPROVE')createNotification('warehouse','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`اصلاح وزن سفارش ${o.orderNo||'—'} تأیید فروش شد و منتظر انبار است.`,{run:r.run,requestId:r.id});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`درخواست اصلاح وزن سفارش ${o.orderNo||'—'} ${decision==='APPROVE'?'به انبار ارجاع شد':'توسط فروش رد شد'}.`,r.run);store.save();return {body:{request:clone(r)}};
}));
route('GET','/api/warehouse/store-weight-corrections',{roles:['warehouse','admin']},()=>({body:{requests:store.get().orders.filter(o=>o.orderType==='STORE').flatMap(o=>(o.storeWeightCorrections||[]).filter(r=>r.status==='PENDING_WAREHOUSE').map(r=>({orderId:o.id,orderNo:o.orderNo,storeName:require('../store-name').storeDisplayName(o.storeName,o.branchNo),...clone(r)})))}}));
route('POST','/api/warehouse/store-weight-corrections/:id/:requestId',{roles:['warehouse','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_WAREHOUSE');
 if(legacyPending(o,r.run)||!same(document(o,r.run).lines,r.originalItems))fail(409,'سند از زمان درخواست تغییر کرده است؛ بررسی مدیر لازم است.');
 const corrected=lines(ctx.body?.items,r.originalItems);if(same(corrected,r.originalItems))fail(400,'حداقل یک وزن باید تغییر کند.');assertReturns(o,r.run,corrected);
 // A changed total cannot claim that the old weighing breakdown still applies.
 const final=corrected.map((x,i)=>Number(x.deliveredKg)===Number(r.originalItems[i].deliveredKg)?x:{...x,weighings:null,missingWeighings:true});
 const SR=require('../store-runs');
 for(const line of final){const item=store.get().orderItems.find(i=>i.orderId===o.id&&i.id===line.itemId);if(!item)fail(409,'قلم سفارش دیگر موجود نیست.');item[`runR${r.run}CorrectedKg`]=line.deliveredKg;item.deliveredKg=SR.runTotalKg(item);}
 o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(r.run)]:clone(final)};
 Object.assign(r,{status:'PENDING_RECEIPT',correctedItems:clone(final),warehouseCompletedAt:store.nowIso(),warehouseCompletedBy:ctx.user.id});
 audit(ctx,o,'STORE_WEIGHT_CORRECTION_WAREHOUSE_COMPLETED',r,{before:r.originalItems,after:final});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`سند اصلاح‌شده سفارش ${o.orderNo||'—'} برای تأیید دریافت به فروشگاه ارسال شد.`,r.run);
 createNotification('sales','STORE_WEIGHT_CORRECTION_COMPLETED','order',o.id,`انبار سند وزنی سفارش ${o.orderNo||'—'} را اصلاح و برای فروشگاه ارسال کرد.`,{run:r.run});store.save();return {body:{request:clone(r)}};
}));
route('POST','/api/warehouse/store-weight-corrections/:id/:requestId/reject',{roles:['warehouse','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_WAREHOUSE');
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل رد انبار',max:300,required:true});
 Object.assign(r,{status:'REJECTED_WAREHOUSE',warehouseRejectedAt:store.nowIso(),warehouseRejectedBy:ctx.user.id,warehouseRejectionReason:reason});
 audit(ctx,o,'STORE_WEIGHT_CORRECTION_WAREHOUSE_REJECTED',r,{reason});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`درخواست اصلاح وزن سفارش ${o.orderNo||'—'} توسط انبار رد شد؛ علت را در سوابق درخواست ببینید.`,r.run);
 createNotification('sales','STORE_WEIGHT_CORRECTION_COMPLETED','order',o.id,`انبار درخواست اصلاح وزن سفارش ${o.orderNo||'—'} را رد کرد.`,{run:r.run});store.save();return {body:{request:clone(r)}};
}));
route('POST','/api/store/orders/:id/weight-corrections/:requestId/receipt',{roles:['store'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const r=request(o,ctx.params.requestId,'PENDING_RECEIPT');
 if(ctx.body?.confirmed!==true)fail(400,'دریافت سند اصلاح‌شده را تأیید کنید.');
 Object.assign(r,{status:'COMPLETED',receiptConfirmedAt:store.nowIso(),receiptConfirmedBy:ctx.user.id});audit(ctx,o,'STORE_WEIGHT_CORRECTION_RECEIVED',r);
 createNotification('sales','STORE_WEIGHT_CORRECTION_RECEIVED','order',o.id,`فروشگاه دریافت سند اصلاح‌شده سفارش ${o.orderNo||'—'} را تأیید کرد.`,{run:r.run});store.save();return {body:{request:clone(r)}};
}));
