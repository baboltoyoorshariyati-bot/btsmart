'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {proposal}=require('../lib/store-correction-selection');
const rows=[{itemId:'a',productId:'p1',productName:'الف',deliveredKg:3},{itemId:'b',productId:'p2',productName:'ب',deliveredKg:5},{itemId:'c',productId:'p3',productName:'پ',deliveredKg:7}];
const products=[{id:'p1',name:'الف',isActive:true},{id:'p2',name:'ب',isActive:true},{id:'p3',name:'پ',isActive:true},{id:'p4',name:'ت',isActive:true}];
test('selection changes only chosen product identities; it cannot propose weights',()=>{
 const before=JSON.stringify(rows),p=proposal(rows,[{itemId:'a',productId:'p4'},{itemId:'c',productId:'p3'}],products);
 assert.deepEqual(p.selectedItemIds,['a','c']);assert.equal(p.proposedItems[0].productId,'p4');assert.equal(p.proposedItems[0].deliveredKg,3);assert.deepEqual(p.proposedItems[1],rows[1]);assert.deepEqual(p.proposedItems[2],rows[2]);assert.equal(JSON.stringify(rows),before);
});
test('selection rejects empty, duplicate, outside-service, weight and invalid product',()=>{
 for(const selection of [[],[{itemId:'x',productId:'p1'}],[{itemId:'a'},{itemId:'a'}],[{itemId:'a',deliveredKg:30}],[{itemId:'a',productId:'bad'}]])assert.throws(()=>proposal(rows,selection,products));
});
test('warehouse changes weights only on selected rows and cannot choose products',()=>{
 const {mergeWarehouse}=require('../lib/store-correction-selection'),p=proposal(rows,[{itemId:'a',productId:'p4'},{itemId:'c'}],products),before=JSON.stringify(rows);
 const merged=mergeWarehouse(rows,p.proposedItems,p.selectedItemIds,[{itemId:'a',deliveredKg:4},{itemId:'c',deliveredKg:9}]);
 assert.equal(merged[0].productId,'p4');assert.equal(merged[0].deliveredKg,4);assert.deepEqual(merged[1],rows[1]);assert.equal(merged[2].deliveredKg,9);assert.equal(JSON.stringify(rows),before);
 for(const changes of [[{itemId:'a',deliveredKg:4}],[{itemId:'a',deliveredKg:4},{itemId:'b',deliveredKg:9}],[{itemId:'a',deliveredKg:4,productId:'p1'},{itemId:'c',deliveredKg:9}],[{itemId:'a',deliveredKg:0},{itemId:'c',deliveredKg:9}]])assert.throws(()=>mergeWarehouse(rows,p.proposedItems,p.selectedItemIds,changes));
});
test('ambiguous documents cannot be used for selection',()=>{
 assert.throws(()=>proposal([rows[0],rows[0]],[{itemId:'a'}],products));
 assert.throws(()=>proposal([null],[{itemId:'a'}],products));
});
