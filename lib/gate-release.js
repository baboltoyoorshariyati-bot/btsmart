'use strict';
// New customer settlements require an explicit sales release. Missing metadata
// means a legacy settlement and retains the old behaviour after upgrade.
const crypto=require('node:crypto');
function needsRelease(o){return o?.gateRelease?.required===true;}
function blocked(o,db){
 if(!o||!['ONSITE','REMOTE'].includes(o.orderType)||o.deliveryMode==='DELIVERY'||o.dispatch||o.transportInvoice||o.status!=='SETTLED')return 'این سفارش در مسیر تسویه و خروج حضوری نیست.';
 if(o.pickupCancellation||o.settlementCancellation||o.cancellation)return 'ابتدا وضعیت انصراف سفارش تعیین تکلیف شود.';
 if((o.documentEdits||[]).some(e=>['PENDING_WAREHOUSE','PENDING_SALES_REVIEW'].includes(e.status))||(o.settledLineCancellations||[]).some(e=>['PENDING_WAREHOUSE','PENDING_SALES'].includes(e.status)))return 'ابتدا درخواست اصلاح یا لغو باز تعیین تکلیف شود.';
 const pays=(db.payments||[]).filter(p=>p.orderId===o.id&&!p.archived);
 if(pays.length!==1||!pays[0].invoiceNumber||!pays[0].verifiedAt||pays[0].settlementReviewRequired)return 'فاکتور نهایی و بدون بازبینی معوق لازم است.';
 if(o.orderType==='REMOTE'&&o.deliveryMode==='PICKUP'&&(o.pickupWorkflow===1||o.visitId)&&!o.pickupHandover?.physicalHandoverConfirmed)return 'ابتدا تحویل واقعی در انبار ثبت شود.';
 return '';
}
// A document or financial correction never cancels an earlier release. A
// post-settlement goods return is tracked separately because it changes which
// physical items must be checked by the gate.
function fingerprint(o){
 return crypto.createHash('sha256').update(JSON.stringify(o.settledLineCancellations||[])).digest('hex');
}
function current(o){
 const r=o?.gateRelease;
 if(!r?.digest)return false;
 // Releases made before this policy had no version. They have already been
 // sent and must not be stranded merely because document revisions changed.
 return r.version!==2||r.digest===fingerprint(o);
}
function ready(o,db){return !needsRelease(o)||(!blocked(o,db)&&current(o));}
module.exports={needsRelease,blocked,fingerprint,current,ready};
