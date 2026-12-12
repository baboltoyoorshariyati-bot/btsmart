'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
test('warehouse regular SQL pages retain old work and pending additions independently of the visible page',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bt-wh-queue-'));process.env.DATA_DIR=dir;process.env.ADMIN_INITIAL_PASSWORD='Initial!2345';const s=require('../lib/store'),{queryOrders}=require('../lib/order-search');
 try{s.init();const db=s.get();for(let i=0;i<23;i++){db.orders.push({id:'r'+i,orderNo:String(i),orderType:'REMOTE',status:'WAREHOUSE_PENDING',createdAt:'2020-01-01T12:00:00Z',customerAdditionRequests:i===0?[{id:'req',status:'PENDING_WAREHOUSE',items:[]}]:[]});db.orders.push({id:'s'+i,orderType:'STORE',status:'WAREHOUSE_PENDING'});}
 const query=offset=>queryOrders({role:'warehouse',status:'WAREHOUSE_PENDING',warehouseRegular:true,limit:10,offset,includeRevision:true}),a=query(0),b=query(10),c=query(20);assert.equal(a.total,23);assert.deepEqual([a.orders.length,b.orders.length,c.orders.length],[10,10,3]);assert.equal(new Set([...a.orders,...b.orders,...c.orders].map(o=>o.id)).size,23);assert.equal(a.revision,c.revision);assert(c.orders.some(o=>o.id==='r0'));
 const additions=queryOrders({role:'warehouse',status:'WAREHOUSE_PENDING',warehouseRegular:true,pendingCustomerAdditions:true});assert.deepEqual(additions.orders.map(o=>o.id),['r0']);db.orders.find(o=>o.id==='r0').status='WAREHOUSE_PREPARING';assert.notEqual(query(0).revision,a.revision);
 }finally{s.sql.close();fs.rmSync(dir,{recursive:true,force:true});}
});
