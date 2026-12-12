'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-store-search-values-'));
process.env.DATA_DIR=dir;process.env.ADMIN_INITIAL_PASSWORD='Initial!2345';
const store=require('../lib/store'),{enrichOrder,orderReadIndex}=require('../lib/domain');
const {orderSearchValues}=require('../lib/store-order-search-values');
const {orderValues,matches}=require('../lib/history-search');
test('store search projections match enriched orders, including legacy contacts and Persian variants',()=>{
 try{
  store.init();const db=store.get();
  db.customers.push({id:'c1',name:'مشتری كریم',phone:'۰۹۱۲۰۰۰'});
  db.visits.push({id:'v1',customerId:'c1'});
  const base={orderType:'STORE',status:'CLOSED',branchNo:2,createdAt:'2025-01-01T12:00:00Z',createdByName:'Test',storeName:'حمزه کلا',dispatchPlace:'تهران'};
  for(const row of [{id:'a',orderNo:'B420001',visitId:'v1'}, {id:'b',orderNo:'B420002',customerId:'c1',customerName:'نام جدید',customerPhone:'1234'}, {id:'c',orderNo:'B420003',customerId:'c1',customerName:'',customerPhone:''},{id:'d',orderNo:'B420004',customerId:'missing'}, {id:'e',orderNo:'R123456',orderType:'REMOTE',customerId:'c1',customerName:'تماس سفارش'}])db.orders.push({...base,...row});
  const orders=db.orders.filter(o=>['a','b','c','d','e'].includes(o.id)),getValues=orderSearchValues(db),index=orderReadIndex(orders);
  for(const order of orders){
   const plain=enrichOrder(order),indexed=enrichOrder(order,undefined,index);
   assert.deepEqual(getValues(order),orderValues(plain));
   assert.deepEqual(getValues(order,{driverName:'راننده',invoiceNumber:'۱۲۳'}),orderValues(plain,{driverName:'راننده',invoiceNumber:'۱۲۳'}));
   assert.deepEqual(JSON.parse(JSON.stringify(indexed)),JSON.parse(JSON.stringify(plain)));
   for(const q of ['كريم','کریـم','۰۹۱۲','0912','جدید','حمزه','شعبه ۲','420003','مفقود'])assert.equal(matches(q,getValues(order)),matches(q,orderValues(plain)));
  }
 }finally{store.sql.close();fs.rmSync(dir,{recursive:true,force:true});}
});
