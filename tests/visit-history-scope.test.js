'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {visitHistoryDay,visitHistoryScope}=require('../lib/visit-history-scope');
test('visit completion and search respect business-day activation and retain all open visits',()=>{
 const at=(d,h)=>new Date(2026,10,d,h).toISOString(),opts={today:'2026-11-18',activatedAt:'2020-01-01T00:00:00Z'};
 const closed={status:'EXITED',createdAt:at(15,10),exitedAt:at(15,10)};
 assert(!visitHistoryScope(closed,null,opts));assert(visitHistoryScope({...closed,status:'WAITING_SALES'},null,opts));assert(visitHistoryScope({...closed,status:'PICKUP_PRESENT'},null,opts));
 assert(visitHistoryScope({...closed,exitedAt:at(17,17)},null,opts));assert(!visitHistoryScope({...closed,exitedAt:at(17,16)},null,opts));
 assert(visitHistoryScope({...closed,exitedAt:undefined},{exitedAt:at(17,17)},opts));assert.equal(visitHistoryDay({...closed,exitedAt:at(17,17)},null,'2030-01-01T00:00:00Z'),'2026-11-17');
 assert(visitHistoryScope(closed,null,{...opts,q:'نام'}));assert(visitHistoryScope(closed,null,{...opts,all:true}));assert(visitHistoryScope(closed,null,{...opts,from:'2026-11-15',to:'2026-11-15'}));assert(!visitHistoryScope(closed,null,{...opts,from:'2026-11-18'}));
});
