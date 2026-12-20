'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {summarize}=require('../lib/dashboard-settlements');
test('تفکیک تسویه‌های بازه، بدون دوباره‌شماری دریافت معوق یا حدس داده قدیمی',()=>{
 const db={orders:[{id:'a',status:'CLOSED'},{id:'b',status:'CLOSED'},{id:'c',status:'CLOSED'},{id:'cancel',status:'CANCELLED'}],payments:[
  {orderId:'a',verifiedAt:'2026-01-03',depositAmount:55,debtAccount:{receipts:[{type:'CASH',amount:70}]},settlementMethods:[{type:'CASH',amount:100},{type:'POS',amount:200},{type:'CREDIT',amount:300},{type:'CHECK',amount:400},{type:'CARD_TRANSFER',amount:500},{type:'EMPLOYEE_VOUCHER',amount:600}]},
  {orderId:'a',verifiedAt:'2026-01-03',settlementMethods:[{type:'POS',amount:25},{type:'UNKNOWN',amount:5},{type:'CASH',amount:null}]},
  {orderId:'b',createdAt:'2026-01-04',writeOffAmount:900,settlementMethods:[{type:'GIFT',amount:0}]},
  {orderId:'c',verifiedAt:'2026-01-04',totalAmount:123},
  {orderId:'cancel',verifiedAt:'2026-01-04',settlementMethods:[{type:'CASH',amount:888}]},
  {orderId:'a',verifiedAt:'2025-12-01',settlementMethods:[{type:'CASH',amount:999}]},
  {orderId:'missing',verifiedAt:'2026-01-04',settlementMethods:[{type:'CASH',amount:777}]},
 ]};
 const result=summarize(db,date=>date>='2026-01-01'&&date<='2026-01-31');
 assert.deepEqual(result,{totals:{CASH:100,POS:225,CARD_TRANSFER:500,CHECK:400,CREDIT:300,EMPLOYEE_VOUCHER:600,GIFT:900,CONSUMPTION:0},other:5,missingMethods:1,invalidRows:1,invoices:4});
 // Edits to the stored invoice are reflected, not reconstructed as historical movements.
 db.payments[0].settlementMethods[0].amount=180;assert.equal(summarize(db,()=>true).totals.CASH,1179);
});
test('خروجی خالی با مبلغ صفر و بدون ساخت پرداخت قدیمی',()=>{
 assert.deepEqual(summarize({orders:[{id:'a'}],payments:[{orderId:'a',verifiedAt:'d',totalAmount:0}]},()=>true),{totals:{CASH:0,POS:0,CARD_TRANSFER:0,CHECK:0,CREDIT:0,EMPLOYEE_VOUCHER:0,GIFT:0,CONSUMPTION:0},other:0,missingMethods:0,invalidRows:0,invoices:1});
});
