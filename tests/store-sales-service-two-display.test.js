'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../ui-src/ui2/01-sales-orders.js'),'utf8');
const start=source.indexOf('function salesStoreRun2Display('),end=source.indexOf('\nfunction salesStoreSavedWeight(',start);
assert(start>=0&&end>start);const context=vm.createContext({});vm.runInContext(source.slice(start,end),context);const display=context.salesStoreRun2Display;
const item={id:'a',productId:'p01'},row={itemId:'a',productId:'p01',deliveredKg:10.5};
const base=()=>({orderType:'STORE',storeOrderKind:'BULK',transportHandovers:{'2':{document:{lines:[{...row}]}}}});
const result=(o,i=item,v={r2Kg:0})=>JSON.parse(JSON.stringify(display(o,i,v)));
test('sales service-two discrepancy uses only the matching issued document row',()=>{
 const o=base(),before=JSON.stringify(o);assert.deepEqual(result(o),{kg:10.5,documentOnly:true});assert.equal(JSON.stringify(o),before);
 assert.deepEqual(result(o,item,{r2Kg:3}),{kg:10.5,documentOnly:true});assert.deepEqual(result(o,item,{r2Kg:10.5}),{kg:10.5,documentOnly:false});
 assert.deepEqual(result(o,{id:'other',productId:'p01'}),{kg:0,documentOnly:false});
 o.transportHandovers['2'].document.lines.push({...row});assert.deepEqual(result(o),{kg:0,documentOnly:false});
});
test('no guessed attribution for different products, explicit absence, or missing source',()=>{
 let o=base();o.transportHandovers['2'].document.lines[0].productId='p02';assert.deepEqual(result(o),{kg:0,documentOnly:false});
 o=base();o.storeDocumentCorrections={'2':[{itemId:'a',productId:'p02',deliveredKg:8}]};assert.deepEqual(result(o),{kg:0,documentOnly:false});
 o=base();o.storeDocumentCorrections={'2':[{itemId:'a',productId:'p01',outOfStock:true,deliveredKg:0}]};assert.deepEqual(result(o),{kg:0,documentOnly:false});
 o=base();o.transportHandovers['2'].document.lines=[];o.storeDocumentCorrections={'2':[{itemId:'a',productId:'p01',deliveredKg:8}]};assert.deepEqual(result(o),{kg:0,documentOnly:false});
 o=base();o.storeOrderKind='PARTIAL';assert.deepEqual(result(o),{kg:0,documentOnly:false});
});
test('issued shipment and correction are used only for their matching item',()=>{
 const o={orderType:'STORE',storeWarehouseDocumentNos:{'2':'W2'},storeRunOps:{r2Shipment:{itemIds:['a'],weights:{a:10.5}}}};
 assert.deepEqual(result(o),{kg:10.5,documentOnly:true});o.storeDocumentCorrections={'2':[{itemId:'a',productId:'p01',deliveredKg:9}]};assert.deepEqual(result(o),{kg:9,documentOnly:true});
 delete o.storeWarehouseDocumentNos;assert.deepEqual(result(o),{kg:0,documentOnly:false});
});
test('published selected corrections display only their own current service document',()=>{
 const o=base();o.storeDocumentCorrections={'1':[{itemId:'a',productId:'p01',deliveredKg:3.25}],'2':[{itemId:'a',productId:'p01',deliveredKg:4.5}]};
 o.storeWeightCorrections=[{selectionVersion:1,run:2,status:'PENDING_RECEIPT',selectedItemIds:['a'],correctedItems:[{itemId:'a',productId:'p01',deliveredKg:4.5}]},{selectionVersion:1,run:1,status:'COMPLETED',selectedItemIds:['a'],correctedItems:[{itemId:'a',productId:'p01',deliveredKg:3.25}]}];
 const get=(run)=>JSON.parse(JSON.stringify(context.salesStoreRunDisplay(o,item,{r1Kg:2,r2Kg:4},run)));
 assert.deepEqual(get(1),{kg:3.25,corrected:true,productName:'',outOfStock:false,deferred:false});assert.deepEqual(get(2),{kg:4.5,corrected:true,productName:'',outOfStock:false,deferred:false});
 o.storeWeightCorrections[1].status='PENDING_SALES_FINAL';assert.deepEqual(get(1),{kg:2,documentOnly:false});assert.equal(get(2).kg,4.5);
 o.storeWeightCorrections[0].selectedItemIds=['other'];assert.deepEqual(get(2),{kg:4,documentOnly:false});
 o.storeWeightCorrections[0].selectedItemIds=['a'];o.storeDocumentCorrections['2'][0].deliveredKg=9;assert.deepEqual(get(2),{kg:4,documentOnly:false});
});

test('سند صادرشده پس از تغییر سرویس اول، حتی با وزن جاری متفاوت، مرجع نمایش سرویس دوم است',()=>{
 const before=base();before.transportWorkflow=1;before.storeRunOps={r2Shipment:{itemIds:['a'],weights:{a:10.5}}};
 const db={orderItems:[{id:'a',orderId:'o',productId:'p01'}],payments:[],meta:{}};before.id='o';
 const {warehouseServiceDocument}=require('../lib/store-run-print');
 const document=warehouseServiceDocument(db,before,2,()=>({name:'بال و کتف بی‌نوک گرم'}));
 assert.equal(document.lines[0].deliveredKg,10.5);
 const after=structuredClone(before);after.storeDocumentCorrections={'1':[{itemId:'a',productId:'p01',deliveredKg:3}]};
 for(const staleWeight of [0,2])assert.deepEqual(result(after,item,{r2Kg:staleWeight}),{kg:10.5,documentOnly:true});
 assert.deepEqual(warehouseServiceDocument(db,after,2,()=>({name:'بال و کتف بی‌نوک گرم'})),document);
 assert.equal(after.storeDocumentCorrections['1'][0].deliveredKg,3);
});
