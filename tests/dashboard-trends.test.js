'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{trends}=require('../lib/dashboard-trends');
const byDate=v=>v?String(v).slice(0,10):'';
test('روند روزانه: صفرهای خالی، سفارش لغوشده، فاکتور سرویس مستقل و اصلاح فعلی',()=>{
 const db={orders:[{id:'a',status:'CLOSED',createdAt:'2024-02-29T10:00:00Z'},{id:'b',status:'WAREHOUSE_PREPARING',createdAt:'2024-03-01T10:00:00Z'},{id:'x',status:'CANCELLED',createdAt:'2024-03-01T10:00:00Z'}],payments:[
  {orderId:'a',verifiedAt:'2024-03-01T10:00:00Z',totalAmount:100},{orderId:'a',verifiedAt:'2024-03-01T12:00:00Z',totalAmount:250},{orderId:'a',verifiedAt:'2024-02-24T10:00:00Z',totalAmount:80},
  {orderId:'b',verifiedAt:'2024-03-01T12:00:00Z',totalAmount:null},{orderId:'x',verifiedAt:'2024-03-01T12:00:00Z',totalAmount:500},{orderId:'other',verifiedAt:'2024-03-01T12:00:00Z',totalAmount:999}]};
 const run=()=>trends(db,{today:'2024-03-01',days:7,dayOf:byDate}),r=run();
 assert.deepEqual([r.period.from,r.period.to,r.comparison.from,r.comparison.to],['2024-02-24','2024-03-01','2024-02-17','2024-02-23']);
 assert.equal(r.period.points.length,7);assert.equal(r.period.points[0].sales,80);assert.equal(r.period.points[5].orders,1);assert.deepEqual(r.period.points[6],{day:'2024-03-01',sales:350,orders:1});assert.deepEqual([r.period.totalSales,r.period.totalOrders,r.period.excludedSales,r.comparison.totalSales],[430,2,1,0]);
 db.payments[0].totalAmount=150;assert.equal(run().period.totalSales,480);
 const overlap=trends(db,{today:'2024-03-01',days:7,from:'2024-02-24',compareFrom:'2024-02-24',dayOf:byDate});assert.deepEqual(overlap.period,overlap.comparison);
});
test('تاریخ‌های نامعتبر یا آینده و بازه نامجاز پذیرفته نمی‌شوند',()=>{
 const base={today:'2024-03-01',dayOf:byDate};const bad=[{days:0},{days:5},{days:7,from:'2024-02-30',compareFrom:'2024-02-01'},{days:7,from:'2024-03-01',compareFrom:'2024-02-01'},{days:7,from:'2024-02-01'}];
 for(const q of bad)assert.throws(()=>trends({orders:[],payments:[]},{...base,...q}),e=>e.status===400);
});
test('مرزبندی روز کاری در ساعت ۱۷ و مقادیر مربوط به دوره قبلی',()=>{
 const {eventDay}=require('../lib/business-day');const before=new Date(2024,1,27,16,59).toISOString(),after=new Date(2024,1,27,17,0).toISOString();
 const db={orders:[{id:'a',createdAt:before},{id:'b',createdAt:after}],payments:[{orderId:'b',verifiedAt:after,totalAmount:15}]};const r=trends(db,{today:'2024-02-29',days:7,from:'2024-02-23',compareFrom:'2024-02-16',dayOf:v=>eventDay(v,'2020-01-01T00:00:00Z')});assert.equal(r.period.points.find(x=>x.day==='2024-02-27').orders,1);assert.equal(r.period.points.find(x=>x.day==='2024-02-28').orders,1);assert.equal(r.period.points.find(x=>x.day==='2024-02-28').sales,15);
});
