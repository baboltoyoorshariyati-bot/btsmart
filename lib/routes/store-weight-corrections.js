'use strict';
// Corrections are document versions, never a replay of physical delivery.
const {atomicRoute:route,fail,normalizeRole}=require('../http');
const store=require('../store'),validate=require('../validate');
const {documentEditExpiry,withinDocumentEditWindow}=require('../document-edit-window');
const {getProduct,createNotification,notifyStore}=require('../domain');
const tx=require('../transport-transaction');
const clone=x=>JSON.parse(JSON.stringify(x));
const OPEN=new Set(['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL','PENDING_MANAGER']);
function supersedeReceipts(o,run,except){for(const r of o.storeWeightCorrections||[])if(r.run===run&&r.id!==except&&r.status==='PENDING_RECEIPT'){r.status='SUPERSEDED';r.supersededAt=store.nowIso();r.supersededByCorrection=except;}}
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
 if(!doc||!doc.lines?.length||doc.lines.some(x=>!x.itemId||!Number.isFinite(Number(x.deliveredKg))||(Number(x.deliveredKg)<0||(Number(x.deliveredKg)===0&&!x.outOfStock&&!x.deferred))))fail(409,'سند قابل اصلاح با شناسه و وزن معتبر برای همه اقلام موجود نیست؛ بررسی مدیر لازم است.');
 return doc;
}
function pending(o,run,except){return (o.storeWeightCorrections||[]).find(r=>Number(r.run)===run&&r.id!==except&&(OPEN.has(r.status)||(r.status==='PENDING_RECEIPT'&&storeReviewFlow(r))));}
function legacyPending(o,run){const ids=new Set(store.get().payments.filter(p=>p.orderId===o.id&&Number(p.deliveryRun)===run).map(p=>p.id));return (o.documentEdits||[]).some(e=>ids.has(e.paymentId)&&['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(e.status));}
function request(o,id,status){const r=(o.storeWeightCorrections||[]).find(x=>x.id===id);if(!r||r.status!==status)fail(409,'درخواست در این مرحله نیست یا قبلاً تعیین تکلیف شده است.');return r;}
function lines(input,base,allowWeighings=false){
 if(!Array.isArray(input)||input.length!==base.length)fail(400,'وزن همه اقلام سند را وارد کنید.');
 const map=new Map();for(const row of input){if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(key=>!['itemId','deliveredKg',...(allowWeighings?['weighings']:[])].includes(key)))fail(400,'فقط وزن اقلام سند قابل اصلاح است.');const id=String(row?.itemId||'');if(!id||map.has(id)||!base.some(x=>x.itemId===id))fail(400,'اقلام تکراری یا نامعتبر هستند.');
  if(row.deliveredKg==null||String(row.deliveredKg).trim()==='')fail(400,'وزن هر قلم الزامی است.');
  const old=base.find(x=>x.itemId===id),marked=!!(old.outOfStock||old.deferred),kg=validate.number(row.deliveredKg,{field:'وزن خالص',min:marked?0:0.001,max:validate.MAX_QTY});
  if(marked&&kg!==0)fail(409,'قلم تعیین‌تکلیف‌شده فقط با بررسی مدیر قابل تغییر است.');
  if(Math.abs(kg*1000-Math.round(kg*1000))>1e-7)fail(400,'وزن حداکثر سه رقم اعشار دارد.');
  const weighing=row.weighings===undefined?null:require('../warehouse-weighing').weighingsFor(row.weighings);
  if(weighing&&weighing.netKg!==kg)fail(400,'جمع نوبت‌های وزن‌کشی با وزن اصلاحی یکسان نیست.');
  map.set(id,{deliveredKg:kg,...(weighing?{weighings:weighing.rows,missingWeighings:false}:kg!==Number(old.deliveredKg)?{weighings:null,missingWeighings:true}:{})});
 }
 return base.map(x=>({...clone(x),...map.get(x.itemId)}));
}
function same(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x&&b[i]&&x.itemId===b[i].itemId&&x.productId===b[i].productId&&Number(x.deliveredKg)===Number(b[i].deliveredKg));}
function sameWithWeighings(a,b){return same(a,b)&&a.every((x,i)=>JSON.stringify(x.weighings??null)===JSON.stringify(b[i].weighings??null)&&!!x.missingWeighings===!!b[i].missingWeighings);}
// Old clients may omit weighing fields, but a client that saw them must not
// silently submit a stale, same-net document version.
function sameExpected(a,b){return same(a,b)&&a.every((x,i)=>(!Object.hasOwn(b[i],'weighings')||JSON.stringify(x.weighings??null)===JSON.stringify(b[i].weighings??null))&&(!Object.hasOwn(b[i],'missingWeighings')||!!x.missingWeighings===!!b[i].missingWeighings));}
function assertReturns(o,run,rows){const d=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run),payment=store.get().payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run);for(const row of rows){const line=(d?.lines||[]).find(x=>x.itemId===row.itemId),paid=(payment?.priceLines||[]).find(x=>x.itemId===row.itemId);if(Number(row.deliveredKg)<Number(line?.returnKg??paid?.returnKg??0)+Number(line?.shortageKg??paid?.shortageKg??0))fail(409,'وزن اصلاح‌شده نمی‌تواند از مجموع مرجوعی و کسری ثبت‌شده کمتر باشد.');}}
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
 return {body:{...info,document:doc,revision:o.storeProductCorrectionRevisions?.[String(run)]||0,pending:!!pending(o,run)||legacyPending(o,run),products:store.get().products.filter(p=>p.isActive).map(({id,name,quickCode})=>({id,name,quickCode}))}};
});
// Sales can edit a weighted service document until its physical receipt by the
// store. Afterwards product changes must originate from the store workflow.
function storeReceived(o,run){
 if(o.transportWorkflow===1){const trip=o.transportStoreTrips?.[String(run)];return !!trip?.storeReceiptConfirmedAt||trip?.status==='CLOSED';}
 if(o.storeReceiptConfirmedAt)return true;
 const dispatches=[...(o.dispatches||[]),o.dispatch].filter(x=>Number(x?.run)===run);
 return dispatches.some(x=>!!x.storeReceiptConfirmedAt)||(!dispatches.length&&!!o.storeReceiptConfirmedAt);
}
route('GET','/api/sales/store-product-edit-before-receipt/:id/:run',{roles:['sales','admin']},ctx=>{
 const o=find(ctx.params.id),run=runOf(o,ctx.params.run);
 if(storeReceived(o,run))fail(409,'دریافت فروشگاه ثبت شده است؛ اصلاح باید با درخواست فروشگاه انجام شود.');
 const doc=editableProductDocument(o,run),sh=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,dispatch=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run);
 const baseAt=sh?.sentAt||o.transportHandovers?.[String(run)]?.handedOverAt||dispatch?.sentAt||'',expiresAt=documentEditExpiry(baseAt);
 return {body:{document:doc,revision:o.storeProductCorrectionRevisions?.[String(run)]||0,pending:!!pending(o,run)||legacyPending(o,run),expiresAt,canEdit:normalizeRole(ctx.user.roleCode)==='admin'||(!baseAt&&!sh&&!handedOver(o,run))||withinDocumentEditWindow(baseAt),products:store.get().products.filter(p=>p.isActive).map(({id,name,quickCode})=>({id,name,quickCode}))}};
});
route('PUT','/api/sales/store-product-corrections/:id/:run',{roles:['sales','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),run=runOf(o,ctx.params.run);if(storeReceived(o,run))fail(409,'دریافت فروشگاه ثبت شده است؛ اصلاح باید با درخواست فروشگاه انجام شود.');
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این سرویس درخواست اصلاح باز وجود دارد.');
 const doc=editableProductDocument(o,run),original=clone(doc.lines),revision=o.storeProductCorrectionRevisions?.[String(run)]||0;
 const sh=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,dispatch=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run),baseAt=sh?.sentAt||o.transportHandovers?.[String(run)]?.handedOverAt||dispatch?.sentAt||'';
 if(normalizeRole(ctx.user.roleCode)!=='admin'&&!(!baseAt&&!sh&&!handedOver(o,run))&&!withinDocumentEditWindow(baseAt))fail(403,'مهلت ۷ روزه اصلاح سند گذشته یا زمان صدور نامشخص است؛ فقط مدیر سیستم مجاز است.');
 if(!Number.isSafeInteger(ctx.body?.revision)||ctx.body.revision!==revision||!Array.isArray(ctx.body?.expectedItems)||!sameExpected(original,ctx.body.expectedItems))fail(409,'سند تغییر کرده است؛ دوباره باز کنید.');
 const corrected=documentRows(ctx.body?.items,original,'PRODUCT'),reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),now=store.nowIso();
 const payment=store.get().payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run),financialReviewRequired=!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0);
 const beforeHandover=!handedOver(o,run);
 const r={id:store.uid(),kind:'PRODUCT',requestedByRole:normalizeRole(ctx.user.roleCode),run,status:beforeHandover?'COMPLETED':'PENDING_RECEIPT',reason,requestedAt:now,requestedBy:ctx.user.id,requestedByName:ctx.user.fullName||ctx.user.username,warehouseDocumentNo:doc.warehouseDocumentNo||'',originalItems:original,correctedItems:clone(corrected),salesReviewedAt:now,salesReviewedBy:ctx.user.id,financialReviewRequired};
 o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(run)]:clone(beforeHandover?corrected.map(row=>({...row,productOnly:true})):corrected)};o.storeProductCorrectionRevisions={...(o.storeProductCorrectionRevisions||{}),[String(run)]:revision+1};
 if(!beforeHandover)supersedeReceipts(o,run,r.id);o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];o.storeProductCorrectionHistory=[...(o.storeProductCorrectionHistory||[]),clone(r)];
 audit(ctx,o,'STORE_PRODUCT_CORRECTED',r,{reason,before:original,after:corrected,financialReviewRequired});
 notifyStore(o,'STORE_ORDER_UPDATE',beforeHandover?`محصول سرویس ${run} سفارش ${o.orderNo||'—'} پیش از تحویل به راننده توسط فروش اصلاح شد.`:`محصول سند سرویس ${run} سفارش ${o.orderNo||'—'} پیش از دریافت توسط فروش اصلاح شد؛ پس از دریافت محموله سند را بررسی و تأیید کنید.`);
 createNotification('warehouse','STORE_PRODUCT_CORRECTED','order',o.id,`محصول سند سرویس ${run} سفارش ${o.orderNo||'—'} پیش از دریافت فروشگاه توسط فروش اصلاح شد.`,{run});store.save();
 return {body:{request:clone(r),document:editableProductDocument(o,run)}};
}));

function editableProductDocument(o,run){
 const SR=require('../store-runs');if(handedOver(o,run)||SR.runShipmentOf(o,run))return document(o,run);
 if(store.get().payments.some(p=>p.orderId===o.id&&Number(p.deliveryRun)===run)||o.transportStoreTrips?.[String(run)]||[...(o.dispatches||[]),o.dispatch].some(d=>Number(d?.run)===run))fail(409,'سابقه سرویس نامشخص است؛ بررسی مدیر لازم است.');
 if(!['SCHEDULED_REMOTE','WAREHOUSE_PENDING','WAREHOUSE_PREPARING'].includes(o.status))fail(409,'سرویس هنوز برای آماده‌سازی در دسترس نیست.');
 const products=new Map((o.storeDocumentCorrections?.[String(run)]||[]).map(x=>[x.itemId,x]));
 const rows=store.get().orderItems.filter(i=>i.orderId===o.id&&SR.ACTIVE(i)&&(run===1?(!i.movedToR2||SR.r1Kg(i)>0):(!!i.movedToR2||SR.r2Kg(i)>0))).map(i=>({itemId:i.id,productId:products.get(i.id)?.productId||i.productId,productName:products.get(i.id)?.productName||getProduct(i.productId)?.name||'—',description:i.description||'',requestedQty:i.requestedQty,requestedUnit:i.requestedUnit,deliveredKg:run===1?SR.r1Kg(i):SR.r2Kg(i)}));
 if(!rows.length)fail(409,'برای این سرویس قلم قابل اصلاحی وجود ندارد.');
 return {orderId:o.id,orderNo:o.orderNo,run,warehouseDocumentNo:o.storeWarehouseDocumentNos?.[String(run)]||'',lines:rows};
}

// Staff can start a correction immediately after the real handover, rather
// than waiting for the store's receipt or for a payment record. The physical
// handover, shipment and financial records remain immutable.
function handedOver(o,run){
 const hand=o.transportHandovers?.[String(run)];
 if(hand?.physicalHandoverConfirmed||hand?.signedPaperConfirmed)return true;
 const d=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run&&['ASSIGNED','DRIVER_EXIT_REPORTED','IN_TRANSIT','DELIVERED','SALES_FINALIZED','CLOSED'].includes(x.status));
 return !!d;
}
// Before handover the operational weights themselves must be corrected. Keep
// the original weighing entries and make the new total a separately audited version.
function workingDocument(o,run){
 if(handedOver(o,run))return document(o,run);
 const sh=require('../store-runs').runShipmentOf(o,run);
 if((sh&&sh.status!=='PENDING_SALES')||store.get().payments.some(p=>p.orderId===o.id&&Number(p.deliveryRun)===run)||o.transportStoreTrips?.[String(run)]||[...(o.dispatches||[]),o.dispatch].some(d=>Number(d?.run)===run))fail(409,'سابقهٔ این سرویس برای تعیین مرحلهٔ تحویل کافی نیست؛ بررسی مدیر لازم است.');
 const SR=require('../store-runs'),products=new Map((o.storeDocumentCorrections?.[String(run)]||[]).map(x=>[x.itemId,x])),rows=store.get().orderItems.filter(i=>i.orderId===o.id&&SR.ACTIVE(i)).map(i=>({itemId:i.id,productId:products.get(i.id)?.productId||i.productId,productName:products.get(i.id)?.productName||getProduct(i.productId)?.name||'—',description:i.description||'',requestedQty:i.requestedQty,requestedUnit:i.requestedUnit,deliveredKg:run===1?SR.r1Kg(i):SR.r2Kg(i)})).filter(i=>i.deliveredKg>0);
 if(!rows.length)fail(409,'برای این سرویس هنوز وزنی ثبت نشده است.');
 return {orderId:o.id,orderNo:o.orderNo,run,warehouseDocumentNo:o.storeWarehouseDocumentNos?.[String(run)]||'',lines:rows};
}
function selectionDocument(o,run){
 if(handedOver(o,run)||require('../store-runs').runShipmentOf(o,run))return workingDocument(o,run);
 return editableProductDocument(o,run);
}
// Explicit selections are stored against the full versioned service document.
// No weights are accepted from sales or stores in this workflow.
function selectedRequest(ctx,o,run,isStore){
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این سرویس درخواست اصلاح باز وجود دارد.');
 const doc=selectionDocument(o,run),original=clone(doc.lines),revision=o.storeProductCorrectionRevisions?.[String(run)]||0;
 if(!Number.isSafeInteger(ctx.body?.revision)||ctx.body.revision!==revision||!sameExpected(original,ctx.body?.expectedItems))fail(409,'سند تغییر کرده است؛ دوباره باز کنید.');
 if(Object.keys(ctx.body||{}).some(k=>!['revision','expectedItems','selection','reason'].includes(k)))fail(400,'فقط انتخاب محصول و علت درخواست مجاز است؛ وزن را انبار تعیین می‌کند.');
 const {selectedItemIds,proposedItems}=require('../store-correction-selection').proposal(original,ctx.body?.selection,store.get().products);
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),beforeHandover=!handedOver(o,run),now=store.nowIso();
 const changed=proposedItems.some((x,i)=>x.productId!==original[i].productId);
 if(changed){const sh=run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,dispatch=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===run),baseAt=sh?.sentAt||o.transportHandovers?.[String(run)]?.handedOverAt||dispatch?.sentAt||dispatch?.deliveredAt||'';if(normalizeRole(ctx.user.roleCode)!=='admin'&&!isStore&&(!beforeHandover||baseAt)&&!withinDocumentEditWindow(baseAt))fail(403,'مهلت اصلاح محصول گذشته یا زمان سند نامشخص است؛ بررسی مدیر لازم است.');}
 const payment=store.get().payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run);
 const r={id:store.uid(),kind:'DOCUMENT',selectionVersion:1,selectedItemIds,run,status:isStore?'PENDING_SALES':'PENDING_WAREHOUSE',storeReviewFlow:true,beforeHandover,reason,requestedAt:now,requestedBy:ctx.user.id,requestedByName:ctx.user.fullName||ctx.user.username,requestedByRole:normalizeRole(ctx.user.roleCode),warehouseDocumentNo:doc.warehouseDocumentNo||'',revision,originalItems:original,proposedItems,financialReviewRequired:!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0),...(!isStore?{salesReviewedAt:now,salesReviewedBy:ctx.user.id}:{})};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];audit(ctx,o,'STORE_DOCUMENT_CORRECTION_REQUESTED',r,{reason,selectedItemIds,originalItems:original,proposedItems,requestedByRole:r.requestedByRole});
 createNotification(isStore?'sales':'warehouse','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`درخواست اصلاح سرویس ${run} سفارش ${o.orderNo||'—'} در انتظار بررسی است.`,{run,requestId:r.id});store.save();return {status:201,body:{request:clone(r)}};
}
route('GET','/api/sales/store-document-selection/:id/:run',{roles:['sales','admin']},ctx=>{
 const o=find(ctx.params.id),run=runOf(o,ctx.params.run);
 return {body:{document:selectionDocument(o,run),beforeHandover:!handedOver(o,run),revision:o.storeProductCorrectionRevisions?.[String(run)]||0,pending:!!pending(o,run)||legacyPending(o,run),products:store.get().products.filter(p=>p.isActive).map(({id,name,quickCode})=>({id,name,quickCode}))}};
});
route('POST','/api/sales/store-document-selection/:id/:run',{roles:['sales','admin'],idempotent:true},ctx=>tx(()=>{const o=find(ctx.params.id);return selectedRequest(ctx,o,runOf(o,ctx.params.run),false);}));
route('POST','/api/store/orders/:id/document-selection/:run',{roles:['store'],idempotent:true},ctx=>tx(()=>{const o=find(ctx.params.id);scope(ctx.user,o);return selectedRequest(ctx,o,runOf(o,ctx.params.run),true);}));

route('GET','/api/staff/store-weight-corrections/:id/:run',{roles:['warehouse','sales','admin']},ctx=>{
 const o=find(ctx.params.id),run=runOf(o,ctx.params.run);
 return {body:{document:workingDocument(o,run),beforeHandover:!handedOver(o,run),pending:!!pending(o,run)||legacyPending(o,run)}};
});
route('POST','/api/staff/store-weight-corrections/:id/:run',{roles:['warehouse','sales','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),run=runOf(o,ctx.params.run);
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این سرویس درخواست اصلاح باز وجود دارد.');
 const doc=workingDocument(o,run),original=clone(doc.lines),beforeHandover=!handedOver(o,run);
 if(!Array.isArray(ctx.body?.expectedItems)||!sameExpected(original,ctx.body.expectedItems))fail(409,'سند از زمان باز شدن تغییر کرده است؛ دوباره باز کنید.');
 const proposed=lines(ctx.body?.items,original);if(same(original,proposed))fail(400,'حداقل یک وزن باید تغییر کند.');assertReturns(o,run,proposed);
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),role=normalizeRole(ctx.user.roleCode),sales=role==='sales'||role==='admin',now=store.nowIso();
 const payment=store.get().payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run);
 const r={id:store.uid(),run,status:sales?'PENDING_WAREHOUSE':'PENDING_SALES',reason,requestedAt:now,requestedBy:ctx.user.id,requestedByName:ctx.user.fullName||ctx.user.username,requestedByRole:role,warehouseDocumentNo:doc.warehouseDocumentNo||'',beforeHandover,originalItems:original,proposedItems:proposed,financialReviewRequired:!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0),...(sales?{salesReviewedAt:now,salesReviewedBy:ctx.user.id}:{})};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];audit(ctx,o,'STORE_WEIGHT_CORRECTION_REQUESTED',r,{reason,originalItems:original,proposedItems:proposed,requestedByRole:role,financialReviewRequired:r.financialReviewRequired});
 createNotification(sales?'warehouse':'sales','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`درخواست اصلاح وزن سرویس ${run} سفارش ${o.orderNo||'—'} ${sales?'برای انبار':'برای بررسی فروش'} ثبت شد.`,{run,requestId:r.id});
 store.save();return {status:201,body:{request:clone(r)}};
}));

route('GET','/api/store/orders/:id/weight-corrections/:run',{roles:['store']},ctx=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run);if(!delivered(o,run))fail(409,'اصلاح فقط پس از تحویل محموله امکان‌پذیر است.');
 return {body:{document:document(o,run),requests:clone((o.storeWeightCorrections||[]).filter(r=>r.run===run))}};
});
route('POST','/api/store/orders/:id/weight-corrections/:run',{roles:['store'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run);if(!delivered(o,run))fail(409,'اصلاح فقط پس از تحویل محموله امکان‌پذیر است.');
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این محموله درخواست اصلاح باز وجود دارد.');
 const doc=document(o,run),original=clone(doc.lines);
 if(ctx.body?.expectedItems!==undefined&&(!Array.isArray(ctx.body.expectedItems)||!sameExpected(original,ctx.body.expectedItems)))fail(409,'سند تغییر کرده است؛ دوباره باز کنید.');
 const proposed=lines(ctx.body?.items,original);
 if(same(original,proposed))fail(400,'حداقل یک وزن باید تغییر کند.');assertReturns(o,run,proposed);
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),now=store.nowIso();
 const r={id:store.uid(),run,status:'PENDING_SALES',storeReviewFlow:true,reason,requestedAt:now,requestedBy:ctx.user.id,warehouseDocumentNo:doc.warehouseDocumentNo||'',originalItems:original,proposedItems:proposed};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];audit(ctx,o,'STORE_WEIGHT_CORRECTION_REQUESTED',r,{reason,originalItems:original,proposedItems:proposed});
 createNotification('sales','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`درخواست اصلاح وزن سفارش ${o.orderNo||'—'}، سرویس ${run} در انتظار بررسی فروش است.`,{run,requestId:r.id});store.save();return {status:201,body:{request:clone(r)}};
}));
// Store proposes product changes; only sales/admin may apply them.
route('GET','/api/store/orders/:id/product-correction-requests/:run',{roles:['store']},ctx=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run);if(!delivered(o,run))fail(409,'اصلاح فقط پس از تحویل محموله امکان‌پذیر است.');
 return {body:{document:document(o,run),revision:o.storeProductCorrectionRevisions?.[String(run)]||0,products:store.get().products.filter(p=>p.isActive).map(({id,name,quickCode})=>({id,name,quickCode})),requests:clone((o.storeWeightCorrections||[]).filter(r=>Number(r.run)===run&&r.kind==='PRODUCT')),pending:!!pending(o,run)||legacyPending(o,run)}};
});
route('POST','/api/store/orders/:id/product-correction-requests/:run',{roles:['store'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run);if(!delivered(o,run))fail(409,'اصلاح فقط پس از تحویل محموله امکان‌پذیر است.');
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این محموله درخواست اصلاح باز وجود دارد.');
 const revision=o.storeProductCorrectionRevisions?.[String(run)]||0,original=clone(document(o,run).lines);
 if(!Number.isSafeInteger(ctx.body?.revision)||ctx.body.revision!==revision||!Array.isArray(ctx.body?.expectedItems)||!sameExpected(original,ctx.body.expectedItems))fail(409,'سند تغییر کرده است؛ دوباره باز کنید.');
 const input=ctx.body?.items;if(!Array.isArray(input)||input.length!==original.length)fail(400,'محصول همه ردیف‌ها را ارسال کنید.');
 const map=new Map();for(const row of input){if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!['itemId','productId'].includes(k)))fail(400,'فقط محصول هر ردیف قابل اصلاح است.');
  const id=String(row.itemId||''),old=original.find(x=>x.itemId===id);if(!old||map.has(id))fail(400,'ردیف تکراری یا نامعتبر است.');
  const pid=String(row.productId||''),product=db.products.find(p=>p.id===pid&&(p.isActive||pid===old.productId));if(!product)fail(400,'محصول انتخاب‌شده معتبر یا فعال نیست.');
  if((old.outOfStock||old.deferred)&&pid!==old.productId)fail(409,'قلم تعیین‌تکلیف‌شده فقط با بررسی مدیر قابل تغییر است.');
  map.set(id,{...old,productId:pid,productName:pid===old.productId?old.productName:product.name});
 }
 const proposedItems=original.map(row=>map.get(row.itemId));if(same(original,proposedItems))fail(400,'حداقل یک محصول باید تغییر کند.');
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),now=store.nowIso();
 const payment=db.payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run);
 const financialReviewRequired=!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0);
 const r={id:store.uid(),kind:'PRODUCT',run,status:'PENDING_SALES',storeReviewFlow:true,reason,requestedAt:now,requestedBy:ctx.user.id,requestedByName:ctx.user.fullName||ctx.user.username,warehouseDocumentNo:document(o,run).warehouseDocumentNo||'',revision,originalItems:original,proposedItems,financialReviewRequired};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];audit(ctx,o,'STORE_PRODUCT_CORRECTION_REQUESTED',r,{reason,originalItems:original,proposedItems});
 createNotification('sales','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`درخواست اصلاح محصول سفارش ${o.orderNo||'—'}، سرویس ${run} در انتظار بررسی فروش است.`,{run,requestId:r.id});store.save();return {status:201,body:{request:clone(r)}};
}));
// A shared request can propose product, weight, or both in the same service.
function documentRows(input,original,kind='DOCUMENT',allowSame=false,allowWeighings=false){
 if(!Array.isArray(input)||input.length!==original.length)fail(400,'محصول و وزن همه ردیف‌ها را وارد کنید.');
 const map=new Map();for(const row of input){
  const allowed=kind==='WEIGHT'?['itemId','deliveredKg',...(allowWeighings?['weighings']:[])]:kind==='PRODUCT'?['itemId','productId']:['itemId','productId','deliveredKg',...(allowWeighings?['weighings']:[])];
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!allowed.includes(k)))fail(400,'فقط محصول و وزن مجاز همان درخواست قابل اصلاح است.');
  const id=String(row.itemId||''),old=original.find(x=>x.itemId===id);if(!old||map.has(id))fail(400,'ردیف تکراری یا نامعتبر است.');
  const pid=kind==='WEIGHT'?old.productId:String(row.productId||''),p=store.get().products.find(x=>x.id===pid&&(x.isActive||pid===old.productId));
  if(!p&&pid!==old.productId)fail(400,'محصول انتخاب‌شده معتبر یا فعال نیست.');
  if(kind!=='PRODUCT'&&(row.deliveredKg==null||String(row.deliveredKg).trim()===''))fail(400,'وزن هر قلم الزامی است.');
  const marked=!!(old.outOfStock||old.deferred),kg=kind==='PRODUCT'?Number(old.deliveredKg):validate.number(row.deliveredKg,{field:'وزن خالص',min:marked?0:0.001,max:validate.MAX_QTY});
  if(marked&&(kg!==0||pid!==old.productId))fail(409,'قلم تعیین‌تکلیف‌شده فقط با بررسی مدیر قابل تغییر است.');
  if(Math.abs(kg*1000-Math.round(kg*1000))>1e-7)fail(400,'وزن حداکثر سه رقم اعشار دارد.');
  const weighing=row.weighings===undefined?null:require('../warehouse-weighing').weighingsFor(row.weighings);
  if(weighing&&weighing.netKg!==kg)fail(400,'جمع نوبت‌های وزن‌کشی با وزن اصلاحی یکسان نیست.');
  map.set(id,{...clone(old),productId:pid,productName:pid===old.productId?old.productName:p.name,deliveredKg:kg,...(weighing?{weighings:weighing.rows,missingWeighings:false}:kg!==Number(old.deliveredKg)?{weighings:null,missingWeighings:true}:{})});
 }
 const out=original.map(x=>map.get(x.itemId));if(!allowSame&&sameWithWeighings(original,out))fail(400,'حداقل یک محصول یا وزن باید تغییر کند.');return out;
}
// Sales may initiate a product-only correction of the received first service.
// It follows the same warehouse, final sales and store acknowledgement workflow.
route('POST','/api/sales/store-product-correction-requests/:id/:run',{roles:['sales','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),run=runOf(o,ctx.params.run);
 if(run!==1)fail(400,'این مسیر برای اصلاح محصول سرویس اول است.');
 const info=productEditInfo(o,run,ctx.user);if(!info.canEdit)fail(403,'مهلت ۷ روزه اصلاح سند گذشته یا زمان صدور نامشخص است؛ فقط مدیر سیستم مجاز است.');
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این سرویس درخواست اصلاح باز وجود دارد.');
 const doc=document(o,run),original=clone(doc.lines),revision=o.storeProductCorrectionRevisions?.[String(run)]||0;
 if(!Number.isSafeInteger(ctx.body?.revision)||ctx.body.revision!==revision||!Array.isArray(ctx.body?.expectedItems)||!sameExpected(original,ctx.body.expectedItems))fail(409,'سند تغییر کرده است؛ دوباره باز کنید.');
 const proposedItems=documentRows(ctx.body?.items,original,'PRODUCT');assertReturns(o,run,proposedItems);
 const changed=original.filter((row,i)=>row.productId!==proposedItems[i].productId);
 if(changed.length!==1)fail(400,'در هر درخواست فقط یک محصول مشکل‌دار را انتخاب کنید.');
 const editableItemId=changed[0].itemId;
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),payment=store.get().payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run),now=store.nowIso();
 const r={id:store.uid(),kind:'PRODUCT',run,status:'PENDING_WAREHOUSE',storeReviewFlow:true,reason,requestedAt:now,requestedBy:ctx.user.id,requestedByName:ctx.user.fullName||ctx.user.username,requestedByRole:normalizeRole(ctx.user.roleCode),editableItemId,salesReviewedAt:now,salesReviewedBy:ctx.user.id,warehouseDocumentNo:doc.warehouseDocumentNo||'',revision,originalItems:original,proposedItems,financialReviewRequired:!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0)};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];audit(ctx,o,'STORE_DOCUMENT_CORRECTION_REQUESTED',r,{reason,originalItems:original,proposedItems,requestedByRole:r.requestedByRole});
 createNotification('warehouse','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`درخواست فروش برای اصلاح محصول سرویس اول سفارش ${o.orderNo||'—'} در انتظار بررسی انبار است.`,{run,requestId:r.id});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`فروش درخواست اصلاح محصول سرویس اول سفارش ${o.orderNo||'—'} را به انبار ارجاع داد.`,run);store.save();return {status:201,body:{request:clone(r)}};
}));
route('GET','/api/store/orders/:id/document-correction-requests/:run',{roles:['store']},ctx=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run),doc=selectionDocument(o,run);
 return {body:{document:doc,beforeHandover:!handedOver(o,run),delivered:delivered(o,run),revision:o.storeProductCorrectionRevisions?.[String(run)]||0,products:store.get().products.filter(p=>p.isActive).map(({id,name,quickCode})=>({id,name,quickCode})),requests:clone((o.storeWeightCorrections||[]).filter(r=>Number(r.run)===run)),pending:!!pending(o,run)||legacyPending(o,run)}};
});
route('POST','/api/store/orders/:id/document-correction-requests/:run',{roles:['store'],idempotent:true},ctx=>tx(()=>{
 const db=store.get(),o=find(ctx.params.id);scope(ctx.user,o);const run=runOf(o,ctx.params.run);if(!delivered(o,run))fail(409,'اصلاح فقط پس از تحویل محموله امکان‌پذیر است.');
 if(pending(o,run)||legacyPending(o,run))fail(409,'برای این محموله درخواست اصلاح باز وجود دارد.');
 const doc=document(o,run),original=clone(doc.lines),revision=o.storeProductCorrectionRevisions?.[String(run)]||0;
 if(!Number.isSafeInteger(ctx.body?.revision)||ctx.body.revision!==revision||!Array.isArray(ctx.body?.expectedItems)||!sameExpected(original,ctx.body.expectedItems))fail(409,'سند تغییر کرده است؛ دوباره باز کنید.');
 const proposedItems=documentRows(ctx.body?.items,original);assertReturns(o,run,proposedItems);
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل اصلاح',max:300,required:true}),payment=db.payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===run);
 const r={id:store.uid(),kind:'DOCUMENT',run,status:'PENDING_SALES',storeReviewFlow:true,reason,requestedAt:store.nowIso(),requestedBy:ctx.user.id,requestedByName:ctx.user.fullName||ctx.user.username,warehouseDocumentNo:doc.warehouseDocumentNo||'',revision,originalItems:original,proposedItems,financialReviewRequired:!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0)};
 o.storeWeightCorrections=[...(o.storeWeightCorrections||[]),r];audit(ctx,o,'STORE_DOCUMENT_CORRECTION_REQUESTED',r,{reason,originalItems:original,proposedItems});
 createNotification('sales','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`درخواست اصلاح سند سفارش ${o.orderNo||'—'}، سرویس ${run} در انتظار بررسی فروش است.`,{run,requestId:r.id});store.save();return {status:201,body:{request:clone(r)}};
}));
// Old store-originated weight requests that are still in the warehouse queue
// also need final sales review; staff-originated workflows remain unchanged.
function storeReviewFlow(r){return r.storeReviewFlow===true||(!r.requestedByRole&&!r.beforeHandover&&(r.kind!=='PRODUCT'||Array.isArray(r.proposedItems)));}
route('GET','/api/sales/store-weight-corrections',{roles:['sales','admin']},()=>({body:{requests:store.get().orders.filter(o=>o.orderType==='STORE').flatMap(o=>(o.storeWeightCorrections||[]).filter(r=>['PENDING_SALES','PENDING_SALES_FINAL','PENDING_MANAGER'].includes(r.status)).map(r=>({orderId:o.id,orderNo:o.orderNo,storeName:require('../store-name').storeDisplayName(o.storeName,o.branchNo),...clone(r)})))}}));
route('POST','/api/sales/store-weight-corrections/:id/:requestId',{roles:['sales','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=(o.storeWeightCorrections||[]).find(x=>x.id===ctx.params.requestId),decision=ctx.body?.decision;
 if(!r||!['PENDING_SALES','PENDING_SALES_FINAL'].includes(r.status))fail(409,'درخواست در این مرحله نیست یا قبلاً تعیین تکلیف شده است.');
 if(!['APPROVE','REJECT'].includes(decision))fail(400,'نتیجه بررسی معتبر نیست.');
 if(Object.keys(ctx.body||{}).some(key=>!['decision','reason'].includes(key)))fail(400,'فروش فقط می‌تواند درخواست یا اصلاح انبار را بررسی کند؛ تغییر وزن با انبار است.');
 if(r.status==='PENDING_SALES_FINAL'){
  if(decision==='REJECT'){
   const reason=validate.text(ctx.body?.reason||'',{field:'دلیل بازگشت به انبار',max:300,required:true});
   r.salesFinalReviews=[...(r.salesFinalReviews||[]),{decision,reason,at:store.nowIso(),by:ctx.user.id}];r.status='PENDING_WAREHOUSE';r.salesReturnReason=reason;
   audit(ctx,o,'STORE_DOCUMENT_FINAL_REVIEWED',r,{decision,reason});createNotification('warehouse','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`اصلاح سند سفارش ${o.orderNo||'—'} برای بررسی دوباره به انبار بازگشت.`,{run:r.run,requestId:r.id});
   notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`اصلاح سند سفارش ${o.orderNo||'—'} برای بررسی دوباره به انبار بازگشت.`,r.run);store.save();return {body:{request:clone(r)}};
  }
  if(r.selectionVersion===1){
   if(legacyPending(o,r.run)||!sameWithWeighings(selectionDocument(o,r.run).lines,r.originalItems)||!!r.beforeHandover===handedOver(o,r.run)||pending(o,r.run,r.id))fail(409,'سند از زمان درخواست تغییر کرده است؛ بررسی مدیر لازم است.');
   if((o.storeProductCorrectionRevisions?.[String(r.run)]||0)!==r.revision)fail(409,'نسخه محصول تغییر کرده است؛ بررسی مدیر لازم است.');
   const selected=new Set(r.selectedItemIds||[]),updates=(r.correctedItems||[]).filter(x=>selected.has(x.itemId)).map(x=>({itemId:x.itemId,deliveredKg:x.deliveredKg,...(Array.isArray(x.weighings)&&!x.missingWeighings&&JSON.stringify(x.weighings)!==JSON.stringify((r.originalItems||[]).find(y=>y.itemId===x.itemId)?.weighings)?{weighings:x.weighings}:{})}));
   const final=require('../store-correction-selection').mergeWarehouse(r.originalItems,r.proposedItems,r.selectedItemIds,updates);
   if(!sameWithWeighings(final,r.correctedItems))fail(409,'نسخه اصلاحی درخواست معتبر نیست؛ بررسی مدیر لازم است.');assertReturns(o,r.run,final);
   const changed=final.some((x,i)=>x.productId!==r.originalItems[i].productId);
   if(changed){const sh=r.run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,dispatch=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===r.run),baseAt=sh?.sentAt||o.transportHandovers?.[String(r.run)]?.handedOverAt||dispatch?.sentAt||dispatch?.deliveredAt||'';if(normalizeRole(ctx.user.roleCode)!=='admin'&&(!r.beforeHandover||baseAt)&&!withinDocumentEditWindow(baseAt))fail(403,'مهلت اصلاح محصول گذشته یا زمان سند نامشخص است؛ بررسی مدیر لازم است.');}
   const CD=require('../store-correction-decisions');
   const stale=(r.productSnapshots||[]).some(snap=>{const item=store.get().orderItems.find(i=>i.orderId===o.id&&i.id===snap.itemId);return !item||JSON.stringify(CD.snapshot(item))!==JSON.stringify(snap);});
   const managerReason=stale?'وضعیت قلم اصلاحی از زمان ثبت انبار تغییر کرده است.':r.itemDecision?CD.blocked(store.get(),o,r.itemDecision,r.itemDecision.itemId,final):changed&&r.beforeHandover&&r.run===1&&!require('../store-order-kind').isPartial(o)?CD.lockedReason(store.get(),o,{allowPending:true}):'';
   if(managerReason){Object.assign(r,{status:'PENDING_MANAGER',managerReviewReason:managerReason,managerReviewRequestedAt:store.nowIso(),managerReviewRequestedBy:ctx.user.id});audit(ctx,o,'STORE_DOCUMENT_MANAGER_REVIEW_REQUESTED',r,{reason:managerReason,decision:r.itemDecision});createNotification('admin','STORE_DOCUMENT_MANAGER_REVIEW_REQUESTED','order',o.id,`اصلاح سرویس ${r.run} سفارش ${o.orderNo||'—'} نیاز به بررسی دستی مدیر دارد.`,{run:r.run,requestId:r.id});notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`اصلاح سفارش ${o.orderNo||'—'} نیاز به بررسی دستی مدیر دارد؛ سند قبلی تغییر نکرده است.`,r.run);return {body:{request:clone(r)}};}
   if(r.itemDecision){if(!selected.has(r.itemDecision.itemId))fail(409,'تصمیم خارج از انتخاب درخواست است.');const applied=CD.apply(store.get(),o,r.itemDecision,r.itemDecision.itemId,final,ctx);assertReturns(o,r.run,final);r.appliedItemDecision=applied;store.audit(ctx.user,'STORE_DOCUMENT_ITEM_DECIDED','order_item',applied.itemId,{orderId:o.id,requestId:r.id,...applied},ctx);}
   if(changed)o.storeProductCorrectionRevisions={...(o.storeProductCorrectionRevisions||{}),[String(r.run)]:r.revision+1};
   if(r.beforeHandover){
    const SR=require('../store-runs'),sh=SR.runShipmentOf(o,r.run),weights={...(sh?.weights||{})};
    for(const line of final.filter(x=>selected.has(x.itemId))){const item=store.get().orderItems.find(i=>i.orderId===o.id&&i.id===line.itemId),old=r.originalItems.find(x=>x.itemId===line.itemId);if(!item)fail(409,'قلم سفارش دیگر موجود نیست.');if(Number(line.deliveredKg)!==Number(old.deliveredKg)){item[`runR${r.run}CorrectedKg`]=line.deliveredKg;if(r.run===1&&item.runR1FulfilledKg!=null)item.runR1FulfilledKg=line.productId===item.productId?Number(line.deliveredKg):0;item.deliveredKg=SR.fulfilledTotalKg(item);if(sh&&(sh.itemIds||[]).includes(line.itemId))weights[line.itemId]=line.deliveredKg;}}
    if(sh)sh.weights=weights;
    const existing=new Map((o.storeDocumentCorrections?.[String(r.run)]||[]).map(x=>[x.itemId,x]));for(const line of final.filter(x=>selected.has(x.itemId)))existing.set(line.itemId,{...clone(line),productOnly:true});
    o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(r.run)]:[...existing.values()]};
   }else{o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(r.run)]:clone(final)};supersedeReceipts(o,r.run,r.id);}
   r.salesFinalReviews=[...(r.salesFinalReviews||[]),{decision,at:store.nowIso(),by:ctx.user.id}];Object.assign(r,{status:r.beforeHandover?'COMPLETED':'PENDING_RECEIPT',correctedItems:clone(final),salesFinalReviewedAt:store.nowIso(),salesFinalReviewedBy:ctx.user.id});if(changed)o.storeProductCorrectionHistory=[...(o.storeProductCorrectionHistory||[]),clone(r)];
   if(['OUT_OF_STOCK','COMPLETE'].includes(r.itemDecision?.action))require('./store-runs').maybeAutoFinalizeWarehouse(store.get(),o,ctx);audit(ctx,o,'STORE_DOCUMENT_FINAL_REVIEWED',r,{decision,before:r.originalItems,after:final});if(!r.beforeHandover)notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`سند اصلاح‌شده سفارش ${o.orderNo||'—'} برای دریافت ارسال شد.`,r.run);store.save();return {body:{request:clone(r),...(!r.beforeHandover?{document:document(o,r.run)}:{})}};
  }
  if(legacyPending(o,r.run)||!sameWithWeighings(document(o,r.run).lines,r.originalItems)||pending(o,r.run,r.id))fail(409,'سند از زمان درخواست تغییر کرده است؛ بررسی مدیر لازم است.');
  const kind=r.kind==='PRODUCT'?'PRODUCT':r.kind==='DOCUMENT'?'DOCUMENT':'WEIGHT',final=documentRows((r.correctedItems||[]).map(x=>({itemId:x.itemId,...(kind!=='WEIGHT'?{productId:x.productId}:{}),...(kind!=='PRODUCT'?{deliveredKg:x.deliveredKg}:{}),...(kind!=='PRODUCT'&&(!r.editableItemId||x.itemId===r.editableItemId)&&Array.isArray(x.weighings)&&!x.missingWeighings&&JSON.stringify(x.weighings)!==JSON.stringify((r.originalItems||[]).find(y=>y.itemId===x.itemId)?.weighings)?{weighings:x.weighings}:{})})),r.originalItems,kind,!!r.itemDecision,true);assertReturns(o,r.run,final);
  if(r.itemDecision||(r.editableItemId&&!require('../store-order-kind').isPartial(o))){
   const CD=require('../store-correction-decisions'),edited=store.get().orderItems.find(i=>i.orderId===o.id&&i.id===r.editableItemId);
   const stale=r.editableSnapshot&&(!edited||JSON.stringify(CD.snapshot(edited))!==JSON.stringify(r.editableSnapshot));
   const reason=stale?'وضعیت قلم اصلاحی از زمان ثبت انبار تغییر کرده است.':r.itemDecision?CD.blocked(store.get(),o,r.itemDecision,r.editableItemId,final):CD.lockedReason(store.get(),o);
   if(reason){Object.assign(r,{status:'PENDING_MANAGER',managerReviewReason:reason,managerReviewRequestedAt:store.nowIso(),managerReviewRequestedBy:ctx.user.id});audit(ctx,o,'STORE_DOCUMENT_MANAGER_REVIEW_REQUESTED',r,{reason,decision:r.itemDecision});createNotification('admin','STORE_DOCUMENT_MANAGER_REVIEW_REQUESTED','order',o.id,`تصمیم اصلاح سرویس اول سفارش ${o.orderNo||'—'} نیاز به بررسی دستی مدیر دارد.`,{run:r.run,requestId:r.id});notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`اصلاح سفارش ${o.orderNo||'—'} نیاز به بررسی دستی مدیر دارد؛ سند قبلی تغییر نکرده است.`,r.run);store.save();return {body:{request:clone(r)}};}
  }
  const productChanged=final.some((x,i)=>x.productId!==r.originalItems[i].productId);
  if(productChanged){const info=productEditInfo(o,r.run,ctx.user);if(!info.canEdit)fail(403,'مهلت ۷ روزه از صدور سند گذشته یا زمان سند نامشخص است؛ فقط مدیر سیستم می‌تواند اصلاح کند.');if((o.storeProductCorrectionRevisions?.[String(r.run)]||0)!==(r.revision||0))fail(409,'سند محصول تغییر کرده است؛ بررسی مدیر لازم است.');o.storeProductCorrectionRevisions={...(o.storeProductCorrectionRevisions||{}),[String(r.run)]:(r.revision||0)+1};}
  // Post-delivery correction is a document version only; never rewrite the
  // operational order-item totals or the physical handover snapshot.
  const payment=store.get().payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===r.run);r.financialReviewRequired=!!r.financialReviewRequired||!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0);
  if(r.itemDecision){const applied=require('../store-correction-decisions').apply(store.get(),o,r.itemDecision,r.editableItemId,final,ctx);assertReturns(o,r.run,final);r.appliedItemDecision=applied;store.audit(ctx.user,'STORE_DOCUMENT_ITEM_DECIDED','order_item',applied.itemId,{orderId:o.id,requestId:r.id,...applied},ctx);}
  o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(r.run)]:clone(final)};supersedeReceipts(o,r.run,r.id);
  r.salesFinalReviews=[...(r.salesFinalReviews||[]),{decision,at:store.nowIso(),by:ctx.user.id}];Object.assign(r,{status:'PENDING_RECEIPT',correctedItems:clone(final),salesFinalReviewedAt:store.nowIso(),salesFinalReviewedBy:ctx.user.id});
  if(productChanged)o.storeProductCorrectionHistory=[...(o.storeProductCorrectionHistory||[]),clone(r)];
  if(['OUT_OF_STOCK','COMPLETE'].includes(r.itemDecision?.action))require('./store-runs').maybeAutoFinalizeWarehouse(store.get(),o,ctx);
  audit(ctx,o,'STORE_DOCUMENT_FINAL_REVIEWED',r,{decision,before:r.originalItems,after:final});notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`سند اصلاح‌شده سفارش ${o.orderNo||'—'} پس از تأیید فروش برای دریافت ارسال شد.`,r.run);store.save();return {body:{request:clone(r),document:document(o,r.run)}};
 }
 if(decision==='APPROVE'){
  if(legacyPending(o,r.run)||!sameWithWeighings((r.selectionVersion===1?selectionDocument(o,r.run):workingDocument(o,r.run)).lines,r.originalItems)||!!r.beforeHandover===handedOver(o,r.run))fail(409,'سند از زمان درخواست تغییر کرده است؛ درخواست را رد کنید و درخواست تازه ثبت شود.');
  if((r.kind==='PRODUCT'||r.kind==='DOCUMENT')&&r.proposedItems.some((x,i)=>x.productId!==r.originalItems[i].productId)){
   if(r.selectionVersion===1){const sh=r.run===1?o.storeRunOps?.r1Shipment:o.storeRunOps?.r2Shipment,dispatch=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===r.run),baseAt=sh?.sentAt||o.transportHandovers?.[String(r.run)]?.handedOverAt||dispatch?.sentAt||dispatch?.deliveredAt||'';if(normalizeRole(ctx.user.roleCode)!=='admin'&&(!r.beforeHandover||baseAt)&&!withinDocumentEditWindow(baseAt))fail(403,'مهلت اصلاح محصول گذشته یا زمان سند نامشخص است؛ بررسی مدیر لازم است.');}
   else{const info=productEditInfo(o,r.run,ctx.user);if(!info.canEdit)fail(403,'مهلت ۷ روزه از صدور سند گذشته یا زمان سند نامشخص است؛ فقط مدیر سیستم می‌تواند اصلاح کند.');}
  }
 }
 Object.assign(r,{status:decision==='APPROVE'?'PENDING_WAREHOUSE':'REJECTED_SALES',salesReviewedAt:store.nowIso(),salesReviewedBy:ctx.user.id});
 audit(ctx,o,r.kind==='PRODUCT'?'STORE_PRODUCT_CORRECTION_SALES_REVIEWED':'STORE_WEIGHT_CORRECTION_SALES_REVIEWED',r,{decision});
 if(decision==='APPROVE')createNotification('warehouse','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`اصلاح سند سفارش ${o.orderNo||'—'} تأیید فروش شد و منتظر انبار است.`,{run:r.run,requestId:r.id});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`درخواست اصلاح سند سفارش ${o.orderNo||'—'} ${decision==='APPROVE'?'به انبار ارجاع شد':'توسط فروش رد شد'}.`,r.run);store.save();return {body:{request:clone(r)}};
}));
// A stale, uncommitted request must be escapable without changing any document.
route('POST','/api/sales/store-weight-corrections/:id/:requestId/cancel',{roles:['sales','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=(o.storeWeightCorrections||[]).find(x=>x.id===ctx.params.requestId);
 if(!r||!['PENDING_SALES','PENDING_WAREHOUSE','PENDING_SALES_FINAL'].includes(r.status))fail(409,'این درخواست باز نیست یا قبلاً تعیین تکلیف شده است.');
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل لغو درخواست',max:300,required:true});
 Object.assign(r,{status:'CANCELLED',cancelReason:reason,cancelledAt:store.nowIso(),cancelledBy:ctx.user.id});
 audit(ctx,o,'STORE_DOCUMENT_CORRECTION_CANCELLED',r,{reason});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`درخواست اصلاح سفارش ${o.orderNo||'—'} لغو شد؛ سند قبلی تغییر نکرد.`,r.run);
 createNotification('warehouse','STORE_WEIGHT_CORRECTION_COMPLETED','order',o.id,`درخواست اصلاح سرویس ${r.run} سفارش ${o.orderNo||'—'} لغو شد.`,{run:r.run,requestId:r.id});
 return {body:{request:clone(r)}};
}));
route('POST','/api/admin/store-correction-manager-review/:id/:requestId',{roles:['admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_MANAGER'),decision=ctx.body?.decision;
 if(!['REJECT','REVIEWED'].includes(decision))fail(400,'نتیجه بررسی معتبر نیست.');
 const reason=validate.text(ctx.body?.reason||'',{field:'توضیح بررسی مدیر',max:300,required:true});
 Object.assign(r,{status:decision==='REJECT'?'REJECTED_MANAGER':'MANUAL_REVIEWED',managerReviewedAt:store.nowIso(),managerReviewedBy:ctx.user.id,managerReviewNote:reason});
 audit(ctx,o,'STORE_DOCUMENT_MANAGER_REVIEWED',r,{decision,reason,itemDecision:r.itemDecision});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`بررسی دستی اصلاح سفارش ${o.orderNo||'—'} توسط مدیر ثبت شد؛ هیچ سندی خودکار تغییر نکرد.`,r.run);
 createNotification('sales','STORE_WEIGHT_CORRECTION_COMPLETED','order',o.id,`بررسی دستی اصلاح سرویس اول سفارش ${o.orderNo||'—'} ثبت شد؛ هیچ سندی خودکار تغییر نکرد.`,{run:r.run,requestId:r.id});store.save();return {body:{request:clone(r)}};
}));
function warehouseRequest(r){
 const out=clone(r);if(r.selectionVersion===1){const selected=new Set(r.selectedItemIds||[]);for(const key of ['originalItems','proposedItems','correctedItems'])if(Array.isArray(out[key]))out[key]=out[key].filter(x=>selected.has(x.itemId));}return out;
}
route('GET','/api/warehouse/store-weight-corrections',{roles:['warehouse','admin']},()=>({body:{requests:store.get().orders.filter(o=>o.orderType==='STORE').flatMap(o=>(o.storeWeightCorrections||[]).filter(r=>r.status==='PENDING_WAREHOUSE').map(r=>({orderId:o.id,orderNo:o.orderNo,storeName:require('../store-name').storeDisplayName(o.storeName,o.branchNo),...warehouseRequest(r),...((r.editableItemId||r.selectionVersion===1&&!r.beforeHandover)&&r.run===1&&!require('../store-order-kind').isPartial(o)?{decisionTargets:require('../store-correction-decisions').targets(store.get(),o,getProduct).filter(t=>r.selectionVersion!==1||r.selectedItemIds.includes(t.itemId))}:{})})))}}));
route('POST','/api/warehouse/store-weight-corrections/:id/:requestId',{roles:['warehouse','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_WAREHOUSE');
 if(legacyPending(o,r.run)||!sameWithWeighings((r.selectionVersion===1?selectionDocument(o,r.run):workingDocument(o,r.run)).lines,r.originalItems)||!!r.beforeHandover===handedOver(o,r.run))fail(409,'سند از زمان درخواست تغییر کرده است؛ بررسی مدیر لازم است.');
 if(r.selectionVersion===1){
  if(Object.keys(ctx.body||{}).some(k=>!['items','itemDecision','expectedTarget'].includes(k)))fail(400,'فقط ردیف‌های انتخاب‌شده قابل اصلاح هستند.');
  const final=require('../store-correction-selection').mergeWarehouse(r.originalItems,r.proposedItems,r.selectedItemIds,ctx.body?.items);assertReturns(o,r.run,final);
  const CD=require('../store-correction-decisions');let itemDecision=null;
  if(ctx.body?.itemDecision){
   if(r.beforeHandover||r.run!==1||require('../store-order-kind').isPartial(o)||!r.selectedItemIds.includes(ctx.body.itemDecision.itemId))fail(400,'تعیین تکلیف فقط برای قلم انتخاب‌شده سرویس اول مجاز است.');
   itemDecision=CD.parse(store.get(),o,ctx.body.itemDecision,ctx.body.expectedTarget);
  }
  const changedProductIds=final.filter((x,i)=>x.productId!==r.originalItems[i].productId).map(x=>x.itemId);
  const productSnapshots=changedProductIds.map(id=>{const item=store.get().orderItems.find(i=>i.orderId===o.id&&i.id===id);if(!item)fail(409,'قلم اصلاحی دیگر در سفارش موجود نیست.');return CD.snapshot(item);});
  Object.assign(r,{itemDecision,productSnapshots,status:'PENDING_SALES_FINAL',correctedItems:clone(final),warehouseCompletedAt:store.nowIso(),warehouseCompletedBy:ctx.user.id});audit(ctx,o,'STORE_DOCUMENT_WAREHOUSE_PREPARED',r,{before:r.originalItems,after:final});
  createNotification('sales','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`سند اصلاح‌شده سفارش ${o.orderNo||'—'} در انتظار تأیید نهایی فروش است.`,{run:r.run,requestId:r.id});store.save();return {body:{request:warehouseRequest(r)}};
 }
 if(storeReviewFlow(r)){
  const hasWeights=!!r.editableItemId&&Array.isArray(ctx.body?.items)&&ctx.body.items.some(x=>Object.hasOwn(x||{},'deliveredKg'));
  if(r.editableItemId&&Array.isArray(ctx.body?.items)&&ctx.body.items.some(x=>x?.itemId!==r.editableItemId&&Object.hasOwn(x||{},'weighings')))fail(400,'فقط وزن قلم مشکل‌دار قابل اصلاح است.');
  const kind=hasWeights?'DOCUMENT':r.kind==='PRODUCT'?'PRODUCT':r.kind==='DOCUMENT'?'DOCUMENT':'WEIGHT',final=documentRows(ctx.body?.items,r.originalItems,kind,!!ctx.body?.itemDecision,true);assertReturns(o,r.run,final);
  if(r.editableItemId&&final.some((line,i)=>line.itemId!==r.editableItemId&&(line.productId!==r.originalItems[i].productId||Number(line.deliveredKg)!==Number(r.originalItems[i].deliveredKg))))fail(400,'فقط محصول مشکل‌دار انتخاب‌شده قابل اصلاح است.');
  if(ctx.body?.itemDecision&&(!r.editableItemId||r.run!==1||require('../store-order-kind').isPartial(o)))fail(400,'تعیین تکلیف قلم برای این درخواست مجاز نیست.');
  const itemDecision=ctx.body?.itemDecision?require('../store-correction-decisions').parse(store.get(),o,ctx.body.itemDecision,ctx.body.expectedTarget):null;
  const editedItem=r.editableItemId&&store.get().orderItems.find(i=>i.orderId===o.id&&i.id===r.editableItemId);
  if(r.editableItemId&&!editedItem)fail(409,'قلم اصلاحی دیگر در سفارش موجود نیست.');
  if(editedItem&&ctx.body?.expectedEditable&&JSON.stringify(require('../store-correction-decisions').snapshot(editedItem))!==JSON.stringify(ctx.body.expectedEditable))fail(409,'وضعیت قلم اصلاحی تغییر کرده است؛ درخواست را دوباره باز کنید.');
  Object.assign(r,{itemDecision,...(editedItem?{editableSnapshot:require('../store-correction-decisions').snapshot(editedItem)}:{}),...(hasWeights?{kind:'DOCUMENT'}:{}),status:'PENDING_SALES_FINAL',correctedItems:clone(final),warehouseCompletedAt:store.nowIso(),warehouseCompletedBy:ctx.user.id});
  audit(ctx,o,'STORE_DOCUMENT_WAREHOUSE_PREPARED',r,{before:r.originalItems,after:final});
  createNotification('sales','STORE_WEIGHT_CORRECTION_REQUESTED','order',o.id,`سند اصلاح‌شده سفارش ${o.orderNo||'—'} در انتظار تأیید نهایی فروش است.`,{run:r.run,requestId:r.id});
  notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`اصلاح سند سفارش ${o.orderNo||'—'} توسط انبار ثبت و برای تأیید نهایی به فروش ارسال شد.`,r.run);store.save();return {body:{request:clone(r)}};
 }
 const corrected=lines(ctx.body?.items,r.originalItems,true);if(sameWithWeighings(corrected,r.originalItems))fail(400,'حداقل یک وزن باید تغییر کند.');
 // The requester’s number is a proposal, not an instruction to the warehouse.
 assertReturns(o,r.run,corrected);
 const payment=store.get().payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===r.run);
 r.financialReviewRequired=!!r.financialReviewRequired||!!payment&&(Number(payment.totalAmount||0)>0||(payment.settlementMethods||[]).length>0);
 // A changed total cannot claim that the old weighing breakdown still applies.
 const final=corrected;
 const isBefore=!!r.beforeHandover;
 const SR=require('../store-runs');
 for(const [index,line] of final.entries()){const item=store.get().orderItems.find(i=>i.orderId===o.id&&i.id===line.itemId);if(!item)fail(409,'قلم سفارش دیگر موجود نیست.');if(Number(line.deliveredKg)!==Number(r.originalItems[index].deliveredKg)){item[`runR${r.run}CorrectedKg`]=line.deliveredKg;if(r.run===1&&item.runR1FulfilledKg!=null)item.runR1FulfilledKg=line.productId===item.productId?Number(line.deliveredKg):0;}item.deliveredKg=SR.fulfilledTotalKg(item);}
 if(isBefore){
  const sh=SR.runShipmentOf(o,r.run);
  if(sh){const next={...(sh.weights||{})};for(const line of final)if((sh.itemIds||[]).includes(line.itemId))next[line.itemId]=line.deliveredKg;sh.weights=next;}
  const existing=new Map((o.storeDocumentCorrections?.[String(r.run)]||[]).map(x=>[x.itemId,x]));
  for(const [i,line] of final.entries())if(!sameWithWeighings([line],[r.originalItems[i]]))existing.set(line.itemId,{...clone(line),productOnly:true});
  if(existing.size)o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(r.run)]:[...existing.values()]};
 }else{o.storeDocumentCorrections={...(o.storeDocumentCorrections||{}),[String(r.run)]:clone(final)};supersedeReceipts(o,r.run,r.id);}
 Object.assign(r,{status:isBefore?'COMPLETED':'PENDING_RECEIPT',correctedItems:clone(final),warehouseCompletedAt:store.nowIso(),warehouseCompletedBy:ctx.user.id});
 audit(ctx,o,'STORE_WEIGHT_CORRECTION_WAREHOUSE_COMPLETED',r,{before:r.originalItems,after:final});
 if(!isBefore)notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`سند اصلاح‌شده سفارش ${o.orderNo||'—'} برای تأیید دریافت به فروشگاه ارسال شد.`,r.run);
 createNotification('sales','STORE_WEIGHT_CORRECTION_COMPLETED','order',o.id,isBefore?`وزن سرویس ${r.run} سفارش ${o.orderNo||'—'} پیش از تحویل به راننده اصلاح شد.`:`انبار سند وزنی سفارش ${o.orderNo||'—'} را اصلاح و برای فروشگاه ارسال کرد.${r.financialReviewRequired?' سابقه مبلغ یا روش پرداخت غیرمنتظره وجود دارد؛ بدون تغییر آن، بررسی دستی مدیر لازم است.':''}`,{run:r.run});store.save();return {body:{request:clone(r)}};
}));
route('POST','/api/warehouse/store-weight-corrections/:id/:requestId/reject',{roles:['warehouse','admin'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id),r=request(o,ctx.params.requestId,'PENDING_WAREHOUSE');
 const reason=validate.text(ctx.body?.reason||'',{field:'دلیل رد انبار',max:300,required:true});
 Object.assign(r,{status:'REJECTED_WAREHOUSE',warehouseRejectedAt:store.nowIso(),warehouseRejectedBy:ctx.user.id,warehouseRejectionReason:reason});
 audit(ctx,o,'STORE_WEIGHT_CORRECTION_WAREHOUSE_REJECTED',r,{reason});
 notifyStore(o,'STORE_WEIGHT_CORRECTION_UPDATE',`درخواست اصلاح سند سفارش ${o.orderNo||'—'} توسط انبار رد شد؛ علت را در سوابق درخواست ببینید.`,r.run);
 createNotification('sales','STORE_WEIGHT_CORRECTION_COMPLETED','order',o.id,`انبار درخواست اصلاح وزن سفارش ${o.orderNo||'—'} را رد کرد.`,{run:r.run});store.save();return {body:{request:warehouseRequest(r)}};
}));
route('POST','/api/store/orders/:id/weight-corrections/:requestId/receipt',{roles:['store'],idempotent:true},ctx=>tx(()=>{
 const o=find(ctx.params.id);scope(ctx.user,o);const r=request(o,ctx.params.requestId,'PENDING_RECEIPT');
 if(!delivered(o,r.run))fail(409,'ابتدا دریافت واقعی سرویس توسط فروشگاه ثبت شود.');
 if(ctx.body?.confirmed!==true)fail(400,'دریافت سند اصلاح‌شده را تأیید کنید.');
 Object.assign(r,{status:'COMPLETED',receiptConfirmedAt:store.nowIso(),receiptConfirmedBy:ctx.user.id});audit(ctx,o,'STORE_WEIGHT_CORRECTION_RECEIVED',r);
 createNotification('sales','STORE_WEIGHT_CORRECTION_RECEIVED','order',o.id,`فروشگاه دریافت سند اصلاح‌شده سفارش ${o.orderNo||'—'} را تأیید کرد.`,{run:r.run});store.save();return {body:{request:clone(r)}};
}));
