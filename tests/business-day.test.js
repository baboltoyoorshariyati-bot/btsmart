'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const modulePath=path.join(__dirname,'..','lib','business-day.js');
function evaluate(tz, values) {
  const script=`const d=require(${JSON.stringify(modulePath)}); const rows=JSON.parse(process.argv[1]); console.log(JSON.stringify(rows.map(([value,cutoff])=>[d.localDay(value),d.businessDay(value),d.eventDay(value,cutoff)])));`;
  const p=spawnSync(process.execPath,['-e',script,JSON.stringify(values)],{env:{...process.env,TZ:tz},encoding:'utf8'});
  assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout);
}
test('business day begins at exactly 17:00 local time and does not change earlier events',()=>{
  const cutoff='2026-11-18T13:00:00.000Z';
  assert.deepEqual(evaluate('Asia/Tehran',[
    ['2026-11-18T13:29:59.999Z',cutoff],
    ['2026-11-18T13:30:00.000Z',cutoff],
    ['2026-11-17T16:00:00.000Z',cutoff],
    ['2026-11-18T13:30:00.000Z',null],
    ['2026-11-18T13:30:00.000Z','invalid'],
    ['2026-11-19',cutoff],
    ['invalid',cutoff],
  ]),[
    ['2026-11-18','2026-11-18','2026-11-18'],
    ['2026-11-18','2026-11-19','2026-11-19'],
    ['2026-11-17','2026-11-18','2026-11-17'],
    ['2026-11-18','2026-11-19','2026-11-18'],
    ['2026-11-18','2026-11-19','2026-11-18'],
    ['2026-11-19','2026-11-19','2026-11-19'],
    ['','',''],
  ]);
});
test('uses configured server timezone and calendar arithmetic across DST, leap days and year end',()=>{
  assert.deepEqual(evaluate('America/New_York',[
    ['2026-03-08T20:59:59.000Z','2026-01-01T00:00:00Z'],
    ['2026-03-08T21:00:00.000Z','2026-01-01T00:00:00Z'],
    ['2024-02-29T23:00:00.000Z','2024-01-01T00:00:00Z'],
    ['2026-12-31T23:00:00.000Z','2026-01-01T00:00:00Z'],
  ]),[
    ['2026-03-08','2026-03-08','2026-03-08'],
    ['2026-03-08','2026-03-09','2026-03-09'],
    ['2024-02-29','2024-03-01','2024-03-01'],
    ['2026-12-31','2027-01-01','2027-01-01'],
  ]);
  assert.deepEqual(evaluate('UTC',[['2026-03-08T21:00:00.000Z','2026-01-01T00:00:00Z']]),[['2026-03-08','2026-03-09','2026-03-09']]);
});
test('موعد فوری روز کاری ثبت و موعد آتی روز کاری ساعت ورود است',()=>{
 const {newOrderDueDay,orderScheduledDay}=require('../lib/business-day');
 assert.equal(newOrderDueDay('2026-11-18T16:59:00','2026-11-18T08:00:00'),'2026-11-18');
 assert.equal(newOrderDueDay('2026-11-18T17:00:00','2026-11-18T08:00:00'),'2026-11-19');
 assert.equal(newOrderDueDay('2026-11-18T20:00:00',null),'2026-11-19');
 assert.equal(newOrderDueDay('2026-11-18T10:00:00','2026-11-18T20:00:00'),'2026-11-19');
 assert.equal(newOrderDueDay('2026-11-18T20:00:00','2026-11-21T16:59:00'),'2026-11-21');
 assert.equal(newOrderDueDay('2026-11-18T20:00:00','2026-11-21T20:00:00'),'2026-11-22');
 assert.equal(orderScheduledDay({businessDueDay:'2026-11-21',scheduledAt:'2026-11-21T20:00'},'2020-01-01'),'2026-11-21');
 assert.equal(orderScheduledDay({businessDueDay:'2026-11-21',shippingDueBusinessDay:'2026-11-22'},'2020-01-01'),'2026-11-22');
 assert.equal(orderScheduledDay({businessDueDay:'2026-11-21',createdAt:'2026-11-18T10:00:00',scheduledAt:'2026-11-21T20:00:00'},'2020-01-01'),'2026-11-22');
 assert.equal(orderScheduledDay({businessDueDay:'2026-11-21',shippingDueBusinessDay:'2026-11-25',createdAt:'2026-11-18T10:00:00',scheduledAt:'2026-11-21T20:00:00'},'2020-01-01'),'2026-11-25');
});

test('موعد قدیمی مبهم بدون تعیین فروش خودکار بازنویسی نمی‌شود',()=>{
 const {orderScheduledDay}=require('../lib/business-day');
 const old=process.env.TZ;process.env.TZ='Asia/Tehran';try{
  const order={orderType:'REMOTE',status:'WAREHOUSE_PENDING',createdAt:'2026-12-05T16:01:00Z',scheduledAt:'2026-12-05T08:00'};
  const snapshot=JSON.stringify(order);
  assert.equal(orderScheduledDay(order,'2026-11-01T00:00:00Z'),'2026-12-05');
  assert.equal(JSON.stringify(order),snapshot);
  assert.equal(orderScheduledDay({...order,shippingDueBusinessDay:'2026-12-06'},'2026-11-01T00:00:00Z'),'2026-12-06');
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});

test('local warehouse-entry minute uses the same instant across cutoff and midnight',()=>{
 const {localMinute,newOrderDueDay}=require('../lib/business-day'),old=process.env.TZ;process.env.TZ='Asia/Tehran';try{
  for(const [time,minute,due] of [
   ['2026-12-05T13:29:59.999Z','2026-12-05T16:59','2026-12-05'],
   ['2026-12-05T13:30:00.000Z','2026-12-05T17:00','2026-12-06'],
   ['2026-12-05T20:29:59.000Z','2026-12-05T23:59','2026-12-06'],
   ['2026-12-05T20:30:00.000Z','2026-12-06T00:00','2026-12-06']
  ]){assert.equal(localMinute(time),minute);assert.equal(newOrderDueDay(time,minute),due);}
  assert.equal(localMinute('invalid'),'');assert.equal(localMinute(null),'');
 }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});
