'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {notificationDayScope}=require('../lib/notification-day');
test('notification scope follows business-day boundary and persisted activation without deleting legacy data',()=>{
 const at=(d,h,m=0)=>new Date(2026,10,d,h,m).toISOString(),db={meta:{businessDayActivatedAt:'2020-01-01T00:00:00Z'}};
 const daytime=notificationDayScope(db,at(18,16,59));assert(daytime({createdAt:at(17,17)}));assert(daytime({createdAt:at(18,16,59)}));assert(!daytime({createdAt:at(17,16,59)}));assert(!daytime({createdAt:at(18,17)}));assert(!daytime({createdAt:'invalid'}));assert(!daytime({}));
 const evening=notificationDayScope(db,at(18,17));assert(evening({createdAt:at(18,17)}));assert(!evening({createdAt:at(18,16,59)}));
 const legacy=notificationDayScope({meta:{businessDayActivatedAt:'2030-01-01T00:00:00Z'}},at(18,18));assert(legacy({createdAt:at(18,18)}));assert(!legacy({createdAt:at(17,18)}));
});
