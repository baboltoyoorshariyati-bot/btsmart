'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{warehouseServiceDocument}=require('../lib/store-run-print');
const orig={grossKg:4.5,basket18:1,tareKg:1.8,netKg:2.7},fixed={grossKg:3.7,rackKg:1,tareKg:1,netKg:2.7};
const db={meta:{},payments:[],orderItems:[{id:'a',orderId:'o',productId:'p1',runR1:[{kg:2.7,weighings:[orig]}],runR2:[{kg:5}]}]};
const make=()=>({id:'o',orderNo:'1',orderType:'STORE',storeOrderKind:'BULK',transportWorkflow:1,storeRunOps:{r1Shipment:{itemIds:['a'],weights:{a:2.7}},r2Shipment:{itemIds:['a'],weights:{a:5}}},transportHandovers:{'1':{document:{run:1,lines:[{itemId:'a',productId:'p1',productName:'الف',deliveredKg:2.7,weighings:[orig],missingWeighings:false}]}},'2':{document:{run:2,lines:[{itemId:'a',productId:'p1',productName:'الف',deliveredKg:5}]}}}});
const doc=(o,run)=>warehouseServiceDocument(db,o,run,()=>({name:'الف'}));
test('جزئیات توزین جدید با خالص یکسان نیز در نسخه سند می‌آید و تصویر تحویل قبلی عوض نمی‌شود',()=>{
 const o=make();o.storeDocumentCorrections={'1':[{itemId:'a',productId:'p1',productName:'الف',deliveredKg:2.7,weighings:[fixed],missingWeighings:false}]};const snapshot=JSON.stringify(o.transportHandovers),other=JSON.stringify(doc(o,2));
 const d=doc(o,1);assert.deepEqual(d.lines[0].weighings,[fixed]);assert.equal(d.lines[0].deliveredKg,2.7);assert.equal(d.correctedDocument,true);assert.equal(JSON.stringify(o.transportHandovers),snapshot);assert.equal(JSON.stringify(doc(o,2)),other);
});
test('اصلاح پیش از تحویل سند امضای اولیه است و جزئیات نامربوط با جمع متفاوت جایگزین نمی‌شود',()=>{
 const o=make();o.storeDocumentCorrections={'1':[{itemId:'a',productId:'p2',productName:'ب',deliveredKg:2.7,weighings:[fixed],missingWeighings:false,productOnly:true}]};let d=doc(o,1);assert.equal(d.correctedDocument,false);assert.equal(d.lines[0].productName,'ب');assert.deepEqual(d.lines[0].weighings,[fixed]);
 // A later extra weighing changed the complete total. Never show a partial
 // earlier correction's weighings as if they summed to this new total.
 o.transportHandovers['1'].document.lines[0].deliveredKg=4;o.transportHandovers['1'].document.lines[0].weighings=null;o.transportHandovers['1'].document.lines[0].missingWeighings=true;d=doc(o,1);assert.equal(d.lines[0].deliveredKg,4);assert.equal(d.lines[0].weighings,null);assert.equal(d.lines[0].missingWeighings,true);
});
