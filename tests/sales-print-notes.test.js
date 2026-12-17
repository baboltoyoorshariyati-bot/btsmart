'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const notes=require('../lib/sales-print-notes');

test('هر سند توضیحات مستقل و نسخه ثابت دارد و خاموش‌کردن متن را پاک نمی‌کند',()=>{
 const order={id:'o',orderType:'REMOTE',status:'SETTLEMENT_PENDING',notes:'سفارش اولیه',warehouseDocumentNote:'انبار اولیه',transportInvoice:{},transportHandovers:{'0':{document:{notes:'سفارش سند',documentNote:'انبار سند',items:[{itemId:'i',productName:'مرغ',description:'درخواست اولیه'}]}}}};
 const db={products:[{id:'p',name:'مرغ'}],payments:[],orderItems:[{id:'i',orderId:'o',productId:'p',itemStatus:'DELIVERED',description:'درخواست اولیه',warehouseNote:'ردیف انبار'}],audit:[]};
 assert.deepEqual(notes.defaults(),{order:false,warehouse:false,sales:false,salesText:'',rows:true,noPrice:false});
 const choices={order:true,warehouse:true,sales:true,salesText:'متن فروش'};
 const invoice=notes.create(order,db,'invoice',choices),shipment=notes.create(order,db,'shipment',choices),frozen=structuredClone(invoice.snapshot);
 order.notes='ویرایش بعدی';order.transportHandovers['0'].document.notes='تغییر خارجی';db.orderItems[0].description='تغییر بعدی';
 assert.deepEqual(notes.read(order,db,'invoice').snapshot,frozen);assert.equal(frozen.rows[0].warehouseText,'ردیف انبار');
 const {next}=notes.update(order,db,'invoice',{expectedRevision:1,settings:{order:false,warehouse:false,sales:false}});
 assert.equal(next.settings.salesText,'متن فروش');assert.deepEqual(next.snapshot,frozen);assert.equal(shipment.settings.sales,true);assert.equal(shipment.revision,1);
 assert.throws(()=>notes.update(order,db,'invoice',{expectedRevision:1,settings:{sales:true}}),e=>e.status===409);
 assert.throws(()=>notes.update(order,db,'invoice',{expectedRevision:2,settings:{sales:'true'}}),e=>e.status===400);
 assert.throws(()=>notes.update(order,db,'invoice',{expectedRevision:2,settings:{salesText:'x'.repeat(1001)}}),e=>e.status===400);
 const preserved=notes.update(order,db,'invoice',{expectedRevision:2,settings:{salesText:'  خط اول\nخط دوم  '}}).next;assert.equal(preserved.settings.salesText,'  خط اول\nخط دوم  ');
 assert.throws(()=>notes.update(order,db,'invoice',{expectedRevision:3,settings:{salesText:'bad\u0000text'}}),e=>e.status===400);
 assert.throws(()=>notes.read(order,db,'arbitrary'),e=>e.status===404);
});

test('سند سرویس فروشگاه فقط ردیف‌های همان سرویس را همراه نام و توضیحات نگه می‌دارد',()=>{
 const order={id:'s',orderType:'STORE',storeOrderKind:'BULK',notes:'کلی',storeRunOps:{r1Shipment:{itemIds:['i1'],itemNotes:{i1:'انبار اول'},documentNote:'سند اول'},r2Shipment:{itemIds:['i2'],itemNotes:{i2:'انبار دوم'},documentNote:'سند دوم'}},transportHandovers:{'1':{document:{documentNote:'سند اول',lines:[{itemId:'i1',productName:'مرغ'}]}},'2':{document:{documentNote:'سند دوم',lines:[{itemId:'i2',productName:'بال'}]}}}};
 const db={products:[],payments:[],audit:[],orderItems:[{id:'i1',orderId:'s',description:'درخواست اول'}, {id:'i2',orderId:'s',description:'درخواست دوم'}]};
 const first=notes.create(order,db,'store-1'),second=notes.create(order,db,'store-2');
 assert.deepEqual(first.snapshot.rows.map(r=>[r.productName,r.orderText,r.warehouseText]),[['مرغ','درخواست اول','انبار اول']]);assert.deepEqual(second.snapshot.rows.map(r=>[r.productName,r.orderText,r.warehouseText]),[['بال','درخواست دوم','انبار دوم']]);
 notes.update(order,db,'store-1',{expectedRevision:1,settings:{sales:true,salesText:'اول'}});assert.equal(second.settings.salesText,'');
});

test('ردیف‌های قدیمی به‌طور پیش‌فرض چاپ می‌شوند و تیک جدید فقط بولی است',()=>{
 const legacy={order:false,warehouse:false,sales:false,salesText:'قدیمی'};
 assert.equal(notes.clean({},legacy).rows,true);
 assert.equal(notes.clean({rows:false},legacy).rows,false);
 assert.equal(notes.clean({order:true},{...legacy,rows:false}).rows,false);
 assert.throws(()=>notes.clean({rows:'false'},legacy),e=>e.status===400);
});
