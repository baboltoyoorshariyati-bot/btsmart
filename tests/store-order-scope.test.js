'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {storeOrderScope,hasOpenStoreWork}=require('../lib/store-order-scope');
test('store daily scope never hides older pending corrections or undelivered services',()=>{
 const at=(day,h)=>new Date(2026,10,day,h).toISOString(),opts={today:'2026-11-18',activatedAt:'2020-01-01T00:00:00Z'};
 const base={status:'CLOSED',updatedAt:at(15,10)};
 assert(!storeOrderScope(base,opts));assert(storeOrderScope({...base,status:'WAREHOUSE_PREPARING'},opts));assert(storeOrderScope({...base,updatedAt:at(17,18)},opts));
 for(const record of [{storeWeightCorrections:[{status:'PENDING_RECEIPT'}]},{storeWeightCorrections:[{status:'PENDING_SALES_FINAL'}]},{storeCancellationRequests:[{status:'PENDING'}]},{storeAdditionRequests:[{status:'PENDING_WAREHOUSE'}]},{documentEdits:[{status:'PENDING_WAREHOUSE'}]},{transportStoreTrips:{1:{status:'IN_TRANSIT'}}},{transportStoreTrips:{1:{status:'RECEIPT_CONFIRMED'}}},{dispatch:{status:'DELIVERED'}}])assert(hasOpenStoreWork({...base,...record}));
 assert(!hasOpenStoreWork({...base,storeWeightCorrections:[{status:'RECEIVED'}],transportStoreTrips:{1:{status:'CLOSED'}}}));
 assert(storeOrderScope(base,{...opts,q:'جستجو'}));assert(storeOrderScope(base,{...opts,all:true}));assert(storeOrderScope(base,{...opts,from:'2026-11-15',to:'2026-11-15'}));assert(!storeOrderScope(base,{...opts,from:'2026-11-18'}));
});
