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
require('../lib/routes/admin');
require('../lib/routes/backups');
require('../lib/routes/dispatch');
require('../lib/routes/customers');
require('../lib/routes/weighbridge');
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
 live.customers.push({id:'day-customer',name:'روز کاری',phone:'09120000000',createdAt:'2026-11-18T12:00:00Z'});
 live.weighTrips=live.weighTrips||[];live.weighTrips.push({id:'trip-post',status:'DONE',createdAt:'2026-11-18T16:00:00Z',firstAt:'2026-11-18T16:00:00Z',closedAt:'2026-11-18T20:00:00Z'});
 live.products.push({id:'business-product',name:'Test',quickCode:'996',isActive:true});
 live.orders.push(
  {id:'old',orderNo:'1',orderType:'ONSITE',status:'SETTLEMENT_PENDING',createdAt:'2026-11-17T20:00:00Z',warehouseCompletedAt:'2026-11-17T20:00:00Z'},
  {id:'pre',orderNo:'2',orderType:'ONSITE',status:'SETTLEMENT_PENDING',createdAt:'2026-11-18T16:59:59Z',warehouseCompletedAt:'2026-11-18T16:59:59Z'},
  {id:'post',orderNo:'3',customerId:'day-customer',orderType:'ONSITE',status:'SETTLEMENT_PENDING',createdAt:'2026-11-18T17:00:00Z',warehouseCompletedAt:'2026-11-18T17:00:00Z',scheduledAt:'2026-11-18T20:00'}
 );
 for(const id of ['old','pre','post']) live.orderItems.push({id:'i-'+id,orderId:id,productId:'business-product',requestedQty:1,requestedUnit:'کیلوگرم',itemStatus:'DELIVERED',warehouseStatus:'DELIVERED',deliveredKg:2});
 live.visits.push({id:'v-old',createdAt:'2026-11-17T20:00:00Z'},{id:'v-pre',createdAt:'2026-11-18T16:59:59Z'},{id:'v-post',createdAt:'2026-11-18T17:00:00Z'});
 live.payments.push({id:'p-post',orderId:'post',verifiedAt:'2026-11-18T17:00:00Z',totalAmount:500});
 live.priceList.push({id:'price1',productId:'business-product',date:'2026-11-18',price:100},{id:'price2',productId:'business-product',date:'2026-11-19',price:200});
 live.dispatchReturns.push({id:'ret-post',orderId:'post',status:'AT_SALES',createdAt:'2026-11-18T20:00:00Z',deliveredAt:'2026-11-18T20:00:00Z'});
 live.audit.push({id:'a-old',seq:1,action:'TEST_DAY',createdAt:'2026-11-17T20:00:00Z'}, {id:'a-pre',seq:2,action:'TEST_DAY',createdAt:'2026-11-18T16:59:59Z'}, {id:'a-post',seq:3,action:'TEST_DAY',createdAt:'2026-11-18T17:00:00Z'});
 store.save();
 t.mock.timers.setTime(Date.parse('2026-11-18T16:59:59Z'));
 assert.equal((await invoke('GET','/api/sales/overview')).body.day,'2026-11-18');
 assert.equal((await invoke('GET','/api/prices')).body.prices.find(p=>p.productId==='business-product').price,100);
 t.mock.timers.setTime(Date.parse('2026-11-18T17:00:00Z'));
 const sales=(await invoke('GET','/api/sales/overview')).body;
 assert.equal(sales.day,'2026-11-19');assert.equal(sales.ordersToday,1);assert.equal(sales.salesTotal,500);
 const scheduled=sales.recent.find(o=>o.id==='post');assert.equal(scheduled.scheduledBusinessDay,'2026-11-19');assert.equal(scheduled.scheduledAt,'2026-11-18T20:00');assert.equal(sales.recent.find(o=>o.id==='pre').scheduledBusinessDay,null);
 const returned=(await invoke('GET','/api/returns')).body.returns.find(r=>r.id==='ret-post');assert.equal(returned.scheduledBusinessDay,'2026-11-19');assert.equal(returned.deliveredBusinessDay,'2026-11-19');assert.equal(returned.orderCreatedAt,'2026-11-18T17:00:00Z');
 const itemReport=reports.query(store.get(),{source:'orderItems',fields:['orderNo','createdAt']});const postIndex=itemReport.rows.findIndex(r=>r.orderNo==='3');assert.equal(itemReport.rows[postIndex].createdAt,'2026-11-18T17:00:00Z');assert.equal(itemReport.displayDays[postIndex].createdAt.day,'2026-11-19');assert.equal(itemReport.displayDays[postIndex].createdAt.kind,'due');
 const activityReport=reports.query(store.get(),{source:'activity',fields:['createdAt','actionCode'],filters:[{field:'actionCode',op:'equals',value:'TEST_DAY'}]});const oldIndex=activityReport.rows.findIndex(r=>r.createdAt==='2026-11-17T20:00:00Z');assert.equal(activityReport.displayDays[oldIndex].createdAt.kind,'event');assert.equal(activityReport.displayDays[oldIndex].createdAt.day,'2026-11-17');
 const audit=(await invoke('GET','/api/admin/audit','action=TEST_DAY')).body.audit;
 assert.equal(audit.find(a=>a.id==='a-old').businessDay,'2026-11-17');assert.equal(audit.find(a=>a.id==='a-post').businessDay,'2026-11-19');assert.equal(audit.find(a=>a.id==='a-post').createdAt,'2026-11-18T17:00:00Z');
 const backDir=path.join(dir,'backups');fs.mkdirSync(backDir,{recursive:true});
 const oldBackup='baboltoyor-manual-20261117T200000-aaaaaaaaaaaa.db',newBackup='baboltoyor-manual-20261118T200000-bbbbbbbbbbbb.db';
 for(const [name,stamp] of [[oldBackup,'2026-11-17T20:00:00Z'],[newBackup,'2026-11-18T20:00:00Z']]){const file=path.join(backDir,name);fs.writeFileSync(file,'fixture');fs.utimesSync(file,new Date(stamp),new Date(stamp));}
 const backups=(await invoke('GET','/api/admin/backups')).body.backups;assert.equal(backups.find(b=>b.name===oldBackup).businessDay,'2026-11-17');assert.equal(backups.find(b=>b.name===newBackup).businessDay,'2026-11-19');assert.equal(backups.find(b=>b.name===newBackup).createdAt,'2026-11-18T20:00:00.000Z');

 const wh=(await invoke('GET','/api/warehouse/today-stats')).body;
 assert.equal(wh.date,'2026-11-19');assert.equal(wh.totals.orders,1);assert.equal(wh.deliveredTotals.deliveredKg,2);
 const clients=(await invoke('GET','/api/customers')).body.customers;assert.equal(clients.find(c=>c.id==='day-customer').lastActivityBusinessDay,'2026-11-19');
 const customer=(await handlers.get('GET /api/customers/:id')({params:{id:'day-customer'},user:{id:'admin',roleCode:'admin'}})).body;assert.equal(customer.orders.find(o=>o.id==='post').scheduledBusinessDay,'2026-11-19');assert.equal(customer.orders.find(o=>o.id==='post').createdAt,'2026-11-18T17:00:00Z');
 const trip=(await invoke('GET','/api/weighbridge/state')).body.done.find(t=>t.id==='trip-post');assert.equal(trip.firstBusinessDay,'2026-11-18');assert.equal(trip.closedBusinessDay,'2026-11-19');assert.equal(trip.closedAt,'2026-11-18T20:00:00Z');
 const history=(await invoke('GET','/api/warehouse/history')).body;
 assert.deepEqual(history.rows.map(x=>x.id),['post']);assert.equal(history.rows[0].completedAt,'2026-11-18T17:00:00Z');assert.equal(history.rows[0].createdAt,'2026-11-18T17:00:00Z');assert.equal(history.rows[0].scheduledAt,'2026-11-18T20:00');assert.equal(history.rows[0].scheduledBusinessDay,'2026-11-19');
 assert.equal((await invoke('GET','/api/dashboard')).body.counts.visitsToday,1);
 assert.equal((await invoke('GET','/api/prices')).body.prices.find(p=>p.productId==='business-product').price,200);
 for(const day of ['2026-11-17','2026-11-18','2026-11-19']){
  const result=reports.query(store.get(),{source:'orders',from:day,to:day,fields:['orderNo','createdAt','scheduledAt','scheduledBusinessDay']});
  assert.deepEqual(result.rows.map(r=>r.orderNo),[{'2026-11-17':'1','2026-11-18':'2','2026-11-19':'3'}[day]]);
  if(day==='2026-11-19'){assert.equal(result.rows[0].scheduledAt,'2026-11-18T20:00');assert.equal(result.rows[0].scheduledBusinessDay,'2026-11-19');assert.equal(result.displayDays[0].createdAt.day,'2026-11-19');assert.equal(result.displayDays[0].createdAt.kind,'due');}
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
