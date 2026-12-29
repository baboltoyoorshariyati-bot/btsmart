'use strict';
// Sales sends the person to gate; shipment departure is a separate workflow.
function delivery(o){return o?.deliveryMode==='DELIVERY'||!!o?.dispatch||!!o?.transportInvoice;}
function visitFor(o,db){
 const visits=db.visits||[];
 if(o.visitId){
  const v=visits.find(v=>v.id===o.visitId);
  const sameCustomer=!o.customerId||!v?.customerId||require('./customer-links').rootId(db,o.customerId)===require('./customer-links').rootId(db,v.customerId);
  const unique=!(db.orders||[]).some(other=>other.id!==o.id&&other.visitId===o.visitId);
  return v&&sameCustomer&&unique&&['ORDERED','PICKUP_PRESENT'].includes(v.status)&&(!v.orderId||v.orderId===o.id)?{visit:v}:{reason:'مراجعه باز و مرتبط با این سفارش در نگهبانی یافت نشد.'};
 }
 if(!o.customerId)return {reason:'ابتدا ورود مشتری با مشخصات صاحب سفارش در نگهبانی ثبت شود.'};
 const root=require('./customer-links').resolver(db), customer=root(o.customerId);
 const candidates=visits.filter(v=>v.status==='WAITING_SALES'&&v.customerId&&root(v.customerId)===customer&&!v.orderId&&!(db.orders||[]).some(other=>other.visitId===v.id));
 if(candidates.length!==1)return {reason:candidates.length?'چند مراجعه باز برای مشتری وجود دارد؛ ابتدا مراجعه مربوط مشخص شود.':'ابتدا ورود مشتری با مشخصات صاحب سفارش در نگهبانی ثبت شود.'};
 return {visit:candidates[0]};
}
function invoiceIssued(o,db){
 if(o.transportInvoice&&(['CLOSED','PREPARED'].includes(o.transportInvoice.status)&&o.transportInvoice.invoiceNumber))return true;
 return o.status==='SETTLED'&&(db.payments||[]).some(p=>p.orderId===o.id&&!p.archived&&p.invoiceNumber&&p.verifiedAt);
}
function pendingCorrection(o){return (o.documentEdits||[]).some(e=>['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(e.status))||(o.settledLineCancellations||[]).some(e=>['PENDING_WAREHOUSE','PENDING_SALES'].includes(e.status));}
function state(o,db){
 if(!o||!['ONSITE','REMOTE'].includes(o.orderType))return {available:false,reason:'این مسیر فقط برای سفارش مشتری است.'};
 const isDelivery=delivery(o), already=isDelivery?customerCurrent(o):require('./gate-release').needsRelease(o)&&require('./gate-release').current(o);
 if((isDelivery&&o.customerExit?.status==='EXITED')||o.status==='EXITED')return {available:false,reason:'خروج مراجعه‌کننده قبلاً ثبت شده است.',completed:true};
 if(already)return {available:false,reason:pendingCorrection(o)?'ارسال قبلی محفوظ است؛ ابتدا اصلاح باز تکمیل شود.':'قبلاً برای کنترل خروج به نگهبانی ارسال شده است.',sent:true};
 if(o.pickupCancellation||o.settlementCancellation||o.cancellation)return {available:false,reason:'ابتدا وضعیت انصراف سفارش تعیین تکلیف شود.'};
 if(pendingCorrection(o))return {available:false,reason:'ابتدا درخواست اصلاح یا لغو باز تعیین تکلیف شود.'};
 if(!invoiceIssued(o,db))return {available:false,reason:'ابتدا فاکتور مربوط صادر و آماده شود.'};
 if(!isDelivery){const reason=require('./gate-release').blocked(o,db);if(reason)return {available:false,reason};}
 const found=visitFor(o,db);if(!found.visit)return {available:false,reason:found.reason};
 return {available:true,visitId:found.visit.id,visitIsUnlinked:found.visit.status==='WAITING_SALES'};
}
function customerCurrent(o){const r=o.customerExit;return r?.status==='PENDING'&&(r.version!==2||r.digest===require('./gate-release').fingerprint(o));}
function customerPending(o,db){
 if(!customerCurrent(o)||pendingCorrection(o))return false;
 const v=(db.visits||[]).find(v=>v.id===o.customerExit.visitId);
 return !!v&&v.status==='ORDERED'&&v.orderId===o.id;
}
module.exports={delivery,visitFor,invoiceIssued,pendingCorrection,state,customerPending};
