'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {amounts}=require('../lib/transport-deposit');
test('بیعانه پخش: مانده، استرداد قبلی و بستانکاری در مرجوعی کامل و جزئی',()=>{
 assert.deepEqual(amounts(null,100),{deposit:null,depositAmount:0,depositExcessAmount:0,amountDue:100});
 const deposit={status:'RECEIVED',amount:100,refundedAmount:20};
 assert.deepEqual(amounts(deposit,200),{deposit,depositAmount:80,depositExcessAmount:0,amountDue:120});
 assert.equal(amounts(deposit,50).depositExcessAmount,30);
 assert.equal(amounts(deposit,0).depositExcessAmount,80);
 assert.equal(amounts(deposit,0).amountDue,0);
 assert.throws(()=>amounts({...deposit,refundedAmount:101},0));
 assert.throws(()=>amounts({...deposit,status:'REFUNDED'},100));
});
