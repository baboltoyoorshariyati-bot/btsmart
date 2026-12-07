'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {auditContext}=require('../lib/audit-context');
test('ارجاع فعلی سوابق فقط از دادهٔ موجود و بدون تغییر جزئیات امضاشده ساخته می‌شود',()=>{
 const db={orders:[{id:'o',orderNo:'42'}],orderItems:[{id:'i',orderId:'o',productId:'p'}],products:[{id:'p',name:'کالا'}]};
 const entry={entityType:'order_item',entityId:'i',details:{}};
 assert.deepEqual(auditContext(db,entry),{orderNo:'42',productName:'کالا'});assert.deepEqual(entry.details,{});
 assert.deepEqual(auditContext(db,{entityType:'order_item',entityId:'deleted'}),{orderNo:null,productName:null});
});
