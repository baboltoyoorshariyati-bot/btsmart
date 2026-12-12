'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {productionScope}=require('../lib/production-scope');
test('production daily scope keeps unfinished older orders and filters completed history by business day',()=>{
 const at=(day,h)=>new Date(2026,10,day,h).toISOString(),options={today:'2026-11-18',activatedAt:'2020-01-01T00:00:00Z'};
 const active={status:'WAREHOUSE_PENDING',createdAt:at(10,9)},settled={status:'SETTLED',createdAt:at(10,9)},old={status:'CLOSED',createdAt:at(10,9),updatedAt:at(15,9)},today={status:'CLOSED',updatedAt:at(17,18)};
 assert(productionScope(active,options));assert(productionScope(settled,options));assert(!productionScope(old,options));assert(productionScope(today,options));
 assert(productionScope(old,{...options,q:'شماره'}));assert(productionScope(old,{...options,all:true}));assert(productionScope(old,{...options,from:'2026-11-15',to:'2026-11-15'}));assert(!productionScope(active,{...options,from:'2026-11-15'}));
});
