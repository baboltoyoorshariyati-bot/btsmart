'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const guard=require('../lib/last-item-cancellation');
test('whole-order shortcut rejects stale, different, or newly added lines',()=>{
 const order={id:'order',updatedAt:'v1'},items=[{id:'a',itemStatus:'ACTIVE'},{id:'old',itemStatus:'CANCELLED'}];
 const body={lastItemCancellation:true,expectedOrderId:'order',expectedUpdatedAt:'v1',expectedItemId:'a'};
 assert.doesNotThrow(()=>guard(body,order,items));
 for(const invalid of [{...body,expectedUpdatedAt:'v0'},{...body,expectedItemId:'old'},{...body,expectedOrderId:'other'}])assert.throws(()=>guard(invalid,order,items));
 assert.throws(()=>guard(body,order,[...items,{id:'new',itemStatus:'ACTIVE'}]));
 assert.doesNotThrow(()=>guard({},order,items));
});
