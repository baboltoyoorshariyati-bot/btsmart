'use strict';
// Work in integer rials. The full unrefunded deposit is recorded on the
// payment; any excess becomes a customer credit, never a fictitious refund.
const {fail}=require('./http');
const validate=require('./validate');
function amounts(deposit,total){
 if(!Number.isSafeInteger(total)||total<0||total>validate.MAX_MONEY)fail(400,'مبلغ فاکتور معتبر نیست.');
 if(!deposit)return {deposit:null,depositAmount:0,depositExcessAmount:0,amountDue:total};
 if(deposit.status!=='RECEIVED')fail(409,'وضعیت بیعانه برای تسویه معتبر نیست؛ ابتدا بررسی شود.');
 const value=Number(deposit.amount),refunded=Number(deposit.refundedAmount||0);
 if(!Number.isSafeInteger(value)||value<0||!Number.isSafeInteger(refunded)||refunded<0||refunded>value)fail(409,'اطلاعات بیعانه نامعتبر است؛ بررسی مدیر لازم است.');
 const depositAmount=value-refunded;
 return {deposit:{...deposit},depositAmount,depositExcessAmount:Math.max(0,depositAmount-total),amountDue:Math.max(0,total-depositAmount)};
}
module.exports={amounts};
