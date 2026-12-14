'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {pickupExitLines}=require('../lib/pickup-exit-lines');
test('gate omits only a cancelled physical line backed by the exact received return',()=>{
 const line={itemId:'a',productId:'p',productName:'کالا',deliveredKg:2},other={itemId:'b',productId:'q',productName:'دیگر',deliveredKg:3};
 const order={id:'o',pickupHandover:{document:{items:[line,other]}},postDocumentLineCancellations:[{itemId:'a',requestId:'r',returnId:'t',originalDeliveredKg:2,physicalHandover:true}],lineCancellationRequests:[{id:'r',itemId:'a',status:'COMPLETED',returnId:'t',deliveredKg:2,physicalHandover:true,confirmedReturned:true}]};
 const db={orderItems:[{orderId:'o',id:'a',productId:'p',itemStatus:'CANCELLED',deliveredKg:2},{orderId:'o',id:'b',productId:'q',itemStatus:'DELIVERED',deliveredKg:3}],dispatchReturns:[{id:'t',orderId:'o',itemId:'a',requestId:'r',kg:2,status:'RECEIVED',origin:'LINE_CANCELLATION'}]};
 const result=()=>pickupExitLines(db,order).map(x=>x.itemId);assert.deepEqual(result(),['b']);
 for(const [key,value] of [['status','AT_SALES'],['origin','OTHER'],['orderId','different'],['itemId','b'],['requestId','bad'],['kg',1]]){const old=db.dispatchReturns[0][key];db.dispatchReturns[0][key]=value;assert.deepEqual(result(),['a','b'],key);db.dispatchReturns[0][key]=old;}
 order.lineCancellationRequests[0].status='PENDING_SALES_FINAL';assert.deepEqual(result(),['a','b']);order.lineCancellationRequests[0].status='COMPLETED';
 order.postDocumentLineCancellations.push({...order.postDocumentLineCancellations[0]});assert.deepEqual(result(),['a','b']);
});
test('settled physical returns require unambiguous matching request, snapshot and receipt',()=>{
 const {assertExitEvidence}=require('../lib/pickup-exit-lines');
 const line={itemId:'a',productId:'p',deliveredKg:2},other={itemId:'b',productId:'q',deliveredKg:3},handover={document:{warehouseDocumentNo:'doc',items:[line,other]}};
 const order={id:'o',pickupHandover:handover,settledLineCancellations:[{id:'r',itemId:'a',status:'PENDING_FINANCIAL_REVIEW',confirmedReturned:true,deliveredKg:2,returnId:'t',snapshot:{documentNo:'doc',handover:JSON.parse(JSON.stringify(handover))}}]};
 const db={orderItems:[{orderId:'o',id:'a',productId:'p',itemStatus:'DELIVERED',deliveredKg:2},{orderId:'o',id:'b',productId:'q',itemStatus:'DELIVERED',deliveredKg:3}],dispatchReturns:[{id:'t',orderId:'o',itemId:'a',requestId:'r',kg:2,status:'RECEIVED',origin:'SETTLED_LINE_CANCELLATION'}]};
 const result=()=>pickupExitLines(db,order).map(x=>x.itemId);assert.deepEqual(result(),['b']);assert.doesNotThrow(()=>assertExitEvidence(db,order));
 for(const [key,value] of [['status','AT_SALES'],['origin','LINE_CANCELLATION'],['orderId','different'],['itemId','b'],['requestId','bad'],['kg',1]]){const old=db.dispatchReturns[0][key];db.dispatchReturns[0][key]=value;assert.deepEqual(result(),['a','b'],key);assert.throws(()=>assertExitEvidence(db,order));db.dispatchReturns[0][key]=old;}
 order.settledLineCancellations[0].status='PENDING_SALES';assert.throws(()=>assertExitEvidence(db,order));order.settledLineCancellations[0].status='COMPLETED';
 order.settledLineCancellations.push({...order.settledLineCancellations[0]});assert.deepEqual(result(),['a','b']);assert.throws(()=>assertExitEvidence(db,order));
});
