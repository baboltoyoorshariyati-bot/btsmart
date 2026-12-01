'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.TZ = 'UTC';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-business-day-'));
process.env.DATA_DIR = dir;
process.env.SQLITE_FILE = path.join(dir, 'db.sqlite');
process.env.ADMIN_INITIAL_PASSWORD = 'Synthetic!Day2026';
const store = require('../lib/store');
const http = require('../lib/http');
const handlers = new Map();
http.route = http.atomicRoute = (method, pattern, opts, handler) => handlers.set(`${method} ${pattern}`, handler);
require('../lib/routes/core');
require('../lib/routes/orders');
require('../lib/routes/sales-history');
const reports = require('../lib/reports');
const invoke = (method, route, query = '') => handlers.get(`${method} ${route}`)({query:new URLSearchParams(query), body:{}, user:{id:'admin',roleCode:'admin'}});

test('cutoff persists and reports, prices, sales and warehouse agree across 17:00', async t => {
 t.mock.timers.enable({apis:['Date'], now:new Date('2026-11-18T12:00:00Z')});
 t.after(() => { store.sql.close(); fs.rmSync(dir,{recursive:true,force:true}); });
 const db=store.init();
 const activation=db.meta.businessDayActivatedAt;
 assert.equal(activation,'2026-11-18T12:00:00.000Z');
 assert.equal(store.init().meta.businessDayActivatedAt,activation);
 const live=store.get();
 live.products.push({id:'business-product',name:'Test',quickCode:'996',isActive:true});
 live.orders.push(
  {id:'old',orderNo:'1',orderType:'ONSITE',status:'SETTLEMENT_PENDING',createdAt:'2026-11-17T20:00:00Z',warehouseCompletedAt:'2026-11-17T20:00:00Z'},
  {id:'pre',orderNo:'2',orderType:'ONSITE',status:'SETTLEMENT_PENDING',createdAt:'2026-11-18T16:59:59Z',warehouseCompletedAt:'2026-11-18T16:59:59Z'},
  {id:'post',orderNo:'3',orderType:'ONSITE',status:'SETTLEMENT_PENDING',createdAt:'2026-11-18T17:00:00Z',warehouseCompletedAt:'2026-11-18T17:00:00Z',scheduledAt:'2026-11-18T20:00'}
 );
 for(const id of ['old','pre','post']) live.orderItems.push({id:'i-'+id,orderId:id,productId:'business-product',requestedQty:1,requestedUnit:'کیلوگرم',itemStatus:'DELIVERED',warehouseStatus:'DELIVERED',deliveredKg:2});
 live.visits.push({id:'v-old',createdAt:'2026-11-17T20:00:00Z'},{id:'v-pre',createdAt:'2026-11-18T16:59:59Z'},{id:'v-post',createdAt:'2026-11-18T17:00:00Z'});
 live.payments.push({id:'p-post',orderId:'post',verifiedAt:'2026-11-18T17:00:00Z',totalAmount:500});
 live.priceList.push({id:'price1',productId:'business-product',date:'2026-11-18',price:100},{id:'price2',productId:'business-product',date:'2026-11-19',price:200});
 live.audit.push({id:'a-old',seq:1,action:'TEST_DAY',createdAt:'2026-11-17T20:00:00Z'}, {id:'a-pre',seq:2,action:'TEST_DAY',createdAt:'2026-11-18T16:59:59Z'}, {id:'a-post',seq:3,action:'TEST_DAY',createdAt:'2026-11-18T17:00:00Z'});
 store.save();
 t.mock.timers.setTime(Date.parse('2026-11-18T16:59:59Z'));
 assert.equal((await invoke('GET','/api/sales/overview')).body.day,'2026-11-18');
 assert.equal((await invoke('GET','/api/prices')).body.prices.find(p=>p.productId==='business-product').price,100);
 t.mock.timers.setTime(Date.parse('2026-11-18T17:00:00Z'));
 const sales=(await invoke('GET','/api/sales/overview')).body;
 assert.equal(sales.day,'2026-11-19');assert.equal(sales.ordersToday,1);assert.equal(sales.salesTotal,500);
 const wh=(await invoke('GET','/api/warehouse/today-stats')).body;
 assert.equal(wh.date,'2026-11-19');assert.equal(wh.totals.orders,1);assert.equal(wh.deliveredTotals.deliveredKg,2);
 const history=(await invoke('GET','/api/warehouse/history')).body;
 assert.deepEqual(history.rows.map(x=>x.id),['post']);assert.equal(history.rows[0].completedAt,'2026-11-18T17:00:00Z');
 assert.equal((await invoke('GET','/api/dashboard')).body.counts.visitsToday,1);
 assert.equal((await invoke('GET','/api/prices')).body.prices.find(p=>p.productId==='business-product').price,200);
 for(const day of ['2026-11-17','2026-11-18','2026-11-19']){
  const result=reports.query(store.get(),{source:'orders',from:day,to:day,fields:['orderNo','createdAt','scheduledAt','scheduledBusinessDay']});
  assert.deepEqual(result.rows.map(r=>r.orderNo),[{'2026-11-17':'1','2026-11-18':'2','2026-11-19':'3'}[day]]);
  if(day==='2026-11-19'){assert.equal(result.rows[0].scheduledAt,'2026-11-18T20:00');assert.equal(result.rows[0].scheduledBusinessDay,'2026-11-19');}
  const audit=require('../lib/sql-repos').auditQuery({action:'TEST_DAY',from:day,to:day,limit:100});
  assert.deepEqual(audit.audit.map(x=>x.id),[{'2026-11-17':'a-old','2026-11-18':'a-pre','2026-11-19':'a-post'}[day]]);
 }
 const schedule=require('../lib/business-day').scheduledDay;
 assert.equal(schedule('2026-11-18T20:00','2026-11-17T10:00:00Z',activation),'2026-11-18');
 assert.equal(schedule('2026-11-18T20:00','2026-11-18T12:00:00Z',activation),'2026-11-19');
 assert.equal(schedule('2026-11-18', '2026-11-18T12:00:00Z',activation),'2026-11-18');
 // The business bucket must not cause a physical appointment to run early.
 live.orders.push({id:'future',orderNo:'4',orderType:'REMOTE',status:'SCHEDULED_REMOTE',createdAt:'2026-11-18T17:00:00Z',scheduledDate:'2026-11-18',scheduledAt:'2026-11-18T20:00'});
 store.save();
 t.mock.timers.setTime(Date.parse('2026-11-18T19:59:00Z'));
 assert.equal(require('../lib/domain').activateDueRemoteOrders(),false);
 assert.equal(store.get().orders.find(o=>o.id==='future').status,'SCHEDULED_REMOTE');
 t.mock.timers.setTime(Date.parse('2026-11-18T20:00:00Z'));
 assert.equal(require('../lib/domain').activateDueRemoteOrders(),true);
 assert.equal(store.get().orders.find(o=>o.id==='future').status,'WAREHOUSE_PENDING');
 assert.equal(store.get().orders.find(o=>o.id==='future').activatedAt,'2026-11-18T20:00:00.000Z');
 const managerial=(await invoke('GET','/api/reports')).body;
 assert.equal(managerial.remote.dueToday,1);
 assert.deepEqual(managerial.remote.byDate,[{date:'2026-11-19',count:1}]);
 // A restored pre-feature snapshot gets one new cutoff; rollback reload does not write it.
 store.sql.delMeta('businessDayActivatedAt');store.reloadFromSql({skipRepair:true});
 assert.equal(store.get().meta.businessDayActivatedAt,undefined);
 store.reloadFromSql();const restored=store.get().meta.businessDayActivatedAt;
 assert.equal(restored,'2026-11-18T20:00:00.000Z');
 assert.equal(store.sql.load().meta.businessDayActivatedAt,restored);
 t.mock.timers.setTime(Date.parse('2026-11-19T02:00:00Z'));store.init();assert.equal(store.get().meta.businessDayActivatedAt,restored);
});
