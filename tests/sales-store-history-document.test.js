'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('public/app.js','utf8');
function renderer(){
 const c=vm.createContext({app:{user:{roleCode:'sales'}},normalizeRole:x=>x,serverEpoch:()=>0,esc:x=>String(x??''),icon:()=>''});
 vm.runInContext(src.slice(src.indexOf('function storeSalesDocumentButtons('),src.indexOf('\nfunction storeSalesReviewButtons('))+src.slice(src.indexOf('function storeAvailableRuns('),src.indexOf('\nfunction printStoreService(',src.indexOf('function storeAvailableRuns('))),c);return c;
}
test('جزئیات سوابق چاپ همان محموله‌ها را نشان می‌دهد، بدون تکرار ارجاع اصلاح',()=>{
 const c=renderer(),base={id:'o',storeOrderKind:'BULK',storeRunOps:{r1Shipment:{itemIds:['one']}},payments:[{id:'p1',deliveryRun:1}],documentEdits:[]};
 const plain=c.storeSalesDocumentButtons(base,false,true,false);assert.match(plain,/data-run="1"\s+>/);assert.match(plain,/data-run="2" disabled/);assert.doesNotMatch(plain,/sales-warehouse-edit-request/);
 const pending=c.storeSalesDocumentButtons({...base,documentEdits:[{paymentId:'p1',status:'PENDING_WAREHOUSE'}]},false,true,false);assert.doesNotMatch(pending,/data-run="1"/);assert.match(pending,/data-run="2" disabled/);
 const partial=c.storeSalesDocumentButtons({...base,storeOrderKind:'PARTIAL'},false,true,false);assert.match(partial,/سفارش جزئی/);assert.match(partial,/data-run="1"/);assert.doesNotMatch(partial,/data-run="2"/);
 const old=c.storeSalesDocumentButtons({id:'old',storeOrderKind:'BULK',transportHandovers:{'2':{document:{lines:[{deliveredKg:5}]}}}},false,true,false);assert.match(old,/data-run="1" disabled/);assert.match(old,/data-run="2"\s+>/);
 const empty=c.storeSalesDocumentButtons({id:'cancelled',storeOrderKind:'BULK'},false,true,false);assert.equal((empty.match(/disabled title="این سرویس هنوز ارسال نشده است"/g)||[]).length,2);
});
