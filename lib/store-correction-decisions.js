'use strict';
// Decisions about an order item are separate from the immutable physical
// handover.  The warehouse proposes one decision; sales publishes it.
const SR=require('./store-runs');
const {fail}=require('./http');
const clone=x=>JSON.parse(JSON.stringify(x));
function snapshot(item){
 return {itemId:item.id,productId:item.productId,requestedQty:item.requestedQty,requestedUnit:item.requestedUnit,itemStatus:item.itemStatus??null,r1Kg:SR.r1Kg(item),r1FulfilledKg:SR.r1FulfilledKg(item),r2Kg:SR.r2Kg(item),movedToR2:clone(item.movedToR2||null),shortageClosed:clone(item.shortageClosed||null),runCompleted:clone(item.runCompleted||null),sentRun2:clone(item.sentRun2||null)};
}
function targets(db,order,getProduct){return db.orderItems.filter(i=>i.orderId===order.id&&SR.ACTIVE(i)).map(i=>({...snapshot(i),productName:getProduct(i.productId)?.name||'—'}));}
function parse(db,order,input,expected){
 if(!input)return null;
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['itemId','action','scope'].includes(k)))fail(400,'تصمیم قلم معتبر نیست.');
 if(!['MOVE','OUT_OF_STOCK','COMPLETE'].includes(input.action)||!['REMAINDER','WHOLE'].includes(input.scope))fail(400,'وضعیت و مقدار قلم را انتخاب کنید.');
 if(input.action==='COMPLETE'&&input.scope!=='REMAINDER')fail(400,'تکمیل محصول فقط برای مانده مجاز است.');
 const item=db.orderItems.find(i=>i.orderId===order.id&&i.id===input.itemId&&SR.ACTIVE(i));if(!item)fail(400,'محصول انتخاب‌شده در سفارش موجود نیست.');
 if(!expected||JSON.stringify(snapshot(item))!==JSON.stringify(expected))fail(409,'وضعیت قلم تغییر کرده است؛ درخواست را دوباره باز کنید.');
 return {itemId:item.id,productId:item.productId,productName:require('./domain').getProduct(item.productId)?.name||'—',action:input.action,scope:input.scope,expected:clone(expected)};
}
function lockedReason(db,o,{allowPending=false}={}){
 if(require('./store-order-kind').isPartial(o))return 'سفارش جزئی سرویس دوم ندارد.';
 if(!(o.status==='WAREHOUSE_PREPARING'||allowPending&&['SCHEDULED_REMOTE','WAREHOUSE_PENDING'].includes(o.status))||o.warehouseCompletedAt||o.storeRunOps?.finalizedAt)return 'سفارش بسته یا عملیات انبار نهایی شده است.';
 if(o.storeRunOps?.r2Shipment||o.storeWarehouseDocumentNos?.['2']||o.transportHandovers?.['2']||o.transportStoreTrips?.['2']||(o.dispatches||[]).some(x=>Number(x?.run)===2)||Number(o.dispatch?.run)===2||db.payments.some(p=>p.orderId===o.id&&Number(p.deliveryRun)===2))return 'برای سرویس دوم سند یا سابقه ارسال ثبت شده است.';
 return '';
}
function blocked(db,o,d,editableItemId,corrected){
 const item=db.orderItems.find(i=>i.orderId===o.id&&i.id===d.itemId&&SR.ACTIVE(i));
 if(!item||JSON.stringify(snapshot(item))!==JSON.stringify(d.expected))return 'وضعیت قلم از زمان ثبت انبار تغییر کرده است.';
 const locked=lockedReason(db,o);if(locked)return locked;
 if(item.requestedUnit!=='کیلوگرم')return 'واحد درخواست قلم کیلوگرم نیست؛ تعیین مقدار نیاز به بررسی دستی مدیر دارد.';
 if(SR.r2Kg(item)>0||item.sentRun2||item.movedToR2||item.shortageClosed||item.runCompleted)return 'این قلم قبلاً تعیین تکلیف یا برای سرویس دوم وزن‌کشی شده است.';
 if(require('./store-order-additions').activeRequest(o))return 'درخواست افزودن محصول هنوز تعیین تکلیف نشده است.';
 const edited=(corrected||[]).find(x=>x.itemId===editableItemId);
 if(edited&&d.itemId===editableItemId&&edited.productId!==item.productId&&db.orderItems.some(i=>i.orderId===o.id&&i.id!==item.id&&SR.ACTIVE(i)&&i.productId===edited.productId))return 'محصول اصلاح‌شده ردیف دیگری در سفارش دارد؛ تخصیص وزن نیاز به بررسی مدیر دارد.';
 const first=edited&&d.itemId===editableItemId?(edited.productId!==item.productId?0:Number(edited.deliveredKg)):SR.r1FulfilledKg(item);
 if(d.action==='COMPLETE'&&first+SR.r2Kg(item)<=0)return 'برای تکمیل این محصول وزن منظورشده‌ای وجود ندارد.';
 if(d.action!=='COMPLETE'&&d.scope==='REMAINDER'&&Number(item.requestedQty)<=first+SR.r2Kg(item))return 'برای این محصول مانده‌ای وجود ندارد؛ بررسی مدیر لازم است.';
 // A whole-row decision cannot erase a different, already delivered row.
 if(d.scope==='WHOLE'&&d.itemId!==editableItemId&&(corrected||[]).some(x=>x.itemId===d.itemId&&Number(x.deliveredKg)>0))return 'کل ردیف انتخاب‌شده متعلق به قلم دیگری در سند است.';
 if(d.scope==='WHOLE'&&edited&&d.itemId===editableItemId&&edited.productId===item.productId){
  const dispatch=[...(o.dispatches||[]),o.dispatch].find(x=>Number(x?.run)===1),payment=db.payments.find(p=>p.orderId===o.id&&Number(p.deliveryRun)===1),line=(dispatch?.lines||[]).find(x=>x.itemId===item.id),paid=(payment?.priceLines||[]).find(x=>x.itemId===item.id);
  if(Number(line?.returnKg??paid?.returnKg??0)+Number(line?.shortageKg??paid?.shortageKg??0)>0)return 'برای این قلم مرجوعی یا کسری ثبت شده است.';
 }
 return '';
}
function apply(db,o,d,editableItemId,corrected,ctx){
 const item=db.orderItems.find(i=>i.orderId===o.id&&i.id===d.itemId),edited=corrected.find(x=>x.itemId===editableItemId);
 const changedAway=edited&&editableItemId===item.id&&edited.productId!==item.productId;
 const first=(d.scope==='WHOLE'||changedAway)?0:(edited&&editableItemId===item.id?Number(edited.deliveredKg):SR.r1FulfilledKg(item)),now=require('./store').nowIso();
 if(d.scope==='WHOLE'&&edited&&editableItemId===item.id&&edited.productId===item.productId){
  edited.deliveredKg=0;edited.weighings=null;edited.missingWeighings=true;
  edited.outOfStock=d.action==='OUT_OF_STOCK';edited.deferred=d.action==='MOVE';
 }
 item.runR1FulfilledKg=first;item.deliveredKg=SR.fulfilledTotalKg(item);
 const who=ctx.user.fullName||ctx.user.username||'';
 if(d.action==='COMPLETE')item.runCompleted={at:now,by:ctx.user.id,byName:who,totalKg:first+SR.r2Kg(item),note:'تکمیل محصول در اصلاح سرویس اول',correction:true};
 else if(d.action==='MOVE')item.movedToR2={at:now,by:ctx.user.id,byName:who,note:'تصمیم انبار در اصلاح سرویس اول',correction:true};
 else item.shortageClosed={at:now,by:ctx.user.id,byName:who,note:'عدم موجودی در اصلاح سرویس اول',sentKg:first+SR.r2Kg(item),correction:true};
 o.storeRunOps={...(o.storeRunOps||{}),lastActivityAt:now,lastActivityBy:ctx.user.id};
 return {itemId:item.id,action:d.action,scope:d.scope,firstFulfilledKg:first};
}
module.exports={snapshot,targets,parse,lockedReason,blocked,apply};
