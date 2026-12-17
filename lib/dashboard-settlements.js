'use strict';
// Current recorded methods of invoices issued in the selected business days,
// not a ledger of bank deposits or subsequent debt collections.
const TYPES=['CASH','POS','CARD_TRANSFER','CHECK','CREDIT','EMPLOYEE_VOUCHER','GIFT','CONSUMPTION'];
function summarize(db,inRange){
 const totals=Object.fromEntries(TYPES.map(type=>[type,0]));let other=0,missingMethods=0,invalidRows=0,invoices=0;
 const orders=new Map((db.orders||[]).map(o=>[o.id,o]));
 for(const pay of db.payments||[]){
  if(!inRange(pay.verifiedAt||pay.createdAt))continue;
  const order=orders.get(pay.orderId);if(!order||order.status==='CANCELLED')continue;
  invoices++;
  const methods=Array.isArray(pay.settlementMethods)?pay.settlementMethods:[];
  if(!methods.length){if(Number(pay.amountDue??pay.totalAmount)>0)missingMethods++;continue;}
  for(const method of methods){
   const type=String(method?.type||'').toUpperCase();
   // Gift and consumption write off the invoice, they are not receipts.
   const raw=(type==='GIFT'||type==='CONSUMPTION')?pay.writeOffAmount:method?.amount;
   if(raw==null||raw===''||!Number.isSafeInteger(Number(raw))||Number(raw)<0){invalidRows++;continue;}
   const amount=Number(raw);if(Object.hasOwn(totals,type))totals[type]+=amount;else other+=amount;
  }
 }
 return {totals,other,missingMethods,invalidRows,invoices};
}
module.exports={summarize};
